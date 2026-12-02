// Matching v0: keyword pre-filter + overlap score.
// Day 4–5 plan: keep this as the cheap pre-filter, then let Rovo (or Forge LLM
// as a fallback) judge the top candidates and write the "why".

const STOPWORDS = new Set(
  `a an the and or but if then else for to of in on at by with from as is are was were be been being
   this that these those it its we our you your they their i me my not no do does did can could should
   would will shall may might must have has had add new support allow make use using via into out up
   please need needs want wants feature request issue task story bug fix update
   let lets get gets see also like would able so just some any more most other via`.split(/\s+/),
);

export const NO_REASON_PENALTY = 15;
// Matches at or above this get a verdict ("Rejected before…"); weaker ones are
// shown quietly as "possibly related" so near-topic proposals don't raise alarms.
export const STRONG_MATCH = 50;
export const MIN_SHARED_TERMS = 2;
export const PROPOSAL_WEIGHT = 0.6; // vs 0.4 for title coverage

/**
 * Light English suffix stripping so "requests"/"requesting"/"requested" → "request".
 * Deliberately conservative: only strips when a reasonable stem (4+ chars) remains.
 */
export function stem(w) {
  if (w.length <= 4) return w;
  if (w.endsWith('ies') && w.length > 5) return `${w.slice(0, -3)}y`;
  for (const suffix of ['ing', 'ed']) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 4) return w.slice(0, -suffix.length);
  }
  if (/(sses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

// Words that mean the same thing in feature requests. Each group maps to one
// canonical term, applied after stemming to both the proposal and the precedent.
const SYNONYM_GROUPS = [
  ['csv', 'spreadsheet', 'excel', 'xlsx', 'xls'],
  ['export', 'download', 'extract'],
  ['self-host', 'self-hosted', 'selfhost', 'on-prem', 'on-premise', 'on-premises', 'onprem'],
  ['mobile', 'phone', 'smartphone', 'ios', 'android', 'iphone'],
  ['laptop', 'notebook', 'macbook'],
  ['mongodb', 'mongo', 'nosql'],
  ['postgres', 'postgresql', 'sql'],
  ['session', 'sessions'],
  ['slack', 'chat'],
  ['team', 'msteam'],
  ['free', 'freemium'],
  ['tier', 'plan'],
  ['vendor', 'provider', 'supplier'],
  ['email', 'newsletter', 'e-mail'],
  ['analytic', 'analytics', 'insight'],
  ['approve', 'approval', 'sign-off', 'signoff'],
  ['expense', 'reimbursement', 'spend'],
  ['intern', 'internship', 'trainee'],
  ['sso', 'saml', 'okta', 'single-sign-on'],
  ['migrate', 'migration', 'move', 'switch', 'replace'],
  ['customer', 'client'],
  ['price', 'pricing', 'cost'],
  ['onboard', 'onboarding'],
  ['hardware', 'device', 'equipment'],
];
const CANONICAL = new Map();
for (const group of SYNONYM_GROUPS) for (const w of group) CANONICAL.set(w, group[0]);

/** Stem, then fold synonyms onto one canonical term. */
export const normalizeTerm = (w) => {
  const s = stem(w);
  return CANONICAL.get(s) ?? CANONICAL.get(w) ?? s;
};

export function extractKeywords(text = '') {
  const words = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

/**
 * Score candidates against a proposal.
 * @param {{text: string, project?: string}} proposal
 * @param {Array<{id, keywords: string, scope_project?: string}>} candidates
 * @returns sorted [{candidate, confidence (0–100), why: string[]}]
 */
export function scoreCandidates(proposal, candidates, { minConfidence = 35, limit = 5 } = {}) {
  const terms = new Set(extractKeywords(proposal.text).map(normalizeTerm));
  if (!terms.size) return [];

  return candidates
    .map((c) => {
      const ck = new Set(String(c.keywords ?? '').split(/\s+/).filter(Boolean).map(normalizeTerm));
      const shared = [...terms].filter((t) => ck.has(t));
      // One shared word ("customer", "reports") is too weak a signal on its own.
      if (shared.length < Math.min(MIN_SHARED_TERMS, terms.size)) return null;
      // Share of the proposal's terms covered, weighted toward rarer/longer terms.
      const weight = (t) => Math.min(1 + t.length / 8, 2);
      const covered = shared.reduce((s, t) => s + weight(t), 0);
      const total = [...terms].reduce((s, t) => s + weight(t), 0);
      const proposalCoverage = covered / total;
      // How much of the precedent's *title* the proposal covers. A real repeat matches
      // the title; sharing generic words buried in the rationale ("customer", "report")
      // does not. Without a title, fall back to proposal coverage alone.
      const titleTerms = [...new Set(extractKeywords(c.title ?? '').map(normalizeTerm))];
      const titleCoverage = titleTerms.length
        ? titleTerms.filter((t) => terms.has(t)).length / titleTerms.length
        : proposalCoverage;
      // The overlap must be anchored in the precedent's title, not only its reasoning
      // ("report rendering" vs "PDFs are rendered in-region"): two shared title words,
      // or half the title, or one title word plus most of the proposal.
      const titleShared = titleTerms.filter((t) => terms.has(t)).length;
      const anchored = titleShared >= 2 || titleCoverage >= 0.5 || (titleShared >= 1 && proposalCoverage > 0.5);
      if (titleTerms.length && !anchored) return null;
      let confidence = Math.round(
        (PROPOSAL_WEIGHT * proposalCoverage + (1 - PROPOSAL_WEIGHT) * titleCoverage) * 100,
      );
      // Same-project bonus only strengthens real title matches; it never rescues a weak one.
      if (proposal.project && c.scope_project === proposal.project && titleCoverage >= 0.5) confidence += 10;
      // A precedent without a recorded reason is less useful — rank it lower.
      if (!c.rationale) confidence -= NO_REASON_PENALTY;
      confidence = Math.min(confidence, 99);
      return { candidate: c, confidence, why: shared };
    })
    .filter((m) => m && m.confidence >= minConfidence)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);
}
