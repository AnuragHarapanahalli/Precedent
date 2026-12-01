// Matching v0: keyword pre-filter + overlap score.
// Day 4–5 plan: keep this as the cheap pre-filter, then let Rovo (or Forge LLM
// as a fallback) judge the top candidates and write the "why".

const STOPWORDS = new Set(
  `a an the and or but if then else for to of in on at by with from as is are was were be been being
   this that these those it its we our you your they their i me my not no do does did can could should
   would will shall may might must have has had add new support allow make use using via into out up
   please need needs want wants feature request issue task story bug fix update`.split(/\s+/),
);

export const NO_REASON_PENALTY = 15;
export const MIN_SHARED_TERMS = 2;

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
  const terms = new Set(extractKeywords(proposal.text));
  if (!terms.size) return [];

  return candidates
    .map((c) => {
      const ck = new Set(String(c.keywords ?? '').split(/\s+/).filter(Boolean));
      const shared = [...terms].filter((t) => ck.has(t));
      // One shared word ("customer", "reports") is too weak a signal on its own.
      if (shared.length < Math.min(MIN_SHARED_TERMS, terms.size)) return null;
      // Share of the proposal's terms covered, weighted toward rarer/longer terms.
      const weight = (t) => Math.min(1 + t.length / 8, 2);
      const covered = shared.reduce((s, t) => s + weight(t), 0);
      const total = [...terms].reduce((s, t) => s + weight(t), 0);
      let confidence = Math.round((covered / total) * 100);
      if (proposal.project && c.scope_project === proposal.project) confidence += 10;
      // A precedent without a recorded reason is less useful — rank it lower.
      if (!c.rationale) confidence -= NO_REASON_PENALTY;
      confidence = Math.min(confidence, 99);
      return { candidate: c, confidence, why: shared };
    })
    .filter((m) => m && m.confidence >= minConfidence)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit);
}
