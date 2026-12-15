import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionMet, numbersIn, revisitSignals, spotDecisions } from '../src/signals.js';
import { SAMPLE_DECISIONS } from '../src/samples.js';

const decisions = SAMPLE_DECISIONS.map((d, i) => ({ ...d, id: i + 1, status: 'active' }));
const byTitle = (t) => decisions.find((d) => d.title === t);

test('numbers understand k/m suffixes, thousands commas and skip dates', () => {
  assert.deepEqual(numbersIn('62k users, $2,500 and 1.5m on 2026-12-14'), [62000, 2500, 1500000]);
});

test('a threshold that is passed triggers the revisit condition', () => {
  const s = revisitSignals(['Auth0 bill spike: monthly active users hit 62k after the launch.'], decisions);
  assert.equal(s[0]?.decision.title, 'Customer login provider');
});

test('a threshold that is not passed does not trigger', () => {
  const s = revisitSignals(['Monthly active users on Auth0 reached 20k this quarter.'], decisions);
  assert.equal(s.find((x) => x.decision.title === 'Customer login provider'), undefined);
});

test('lower-bound conditions trigger when the value drops below', () => {
  const cond = byTitle('Mobile app framework').revisitIf;
  assert.ok(conditionMet(cond, 'On low-end Android devices the main screens now run at 38 fps.'));
  assert.equal(conditionMet(cond, 'Low-end Android devices run the main screens at 58 fps.'), null);
});

test('conditions marked "Never" are ignored and unrelated text does not trigger', () => {
  assert.deepEqual(revisitSignals(['We now keep personal data in logs for 2 days.'], decisions.filter((d) => d.title === 'Personal data in logs')), []);
  assert.deepEqual(revisitSignals(['Fix the typo on the settings page.', 'Costs went up 40% this month.'], decisions), []);
});

test('spots a decision stated in a comment, with reason and rejected option', () => {
  const [c] = spotDecisions(['Thanks all. We decided to use Redis for session storage instead of Memcached because it supports persistence.'], decisions);
  assert.match(c.decision, /We decided to use Redis for session storage instead of Memcached/);
  assert.equal(c.rejected, 'Memcached');
  assert.equal(c.rationale, 'it supports persistence');
  assert.equal(c.alreadyLogged, null);
});

test('"Decision:" prefix and a reason in the next sentence', () => {
  const [c] = spotDecisions(['Decision: weekly design reviews move to Thursdays. Because most designers are out on Mondays.'], []);
  assert.equal(c.decision, 'weekly design reviews move to Thursdays');
  assert.equal(c.rationale, 'most designers are out on Mondays');
});

test('questions and undecided talk are not decisions; known decisions are flagged', () => {
  assert.deepEqual(spotDecisions(['Should we go with Kafka? We have not yet decided on the queue.'], decisions), []);
  const [c] = spotDecisions(["We're going with SQS for the background job queue."], decisions);
  assert.equal(c.alreadyLogged, byTitle('Background job queue').id);
});

test('"the team agreed that" counts as a decision', () => {
  const [c] = spotDecisions(['After the spike, the team agreed that Playwright replaces Cypress for new tests, mainly because it runs every browser.'], []);
  assert.ok(c, 'expected a spotted decision');
  assert.match(c.rationale, /runs every browser/);
});

test('a comma before "because" is not left on the decision; rejected stops at "for all new"', () => {
  const [c] = spotDecisions(['After the spike we decided to use Playwright instead of Cypress for all new end-to-end tests, because it runs every browser in parallel.'], []);
  assert.equal(c.decision, 'After the spike we decided to use Playwright instead of Cypress for all new end-to-end tests');
  assert.equal(c.rejected, 'Cypress');
  assert.equal(c.rationale, 'it runs every browser in parallel');
});
