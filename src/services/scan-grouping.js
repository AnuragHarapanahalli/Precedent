// Pure helpers for the install scan (no Forge imports, so they're unit-testable).

// Comments that look like notifications or acknowledgements, not an explanation.
const NOT_A_REASON = [
  /has been changed to (a )?status/i,
  /status of (completed|done|resolved|closed)/i,
  /we.?re working on it/i,
  /^(thanks|thank you|thx|ok|okay|done|noted|looks (great|good)|lgtm|\+1)\b/i,
  /^(apologies|sorry)\b.{0,40}$/i,
];
const MIN_REASON_LENGTH = 20;

/** True when a comment plausibly explains *why* something was rejected or decided. */
export function isUsefulReason(text = '') {
  const t = String(text).trim();
  return t.length >= MIN_REASON_LENGTH && !NOT_A_REASON.some((re) => re.test(t));
}

export const normalizeSummary =(s = '') =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Pull the DACI header fields out of a Confluence search excerpt, which looks like
 * "Status\ndecided\nImpact\nHigh\n...Driver\nAlana Grant\nApprover\nJennifer Evans (Sales)\n...Outcome\nOption 3".
 */
export function parseDaciExcerpt(excerpt = '') {
  const lines = String(excerpt).split('\n').map((l) => l.trim()).filter(Boolean);
  const after = (label) => {
    const i = lines.findIndex((l) => l.toLowerCase() === label);
    return i >= 0 && lines[i + 1] ? lines[i + 1].replace(/^\+\s*/, '') : undefined;
  };
  const due = after('due date');
  return {
    status: after('status'),
    impact: after('impact'),
    driver: after('driver'),
    approver: after('approver'),
    outcome: after('outcome'),
    dueDate: due && !Number.isNaN(Date.parse(due)) ? due : undefined,
  };
}

/** Group Won't-Do issues by normalized summary (newest first inside each group). */
export function groupRejections(issues) {
  const groups = new Map();
  for (const issue of issues) {
    const k = normalizeSummary(issue.fields.summary);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(issue);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => String(b.fields.resolutiondate).localeCompare(String(a.fields.resolutiondate)));
  }
  return groups;
}
