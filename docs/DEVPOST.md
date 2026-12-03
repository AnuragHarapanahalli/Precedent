# Devpost submission: Precedent

The project story is in [DEVPOST_ABOUT.md](DEVPOST_ABOUT.md). This file has everything else the form asks for.
Items in **[brackets]** still need filling in.

**Tagline (200 characters max):**
Stop re-arguing settled decisions. Precedent shows what was already rejected or decided, and why, right when someone starts new work in Jira or Confluence.

**Category:** Apps for Business Teams
**Bonus prizes:** Best Agents (Rovo), Best app with Atlassian MCP, Best apps with Teamwork Graph integration
**Video:** [YouTube link, public]
**Installation link:** [Forge distribution link]
**Repository:** https://github.com/AnuragHarapanahalli/Precedent

---

## How to try it (about 5 minutes)

1. Open the installation link, pick your site, tick **Confluence** as well, and install.
2. In Jira, go to **Apps > Precedent**. On a new site you'll see a short setup guide. Type a project key (for example `KAN`) and click **Load sample data**. This adds a few example issues and decisions and switches on the Create dialog hints for that project. If your site already has history, click **Scan this site** instead.
3. Click **Create** in that project, type `Customer wants CSV export of reports` and press **Tab**. The Summary label changes to tell you this idea was rejected before. Click the small info icon for the details.
4. Create the issue and open it. The Precedent section in the right sidebar shows the verdict. For the full card, click the apps icon under the summary and choose **Precedent** (Jira remembers this choice).
5. In Precedent, open **Setup** and click **Demo: simulate 6 months**. One of the decisions gets flagged as possibly outdated, and you can replace it from the card.
6. In Confluence, highlight any text, open the **...** menu and choose **Record as decision**.
7. Optional, if Rovo is switched on for your site: open Ask Rovo, pick the **Precedent** agent and try "Brief me on KAN-12" or "Why don't we support CSV export?".
8. Optional, for MCP: an admin turns on the tools at admin.atlassian.com (Apps, Sites, your site, Connected apps, Precedent, Tools). Then add `https://mcp.atlassian.com/forge/c9588fd5-6269-45df-96d4-7c8fda3e5a8f` to any MCP client.

## Why the app asks for these permissions

| Permission | What it's used for |
|---|---|
| `read:jira-work`, `write:jira-work`, `read:jira-user` | Reading issues, comments and history; adding the sample data; posting the "Ask why" question; showing owner names |
| `manage:jira-configuration`, `manage:jira-project` | Jira requires these together for UI modifications. Precedent only uses them to change the Summary label and help text in the Create dialog, and to choose which projects that happens in |
| `read:confluence-content.summary`, `search:confluence`, `read:page:confluence` | Finding decision pages and reading the Decisions section of meeting notes |
| `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:page:confluence` | Teamwork Graph: the owning team picker and the check for when a decision maker has left their team |

## Bonus prize details

**Best Agents (Rovo).** Precedent includes a Rovo agent with four actions that other agents can reuse too: find a precedent, brief me on an issue, record a decision, and check which decisions need review. The one I like most is "Brief me on SALES-47 before I start", which lists everything worth knowing about an issue before you pick it up.

**Best app with Atlassian MCP.** The same four actions are available as MCP tools. I connected Claude Code to the app's MCP endpoint and asked whether anyone had proposed CSV export before. It called Precedent and came back with the rejected request, the reason and the owner.

**Best apps with Teamwork Graph integration.** Precedent reads from Teamwork Graph to answer a real question: is the person who made this decision still on the team that owns it? When someone records a decision they can choose the owning team from their own teams. Later, if the decision maker is no longer a member, Precedent flags the decision for review and shows why. I tested this live by leaving a team, watching the decision get flagged, and then rejoining.

## Built with

atlassian-forge, jira, confluence, rovo, rovo-agents, mcp, teamwork-graph, forge-sql, ui-kit, jira-ui-modifications, javascript, react, node.js, esbuild, rest-api, graphql

## Tester feedback

**[Add 2 or 3 real quotes from people who tried it, with their name and role.]**
