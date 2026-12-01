import { listAssumptions, setStatus, updateAssumption } from '../db/repo';
import { countIssues } from '../services/atlassian';

/** Re-check every assumption; flag decisions whose assumption no longer holds. */
export async function checkAllAssumptions({ decisionKey } = {}) {
  const assumptions = (await listAssumptions()).filter((a) => !decisionKey || a.dkey === decisionKey);
  const flagged = [];

  for (const a of assumptions) {
    const value = await countIssues(a.jql).catch(() => null);
    if (value == null) continue;
    const broken = value >= a.threshold;
    await updateAssumption(a.id, value, broken);
    if (broken) {
      await setStatus(a.decision_id, 'needs_review');
      flagged.push({
        key: a.dkey,
        title: a.title,
        assumption: a.description,
        evidence: `${value} in the last 30 days (threshold ${a.threshold})`,
      });
    }
  }
  return { checked: assumptions.length, flagged };
}

// scheduledTrigger handler
export async function stalenessJob() {
  await checkAllAssumptions();
  return { statusCode: 200 };
}
