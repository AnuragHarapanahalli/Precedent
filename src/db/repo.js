import { sql } from '@forge/sql';
import { randomUUID } from 'node:crypto';
import { ensureSchema } from './migrations';
import { extractKeywords } from '../matching/match';

const q = async (query, params = []) => {
  await ensureSchema();
  const stmt = sql.prepare(query);
  const res = await (params.length ? stmt.bindParams(...params) : stmt).execute();
  return res.rows ?? [];
};

const toDate = (d) => (d ? new Date(d).toISOString().slice(0, 19).replace('T', ' ') : null);

async function nextKey() {
  const [row] = await q('SELECT MAX(CAST(SUBSTRING(dkey, 5) AS UNSIGNED)) AS n FROM decision');
  return `DEC-${Number(row?.n ?? 0) + 1}`;
}

/** Remove harvested rows from older scan formats (one row per issue, before grouping). */
export const deleteUngroupedScanRows = () =>
  q("DELETE FROM decision WHERE source_type = 'jira-wontdo' AND source_id NOT LIKE 'group:%'");

/**
 * Insert a decision or rejected idea. Upserts on (source_type, source_id) so
 * re-running the install scan never creates duplicates.
 */
export async function upsertDecision(d) {
  if (d.sourceId) {
    const [existing] = await q(
      'SELECT id, dkey FROM decision WHERE source_type = ? AND source_id = ?',
      [d.sourceType, d.sourceId],
    );
    if (existing) {
      // Re-scan: refresh the grouped counts. Harvested rows (replaceReason) take the
      // freshly computed reason/owner, so a reason later judged invalid is cleared;
      // otherwise only fill in values that were missing.
      // A reason someone gave via "Ask why" is never overwritten by a re-scan.
      const keepAsked = "rationale_source = 'asked'";
      const pick = (col) => (d.replaceReason ? `IF(${keepAsked}, ${col}, ?)` : `COALESCE(?, ${col})`);
      await q(
        `UPDATE decision SET occurrences = ?, related_keys = ?, rationale = ${pick('rationale')},
           rationale_source = ${pick('rationale_source')}, owner_name = ${pick('owner_name')},
           owner_account_id = ${pick('owner_account_id')}, source_url = COALESCE(?, source_url) WHERE id = ?`,
        [
          d.occurrences ?? 1, d.relatedKeys ?? null, d.rationale ?? null, d.rationale ? d.rationaleSource ?? null : null,
          d.ownerName ?? null, d.ownerAccountId ?? null, d.sourceUrl ?? null, existing.id,
        ],
      );
      return { id: existing.id, dkey: existing.dkey, created: false };
    }
  }
  const id = randomUUID();
  const dkey = await nextKey();
  const keywords = extractKeywords(`${d.title} ${d.statement ?? ''} ${d.rationale ?? ''}`).join(' ');
  await q(
    `INSERT INTO decision
      (id, dkey, title, statement, rationale, type, kind, status, owner_name, decided_at,
       source_type, source_id, source_url, scope_project, keywords, occurrences, related_keys,
       owner_account_id, team_ari, team_name, rationale_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, dkey, d.title, d.statement ?? null, d.rationale ?? null, d.type ?? 'product',
      d.kind ?? 'decision', d.ownerName ?? null, toDate(d.decidedAt),
      d.sourceType, d.sourceId ?? null, d.sourceUrl ?? null, d.scopeProject ?? null, keywords,
      d.occurrences ?? 1, d.relatedKeys ?? null,
      d.ownerAccountId ?? null, d.teamAri ?? null, d.teamName ?? null,
      d.rationale ? d.rationaleSource ?? 'manual' : null,
    ],
  );
  // Optional revisit check chosen at capture time: { kind: 'revisit_date' | 'milestone', target, description }.
  if (d.revisit?.kind && d.revisit?.target) {
    await addAssumption(id, d.revisit);
  }
  // A decision owned by a team gets a people check: "the decision maker is still in that team".
  if (d.teamAri && d.ownerAccountId) {
    await addAssumption(id, {
      kind: 'owner_in_team',
      description: `${d.ownerName ?? 'The decision maker'} is still in ${d.teamName ?? 'the owning team'}`,
    });
  }
  return { id, dkey, created: true };
}

/**
 * Decisions with their headline assumption (a broken one first) and whether an
 * "Ask why" is waiting for an answer. A decision can have several assumptions
 * (e.g. owning team + revisit date), so they are merged here rather than joined.
 */
async function decisionsWithAssumptions(where = '') {
  const [decisions, assumptions, asks] = await Promise.all([
    q(`SELECT * FROM decision ${where} ORDER BY decided_at DESC`),
    q('SELECT * FROM assumption'),
    q("SELECT decision_id, MAX(created_at) AS asked_at FROM ask_request WHERE status = 'open' GROUP BY decision_id"),
  ]);
  const byDecision = new Map();
  for (const a of assumptions) {
    if (!byDecision.has(a.decision_id)) byDecision.set(a.decision_id, []);
    byDecision.get(a.decision_id).push(a);
  }
  const askedAt = new Map(asks.map((r) => [r.decision_id, r.asked_at]));
  // Supersede history: which earlier decision each one replaced.
  const all = where ? await q('SELECT id, dkey, title, decided_at, superseded_by FROM decision WHERE superseded_by IS NOT NULL') : decisions;
  const replaced = new Map(all.filter((x) => x.superseded_by).map((x) => [x.superseded_by, x]));
  return decisions.map((d) => {
    const prev = replaced.get(d.id);
    const list = byDecision.get(d.id) ?? [];
    const a = list.find((x) => Number(x.broken)) ?? list[0];
    return {
      ...d,
      assumption: a?.description ?? null,
      assumption_kind: a?.kind ?? null,
      assumption_count: list.length,
      observed_value: a?.observed_value ?? null,
      threshold: a?.threshold ?? null,
      broken: a?.broken ?? null,
      evidence: a?.evidence ?? null,
      ask_open_since: askedAt.get(d.id) ?? null,
      supersedes_key: prev?.dkey ?? null,
      supersedes_title: prev?.title ?? null,
      supersedes_date: prev?.decided_at ?? null,
    };
  });
}

export const listDecisions = () => decisionsWithAssumptions();
export const activeCandidates = () => decisionsWithAssumptions("WHERE status IN ('active', 'needs_review')");

export const getByKey = async (dkey) => (await q('SELECT * FROM decision WHERE dkey = ?', [dkey]))[0];
export const getById = async (id) => (await q('SELECT * FROM decision WHERE id = ?', [id]))[0];

export async function addAssumption(decisionId, {
  kind = 'jql_threshold', description, jql = null, threshold = null, target = null,
}) {
  await q(
    'INSERT INTO assumption (id, decision_id, kind, description, jql, threshold, target) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [randomUUID(), decisionId, kind, description, jql, threshold, target],
  );
}

// ── "Ask why" ─────────────────────────────────────────────────────────
export async function createAsk({ decisionId, sourceIssueKey, askedFromKey, askedAccountId, commentId }) {
  await q(
    `INSERT INTO ask_request (id, decision_id, source_issue_key, asked_from_key, asked_account_id, comment_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [randomUUID(), decisionId, sourceIssueKey, askedFromKey ?? null, askedAccountId ?? null, commentId ?? null],
  );
}

export const openAsksForIssue = (issueKey) =>
  q("SELECT * FROM ask_request WHERE source_issue_key = ? AND status = 'open'", [issueKey]);

/** Store the answer as the decision's reason and close every open ask for it. */
export async function answerAsk(decisionId, { reason, ownerName, ownerAccountId }) {
  await q(
    `UPDATE decision SET rationale = ?, rationale_source = 'asked',
       owner_name = COALESCE(owner_name, ?), owner_account_id = COALESCE(owner_account_id, ?) WHERE id = ?`,
    [reason, ownerName ?? null, ownerAccountId ?? null, decisionId],
  );
  await q("UPDATE ask_request SET status = 'answered' WHERE decision_id = ? AND status = 'open'", [decisionId]);
}

export const listAssumptions = () =>
  q(`SELECT a.*, d.dkey, d.title, d.owner_name, d.owner_account_id, d.team_ari, d.team_name, d.reviewed_at
     FROM assumption a JOIN decision d ON d.id = a.decision_id
     WHERE d.status IN ('active', 'needs_review')`);

export async function updateAssumption(id, value, broken, evidence = null) {
  await q(
    'UPDATE assumption SET observed_value = ?, broken = ?, evidence = ?, last_checked = NOW() WHERE id = ?',
    [value, broken, evidence, id],
  );
}

export const setStatus = (decisionId, status) =>
  q('UPDATE decision SET status = ? WHERE id = ?', [status, decisionId]);

/** "Still valid": back to active, and remember when it was reviewed. */
export const markReviewed = (decisionId) =>
  q("UPDATE decision SET status = 'active', reviewed_at = NOW() WHERE id = ?", [decisionId]);

export async function supersede(oldId, newDecision) {
  const created = await upsertDecision(newDecision);
  await q("UPDATE decision SET status = 'superseded', superseded_by = ? WHERE id = ?", [created.id, oldId]);
  return created;
}

export async function recordMatch(issueKey, decisionId, confidence, verdict = 'shown') {
  await q(
    `INSERT INTO match_event (id, issue_key, decision_id, confidence, verdict) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE verdict = IF(verdict = 'shown', VALUES(verdict), verdict)`,
    [randomUUID(), issueKey, decisionId, confidence, verdict],
  );
}

/** Record all matches shown for an issue in a single statement. */
export async function recordMatches(issueKey, matches) {
  if (!matches.length) return;
  const placeholders = matches.map(() => "(?, ?, ?, ?, 'shown')").join(', ');
  const params = matches.flatMap((m) => [randomUUID(), issueKey, m.id, m.confidence]);
  await q(
    `INSERT INTO match_event (id, issue_key, decision_id, confidence, verdict) VALUES ${placeholders}
     ON DUPLICATE KEY UPDATE confidence = VALUES(confidence)`,
    params,
  );
}

export const dismissedFor =async (issueKey) =>
  (await q("SELECT decision_id FROM match_event WHERE issue_key = ? AND verdict = 'dismissed'", [issueKey]))
    .map((r) => r.decision_id);

export async function stats() {
  const [d] = await q(
    `SELECT SUM(kind = 'decision') AS decisions, SUM(kind = 'rejected') AS rejected,
            SUM(status = 'needs_review') AS needsReview,
            SUM(rationale IS NOT NULL AND rationale <> '') AS withReason, COUNT(*) AS total,
            SUM(rationale_source IN ('link', 'inferred', 'asked')) AS recovered
     FROM decision WHERE status <> 'superseded'`,
  );
  const [m] = await q("SELECT COUNT(DISTINCT issue_key) AS caught FROM match_event WHERE verdict <> 'dismissed'");
  const total = Number(d?.total ?? 0);
  return {
    decisions: Number(d?.decisions ?? 0),
    rejected: Number(d?.rejected ?? 0),
    needsReview: Number(d?.needsReview ?? 0),
    caught: Number(m?.caught ?? 0),
    // Share of precedents that say *why* — and how many of those Precedent recovered
    // without anyone documenting them (inferred from links/comments, or asked on demand).
    reasonsKnownPct: total ? Math.round((Number(d?.withReason ?? 0) / total) * 100) : 0,
    reasonsRecovered: Number(d?.recovered ?? 0),
  };
}
