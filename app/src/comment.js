/** Builds the short Jira comment Déjà Decided leaves on an issue (pure, testable). */

export const MARKER = 'Déjà Decided';
const STRONG_MATCH = 0.5;

// Minimal Atlassian Document Format builders.
const t = (text, bold = false) => ({ type: 'text', text, ...(bold ? { marks: [{ type: 'strong' }] } : {}) });
const p = (...content) => ({ type: 'paragraph', content: content.filter(Boolean) });

const decisionLines = (d) => [
  p(t('Decided: ', true), t(d.decision)),
  d.rationale && p(t('Why: ', true), t(d.rationale)),
  d.rejected && p(t('Rejected: ', true), t(d.rejected)),
  d.revisitIf && p(t('Revisit if: ', true), t(d.revisitIf)),
];

/** Builds the comment for what was found, or null when nothing is worth saying. */
export const buildComment = ({ matches = [], revisit = [], spotted = [] }) => {
  const blocks = [];
  if (revisit.length) {
    const r = revisit[0];
    blocks.push(
      p(t(`⏰ ${MARKER}: `, true), t(`this may meet the condition for revisiting DEC-${r.decision.id} "${r.decision.title}".`)),
      p(t('Condition: ', true), t(r.decision.revisitIf)),
      p(t('Mentioned here: ', true), t(`“${r.evidence}”`)),
      p(t('If the team agrees, log the new decision so it supersedes the old one.'))
    );
  } else if (matches.length && matches[0].score >= STRONG_MATCH) {
    const d = matches[0].decision;
    blocks.push(
      p(t(`🔁 ${MARKER}: `, true), t(`this looks like it re-opens DEC-${d.id} "${d.title}", decided on ${d.decidedOn ?? 'an earlier date'}${d.owner ? ` by ${d.owner}` : ''}.`)),
      ...decisionLines(d),
      p(t('If the "revisit if" condition is not met, this may already be settled. Details are in the Déjà check panel on this issue.'))
    );
  } else {
    const s = spotted.find((x) => !x.alreadyLogged);
    if (!s) return null;
    blocks.push(
      p(t(`💡 ${MARKER}: `, true), t('this comment states a decision that is not logged yet:')),
      p(t(`“${s.quote}”`)),
      p(t('Open the Déjà check panel on this issue to log it in one click, so nobody re-argues it later.'))
    );
  }
  return { type: 'doc', version: 1, content: blocks.filter(Boolean) };
};
