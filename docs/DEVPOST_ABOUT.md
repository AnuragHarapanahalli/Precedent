## Inspiration

Every team re-litigates old decisions. Someone files a request that was declined last quarter; someone else builds on a decision whose reason stopped being true months ago. The answer usually exists — in a Won't-Do ticket, a comment thread or a DACI page — but nobody sees it at the moment new work starts.

On the Atlassian demo site we built on, one request had been filed and declined **361 times**. That number is the whole pitch: teams forget what they decided, and why.

## What it does

**Precedent gives teams a memory for decisions — and notices when a decision expires.**

- **Catches repeat proposals before the issue exists.** In Jira's Create dialog, the Summary label turns into a verdict: *⛔ Rejected Mar 2026: "Add CSV export for customer reports" (raw customer data…)*. Jira's AI can say *duplicate*; Precedent says **rejected, why, by whom — and whether that still holds**.
- **A verdict on every issue.** A card leads with one plain line — *"⛔ Don't redo this — rejected: …"*, *"⚠ Decision may be outdated — …"*, *"📌 Decision in place — …"* — then the reason and where it came from, the owner and team, and one fitting action: *Supersede*, *Still valid*, *Ask why* or *Open original*. Weak matches only appear as "possibly related".
- **Decisions expire — and Precedent notices.** Decisions carry assumptions that are re-checked automatically: live Jira data (*fewer than 5 export requests a month*), a revisit date or milestone issue, and **people** — via **Teamwork Graph**, a decision is flagged when the person who made it leaves the owning team. Supersede keeps the history: old → new, and why it changed.
- **No documentation required.** Precedent learns from what already exists: Won't-Do issues (grouped — "re-proposed 361×"), reasons inferred from comments, issue links and history, and decisions in Confluence DACI pages and meeting-note *Decisions* sections. When a reason is still missing, **Ask why** asks the person who declined it on the original issue; their reply becomes the reason. Documentation on demand — written once, by the person who knows.
- **Capture where decisions are made:** highlight text in Confluence → *Record as decision*, or Jira issue ••• → *Record decision* from a comment.
- **Decision Health page:** reasons-known %, a *Needs attention* queue with one-click actions, *Most re-proposed ideas*, *Recent decision changes*.
- **Everywhere you work:** a **Rovo agent** ("Brief me on SALES-47 before I start") and the same tools over **MCP** for coding agents.

## How we built it

One **Forge** app — **Jira required, Confluence optional** — so both share one installation and one **Forge SQL** database. It qualifies for **Runs on Atlassian**: no data leaves the platform.

| Piece | Forge |
|---|---|
| Card · sidebar · record from issue | `jira:issuePanel` · `jira:issueContext` · `jira:issueAction` |
| Verdict in the Create dialog | `jira:uiModifications` |
| Decision Health page | `jira:globalPage` (UI Kit) |
| Confluence capture | `confluence:contextMenu` |
| Rovo agent + 4 actions · MCP | `rovo:agent` · `action` · `rovo:mcp` |
| Hourly checks · Ask-why replies | `scheduledTrigger` · `trigger` (comment events) |
| Team checks | Teamwork Graph curated queries |

**Matching is explainable and costs nothing to run:** keywords with stemming and synonym groups, scored on overlap with the proposal *and* the precedent's title; only matches ≥ 50% get a verdict, and every card says what it matched on.

**Accuracy** (reproducible with `npm run eval`): top result correct **20/20**, precision **96%**, false alarms on unrelated proposals **0/10**. On 6 held-out cases written after tuning: 3/4 found and **0 false alarms at the verdict level**. Everything a user sees is fetched with their own permissions.

## Challenges we ran into

- **Separate storage per product** — our first Confluence capture landed in its own database; Forge's multi-app compatibility gave us one shared installation.
- **The Create dialog hides descriptions behind an ⓘ** — so the verdict moved into the field label.
- **"This only works if people document things"** — real Won't-Do tickets rarely say why, which led to inference and *Ask why*.
- **Fresh installs** exposed a database-setup race; migrations are now idempotent with a retry.
- **Service-desk comments are public by default** — found in a live test; Ask why now posts internal notes.

## Accomplishments that we're proud of

- The **"decisions expire"** model, including the Teamwork Graph people check.
- **Documentation on demand** — reasons-known went up on our test site without anyone writing docs.
- Honest, reproducible accuracy numbers, including a held-out set, and an end-to-end test on a **clean site** through the real install link.

## What we learned

One plain verdict beats a list of matches. Being honest about uncertainty ("possibly related") reduces alarm fatigue more than tuning does. And Forge's newer pieces — multi-app installs, Rovo MCP, Teamwork Graph — fit together well once the installation model is clear.

## What's next for Precedent

Semantic matching via Rovo where available, team-level assumption templates ("vendor decisions expire after 12 months"), Slack/Teams nudges when a decision you own needs review, and a Marketplace listing.
