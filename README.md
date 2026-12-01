# Precedent

> **Know what was rejected, what was decided, and whether it still holds — before you start.**
> Rovo tells you an issue is similar. Precedent tells you what happened, why, and whether that's still true.

Forge app for **Codegeist 2026** (deadline Dec 22, 2026 12:00 PT · target submit **Dec 14**).
Category: **Apps for Business Teams** · Bonuses: Rovo agent, MCP, Teamwork Graph.

## What it does

| Surface | Module | Status |
|---|---|---|
| Context card on Jira issues (rejected before / decision in place / may be outdated, confidence + why, supersede, not relevant) | `jira:issuePanel` | scaffolded |
| Decision list, impact counter, **Scan site**, **Load sample data**, **Simulate 6 months** | `jira:globalPage` | scaffolded |
| Highlight text in Confluence → **Record as decision** | `confluence:contextMenu` | scaffolded |
| Rovo agent "Precedent" + actions `get-precedent`, `record-decision`, `check-staleness` | `rovo:agent`, `action` | scaffolded |
| Hourly assumption check (JQL threshold → needs review) | `scheduledTrigger` | scaffolded |
| Storage | Forge SQL (`decision`, `assumption`, `match_event`) | scaffolded |
| Create-time card, date/milestone + people checks, Jira comment capture | — | todo (days 6–9) |
| MCP server exposing the same actions | — | todo (day 10, after module check) |
| Teamwork Graph linking | — | todo (day 10, after access check) |
| Rovo/LLM re-ranking + "why" text (matching is keyword-only today) | — | todo (days 4–5) |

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
