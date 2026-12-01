import Resolver from '@forge/resolver';
import { getByKey, listDecisions, setStatus, stats, recordMatch, supersede, upsertDecision } from '../db/repo';
import { precedentForIssue } from '../services/precedent';
import { runScan } from '../services/scan';
import { seedSampleData, simulateSixMonths } from '../services/seed';
import { checkAllAssumptions } from '../jobs/staleness';
import { getCurrentUserName } from '../services/atlassian';
import { precedentForText } from '../services/precedent';
import { formatCreateHint } from '../matching/hint';
import { enableCreateHints } from '../services/uim';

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
    decidedAt: new Date().toISOString(),
    sourceType: 'manual',
    sourceId: `supersedes-${old.dkey}-${Date.now()}`,
    sourceUrl: context.extension?.issue?.key && siteUrl(context)
      ? `${siteUrl(context)}/browse/${context.extension.issue.key}`
      : null,
  });
});

resolver.define('markReviewed', async ({ payload }) => {
  const d = await getByKey(payload.decisionKey);
  await setStatus(d.id, 'active');
  return { ok: true };
});

// ── Create dialog (jira:uiModifications) ─────────────────────────────
resolver.define('precedentHintForText', async ({ payload }) => {
  const matches = await precedentForText(String(payload?.text ?? ''), { project: payload?.projectKey });
  return { hint: formatCreateHint(matches), count: matches.length };
});

// ── Decisions page ───────────────────────────────────────────────────
resolver.define('enableCreateHints', ({ payload }) => enableCreateHints(payload.projectKey));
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
  const check = await checkAllAssumptions();
  return { ...sim, ...check };
});
resolver.define('checkStaleness', () => checkAllAssumptions());

// ── Confluence capture ───────────────────────────────────────────────
resolver.define('recordFromConfluence', async ({ payload, context }) => {
  const content = context.extension?.content;
  return upsertDecision({
    kind: 'decision',
    type: payload.type,
    title: payload.title,
    statement: payload.statement,
    rationale: payload.rationale,
    ownerName: payload.ownerName ?? (await getCurrentUserName()),
    decidedAt: new Date().toISOString(),
    sourceType: 'confluence-highlight',
    sourceId: `${content?.id ?? 'page'}-${Date.now()}`,
    sourceUrl: content?.id && siteUrl(context) ? `${siteUrl(context)}/wiki/pages/viewpage.action?pageId=${content.id}` : null,
  });
});

export const handler = resolver.getDefinitions();
