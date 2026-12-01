import api from '@forge/api';

// Teamwork Graph (Preview) — read-only GraphQL over curated queries.
// Results are permission-filtered for the calling user, so these run asUser.

export const userAri = (accountId) => `ari:cloud:identity::user/${accountId}`;
export const confluencePageAri = (cloudId, pageId) => `ari:cloud:confluence:${cloudId}:page/${pageId}`;

async function twg(query, variables = {}) {
  const res = await api.asUser().requestTeamworkGraph(query, variables);
  const body = await res.json();
  if (body.errors?.length) {
    throw new Error(`Teamwork Graph: ${body.errors.map((e) => e.message).join('; ')}`);
  }
  return body.data;
}

const nodes = (conn) => (conn?.edges ?? []).map((e) => e.node).filter(Boolean);

/** Teams a user currently belongs to (most recently updated first). */
export async function userTeams(accountId) {
  const data = await twg(
    `query precedent_userTeams($userId: ID!) {
      atlassianUserInTeams(userId: $userId, first: 25) {
        edges { node { __typename ... on AtlassianTeam { id displayName } } }
      }
    }`,
    { userId: userAri(accountId) },
  );
  return nodes(data?.atlassianUserInTeams).map((t) => ({ ari: t.id, name: t.displayName }));
}

const MAX_MEMBER_PAGES = 4; // curated queries cap pages at 25 → up to 100 members

/** Account IDs of a team's current members (paginated). */
export async function teamMemberAccountIds(teamAri) {
  const ids = [];
  let after = null;
  for (let page = 0; page < MAX_MEMBER_PAGES; page++) {
    const data = await twg(
      `query precedent_teamMembers($teamAri: ID!, $after: String) {
        atlassianTeamMembers(teamAri: $teamAri, first: 25, after: $after) {
          edges { node { __typename ... on AtlassianUser { id } } }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      { teamAri, after },
    );
    const conn = data?.atlassianTeamMembers;
    for (const n of nodes(conn)) {
      // User ARIs look like ari:cloud:identity::user/<accountId>
      if (n.id) ids.push(String(n.id).split('/').pop());
    }
    if (!conn?.pageInfo?.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  return ids;
}

/** Diagnostic: connectivity and the caller's teams. */
export async function probe(accountId) {
  const out = {};
  try {
    out.echo = (await twg('query precedent_echoCheck { echo(myString: "precedent") }'))?.echo;
  } catch (e) {
    out.echoError = e.message;
  }
  try {
    out.myTeams = (await userTeams(accountId)).map((t) => t.name);
  } catch (e) {
    out.teamsError = e.message;
  }
  return out;
}
