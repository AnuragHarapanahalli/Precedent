import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const HOURS_PER_CATCH = 2; // stated on the page so the estimate is transparent

const STATUS = {
  active: 'success',
  needs_review: 'moved',
  superseded: 'default',
};

function Stat({ label, value }) {
  return (
    <Box padding="space.200" xcss={{ backgroundColor: 'color.background.neutral', borderRadius: 'border.radius' }}>
      <Stack>
        <Heading as="h2">{value}</Heading>
        <Text>{label}</Text>
      </Stack>
    </Box>
  );
}

const App = () => {
  const [rows, setRows] = useState([]);
  const [s, setS] = useState(null);
  const [projectKey, setProjectKey] = useState('');
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = async () => {
    const [list, st] = await Promise.all([invoke('listDecisions'), invoke('stats')]);
    setRows(list);
    setS(st);
  };
  useEffect(() => { load(); }, []);

  const run = (name, fn) => async () => {
    setBusy(name);
    setMsg(null);
    try { setMsg(await fn()); await load(); } catch (e) { setMsg({ error: e.message }); }
    setBusy(null);
  };

  const empty = s && s.decisions + s.rejected === 0;

  return (
    <Stack space="space.300">
      <Heading as="h1">Precedent</Heading>
      <Text>Know what was rejected, what was decided, and whether it still holds — before you start.</Text>

      {s && (
        <Inline space="space.200">
          <Stat label="Decisions" value={s.decisions} />
          <Stat label="Rejected ideas" value={s.rejected} />
          <Stat label="Repeat proposals caught" value={s.caught} />
          <Stat label="Need review" value={s.needsReview} />
          <Stat label={`Hours saved (est. ${HOURS_PER_CATCH}h/catch)`} value={s.caught * HOURS_PER_CATCH} />
        </Inline>
      )}

      {empty && (
        <SectionMessage appearance="information" title="Nothing here yet">
          <Text>Scan your site for existing decisions and Won't-Do issues, or load sample data into a project.</Text>
        </SectionMessage>
      )}

      <Inline space="space.100" alignBlock="end">
        <Button appearance="primary" isDisabled={!!busy} onClick={run('scan', () => invoke('runScan'))}>
          {busy === 'scan' ? 'Scanning…' : 'Scan site'}
        </Button>
        <Textfield placeholder="Project key, e.g. DEMO" onChange={(e) => setProjectKey(e.target.value.toUpperCase())} />
        <Button isDisabled={!projectKey || !!busy} onClick={run('seed', () => invoke('seedSampleData', { projectKey }))}>
          {busy === 'seed' ? 'Loading…' : 'Load sample data'}
        </Button>
        <Button isDisabled={!projectKey || !!busy} onClick={run('sim', () => invoke('simulateSixMonths', { projectKey }))}>
          {busy === 'sim' ? 'Simulating…' : 'Simulate 6 months'}
        </Button>
        <Button isDisabled={!projectKey || !!busy} onClick={run('hints', () => invoke('enableCreateHints', { projectKey }))}>
          {busy === 'hints' ? 'Enabling…' : 'Enable create-time hints'}
        </Button>
        <Button isDisabled={!!busy} onClick={run('check', () => invoke('checkStaleness'))}>
          {busy === 'check' ? 'Checking…' : 'Check decisions now'}
        </Button>
        <Button appearance="subtle" isDisabled={!!busy} onClick={run('twg', () => invoke('twgProbe'))}>
          {busy === 'twg' ? 'Checking…' : 'Check Teamwork Graph'}
        </Button>
      </Inline>

      {msg && (
        <SectionMessage appearance={msg.error ? 'error' : 'success'}>
          <Text>{msg.error ?? JSON.stringify(msg)}</Text>
        </SectionMessage>
      )}

      <DynamicTable
        head={{ cells: ['Key', 'Title', 'Why', 'Kind', 'Status', 'Owner', 'Assumption', 'Source'].map((c) => ({ key: c, content: c })) }}
        rows={rows.map((r) => ({
          key: r.id,
          cells: [
            { key: 'k', content: r.dkey },
            { key: 't', content: Number(r.occurrences) > 1 ? `${r.title} (×${r.occurrences})` : r.title },
            { key: 'why', content: r.rationale ? r.rationale.slice(0, 120) : 'No reason recorded' },
            { key: 'kind', content: r.kind === 'rejected' ? 'Rejected idea' : 'Decision' },
            { key: 's', content: <Lozenge appearance={STATUS[r.status] ?? 'default'}>{r.status.replace('_', ' ')}</Lozenge> },
            { key: 'o', content: [r.owner_name, r.team_name && `team ${r.team_name}`].filter(Boolean).join(' · ') },
            {
              key: 'a',
              content: r.assumption
                ? `${r.assumption}${r.evidence ? ` — ${r.evidence}` : r.observed_value != null ? ` (now ${r.observed_value})` : ''}`
                : '',
            },
            { key: 'src', content: r.source_url ? <Link href={r.source_url} openNewTab>Open</Link> : r.source_type },
          ],
        }))}
        emptyView="No decisions yet"
      />
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
