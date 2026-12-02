import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Stack, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const HOURS_PER_CATCH = 2; // stated on the page so the estimate is transparent

const STATUS = {
  active: { appearance: 'success', label: 'active' },
  needs_review: { appearance: 'moved', label: 'needs review' },
  superseded: { appearance: 'default', label: 'superseded' },
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'Needs review' },
  { key: 'decision', label: 'Decisions' },
  { key: 'rejected', label: 'Rejected ideas' },
];

// Needs review first, then decisions, then rejected ideas with a reason, then the rest.
const rank = (r) =>
  (r.status === 'needs_review' ? 0 : 10) + (r.kind === 'decision' ? 0 : 2) + (r.rationale ? 0 : 4) + (r.status === 'superseded' ? 20 : 0);

const REASON_TAG = { link: 'from link', inferred: 'inferred', asked: 'asked', 'meeting-notes': 'meeting notes' };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Plain-English summary of each action's result. */
function describe(action, r, projectKey) {
  switch (action) {
    case 'scan':
      return `Scanned the site: ${plural(r.rejectedIssues, "Won't-Do issue")} grouped into ${plural(r.rejectedGroups, 'rejected idea')} `
        + `(${r.newRejected} new), plus ${plural(r.newDecisions, 'new decision')} from Confluence decision pages`
        + ` and ${plural(r.newMeetingDecisions ?? 0, 'new decision')} from meeting notes.`
        + ' Reasons were inferred from comments, issue links and history where nobody wrote one.'
        + (r.capped ? ' Stopped at the 500-issue limit.' : '');
    case 'seed':
      return `Loaded sample data into ${projectKey}: ${plural(r.issues, 'issue')}, ${plural(r.rejected, 'rejected idea')} and ${plural(r.decisions, 'decision')}. `
        + (r.createHints?.error ? `Create-time hints were not enabled: ${r.createHints.error}` : 'Create-time hints are on for this project.');
    case 'hints':
      return `Create-time hints are on for ${plural(r.issueTypes, 'issue type')} in ${r.projectKey}. Open Create, type a summary and leave the field.`;
    case 'sim':
    case 'check': {
      const prefix = action === 'sim' ? `Added ${plural(r.created, 'recent export request')} to ${projectKey}. ` : '';
      const flagged = r.flagged ?? [];
      return `${prefix}Checked ${plural(r.checked, 'assumption')}: `
        + (flagged.length ? flagged.map((f) => `${f.key} needs review (${f.evidence})`).join('; ') : 'all still hold.');
    }
    case 'twg':
      return r.myTeams
        ? `Teamwork Graph is reachable. You belong to ${plural(r.myTeams.length, 'team')}.`
        : `Teamwork Graph is not reachable: ${r.teamsError ?? r.echoError ?? 'unknown error'}. Check that the app's graph scopes are granted.`;
    default:
      return 'Done.';
  }
}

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
  const [rows, setRows] = useState(null);
  const [s, setS] = useState(null);
  const [projectKey, setProjectKey] = useState('');
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const [filter, setFilter] = useState('all');

  const [loadError, setLoadError] = useState(null);

  const load = async () => {
    setLoadError(null);
    try {
      // Sequential on purpose: on a brand-new install the first call also sets up storage.
      const list = await invoke('listDecisions');
      const st = await invoke('stats');
      setRows(list);
      setS(st);
    } catch (e) {
      setRows([]);
      setLoadError(e.message);
    }
  };
  useEffect(() => { load(); }, []);

  const run = (name, fn) => async () => {
    setBusy(name);
    setMsg(null);
    try {
      const result = await fn();
      setMsg({ text: describe(name, result, projectKey), warn: (result?.flagged?.length ?? 0) > 0 });
      await load();
    } catch (e) {
      setMsg({ error: e.message });
    }
    setBusy(null);
  };

  const empty = s && s.decisions + s.rejected === 0;
  const visible = (rows ?? [])
    .filter((r) => filter === 'all'
      || (filter === 'review' && r.status === 'needs_review')
      || (filter === 'decision' && r.kind === 'decision')
      || (filter === 'rejected' && r.kind === 'rejected'))
    .sort((a, b) => rank(a) - rank(b));
  const needsKey = !projectKey || !!busy;

  return (
    <Stack space="space.300">
      {/* Jira already shows the app name as the page title. */}
      <Text>Know what was rejected, what was decided, and whether it still holds — before you start.</Text>

      {s && (
        <Inline space="space.200" shouldWrap>
          <Stat label="Decisions" value={s.decisions} />
          <Stat label="Rejected ideas" value={s.rejected} />
          <Stat label="Repeat proposals caught" value={s.caught} />
          <Stat label="Need review" value={s.needsReview} />
          <Stat
            label={`Reasons known${s.reasonsRecovered ? ` (${s.reasonsRecovered} recovered automatically)` : ''}`}
            value={`${s.reasonsKnownPct}%`}
          />
          <Stat label={`Hours saved (est. ${HOURS_PER_CATCH}h per catch)`} value={s.caught * HOURS_PER_CATCH} />
        </Inline>
      )}

      {loadError && (
        <SectionMessage appearance="error" title="Precedent couldn't load its data">
          <Stack space="space.100">
            <Text>{loadError}</Text>
            <Button onClick={() => load()}>Retry</Button>
          </Stack>
        </SectionMessage>
      )}

      {empty && (
        <SectionMessage appearance="information" title="Nothing here yet">
          <Text>Scan your site to import Won't-Do issues and Confluence decision pages, or load sample data into a project to try Precedent.</Text>
        </SectionMessage>
      )}

      <Inline space="space.400" shouldWrap alignBlock="start">
        <Stack space="space.100">
          <Heading as="h4">Get started</Heading>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Button appearance="primary" isDisabled={!!busy} onClick={run('scan', () => invoke('runScan'))}>
              {busy === 'scan' ? 'Scanning…' : 'Scan site'}
            </Button>
            <Box xcss={{ width: '200px' }}>
              <Textfield
                aria-label="Project key"
                placeholder="Project key, e.g. SALES"
                onChange={(e) => setProjectKey(e.target.value.trim().toUpperCase())}
              />
            </Box>
            <Button isDisabled={needsKey} onClick={run('seed', () => invoke('seedSampleData', { projectKey }))}>
              {busy === 'seed' ? 'Loading…' : 'Load sample data'}
            </Button>
            <Button isDisabled={needsKey} onClick={run('hints', () => invoke('enableCreateHints', { projectKey }))}>
              {busy === 'hints' ? 'Enabling…' : 'Enable create-time hints'}
            </Button>
          </Inline>
        </Stack>
        <Stack space="space.100">
          <Heading as="h4">Keep decisions current</Heading>
          <Inline space="space.100" alignBlock="center">
            <Button isDisabled={!!busy} onClick={run('check', () => invoke('checkStaleness'))}>
              {busy === 'check' ? 'Checking…' : 'Check decisions now'}
            </Button>
            <Button isDisabled={needsKey} onClick={run('sim', () => invoke('simulateSixMonths', { projectKey }))}>
              {busy === 'sim' ? 'Simulating…' : 'Simulate 6 months'}
            </Button>
          </Inline>
        </Stack>
      </Inline>

      {msg && (
        <SectionMessage appearance={msg.error ? 'error' : msg.warn ? 'warning' : 'success'}>
          <Text>{msg.error ?? msg.text}</Text>
        </SectionMessage>
      )}

      <Stack space="space.100">
        <Inline space="space.050" alignBlock="center">
          <Text>Show:</Text>
          {FILTERS.map((f) => (
            <Button
              key={f.key}
              spacing="compact"
              appearance={filter === f.key ? 'primary' : 'subtle'}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </Inline>
        <DynamicTable
          isLoading={rows === null}
          rowsPerPage={15}
          head={{ cells: ['Key', 'Title', 'Why', 'Kind', 'Status', 'Owner', 'Assumption', 'Source'].map((c) => ({ key: c, content: c })) }}
          rows={visible.map((r) => ({
            key: r.id,
            cells: [
              { key: 'k', content: r.dkey },
              { key: 't', content: Number(r.occurrences) > 1 ? `${r.title} (×${r.occurrences})` : r.title },
              {
                key: 'why',
                content: r.rationale
                  ? `${r.rationale.slice(0, 120)}${REASON_TAG[r.rationale_source] ? ` (${REASON_TAG[r.rationale_source]})` : ''}`
                  : r.ask_open_since ? 'No reason yet — asked, waiting for a reply' : 'No reason recorded',
              },
              { key: 'kind', content: r.kind === 'rejected' ? 'Rejected idea' : 'Decision' },
              {
                key: 's',
                content: <Lozenge appearance={STATUS[r.status]?.appearance ?? 'default'}>{STATUS[r.status]?.label ?? r.status}</Lozenge>,
              },
              { key: 'o', content: [r.owner_name, r.team_name && `team ${r.team_name}`].filter(Boolean).join(' · ') },
              {
                key: 'a',
                content: r.assumption
                  ? `${r.assumption}${r.evidence ? ` — ${r.evidence}` : r.observed_value != null ? ` (now ${r.observed_value})` : ''}`
                  : '',
              },
              { key: 'src', content: r.source_url ? <Link href={r.source_url} openNewTab>Open</Link> : 'Sample data' },
            ],
          }))}
          emptyView={filter === 'all' ? 'No decisions yet' : 'Nothing matches this filter'}
        />
      </Stack>

      <Inline space="space.100" alignBlock="center">
        <Text size="small">Troubleshooting:</Text>
        <Button appearance="subtle" spacing="compact" isDisabled={!!busy} onClick={run('twg', () => invoke('twgProbe'))}>
          {busy === 'twg' ? 'Checking…' : 'Check Teamwork Graph connection'}
        </Button>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
