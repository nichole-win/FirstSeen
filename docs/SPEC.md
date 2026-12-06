# FirstSeen: spec, architecture and build plan

> **One line:** under the EU Cyber Resilience Act a manufacturer has 24 hours from becoming *aware* of an actively exploited vulnerability to send an early warning. FirstSeen uses Jira and Confluence history to rebuild when the organisation *first had the evidence*, then shows two clocks: the one the team started and the one a regulator could argue.

- **Event:** Codegeist 2026, category **Specialized Industries**
- **Hard deadline:** Tue 22 Dec 2026, 12:00 PT, which is **21:00 Berlin**. Our target is to submit on **Mon 21 Dec**.
- **Builder:** one person working with Claude Code. Time is the scarcest resource, so every choice below favours the option that is fastest to make work and easiest to demo.

---

## 1. Product

### 1.1 The problem
- CRA Art. 14 reporting obligations have applied since **11 Sep 2026**. For an actively exploited vulnerability in a product with digital elements, the manufacturer must send:
  - an **early warning within 24h** of becoming aware;
  - a **vulnerability notification within 72h**;
  - a **final report within 14 days** after a corrective or mitigating measure is available.
- Submissions go through ENISA's Single Reporting Platform, which has no public API. People type the reports in by hand.
- Existing tools start counting only when somebody presses "start". Usually, though, the organisation's evidence (a Confluence note, a Jira comment, an SBOM line) shows awareness days earlier. That gap is the real exposure, and no one measures it.

### 1.2 What FirstSeen does
1. **Mines** Jira (issue text, comments, description changes) and Confluence (page versions) for CVE and EUVD identifiers.
2. **Dates** each mention by the source system's own timestamp. For Confluence it finds the first page version that contains the ID.
3. **Correlates** the CVEs with the product SBOM (CycloneDX, matched via OSV) and with exploitation signals (CISA KEV, ENISA EUVD "exploited", and internal wording such as "exploited in the wild").
4. **Builds an evidence ladder** for each CVE and product:
   `MENTIONED → AFFECTS_PRODUCT → EXPLOITED → ASSESSED (human)`
5. **Computes two clocks:**
   - **Started clock:** when a human confirmed awareness in FirstSeen (or created the CRA case).
   - **Arguable clock:** the earliest time at which the org held evidence that the vulnerability *affects the product* **and** is *exploited*: `max(first AFFECTS evidence, first EXPLOITED evidence)`.
   - **Gap** = started − arguable. Deadlines (+24h, +72h) are shown for both clocks.
6. **Produces a copy-ready packet:** fields laid out in the order of the ENISA form, with copy buttons and an evidence appendix that links back to every source.

### 1.3 Legal stance (shown in the product and stated in the pitch)
FirstSeen does **not** decide legal awareness. It shows **evidence a human must assess**. The UI says "evidence suggests" and "arguable", never "you were aware". The ASSESSED rung exists precisely so that a human can confirm or reject each piece of evidence, with a reason. This framing protects us from the main criticism a judge could raise.

### 1.4 Non-goals
No legal advice, no ERP integration, no automatic submission to ENISA, no general CVE scanner, and no use of an LLM to decide anything. Every decision is deterministic. An LLM (Rovo) can only explain and draft.

---

## 2. Architecture

### 2.1 Principles
1. **Pure core, thin adapters.** All logic sits in `src/core`, with no `@forge/*` imports and full unit tests driven by fixtures. Adapters only fetch and normalise data.
2. **Source timestamps only.** Evidence time always comes from the source system (issue created, comment created, changelog entry, page version createdAt, KEV dateAdded). Evidence code never calls `Date.now()`.
3. **Every external feed has a bundled snapshot.** If OSV, KEV or EUVD is unreachable, the app falls back to `data/snapshots/*` and the UI shows a "snapshot from <date>" badge. The demo must never die because of a network call.
4. **The UI carries the demo.** The app is fully usable without Rovo. Rovo is an extra layer (and a possible bonus prize).
5. **Idempotent, resumable jobs.** Scans run in Forge async queue consumers in small batches, with a cursor kept in storage.

### 2.2 Overview

```
                ┌──────────────────────── Forge app ────────────────────────┐
 Jira events ──►│ triggers ─► queue: extract ─┐                              │
 Conf events ──►│                             ▼                              │
 "Scan" btn ───►│ resolver ─► queue: backfill ─► adapters ─► core ─► store   │
 daily cron ───►│ scheduled ─► refresh feeds (KEV/EUVD/OSV, snapshot fallback)│
                │                                                            │
                │ Custom UI (React)  ◄── resolvers ◄── store                 │
                │   • jira:globalPage  "FirstSeen" dashboard + case view     │
                │   • jira:issuePanel  CVE evidence on any issue             │
                │ rovo:agent + actions (optional layer, reads store only)    │
                └────────────────────────────────────────────────────────────┘
 adapters: jira.ts · confluence.ts · osv.ts · kev.ts · euvd.ts
 core:     cve.ts · ladder.ts · clocks.ts · firstVersion.ts · sbomMatch.ts · packet.ts
```

### 2.3 Forge modules (exact names and keys **must be checked against the current Forge docs** during the spikes)
| Module | Purpose |
|---|---|
| `jira:globalPage` | Main app: list of cases, two clocks, gap, case detail with timeline, packet |
| `jira:issuePanel` | Shows the CVE evidence found on the current issue, with a link to the case |
| `trigger` | Jira issue created/updated/commented; Confluence page created/updated → extract queue |
| `consumer` + queue | `extract` (one item) and `backfill` (batched scan with a cursor) |
| `scheduledTrigger` | Daily refresh of KEV and EUVD into storage |
| `rovo:agent` + `action` | "When did we first know about CVE-X?", "Explain the gap", "Draft the early warning" |
| `webtrigger` | **Spikes and dev only.** Remove before submission. |

The app is installed into **both Jira and Confluence** on the same site via `app.compatibility` (Jira `required: true`, Confluence `required: false`; install Jira first, then `forge install --product confluence`). See https://developer.atlassian.com/platform/forge/build-an-app-compatible-with-confluence-and-jira/. Cross-product calls are checked in spike S2 (G-0.5b).

**Storage is shared across the two products (checked in G-0.5b).** Jira and Confluence are one installation, and records written by a Confluence-triggered function were readable from a Jira-triggered one and vice versa; a Jira-triggered function can also call Confluence as the app. The multi-product tutorial says app data is not shared between Atlassian apps, so this is re-verified on a clean site in G-6.2a. Page-updated events carry no body, only `content.id` and `content.version`; the handler fetches the body.

**Verified module notes (Dec 2026 docs):** `consumer` uses the `function:` form (the `resolver:` form is deprecated); `trigger` delivery can take up to 3 minutes; `jira:issuePanel` needs an `icon`; `webtrigger` URLs are unauthenticated, so any spike returning data must check a secret.

### 2.4 Data model (Forge storage; custom entities if querying by index is needed, otherwise KVS)
```ts
type EvidenceKind = 'MENTIONED' | 'AFFECTS_PRODUCT' | 'EXPLOITED' | 'ASSESSED';
type Source = 'jira-issue' | 'jira-comment' | 'jira-desc-change' | 'confluence-version'
            | 'sbom' | 'kev' | 'euvd' | 'osv' | 'human';

interface Evidence {
  id: string;               // stable hash(source, ref, cveId, kind)
  cveId: string;            // normalised: CVE-YYYY-NNNN+ (EUVD ids mapped to CVE when possible)
  productKey: string;
  kind: EvidenceKind;
  source: Source;
  ref: { url: string; issueKey?: string; commentId?: string; pageId?: string; version?: number };
  observedAt: string;       // ISO, FROM SOURCE SYSTEM
  actor?: string;           // accountId / display name
  excerpt?: string;         // ≤ 240 chars around the match
  basis: 'direct' | 'inferred';
  assessment?: { decision: 'accepted' | 'rejected'; by: string; at: string; reason: string };
}

interface Case {
  cveId: string; productKey: string;
  startedAt?: string;          // human "awareness confirmed"
  arguableAt?: string;         // computed
  correctiveAvailableAt?: string;
  status: 'open' | 'reported-ew' | 'reported-notif' | 'closed';
  feedSnapshot: { kev: string; euvd: string; osv: string };   // dates or 'live'
}

interface Product { key: string; name: string; jiraProjectKeys: string[]; sbom: { pageId?: string; attachmentId?: string; issueKey?: string } }
```

### 2.5 Core algorithms
- **CVE extraction (`cve.ts`):** regex `\bCVE-\d{4}-\d{4,7}\b` (case-insensitive, normalised to upper case) and `\bEUVD-\d{4}-\d{4,}\b`. Text is taken from ADF and Confluence storage format, then deduplicated. The function returns offsets so we can build excerpts.
- **Exploitation wording (`ladder.ts`):** a fixed, tested phrase list ("exploited in the wild", "actively exploited", "KEV", "ransomware campaign", ...) next to a CVE mention gives `EXPLOITED` with basis `inferred`. KEV or EUVD entries give `EXPLOITED` with basis `direct`, dated by the feed's date.
- **AFFECTS_PRODUCT:** an SBOM component (purl) matched by OSV to the CVE, dated by when that SBOM version first contained the component. A Jira or Confluence mention inside a product's project or space that also names the component counts as `inferred`.
- **First version containing an ID (`firstVersion.ts`):** takes `listVersions()` and `contains(v)` as injected functions so it can be tested without Forge.
  - n ≤ 20: linear scan (exact).
  - n > 20: binary search assuming the mention stays once added, then check that v−1 lacks it, then report "present continuously since vN". If an earlier, removed mention is suspected, offer a "full scan" option.
  - Cache `contains(pageId, version, cveId)` results in storage.
- **Clocks (`clocks.ts`):** pure function from (evidence[], case) to `{ arguableAt, startedAt, gapMs, deadlines: { ew24, notif72, final14? } }` for each clock. Evidence that a human has rejected is excluded.
- **Packet (`packet.ts`):** pure function from (case, evidence, product) to an ordered list of `{ label, value, help }`, plus an evidence appendix in Markdown. The field labels follow the CRA Art. 14 contents. The exact ENISA SRP labels are checked in spike S3.

### 2.6 Repo layout
```
manifest.yml
src/
  core/        # pure TS, 100% unit-tested
  adapters/    # forge api + fetch; each exports interface + snapshot fallback
  store/
  jobs/        # triggers, queue consumers, scheduled refresh
  resolvers/
  agent/       # rovo actions (thin wrappers over store/core)
static/ui/     # Custom UI React app
data/snapshots/ # trimmed KEV, EUVD, OSV responses for the demo CVEs
test/fixtures/ # ADF docs, storage-format pages, version lists, feed samples
scripts/seed/  # seed the demo site over several days
docs/          # SPEC.md, SPIKES.md, spike-results.md, DEMO.md
```

---

## 3. The demo story (it determines what we build)

A fictional manufacturer, **"Brindlewarm Thermal"**, makes the **"Heatwise TH-200"** smart thermostat with a companion cloud backend. *(Any fictional name works, as long as it doesn't resemble a real company.)*

1. **Day A:** an engineer edits the Confluence page "Weekly security notes" and adds a line mentioning CVE-X. → `MENTIONED`
2. **Day B:** a Jira comment says "is this our version of <component>?", and the SBOM page lists that component. → `AFFECTS_PRODUCT`
3. CVE-X appears in CISA KEV (a real date). → `EXPLOITED`
4. **Day E:** a manager creates the CRA case in FirstSeen. → started clock.
5. **Result:** the dashboard shows **"Arguable clock started 3 days, 4 hours before yours. The 24h early-warning window closed on <date>."** One click opens the timeline, and every dot links to the real Jira or Confluence revision.
6. **Live moment in the video:** post a comment that mentions a new KEV CVE. Within about 1 minute, a new case appears with its clocks already running.

**The "everything is timestamped now" problem.** We start seeding real history as soon as goal G-0.9 is done, and add to it on as many separate days as possible (chore C1 in GOALS.md), so the timestamps span about two weeks. We also test whether Jira's CSV import keeps backdated `Created` values (spike S5, done by hand). We never fake timestamps inside the app.

**CVE-X (chosen, G-0.9a):** CVE-2026-48710 (Starlette Host header validation; KEV dateAdded 2026-09-02), matched by OSV via `pkg:pypi/starlette@0.40.0` in the companion backend's SBOM. Alternatives are listed in `scripts/seed/story.json`; Log4Shell is the last-resort fallback.

---

## 4. Build plan (Dec 5–22)

The plan has no dates. It is a backlog of goals of about 1 hour each in **`docs/GOALS.md`**, grouped into milestones M0–M6, with dependencies and `[must]` / `[nice]` tags. Work happens whenever the developer chooses.

**Only two fixed constraints:** the deadline (22 Dec, 21:00 Berlin; aim to finish M6 by the 21st), and the daily seeding chore C1, which needs separate real days so the demo history spans time.

**What to cut if time runs short:** `[nice]` goals, from the bottom of GOALS.md up. **Never cut:** the two clocks, the timeline with source links, the packet, the snapshot fallback.

---

## 5. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Judges see it as legal advice | §1.3 wording, ASSESSED rung, a disclaimer in the UI and video |
| Seeded data all dated "now" | Seed over about 2 weeks starting Dec 6; CSV-import test |
| Rovo not available on the judge's site | Core value lives entirely in the UI |
| External APIs down or slow | Bundled snapshots + badge; refresh runs asynchronously |
| Jira/Confluence search tokenises "CVE-2024-1234" badly | S1 decides: JQL/CQL phrase search, or "CVE" search + local regex, or our own index built from triggers |
| Forge timeouts on large scans | Queue consumers, small batches, cursor |
| Global page leaks restricted content (scans run `asApp`) | Show evidence only if the viewer can open the source, or restrict the page to an admin group (G-3.10) |
| Clock precision overstated (KEV `dateAdded` is a date, no time; it is public, not org-held, evidence) | Show day precision ("on or before") and label KEV/EUVD as public exploitation signals |
| Live demo slower than 1 min (events can take up to 3 min; at-least-once delivery) | Idempotent upserts; "Scan now" fallback; cut in the video |
| Cross-product (Jira app reading Confluence) not permitted | Verified OK in S2c (asApp, one installation). Re-check on a clean site (G-6.2a) |
| Scope creep | Only goals in GOALS.md get built; new ideas are added there as `[nice]` first |

## 6. Bonus prizes (check against the official Devpost rules)
Unofficial listings mention 2026 bonus prizes for Rovo/assignable agents, Atlassian MCP, Teamwork Graph and Marketplace-published apps. **Read the official rules on Devpost before starting M5** and decide whether the Rovo layer is worth the day.
