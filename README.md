<p align="center"><img src="docs/assets/firstseen-icon-512.png" width="96" alt="FirstSeen icon"></p>

# FirstSeen

**When did your organisation first have the evidence?** FirstSeen rebuilds that moment from Jira and Confluence history and shows two clocks side by side: the one your team started, and the one a regulator could argue.

A Forge app for Jira and Confluence, built for Codegeist 2026 (category: **Apps for Specialized Industries**, connected-product manufacturing).

> **Not legal advice.** FirstSeen shows evidence that a person must assess. It never states that anyone "was legally aware". See [Legal stance](#legal-stance).

<h3 align="center"><a href="https://nichole-win.github.io/FirstSeen/">▶ Try it in your browser, no install needed</a></h3>
<p align="center"><a href="https://developer.atlassian.com/console/install/de5d8d5a-5c7d-430f-9fd1-f22b3a107486?signature=AYABeBITb7luZO%2F7IndbmHSIuzgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdZRwn1xBV9D%2BEsQ7VQdJlAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJN3RU4Gr8%2FZV25mugIBEIA7DzAZhMhPx4xXCdTJQM9ylPQJIY%2BsVdFusofC2Jk7dT5fJBBiDWZgKla%2FoCf110gPeXXIRmH%2BW7pa9OwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEJoFHgcrQL44Ht1O06pNpUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMqsIP9tOKOCgnTPk3AgEQgDvvodPQsoibc2J1CQn4diKYjMgu5kL4tT7fineYLA928w7%2Fb66ZWGClhdZ9XNbIDiXxxbHRRwGMiE9bmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXA%2FiMfbm14HqRctalLoF7oAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwpVMGvulJCIQqRKhMCARCAOxcIW8ubs55tMWktWVcD5tc7W8IsOv1%2F%2BaQVk99s66u8QU9Wr5%2BPR9JbtPKPxgy8NLMJTg5CIc7ZymB6AgAAAAAMAAAQAAAAAAAAAAAAAAAAAJIGx3wEE2dsnFvj%2Fm7FHvn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK1vZbMG8y%2Bh7jI3iTNgjQMC3G7rk%2Fe9Ymp5%2B%2FPbKsnoc6nhAp3xi6NruRxA3GNdMgg7L%2BgYt9XxI%2Bgy%2FCF99%2FxncY%3D&amp;product=jira&amp;product=confluence">Install it on your own Jira and Confluence site</a></p>

<p align="center">The real UI on made-up sample data. Read-only, nothing is stored.</p>

![The opening question: when did the 24 hours start? Four moments to pick from](docs/assets/screens/opening.png)

![The answer: evidence suggests you could have known 3 days 4 hours before anyone said so, drawn as a clock where one lap is 24 hours, above a chart of the three facts, each with its source and words, and how long nobody said so](docs/assets/screens/timeline.png)

**One lap is the 24 hours.** Everything after it winds outwards in red.

---

**Judging?** [JUDGES.md](JUDGES.md) is one page: a 3-minute path, with every number linked to its proof. **New to it?** The [user guide](docs/USER-GUIDE.md) explains it step by step, with no security background needed; in the app, **Get started** shows the next step.

## Does the gap happen outside our demo?

We replayed public Apache issue trackers against CISA's list of exploited vulnerabilities, with the rules [written first](docs/replay/PROTOCOL.md). In 57 cases where a project shipped someone else's affected component, the tracker first named the CVE more than 24 hours after the listing in 36 (63%). 52 of those 57 are Log4Shell, and allowing for tickets that named only the library lowers the figure to 47%. [Full results and limits](docs/replay/RESULTS.md).

A [second test](docs/replay/RESULTS-GITHUB.md) on public GitHub issues (547 repository–vulnerability pairs) found the id written down before the listing in 14%, within two days of it in 12%, and later in 73%. To try your own tracker, use **Check your own export** in the sandbox: the file stays in your browser.

**Does it read sentences correctly?** On public GitHub text nobody had read, 21 of 22 newly flagged sentences were right, and it still misses some wording. The test found that the first version missed common phrases such as "actively exploiting". [Method, results and limits](docs/replay/RESULTS-PRECISION.md).

## The problem: the awareness gap in EU CRA Article 14

Since **11 September 2026** the EU Cyber Resilience Act requires manufacturers of products with digital elements to report an **actively exploited vulnerability** to ENISA and the national CSIRT:

| Deadline | What | Counted from |
|---|---|---|
| **24 hours** | Early warning | Becoming *aware* of the exploitation |
| **72 hours** | Vulnerability notification | Becoming *aware* |
| **14 days** | Final report | A corrective or mitigating measure being available |

Deadline trackers count from the moment somebody says so. But the organisation's own records usually show awareness earlier: a Jira comment says the library is "being exploited in the wild", a Confluence SBOM already lists the vulnerable component, CISA KEV has listed the CVE for days. **That gap between the clock the team started and the clock the evidence supports is the real exposure.** FirstSeen measures it.

### How this differs from CRA reporting apps

Apps for CRA reporting already exist, and they do a different job. On 20 December 2026 we read the Marketplace listings we could find:

| | CRA reporting apps we found | FirstSeen |
|---|---|---|
| Question answered | "We know. What is due, and when?" | "When could we already have known?" |
| Where the time comes from | A person's confirmation, or an event in the process | Dated evidence already in Jira, Confluence and public feeds |
| Looks back through history | Not described in the listings | Yes: comments, descriptions, page versions, parts lists |
| Deadlines and draft reports | Yes | Yes, counted from both dates |

If you already use one of them, FirstSeen answers the question that comes before it.

**Why "arguable"?** A [law-firm summary of the Commission's guidance](https://cms.law/en/aut/legal-updates/cra-reporting-obligations-the-24-hour-clock-is-ticking-but-when-does-it-start) (CMS, 1 October 2026) says each signal needs an immediate first assessment, and that awareness begins when that assessment gives sufficient certainty. FirstSeen shows when the signals were all there to be assessed. It cannot say when an assessment should have been finished, or whether anyone saw the ticket. That is for a person to decide.

## What it does

| Feature | Where | Notes |
|---|---|---|
| **Replayable two-clock timeline** | Jira global page | Each fact is a bar from the moment it was known, with its source and words; the 24 hours start where all three overlap, and the last row shows how long nobody said so. Press replay and it stops at each moment with one sentence. *Arguable* clock = the latest of first internal mention, evidence the product is affected, evidence of exploitation. *Started* clock = when a person confirmed awareness. The **gap** and the 24h / 72h / 14d deadlines are shown for both. |
| **Overview for a manager** | Jira global page | One sentence adds up the time between the evidence and "we know" across all open cases, with four counts, and every case as a small clock, worst first. |
| **Jira issue context and panel** | Any Jira issue | The tracked CVEs this issue cites, with both clocks, the gap and deadline pills. |
| **Confluence Content Byline** | Confluence pages | "FirstSeen: N CVEs" under the page title; opens a clocks popup (SBOM and security-note pages). |
| **Rovo Agent + Atlassian MCP + `skill.md`** | Rovo chat, Claude Code and other MCP clients | Four **read-only** actions (`list-open-cases`, `get-case-clocks`, `get-cra-packet-readiness`, `check-cve-exposure`). They run as the person asking. See [`skill.md`](skill.md). |
| **Daily KEV / OSV watchdog** | Forge scheduled trigger | Once a day: checks the CISA KEV feed for newly listed CVEs that match an open case, and queues an OSV re-check per product. |
| **Tamper-evident audit export** | Case view, CRA packet | `.md` evidence appendix and `.json` audit bundle, each carrying a **SHA-256 digest** over evidence timestamps, review decisions, both clocks and source links. Verify it with one `jq | shasum` line (printed in the file). A digest shows the data was not changed afterwards; it is **not** a signature. |
| **Permission-aware opaque redaction** | Everywhere | Evidence from a Jira issue or Confluence page the *viewer* cannot open becomes a placeholder: time and kind stay (so the clocks stay honest), but text, links, issue keys, page ids and even the evidence id are replaced by an opaque hash. Applies to the case view, issue/page panels, packet, export and Rovo/MCP answers. |
| **Human review, live clock shift** | Evidence list | Accept or reject each item with a reason. A banner shows exactly how the arguable clock moved ("shifted +2d 4h", "lost", "unchanged"). Rejecting is how a team says "this mention was not about our product". |
| **CRA packet** | Case view | Fields grouped by the three reports, named after the CRA Art. 14 wording, with copy buttons, plus the evidence appendix. FirstSeen submits nothing: ENISA's platform has no public API. |
| **Told in time** | Setup & scan, every case | Turn alerts on and FirstSeen opens one Jira issue, with the 24-hour deadline on it, when the evidence for a case lines up. Jira and Confluence changes are read as they happen; the public lists once a day. Cases already on the list get no issue. Anyone can also press **Create Jira issue** on a case. The issue counts as a written record like any other: FirstSeen does not hide its own alert from the clock |
| **One-click demo** | Setup & scan | An administrator picks a project and space; FirstSeen creates one parts-list page, one issue and one comment there, labelled "safe to delete", and scans them into several real cases from real packages and CVEs. |
| **One-click Sample Preview** | Top navigation, always visible | A read-only, made-up case with a 3 day 4 hour gap. Nothing is stored. Works with no setup. |

No LLM decides anything. Every clock, ladder rung and redaction is deterministic and unit-tested. Rovo only explains and reads stored data; the app works fully without it.

## Screenshots

From the browser sandbox, which runs the same UI components as the app, on sample data.

**Replay it.** Evidence arrives, the 24 hours begin and run out, and the number climbs until someone says so.

![The replay paused 1 day 7 hours in: the 24 hours are over and nobody has said so yet](docs/assets/screens/replay.png)

**The other ending.** With FirstSeen watching, a Jira issue opens when the evidence lines up, and the clock is still full.

![With FirstSeen watching: the laps unwind to one green lap and the silent row of the chart turns green, with the Jira issue it would have opened](docs/assets/screens/in-time.png)

**Every clock is backed by evidence** you can open, accept or reject. The words FirstSeen read are marked, and *What if this is wrong?* shows the clock without that item.

![The proof as a chain: was it written down, does it affect our product, is it being attacked, and the moment the 24 hours start](docs/assets/screens/evidence.png)

**The draft report** shows one CRA Art. 14 stage at a time: first what only a person can fill in, then what the proof already answers. The export carries a SHA-256 digest.

![The draft early warning: one field to fill in, the rest written, with copy buttons](docs/assets/screens/packet.png)

**On the Jira issue itself**, both clocks and the gap (the Confluence byline popup shows the same).

<img src="docs/assets/screens/issue-panel.png" width="560" alt="The FirstSeen issue panel with both clocks, the gap and deadline states">

**Dark mode** follows Jira's theme.

![The same case in dark mode](docs/assets/screens/dark.png)

## Architecture

```mermaid
flowchart LR
  subgraph ATL["Atlassian cloud site"]
    J["Jira<br/>issues, comments, changelog"]
    C["Confluence<br/>pages, versions, SBOM"]
  end

  subgraph FORGE["FirstSeen (Forge app)"]
    LT["Live trigger<br/>issue and comment events"]
    ST["Scheduled trigger<br/>daily watchdog"]
    Q["Async queue<br/>scan consumer"]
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
  LT -- read as app --> J
  LT <--> CORE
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

In a hurry? Open the [browser sandbox](https://nichole-win.github.io/FirstSeen/). To see it on real Jira and Confluence data:

1. Install FirstSeen on your site ([install link](<https://developer.atlassian.com/console/install/de5d8d5a-5c7d-430f-9fd1-f22b3a107486?signature=AYABeBITb7luZO%2F7IndbmHSIuzgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdZRwn1xBV9D%2BEsQ7VQdJlAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJN3RU4Gr8%2FZV25mugIBEIA7DzAZhMhPx4xXCdTJQM9ylPQJIY%2BsVdFusofC2Jk7dT5fJBBiDWZgKla%2FoCf110gPeXXIRmH%2BW7pa9OwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEJoFHgcrQL44Ht1O06pNpUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMqsIP9tOKOCgnTPk3AgEQgDvvodPQsoibc2J1CQn4diKYjMgu5kL4tT7fineYLA928w7%2Fb66ZWGClhdZ9XNbIDiXxxbHRRwGMiE9bmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXA%2FiMfbm14HqRctalLoF7oAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwpVMGvulJCIQqRKhMCARCAOxcIW8ubs55tMWktWVcD5tc7W8IsOv1%2F%2BaQVk99s66u8QU9Wr5%2BPR9JbtPKPxgy8NLMJTg5CIc7ZymB6AgAAAAAMAAAQAAAAAAAAAAAAAAAAAJIGx3wEE2dsnFvj%2Fm7FHvn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK1vZbMG8y%2Bh7jI3iTNgjQMC3G7rk%2Fe9Ymp5%2B%2FPbKsnoc6nhAp3xi6NruRxA3GNdMgg7L%2BgYt9XxI%2Bgy%2FCF99%2FxncY%3D&product=jira&product=confluence>)), then open **Jira → Apps → FirstSeen**.
2. Press **See a sample case first**. No setup is needed. You see:
   - the two clocks and the **3 day 4 hour gap**,
   - the evidence timeline and the proof behind it,
   - the CRA packet with the SHA-256 digest and **Download .json**.
3. To try it on your own data, open **Setup & scan**, enter a product (name, Jira project keys, Confluence space keys, and the address of a page holding a CycloneDX SBOM) and press **Save and scan**.
4. Open a Jira issue that names a tracked CVE. In the right-hand column, under **Apps**, **FirstSeen** shows how many tracked CVEs it cites; open it for both clocks. On a Confluence page that names one, click **FirstSeen: N CVEs** under the title.
5. Open Rovo chat, pick the FirstSeen agent and ask: *"Which cases have a passed or due-soon deadline?"* To use the same tools from Claude Code, follow [`skill.md`](skill.md) (a site admin must switch the tools on under Connected apps). Rovo chat appears only on a site that has Rovo turned on (Free-plan sites usually don't). Without it, use the same tools from Claude Code, or watch the Rovo scene in the demo video.
6. In a case, **Reject** an evidence item with a reason and watch the banner report how the arguable clock moved. **Undo** restores it.

## Quick start for developers

Requirements: Node 24, the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) (16.x), an Atlassian developer site with Jira and Confluence.

```bash
npm install
npm test                  # 535 unit tests (vitest), core + resolvers + agent actions
npm run typecheck
npm run build:ui          # builds the Custom UI into static/ui/build
forge lint
# optional: the browser sandbox (GitHub Pages), written to docs-site/
npm run build:sandbox
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
forge install -e development --site <your-site>.atlassian.net --product confluence
```

Then open **FirstSeen → Setup & scan**, enter a product (name, Jira project keys, Confluence space keys, parts-list page) and press **Save and scan**.

Demo data: `npm run seed:setup` then `npm run seed:day` creates a fictional story in the `FSDEMO` project and space (needs a token in `.env`; never commit it). One story day per real day makes a more convincing history.

Scopes: `read:jira-work`, `search:confluence`, `read:page:confluence`, `read:space:confluence`, `storage:app`, `report:personal-data`, plus `write:jira-work` (the one Jira issue per case, and the demo), `write:page:confluence` (the demo only) and `read:confluence-content.summary` (only to receive page events). `write:object:jira`, `read:object:jira` and `delete:object:jira` are for the optional Teamwork Graph connector only. Egress: `api.osv.dev`, `www.cisa.gov`. See [`PRIVACY.md`](PRIVACY.md).

Repository map: `src/core` (pure logic) · `src/adapters` (Jira, Confluence, OSV, KEV) · `src/scan` (scanner, watchdog) · `src/resolvers` (handlers, viewer filter) · `src/agent` (Rovo/MCP actions) · `static/ui` (React UI, and `sandbox/` for the browser demo) · `test` (vitest) · `docs` (spec, goals, demo script).

## Legal stance

- FirstSeen does **not** determine legal awareness, liability or compliance. It rebuilds *when evidence existed* and asks a human to assess each item.
- The interface says **"evidence suggests"** and **"arguable"**. It never says "you were legally aware".
- The *arguable* clock is a conservative reading of the evidence for planning and audit preparation. A regulator, court or your counsel may reach a different conclusion.
- FirstSeen does not submit anything to ENISA or any CSIRT. Field names in the packet follow the CRA Art. 14 wording and were not checked against the live ENISA form.
- Absence of evidence in FirstSeen is not proof of non-exposure: only scanned sources, and what the viewer may open, are searched.
- Nothing here is legal advice. The disclaimer is visible in the app, the packet and every Rovo/MCP answer.

## Privacy

All data stays in Atlassian Forge storage; outbound calls go only to the public OSV and CISA KEV services; neither receives issue or page text. If an admin connects an outside MCP client, it receives the action results its user may see, including SBOM component excerpts. Details: [`PRIVACY.md`](PRIVACY.md).

## License

[MIT](LICENSE). Privacy and contact details: [PRIVACY.md](PRIVACY.md).
