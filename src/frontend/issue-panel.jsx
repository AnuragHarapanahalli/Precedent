import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, Em, Heading, Inline, Link, Spinner, Stack, Strong, Text, Textfield, SectionMessage,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// The card leads with a plain-language verdict ("Don't redo this — rejected: …"),
// then the reason, then quiet metadata, then one main action for the state.
const TONE = {
  danger: 'color.background.danger',
  warning: 'color.background.warning',
  info: 'color.background.information',
};

// How a reason was obtained — shown so people know how much to trust it.
const SOURCE = {
  link: 'from an issue link',
  inferred: 'inferred from the discussion',
  asked: 'answered when asked',
  'meeting-notes': 'from meeting notes',
};

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : null);
const firstSentence = (s) => (s.split(/(?<=\p{L}{3}[.!?])\s/u)[0] ?? s).slice(0, 80);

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
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Button
            appearance="primary"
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
          <Text size="small">Asks whoever declined it, on the original issue. The reply is remembered.</Text>
        </Inline>
      )}
      {error && <Text size="small">Couldn't ask: {error}</Text>}
    </Stack>
  );
}

function SupersedeForm({ item, onDone }) {
  const [statement, setStatement] = useState('');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    // The new decision gets its own title from what was decided, not the old one.
    await invoke('supersede', { decisionKey: item.key, title: firstSentence(statement), statement, rationale });
    onDone();
  };
  return (
    <Stack space="space.100">
      <Textfield aria-label="New decision" placeholder="What is decided now" onChange={(e) => setStatement(e.target.value)} />
      <Textfield aria-label="Why it changed" placeholder="Why it changed" onChange={(e) => setRationale(e.target.value)} />
      <Inline space="space.100">
        <Button appearance="primary" isDisabled={!statement || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save new decision'}
        </Button>
      </Inline>
    </Stack>
  );
}

function Card({ item, onChange }) {
  const [superseding, setSuperseding] = useState(false);
  const [busy, setBusy] = useState(false);
  const v = item.verdict;
  const meta = [
    item.owner && `${item.owner}${item.team ? ` · team ${item.team}` : ''}`,
    fmtDate(item.decidedAt),
    item.occurrences > 1 && `rejected ${item.occurrences}×`,
    item.key,
    `${item.confidence}% match`,
  ].filter(Boolean).join(' · ');
  const act = (fn) => async () => { setBusy(true); try { await fn(); onChange(); } finally { setBusy(false); } };

  return (
    <Box xcss={{ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius', overflow: 'hidden' }}>
      <Box padding="space.100" xcss={{ backgroundColor: TONE[v.tone] }}>
        <Text weight="bold">{v.icon} {v.headline}</Text>
      </Box>
      <Box padding="space.150">
        <Stack space="space.100">
          <Text weight="medium">{item.title}</Text>
          {item.rationale ? (
            <Text>
              “{item.rationale}”
              {SOURCE[item.reasonSource] ? <Em> ({SOURCE[item.reasonSource]})</Em> : null}
            </Text>
          ) : (
            <AskWhy item={item} onChange={onChange} />
          )}
          {item.kind === 'needs_review' && item.assumption && (
            <Text size="small"><Strong>Assumption:</Strong> {item.assumption}</Text>
          )}
          {item.supersedes && (
            <Text size="small">
              ↳ Replaces {item.supersedes.key}{fmtDate(item.supersedes.decidedAt) ? ` (${fmtDate(item.supersedes.decidedAt)})` : ''}: {item.supersedes.title}
            </Text>
          )}
          <Text size="small">{meta}</Text>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            {item.kind === 'needs_review' && (
              <>
                <Button appearance="primary" spacing="compact" onClick={() => setSuperseding(!superseding)}>Supersede</Button>
                <Button spacing="compact" isDisabled={busy} onClick={act(() => invoke('markReviewed', { decisionId: item.id }))}>Still valid</Button>
              </>
            )}
            {item.kind === 'decision' && (
              <Button spacing="compact" onClick={() => setSuperseding(!superseding)}>Supersede</Button>
            )}
            {item.sourceUrl && <Link href={item.sourceUrl} openNewTab>Open original</Link>}
            <Button appearance="subtle" spacing="compact" isDisabled={busy} onClick={act(() => invoke('dismiss', { decisionId: item.id }))}>
              Not relevant
            </Button>
          </Inline>
          {superseding && <SupersedeForm item={item} onDone={() => { setSuperseding(false); onChange(); }} />}
        </Stack>
      </Box>
    </Box>
  );
}

/** Weak matches: one quiet line each, never an alarm. */
function PossiblyRelated({ items, onChange }) {
  if (!items.length) return null;
  return (
    <Stack space="space.050">
      <Text size="small" weight="medium">Possibly related</Text>
      {items.map((it) => (
        <Inline key={it.id} space="space.100" alignBlock="center" shouldWrap>
          <Text size="small">{it.key}: {it.title} ({it.confidence}% match)</Text>
          {it.sourceUrl && <Link href={it.sourceUrl} openNewTab>Open</Link>}
          <Button appearance="subtle" spacing="compact" onClick={async () => { await invoke('dismiss', { decisionId: it.id }); onChange(); }}>
            Not relevant
          </Button>
        </Inline>
      ))}
    </Stack>
  );
}

const App = () => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const load = () => invoke('getPrecedentForIssue').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!items) return <Spinner label="Checking precedent" />;

  const strong = items.filter((i) => i.strong);
  const weak = items.filter((i) => !i.strong);
  if (!items.length) {
    return <Text>✓ No past decisions or rejected ideas match this issue. New ground — go for it.</Text>;
  }
  return (
    <Stack space="space.150">
      <Heading as="h4">
        {strong.length
          ? `Before you start: ${strong.length} precedent${strong.length > 1 ? 's' : ''}`
          : 'No direct precedent — a few possibly related'}
      </Heading>
      {strong.map((it) => <Card key={it.id} item={it} onChange={load} />)}
      <PossiblyRelated items={weak} onChange={load} />
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
