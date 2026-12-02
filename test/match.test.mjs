import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractKeywords, scoreCandidates, stem, NO_REASON_PENALTY } from '../src/matching/match.js';
import { groupRejections, isUsefulReason, normalizeSummary, parseDaciExcerpt } from '../src/services/scan-grouping.js';
import { createLabel, formatCreateHint, verdictFor } from '../src/matching/hint.js';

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

test('word forms match via stemming', () => {
  const pool = [{ id: 'x', keywords: kw('Requesting a new mobile device'), rationale: 'budget' }];
  const [m] = scoreCandidates({ text: 'Mobile devices requested for field sales' }, pool);
  assert.equal(m?.candidate.id, 'x');
  assert.deepEqual(['requests', 'requesting', 'requested', 'policies', 'boxes', 'process', 'status'].map(stem),
    ['request', 'request', 'request', 'policy', 'box', 'process', 'status']);
});

test('generic words in the rationale do not make a match (real site data)', () => {
  const row = (id, title, statement, rationale) => ({ id, title, rationale, keywords: kw(`${title} ${statement} ${rationale}`) });
  const pool = [
    row('DEC-26', 'Add CSV export for customer reports', 'Rejected: Add CSV export for customer reports',
      'Raw customer data leaving the platform breaks our EU data-residency commitments. Offer the scheduled PDF report instead.'),
    row('DEC-34', 'Customer report exports are PDF only',
      'Customer-facing report exports are scheduled PDFs only; no raw CSV export of customer data.', 'EU data-residency commitments'),
    row('DEC-37', 'All data-processing vendors need SOC 2',
      'Any vendor that processes customer data must provide a SOC 2 Type II report and an EU DPA.', 'Customer contracts and the 2025 security audit.'),
  ];
  const ids = scoreCandidates({ text: 'Customer wants CSV export of reports' }, pool).map((m) => m.candidate.id);
  assert.deepEqual(ids, ['DEC-26', 'DEC-34']);
  // Same project must not rescue the weak SOC 2 match.
  const inProject = pool.map((c) => ({ ...c, scope_project: 'SALES' }));
  const ids2 = scoreCandidates({ text: 'Customer wants CSV export of reports', project: 'SALES' }, inProject).map((m) => m.candidate.id);
  assert.deepEqual(ids2, ['DEC-26', 'DEC-34']);
});

test('notification-style comments are not reasons', () => {
  assert.equal(isUsefulReason('"[SolarWinds] Potential Brute Force Attack" has been changed to a status of Completed'), false);
  assert.equal(isUsefulReason('looks great!'), false);
  assert.equal(isUsefulReason('Apologies - we’re working on it'), false);
  assert.equal(isUsefulReason('Budget freeze until Q3; reuse existing devices instead.'), true);
});

const CSV = { kind: 'rejected', key: 'DEC-26', confidence: 99, decidedAt: '2026-03-06T00:00:00Z', title: 'Add CSV export for customer reports',
  rationale: 'Raw customer data leaving the platform breaks our EU data-residency commitments. Offer the PDF instead.', owner: 'Legal (Priya Nair)', occurrences: 1 };
const PDF = { kind: 'decision', key: 'DEC-34', confidence: 84, decidedAt: null, title: 'Customer report exports are PDF only', rationale: null, owner: null };
const WEAK = { kind: 'rejected', key: 'DEC-7', confidence: 38, title: 'Build a native mobile app for dashboards', rationale: 'x' };

test('create-dialog ⓘ text: strong precedents in full, weak ones as possibly related', () => {
  assert.equal(formatCreateHint([]), null);
  const hint = formatCreateHint([CSV, PDF, WEAK]);
  assert.match(hint, /^⛔ DEC-26 · Mar 2026: Add CSV export/);
  assert.match(hint, /Owner: Legal \(Priya Nair\)/);
  assert.match(hint, /📌 DEC-34: Customer report exports are PDF only — No reason recorded/);
  assert.match(hint, /Possibly related: DEC-7$/);
});

test('create-dialog label carries the verdict on its own', () => {
  assert.equal(
    createLabel([CSV, PDF]),
    'Summary — ⛔ Rejected Mar 2026: “Add CSV export for customer reports” (raw customer data leaving the platform…) +1 · see ⓘ',
  );
  assert.equal(createLabel([WEAK]), null); // weak matches never raise the alarm
});

test('verdicts per kind', () => {
  assert.equal(verdictFor(CSV).headline, "Don't redo this — rejected: Raw customer data leaving the platform breaks our EU data-residency…");
  assert.equal(verdictFor({ ...CSV, rationale: null }).headline, 'Rejected before — reason unknown');
  assert.equal(verdictFor({ kind: 'needs_review', evidence: '7 in the last 30 days (threshold 5)' }).headline,
    'Decision may be outdated — 7 in the last 30 days (threshold 5)');
  assert.equal(verdictFor(PDF).headline, 'Decision in place — Customer report exports are PDF only');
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
