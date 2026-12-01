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
      const reasonSql = d.replaceReason ? '?' : 'COALESCE(?, rationale)';
      const ownerSql = d.replaceReason ? '?' : 'COALESCE(?, owner_name)';
      await q(
        `UPDATE decision SET occurrences = ?, related_keys = ?, rationale = ${reasonSql},
           owner_name = ${ownerSql}, source_url = COALESCE(?, source_url) WHERE id = ?`,
        [d.occurrences ?? 1, d.relatedKeys ?? null, d.rationale ?? null, d.ownerName ?? null, d.sourceUrl ?? null, existing.id],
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
       owner_account_id, team_ari, team_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, dkey, d.title, d.statement ?? null, d.rationale ?? null, d.type ?? 'product',
      d.kind ?? 'decision', d.ownerName ?? null, toDate(d.decidedAt),
      d.sourceType, d.sourceId ?? null, d.sourceUrl ?? null, d.scopeProject ?? null, keywords,
      d.occurrences ?? 1, d.relatedKeys ?? null,
      d.ownerAccountId ?? null, d.teamAri ?? null, d.teamName ?? null,
    ],
  );
  // A decision owned by a team gets a people check: "the decision maker is still in that team".
  if (d.teamAri && d.ownerAccountId) {
    await addAssumption(id, {
      kind: 'owner_in_team',
      description: `${d.ownerName ?? 'The decision maker'} is still in ${d.teamName ?? 'the owning team'}`,
    });
  }
  return { id, dkey, created: true };
}

export const listDecisions = () =>
  q(`SELECT d.*, a.description AS assumption, a.kind AS assumption_kind, a.observed_value, a.threshold,
            a.broken, a.evidence
     FROM decision d LEFT JOIN assumption a ON a.decision_id = d.id
     ORDER BY d.decided_at DESC`);

export const activeCandidates = () =>
  q(`SELECT d.*, a.description AS assumption, a.kind AS assumption_kind, a.observed_value, a.threshold,
            a.evidence
     FROM decision d LEFT JOIN assumption a ON a.decision_id = d.id
     WHERE d.status IN ('active', 'needs_review')`);

export const getByKey = async (dkey) => (await q('SELECT * FROM decision WHERE dkey = ?', [dkey]))[0];

export async function addAssumption(decisionId, { kind = 'jql_threshold', description, jql = null, threshold = null }) {
  await q(
    'INSERT INTO assumption (id, decision_id, kind, description, jql, threshold) VALUES (?, ?, ?, ?, ?, ?)',
    [randomUUID(), decisionId, kind, description, jql, threshold],
  );
}

export const listAssumptions = () =>
  q(`SELECT a.*, d.dkey, d.title, d.owner_name, d.owner_account_id, d.team_ari, d.team_name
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
            SUM(status = 'needs_review') AS needsReview FROM decision`,
  );
  const [m] = await q("SELECT COUNT(DISTINCT issue_key) AS caught FROM match_event WHERE verdict <> 'dismissed'");
  return {
    decisions: Number(d?.decisions ?? 0),
    rejected: Number(d?.rejected ?? 0),
    needsReview: Number(d?.needsReview ?? 0),
    caught: Number(m?.caught ?? 0),
  };
}
