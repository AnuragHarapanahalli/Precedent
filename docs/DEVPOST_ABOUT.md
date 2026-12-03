## Inspiration

I kept seeing the same thing happen on teams I've worked with. Someone raises an idea in a planning meeting, everyone spends twenty minutes discussing it, and then someone at the back says "didn't we already decide against this last year?" Nobody can remember why. So the whole conversation happens again.

When I ran a scan over the Atlassian demo site I was building on, one request had been filed and declined **361 times**. That was the moment the idea clicked for me. Teams don't lack decisions. They lack a memory of them, and they have no way of knowing when an old decision has quietly stopped being true.

## What it does

Precedent is a memory for your team's decisions, and it tells you when one of them might be out of date.

**It catches repeats before they happen.** Start creating a Jira issue like "Customer wants CSV export of reports" and, as soon as you leave the Summary field, the label changes to say this was rejected in March 2026 because raw customer data would break EU data residency rules. Jira's own AI can tell you an issue looks like a duplicate. Precedent tells you it was turned down, why, and who made the call.

**Every issue gets a plain answer.** Open an issue and Precedent shows a short verdict at the top ("Don't redo this, it was rejected because...", "This decision may be outdated", "There's a decision in place"), followed by the reason, the owner and one sensible next step. If a match is weak, it's shown quietly as "possibly related" instead of raising an alarm.

**Decisions expire, and Precedent notices.** A decision can be tied to the assumptions behind it, and Precedent keeps checking them:

- the data: "fewer than 5 export requests a month"
- the plan: a revisit date, or "when this epic is done"
- the people: using Teamwork Graph, it notices when the person who made a decision has left the team that owns it

When an assumption breaks, the decision is flagged with the evidence, and you can replace it in one click. The old and new versions stay linked, along with why it changed.

**Nobody has to write documentation.** This was the part I worried about most, because every decision log I've seen dies the same way: people stop filling it in. So Precedent learns from what teams already did. It reads Won't Do tickets, works out reasons from comments, issue links and history, and picks up decisions from DACI pages and the Decisions section of meeting notes. If a reason is still missing, there's an **Ask why** button. It posts a short question on the original ticket for the person who declined it, and when they reply, their answer is saved and shown to everyone from then on. The reason gets written once, by the one person who actually knows it, at the moment someone needs it.

**It works where you already are.** You can highlight a sentence in Confluence and save it as a decision, or record one from a Jira comment. There's a Decision Health page with a short list of things that need attention and the ideas people keep proposing. You can also ask the Precedent Rovo agent "brief me on SALES-47 before I start", and coding agents like Claude Code can ask the same questions over MCP.

## How I built it

Precedent is a single Forge app. Jira is required and Confluence is optional, which means both products share one installation and one Forge SQL database. A decision saved in Confluence shows up on Jira issues straight away. Everything stays on Atlassian's platform, so it qualifies for Runs on Atlassian.

The main pieces:

- an issue panel, a sidebar section and an issue action in Jira
- UI modifications to put the verdict into the Create dialog
- a global page for Decision Health
- a context menu action in Confluence
- a Rovo agent with four actions, and the same four exposed as MCP tools
- a scheduled trigger for the hourly checks, and a comment trigger that picks up answers to "Ask why"
- Teamwork Graph queries for teams and team members

I kept the matching simple and explainable on purpose, with no paid AI calls. It compares keywords (with stemming and a list of common synonyms like spreadsheet and CSV, or on-prem and self-hosted) and gives a lot of weight to the title of the past decision. Only strong matches get a verdict, and every card shows which words it matched on.

I also wanted honest numbers, so there's a small accuracy test in the repo. On 30 labelled examples, the top result was right 20 out of 20 times, 96% of everything it showed was relevant, and it raised no false alarms on 10 unrelated issues. After tuning I wrote 6 fresh examples it had never seen. It found 3 of the 4 it should have, and the two tricky near misses stayed below the verdict line.

Everything a person sees is fetched with their own permissions, so nobody sees a decision from a page or ticket they can't open.

## Challenges I ran into

- My first Confluence feature saved decisions into a separate database from Jira. Switching to Forge's multi-app setup fixed that and was a big step forward.
- The new Jira Create dialog hides field descriptions behind a small info icon, so I moved the message into the field label itself.
- Real Won't Do tickets almost never say why they were closed. That's what pushed me towards inferring reasons and building Ask why.
- Testing on a completely fresh site showed a bug where two requests tried to set up the database at once. Setup is now safe to repeat and retries itself.
- In a live test, the Ask why question on a service desk ticket was visible to the customer. It now posts as an internal note.

## Accomplishments I'm proud of

- The idea that decisions expire, especially the check that notices when the person who made a call has left the team.
- Seeing the "reasons known" number go up on my test site without anyone writing a single line of documentation.
- Testing the whole thing on a brand new site through the real install link, exactly the way a judge would see it.

## What I learned

People want an answer, not a list of search results. One clear sentence did more than any dashboard. I also learned that being upfront about uncertainty, by labelling weak matches as "possibly related", cut down on noise more than any amount of tuning.

## What's next for Precedent

I'd like to add smarter matching through Rovo where it's available, assumption templates for whole teams (for example "vendor decisions expire after 12 months"), and a nudge in Slack or Teams when a decision you own needs a second look. After that, a Marketplace listing.
