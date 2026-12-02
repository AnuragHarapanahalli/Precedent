import React, { useEffect, useState } from 'react';
import {
  Button, Inline, Select, SectionMessage, Stack, Text, TextArea, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const TYPES = ['product', 'vendor', 'policy', 'architecture', 'people'].map((t) => ({ label: t, value: t }));
const REVISIT = [
  { label: 'No revisit', value: 'none' },
  { label: 'Revisit in 3 months', value: '3m' },
  { label: 'Revisit in 6 months', value: '6m' },
  { label: 'Revisit in 12 months', value: '12m' },
  { label: 'Revisit when an issue is done…', value: 'issue' },
];

// Split only after a real word ("...approach. Next"), not after numbers like "Option 3. Virtual".
export const firstSentence = (s) => (s.split(/(?<=\p{L}{3}[.!?])\s/u)[0] ?? s).slice(0, 80);

/**
 * Compact decision form used by the Confluence highlight action and the Jira issue
 * action. Compact on purpose: Confluence's selection popup has limited height, so
 * fields use placeholders + aria-labels instead of separate label rows.
 */
export function DecisionForm({ initialStatement = '', saveResolver, extraPayload = {}, onSaved }) {
  const [title, setTitle] = useState(firstSentence(initialStatement));
  const [statement, setStatement] = useState(initialStatement);
  const [rationale, setRationale] = useState('');
  const [type, setType] = useState('product');
  const [teams, setTeams] = useState([]);
  const [team, setTeam] = useState(null);
  const [revisit, setRevisit] = useState('none');
  const [revisitIssue, setRevisitIssue] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState(null);

  // The user's teams from Teamwork Graph — the owning team enables the
  // "decision maker left the team" check later.
  useEffect(() => {
    invoke('myTeams').then((list) => setTeams((list ?? []).map((t) => ({ label: t.name, value: t.ari })))).catch(() => {});
  }, []);

  if (saved) {
    return (
      <SectionMessage appearance="success">
        <Text>Recorded as {saved}. It will now appear wherever it's relevant.</Text>
      </SectionMessage>
    );
  }

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await invoke(saveResolver, {
        title, statement, rationale, type,
        teamAri: team?.value ?? null, teamName: team?.label ?? null,
        revisit, revisitIssue,
        ...extraPayload,
      });
      setSaved(res.dkey);
      onSaved?.(res);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <Stack space="space.075">
      <Textfield aria-label="Title" placeholder="Title" isCompact defaultValue={title} onChange={(e) => setTitle(e.target.value)} />
      <TextArea aria-label="Decision" placeholder="What was decided" isCompact minimumRows={2} resize="none" defaultValue={statement} onChange={(e) => setStatement(e.target.value)} />
      <TextArea aria-label="Why" placeholder="Why (the reason behind it)" isCompact minimumRows={1} resize="none" onChange={(e) => setRationale(e.target.value)} />
      <Inline space="space.075" alignBlock="center" shouldWrap>
        <Select inputId="type" aria-label="Type" spacing="compact" options={TYPES} defaultValue={TYPES[0]} onChange={(o) => setType(o.value)} />
        <Select inputId="team" aria-label="Owning team" placeholder="Owning team" spacing="compact" isClearable options={teams} onChange={(o) => setTeam(o ?? null)} />
        <Select inputId="revisit" aria-label="Revisit" spacing="compact" options={REVISIT} defaultValue={REVISIT[0]} onChange={(o) => setRevisit(o.value)} />
        {revisit === 'issue' && (
          <Textfield aria-label="Issue key" placeholder="Issue key, e.g. KAN-12" isCompact onChange={(e) => setRevisitIssue(e.target.value)} />
        )}
      </Inline>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      <Inline alignInline="end">
        <Button appearance="primary" isDisabled={!title || !statement || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save decision'}
        </Button>
      </Inline>
    </Stack>
  );
}
