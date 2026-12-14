import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adfToText, matchIssueText } from '../src/match-issue.js';

const decisions = [
  { id: 1, title: 'Database for Orders Service', decision: "We're staying on MySQL for the orders service.", rationale: 'Replication is tuned and the team knows it.', rejected: 'Postgres, CockroachDB', tags: 'database, orders-service, mysql', status: 'active' },
  { id: 2, title: 'Feature flag tool', decision: 'Use LaunchDarkly for feature flags.', rationale: 'Targeting rules.', rejected: 'Unleash', tags: 'flags, release', status: 'active' },
];

test('adfToText flattens nested description nodes', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Move to' }, { type: 'text', text: 'Postgres' }] }] };
  assert.equal(adfToText(adf), 'Move to Postgres');
});

test('issue summary re-opening a decision matches it', () => {
  const m = matchIssueText({ summary: 'Migrate orders DB to PostgreSQL', labels: '', description: '' }, decisions);
  assert.equal(m[0]?.decision.id, 1);
});

test('long description still finds the decision', () => {
  const description = 'Our nightly reports are slow. Several people suggested we should consider replacing MySQL with Postgres for the orders service because of JSON support. ' + 'Lots of extra context about dashboards and reporting. '.repeat(10);
  const m = matchIssueText({ summary: 'Improve nightly report speed', labels: '', description }, decisions);
  assert.equal(m[0]?.decision.id, 1);
});

test('unrelated issue has no match', () => {
  const m = matchIssueText({ summary: 'Fix typo on login page', labels: 'ui', description: 'The button says Lgoin.' }, decisions);
  assert.deepEqual(m, []);
});

test('two generic shared words in a description do not trigger a match', () => {
  const m = matchIssueText({ summary: 'Update onboarding docs', labels: '', description: 'The team should document the service owners. Add a diagram.' }, decisions);
  assert.deepEqual(m, []);
});
