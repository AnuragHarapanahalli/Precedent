import sample from '../seed/sample-data.json';
import { addAssumption, upsertDecision } from '../db/repo';
import { addComment, createIssue, tryResolveWontDo } from './atlassian';
import { monthsFrom } from './infer';

const LABEL = 'precedent-sample';
const monthsAgo = (n) => new Date(Date.now() - n * 30 * 864e5).toISOString();

/**
 * One-click sample data for judges on an empty site.
 * Creates real Jira issues (so links work) and records their history in SQL
 * with backdated decision dates.
 */
export async function seedSampleData(projectKey, siteUrl) {
  const out = { rejected: 0, decisions: 0, issues: 0 };

  for (const r of sample.rejected) {
    const issue = await createIssue({
      projectKey,
      summary: r.summary,
      description: r.description,
      labels: [LABEL, ...(r.labels ?? [])],
    });
    out.issues++;
    await addComment(issue.key, `Decision (${r.owner}): won't do. ${r.reason}`);
    await tryResolveWontDo(issue.key).catch(() => false);
    const { created } = await upsertDecision({
      kind: 'rejected',
      type: r.type,
      title: r.summary,
      statement: `Rejected: ${r.summary}`,
      rationale: r.reason,
      ownerName: r.owner,
      decidedAt: monthsAgo(r.monthsAgo),
      sourceType: 'sample',
      sourceId: issue.key,
      sourceUrl: siteUrl ? `${siteUrl}/browse/${issue.key}` : null,
      scopeProject: projectKey,
    });
    if (created) out.rejected++;
  }

  for (const d of sample.decisions) {
    const { id, created } = await upsertDecision({
      kind: 'decision',
      type: d.type,
      title: d.title,
      statement: d.statement,
      rationale: d.rationale,
      ownerName: d.owner,
      decidedAt: monthsAgo(d.monthsAgo),
      sourceType: 'sample',
      sourceId: `sample-${d.id}`,
      scopeProject: projectKey,
    });
    if (created) out.decisions++;
    if (created && d.assumption) {
      await addAssumption(id, {
        description: d.assumption.description,
        jql: d.assumption.jql.replaceAll('{project}', projectKey),
        threshold: d.assumption.threshold,
      });
    }
    if (created && d.revisitMonthsFromNow != null) {
      const target = monthsFrom(d.revisitMonthsFromNow);
      await addAssumption(id, { kind: 'revisit_date', target, description: `Revisit after ${target}` });
    }
  }
  return out;
}

/**
 * "Simulate 6 months": create the tickets that would have piled up, so an
 * assumption threshold is genuinely crossed on the next staleness check.
 */
export async function simulateSixMonths(projectKey) {
  const sim = sample.simulation;
  for (let i = 0; i < sim.count; i++) {
    await createIssue({
      projectKey,
      summary: sim.summaries[i % sim.summaries.length],
      labels: [LABEL, ...sim.labels],
    });
  }
  return { created: sim.count };
}
