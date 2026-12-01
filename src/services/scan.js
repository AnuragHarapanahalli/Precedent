import { deleteUngroupedScanRows, upsertDecision } from '../db/repo';
import { getLastComment, searchAllIssues, searchConfluence } from './atlassian';

import { groupRejections, parseDaciExcerpt } from './scan-grouping';

const MAX_ISSUES = 500;
const REASON_LOOKUPS_PER_GROUP = 3;

/**
 * Install scan: harvest what the site already knows.
 *  - Jira issues resolved as "Won't Do", grouped by summary   → kind 'rejected'
 *    (reason = most recent human comment among the newest few issues)
 *  - Confluence pages labelled decision / DACI titles         → kind 'decision'
 */
export async function runScan(siteUrl) {
  let rejected = 0;
  let decisions = 0;

  await deleteUngroupedScanRows();

  const wontDo = await searchAllIssues('resolution = "Won\'t Do" ORDER BY resolutiondate DESC', {
    fields: ['summary', 'project', 'resolutiondate'],
    maxTotal: MAX_ISSUES,
  }).catch(() => []); // site may not have that resolution

  const groups = groupRejections(wontDo);

  for (const [norm, list] of groups) {
    const newest = list[0];
    let reason = null;
    for (const issue of list.slice(0, REASON_LOOKUPS_PER_GROUP)) {
      reason = await getLastComment(issue.key).catch(() => null);
      if (reason) break;
    }
    const projects = [...new Set(list.map((i) => i.fields.project?.key).filter(Boolean))];
    const { created } = await upsertDecision({
      kind: 'rejected',
      title: newest.fields.summary,
      statement: `Rejected: ${newest.fields.summary}`,
      rationale: reason?.text ?? null,
      ownerName: reason?.author ?? null,
      decidedAt: newest.fields.resolutiondate,
      sourceType: 'jira-wontdo',
      sourceId: `group:${norm.slice(0, 200)}`,
      sourceUrl: siteUrl ? `${siteUrl}/browse/${newest.key}` : null,
      scopeProject: projects.length === 1 ? projects[0] : null,
      occurrences: list.length,
      relatedKeys: list.slice(0, 20).map((i) => i.key).join(','),
      replaceReason: true,
    });
    if (created) rejected++;
  }

  const pages = await searchConfluence(
    'type = page AND (label = "decision" OR title ~ "DACI" OR title ~ "Decision")',
  ).catch((err) => {
    console.error('Confluence decision search failed', err.message);
    return [];
  });
  console.log(`Confluence decision search returned ${pages.length} page(s)`);

  for (const r of pages) {
    const page = r.content;
    if (!page || /^template\b/i.test(page.title)) continue;
    const fields = parseDaciExcerpt(r.excerpt);
    const { created } = await upsertDecision({
      kind: 'decision',
      title: page.title.replace(/^DACI:\s*/i, ''),
      statement: fields.outcome ?? r.excerpt?.slice(0, 500) ?? null,
      rationale: fields.outcome ? `Decided via DACI${fields.impact ? ` (impact: ${fields.impact})` : ''}.` : null,
      ownerName: fields.approver ?? fields.driver ?? null,
      decidedAt: fields.dueDate ?? r.lastModified,
      sourceType: 'confluence-page',
      sourceId: page.id,
      sourceUrl: siteUrl && r.url ? `${siteUrl}/wiki${r.url}` : null,
    });
    if (created) decisions++;
  }

  return {
    rejectedIssues: wontDo.length,
    rejectedGroups: groups.size,
    newRejected: rejected,
    newDecisions: decisions,
    capped: wontDo.length >= MAX_ISSUES,
  };
}
