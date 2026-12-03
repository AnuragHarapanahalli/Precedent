# Precedent — demo video script (target 3:30, hard limit < 5:00)

**One persona, three moments.** Maya is a product manager. Sales and support keep re-raising
requests that were already settled, and old decisions quietly stop being true.

**Story in one line:** *Jira tells you an issue is a duplicate. Precedent tells you it was rejected,
why, by whom — and whether that decision still holds.*

---

## Before you record (setup checklist)

Record on the **dev site (one-atlas-irct)** after a clean reset, so every number on screen is fresh.

1. **Fresh demo project.** Create a Jira project `DEMO` (business, Task tracking).
   Precedent → **Setup** → project key `DEMO` → **Load sample data** (also turns on create-time hints).
2. **A rejection with no reason** (for moment 3): create an issue in `DEMO`
   "Add dark mode to customer reports", move it to **Won't Do**, **no comment**.
   Precedent → Setup → **Scan site**. It now shows on Overview → *Needs attention* with **Ask why**.
3. **Do not** run "Simulate 6 months" yet — that happens on camera.
4. Browser: 1440×900 or 1920×1080, zoom 100%, bookmarks bar hidden, notifications off.
   Close the Rovo panel. Collapse Jira's left sidebar if it crowds the screen.
5. Open these tabs in order: Precedent Overview · Jira board for `DEMO` · Confluence page with a
   "Decisions" section · Rovo chat.
6. Keep `Customer wants CSV export of reports` and the reply text below in a notes window to paste.

Captions: short, bottom third, **bold key phrase**. Music: low, no lyrics.

---

## 0:00 – 0:20 · The problem

**Screen:** Jira board, scrolling Won't-Do column. Then the Overview tab →
*Most re-proposed ideas* ("Requesting a new mobile device — 361×").

> **VO:** "Every team re-litigates old decisions. On this real demo site, the same request was
> filed and declined **361 times**. And the decisions we *do* remember quietly expire — the reason
> behind them stops being true, and nobody notices."

**Caption:** *Teams forget what they decided — and why.*

## 0:20 – 1:15 · Moment 1 — Catch the repeat (hero)

**Screen:** Sales rep clicks **Create** in `DEMO`, types *Customer wants CSV export of reports*, presses Tab.
Zoom on the Summary label:
`Summary — ⛔ Rejected …: “Add CSV export for customer reports” (raw customer data…) · see ⓘ`.
Click ⓘ. Point at Jira's own "1 potential duplicate" chip next to it.

> **VO:** "Before the issue even exists, Precedent steps in. Jira's AI can say *duplicate*.
> Precedent says *rejected — because raw customer data would break our EU data-residency
> commitments — owned by Legal.*"

**Screen:** Create the issue → open it → the **Precedent card**: red verdict strip, quoted reason,
owner, *Open original*. Then the sidebar section showing the same verdict.

> **VO:** "Every issue gets the verdict, the reason, and who to talk to — one click from the original."

**Caption:** *Know what was rejected — before you start.*

## 1:15 – 2:05 · Moment 2 — Decisions expire

**Screen:** Card shows the second precedent: 📌 *Decision in place — Customer report exports are PDF only*,
with its assumption "Fewer than 5 export requests per month".
Switch to Precedent → Setup → **Demo: simulate 6 months** (say "six months later").
Back to Overview → *Needs attention*: ⚠ *DEC-xx — 7 in the last 30 days (threshold 5)*.

> **VO:** "Decisions are made on assumptions. Precedent keeps checking them — against live Jira
> data, against milestones, and against **Teamwork Graph**: if the person who made the call has
> left the owning team, the decision is flagged too."

**Screen:** On the card, the strip is now amber: ⚠ *Decision may be outdated*. Click **Supersede**,
type "Offer in-region CSV export of aggregated data", "Export demand tripled". Save.
Overview → *Recent decision changes*: old → new, with *why it changed*.

**Caption:** *Decisions expire. Precedent notices.*

## 2:05 – 2:50 · Moment 3 — No documentation needed

**Screen:** Overview → *Reasons known 47%* tile ("recovered without anyone writing docs").
Hover *Needs attention* → "Add dark mode to customer reports — No reason recorded" → **Ask why**.
Cut to the original issue: the question @mentions whoever declined it (internal note).
Reply: *We declined it because the reporting UI is being replaced in Q2; revisit then.*
Back to the card: *Why: … (answered when asked)*.

> **VO:** "Most tools die because nobody documents. Precedent doesn't ask you to. It reads what's
> already there — comments, issue links, history, the Decisions section of your meeting notes —
> and when a reason is missing, it asks the one person who knows, at the moment someone needs it.
> The answer is written once and shown forever."

**Caption:** *Documentation on demand.*

## 2:50 – 3:20 · Everywhere you work (bonuses)

Quick cuts, 8–10 s each:
1. **Confluence:** highlight a sentence → **Record as decision** → owning team picked from
   **Teamwork Graph** → saved.
2. **Rovo:** Precedent agent, "Brief me on DEMO-12" → verdict list with reasons and owners.
3. **MCP:** Claude Code terminal, "Has anyone proposed CSV export before?" → `get-precedent` answer.

> **VO:** "Capture decisions where they're made, ask Rovo for a brief before you start, and give
> your coding agents the same memory over MCP."

**Caption:** *Rovo agent · MCP tools · Teamwork Graph*

## 3:20 – 3:35 · Close

**Screen:** Overview tab, full health view. Logo/name.

> **VO:** "Precedent. Know what was rejected, what was decided, and whether it still holds —
> before you start. Runs entirely on Atlassian."

**Caption:** *Precedent — built on Forge · Runs on Atlassian*

---

## Shot list (record in this order to avoid resets)

| # | Shot | Tab | Notes |
|---|---|---|---|
| 1 | Won't-Do board scroll + Overview "361×" | Jira / Precedent | 10 s each |
| 2 | Create dialog → label → ⓘ | Jira | Paste the summary; wait for the label before zooming |
| 3 | Created issue → card → sidebar | Jira | Open the Precedent panel once beforehand so it's remembered |
| 4 | Card: PDF-only decision with assumption | Jira | |
| 5 | Setup → simulate → Overview needs attention | Precedent | |
| 6 | Card amber → Supersede → Overview changes | Jira / Precedent | |
| 7 | Overview tile → Ask why → original issue → reply → card | Precedent / Jira | Reply ≥ 20 characters |
| 8 | Confluence highlight → form → team → save | Confluence | Pick text in mid-page, not near the top |
| 9 | Rovo "Brief me on DEMO-xx" | Rovo | Use the issue from shot 2 |
| 10 | Claude Code MCP question | Terminal | Record separately; already connected |
| 11 | Closing Overview | Precedent | |

## Things to avoid on camera
- Any screen showing email addresses or account menus.
- The "Troubleshooting" row in Setup.
- Long waits: cut out panel load spinners (Forge cold start is ~5–10 s).
