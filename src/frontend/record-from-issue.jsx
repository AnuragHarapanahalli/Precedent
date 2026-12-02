import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Inline, Select, Spinner, Stack, Text } from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { DecisionForm } from './components/DecisionForm';

// Jira issue "•••" menu → Record decision.
// Decisions are often agreed in a comment thread; pick the comment that states it.
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const App = () => {
  const [comments, setComments] = useState(null);
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    invoke('issueComments').then(setComments).catch(() => setComments([]));
  }, []);

  if (!comments) return <Spinner label="Loading comments" />;

  const options = [
    { label: 'Start from scratch', value: '' },
    ...comments.map((c) => ({ label: `${c.author ?? 'Someone'}: ${clip(c.text, 90)}`, value: c.id })),
  ];
  const chosen = comments.find((c) => c.id === picked?.value);

  return (
    <Stack space="space.150">
      <Heading as="h3">Record a decision from this issue</Heading>
      <Select
        aria-label="Comment"
        placeholder={comments.length ? 'Pick the comment that states the decision' : 'No comments yet — start from scratch'}
        options={options}
        onChange={(o) => setPicked(o)}
      />
      {/* key: remount the form so it starts from the chosen comment */}
      <DecisionForm
        key={picked?.value ?? 'none'}
        initialStatement={chosen?.text ?? ''}
        saveResolver="recordFromIssue"
        extraPayload={{
          commentId: chosen?.id ?? null,
          ownerName: chosen?.author ?? undefined,
          ownerAccountId: chosen?.accountId ?? undefined,
        }}
      />
      <Inline alignInline="end">
        <Button appearance="subtle" onClick={() => view.close()}>Close</Button>
      </Inline>
      <Text size="small">The decision will show up on matching issues, in the Create dialog and in Rovo.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
