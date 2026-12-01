import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractKeywords, scoreCandidates, NO_REASON_PENALTY } from '../src/matching/match.js';
import { groupRejections, normalizeSummary, parseDaciExcerpt } from '../src/services/scan-grouping.js';

test('DACI excerpt fields are parsed', () => {
  const f = parseDaciExcerpt(
    'Status\ndecided\nImpact\nHigh\n + it is a one way door decision\nDriver\nAlana Grant\nApprover\nJennifer Evans (Sales)\nDue date\n2024-05-01\nOutcome\nOption 3. Virtual Async\nQuick',
  );
  assert.equal(f.driver, 'Alana Grant');
  assert.equal(f.approver, 'Jennifer Evans (Sales)');
  assert.equal(f.outcome, 'Option 3. Virtual Async');
  assert.equal(f.dueDate, '2024-05-01');
});

const kw = (s) => extractKeywords(s).join(' ');
const candidates = [
  { id: '1', keywords: kw('Add CSV export for customer reports data residency PDF'), scope_project: 'DEMO', rationale: 'EU data residency' },
  { id: '2', keywords: kw('Move session storage to MongoDB postgres benchmark'), rationale: 'cost' },
  { id: '3', keywords: kw('Free tier capped at 3 projects pricing'), rationale: 'cannibalisation' },
];

test('repeat proposal matches the rejected idea first', () => {
  const [top] = scoreCandidates({ text: 'Customer wants CSV export of reports', project: 'DEMO' }, candidates);
  assert.equal(top.candidate.id, '1');
  assert.ok(top.confidence >= 50, `confidence ${top.confidence}`);
  assert.ok(top.why.includes('csv'));
});

test('unrelated proposal returns nothing', () => {
  assert.deepEqual(scoreCandidates({ text: 'Fix typo on login button' }, candidates), []);
});

test('a single shared word is not a match', () => {
  const pool = [
    { id: 'soc2', keywords: kw('All data-processing vendors need SOC 2 customer contracts'), rationale: 'audit' },
    { id: 'interns', keywords: kw('Let interns approve expense reports'), rationale: 'policy' },
  ];
  assert.deepEqual(scoreCandidates({ text: 'Customer wants CSV export of reports' }, pool), []);
});

test('stopwords are ignored', () => {
  assert.deepEqual(extractKeywords('Please add support for the new feature'), []);
});

test('precedent without a reason ranks lower', () => {
  const withReason = { id: 'a', keywords: kw('mobile device request'), rationale: 'budget freeze' };
  const noReason = { id: 'b', keywords: kw('mobile device request') };
  const [first, second] = scoreCandidates({ text: 'Requesting a new mobile device' }, [noReason, withReason]);
  assert.equal(first.candidate.id, 'a');
  assert.equal(first.confidence - second.confidence, NO_REASON_PENALTY);
});

test('identical summaries are grouped, newest first', () => {
  const issue = (key, summary, date) => ({ key, fields: { summary, resolutiondate: date } });
  const groups = groupRejections([
    issue('IT-1', 'Requesting a new mobile device', '2026-01-01'),
    issue('IT-2', 'requesting a NEW mobile device!', '2026-03-01'),
    issue('IT-3', 'New laptop for the lab', '2026-02-01'),
  ]);
  assert.equal(groups.size, 2);
  const mobile = groups.get(normalizeSummary('Requesting a new mobile device'));
  assert.deepEqual(mobile.map((i) => i.key), ['IT-2', 'IT-1']);
});
