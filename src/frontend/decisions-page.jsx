import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Button, DynamicTable, Heading, Inline, Link, Lozenge, ProgressBar, SectionMessage, Stack,
  Tab, TabList, TabPanel, Tabs, Text, Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const STATUS = {
  active: { appearance: 'success', label: 'active' },
  needs_review: { appearance: 'moved', label: 'needs review' },
  superseded: { appearance: 'default', label: 'superseded' },
};
const REASON_TAG = { link: 'from link', inferred: 'inferred', asked: 'asked', 'meeting-notes': 'meeting notes' };
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'Needs review' },
  { key: 'decision', label: 'Decisions' },
  { key: 'rejected', label: 'Rejected ideas' },
];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '');
const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? '');
const canAsk = (r) => !r.rationale && (String(r.related_keys ?? '').split(',').filter(Boolean).length > 0 || r.source_type === 'sample');

// Needs review first, then decisions, then rejected ideas with a reason, then the rest.
const rank = (r) =>
  (r.status === 'needs_review' ? 0 : 10) + (r.kind === 'decision' ? 0 : 2) + (r.rationale ? 0 : 4) + (r.status === 'superseded' ? 20 : 0);

/** Plain-English summary of each action's result. */
function describe(action, r, projectKey) {
  switch (action) {
    case 'scan':
      return `Scanned the site: ${plural(r.rejectedIssues, "Won't-Do issue")} grouped into ${plural(r.rejectedGroups, 'rejected idea')} `
        + `(${r.newRejected} new), ${plural(r.newDecisions, 'new decision')} from Confluence decision pages and `
        + `${plural(r.newMeetingDecisions ?? 0, 'new decision')} from meeting notes. Reasons and owners were inferred from comments, links and history.`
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
    case 'ask':
      return `Asked on ${r.askedOn}${r.mentioned ? ', mentioning whoever declined it' : ''}. The reply will be saved as the reason.`;
    case 'valid':
      return 'Marked as still valid. It won’t be flagged again for 30 days.';
    case 'twg':
      return r.myTeams
        ? `Teamwork Graph is reachable. You belong to ${plural(r.myTeams.length, 'team')}.`
        : `Teamwork Graph is not reachable: ${r.teamsError ?? r.echoError ?? 'unknown error'}. Check that the app's graph scopes are granted.`;
    default:
      return 'Done.';
  }
}

function Tile({ label, value, children }) {
  return (
    <Box padding="space.200" xcss={{ backgroundColor: 'color.background.neutral', borderRadius: 'border.radius', minWidth: '150px' }}>
      <Stack space="space.050">
        <Heading as="h2">{value}</Heading>
        <Text>{label}</Text>
        {children}
      </Stack>
    </Box>
  );
}

function Section({ title, hint, children }) {
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="baseline">
        <Heading as="h4">{title}</Heading>
        {hint && <Text size="small">{hint}</Text>}
      </Inline>
      {children}
    </Stack>
  );
}

function Row({ icon, title, detail, children }) {
  return (
    <Box padding="space.100" xcss={{ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius' }}>
      <Inline space="space.150" alignBlock="center" spread="space-between" shouldWrap>
        <Stack space="space.025">
          <Text weight="medium">{icon} {title}</Text>
          {detail && <Text size="small">{detail}</Text>}
        </Stack>
        <Inline space="space.075" alignBlock="center">{children}</Inline>
      </Inline>
    </Box>
  );
}

/** Shown on an empty site: three steps to a working Precedent. */
function FirstRun({ busy, run, projectKey, setProjectKey }) {
  return (
    <SectionMessage appearance="information" title="Get Precedent working in a minute">
      <Stack space="space.150">
        <Text>Precedent learns from what your teams already did — no extra documentation needed.</Text>
        <Inline space="space.100" alignBlock="center">
          <Text weight="bold">1.</Text>
          <Button appearance="primary" isDisabled={!!busy} onClick={run('scan', () => invoke('runScan'))}>
            {busy === 'scan' ? 'Scanning…' : 'Scan this site'}
          </Button>
          <Text size="small">Imports Won't-Do issues, decision pages and meeting-note decisions.</Text>
        </Inline>
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text weight="bold">2.</Text>
          <Text>No history yet? Load a demo project:</Text>
          <Box xcss={{ width: '180px' }}>
            <Textfield aria-label="Project key" placeholder="Project key, e.g. KAN" onChange={(e) => setProjectKey(e.target.value.trim().toUpperCase())} />
          </Box>
          <Button isDisabled={!projectKey || !!busy} onClick={run('seed', () => invoke('seedSampleData', { projectKey }))}>
            {busy === 'seed' ? 'Loading…' : 'Load sample data'}
          </Button>
        </Inline>
        <Inline space="space.100" alignBlock="center">
          <Text weight="bold">3.</Text>
          <Text>Create an issue in that project and type a summary — e.g. “Customer wants CSV export of reports”.</Text>
        </Inline>
      </Stack>
    </SectionMessage>
  );
}

function Overview({ rows, s, busy, run }) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const attention = [
    ...rows.filter((r) => r.status === 'needs_review').map((r) => ({ r, type: 'review' })),
    ...rows
      .filter((r) => r.status !== 'superseded' && !r.rationale && canAsk(r) && !r.ask_open_since)
      .sort((a, b) => Number(b.occurrences ?? 1) - Number(a.occurrences ?? 1))
      .slice(0, 4)
      .map((r) => ({ r, type: 'ask' })),
    ...rows.filter((r) => r.ask_open_since && !r.rationale).map((r) => ({ r, type: 'waiting' })),
  ];
  const repeated = rows
    .filter((r) => r.kind === 'rejected' && Number(r.occurrences ?? 1) > 1)
    .sort((a, b) => Number(b.occurrences) - Number(a.occurrences))
    .slice(0, 6);
  const changes = rows.filter((r) => r.status === 'superseded' && r.superseded_by && byId.get(r.superseded_by)).slice(0, 4);

  return (
    <Stack space="space.300">
      <Inline space="space.150" shouldWrap>
        <Tile label="Decisions on record" value={s.decisions} />
        <Tile label="Rejected ideas remembered" value={s.rejected} />
        <Tile label="Repeat proposals caught" value={s.caught} />
        <Tile label="Need review" value={s.needsReview} />
        <Tile label="Reasons known" value={`${s.reasonsKnownPct}%`}>
          <ProgressBar value={s.reasonsKnownPct / 100} ariaLabel="Reasons known" />
          <Text size="small">{s.reasonsRecovered} recovered without anyone writing docs</Text>
        </Tile>
      </Inline>

      <Section title="Needs attention" hint={attention.length ? plural(attention.length, 'item') : 'Nothing right now'}>
        {attention.length === 0 && <Text>✓ Every decision's assumptions still hold, and every frequent rejection has a reason.</Text>}
        {attention.map(({ r, type }) => (
          <Row
            key={`${type}-${r.id}`}
            icon={type === 'review' ? '⚠' : type === 'ask' ? '?' : '…'}
            title={`${r.dkey} · ${clip(r.title, 70)}`}
            detail={
              type === 'review' ? `May be outdated — ${r.evidence ?? r.assumption ?? 'an assumption no longer holds'}`
                : type === 'ask' ? `No reason recorded${Number(r.occurrences) > 1 ? ` · re-proposed ${r.occurrences}×` : ''}`
                  : 'Asked why — waiting for a reply on the original issue'
            }
          >
            {type === 'review' && (
              <Button spacing="compact" isDisabled={!!busy} onClick={run('valid', () => invoke('markReviewed', { decisionId: r.id }))}>
                Still valid
              </Button>
            )}
            {type === 'ask' && (
              <Button appearance="primary" spacing="compact" isDisabled={!!busy} onClick={run('ask', () => invoke('askWhy', { decisionId: r.id }))}>
                Ask why
              </Button>
            )}
            {r.source_url && <Link href={r.source_url} openNewTab>Open</Link>}
          </Row>
        ))}
      </Section>

      <Inline space="space.400" shouldWrap alignBlock="start">
        <Box xcss={{ minWidth: '320px' }}>
          <Section title="Most re-proposed ideas" hint="from your Won't-Do history">
            {repeated.length === 0 && <Text>No idea has been rejected more than once yet.</Text>}
            {repeated.map((r) => (
              <Inline key={r.id} space="space.100" alignBlock="center" spread="space-between">
                <Text>{clip(r.title, 48)}</Text>
                <Inline space="space.075" alignBlock="center">
                  <Lozenge appearance="removed">{r.occurrences}×</Lozenge>
                  <Text size="small">{r.rationale ? '✓ reason known' : '? no reason'}</Text>
                </Inline>
              </Inline>
            ))}
          </Section>
        </Box>
        <Box xcss={{ minWidth: '320px' }}>
          <Section title="Recent decision changes" hint="superseded → current">
            {changes.length === 0 && <Text>No decision has been superseded yet.</Text>}
            {changes.map((old) => {
              const now = byId.get(old.superseded_by);
              return (
                <Stack key={old.id} space="space.025">
                  <Text size="small">{old.dkey} ({fmtDate(old.decided_at)}): {clip(old.title, 50)}</Text>
                  <Text>↳ {now.dkey} ({fmtDate(now.decided_at)}): {clip(now.title, 60)}</Text>
                  {now.rationale && <Text size="small">Why it changed: {clip(now.rationale, 90)}</Text>}
                </Stack>
              );
            })}
          </Section>
        </Box>
      </Inline>
    </Stack>
  );
}

function Log({ rows }) {
  const [filter, setFilter] = useState('all');
  const byId = new Map(rows.map((r) => [r.id, r]));
  const visible = rows
    .filter((r) => filter === 'all'
      || (filter === 'review' && r.status === 'needs_review')
      || (filter === 'decision' && r.kind === 'decision')
      || (filter === 'rejected' && r.kind === 'rejected'))
    .sort((a, b) => rank(a) - rank(b));
  return (
    <Stack space="space.100">
      <Inline space="space.050" alignBlock="center">
        <Text>Show:</Text>
        {FILTERS.map((f) => (
          <Button key={f.key} spacing="compact" appearance={filter === f.key ? 'primary' : 'subtle'} onClick={() => setFilter(f.key)}>
            {f.label}
          </Button>
        ))}
      </Inline>
      <DynamicTable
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
                ? `${clip(r.rationale, 120)}${REASON_TAG[r.rationale_source] ? ` (${REASON_TAG[r.rationale_source]})` : ''}`
                : r.ask_open_since ? 'No reason yet — asked, waiting for a reply' : 'No reason recorded',
            },
            { key: 'kind', content: r.kind === 'rejected' ? 'Rejected idea' : 'Decision' },
            {
              key: 's',
              content: r.status === 'superseded' && byId.get(r.superseded_by)
                ? <Lozenge>{`replaced by ${byId.get(r.superseded_by).dkey}`}</Lozenge>
                : <Lozenge appearance={STATUS[r.status]?.appearance ?? 'default'}>{STATUS[r.status]?.label ?? r.status}</Lozenge>,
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
  );
}

function Setup({ busy, run, projectKey, setProjectKey }) {
  const needsKey = !projectKey || !!busy;
  return (
    <Stack space="space.300">
      <Section title="Import" hint="safe to re-run; nothing is duplicated">
        <Inline space="space.100" alignBlock="center">
          <Button appearance="primary" isDisabled={!!busy} onClick={run('scan', () => invoke('runScan'))}>
            {busy === 'scan' ? 'Scanning…' : 'Scan site'}
          </Button>
          <Text size="small">Won't-Do issues (grouped, reasons and owners inferred), DACI / decision pages, meeting-note decisions.</Text>
        </Inline>
      </Section>
      <Section title="Project" hint="sample data, create-time hints and the demo simulation work per project">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Box xcss={{ width: '200px' }}>
            <Textfield aria-label="Project key" placeholder="Project key, e.g. SALES" onChange={(e) => setProjectKey(e.target.value.trim().toUpperCase())} />
          </Box>
          <Button isDisabled={needsKey} onClick={run('hints', () => invoke('enableCreateHints', { projectKey }))}>
            {busy === 'hints' ? 'Enabling…' : 'Enable create-time hints'}
          </Button>
          <Button isDisabled={needsKey} onClick={run('seed', () => invoke('seedSampleData', { projectKey }))}>
            {busy === 'seed' ? 'Loading…' : 'Load sample data'}
          </Button>
          <Button isDisabled={needsKey} onClick={run('sim', () => invoke('simulateSixMonths', { projectKey }))}>
            {busy === 'sim' ? 'Simulating…' : 'Demo: simulate 6 months'}
          </Button>
        </Inline>
      </Section>
      <Section title="Checks" hint="runs hourly; team checks run when triggered here">
        <Inline space="space.100" alignBlock="center">
          <Button isDisabled={!!busy} onClick={run('check', () => invoke('checkStaleness'))}>
            {busy === 'check' ? 'Checking…' : 'Check decisions now'}
          </Button>
          <Button appearance="subtle" isDisabled={!!busy} onClick={run('twg', () => invoke('twgProbe'))}>
            {busy === 'twg' ? 'Checking…' : 'Check Teamwork Graph connection'}
          </Button>
        </Inline>
      </Section>
    </Stack>
  );
}

const App = () => {
  const [rows, setRows] = useState(null);
  const [s, setS] = useState(null);
  const [projectKey, setProjectKey] = useState('');
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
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

  return (
    <Stack space="space.200">
      {/* Jira already shows the app name as the page title. */}
      <Text>Know what was rejected, what was decided, and whether it still holds — before you start.</Text>

      {loadError && (
        <SectionMessage appearance="error" title="Precedent couldn't load its data">
          <Stack space="space.100">
            <Text>{loadError}</Text>
            <Button onClick={() => load()}>Retry</Button>
          </Stack>
        </SectionMessage>
      )}

      {msg && (
        <SectionMessage appearance={msg.error ? 'error' : msg.warn ? 'warning' : 'success'}>
          <Text>{msg.error ?? msg.text}</Text>
        </SectionMessage>
      )}

      {empty ? (
        <FirstRun busy={busy} run={run} projectKey={projectKey} setProjectKey={setProjectKey} />
      ) : (
        <Tabs id="precedent-tabs">
          <TabList>
            <Tab>Overview</Tab>
            <Tab>Decision log</Tab>
            <Tab>Setup</Tab>
          </TabList>
          <TabPanel>
            <Box paddingBlock="space.200">
              {rows && s ? <Overview rows={rows} s={s} busy={busy} run={run} /> : <Text>Loading…</Text>}
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              {rows ? <Log rows={rows} /> : <Text>Loading…</Text>}
            </Box>
          </TabPanel>
          <TabPanel>
            <Box paddingBlock="space.200">
              <Setup busy={busy} run={run} projectKey={projectKey} setProjectKey={setProjectKey} />
            </Box>
          </TabPanel>
        </Tabs>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
