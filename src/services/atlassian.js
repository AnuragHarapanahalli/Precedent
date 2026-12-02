import api, { route } from '@forge/api';
import { isUsefulReason } from './scan-grouping';

// asUser → results respect the viewer's permissions (used for anything shown to a user).
// asApp  → background jobs and seeding.
const jira = (asUser) => (asUser ? api.asUser() : api.asApp());

async function json(res) {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

/** Jira JQL search (enhanced /search/jql endpoint). */
export async function searchIssues(jqlQuery, { fields = ['summary'], max = 50, asUser = false } = {}) {
  const res = await jira(asUser).requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: jqlQuery, fields, maxResults: max }),
  });
  return (await json(res)).issues ?? [];
}

/** Paginated JQL search (follows nextPageToken up to maxTotal issues). */
export async function searchAllIssues(jqlQuery, { fields = ['summary'], maxTotal = 500 } = {}) {
  const all = [];
  let nextPageToken;
  do {
    const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql: jqlQuery, fields, maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    const page = await json(res);
    all.push(...(page.issues ?? []));
    nextPageToken = page.nextPageToken;
  } while (nextPageToken && all.length < maxTotal);
  return all.slice(0, maxTotal);
}

export async function countIssues(jqlQuery) {
  const res = await api.asApp().requestJira(route`/rest/api/3/search/approximate-count`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql: jqlQuery }),
  });
  return (await json(res)).count ?? 0;
}

/** Display name of the user making the request (null if it can't be resolved). */
export async function getCurrentUserName() {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/myself`, { headers: { Accept: 'application/json' } });
    return res.ok ? (await res.json()).displayName ?? null : null;
  } catch {
    return null;
  }
}

export async function getIssue(issueKey, { asUser = true } = {}) {
  const res = await jira(asUser).requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,project`,
    { headers: { Accept: 'application/json' } },
  );
  return json(res);
}

export async function getLastComment(issueKey) {
  const res = await api.asApp().requestJira(
    route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=5`,
    { headers: { Accept: 'application/json' } },
  );
  // Most recent comment by a person that actually explains something
  // (skip automation/bots, status notifications and "looks great!"-style replies).
  const c = ((await json(res)).comments ?? []).find(
    (x) => !/automation|bot\b/i.test(x.author?.displayName ?? '') && x.author?.accountType !== 'app' && isUsefulReason(adfToText(x.body)),
  );
  return c ? { text: adfToText(c.body).trim(), author: c.author?.displayName, created: c.created } : null;
}

/** Comments written by people (newest first), as plain text. */
export async function getHumanComments(issueKey, { max = 20, asUser = false } = {}) {
  const res = await jira(asUser).requestJira(
    route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=${max}`,
    { headers: { Accept: 'application/json' } },
  );
  return ((await json(res)).comments ?? [])
    .filter((x) => !/automation|bot\b/i.test(x.author?.displayName ?? '') && x.author?.accountType !== 'app')
    .map((x) => ({
      id: x.id,
      text: adfToText(x.body).trim(),
      author: x.author?.displayName ?? null,
      accountId: x.author?.accountId ?? null,
      created: x.created,
    }))
    .filter((x) => x.text);
}

/** Issue change history (for "who resolved this"). */
export async function getChangelog(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/changelog?maxResults=100`, {
    headers: { Accept: 'application/json' },
  });
  return (await json(res)).values ?? [];
}

/** Basic fields of an issue as the app (status category, reporter, summary). */
export async function getIssueBasics(issueKey) {
  const res = await api.asApp().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,status,reporter,resolution`,
    { headers: { Accept: 'application/json' } },
  );
  return json(res);
}

export async function getUserName(accountId) {
  const res = await api.asApp().requestJira(route`/rest/api/3/user?accountId=${accountId}`, {
    headers: { Accept: 'application/json' },
  });
  return (await json(res)).displayName ?? null;
}

/** Post a comment that @mentions someone. Runs as the user who asked, so it reads as theirs. */
export async function addMentionComment(issueKey, accountId, text) {
  const content = [
    ...(accountId ? [{ type: 'mention', attrs: { id: accountId } }, { type: 'text', text: ' ' }] : []),
    { type: 'text', text },
  ];
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content }] },
      // On service-desk issues, keep the question an internal note (never visible to
      // customers). Ignored on non-service-desk issues.
      properties: [{ key: 'sd.public.comment', value: { internal: true } }],
    }),
  });
  return json(res);
}

/** Confluence page body in storage format (as the user). */
export async function getConfluencePageStorage(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, {
    headers: { Accept: 'application/json' },
  });
  const page = await json(res);
  return { title: page.title, storage: page.body?.storage?.value ?? '', webui: page._links?.webui ?? null };
}

export async function createIssue({ projectKey, summary, description, labels = [], issueType = 'Task' }) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: projectKey },
        summary,
        issuetype: { name: issueType },
        labels,
        ...(description ? { description: textToAdf(description) } : {}),
      },
    }),
  });
  return json(res); // { id, key, self }
}

export async function addComment(issueKey, text) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: textToAdf(text) }),
  });
  return json(res);
}

/** Best effort: move an issue to a "Won't Do"-like transition if the workflow has one. */
export async function tryResolveWontDo(issueKey) {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    headers: { Accept: 'application/json' },
  });
  const { transitions = [] } = await json(res);
  const t =
    transitions.find((x) => /won.?t do|reject|decline|cancel/i.test(x.name)) ??
    transitions.find((x) => /done|close/i.test(x.name));
  if (!t) return false;
  const post = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transition: { id: t.id } }),
  });
  return post.ok;
}

/** Confluence CQL search (v1 search API is still the CQL entry point). */
export async function searchConfluence(cql, { max = 25, asUser = true } = {}) {
  // asUser: the app identity often has no space permissions in Confluence, so a
  // user-triggered scan searches with the user's own access (and respects it).
  const res = await jira(asUser).requestConfluence(
    route`/wiki/rest/api/search?cql=${cql}&limit=${max}`,
    { headers: { Accept: 'application/json' } },
  );
  return (await json(res)).results ?? [];
}

export function textToAdf(text) {
  return {
    type: 'doc',
    version: 1,
    content: String(text)
      .split(/\n{2,}/)
      .map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
  };
}

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.text) return node.text;
  return (node.content ?? []).map(adfToText).join(node.type === 'doc' ? '\n' : ' ').trim();
}

export const issueUrl = (siteUrl, key) => (siteUrl ? `${siteUrl}/browse/${key}` : null);
