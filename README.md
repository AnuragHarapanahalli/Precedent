# Precedent

> **Know what was rejected, what was decided, and whether it still holds — before you start.**
> Rovo tells you an issue is similar. Precedent tells you what happened, why, and whether that's still true.

Forge app for **Codegeist 2026** (deadline Dec 22, 2026 12:00 PT · target submit **Dec 14**).
Category: **Apps for Business Teams** · Bonuses: Rovo agent, MCP, Teamwork Graph.

## What it does

| Surface | Module | Status |
|---|---|---|
| Context card: a plain-language **verdict** ("⛔ Don't redo this — rejected: …"), the reason and where it came from, owner/team, supersede history; actions per state (Supersede / Still valid / Ask why / Not relevant). Weak matches only appear as "Possibly related". | `jira:issuePanel` | working |
| Always-visible sidebar section with the verdicts | `jira:issueContext` | working |
| Create dialog: the Summary label carries the verdict ("Summary — ⛔ Rejected Mar 2026: “CSV export” (…) · see ⓘ") | `jira:uiModifications` | working |
| **Decision Health** page: Overview (health tiles, Needs attention, Most re-proposed ideas, Recent decision changes), Decision log, Setup; first-run guide on an empty site | `jira:globalPage` | working |
| Capture: Confluence highlight → Record as decision; Jira issue ••• → Record decision (from a comment); owner auto-filled, owning team from Teamwork Graph, optional revisit (date or milestone issue) | `confluence:contextMenu`, `jira:issueAction` | working |
| No-documentation reasons: inferred from comments, issue links and history; harvested from meeting notes; **Ask why** asks the decliner on the original issue and captures the reply | scan + `trigger` (comment events) | working |
| Rovo agent "Precedent": `get-precedent`, `brief-issue` ("Brief me on SALES-47"), `record-decision`, `check-staleness` | `rovo:agent`, `action` | working (tested in Rovo chat) |
| Same actions as MCP tools (Rovo Studio + external MCP clients) | `rovo:mcp` | working (tested from Claude Code) |
| Decisions expire: JQL threshold, revisit date, milestone issue done, decision maker left the owning team (Teamwork Graph) | `scheduledTrigger`, Teamwork Graph API | working |
| Storage, shared by Jira + Confluence | Forge SQL | working |

## For judges: install and try it (about 5 minutes)

1. Open the installation link, pick your site, and **tick Confluence** as a connected app → Install.
2. In Jira → **Apps → Precedent**. Enter a project key (e.g. your Kanban project `KAN`) → **Load sample data**.
   This creates 8 sample issues, 8 rejected ideas and 4 decisions, and turns on create-time hints for that project.
3. **Create** an issue in that project, type the summary `Customer wants CSV export of reports` and press Tab:
   the Summary label changes to "Summary — ⛔ Rejected …: “Add CSV export for customer reports” (…) · see ⓘ" — click ⓘ.
4. Create it, open the issue, click the **apps icon** under the summary → **Precedent** to see the context card
   (Jira remembers this, so it stays open on later issues).
5. In Confluence, highlight any text → **…** → **Record as decision**; it appears on the Precedent page in Jira.
6. Optional — **Rovo agent / MCP:** need Rovo enabled on the site (admin.atlassian.com → AI and Rovo).
   Then Ask Rovo → switch agent to **Precedent** → "Why don't we support CSV export?".
7. Optional — **Simulate 6 months** (same project key) → a decision turns "needs review" with evidence.

Tested on a brand-new developer site (Dec 2, 2026): install, empty state, sample data, create-time hint,
context card and Confluence → Jira capture all worked.

## Matching accuracy

`npm run eval` scores 30 labelled cases (20 should match, incl. 3 hard paraphrases; 10 should not)
against the sample data plus real demo-site rows, plus 6 **held-out** cases written after tuning.
Current results (see [eval/RESULTS.md](eval/RESULTS.md)):

- Top result correct: **100%** (20/20, incl. 3/3 hard paraphrases via synonym groups)
- Precision of everything shown: **96%** · false alarms on unrelated proposals: **0%** (0/10)
- **Held-out** (honest check): 3/4 found; 2/2 near-topic proposals got weak matches (38%, 43%).
  Because only matches ≥ 50% get a verdict, those show as "Possibly related" — **0/2 false alarms at the verdict level**.
- Known gap: phrasing with no shared or synonym words ("on our own servers" vs "self-host") is missed;
  Rovo chat can still find these because it rephrases the question.

## MCP (bonus)

Endpoint: `https://mcp.atlassian.com/forge/c9588fd5-6269-45df-96d4-7c8fda3e5a8f`

1. A site/org admin enables external exposure: admin.atlassian.com → Apps → Sites → your site →
   Connected apps → Precedent → Tools → turn on the tools.
2. Add it to a client, e.g. Claude Code:
   `claude mcp add --transport http precedent https://mcp.atlassian.com/forge/c9588fd5-6269-45df-96d4-7c8fda3e5a8f`
   then `/mcp` to sign in (OAuth) and pick the site.
3. Ask: "Has anyone proposed moving sessions to MongoDB before?"

## Teamwork Graph (bonus)

Reads (curated queries, as the user): `atlassianUserInTeams` (owning-team picker) and
`atlassianTeamMembers` (people check: flags a decision when its maker is no longer in the owning team).
Scopes: `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:page:confluence`.
Queries must be named `company_operation` (we use `precedent_*`). "Check Teamwork Graph" on the
Precedent page is a connectivity diagnostic.

## Layout

```
manifest.yml                 modules, functions, scopes
prompts/agent.md             Rovo agent instructions
src/index.js                 function entry points
src/resolvers/               UI → backend (issue panel, decisions page, Confluence capture)
src/actions/                 Rovo action handlers (reused for MCP)
src/services/atlassian.js    Jira/Confluence REST helpers
src/services/precedent.js    match an issue / text against decisions
src/services/scan.js         install scan: Won't-Do issues + Confluence decision pages
src/services/seed.js         sample data + "Simulate 6 months"
src/seed/sample-data.json    demo story (Maya, CSV export, Mongo, vendors…)
src/jobs/staleness.js        assumption checks
src/matching/match.js        keyword pre-filter + confidence
src/frontend/*.jsx           UI Kit screens
test/                        node:test unit tests (npm test)
```

## Day 1 — setup (you)

1. Create a free developer site: https://go.atlassian.com/signup-dev (gives Jira + Confluence).
2. Create an API token: https://id.atlassian.com/manage/api-tokens
3. In this folder:
   ```powershell
   forge login          # email + API token
   forge register       # writes the real app.id into manifest.yml
   forge lint
   forge deploy
   forge install        # pick Jira, then run again for Confluence, same site
   ```
4. Turn on Rovo on the dev site (admin.atlassian.com → Rovo) if it isn't already.
5. **Verification gates — decide today, drop anything blocked:**
   - [ ] Rovo agent appears in Rovo chat and calls `get-precedent`
   - [ ] Can a Rovo agent be triggered from Jira Automation / code? (else: Forge LLM fallback for re-ranking)
   - [ ] Forge MCP module available to this app? (else: drop MCP bonus)
   - [ ] Teamwork Graph read/write API reachable? (else: drop TWG bonus, use Jira user data for the people check)
6. Smoke test: Jira → Apps → **Precedent** → enter a project key → **Load sample data** → open
   "Add CSV export for customer reports"-style new issue → card should show the rejected precedent.

Use `forge tunnel` for live reload while developing.

## 13-day plan

| Day | Work |
|---|---|
| 1 | Setup + verification gates |
| 2–3 | Schema, sample data, install scan (scaffolded — test & fix on real site); start Devpost draft |
| 4–5 | Matching quality: Rovo/LLM re-ranking + "why"; agent actions polish |
| 6–7 | Context card (create + view), confidence, supersede |
| 8 | Capture: Confluence highlight (AI prefill) + Jira comment action, shared backend |
| 9 | All 3 assumption types, Simulate 6 months; **send to 2–3 testers** |
| 10 | MCP + Teamwork Graph; decision table + impact counter |
| 11 | Polish, empty states, 30-pair accuracy test |
| 12 | Clean-site install test, tester quotes, record video |
| 13 | Edit, write-up, **submit (Dec 14)** |

## Notes
- **One installation for Jira + Confluence.** `app.compatibility` makes Jira required and Confluence
  optional, so both share one installation ID and one Forge SQL database (decisions saved in
  Confluence appear in Jira). Install order: `forge install -p Jira` first, then `-p Confluence`.
  Uninstall Confluence before Jira. Caveat: multi-app Forge apps can only be listed on Marketplace
  as **paid** apps — factor that into the Marketplace bonus decision.
- The Confluence scan searches as the user (`asUser`); the app identity can't see most spaces.
- Matching is keyword-based for now (`npm test`); Rovo/LLM re-ranking lands days 4–5.
- Issue-panel lookups use `asUser()` so results respect permissions; background jobs use `asApp()`.
- Forge LLM usage is billed to you and not covered by Codegeist — prefer Rovo.
