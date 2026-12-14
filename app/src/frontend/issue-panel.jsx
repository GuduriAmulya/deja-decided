import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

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

const App = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    invoke('getMatches').then(setData).catch(() => setData({ error: 'Could not reach Déjà Decided.' }));
  }, []);

  if (!data) return <Spinner label="Checking past decisions" />;
  if (data.error) return <SectionMessage appearance="error">{data.error}</SectionMessage>;

  const { matches, searched } = data;
  if (matches.length === 0) {
    return (
      <SectionMessage appearance="success" title="New topic">
        <Text>{`No earlier decision covers this issue (${searched} decisions checked).`}</Text>
        <Text>Once it is settled, ask the Déjà Decided agent in Rovo to log it.</Text>
      </SectionMessage>
    );
  }

  const [top, ...rest] = matches;
  return (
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
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
