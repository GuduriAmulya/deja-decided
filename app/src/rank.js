/**
 * Ranking: finds the past decisions most similar to a piece of text.
 *
 * Forge has no vector database, and decision ledgers are small (hundreds,
 * not millions, of rows), so we rank in memory with BM25, the classic
 * search-engine formula. It rewards words that are rare across the ledger
 * ("postgres") far more than common ones ("use"), and it does not let long
 * decisions win just by containing more words.
 *
 * This file has no Forge imports so it can be unit-tested with plain Node.
 */

// Words that carry no meaning for matching.
const STOPWORDS = new Set(
  `a an and are as at be been but by can could did do does for from had has have
  how i if in into is it its let lets me more most my no not of on or our should
  so than that the their them then there these they this to too us was we were
  what when where which who why will with would you your yes about again also
  any just over under up down out use using used go going decide decided decision
  discuss discussion question should shall move moving switch switching migrate
  migrating migration adopt adopting change changing pick picking choose choosing
  tool tools which think new start starting consider considering`.split(/\s+/)
);

// Different spellings of the same thing. Each word maps to one canonical form.
const SYNONYMS = {
  postgresql: 'postgres',
  pg: 'postgres',
  psql: 'postgres',
  k8s: 'kubernetes',
  kube: 'kubernetes',
  js: 'javascript',
  ts: 'typescript',
  db: 'database',
  dbs: 'database',
  databases: 'database',
  mongo: 'mongodb',
  gql: 'graphql',
  ci: 'pipeline',
  cicd: 'pipeline',
  repo: 'repository',
  repos: 'repository',
  monorepo: 'monorepository',
  auth: 'authentication',
  authn: 'authentication',
  ff: 'flag',
  flags: 'flag',
  toggle: 'flag',
  toggles: 'flag',
  microservice: 'service',
  microservices: 'service',
  services: 'service',
};

/**
 * Very small stemmer: trims common English endings so "migrating",
 * "migrated" and "migrates" all match "migrat". Good enough for titles.
 */
const stem = (word) => {
  if (word.length <= 4) return word;
  for (const suffix of ['ations', 'ation', 'ings', 'ing', 'ies', 'ed', 'es', 's']) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      return suffix === 'ies' ? word.slice(0, -3) + 'y' : word.slice(0, -suffix.length);
    }
  }
  return word;
};

/** Splits text into normalised search terms. */
export const tokenize = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/[\s\-/.]+/)
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9+#]+$/g, ''))
    .filter((w) => w.length > 1 && !STOPWORDS.has(w))
    .map((w) => SYNONYMS[w] ?? w)
    .map(stem);

// How much each field of a decision counts towards a match.
const FIELD_WEIGHTS = { title: 3, tags: 2, decision: 2, rationale: 1, rejected: 1 };

/** Turns a decision row into a weighted bag of terms. */
const documentTerms = (decision) => {
  const terms = [];
  for (const [field, weight] of Object.entries(FIELD_WEIGHTS)) {
    const tokens = tokenize(decision[field]);
    for (let i = 0; i < weight; i++) terms.push(...tokens);
  }
  return terms;
};

/**
 * Ranks decisions against a query using BM25.
 *
 * @param {string} query   free text: an issue summary, a question, a page title
 * @param {object[]} decisions  rows from the ledger
 * @param {{limit?: number, minScore?: number}} options
 * @returns {{decision: object, score: number, matched: string[]}[]} best first
 */
export const rankDecisions = (query, decisions, { limit = 5, minScore = 0.35 } = {}) => {
  const queryTerms = [...new Set(tokenize(query))];
  if (queryTerms.length === 0 || decisions.length === 0) return [];

  const docs = decisions.map((d) => {
    const terms = documentTerms(d);
    const counts = new Map();
    for (const t of terms) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { decision: d, length: terms.length, counts };
  });

  const n = docs.length;
  const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / n || 1;
  const k1 = 1.2;
  const b = 0.75;

  // Inverse document frequency: rare terms are worth more.
  const idf = new Map();
  for (const term of queryTerms) {
    const containing = docs.filter((d) => d.counts.has(term)).length;
    idf.set(term, Math.log(1 + (n - containing + 0.5) / (containing + 0.5)));
  }

  // The best possible score for this query, used to normalise to 0..1 so a
  // threshold means the same thing whether the ledger has 3 rows or 300.
  const ideal = queryTerms.reduce((sum, t) => sum + idf.get(t) * (k1 + 1), 0) || 1;

  return docs
    .map((doc) => {
      let score = 0;
      const matched = [];
      for (const term of queryTerms) {
        const tf = doc.counts.get(term) ?? 0;
        if (tf === 0) continue;
        matched.push(term);
        score += (idf.get(term) * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / avgLength));
      }
      // Coverage bonus: matching more of the query's distinct terms matters.
      const coverage = matched.length / queryTerms.length;
      return { decision: doc.decision, score: (score / ideal) * 0.6 + coverage * 0.4, matched };
    })
    .filter((r) => r.matched.length > 0 && r.score >= minScore)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, limit);
};
