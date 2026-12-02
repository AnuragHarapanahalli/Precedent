import React from 'react';
import ForgeReconciler, { Text, useProductContext } from '@forge/react';
import { DecisionForm } from './components/DecisionForm';

// Confluence: highlight text → … → Record as decision.
// The form mounts only once the product context (and so the selected text) is
// available, so its initial state is the real selection.
const App = () => {
  const context = useProductContext();
  if (!context) return <Text>Loading…</Text>;
  return (
    <DecisionForm
      initialStatement={(context.extension?.selectedText ?? '').trim()}
      saveResolver="recordFromConfluence"
    />
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
