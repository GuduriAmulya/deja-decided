import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Strong,
  Text,
  Textfield,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const searchStyle = xcss({ width: '100%' });

const head = {
  cells: [
    { key: 'id', content: 'ID', isSortable: true, width: 8 },
    { key: 'title', content: 'Decision', isSortable: true, width: 52 },
    { key: 'owner', content: 'Owner', isSortable: true, width: 15 },
    { key: 'date', content: 'Decided on', isSortable: true, width: 12 },
    { key: 'status', content: 'Status', width: 13 },
  ],
};

const DecisionCell = ({ d }) => (
  <Stack space="space.050">
    <Text>
      <Strong>{d.title}</Strong>
    </Text>
    <Text>{d.decision}</Text>
    {d.rationale ? <Text size="small">{`Why: ${d.rationale}`}</Text> : null}
    {d.rejected ? <Text size="small">{`Rejected: ${d.rejected}`}</Text> : null}
    {d.revisitIf ? <Text size="small">{`Revisit if: ${d.revisitIf}`}</Text> : null}
  </Stack>
);

const StatusCell = ({ d }) =>
  d.status === 'superseded' ? (
    <Stack space="space.050">
      <Lozenge appearance="removed">Superseded</Lozenge>
      {d.supersededBy ? <Text size="small">{`by DEC-${d.supersededBy}`}</Text> : null}
    </Stack>
  ) : (
    <Lozenge appearance="success">Active</Lozenge>
  );

const toRows = (decisions) =>
  decisions.map((d) => ({
    key: `dec-${d.id}`,
    cells: [
      { key: d.id, content: <Lozenge appearance="moved">{`DEC-${d.id}`}</Lozenge> },
      { key: d.title, content: <DecisionCell d={d} /> },
      { key: d.owner ?? '', content: d.owner ?? '-' },
      { key: d.decidedOn ?? '', content: d.decidedOn ?? '-' },
      { key: d.status, content: <StatusCell d={d} /> },
    ],
  }));

const App = () => {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  const refresh = useCallback(async (q) => {
    setLoading(true);
    const result = await invoke('getLedger', { query: q }).catch(() => ({ error: 'Could not reach Déjà Decided.' }));
    setData(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => refresh(query), 300);
    return () => clearTimeout(timer);
  }, [query, refresh]);

  const loadSamples = async () => {
    setLoading(true);
    const result = await invoke('loadSamples').catch(() => ({ error: 'Could not reach Déjà Decided.' }));
    setNotice(
      result.error
        ? { appearance: 'error', text: result.error }
        : { appearance: 'success', text: `Added ${result.added} sample decision${result.added === 1 ? '' : 's'}.` },
    );
    await refresh(query);
  };

  const decisions = data?.decisions ?? [];
  const summary = data && !data.error ? `${data.active} active · ${data.total - data.active} superseded` : '';

  return (
    <Stack space="space.200">
      <Text>
        Every decision your team has logged, with why it was made and when to revisit it. Ask the Déjà Decided
        agent in Rovo to log new ones.
      </Text>
      <Inline space="space.150" alignBlock="center" spread="space-between">
        <Box xcss={searchStyle}>
          <Textfield
            placeholder="Search decisions, or ask a question like 'should we use Kafka?'"
            onChange={(e) => {
              const value = e.target.value;
              setQuery(value);
            }}
          />
        </Box>
        <Button onClick={loadSamples} isDisabled={loading}>
          Load sample decisions
        </Button>
      </Inline>
      {notice ? <SectionMessage appearance={notice.appearance}>{notice.text}</SectionMessage> : null}
      {data?.error ? <SectionMessage appearance="error">{data.error}</SectionMessage> : null}
      {summary ? <Text size="small">{summary}</Text> : null}
      <DynamicTable
        caption={query ? `Best matches for "${query}"` : 'Decision ledger'}
        head={head}
        rows={toRows(decisions)}
        rowsPerPage={10}
        isLoading={loading}
        emptyView={query ? 'No decision matches that search.' : 'No decisions yet. Load the samples or log one in Rovo.'}
      />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
