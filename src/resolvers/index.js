import Resolver from '@forge/resolver';
import { getByKey, listDecisions, markReviewed, stats, recordMatch, supersede, upsertDecision } from '../db/repo';
import { precedentForIssue } from '../services/precedent';
import { runScan } from '../services/scan';
import { seedSampleData, simulateSixMonths } from '../services/seed';
import { checkAllAssumptions } from '../jobs/staleness';
import { getCurrentUserName, getHumanComments } from '../services/atlassian';
import { askWhy } from '../services/ask';
import { buildRevisit } from '../services/infer';
import { precedentForText } from '../services/precedent';
import { createLabel, formatCreateHint } from '../matching/hint';
import { enableCreateHints } from '../services/uim';
import { probe as twgProbe, userTeams } from '../services/twg';

const resolver = new Resolver();
const siteUrl = (context) => context?.siteUrl;

// ── Issue panel ──────────────────────────────────────────────────────
resolver.define('getPrecedentForIssue', async ({ context }) => {
  const issueKey = context.extension.issue.key;
  return precedentForIssue(issueKey);
});

resolver.define('dismiss', async ({ payload, context }) => {
  await recordMatch(context.extension.issue.key, payload.decisionId, 0, 'dismissed');
  return { ok: true };
});

resolver.define('supersede', async ({ payload, context }) => {
  const old = await getByKey(payload.decisionKey);
  if (!old) throw new Error(`Unknown decision ${payload.decisionKey}`);
  return supersede(old.id, {
    kind: 'decision',
    type: old.type,
    title: payload.title,
    statement: payload.statement,
    rationale: payload.rationale,
    ownerName: payload.ownerName ?? (await getCurrentUserName()),
    ownerAccountId: context.accountId,
    // The new decision stays with the same owning team.
    teamAri: old.team_ari,
    teamName: old.team_name,
    decidedAt: new Date().toISOString(),
    sourceType: 'manual',
    sourceId: `supersedes-${old.dkey}-${Date.now()}`,
    sourceUrl: context.extension?.issue?.key && siteUrl(context)
      ? `${siteUrl(context)}/browse/${context.extension.issue.key}`
      : null,
  });
});

// "Still valid": the owner confirms an outdated-looking decision still holds.
resolver.define('markReviewed', async ({ payload }) => {
  const d = payload.decisionId ? { id: payload.decisionId } : await getByKey(payload.decisionKey);
  if (!d) throw new Error('Unknown decision');
  await markReviewed(d.id);
  return { ok: true };
});

// ── Create dialog (jira:uiModifications) ─────────────────────────────
resolver.define('precedentHintForText', async ({ payload }) => {
  const matches = await precedentForText(String(payload?.text ?? ''), { project: payload?.projectKey });
  return {
    hint: formatCreateHint(matches),
    label: createLabel(matches, payload?.fieldName || 'Summary'),
    count: matches.length,
  };
});

// ── Decisions page ───────────────────────────────────────────────────
resolver.define('enableCreateHints', ({ payload }) => enableCreateHints(payload.projectKey));
resolver.define('twgProbe', ({ context }) => twgProbe(context.accountId));
resolver.define('listDecisions', () => listDecisions());
resolver.define('stats', () => stats());
resolver.define('runScan', ({ context }) => runScan(siteUrl(context)));
resolver.define('seedSampleData', async ({ payload, context }) => {
  const seeded = await seedSampleData(payload.projectKey, siteUrl(context));
  // Turn on the create-time hint for the demo project too (best effort).
  const hints = await enableCreateHints(payload.projectKey).catch((e) => ({ error: e.message }));
  return { ...seeded, createHints: hints };
});
resolver.define('simulateSixMonths', async ({ payload }) => {
  const sim = await simulateSixMonths(payload.projectKey);
  const check = await checkAllAssumptions({ includePeople: true });
  return { ...sim, ...check };
});
// User-triggered, so Teamwork Graph people checks can run as this user.
resolver.define('checkStaleness', () => checkAllAssumptions({ includePeople: true }));
// Teams the current user belongs to (Teamwork Graph), for choosing a decision's owning team.
resolver.define('myTeams', ({ context }) =>
  userTeams(context.accountId).catch((e) => {
    console.error('myTeams failed', e.message);
    return [];
  }));

// ── "Ask why" (issue panel) ─────────────────────────────────────────
resolver.define('askWhy', ({ payload, context }) =>
  askWhy(payload.decisionId, context.extension?.issue?.key ?? null));

// ── Capture (shared by Confluence highlight and the Jira issue action) ─
async function recordCaptured(payload, context, source) {
  return upsertDecision({
    kind: 'decision',
    type: payload.type,
    title: payload.title,
    statement: payload.statement,
    rationale: payload.rationale || null,
    rationaleSource: 'manual',
    ownerName: payload.ownerName ?? (await getCurrentUserName()),
    // From a Jira comment, the decision maker is the comment's author.
    ownerAccountId: payload.ownerAccountId ?? context.accountId,
    teamAri: payload.teamAri ?? null,
    teamName: payload.teamName ?? null,
    revisit: buildRevisit(payload.revisit, payload.revisitIssue),
    decidedAt: new Date().toISOString(),
    ...source,
  });
}

resolver.define('recordFromConfluence', ({ payload, context }) => {
  const content = context.extension?.content;
  return recordCaptured(payload, context, {
    sourceType: 'confluence-highlight',
    sourceId: `${content?.id ?? 'page'}-${Date.now()}`,
    sourceUrl: content?.id && siteUrl(context) ? `${siteUrl(context)}/wiki/pages/viewpage.action?pageId=${content.id}` : null,
  });
});

// Jira issue action: the issue's comments to pick from (as the user).
resolver.define('issueComments', ({ context }) =>
  getHumanComments(context.extension.issue.key, { asUser: true, max: 30 }));

resolver.define('recordFromIssue', ({ payload, context }) => {
  const key = context.extension.issue.key;
  const base = siteUrl(context) ? `${siteUrl(context)}/browse/${key}` : null;
  return recordCaptured(payload, context, {
    sourceType: 'jira-comment',
    sourceId: `${key}#${payload.commentId ?? Date.now()}`,
    sourceUrl: base && payload.commentId ? `${base}?focusedCommentId=${payload.commentId}` : base,
    scopeProject: key.split('-')[0],
  });
});

export const handler = resolver.getDefinitions();
