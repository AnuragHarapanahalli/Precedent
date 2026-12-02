import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

// Compact, always-visible summary in the issue's details sidebar: one verdict
// line per strong precedent. Full details, reasons and actions live in the panel.
const App = () => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    invoke('getPrecedentForIssue').then(setItems).catch((e) => setError(e.message));
  }, []);

  if (error) return <Text>Precedent couldn't check this issue: {error}</Text>;
  if (!items) return <Spinner size="small" label="Checking precedent" />;

  const strong = items.filter((i) => i.strong);
  const weak = items.filter((i) => !i.strong);
  if (!strong.length) {
    return (
      <Text>
        ✓ No past decision or rejection matches this issue.
        {weak.length ? ` Possibly related: ${weak.slice(0, 3).map((w) => w.key).join(', ')}.` : ''}
      </Text>
    );
  }
  return (
    <Stack space="space.100">
      {strong.slice(0, 3).map((it) => (
        <Stack key={it.id} space="space.025">
          <Text weight="bold">{it.verdict.icon} {it.verdict.headline}</Text>
          <Text size="small">{it.key} · {it.title.length > 60 ? `${it.title.slice(0, 59)}…` : it.title}</Text>
        </Stack>
      ))}
      <Text size="small">Details and actions: apps icon under the summary → Precedent.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
