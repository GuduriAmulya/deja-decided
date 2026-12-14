/**
 * The "Déjà check" on Jira issues: reads the issue being viewed and finds
 * - past decisions it re-opens,
 * - decisions whose "revisit if" condition the issue suggests is now met,
 * - decisions stated in its comments that were never logged.
 * Used by the issue context panel (resolver) and its collapsed status lozenge.
 */
import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { listDecisions } from './db';
import { adfToText, matchIssueText } from './match-issue';
import { revisitSignals, spotDecisions } from './signals';
import { logDecision } from './actions';
import { MARKER } from './comment';

const flat = (adf) => adfToText(adf).replace(/[ \t]+/g, ' ').trim();

/** Reads an issue's summary, labels, description and latest comments. */
export const fetchIssue = async (issueKey, asApp = false) => {
  const requester = asApp ? api.asApp() : api.asUser();
  const res = await requester.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,comment`
  );
  if (!res.ok) throw new Error(`Could not read ${issueKey}: ${res.status}`);
  const { fields } = await res.json();
  return {
    key: issueKey,
    summary: fields.summary ?? '',
    labels: (fields.labels ?? []).join(' '),
    description: flat(fields.description),
    // Comment text only (authors are not kept), skipping Déjà Decided's own comments.
    comments: (fields.comment?.comments ?? [])
      .slice(-50)
      .map((c) => flat(c.body))
      .filter((text) => text && !text.includes(MARKER)),
  };
};

/** Everything the Déjà check knows about one issue. */
export const analyseIssue = (issue, decisions) => {
  const matches = matchIssueText(issue, decisions);
  const texts = [issue.summary, issue.description, ...issue.comments];
  const revisit = revisitSignals(texts, decisions);
  const spotted = spotDecisions([issue.description, ...issue.comments], decisions);
  return { matches, revisit, spotted };
};

const checkIssue = async (issueKey) => {
  const [issue, decisions] = await Promise.all([fetchIssue(issueKey), listDecisions('active')]);
  const { matches, revisit, spotted } = analyseIssue(issue, decisions);
  return {
    issueKey,
    summary: issue.summary,
    searched: decisions.length,
    matches: matches.map(({ decision, score, matched }) => ({ ...decision, score: Math.round(score * 100), matched })),
    revisit: revisit.map(({ decision, evidence }) => ({ ...decision, evidence })),
    spotted,
  };
};

const resolver = new Resolver();

resolver.define('getMatches', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: 'No issue in context.' };
  try {
    return await checkIssue(issueKey);
  } catch (error) {
    console.error('[deja] getMatches failed', error);
    return { error: 'Could not check this issue against past decisions.' };
  }
});

/** Logs a decision spotted in this issue, linked back to it. */
resolver.define('logSpotted', async ({ payload, context }) => {
  const issueKey = context?.extension?.issue?.key;
  const sourceUrl = payload.siteUrl && issueKey ? `${payload.siteUrl}/browse/${issueKey}` : undefined;
  const text = await logDecision({ ...payload.decision, sourceUrl });
  const id = text.match(/^Logged DEC-(\d+)/)?.[1];
  return id ? { id: Number(id) } : { error: text };
});

export const issueResolver = resolver.getDefinitions();

/** Status lozenge shown on the collapsed panel, so no click is needed. */
export const issueStatus = async (payload) => {
  const lozenge = (label, type) => ({ status: { type: 'lozenge', value: { label, type } } });
  try {
    const { matches, revisit, spotted } = await checkIssue(payload?.extension?.issue?.key);
    if (revisit.length) return lozenge(`Revisit? · DEC-${revisit[0].id}`, 'inprogress');
    if (matches.length === 1) return lozenge(`Decided · DEC-${matches[0].id}`, 'moved');
    if (matches.length > 1) return lozenge(`${matches.length} past decisions`, 'moved');
    if (spotted.some((s) => !s.alreadyLogged)) return lozenge('Unlogged decision', 'new');
    return lozenge('New topic', 'default');
  } catch (error) {
    console.error('[deja] status failed', error);
    return {};
  }
};
