import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildComment } from '../src/comment.js';

const d = { id: 1, title: 'Database for Orders Service', decision: 'Stay on MySQL.', rationale: 'Replication is tuned.', revisitIf: 'Writes pass 10k per second.', decidedOn: '2026-12-14', owner: 'Platform team' };
const text = (doc) => JSON.stringify(doc);

test('strong match on a new issue produces a re-open comment', () => {
  const c = buildComment({ matches: [{ decision: d, score: 0.8 }] });
  assert.match(text(c), /re-opens DEC-1/);
  assert.match(text(c), /Platform team/);
});

test('weak match and nothing else stays silent', () => {
  assert.equal(buildComment({ matches: [{ decision: d, score: 0.4 }], spotted: [] }), null);
});

test('revisit wins over re-open, and unlogged decisions get a nudge', () => {
  assert.match(text(buildComment({ matches: [{ decision: d, score: 0.9 }], revisit: [{ decision: d, evidence: 'Writes hit 14k per second.' }] })), /condition for revisiting DEC-1/);
  assert.match(text(buildComment({ spotted: [{ quote: 'We decided to use Redis.', alreadyLogged: null }] })), /not logged yet/);
  assert.equal(buildComment({ spotted: [{ quote: 'x', alreadyLogged: 3 }] }), null);
});
