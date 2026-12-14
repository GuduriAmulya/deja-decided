import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_DECISIONS, loadSamples } from '../src/samples.js';
import { rankDecisions } from '../src/rank.js';
import { matchIssueText } from '../src/match-issue.js';

const fakeDb = (initial = []) => {
  const rows = initial.map((d) => ({ status: 'active', ...d }));
  return {
    rows,
    listAll: async () => rows.map((r) => ({ ...r })),
    insert: async (d) => {
      const saved = { ...d, id: rows.length + 1, status: 'active' };
      rows.push(saved);
      return saved;
    },
    supersede: async (oldId, newId) => {
      const r = rows.find((x) => x.id === oldId);
      r.status = 'superseded';
      r.supersededBy = newId;
    },
  };
};

test('loads every sample once and links the superseded CI pair', async () => {
  const db = fakeDb([{ id: 1, title: 'Database for Orders Service' }]);
  assert.equal(await loadSamples(db), SAMPLE_DECISIONS.length);
  const jenkins = db.rows.find((r) => r.title === 'CI system');
  const actions = db.rows.find((r) => r.title === 'CI system: move to GitHub Actions');
  assert.equal(jenkins.status, 'superseded');
  assert.equal(jenkins.supersededBy, actions.id);
  assert.equal(await loadSamples(db), 0, 'second load adds nothing');
});

const ledger = SAMPLE_DECISIONS.map(({ supersedes, ...d }, i) => ({ ...d, id: i + 2, status: 'active' }));
const active = ledger.filter((d) => d.title !== 'CI system');
const top = (q) => rankDecisions(q, active)[0]?.decision.title;

test('typical questions find the right sample decision', () => {
  assert.equal(top('Should we try Unleash for feature toggles?'), 'Feature flag service');
  assert.equal(top('Can we replace Auth0 with Cognito for login?'), 'Customer login provider');
  assert.equal(top('Why are we not using Datadog for monitoring?'), 'Observability stack');
  assert.equal(top('Should the mobile app be rewritten in Flutter?'), 'Mobile app framework');
  assert.equal(top('Use Kafka for events?'), 'Background job queue');
  assert.equal(top('Add Redux to the web app'), 'Frontend server state');
  assert.equal(top('Which CI pipeline do we use?'), 'CI system: move to GitHub Actions');
});

test('unrelated issues do not match any sample', () => {
  for (const summary of ['Fix typo on pricing page', 'Update team holiday calendar', 'Onboard new designer']) {
    assert.deepEqual(matchIssueText({ summary, labels: '', description: '' }, active), [], summary);
  }
});
