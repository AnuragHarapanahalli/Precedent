// Pure helpers that get decisions and reasons out of what teams already wrote,
// so Precedent doesn't depend on anyone documenting things specially.
// No Forge imports → unit-testable.
import { isUsefulReason } from './scan-grouping.js';

// Words that signal a sentence explains *why* something was decided or declined.
const CAUSAL = /\b(because|since|due to|as we|instead|rather than|in favou?r of|out of scope|not worth|too (?:expensive|costly|risky|slow|complex)|no (?:budget|capacity|demand)|won'?t|will not|decided|decision|policy|duplicate|already (?:exists|covered|have)|not (?:a priority|planned|needed|feasible|possible)|deprioriti[sz]ed|conflicts? with|blocked by|replaced by|superseded)\b/i;
const MAX_REASON = 240;

const sentences = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);

const clip = (s) => (s.length > MAX_REASON ? `${s.slice(0, MAX_REASON - 1).trimEnd()}…` : s);

/**
 * Best "why" sentence from free text (comments, description), newest text first.
 * Returns null when nothing reads like a reason.
 */
export function extractReasonSentence(texts) {
  for (const text of texts) {
    for (const s of sentences(text)) {
      if (CAUSAL.test(s) && isUsefulReason(s)) return clip(s);
    }
  }
  return null;
}

/**
 * A reason implied by Jira issue links on a declined issue, e.g. "Duplicate of KAN-3: …".
 * `links` is the issue's `fields.issuelinks` array.
 */
export function reasonFromLinks(links = []) {
  for (const l of links) {
    const type = l.type ?? {};
    const name = `${type.name ?? ''} ${type.inward ?? ''} ${type.outward ?? ''}`.toLowerCase();
    const other = l.outwardIssue ?? l.inwardIssue;
    if (!other?.key) continue;
    const title = other.fields?.summary ? `: ${other.fields.summary}` : '';
    // Outward "duplicates X" means this issue duplicates X.
    if (/duplicate/.test(name) && l.outwardIssue) return `Duplicate of ${other.key}${title}`;
    if (/supersede|replace/.test(name)) return `Superseded by ${other.key}${title}`;
    if (/block/.test(name) && l.inwardIssue) return `Blocked by ${other.key}${title}`;
  }
  return null;
}

/** Who moved an issue to its resolution, from the changelog ("histories"). */
export function resolverFromChangelog(histories = []) {
  const ordered = [...histories].sort((a, b) => String(b.created).localeCompare(String(a.created)));
  for (const h of ordered) {
    if ((h.items ?? []).some((i) => i.field === 'resolution' && i.toString)) {
      return h.author?.accountType === 'app' ? null : { name: h.author?.displayName ?? null, accountId: h.author?.accountId ?? null };
    }
  }
  return null;
}

const stripTags = (html) =>
  String(html)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Decisions written down in a Confluence page (storage format):
 *  - Confluence decision items (the built-in "decision" list)
 *  - list items / paragraphs under a "Decisions" heading (e.g. the meeting-notes template)
 */
export function parseMeetingDecisions(storage = '') {
  const found = [];
  const add = (t) => {
    const text = stripTags(t);
    if (text.length >= 8 && !found.includes(text)) found.push(text);
  };

  // 1) Built-in decision items.
  const itemRe = /<ac:adf-node[^>]*type="decision-item"[^>]*>([\s\S]*?)<\/ac:adf-node>/gi;
  for (const m of storage.matchAll(itemRe)) {
    const content = m[1].match(/<ac:adf-content>([\s\S]*?)<\/ac:adf-content>/i);
    add(content ? content[1] : m[1].replace(/<ac:adf-attribute[\s\S]*?<\/ac:adf-attribute>/gi, ''));
  }

  // 2) Content under a heading that mentions "Decision(s)", up to the next heading.
  const headingRe = /<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const headings = [...storage.matchAll(headingRe)];
  headings.forEach((h, i) => {
    if (!/decision/i.test(stripTags(h[2]))) return;
    const start = h.index + h[0].length;
    const end = i + 1 < headings.length ? headings[i + 1].index : storage.length;
    const section = storage.slice(start, end);
    const items = [...section.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => m[1]);
    const paras = items.length ? [] : [...section.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => m[1]);
    [...items, ...paras].forEach(add);
  });

  return found;
}

/** Date assumption: due once `now` reaches the revisit date. */
export function isRevisitDue(revisitOn, now = new Date()) {
  const d = new Date(revisitOn);
  return !Number.isNaN(d.getTime()) && now.getTime() >= d.getTime();
}

/**
 * The revisit check chosen in a capture form:
 *   'none' | '3m' | '6m' | '12m' → revisit_date;  'issue' + key → milestone.
 */
export function buildRevisit(option, issueKey, now = new Date()) {
  const months = { '3m': 3, '6m': 6, '12m': 12 }[option];
  if (months) {
    const target = monthsFrom(months, now);
    return { kind: 'revisit_date', target, description: `Revisit after ${target}` };
  }
  const key = String(issueKey ?? '').trim().toUpperCase();
  if (option === 'issue' && /^[A-Z][A-Z0-9]+-\d+$/.test(key)) {
    return { kind: 'milestone', target: key, description: `Revisit when ${key} is done` };
  }
  return null;
}

/** ISO date `months` from `from` (negative = in the past). */
export function monthsFrom(months, from = new Date()) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}
