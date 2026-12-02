import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Em, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const KIND = {
  rejected: { label: 'Rejected before', appearance: 'removed' },
  decision: { label: 'Decision in place', appearance: 'inprogress' },
  needs_review: { label: 'May be outdated', appearance: 'moved' },
};

// How a reason was obtained — shown so people know how much to trust it.
const SOURCE = {
  link: 'from an issue link',
  inferred: 'inferred from the discussion',
  asked: 'answered when asked',
  'meeting-notes': 'from meeting notes',
};

/** No reason on record: ask the person who declined it, right on the original issue. */
function AskWhy({ item, onChange }) {
  const [state, setState] = useState(item.askedAt ? 'asked' : 'idle');
  const [error, setError] = useState(null);
  if (state === 'asked') {
    return <Text>No reason recorded yet — asked on the original issue, waiting for a reply.</Text>;
  }
  return (
    <Stack space="space.050">
      <Text>No reason recorded.</Text>
      {item.canAsk && (
        <Inline space="space.100" alignBlock="center">
          <Button
            spacing="compact"
            isDisabled={state === 'asking'}
            onClick={async () => {
              setState('asking');
              setError(null);
              try {
                await invoke('askWhy', { decisionId: item.id });
                setState('asked');
                onChange?.();
              } catch (e) {
                setError(e.message);
                setState('idle');
              }
            }}
          >
            {state === 'asking' ? 'Asking…' : 'Ask why'}
          </Button>
          <Text size="small">Posts a question on the original issue; the reply is remembered.</Text>
        </Inline>
      )}
      {error && <Text size="small">Couldn't ask: {error}</Text>}
    </Stack>
  );
}

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '');

function SupersedeForm({ item, onDone }) {
  const [statement, setStatement] = useState('');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    // The new decision gets its own title from what was decided, not the old one.
    const title = (statement.split(/(?<=\p{L}{3}[.!?])\s/u)[0] ?? statement).slice(0, 80);
    await invoke('supersede', { decisionKey: item.key, title, statement, rationale });
    onDone();
  };
  return (
    <Stack space="space.100">
      <Textfield placeholder="New decision" onChange={(e) => setStatement(e.target.value)} />
      <Textfield placeholder="Why it changed" onChange={(e) => setRationale(e.target.value)} />
      <Button appearance="primary" isDisabled={!statement || saving} onClick={save}>Save new decision</Button>
    </Stack>
  );
}

function Item({ item, onChange }) {
  const [superseding, setSuperseding] = useState(false);
  const k = KIND[item.kind] ?? KIND.decision;
  return (
    <Box padding="space.150" xcss={{ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius' }}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={k.appearance}>{k.label}</Lozenge>
          <Text weight="bold">{item.key}</Text>
          <Text>{fmtDate(item.decidedAt)}</Text>
          <Lozenge>{item.confidence}% match</Lozenge>
        </Inline>
        <Text weight="medium">{item.title}</Text>
        {item.occurrences > 1 && <Text>Rejected {item.occurrences} times</Text>}
        {item.rationale ? (
          <Text>
            <Strong>Why:</Strong> {item.rationale}
            {SOURCE[item.reasonSource] ? <Em> ({SOURCE[item.reasonSource]})</Em> : null}
          </Text>
        ) : (
          <AskWhy item={item} onChange={onChange} />
        )}
        {(item.owner || item.team) && (
          <Text><Strong>Owner:</Strong> {[item.owner, item.team && `team ${item.team}`].filter(Boolean).join(' · ')}</Text>
        )}
        {item.kind === 'needs_review' && item.assumption && (
          <SectionMessage appearance="warning">
            <Text>Assumption “{item.assumption}” no longer holds: {item.evidence}</Text>
          </SectionMessage>
        )}
        <Text size="small">{item.why}</Text>
        <Inline space="space.100">
          {item.sourceUrl && <Link href={item.sourceUrl} openNewTab>Source</Link>}
          {item.kind !== 'rejected' && (
            <Button appearance="subtle" onClick={() => setSuperseding(!superseding)}>Supersede</Button>
          )}
          <Button appearance="subtle" onClick={async () => { await invoke('dismiss', { decisionId: item.id }); onChange(); }}>
            Not relevant
          </Button>
        </Inline>
        {superseding && <SupersedeForm item={item} onDone={() => { setSuperseding(false); onChange(); }} />}
      </Stack>
    </Box>
  );
}

const App = () => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const load = () => invoke('getPrecedentForIssue').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!items) return <Spinner label="Checking precedent" />;
  if (!items.length) {
    return (
      <Text>No past decisions or rejected ideas match this issue. New ground — go for it.</Text>
    );
  }
  return (
    <Stack space="space.150">
      <Heading as="h4">Before you start: {items.length} precedent{items.length > 1 ? 's' : ''}</Heading>
      {items.map((it) => <Item key={it.id} item={it} onChange={load} />)}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
