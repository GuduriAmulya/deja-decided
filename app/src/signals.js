/**
 * Signals found in an issue's text, beyond "this re-opens DEC-n":
 *
 * - revisitSignals: a sentence suggests a decision's "revisit if" condition
 *   is now met ("monthly active users hit 62k" vs "revisit if MAU pass 50k").
 * - spotDecisions: a comment or description states a decision that was never
 *   logged ("We decided to go with SQS instead of Kafka because ...").
 *
 * Pure functions (no Forge APIs), so they are unit-tested with plain Node.
 */
import { rankDecisions, tokenize } from './rank.js';

// Words common in conditions that say nothing about the topic.
const CONDITION_NOISE = new Set(
  tokenize(
    `month monthly year yearly day daily week weekly per second minute hour pass passes passed
     need needs needed take takes fall falls below above exceed exceeds reach reaches hit hits
     cost costs once never twice times than more less over under become becomes get gets
     changes review where jump jumps main`
  )
);

const conditionTerms = (text) => [...new Set(tokenize(text))].filter((t) => !CONDITION_NOISE.has(t));

/** Splits text into sentences worth checking. */
export const sentences = (text, max = 60) =>
  String(text ?? '')
    .slice(0, 6000)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3)
    .slice(0, max);

const MULTIPLIERS = { k: 1e3, m: 1e6, b: 1e9 };

/** Numbers in a text, with k/m/b suffixes applied: "$2k" -> 2000, "62K users" -> 62000. */
export const numbersIn = (text) =>
  [...String(text ?? '').replace(/\d{4}-\d{2}-\d{2}/g, ' ').replace(/(\d),(?=\d{3}\b)/g, '$1').matchAll(/(\d+(?:\.\d+)?)\s*([kmb])?\b/gi)].map(([, n, suffix]) => {
    const value = Number(n);
    return suffix ? value * MULTIPLIERS[suffix.toLowerCase()] : value;
  });

/** "falls below 50 fps" is a lower bound; most conditions are upper bounds. */
const isLowerBound = (condition) => /\b(below|under|less than|fewer than|drops? (to|below)|falls? (to|below))\b/i.test(condition);

/**
 * Does `sentence` suggest that `condition` is now true?
 * Needs two topic words in common; when both mention numbers, the sentence's
 * number must also be past the threshold.
 */
export const conditionMet = (condition, sentence) => {
  const wanted = conditionTerms(condition);
  if (wanted.length === 0) return null;
  const have = new Set(tokenize(sentence));
  const shared = wanted.filter((t) => have.has(t));
  if (shared.length < Math.min(2, wanted.length)) return null;

  const limits = numbersIn(condition);
  const values = numbersIn(sentence);
  if (limits.length && values.length) {
    const limit = limits[0];
    const past = isLowerBound(condition) ? values.some((v) => v < limit) : values.some((v) => v > limit);
    if (!past) return null;
    return { shared, numeric: true };
  }
  // Without numbers, require more overlap so vague mentions do not trigger.
  return shared.length >= 3 || shared.length === wanted.length ? { shared, numeric: false } : null;
};

/**
 * Decisions whose "revisit if" condition the issue suggests is met.
 * @param {string[]} texts   summary, description, comments
 * @returns {{decision, evidence: string, shared: string[]}[]}
 */
export const revisitSignals = (texts, decisions) => {
  const found = [];
  for (const decision of decisions) {
    if (!decision.revisitIf || /^\s*never\b/i.test(decision.revisitIf)) continue;
    for (const text of texts) {
      const hit = sentences(text).map((s) => [s, conditionMet(decision.revisitIf, s)]).find(([, m]) => m);
      if (hit) {
        found.push({ decision, evidence: hit[0], shared: hit[1].shared });
        break;
      }
    }
  }
  return found;
};

// Phrases people use when a decision has been made.
const DECISION_CUE =
  /\b(we(?:'ve| have)? (?:decided|agreed|chose|chosen|settled on)|we(?:'re| are| will|'ll) (?:go(?:ing)? with|use|stick with|standardi[sz]e on)|decision\s*:|agreed (?:to|that|on)|let'?s go with|final call|going forward,? we)(?!\w)/i;
const NOT_DECIDED = /\b(not yet decided|haven'?t decided|undecided|should we|can we|do we)\b/i;

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * Finds decisions stated in comments (or a description) that are not logged.
 * @param {string[]} texts      comment bodies, newest last
 * @param {object[]} decisions  active decisions, to skip ones already logged
 * @returns {{decision, rationale, rejected, quote, alreadyLogged}[]}
 */
export const spotDecisions = (texts, decisions = [], max = 3) => {
  const out = [];
  for (const text of [...texts].reverse()) {
    const parts = sentences(text, 40);
    parts.forEach((sentence, i) => {
      if (out.length >= max || !DECISION_CUE.test(sentence) || NOT_DECIDED.test(sentence) || sentence.endsWith('?')) return;
      const next = parts[i + 1] ?? '';
      const because = sentence.match(/\b(?:because|since|as)\b\s+(.+)$/i)?.[1] ??
        next.match(/^(?:because|this is because|reason:|the reason is|why:)\s*(.+)$/i)?.[1];
      const rejected = sentence.match(/\b(?:instead of|rather than)\s+(.+?)(?=\s+(?:because|since|as)\b|\s+(?:for|across|in)\s+(?:all|any|every|new|the|our)\b|[.,;]|$)/i)?.[1];
      const decision = sentence
        .replace(/\s*\b(?:because|since)\b.+$/i, '')
        .replace(/^.*?\bdecision\s*:\s*/i, '')
        .trim()
        .replace(/[\s.!,;:]+$/, '');
      if (out.some((c) => c.decision === decision)) return;
      const already = rankDecisions(decision, decisions, { limit: 1, minScore: 0.6 })[0];
      out.push({
        decision: clip(decision, 400),
        rationale: because ? clip(because.replace(/[.!]+$/, ''), 400) : null,
        rejected: rejected ? clip(rejected.trim(), 200) : null,
        quote: clip(sentence, 300),
        alreadyLogged: already ? already.decision.id : null,
      });
    });
  }
  return out;
};
