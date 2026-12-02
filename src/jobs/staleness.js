import { listAssumptions, setStatus, updateAssumption } from '../db/repo';
import { countIssues, getIssueBasics } from '../services/atlassian';
import { isRevisitDue } from '../services/infer';
import { teamMemberAccountIds } from '../services/twg';

const REVIEW_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

/** jql_threshold: "fewer than N matching issues in the last 30 days". */
async function checkThreshold(a) {
  const value = await countIssues(a.jql);
  const broken = value >= a.threshold;
  return { value, broken, evidence: broken ? `${value} in the last 30 days (threshold ${a.threshold})` : null };
}

/** revisit_date: "revisit on/after <date>". */
function checkRevisitDate(a) {
  const broken = isRevisitDue(a.target);
  return { value: null, broken, evidence: broken ? `Revisit date ${a.target} has passed` : null };
}

/** milestone: "revisit when <issue> is done". */
async function checkMilestone(a) {
  const issue = await getIssueBasics(a.target);
  const done = issue?.fields?.status?.statusCategory?.key === 'done';
  return {
    value: null,
    broken: done,
    evidence: done ? `${a.target} is done (“${issue.fields.summary}”)` : null,
  };
}

const CHECKS = {
  jql_threshold: checkThreshold,
  revisit_date: checkRevisitDate,
  milestone: checkMilestone,
  owner_in_team: checkOwnerInTeam,
};

/** owner_in_team: the decision maker still belongs to the owning team (Teamwork Graph). */
async function checkOwnerInTeam(a) {
  const members = await teamMemberAccountIds(a.team_ari);
  const broken = !members.includes(a.owner_account_id);
  const who = a.owner_name ?? 'The decision maker';
  return {
    value: null,
    broken,
    evidence: broken ? `${who} is no longer in ${a.team_name ?? 'the owning team'} (Teamwork Graph)` : null,
  };
}

/**
 * Re-check assumptions; flag decisions whose assumption no longer holds.
 * Teamwork Graph queries run as the user, so people checks only run when
 * includePeople is set (user-triggered), not from the scheduled job.
 */
export async function checkAllAssumptions({ decisionKey, includePeople = false } = {}) {
  const assumptions = (await listAssumptions())
    .filter((a) => !decisionKey || a.dkey === decisionKey)
    .filter((a) => a.kind !== 'owner_in_team' || (includePeople && a.team_ari && a.owner_account_id));
  const flagged = [];

  for (const a of assumptions) {
    let result;
    try {
      const check = CHECKS[a.kind];
      if (!check) continue;
      result = await check(a);
    } catch (err) {
      console.error(`Assumption check failed for ${a.dkey}`, err.message);
      continue;
    }
    await updateAssumption(a.id, result.value, result.broken, result.evidence);
    // Someone confirmed "Still valid" recently → record the evidence, don't re-flag yet.
    const reviewedRecently = a.reviewed_at && Date.now() - new Date(a.reviewed_at).getTime() < REVIEW_GRACE_MS;
    if (result.broken && !reviewedRecently) {
      await setStatus(a.decision_id, 'needs_review');
      flagged.push({ key: a.dkey, title: a.title, assumption: a.description, evidence: result.evidence });
    }
  }
  return { checked: assumptions.length, flagged };
}

// scheduledTrigger handler (no user context → threshold checks only)
export async function stalenessJob() {
  const { checked, flagged } = await checkAllAssumptions();
  console.log(`staleness job: checked ${checked}, flagged ${flagged.length}`);
  return { statusCode: 200 };
}
