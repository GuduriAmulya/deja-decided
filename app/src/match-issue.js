/** Pure helpers for matching a Jira issue to past decisions (no Forge APIs, so testable). */
import { rankDecisions } from './rank.js';

/** Flattens Atlassian Document Format (issue descriptions) to plain text. */
export const adfToText = (node) => {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(adfToText).join(' ');
};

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

/**
 * Ranks decisions against the issue. The summary (plus labels) is the
 * strongest signal; description sentences are ranked one by one. Each decision keeps its best score.
 */
export const matchIssueText = (issue, decisions, limit = 3) => {
  const best = new Map();
  const consider = (results) => {
    for (const r of results) {
      const prev = best.get(r.decision.id);
      if (!prev || r.score > prev.score) best.set(r.decision.id, r);
    }
  };
  consider(rankDecisions(`${issue.summary} ${issue.labels}`, decisions, { limit }));
  // Long descriptions dilute a match, so each sentence is ranked on its own
  // (stricter threshold): one sentence re-opening a decision is enough.
  const sentences = (issue.description ?? '')
    .slice(0, 4000)
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => s.trim().split(/\s+/).length >= 3)
    .slice(0, 40);
  // A sentence counts when it shares at least 3 distinct key terms with a
  // decision; its score grows with how many it shares.
  for (const sentence of sentences) {
    const hits = rankDecisions(sentence, decisions, { limit, minScore: 0 })
      .filter((r) => r.matched.length >= 3)
      .map((r) => ({ ...r, score: Math.max(r.score, Math.min(0.9, 0.3 + 0.15 * r.matched.length)) }));
    consider(hits);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
};

