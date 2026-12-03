# Devpost submission — Precedent

> Paste section by section into the Devpost form. Items in **[brackets]** still need filling in.

**Tagline (≤ 200 chars):**
Know what was rejected, what was decided, and whether it still holds — before you start. Precedent catches repeat proposals and expired decisions across Jira and Confluence.

**Category:** Apps for Business Teams
**Bonus prizes:** Best Agents (Rovo) · Best app with Atlassian MCP · Best apps with Teamwork Graph integration
**Video:** [YouTube link, public]
**Installation link:** [Forge distribution link] — see *How to try it* below
**Repository:** https://github.com/AnuragHarapanahalli/Precedent

---

## Inspiration

Every team re-litigates old decisions. Someone files a request that was declined last quarter;
someone else builds against a decision whose reason stopped being true months ago. The answer
usually exists — buried in a Won't-Do ticket, a comment thread or a DACI page — but nobody sees
it at the moment new work starts.

On the Atlassian demo site we built on, one request had been filed and declined **361 times**.
That number is the whole pitch: teams forget what they decided, and why.

Codegeist's theme asks for apps that use context to help teams ship with confidence —
*"what's already been decided, and what needs to happen next."* Precedent is that, literally.

## What it does

Precedent gives teams a memory for decisions — and notices when a decision expires.

**1. Catches repeat proposals before the issue exists.**
In Jira's Create dialog, as soon as you leave the Summary field, the label changes to a verdict:
`Summary — ⛔ Rejected Mar 2026: "Add CSV export for customer reports" (raw customer data…) · see ⓘ`.
Jira's own AI can tell you an issue is a *duplicate*; Precedent tells you it was **rejected, why,
by whom, and whether that still holds.**

**2. Shows the verdict on every issue.** A context card leads with one plain line —
"⛔ Don't redo this — rejected: …", "⚠ Decision may be outdated — …", "📌 Decision in place — …" —
then the reason (and where it came from), the owner and team, and one action that fits:
*Supersede*, *Still valid*, *Ask why* or *Open original*. An always-visible sidebar section shows
the same verdicts. Weak matches never raise an alarm; they appear as "possibly related".

**3. Decisions expire — and Precedent notices.** Each decision can carry assumptions that are
re-checked automatically:
- **Data:** a JQL count crossing a limit ("fewer than 5 export requests per month")
- **Plan:** a revisit date, or "revisit when PROJ-123 is done"
- **People:** the decision maker is no longer in the owning team (**Teamwork Graph**)
When one breaks, the decision is flagged *needs review* with the evidence, and can be superseded
in one click; the history (old → new, and why it changed) is kept.

**4. No documentation required.** Precedent learns from what teams already did:
- Won't-Do issues, grouped by summary ("re-proposed 361×")
- reasons inferred from comments, issue links ("duplicate of…") and history (who declined it)
- decisions harvested from Confluence DACI pages and the *Decisions* section of meeting notes
- when a reason is still missing, **Ask why** posts a question on the original issue, mentioning
  the person who declined it (as an internal note on service-desk issues); their reply is captured
  automatically and shown from then on. Documentation on demand, written once, by the person who knows.

**5. Capture where decisions are made.** Highlight text in Confluence → *Record as decision*, or
Jira issue ••• → *Record decision* from a comment. The owner is filled in; the owning team comes
from Teamwork Graph; an optional revisit date or milestone can be set.

**6. Decision Health page.** Health tiles (decisions, rejected ideas remembered, repeat proposals
caught, needing review, **reasons known %**), a *Needs attention* queue with one-click actions,
*Most re-proposed ideas*, and *Recent decision changes*. Setup and demo controls live on their own tab.

**7. Everywhere you work.** A **Rovo agent** answers "why don't we support CSV export?" and
"brief me on SALES-47 before I start". The same tools are exposed over **MCP**, so coding agents
(Claude Code, Cursor) can check precedent before writing code.

## How we built it

Precedent is a single **Forge** app, **Jira required + Confluence optional**, so both products share
one installation and one **Forge SQL** database (a decision captured in Confluence shows up on
Jira issues immediately). It qualifies for **Runs on Atlassian** — no data leaves the platform.

| Piece | Forge module / API |
|---|---|
| Context card · sidebar · Record decision | `jira:issuePanel` · `jira:issueContext` · `jira:issueAction` |
| Verdict in the Create dialog | `jira:uiModifications` (+ UI modifications REST API) |
| Decision Health page | `jira:globalPage` (UI Kit) |
| Confluence capture | `confluence:contextMenu` |
| Rovo agent + 4 actions | `rovo:agent`, `action` |
| MCP server (same 4 tools) | `rovo:mcp` |
| Hourly assumption checks · Ask-why reply capture | `scheduledTrigger` · `trigger` (`avi:jira:commented:issue`) |
| Team membership · owning-team picker | Teamwork Graph curated queries (`atlassianUserInTeams`, `atlassianTeamMembers`) |
| Storage | Forge SQL (decisions, assumptions, matches, ask requests) |

**Matching** is deliberately explainable and cheap — no paid LLM calls: keyword extraction with
stemming and ~25 synonym groups, scored on how much of the proposal *and* the precedent's title
overlap, anchored to the title so generic words in a rationale don't match. Only matches ≥ 50%
get a verdict. Every card says what it "matched on".

**Accuracy** (`npm run eval`, in the repo): on 30 labelled cases the top result is correct
**20/20**, precision of everything shown **96%**, false alarms on unrelated proposals **0/10**.
On 6 **held-out** cases written after tuning: 3/4 found, and both near-topic proposals stayed
below the verdict threshold (0 false alarms at the verdict level). 20 unit tests cover matching,
reason inference, meeting-note parsing and verdict text.

**Permission-aware:** everything a user sees is fetched as that user (`asUser`), so nobody sees a
precedent from an issue or page they can't open.

## Challenges we ran into

- **Separate storage per product.** Our first Confluence capture landed in its own database.
  Moving to Forge's multi-app compatibility (Jira required, Confluence optional) gave one shared
  installation and store.
- **The Create dialog hides field descriptions behind an ⓘ.** We moved the verdict into the field
  *label* so the message lands even if nobody clicks.
- **"This only works if people document things."** Real Won't-Do tickets rarely say why. That
  pushed us to inference (comments, links, history, meeting notes) and *Ask why*.
- **Fresh installs.** Testing on a brand-new site exposed a race where two requests set up the
  database at once; migrations are now idempotent with a retry, and load errors show a Retry button.
- **Service-desk comments are public by default** — found in a live test; Ask why now posts an internal note.
- Teamwork Graph needs named operations and per-object scopes; `@forge/api` had to be upgraded for it.

## Accomplishments that we're proud of

- The **"decisions expire"** model, including the people check via Teamwork Graph — decisions are
  flagged when the person who made them leaves the owning team.
- **Documentation on demand:** on our test site, *reasons known* rose without anyone writing docs.
- Honest, reproducible **accuracy numbers**, including a held-out set.
- Tested end to end on a **clean site** through the real distribution link, the way a judge would.

## What we learned

- Judges and users need the *verdict*, not the data — one plain sentence beats a dashboard of matches.
- Being honest about uncertainty (strong vs. "possibly related") reduces alarm fatigue more than tuning.
- Forge's newer capabilities (multi-app installs, Rovo MCP, Teamwork Graph) fit together well once
  the scopes and installation model are understood.

## What's next for Precedent

- Semantic matching via Rovo where available, keeping the explainable keyword path as the default.
- Assumption templates per team ("vendor decisions expire after 12 months").
- Slack / Teams nudges when a decision you own needs review.
- Marketplace listing.

**[Tester quotes — add 2–3 real ones here, e.g. "We'd have skipped a whole meeting on this." — Name, role]**

---

## How to try it (for judges, ~5 minutes)

1. Open the installation link → pick your site → **tick Confluence** → Install.
2. Jira → **Apps → Precedent**. On an empty site the first-run guide shows: enter a project key
   (e.g. `KAN`) → **Load sample data** (creates 8 sample issues, 8 rejected ideas, 4 decisions and
   turns on create-time hints for that project). If your site has history, click **Scan this site**.
3. **Create** an issue in that project, type `Customer wants CSV export of reports`, press **Tab** —
   the Summary label shows the verdict; click ⓘ for details.
4. Create it and open it: the **Precedent** sidebar section shows the verdict. For the full card,
   click the apps icon under the summary → **Precedent** (Jira remembers this per user).
5. Precedent → **Setup** → **Demo: simulate 6 months** → the PDF-only decision turns *needs review*;
   supersede it from the card.
6. Confluence: highlight any text → **…** → **Record as decision**.
7. Optional — **Rovo** (needs Rovo enabled on the site): Ask Rovo → agent **Precedent** →
   "Brief me on KAN-12" / "Why don't we support CSV export?".
8. Optional — **MCP**: admin.atlassian.com → Apps → Sites → your site → Connected apps → Precedent →
   Tools → enable; then add `https://mcp.atlassian.com/forge/c9588fd5-6269-45df-96d4-7c8fda3e5a8f`
   to an MCP client.

## Why these permissions

| Permission | Used for |
|---|---|
| `read:jira-work`, `write:jira-work`, `read:jira-user` | Reading issues/comments/history; creating sample data; Ask why comments; owner names |
| `manage:jira-configuration`, `manage:jira-project` | Required as a group by `jira:uiModifications`: change only the Summary label/description in the Create dialog and register where that runs |
| `read:confluence-content.summary`, `search:confluence`, `read:page:confluence` | Finding DACI/decision pages and reading meeting-notes *Decisions* sections |
| `read:graph:user/team/page` | Teamwork Graph: owning-team picker and the "decision maker left the team" check |

---

## Bonus prize materials

**Best Agents (Rovo):** `rovo:agent` "Precedent" with four reusable `action` modules —
`get-precedent`, `brief-issue`, `record-decision`, `check-staleness` — invokable by other agents.
Demo: "Brief me on SALES-47" returns the verdicts, reasons and owners for an issue before work starts.

**Best app with Atlassian MCP:** `rovo:mcp` exposes the same four tools. Tested from Claude Code
against `https://mcp.atlassian.com/forge/<appId>`: `get-precedent` returned the rejected CSV-export
precedent with its reason and owner.

**Best apps with Teamwork Graph integration:** consumes the Teamwork Graph API via curated queries
(`atlassianUserInTeams`, `atlassianTeamMembers`) — not just to display data, but as a **decision
validity signal**: when the person who made a decision is no longer a member of its owning team,
the decision is flagged *needs review* with evidence. Tested live by leaving and rejoining a team.

## Built with
Atlassian Forge · UI Kit · Forge SQL · Jira UI modifications · Rovo agents & actions · Rovo MCP ·
Teamwork Graph API · JavaScript / React · esbuild
