# FirstSeen: Privacy and Security Policy

_Last updated: 19 December 2026_

FirstSeen is a Forge app for Atlassian Jira and Confluence. It helps a manufacturer see when its own records first showed evidence of an actively exploited vulnerability (EU Cyber Resilience Act, Art. 14). This page says what the app reads, where data is kept, and what leaves your Atlassian site.

## Summary

- **Data stays in Atlassian.** Everything FirstSeen stores is kept in Forge app storage (Key-Value Storage) for your site.
- **Read-only access to Jira and Confluence.** The app asks for no scope that can change issues, comments, pages or settings.
- **Only two outbound destinations**, both public services: the CISA Known Exploited Vulnerabilities feed and OSV. No customer issue or page content is sent to either.
- **No third-party analytics, no advertising, no tracking, no external servers operated by us.**
- **No LLM makes decisions.** Rovo and MCP can only read stored results.

## What the app reads and writes

| Scope | Why |
|---|---|
| `read:jira-work` | Search issues, read issue text, comments and change history for CVE identifiers; receive Jira events. |
| `search:confluence` | Find Confluence pages that mention a CVE identifier. |
| `read:page:confluence` | Read page versions and historical page bodies to date the first mention and read the SBOM page you point to. |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | The optional Teamwork Graph connector only (below). |
| `storage:app` | Keep the app's own records in Forge storage. |
| `report:personal-data` | Report stored account ids to Atlassian's personal data reporting API. |
| `read:space:confluence` | List spaces for the one-click demo. |
| `write:jira-work` | Create the Jira issue of a case, and the one-click demo (below). |
| `write:page:confluence` | The one-click demo only (below). |
| `read:confluence-content.summary` | Receive an event when a Confluence page is created or edited. |

**Teamwork Graph (optional).** Nothing is sent until an administrator connects the connector under Connected apps. Then, after each scan, FirstSeen sends one summary per open case: the CVE id, the product name, the two clock times and a link. No issue or page text, keys or titles. Everyone in the workspace can find these summaries. Disconnecting removes them.

**Writing.** Scanning only reads product data. FirstSeen creates things in two cases and never edits or deletes anything:
- **The Jira issue of a case.** One issue per case, holding the CVE id, the product name, the clock times and the deadlines, with no text from your issues or pages. It is created when a person presses "Create Jira issue" (as that person), or by the app itself after a Jira administrator turned alerts on for a product, in the project they chose. Everyone who can see that project can read it.
- **The one-click demo.** When a Jira administrator presses "Create the demo", FirstSeen creates one Confluence page, one Jira issue and one comment, all labelled "safe to delete", as that administrator. `read:space:confluence` is used to list spaces for that screen.

Scans only search the Jira projects and Confluence spaces an administrator lists when setting up a product, plus the single SBOM page they name. (Scopes in Forge are not per-project, so this limit is enforced by the app's behaviour, not by the platform.)

## What the app stores (Forge Key-Value Storage, in Atlassian's infrastructure)

- **Products** you configure: name, version, project keys, space keys, SBOM page id.
- **Cases**: CVE id, product, the time a person pressed "Start awareness clock", submission marks, feed status.
- **Evidence items**: kind, source type, the source system's own timestamp, a link to the original issue/comment/page version, and a **short excerpt** of the matching text so the evidence can be reviewed.
- **Review decisions**: accept or reject, who, when, and the free-text reason the reviewer typed.
- **Alerts**: for a product, the project for new issues; for a case, the key of the issue that was opened and when.
- Cached copies of public feed data.

Stored data is scoped to the installation (your site) by the Forge platform. FirstSeen has no database or server outside Forge.

## What leaves your site

| Destination | Purpose | What is sent |
|---|---|---|
| `api.osv.dev` (OSV, open-source vulnerability database) | Check the components of your SBOM against known vulnerabilities | **Package identifiers (purls) and versions** taken from your SBOM, for example `pkg:npm/example@1.2.3`. Nothing else. |
| `www.cisa.gov` (CISA KEV catalog) | Find out which CVEs are listed as actively exploited | A plain download of the public catalog. **Nothing about your site is sent.** |

No issue text, comment text, page text, user names, email addresses or account ids are sent to either service. If a feed is unreachable the app uses a bundled snapshot and tells you so.

The egress list is declared in the app manifest (`permissions.external.fetch.backend`) and enforced by Forge.

## Who can see what

- **Viewer permissions are applied on every view.** The app reads your sources with its own access when scanning, but before showing evidence to a person it checks whether *that person* can open the original Jira issue or Confluence page. If not, they see a placeholder: the time and kind of evidence remain (so the clocks stay correct), but text, links, issue keys, page ids and evidence ids are removed. This also applies to the packet, the audit export, the issue panel, the Confluence byline and Rovo/MCP answers. If the permission lookup fails, the app hides everything from Jira and Confluence (it fails closed).
- **Administrators only** can change settings, start scans, start the awareness clock, and accept or reject evidence. A person who cannot open a source cannot assess it.
- **Rovo and MCP.** The four agent actions are read-only and run as the person asking, so the same permission rules apply. Rovo is Atlassian's service: answers shown in Rovo chat are handled by Atlassian under your Atlassian agreement. If your administrator connects an external MCP client (for example Claude Code) through Atlassian's MCP gateway, that client receives the action results the connected person is allowed to see: case and CVE ids, product names, clock times, deadline states and, for SBOM evidence the person can open, component excerpts. Administrators control this under Connected apps; it is off by default.

## Exports

The evidence appendix (`.md`) and the audit bundle (`.json`) are produced on request in the browser and are not sent anywhere by the app. The audit bundle contains timestamps, decisions, clock values and source links, not source text. It carries a SHA-256 digest that shows the file was not changed afterwards; it is not a digital signature. What you do with an exported file is under your control.

## Retention and deletion

Data stays in Forge storage while the app is installed. Evidence and cases are not deleted automatically, so the audit trail is preserved; an administrator can archive a case. When the app is uninstalled, stored data is handled according to Atlassian's Forge data-lifecycle rules; see the Forge documentation on app data and uninstallation. To have specific records removed earlier, contact us (below).

## Security

- Least privilege: write access is used only by the one-click demo described above; two egress hosts.
- Backend logic runs on Forge's managed runtime. The app has no public endpoints (no web triggers).
- Logs contain counts and failure notes only, not issue or page text.
- The decision logic is deterministic, open to review in the source and covered by automated tests (480 at the time of writing), including tests that confirm restricted issue keys, page ids and evidence ids never appear in the case payload or in Rovo action answers.
- The Atlassian Forge platform provides hosting, authentication, encryption in transit and at rest, and tenant isolation. FirstSeen relies on those platform controls and adds none of its own beyond those listed above.

## Not legal advice

FirstSeen shows evidence that suggests when an organisation may have had information. It does not determine legal awareness and does not submit reports to ENISA or any authority. See the legal stance in the [README](README.md#legal-stance).

## Children and personal data

The app is a business tool and is not directed at children. In your site's Forge storage it keeps: the Atlassian account id of whoever accepts or rejects evidence or marks a report submitted; the account id and display name of the author of a Jira item used as evidence; and excerpts, which may contain whatever your own Jira text contains. Once a week it reports the stored account ids to Atlassian's personal data reporting API. When an account is closed, its name and id are erased (the decision and its time remain, marked "erased"); when a profile has changed, the stored name is erased.

## Changes and contact

If this policy changes, the date above changes and the new text is published in the repository. Questions or deletion requests: **nannwutt2002@gmail.com**.
