import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractReasonSentence, reasonFromLinks, resolverFromChangelog, parseMeetingDecisions, isRevisitDue, monthsFrom,
  buildRevisit,
} from '../src/services/infer.js';

test('picks the sentence that explains why', () => {
  const r = extractReasonSentence([
    'Thanks for raising this. We looked at it in planning. Not doing this because the vendor has no SOC 2 report. Ping me if that changes.',
  ]);
  assert.equal(r, 'Not doing this because the vendor has no SOC 2 report.');
});

test('ignores notifications and chit-chat', () => {
  assert.equal(extractReasonSentence(['Looks great!', '"X" has been changed to a status of Completed']), null);
});

test('reason from a duplicate link', () => {
  const links = [{ type: { name: 'Duplicate', inward: 'is duplicated by', outward: 'duplicates' },
    outwardIssue: { key: 'KAN-3', fields: { summary: 'Add CSV export' } } }];
  assert.equal(reasonFromLinks(links), 'Duplicate of KAN-3: Add CSV export');
  assert.equal(reasonFromLinks([{ type: { name: 'Relates' }, outwardIssue: { key: 'KAN-4' } }]), null);
});

test('resolver from changelog, newest resolution change wins, bots ignored', () => {
  const h = [
    { created: '2026-01-01', author: { displayName: 'Old', accountId: 'a1' }, items: [{ field: 'resolution', toString: 'Done' }] },
    { created: '2026-03-01', author: { displayName: 'Priya', accountId: 'p1' }, items: [{ field: 'resolution', toString: "Won't Do" }] },
  ];
  assert.deepEqual(resolverFromChangelog(h), { name: 'Priya', accountId: 'p1' });
  assert.equal(resolverFromChangelog([{ created: '2026', author: { accountType: 'app' }, items: [{ field: 'resolution', toString: 'x' }] }]), null);
});

test('decisions from meeting notes and decision items', () => {
  const storage = `
    <h2>Discussion topics</h2><ul><li>Q3 roadmap</li></ul>
    <h2>⤴ Decisions</h2>
    <ul><li>Go with Postgres for sessions</li><li><p>Pause the mobile app until Q1</p></li></ul>
    <h2>Related info</h2><p>n/a</p>
    <ac:adf-node type="decision-list"><ac:adf-node type="decision-item"><ac:adf-attribute key="state">DECIDED</ac:adf-attribute><ac:adf-content>Free tier stays capped at 3 projects</ac:adf-content></ac:adf-node></ac:adf-node>`;
  assert.deepEqual(parseMeetingDecisions(storage), [
    'Free tier stays capped at 3 projects',
    'Go with Postgres for sessions',
    'Pause the mobile app until Q1',
  ]);
  assert.deepEqual(parseMeetingDecisions('<h2>Decisions</h2><ul><li></li></ul>'), []);
});

test('revisit option from the capture form', () => {
  const now = new Date('2026-12-02T00:00:00Z');
  assert.deepEqual(buildRevisit('6m', '', now), { kind: 'revisit_date', target: '2027-06-02', description: 'Revisit after 2027-06-02' });
  assert.deepEqual(buildRevisit('issue', ' kan-12 ', now), { kind: 'milestone', target: 'KAN-12', description: 'Revisit when KAN-12 is done' });
  assert.equal(buildRevisit('issue', 'not a key', now), null);
  assert.equal(buildRevisit('none', '', now), null);
});

test('revisit dates', () => {
  assert.equal(isRevisitDue('2026-01-01', new Date('2026-06-01')), true);
  assert.equal(isRevisitDue('2027-01-01', new Date('2026-06-01')), false);
  assert.equal(monthsFrom(3, new Date('2026-01-15T00:00:00Z')), '2026-04-15');
});
