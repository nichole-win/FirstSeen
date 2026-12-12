<p align="center"><img src="docs/assets/firstseen-icon-512.png" width="96" alt="FirstSeen icon"></p>

# FirstSeen

**When did your organisation first have the evidence?** FirstSeen rebuilds that moment from Jira and Confluence history and shows two clocks side by side: the one your team started, and the one a regulator could argue.

A Forge app for Jira and Confluence, built for Codegeist 2026 (category: **Apps for Specialized Industries**, connected-product manufacturing).

> **Not legal advice.** FirstSeen shows evidence that a person must assess. It never states that anyone "was legally aware". See [Legal stance](#legal-stance).

---

## The problem: the awareness gap in EU CRA Article 14

Since **11 September 2026** the EU Cyber Resilience Act requires manufacturers of products with digital elements to report an **actively exploited vulnerability** to ENISA and the national CSIRT:

| Deadline | What | Counted from |
|---|---|---|
| **24 hours** | Early warning | Becoming *aware* of the exploitation |
| **72 hours** | Vulnerability notification | Becoming *aware* |
| **14 days** | Final report | A corrective or mitigating measure being available |

Every tool starts these clocks when somebody presses "start". But the organisation's own records usually show awareness earlier: a Jira comment says the library is "being exploited in the wild", a Confluence SBOM already lists the vulnerable component, CISA KEV has listed the CVE for days. **That gap between the clock the team started and the clock the evidence supports is the real exposure, and nobody measures it.**

FirstSeen measures it.

## What it does

| Feature | Where | Notes |
|---|---|---|
| **Two-clock SVG timeline** | Jira global page | Evidence plotted on one timeline. *Arguable* clock = the latest of first internal mention, evidence the product is affected, evidence of exploitation. *Started* clock = when a person confirmed awareness. The **gap** and the 24h / 72h / 14d deadlines are shown for both. |
| **Jira Issue Panel** | Any Jira issue | The tracked CVEs this issue cites, with both clocks, the gap and deadline pills. |
| **Confluence Content Byline** | Confluence pages | "FirstSeen: N CVEs" under the page title; opens a clocks popup (SBOM and security-note pages). |
| **Rovo Agent + Atlassian MCP + `skill.md`** | Rovo chat, Claude Code and other MCP clients | Four **read-only** actions (`list-open-cases`, `get-case-clocks`, `get-cra-packet-readiness`, `check-cve-exposure`). They run as the person asking. See [`skill.md`](skill.md). |
| **Daily KEV / OSV watchdog** | Forge scheduled trigger | Once a day: checks the CISA KEV feed for newly listed CVEs that match an open case, and queues an OSV re-check per product. |
| **Tamper-evident audit export** | Case view, CRA packet | `.md` evidence appendix and `.json` audit bundle, each carrying a **SHA-256 digest** over evidence timestamps, review decisions, both clocks and source links. Verify it with one `jq | shasum` line (printed in the file). A digest shows the data was not changed afterwards; it is **not** a signature. |
| **Permission-aware opaque redaction** | Everywhere | Evidence from a Jira issue or Confluence page the *viewer* cannot open becomes a placeholder: time and kind stay (so the clocks stay honest), but text, links, issue keys, page ids and even the evidence id are replaced by an opaque hash. Applies to the case view, issue/page panels, packet, export and Rovo/MCP answers. |
| **Human review, live clock shift** | Evidence list | Accept or reject each item with a reason. A banner shows exactly how the arguable clock moved ("shifted +2d 4h", "lost", "unchanged"). Rejecting is how a team says "this mention was not about our product". |
| **CRA packet** | Case view | Fields in the order of the ENISA form with copy buttons, plus the evidence appendix. FirstSeen submits nothing: ENISA's platform has no public API. |
| **One-click Sample Preview** | Top navigation, always visible | A read-only, made-up case with a 3 day 4 hour gap. Nothing is stored. Works with no setup. |

No LLM decides anything. Every clock, ladder rung and redaction is deterministic and unit-tested. Rovo only explains and reads stored data; the app works fully without it.

## Architecture

```mermaid
flowchart LR
  subgraph ATL["Atlassian cloud site"]
    J["Jira<br/>issues, comments, changelog"]
    C["Confluence<br/>pages, versions, SBOM"]
  end

  subgraph FORGE["FirstSeen (Forge app)"]
    LT["Live triggers<br/>issue / comment / page events"]
    ST["Scheduled trigger<br/>daily watchdog"]
    Q["Async queue<br/>extract and backfill consumers"]
    CORE["Pure core<br/>ladder, clocks, packet, audit digest"]
    KVS[("Forge KVS<br/>cases, evidence, products")]
    RES["Resolvers<br/>viewer filter + opaque redaction"]
  end

  subgraph FEEDS["Public feeds (only egress)"]
    OSV["OSV<br/>api.osv.dev"]
    KEV["CISA KEV<br/>www.cisa.gov"]
  end

  subgraph OUT["Surfaces"]
    UI["Custom UI (React)<br/>dashboard, issue panel, byline"]
    ROVO["Rovo agent + Atlassian MCP<br/>read-only actions, skill.md"]
  end

  J -- events --> LT
  C -- events --> LT
  LT --> Q
  ST --> Q
  Q -- read as app --> J
  Q -- read as app --> C
  Q <--> CORE
  Q -- purls --> OSV
  ST -- fetch --> KEV
  CORE --> KVS
  KVS --> RES
  RES --> UI
  RES --> ROVO
  UI -- "asUser permission lookups" --> J
  UI -- "asUser permission lookups" --> C
```

Design rules (full detail in [`docs/SPEC.md`](docs/SPEC.md)):

- `src/core/**` is pure TypeScript with no `@forge/*` imports and no network calls; everything it needs is injected, and it is tested against fixtures.
- Evidence timestamps come **only** from the source systems (issue created, comment created, Confluence page-version time, KEV `dateAdded`). The app never uses "now" to date evidence.
- Every external feed has a bundled snapshot in `data/snapshots/`; the UI says when a snapshot is in use.
- Scans are idempotent: evidence ids are stable, so re-scanning is an upsert.

## Quick start for judges

1. Open **Jira → Apps → FirstSeen** on the demo site (install link: *to be added at submission*).
2. Click **Preview sample** (top right of the app, visible on every screen). You see a complete case, no setup needed:
   - the two clocks and the **3 day 4 hour gap**,
   - the evidence timeline and the ladder,
   - the CRA packet with the SHA-256 digest and **Download .json**.
3. Click **← Exit preview**, open **Cases** to see the real seeded case for *Heatwise TH-200* (a connected thermostat made by the fictional *Brindlewarm Thermal*).
4. Open a Jira issue in project `FSDEMO` and look at the **FirstSeen** issue panel; open the Confluence SBOM page and look at the **FirstSeen** byline.
5. Open Rovo chat, pick the FirstSeen agent and ask: *"Which cases have a passed or due-soon deadline?"* To use the same tools from Claude Code, follow [`skill.md`](skill.md) (a site admin must switch the tools on under Connected apps).
6. In a case, **Reject** an evidence item with a reason and watch the banner report how the arguable clock moved. **Undo** restores it.

## Quick start for developers

Requirements: Node 24, the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) (16.x), an Atlassian developer site with Jira and Confluence.

```bash
npm install
npm test                  # 420 unit tests (vitest), core + resolvers + agent actions
npm run typecheck
npm run build:ui          # builds the Custom UI into static/ui/build
forge lint
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
forge install -e development --site <your-site>.atlassian.net --product confluence
```

Then open **FirstSeen → Setup & scan**, enter a product (Jira project keys, Confluence space keys, SBOM page id) and press **Scan**.

Demo data: `npm run seed:setup` then `npm run seed:day` creates a fictional story in the `FSDEMO` project and space (needs a token in `.env`; never commit it). One story day per real day makes a more convincing history.

Scopes (all read-only plus app storage): `read:jira-work`, `search:confluence`, `read:page:confluence`, `storage:app`. Egress: `api.osv.dev`, `www.cisa.gov`. See [`PRIVACY.md`](PRIVACY.md).

Repository map: `src/core` (pure logic) · `src/adapters` (Jira, Confluence, OSV, KEV) · `src/scan` (scanner, watchdog) · `src/resolvers` (handlers, viewer filter) · `src/agent` (Rovo/MCP actions) · `static/ui` (React UI) · `test` (vitest) · `docs` (spec, goals, demo script).

## Legal stance

- FirstSeen does **not** determine legal awareness, liability or compliance. It rebuilds *when evidence existed* and asks a human to assess each item.
- The interface says **"evidence suggests"** and **"arguable"**. It never says "you were legally aware".
- The *arguable* clock is a conservative reading of the evidence for planning and audit preparation. A regulator, court or your counsel may reach a different conclusion.
- FirstSeen does not submit anything to ENISA or any CSIRT. Field names in the packet follow the CRA Art. 14 wording and were not checked against the live ENISA form.
- Absence of evidence in FirstSeen is not proof of non-exposure: only scanned sources, and what the viewer may open, are searched.
- Nothing here is legal advice. The disclaimer is visible in the app, the packet and every Rovo/MCP answer.

## Privacy

All data stays in Atlassian Forge storage; outbound calls go only to the public OSV and CISA KEV services; no issue or page text leaves the site. Details: [`PRIVACY.md`](PRIVACY.md).
