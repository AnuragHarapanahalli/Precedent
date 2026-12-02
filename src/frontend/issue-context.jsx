import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Lozenge, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

// Compact, always-visible summary in the issue's details sidebar.
// The full card (reasons, Ask why, Supersede) lives in the Precedent panel.
const KIND = {
  rejected: { label: 'Rejected', appearance: 'removed' },
  decision: { label: 'Decided', appearance: 'inprogress' },
  needs_review: { label: 'Outdated?', appearance: 'moved' },
};

const App = () => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    invoke('getPrecedentForIssue').then(setItems).catch((e) => setError(e.message));
  }, []);

  if (error) return <Text>Precedent couldn't check this issue: {error}</Text>;
  if (!items) return <Spinner size="small" label="Checking precedent" />;
  if (!items.length) return <Text>No past decisions or rejected ideas match this issue.</Text>;

  return (
    <Stack space="space.100">
      <Text weight="bold">⚠ {items.length} precedent{items.length > 1 ? 's' : ''} before you start</Text>
      {items.slice(0, 3).map((it) => {
        const k = KIND[it.kind] ?? KIND.decision;
        return (
          <Inline key={it.id} space="space.075" alignBlock="center" shouldWrap>
            <Lozenge appearance={k.appearance}>{k.label}</Lozenge>
            <Text>{it.key}: {it.title.length > 60 ? `${it.title.slice(0, 59)}…` : it.title}</Text>
          </Inline>
        );
      })}
      <Text size="small">Details, reasons and “Ask why”: open the Precedent panel from the apps icon under the summary.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
