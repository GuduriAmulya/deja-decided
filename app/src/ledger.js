/**
 * Resolver for the decision list page (jira:globalPage): lists or searches
 * the whole ledger and loads the sample decisions.
 */
import Resolver from '@forge/resolver';
import { insertDecision, listAllDecisions, markSuperseded } from './db';
import { rankDecisions } from './rank';
import { loadSamples } from './samples';

const resolver = new Resolver();

resolver.define('getLedger', async ({ payload }) => {
  try {
    const all = await listAllDecisions();
    const query = String(payload?.query ?? '').trim();
    const decisions = query
      ? rankDecisions(query, all, { limit: 20 }).map(({ decision }) => decision)
      : all;
    return {
      decisions,
      total: all.length,
      active: all.filter((d) => d.status === 'active').length,
    };
  } catch (error) {
    console.error('[deja] getLedger failed', error);
    return { error: 'Could not load the decision ledger.' };
  }
});

resolver.define('loadSamples', async () => {
  try {
    const added = await loadSamples({
      listAll: listAllDecisions,
      insert: insertDecision,
      supersede: markSuperseded,
    });
    return { added };
  } catch (error) {
    console.error('[deja] loadSamples failed', error);
    return { error: 'Could not load the sample decisions.' };
  }
});

export const ledgerResolver = resolver.getDefinitions();
