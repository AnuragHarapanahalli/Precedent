# Precedent — Privacy Policy

_Last updated: 2 December 2026_

Precedent is a Forge app for Jira and Confluence built for the Atlassian Codegeist 2026 hackathon. This policy explains what data the app handles.

## Where data is stored
All data stays on Atlassian's platform. Precedent runs on Atlassian Forge, stores its data in Forge SQL storage tied to your site's installation, and sends **no data to any server outside Atlassian** (it qualifies for Atlassian's "Runs on Atlassian" program).

## What the app stores
- **Decisions and rejected ideas:** titles, decision text, reasons, dates, and links to the Jira issues or Confluence pages they came from.
- **Owner information:** the display name and Atlassian account ID of the person who recorded a decision, and the name and ID of the owning team (from Atlassian Teamwork Graph) if one is chosen.
- **Match history:** which Jira issues were shown which precedents, and whether a user marked one "Not relevant".
- **Assumption checks:** the checks attached to a decision and their latest results.

## What the app reads but does not store
Jira issues and comments, Confluence search results, and Teamwork Graph team membership are read to find and check precedents. Lookups shown to a user run with that user's own permissions, so nobody sees content they couldn't already open.

## What the app does not do
- No data is sold, shared with third parties, or used for advertising.
- No analytics or tracking beyond Atlassian's standard Forge logs.

## Retention and deletion
Data is kept while the app is installed. Uninstalling Precedent from a site removes its stored data according to Atlassian's Forge data lifecycle.

## AI features
The Rovo agent and MCP tools use Atlassian Rovo. Precedent itself does not call any external AI service.

## Contact
Questions: open an issue on the project's repository, or contact the app owner listed on the installation page.
