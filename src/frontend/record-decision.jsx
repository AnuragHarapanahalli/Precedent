import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button, Inline, Label, Select, SectionMessage, Stack, Text, TextArea, Textfield, useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const TYPES = ['product', 'vendor', 'policy', 'architecture', 'people'].map((t) => ({ label: t, value: t }));

// Split only after a real word ("...approach. Next"), not after numbers like "Option 3. Virtual".
const firstSentence = (s) => (s.split(/(?<=\p{L}{3}[.!?])\s/u)[0] ?? s).slice(0, 80);

// Mounted only once the product context (and so the selected text) is available,
// so the initial state is the real selection rather than an empty string.
function DecisionForm({ selected }) {
  const [title, setTitle] = useState(firstSentence(selected));
  const [statement, setStatement] = useState(selected);
  const [rationale, setRationale] = useState('');
  const [type, setType] = useState('product');
  const [teams, setTeams] = useState([]);
  const [team, setTeam] = useState(null);
  const [saving, setSaving] = useState(false);

  // The user's teams from Teamwork Graph — the owning team enables the
  // "decision maker left the team" check later.
  useEffect(() => {
    invoke('myTeams').then((list) => setTeams((list ?? []).map((t) => ({ label: t.name, value: t.ari })))).catch(() => {});
  }, []);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(null);

  if (saved) {
    return (
      <SectionMessage appearance="success">
        <Text>Recorded as {saved}. It will now appear wherever it's relevant.</Text>
      </SectionMessage>
    );
  }

  // TODO (day 8): pre-fill title/rationale/type with Rovo or Forge LLM from the surrounding page.
  return (
    // Compact on purpose: Confluence's selection popup has limited height, and the
    // Save button must stay visible without scrolling.
    <Stack space="space.050">
      <Label labelFor="title">Title</Label>
      <Textfield id="title" isCompact defaultValue={title} onChange={(e) => setTitle(e.target.value)} />
      <Label labelFor="statement">Decision</Label>
      <TextArea id="statement" isCompact minimumRows={2} resize="none" defaultValue={statement} onChange={(e) => setStatement(e.target.value)} />
      <Label labelFor="rationale">Why</Label>
      <TextArea id="rationale" isCompact minimumRows={2} resize="none" placeholder="Reason behind the decision" onChange={(e) => setRationale(e.target.value)} />
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Select inputId="type" aria-label="Type" spacing="compact" options={TYPES} defaultValue={TYPES[0]} onChange={(o) => setType(o.value)} />
        <Select
          inputId="team"
          aria-label="Owning team"
          placeholder="Owning team (optional)"
          spacing="compact"
          isClearable
          options={teams}
          onChange={(o) => setTeam(o ?? null)}
        />
      </Inline>
      <Inline alignInline="end">
      <Button
        appearance="primary"
        isDisabled={!title || !statement || saving}
        onClick={async () => {
          setSaving(true);
          try {
            const res = await invoke('recordFromConfluence', {
              title, statement, rationale, type, teamAri: team?.value ?? null, teamName: team?.label ?? null,
            });
            setSaved(res.dkey);
          } catch (e) {
            setError(e.message);
            setSaving(false);
          }
        }}
      >
        {saving ? 'Saving…' : 'Save decision'}
      </Button>
      </Inline>
    </Stack>
  );
}

const App = () => {
  const context = useProductContext();
  if (!context) return <Text>Loading…</Text>;
  return <DecisionForm selected={(context.extension?.selectedText ?? '').trim()} />;
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
