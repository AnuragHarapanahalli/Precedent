// Verdicts: one plain-language line per precedent, used by the Create dialog,
// the sidebar and the card. Only strong matches get a verdict; weaker ones are
// "possibly related". Pure functions → unit-tested.
import { STRONG_MATCH } from './match.js';

const MAX_REASON = 140;
const trim = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const monthYear = (d) => {
  const t = d ? new Date(d) : null;
  return t && !Number.isNaN(t.getTime())
    ? t.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : null;
};

/** The gist of a reason: its first clause, short enough for a label. */
export function shortReason(reason, max = 48) {
  if (!reason) return null;
  const first = String(reason).split(/(?<=[.;:!?])\s|\s[—–-]\s/)[0].replace(/[.;:!?]+$/, '').trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 10)).trimEnd()}…`;
}

export const isStrong = (m) => (m?.confidence ?? 0) >= STRONG_MATCH;

/**
 * { tone, icon, headline } for one precedent.
 *   rejected     → "Don't redo this — rejected for <reason>"
 *   needs_review → "Decision may be outdated — <evidence>"
 *   decision     → "Decision in place — <title>"
 */
export function verdictFor(m) {
  const reason = shortReason(m.rationale, 72);
  if (m.kind === 'needs_review') {
    return { tone: 'warning', icon: '⚠', headline: `Decision may be outdated — ${shortReason(m.evidence, 70) ?? 'an assumption no longer holds'}` };
  }
  if (m.kind === 'rejected') {
    return {
      tone: 'danger',
      icon: '⛔',
      headline: reason ? `Don't redo this — rejected: ${reason}` : 'Rejected before — reason unknown',
    };
  }
  return { tone: 'info', icon: '📌', headline: `Decision in place — ${trim(m.title, 60)}` };
}

const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * Label for the Summary field in the Create dialog (the description hides behind ⓘ,
 * so the label must carry the message on its own). Null when nothing is strong.
 */
export function createLabel(matches, fieldName = 'Summary') {
  const top = (matches ?? []).filter(isStrong)[0];
  if (!top) return null;
  const when = monthYear(top.decidedAt);
  const reason = shortReason(top.rationale, 40);
  const more = (matches ?? []).filter(isStrong).length - 1;
  const title = `“${trim(top.title, 36)}”`;
  let text;
  if (top.kind === 'rejected') text = `⛔ Rejected${when ? ` ${when}` : ''}: ${title}${reason ? ` (${lowerFirst(reason)})` : ''}`;
  else if (top.kind === 'needs_review') text = `⚠ Outdated decision: ${title}`;
  else text = `📌 Decided${when ? ` ${when}` : ''}: ${title}`;
  return `${fieldName} — ${text}${more > 0 ? ` +${more}` : ''} · see ⓘ`;
}

/** The ⓘ text: strong precedents in full, then a short "possibly related" tail. */
export function formatCreateHint(matches, { max = 2 } = {}) {
  if (!matches?.length) return null;
  const strong = matches.filter(isStrong);
  const weak = matches.filter((m) => !isStrong(m));
  const lines = strong.slice(0, max).map((m) => {
    const v = verdictFor(m);
    const when = monthYear(m.decidedAt);
    const times = m.occurrences > 1 ? ` (rejected ${m.occurrences}×)` : '';
    const why = m.rationale ? ` — Why: ${trim(m.rationale, MAX_REASON)}` : ' — No reason recorded';
    const owner = m.owner ? ` — Owner: ${m.owner}` : '';
    return `${v.icon} ${m.key}${when ? ` · ${when}` : ''}: ${m.title}${times}${why}${owner}`;
  });
  const related = weak.length ? `Possibly related: ${weak.slice(0, 3).map((m) => m.key).join(', ')}` : '';
  const more = strong.length > max ? ` (+${strong.length - max} more in the Precedent panel after creating)` : '';
  const text = [lines.join('  |  ') + more, related].filter(Boolean).join('  ·  ');
  return text || null;
}
