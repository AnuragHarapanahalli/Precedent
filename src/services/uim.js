import api, { route } from '@forge/api';

// The jira:uiModifications module only runs where it has been registered
// (per project + issue type + view) through the UI modifications REST API.
const NAME = 'precedent-create-hints';

async function json(res) {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function getProject(projectKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/project/${projectKey}`, {
    headers: { Accept: 'application/json' },
  });
  return json(res);
}

async function listOurUiModifications() {
  const res = await api.asApp().requestJira(route`/rest/api/3/uiModifications?expand=contexts&maxResults=50`, {
    headers: { Accept: 'application/json' },
  });
  return (await json(res)).values ?? [];
}

/**
 * Turn on the create-time precedent hint for every (non-subtask) issue type in a project.
 * Idempotent: merges into our existing UI modification instead of creating duplicates.
 */
export async function enableCreateHints(projectKey) {
  const project = await getProject(projectKey);
  const wanted = (project.issueTypes ?? [])
    .filter((t) => !t.subtask)
    .map((t) => ({ projectId: String(project.id), issueTypeId: String(t.id), viewType: 'GIC' }));
  if (!wanted.length) throw new Error(`Project ${projectKey} has no issue types to enable`);

  const existing = (await listOurUiModifications()).find((u) => u.name === NAME);
  const key = (c) => `${c.projectId}/${c.issueTypeId}/${c.viewType}`;

  if (!existing) {
    await json(await api.asApp().requestJira(route`/rest/api/3/uiModifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: NAME, description: 'Show precedents while creating issues', contexts: wanted }),
    }));
    return { projectKey, issueTypes: wanted.length, created: true };
  }

  const have = new Set((existing.contexts ?? []).map(key));
  const merged = [
    ...(existing.contexts ?? []).map(({ projectId, issueTypeId, viewType }) => ({ projectId, issueTypeId, viewType })),
    ...wanted.filter((c) => !have.has(key(c))),
  ];
  await json(await api.asApp().requestJira(route`/rest/api/3/uiModifications/${existing.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ contexts: merged }),
  }));
  return { projectKey, issueTypes: wanted.length, created: false };
}
