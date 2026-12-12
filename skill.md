# FirstSeen: CRA Art. 14 clocks over MCP

FirstSeen rebuilds **when your organisation first had evidence of an actively exploited vulnerability**
and shows two clocks for EU Cyber Resilience Act Art. 14 reporting (24 h early warning, 72 h
notification, 14-day final report):

- **arguable**: the latest of first internal mention, evidence the product is affected, evidence of
  active exploitation. Evidence suggests this is when you may have had the information.
- **started**: when a person confirmed awareness in FirstSeen.

> "Arguable" is not a legal determination and not legal advice. Every answer says so.

## Connect

The server is the app's `rovo:mcp` module (Atlassian Rovo MCP for Forge apps, **Preview**).

```
https://mcp.atlassian.com/forge/<app-uuid>
```

`<app-uuid>` is the part of `app.id` in `manifest.yml` after `ari:cloud:ecosystem::app/`.

1. **Admin, once per site:** Atlassian Administration → Apps → Sites → your site → Connected apps →
   FirstSeen → turn on the tools. External MCP access is off by default.
2. **Claude Code:**
   ```
   claude mcp add --transport http firstseen https://mcp.atlassian.com/forge/<app-uuid>
   ```
   then run `/mcp` and finish the OAuth consent (pick the site where FirstSeen is installed).
3. Tools run as **you**: Jira and Confluence permissions apply, so sources you cannot open show no
   text or links.

## Tools (all read-only)

| Tool | Ask it | Input |
|---|---|---|
| `list-open-cases` | What is open, overdue, due soon? | none |
| `get-case-clocks` | Clocks, gap and deadline states for one CVE | `cveId` |
| `get-cra-packet-readiness` | How ready are the 24 h / 72 h / 14 d reports; which fields are missing | `cveId` (optional) |
| `check-cve-exposure` | Is this CVE or package in our SBOM or internal evidence? | `cveId` or `packageName` |

Nothing is written: the tools cannot start a clock, accept evidence or mark a report as submitted.

## Example prompts

- "Using FirstSeen, which cases have a passed or due-soon deadline?"
- "Give me the arguable and started clocks for CVE-2025-55182 and the gap in days."
- "What is still missing for the 24 h early warning on CVE-2026-48710?"
- "Is `log4j-core` in our SBOM, and is anything about it in Jira?"

## Rules for the client

- Quote times exactly as returned (UTC). Do not estimate a date or a gap.
- Say "evidence suggests" and "arguable"; never "you were legally aware".
- If a tool returns nothing, say that: absence in FirstSeen is not proof of no exposure.
