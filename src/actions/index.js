// Rovo action handlers. Inputs arrive as top-level payload properties.
// These same functions are what we'll expose over MCP (stretch, day 10).
import { upsertDecision } from '../db/repo';
import { precedentForIssue, precedentForText } from '../services/precedent';
import { checkAllAssumptions } from '../jobs/staleness';
import { getCurrentUserName } from '../services/atlassian';

export async function actionGetPrecedent(payload) {
  const matches = await precedentForText(payload.query ?? '');
  console.log(`get-precedent: ${matches.length} match(es) for "${String(payload.query ?? '').slice(0, 80)}"`);
  if (!matches.length) return { found: 0, message: 'No relevant past decisions or rejected ideas found.' };
  return {
    found: matches.length,
    results: matches.map((m) => ({
      key: m.key,
      kind: m.kind,
      title: m.title,
      reason: m.rationale,
      owner: m.owner,
      decidedAt: m.decidedAt,
      source: m.sourceUrl,
      mayBeOutdated: m.kind === 'needs_review',
      evidence: m.evidence,
      confidence: m.confidence,
    })),
  };
}

/** "Brief me on KAN-12": verdicts for one issue before anyone starts work on it. */
export async function actionBriefIssue(payload) {
  const key = String(payload.issueKey ?? '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key)) return { error: 'Please give an issue key like SALES-47.' };
  const matches = await precedentForIssue(key);
  const strong = matches.filter((m) => m.strong);
  console.log(`brief-issue: ${key} → ${strong.length} strong, ${matches.length - strong.length} weak`);
  return {
    issue: key,
    summary: strong.length
      ? `${strong.length} precedent${strong.length > 1 ? 's' : ''} to know before starting ${key}.`
      : `No direct precedent for ${key} — new ground.`,
    precedents: strong.map((m) => ({
      verdict: `${m.verdict.icon} ${m.verdict.headline}`,
      key: m.key,
      title: m.title,
      reason: m.rationale ?? null,
      owner: m.owner ?? null,
      decidedAt: m.decidedAt,
      mayBeOutdated: m.kind === 'needs_review',
      evidence: m.evidence,
      replaces: m.supersedes?.key ?? null,
      source: m.sourceUrl,
    })),
    possiblyRelated: matches.filter((m) => !m.strong).map((m) => ({ key: m.key, title: m.title })),
  };
}

export async function actionRecordDecision(payload) {
  const { dkey } = await upsertDecision({
    kind: 'decision',
    type: payload.type ?? 'product',
    title: payload.title,
    statement: payload.statement,
    rationale: payload.rationale ?? null,
    ownerName: await getCurrentUserName(),
    decidedAt: new Date().toISOString(),
    sourceType: 'rovo',
    sourceId: `rovo-${Date.now()}`,
  });
  console.log(`record-decision: recorded ${dkey}`);
  return { recorded: dkey };
}

export async function actionCheckStaleness(payload) {
  const result = await checkAllAssumptions({ decisionKey: payload.decisionKey || undefined });
  console.log(`check-staleness: checked ${result.checked}, flagged ${result.flagged.length}`);
  return result;
}
