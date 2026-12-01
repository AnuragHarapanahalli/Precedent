// Formats precedent matches as the short text shown under the Summary field in
// Jira's Create dialog (UI modifications can only set a plain-text description).

const LABEL = {
  rejected: 'Rejected before',
  decision: 'Decision in place',
  needs_review: 'Decision may be outdated',
};

const MAX_REASON = 140;
const trim = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const monthYear = (d) => {
  const t = d ? new Date(d) : null;
  return t && !Number.isNaN(t.getTime())
    ? t.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : null;
};

/** One line per precedent, at most `max`. Returns null when there is nothing to show. */
export function formatCreateHint(matches, { max = 2 } = {}) {
  if (!matches?.length) return null;
  const lines = matches.slice(0, max).map((m) => {
    const when = monthYear(m.decidedAt);
    const head = `⚠ ${LABEL[m.kind] ?? 'Precedent'} · ${m.key}${when ? ` · ${when}` : ''}: ${m.title}`;
    const times = m.occurrences > 1 ? ` (rejected ${m.occurrences}×)` : '';
    const why = m.rationale ? ` — Why: ${trim(m.rationale, MAX_REASON)}` : ' — No reason recorded';
    const owner = m.owner ? ` — Owner: ${m.owner}` : '';
    return `${head}${times}${why}${owner}`;
  });
  const more = matches.length > max ? ` (+${matches.length - max} more in the Precedent panel after creating)` : '';
  return `${lines.join('  |  ')}${more}`;
}
