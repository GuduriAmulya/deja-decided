/**
 * Rovo actions: the tools the Déjà Decided agent (and, later, MCP clients)
 * call. Each handler receives the action's inputs as top-level fields of
 * `payload`, plus a `context` describing where it was invoked.
 *
 * Handlers return plain text: Rovo passes it to the LLM, which phrases the
 * answer for the user. Every decision is referred to as DEC-<id>.
 */
import { insertDecision, getDecision, listDecisions, markSuperseded } from './db';
import { rankDecisions } from './rank';

const ref = (d) => `DEC-${d.id}`;

/** Formats one decision as a compact block the LLM can quote from. */
const describe = (d) =>
  [
    `${ref(d)}: ${d.title}`,
    `  Decided: ${d.decision}`,
    d.rationale && `  Why: ${d.rationale}`,
    d.rejected && `  Rejected options: ${d.rejected}`,
    d.revisitIf && `  Revisit if: ${d.revisitIf}`,
    `  Owner: ${d.owner ?? 'unknown'} · Date: ${d.decidedOn ?? 'unknown'} · Status: ${d.status}`,
    d.supersededBy && `  Superseded by: DEC-${d.supersededBy}`,
    d.sourceUrl && `  Source: ${d.sourceUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

/** Accepts "DEC-12", "dec 12" or "12". */
const parseId = (value) => {
  const match = String(value ?? '').match(/(\d+)/);
  return match ? Number(match[1]) : null;
};

const text = (value) => {
  const s = String(value ?? '').trim();
  return s.length ? s : null;
};

/**
 * find-decisions: "have we decided this before?"
 * Ranks every active decision against the query and returns the best matches.
 */
export const findDecisions = async (payload) => {
  const query = text(payload.query);
  if (!query) return 'Please tell me what topic or question to look for.';

  const active = await listDecisions('active');
  if (active.length === 0) {
    return 'The decision ledger is empty. No decisions have been logged yet.';
  }
  const matches = rankDecisions(query, active, { limit: 5 });
  if (matches.length === 0) {
    return `No past decision matches "${query}". It looks like this has not been decided yet (${active.length} decisions searched).`;
  }
  return [
    `Found ${matches.length} past decision(s) related to "${query}" (best match first, relevance 0-100):`,
    '',
    ...matches.map((m) => `${describe(m.decision)}\n  Relevance: ${Math.round(m.score * 100)}`),
  ].join('\n');
};

/** get-decision: full details of one decision, including what replaced it. */
export const getDecisionAction = async (payload) => {
  const id = parseId(payload.id);
  if (!id) return 'Please give a decision id such as DEC-12.';
  const decision = await getDecision(id);
  if (!decision) return `There is no decision DEC-${id}.`;
  return describe(decision);
};

/**
 * log-decision: records a new decision. If `supersedes` names an existing
 * decision, that one is marked superseded so the history stays readable.
 */
export const logDecision = async (payload, context) => {
  const title = text(payload.title);
  const decision = text(payload.decision);
  if (!title || !decision) {
    return 'A decision needs at least a short title and what was decided.';
  }

  const supersedesId = parseId(payload.supersedes);
  const previous = supersedesId ? await getDecision(supersedesId) : null;
  if (supersedesId && !previous) return `Cannot supersede DEC-${supersedesId}: it does not exist.`;

  const decidedOn = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.decidedOn ?? '')) ? payload.decidedOn : undefined;

  const saved = await insertDecision({
    title: title.slice(0, 255),
    decision,
    rationale: text(payload.rationale),
    rejected: text(payload.rejected),
    revisitIf: text(payload.revisitIf),
    tags: text(payload.tags)?.slice(0, 512) ?? null,
    owner: text(payload.owner),
    ownerAccountId: context?.principal?.accountId ?? payload.context?.accountId ?? null,
    decidedOn,
    sourceUrl: text(payload.sourceUrl),
  });

  if (previous) await markSuperseded(previous.id, saved.id);

  return [
    `Logged ${ref(saved)}.`,
    previous ? `${ref(previous)} ("${previous.title}") is now marked as superseded by ${ref(saved)}.` : null,
    '',
    describe(saved),
  ]
    .filter((line) => line !== null)
    .join('\n');
};
