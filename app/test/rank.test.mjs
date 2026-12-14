import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankDecisions, tokenize } from '../src/rank.js';

const ledger = [
  { id: 1, title: 'Primary database', decision: 'Stay on MySQL for the orders service', rationale: 'Replication setup already tuned; team expertise', rejected: 'PostgreSQL, CockroachDB', tags: 'database, backend' },
  { id: 2, title: 'Feature flags', decision: 'Use LaunchDarkly for feature flags', rationale: 'Audit trail and targeting', rejected: 'Homegrown toggles', tags: 'release, flags' },
  { id: 3, title: 'Frontend framework', decision: 'Use React with TypeScript for the new dashboard', rationale: 'Hiring pool and existing components', rejected: 'Vue, Svelte', tags: 'frontend' },
  { id: 4, title: 'Deploy cadence', decision: 'Deploy to production daily behind flags', rationale: 'Smaller, safer releases', tags: 'release, pipeline' },
];

test('tokenize normalises synonyms and stems', () => {
  // filler verbs drop out; PostgreSQL and Postgres become the same term
  assert.deepEqual(tokenize('Should we migrate to PostgreSQL?'), tokenize('postgres'));
  assert.deepEqual(tokenize('feature toggles'), tokenize('feature flag'));
  assert.deepEqual(tokenize('k8s'), tokenize('kubernetes'));
});

test('a Postgres migration question finds the database decision', () => {
  const [best] = rankDecisions('Should we move to Postgres?', ledger);
  assert.equal(best.decision.id, 1);
});

test('synonyms match: "feature toggles" finds the flags decision', () => {
  const [best] = rankDecisions('Which tool for feature toggles?', ledger);
  assert.equal(best.decision.id, 2);
});

test('unrelated text returns nothing', () => {
  assert.deepEqual(rankDecisions('Team offsite lunch menu', ledger), []);
});

test('empty inputs are safe', () => {
  assert.deepEqual(rankDecisions('', ledger), []);
  assert.deepEqual(rankDecisions('database', []), []);
});

test('results are sorted best first and limited', () => {
  const results = rankDecisions('release deploy flags', ledger, { limit: 2 });
  assert.ok(results.length <= 2);
  for (let i = 1; i < results.length; i++) assert.ok(results[i - 1].score >= results[i].score);
});
