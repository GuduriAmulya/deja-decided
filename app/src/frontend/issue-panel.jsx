import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  LoadingButton,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  Textfield,
  TextArea,
  Label,
  xcss,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';

const cardStyle = xcss({
  padding: 'space.150',
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

const Field = ({ label, children }) =>
  children ? (
    <Text>
      <Strong>{label}:</Strong> {children}
    </Text>
  ) : null;

const Decision = ({ d }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance="moved" isBold>{`DEC-${d.id}`}</Lozenge>
        <Text>
          <Strong>{d.title}</Strong>
        </Text>
      </Inline>
      <Field label="Decided">{d.decision}</Field>
      <Field label="Why">{d.rationale}</Field>
      <Field label="Rejected">{d.rejected}</Field>
      <Field label="Revisit if">{d.revisitIf}</Field>
      <Text size="small">
        {`${d.owner ?? 'Unknown owner'} · ${d.decidedOn ?? 'no date'}`}
      </Text>
      {d.sourceUrl ? <Link href={d.sourceUrl} openNewTab>Where it was decided</Link> : null}
    </Stack>
  </Box>
);

/** A decision stated in a comment: editable, then one click to log it. */
const Spotted = ({ s, onLogged }) => {
  const [form, setForm] = useState({
    title: '',
    decision: s.decision,
    rationale: s.rationale ?? '',
    rejected: s.rejected ?? '',
    revisitIf: '',
  });
  const [state, setState] = useState(null);
  // Uncontrolled fields plus functional updates: a value echoed back through the
  // Forge bridge can't overwrite newer keystrokes, and pasted text isn't dropped.
  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    if (!form.title.trim()) return setState({ error: 'Give it a short title first.' });
    setState({ saving: true });
    const { siteUrl } = await view.getContext();
    const res = await invoke('logSpotted', { decision: form, siteUrl });
    setState(res.error ? { error: res.error } : { id: res.id });
    if (!res.error) onLogged();
  };

  if (state?.id) {
    return <SectionMessage appearance="success">{`Logged as DEC-${state.id}. Future issues that re-open it will be flagged.`}</SectionMessage>;
  }
  return (
    <Box xcss={cardStyle}>
      <Stack space="space.100">
        <Text>
          <Strong>Quote: </Strong>
          {`“${s.quote}”`}
        </Text>
        <Label labelFor="t">Title</Label>
        <Textfield id="t" placeholder="For example: Session storage" defaultValue="" onChange={set('title')} />
        <Label labelFor="d">Decided</Label>
        <TextArea id="d" defaultValue={s.decision} onChange={set('decision')} />
        <Label labelFor="w">Why</Label>
        <Textfield id="w" defaultValue={s.rationale ?? ''} onChange={set('rationale')} />
        <Label labelFor="r">Rejected options</Label>
        <Textfield id="r" defaultValue={s.rejected ?? ''} onChange={set('rejected')} />
        <Label labelFor="v">Revisit if</Label>
        <Textfield id="v" placeholder="For example: traffic passes 10k requests per second" defaultValue="" onChange={set('revisitIf')} />
        {state?.error ? <SectionMessage appearance="error">{state.error}</SectionMessage> : null}
        <Inline>
          <LoadingButton appearance="primary" isLoading={!!state?.saving} onClick={save}>
            Log this decision
          </LoadingButton>
        </Inline>
      </Stack>
    </Box>
  );
};

const App = () => {
  const [data, setData] = useState(null);
  const load = () =>
    invoke('getMatches').then(setData).catch(() => setData({ error: 'Could not reach Déjà Decided.' }));

  useEffect(() => {
    load();
  }, []);

  if (!data) return <Spinner label="Checking past decisions" />;
  if (data.error) return <SectionMessage appearance="error">{data.error}</SectionMessage>;

  const { matches, searched, revisit = [], spotted = [] } = data;
  const revisitIds = new Set(revisit.map((d) => d.id));
  const unlogged = spotted.filter((s) => !s.alreadyLogged);
  const [top, ...rest] = matches.filter((d) => !revisitIds.has(d.id));

  return (
    <Stack space="space.150">
      {revisit.map((d) => (
        <Stack key={`r${d.id}`} space="space.100">
          <SectionMessage appearance="information" title={`⏰ Time to revisit DEC-${d.id}?`}>
            <Text>{`This issue suggests the condition for revisiting "${d.title}" is now met.`}</Text>
            <Text>
              <Strong>Condition: </Strong>
              {d.revisitIf}
            </Text>
            <Text>
              <Strong>This issue says: </Strong>
              {`“${d.evidence}”`}
            </Text>
            <Text>If the team agrees, log the new decision and mark it as superseding this one.</Text>
          </SectionMessage>
          <Decision d={d} />
        </Stack>
      ))}

      {top ? (
        <Stack space="space.150">
          <SectionMessage appearance="warning" title={`🔁 Already decided: ${top.title}`}>
            <Text>
              {`Your team decided this on ${top.decidedOn ?? 'an earlier date'}. Check whether the "revisit if" conditions are met before re-opening it.`}
            </Text>
          </SectionMessage>
          <Decision d={top} />
          {rest.length ? (
            <Stack space="space.100">
              <Text>
                <Strong>Also related</Strong>
              </Text>
              {rest.map((d) => (
                <Decision key={d.id} d={d} />
              ))}
            </Stack>
          ) : null}
        </Stack>
      ) : null}

      {unlogged.length ? (
        <Stack space="space.100">
          <SectionMessage appearance="discovery" title="💡 Decision spotted, not logged yet">
            <Text>This issue states a decision that is not in the ledger. Check the details and log it, so nobody re-argues it later.</Text>
          </SectionMessage>
          {unlogged.map((s) => (
            <Spotted key={s.quote} s={s} onLogged={() => {}} />
          ))}
        </Stack>
      ) : null}

      {!top && revisit.length === 0 && unlogged.length === 0 ? (
        <SectionMessage appearance="success" title="New topic">
          <Text>{`No earlier decision covers this issue (${searched} decisions checked).`}</Text>
          <Text>When the team settles it, write "Decision: ..." in a comment and it will show up here to log.</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
