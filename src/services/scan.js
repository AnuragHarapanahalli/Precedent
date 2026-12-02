import { deleteUngroupedScanRows, upsertDecision } from '../db/repo';
import {
  adfToText, getChangelog, getConfluencePageStorage, getHumanComments, searchAllIssues, searchConfluence,
} from './atlassian';
import { groupRejections, isUsefulReason, parseDaciExcerpt } from './scan-grouping';
import { extractReasonSentence, parseMeetingDecisions, reasonFromLinks, resolverFromChangelog } from './infer';

const MAX_ISSUES = 500;
const ISSUES_PER_GROUP = 3; // newest issues in a group to look at for a reason
const CONCURRENCY = 6; // groups processed in parallel (keeps the scan inside the function time limit)
const MAX_MEETING_PAGES = 15;

async function inParallel(items, limit, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += limit) {
    out.push(...(await Promise.all(items.slice(i, i + limit).map(fn))));
  }
  return out;
}

/**
 * Work out *why* a group of declined issues was declined, and who declined it,
 * without anyone having documented it specially. Sources, best first:
 *  1. a person's comment that reads like an explanation        → 'comment'
 *  2. an issue link ("duplicates KAN-3", "superseded by …")    → 'link'
 *  3. a reason sentence inside older comments or the description → 'inferred'
 * Owner: the commenter, else whoever moved the issue to its resolution (changelog).
 */
async function inferReason(list) {
  const newest = list[0];
  let reason = null;
  let source = null;
  let owner = null;

  const candidates = list.slice(0, ISSUES_PER_GROUP);
  for (const issue of candidates) {
    const comments = await getHumanComments(issue.key).catch(() => []);
    const direct = comments.find((c) => isUsefulReason(c.text) && extractReasonSentence([c.text]));
    if (direct) {
      reason = extractReasonSentence([direct.text]) ?? direct.text;
      source = 'comment';
      owner = { name: direct.author, accountId: direct.accountId };
      break;
    }
    const linked = reasonFromLinks(issue.fields.issuelinks);
    if (linked) {
      reason = linked;
      source = 'link';
      break;
    }
    const sentence = extractReasonSentence([...comments.map((c) => c.text), issue.fields.description ?? '']);
    if (sentence) {
      reason = sentence;
      source = 'inferred';
      break;
    }
  }

  if (!owner) {
    const history = await getChangelog(newest.key).catch(() => []);
    owner = resolverFromChangelog(history);
  }
  return { reason, source, owner };
}

/**
 * Install scan: harvest what the site already knows.
 *  - Jira issues resolved as "Won't Do", grouped by summary           → kind 'rejected'
 *  - Confluence pages labelled decision / DACI titles                 → kind 'decision'
 *  - "Decisions" sections and decision items in Confluence meeting notes → kind 'decision'
 */
export async function runScan(siteUrl) {
  let rejected = 0;
  let decisions = 0;
  let meetingDecisions = 0;

  await deleteUngroupedScanRows();

  const wontDo = await searchAllIssues('resolution = "Won\'t Do" ORDER BY resolutiondate DESC', {
    fields: ['summary', 'project', 'resolutiondate', 'issuelinks', 'description'],
    maxTotal: MAX_ISSUES,
  }).catch(() => []); // site may not have that resolution

  // Descriptions arrive as ADF; flatten once.
  for (const i of wontDo) i.fields.description = adfToText(i.fields.description);

  const groups = [...groupRejections(wontDo)];
  const results = await inParallel(groups, CONCURRENCY, async ([norm, list]) => {
    const newest = list[0];
    const { reason, source, owner } = await inferReason(list).catch(() => ({}));
    const projects = [...new Set(list.map((i) => i.fields.project?.key).filter(Boolean))];
    return upsertDecision({
      kind: 'rejected',
      title: newest.fields.summary,
      statement: `Rejected: ${newest.fields.summary}`,
      rationale: reason ?? null,
      rationaleSource: source ?? null,
      ownerName: owner?.name ?? null,
      ownerAccountId: owner?.accountId ?? null,
      decidedAt: newest.fields.resolutiondate,
      sourceType: 'jira-wontdo',
      sourceId: `group:${norm.slice(0, 200)}`,
      sourceUrl: siteUrl ? `${siteUrl}/browse/${newest.key}` : null,
      scopeProject: projects.length === 1 ? projects[0] : null,
      occurrences: list.length,
      relatedKeys: list.slice(0, 20).map((i) => i.key).join(','),
      replaceReason: true,
    });
  });
  rejected = results.filter((r) => r.created).length;

  // ── Confluence: DACI / decision pages ──────────────────────────────
  const pages = await searchConfluence(
    'type = page AND (label = "decision" OR title ~ "DACI" OR title ~ "Decision")',
  ).catch((err) => {
    console.error('Confluence decision search failed', err.message);
    return [];
  });

  for (const r of pages) {
    const page = r.content;
    if (!page || /^template\b/i.test(page.title)) continue;
    const fields = parseDaciExcerpt(r.excerpt);
    const { created } = await upsertDecision({
      kind: 'decision',
      title: page.title.replace(/^DACI:\s*/i, ''),
      statement: fields.outcome ?? r.excerpt?.slice(0, 500) ?? null,
      rationale: fields.outcome ? `Decided via DACI${fields.impact ? ` (impact: ${fields.impact})` : ''}.` : null,
      rationaleSource: 'inferred',
      ownerName: fields.approver ?? fields.driver ?? null,
      decidedAt: fields.dueDate ?? r.lastModified,
      sourceType: 'confluence-page',
      sourceId: page.id,
      sourceUrl: siteUrl && r.url ? `${siteUrl}/wiki${r.url}` : null,
    });
    if (created) decisions++;
  }

  // ── Confluence: decisions already written in meeting notes ─────────
  const notes = await searchConfluence(
    'type = page AND (title ~ "meeting notes" OR title ~ "meeting" OR text ~ "Decisions") ORDER BY lastmodified DESC',
    { max: MAX_MEETING_PAGES },
  ).catch(() => []);

  for (const r of notes) {
    const page = r.content;
    if (!page || /^template\b/i.test(page.title)) continue;
    const body = await getConfluencePageStorage(page.id).catch((e) => {
      console.error(`Could not read page ${page.id}`, e.message);
      return null;
    });
    if (!body) continue;
    const found = parseMeetingDecisions(body.storage);
    for (const [i, text] of found.entries()) {
      const { created } = await upsertDecision({
        kind: 'decision',
        title: text.length > 90 ? `${text.slice(0, 89)}…` : text,
        statement: text,
        rationale: `Recorded in the meeting notes “${page.title}”.`,
        rationaleSource: 'meeting-notes',
        decidedAt: r.lastModified,
        sourceType: 'confluence-meeting',
        sourceId: `${page.id}#${i}`,
        sourceUrl: siteUrl && r.url ? `${siteUrl}/wiki${r.url}` : null,
      });
      if (created) meetingDecisions++;
    }
  }

  return {
    rejectedIssues: wontDo.length,
    rejectedGroups: groups.length,
    newRejected: rejected,
    newDecisions: decisions,
    newMeetingDecisions: meetingDecisions,
    capped: wontDo.length >= MAX_ISSUES,
  };
}
