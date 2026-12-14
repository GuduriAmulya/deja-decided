/**
 * Watches Jira without anyone asking: when an issue is created or commented
 * on, Déjà Decided checks it and leaves one short comment if it
 * - re-opens an active decision (new issues only),
 * - suggests a decision's "revisit if" condition is now met, or
 * - states a decision that was never logged (new comments only).
 * Issues labelled "no-deja" are skipped. Every comment the app writes
 * starts with MARKER, so it never reacts to its own comments.
 */
import api, { route } from '@forge/api';
import { listDecisions } from './db';
import { adfToText, matchIssueText } from './match-issue';
import { revisitSignals, spotDecisions } from './signals';
import { fetchIssue } from './issue';
import { buildComment, MARKER } from './comment';

const postComment = async (issueKey, body) => {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) console.error('[deja] comment failed', issueKey, res.status, await res.text());
};

/** Jira event trigger: avi:jira:created:issue and avi:jira:commented:issue. */
export const onIssueEvent = async (event) => {
  try {
    const issueKey = event?.issue?.key;
    if (!issueKey) return;
    const [issue, decisions] = await Promise.all([fetchIssue(issueKey, true), listDecisions('active')]);
    if (decisions.length === 0 || /\bno-deja\b/.test(issue.labels)) return;

    let found;
    if (event.eventType === 'avi:jira:created:issue') {
      found = {
        matches: matchIssueText(issue, decisions),
        revisit: revisitSignals([issue.summary, issue.description], decisions),
        spotted: spotDecisions([issue.description], decisions),
      };
    } else {
      const commentText = adfToText(event?.comment?.body) || issue.comments.at(-1) || '';
      if (!commentText || commentText.includes(MARKER)) return;
      found = {
        revisit: revisitSignals([commentText], decisions),
        spotted: spotDecisions([commentText], decisions),
      };
    }
    const body = buildComment(found);
    if (body) await postComment(issueKey, body);
  } catch (error) {
    console.error('[deja] issue event failed', error);
  }
};
