import { activeCandidates, dismissedFor, recordMatches } from '../db/repo';
import { scoreCandidates } from '../matching/match';
import { isStrong, verdictFor } from '../matching/hint';
import { adfToText, getIssue } from './atlassian';

// Adds the plain-language verdict and whether the match is strong enough to show one.
const shape = (match) => {
  const p = baseShape(match);
  return { ...p, strong: isStrong(p), verdict: verdictFor(p) };
};

const baseShape = ({ candidate: c, confidence, why }) => ({
  id: c.id,
  key: c.dkey,
  kind: c.status === 'needs_review' ? 'needs_review' : c.kind, // 'rejected' | 'decision' | 'needs_review'
  title: c.title,
  statement: c.statement,
  rationale: c.rationale,
  noReason: !c.rationale,
  // Where the reason came from, so people can judge how much to trust it.
  reasonSource: c.rationale ? c.rationale_source ?? null : null,
  // "Ask why" is possible when the precedent points at a Jira issue.
  canAsk: !c.rationale && Boolean(
    String(c.related_keys ?? '').split(',').filter(Boolean)[0]
      || (c.source_type === 'sample' && c.source_id),
  ),
  askedAt: c.ask_open_since ?? null,
  supersedes: c.supersedes_key
    ? { key: c.supersedes_key, title: c.supersedes_title, decidedAt: c.supersedes_date }
    : null,
  occurrences: Number(c.occurrences ?? 1),
  owner: c.owner_name,
  team: c.team_name ?? null,
  decidedAt: c.decided_at,
  sourceUrl: c.source_url,
  sourceId: c.source_id,
  assumption: c.assumption,
  evidence: c.status !== 'needs_review'
    ? null
    : c.evidence ?? (c.observed_value != null ? `${c.observed_value} vs threshold ${c.threshold}` : null),
  confidence,
  why: `Matched on: ${why.slice(0, 5).join(', ')}`,
});

/** Precedent for free text (Rovo action, MCP). */
export async function precedentForText(text, opts = {}) {
  const candidates = await activeCandidates();
  return scoreCandidates({ text, project: opts.project }, candidates).map(shape);
}

/** Precedent for a Jira issue (issue panel). Excludes the issue itself and dismissed items. */
export async function precedentForIssue(issueKey) {
  const t0 = Date.now();
  // Independent lookups run in parallel.
  const [issue, candidates, dismissed] = await Promise.all([
    getIssue(issueKey, { asUser: true }),
    activeCandidates(),
    dismissedFor(issueKey),
  ]);
  const t1 = Date.now();
  const text = [issue.fields.summary, adfToText(issue.fields.description), ...(issue.fields.labels ?? [])].join(' ');
  const isSelf = (c) =>
    c.source_id === issueKey || String(c.related_keys ?? '').split(',').includes(issueKey);
  const pool = candidates.filter((c) => !isSelf(c) && !dismissed.includes(c.id));
  const matches = scoreCandidates({ text, project: issue.fields.project?.key }, pool).map(shape);
  await recordMatches(issueKey, matches);
  console.log(`precedentForIssue ${issueKey}: lookups ${t1 - t0}ms, total ${Date.now() - t0}ms, ${candidates.length} candidates, ${matches.length} matches`);
  return matches;
}
