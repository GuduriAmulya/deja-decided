/**
 * The "Déjà check" on Jira issues: reads the issue being viewed and finds
 * past decisions it re-opens. Used by the issue context panel (resolver) and
 * by its collapsed status lozenge (dynamic properties).
 */
import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { listDecisions } from './db';
import { adfToText, matchIssueText } from './match-issue';

const fetchIssue = async (issueKey) => {
  const res = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels`);
  if (!res.ok) throw new Error(`Could not read ${issueKey}: ${res.status}`);
  const { fields } = await res.json();
  return {
    summary: fields.summary ?? '',
    labels: (fields.labels ?? []).join(' '),
    description: adfToText(fields.description).replace(/\s+/g, ' ').trim(),
  };
};

const matchIssue = async (issueKey) => {
  const [issue, decisions] = await Promise.all([fetchIssue(issueKey), listDecisions('active')]);
  const matches = matchIssueText(issue, decisions);
  return {
    issueKey,
    searched: decisions.length,
    matches: matches.map(({ decision, score, matched }) => ({
      ...decision,
      score: Math.round(score * 100),
      matched,
    })),
  };
};

const resolver = new Resolver();

resolver.define('getMatches', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) return { error: 'No issue in context.' };
  try {
    return await matchIssue(issueKey);
  } catch (error) {
    console.error('[deja] getMatches failed', error);
    return { error: 'Could not check this issue against past decisions.' };
  }
});

export const issueResolver = resolver.getDefinitions();

/** Status lozenge shown on the collapsed panel, so no click is needed. */
export const issueStatus = async (payload) => {
  try {
    const issueKey = payload?.extension?.issue?.key;
    const { matches } = await matchIssue(issueKey);
    if (matches.length === 0) return { status: { type: 'lozenge', value: { label: 'New topic', type: 'default' } } };
    const label = matches.length === 1 ? `Decided · DEC-${matches[0].id}` : `${matches.length} past decisions`;
    return { status: { type: 'lozenge', value: { label, type: 'moved' } } };
  } catch (error) {
    console.error('[deja] status failed', error);
    return {};
  }
};
