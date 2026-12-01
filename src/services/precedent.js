import { activeCandidates, dismissedFor, recordMatch } from '../db/repo';
import { scoreCandidates } from '../matching/match';
import { adfToText, getIssue } from './atlassian';

const shape = ({ candidate: c, confidence, why }) => ({
  id: c.id,
  key: c.dkey,
  kind: c.status === 'needs_review' ? 'needs_review' : c.kind, // 'rejected' | 'decision' | 'needs_review'
  title: c.title,
  statement: c.statement,
  rationale: c.rationale,
  noReason: !c.rationale,
  occurrences: Number(c.occurrences ?? 1),
  owner: c.owner_name,
  decidedAt: c.decided_at,
  sourceUrl: c.source_url,
  sourceId: c.source_id,
  assumption: c.assumption,
  evidence: c.status === 'needs_review' && c.observed_value != null
    ? `${c.observed_value} vs threshold ${c.threshold}`
    : null,
  confidence,
  why: `Shared terms: ${why.slice(0, 5).join(', ')}`,
});

/** Precedent for free text (Rovo action, MCP). */
export async function precedentForText(text, opts = {}) {
  const candidates = await activeCandidates();
  return scoreCandidates({ text, project: opts.project }, candidates).map(shape);
}

/** Precedent for a Jira issue (issue panel). Excludes the issue itself and dismissed items. */
export async function precedentForIssue(issueKey) {
  const issue = await getIssue(issueKey, { asUser: true });
  const text = [issue.fields.summary, adfToText(issue.fields.description), ...(issue.fields.labels ?? [])].join(' ');
  const [candidates, dismissed] = await Promise.all([activeCandidates(), dismissedFor(issueKey)]);
  const isSelf = (c) =>
    c.source_id === issueKey || String(c.related_keys ?? '').split(',').includes(issueKey);
  const pool = candidates.filter((c) => !isSelf(c) && !dismissed.includes(c.id));
  const matches = scoreCandidates({ text, project: issue.fields.project?.key }, pool).map(shape);
  await Promise.all(matches.map((m) => recordMatch(issueKey, m.id, m.confidence)));
  return matches;
}
