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
   - **Arguable clock:** the earliest time at which the org held evidence that someone inside it had *seen the vulnerability*, that it *affects the product*, **and** that it is *exploited*: `arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)`. `firstInternalMentionAt` is the earliest non-rejected `MENTIONED` evidence from a Jira or Confluence source (`jira-issue`, `jira-comment`, `jira-desc-change`, `confluence-version`). Until at least one internal mention exists there is **no** arguable clock: an SBOM that already listed the component plus a public KEV date must not start it by themselves.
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

### 2.3 Forge modules (names and keys verified against the Dec 2026 docs and in M0; see 2.7)
| Module | Purpose |
|---|---|
| `jira:globalPage` | Main app (Custom UI via `resource`; only one per app): list of cases, two clocks, gap, case detail with timeline, packet |
| `jira:issuePanel` | Shows the CVE evidence found on the current issue, with a link to the case |
| `trigger` | Events `avi:jira:created:issue`, `avi:jira:updated:issue`, `avi:jira:commented:issue` (created **and edited** comments), `avi:confluence:created:page`, `avi:confluence:updated:page` → extract queue. Measured delivery: 0.6–1.6 s |
| `consumer` + queue | `extract` (one item) and `backfill` (batched scan with a cursor). `function:` form; set `timeoutSeconds` (up to 900) on the consumer function |
| `scheduledTrigger` | Daily refresh of KEV (and EUVD if built) into storage; plus a `fiveMinute` catch-up poll (max one `fiveMinute` trigger, max 5 triggers per app) |
| `rovo:agent` + `action` | "When did we first know about CVE-X?", "Explain the gap", "Draft the early warning" |
| `webtrigger` | **Spikes and dev only.** Remove before submission. |

The app is installed into **both Jira and Confluence** on the same site via `app.compatibility` (Jira `required: true`, Confluence `required: false`; install Jira first, then `forge install --product confluence`). See https://developer.atlassian.com/platform/forge/build-an-app-compatible-with-confluence-and-jira/. Cross-product calls were verified in S2c (G-0.5b).

**Storage is shared across the two products (checked in G-0.5b).** Jira and Confluence are one installation, and records written by a Confluence-triggered function were readable from a Jira-triggered one and vice versa; a Jira-triggered function can also call Confluence as the app. The multi-product tutorial says app data is not shared between Atlassian apps, so this is re-verified on a clean site in G-6.2a. Page-updated events carry no body, only `content.id` and `content.version`; the handler fetches the body.

**Module notes:** `consumer` uses the `function:` form (the `resolver:` form is deprecated); the docs warn trigger delivery can take up to 3 minutes (measured 0.6–1.6 s, so design for the worst case, expect the best); `jira:issuePanel` needs an `icon`; `webtrigger` URLs are unauthenticated, so any spike returning data must check a secret.

### 2.4 Data model (Forge Key-Value Storage, `@forge/kvs`; decided in M0)
KVS is enough: keys are prefixed so `where('key', beginsWith(...))` lists them (`case:`, `evidence:<cveId>:`, `product:`, `cache:version:<pageId>:<n>:<id>`, `feed:`). Limits: value 240 KiB, key 500 characters, 25 operations per transaction. `kvs.get` is strongly consistent but `kvs.query` is eventually consistent and cursors are not stable, so a resolver that has just written must return what it wrote and not re-query. Custom entities (indexes, typed attributes) are not needed.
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
  observedAt: string;       // UTC ISO 8601 ending in Z, FROM SOURCE SYSTEM (normalised, see 2.5)
  precision: 'instant' | 'day'; // KEV dateAdded has no time of day: 'day' means "on or before this date"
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
- **CVE extraction (`cve.ts`, done in G-1.1):** `CVE-YYYY-NNNN` (4–7 digits) and `EUVD-YYYY-NNNN…`, case-insensitive, normalised to upper case. It uses lookarounds (not `\b`) so `report_CVE-2024-3094.pdf` matches while `CVE-2024-30940` is never read as `CVE-2024-3094`; look-alike hyphens (en dash, non-breaking hyphen, minus) are accepted. ADF is flattened to text (including link cards), storage format is flattened to text (code-macro CDATA included, entities decoded). It returns every occurrence with offsets into that plain text and a ≤ 240-character excerpt; `uniqueIds` de-duplicates.
- **Timestamps (`time.ts`: strict `isUtcIso`/`parseUtcIso` done in G-1.3, the adapters' normaliser comes in G-2.2a):** every adapter converts source times to UTC ISO strings ending in `Z`. Jira sends offsets without a colon (`2026-12-06T12:34:06.161-0500`), Confluence sends `…Z`, KEV sends a bare date (`2026-09-02`, precision `day`, counted from 00:00 UTC of that day and shown as approximate). Anything that fails to parse is rejected, never replaced by the current time.
- **Exploitation wording (`ladder.ts`):** a fixed, tested phrase list ("exploited in the wild", "actively exploited", "KEV", "ransomware campaign", ...) next to a CVE mention gives `EXPLOITED` with basis `inferred`. KEV or EUVD entries give `EXPLOITED` with basis `direct`, dated by the feed's date.
- **AFFECTS_PRODUCT:** an SBOM component (purl) matched by OSV to the CVE, dated by when that SBOM version first contained the component. OSV `querybatch` returns only advisory ids (GHSA/PYSEC/…), never CVE ids, and the same CVE appears under several ids: resolve each id with `GET /v1/vulns/{id}`, read `aliases`, and de-duplicate by CVE. Decision: the AFFECTS evidence keeps the SBOM version's real source timestamp, even if that is before anyone at the company knew about the CVE. That date cannot start the arguable clock on its own, because the clock is the `max` of that date, the first internal mention and the first exploitation signal (see Clocks). A Jira or Confluence mention inside a product's project or space that also names the component counts as `inferred`.
- **First version containing an ID (`firstVersion.ts`):** takes `listVersions()` and `contains(v)` as injected functions so it can be tested without Forge.
  - n ≤ 20: linear scan from the oldest version, stopping at the first hit (exact; about 100 ms per version).
  - n > 20: binary search assuming the mention stays once added, reported as "present continuously since vN" (basis `inferred`). It needs the newest version to contain the id, and it **misses an early mention that was later removed** (measured: true v2, reported v7), so the UI offers a "full scan" (linear) action.
  - The evidence time is that version's `createdAt` from the version list.
  - Cache `contains(pageId, version, cveId)` results in storage: versions never change, so a cached answer is permanent.
  - Bodies come from `GET /wiki/api/v2/pages/{id}?version=N&body-format=storage` (verified to return the historical body).
- **Clocks (`clocks.ts`):** pure function from (evidence[], case) to `{ arguableAt, startedAt, gapMs, deadlines: { ew24, notif72, final14? } }` for each clock, where `arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)` and is undefined while any of the three is missing (in particular while there is no internal mention). Evidence that a human has rejected is excluded. Evidence with `precision: 'day'` (KEV) counts from 00:00 UTC of that day, and a clock that depends on it is flagged approximate ("on or before").
- **Backfill scan (`src/scan/`, G-2.5):** a chain of queue events, one step each: `sbom` (SBOM page, OSV, first SBOM version per component), `jira` (one search page per event, cursor = `nextPageToken`), `confluence` (one search page per space and word, cursor), `finish` (KEV, cases). Async events API v2: consumer module with `queue:` and `function:`, handler reads `event.body`, the function has `timeoutSeconds: 900`, one push is at most 50 events. A failing step is re-pushed with `delayInSeconds: 60` and an `attempt` counter, and the scan is marked `failed` after 4 attempts; a single failing issue or page is recorded and skipped. Progress is stored at `scan:progress:<productKey>` for the UI to poll. **Case policy (decision, Dec 2026):** a case is opened only for a CVE with exploitation evidence (a KEV listing or exploited wording), because only an exploited vulnerability can trigger CRA Art. 14 reporting; mentions and "affects" items for other CVEs stay stored as evidence but do not make cases (every OSV advisory on an SBOM component would otherwise flood the list). Starting a scan and saving product settings need a Jira administrator (checked with `GET /rest/api/3/mypermissions?permissions=ADMINISTER` as the user).
- **Packet (`packet.ts`):** pure function from (case, evidence, product) to an ordered list of `{ label, value, help }`, plus an evidence appendix in Markdown. The field labels follow the CRA Art. 14 contents. The exact ENISA SRP form labels were **not** verified (optional spike G-0.8 skipped; the ENISA site refused automated reads): the packet uses the CRA Art. 14 wording and the UI says to check the labels against the live form.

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

### 2.7 Platform facts measured in M0 (details and numbers in `docs/spike-results.md`)
| Question | Answer |
|---|---|
| Find CVE ids in **Jira** | `POST /rest/api/3/search/jql` (the old `/search` is deprecated; page with `nextPageToken`). JQL text search is token-exact: a bare `CVE` finds nothing, **`text ~ "CVE*"` (trailing wildcard) finds every issue** with any CVE id, and `text ~ "\"CVE-2024-3094\""` finds one known id with no look-alike matches. Leading wildcards do not work. Index lag 5–7 s. Search covers current text only; removed description text needs the changelog. |
| Find CVE ids in **Confluence** | `GET /wiki/rest/api/search?cql=` with `space = "KEY" AND type = page AND text ~ "CVE"`, cursor-paged, then filter with `cve.ts` (Confluence splits ids at hyphens, so the bare word works; `CVE-2024*` does not). Finds ids in body, code macros and titles. Index lag 16–18 s. Pages only: footer and inline comments are separate content. The app user only sees pages it has permission for. |
| Page history | `GET /wiki/api/v2/pages/{id}/versions` and `…/{id}?version=N&body-format=storage` (historical body verified). The single-version endpoint has no body. Quick successive saves can return `409`; wait about 1.5 s and retry. |
| Live events | Jira comment → stored record in 2.9–3.9 s (6 runs); Confluence page update → 3.1–3.3 s (3 runs). Page events carry the page id, `version.number` and `version.when` but **no body**. At-least-once delivery, so upserts are idempotent. |
| Cross-product | One installation covers Jira and Confluence. A function triggered by a Jira event can call Confluence as the app, and the two share one KVS (re-verify on a clean site, G-6.2a). |
| Feeds | OSV `querybatch` 1.3 s and `vulns` 0.2 s; KEV 1.9 MB / 1811 entries downloads in about 0.2 s and parses in about 4 ms (peak ~130 MB of 512 MB). Snapshots in `data/snapshots/` (`npm run snapshots`). EUVD is **not verified**: only the public `/api/exploitedvulnerabilities` endpoint was seen to respond, with no docs, so it stays optional. |
| Runtime limits | UI / resolver calls 25 s; web triggers and actions 55 s; consumers and scheduled triggers up to 900 s (`timeoutSeconds`, default 55 s). Queue: 50 events and 200 KB per push, 500 events per minute, `delayInSeconds` ≤ 900. Function memory 512 MB is enough. **Consequence:** the "Scan now" button enqueues a backfill and the UI polls progress; scans never run inside a resolver call. |

### 2.8b Viewer permission filter (G-3.10, decisions Dec 2026)

Scans run as the app, so the store can hold evidence from sources a given viewer may not open. Everything sent to the UI goes through the filter; the clocks and ladder are computed from the FULL evidence first.
- **Who is checked:** everyone, admins too. A Jira admin is not automatically allowed to open every issue or page. Public feeds (KEV, OSV, EUVD) and human notes have no Jira/Confluence source and are never hidden.
- **Placeholder:** a hidden item keeps id, kind, source type, time, precision, basis and the accept/reject decision. It loses excerpt, actor, link, issue key, comment id, page id and the free-text reason. The UI shows "Restricted source", no link and no Accept/Reject.
- **A decisive item is hidden:** the clocks still count it (they are facts about the case, and its time is shown); the viewer is told it still counts. A rejected hidden item stays excluded.
- **Cannot assess what you cannot open:** `assess` is refused for a restricted item.
- **Packet:** built from the restricted evidence, so the appendix says "Restricted source" and fields that quote source text show as "needs your input". A person who can open the sources should build the packet that is filed.
- **Fail closed:** if the Jira or Confluence lookup fails, everything from that product is hidden (never shown).
- **Case list:** the list shows case id, product, highest rung and gap for everyone. These are aggregates and name no source. A viewer who can open none of the sources still learns that a case exists for that CVE and product.
- **Cost:** two parallel calls per case view (Jira and Confluence, 100 sources per call), well inside 25 s. A trashed or draft Confluence page does not come back from the lookup and is treated as hidden.
- **Not covered:** the Rovo agent (if built) must apply the same filter.

### 2.8 Final manifest permissions
**Classic scopes (minimum for the `[must]` goals):**
| Scope | Used for |
|---|---|
| `read:jira-work` | JQL search, issue text, comments, changelog, receiving Jira events; `asUser` access checks for the permission filter (G-3.10) |
| `search:confluence` | CQL search |
| `read:page:confluence` | page, version list and historical bodies |
| `storage:app` | Key-Value Storage |

**Conditional:** `read:confluence-content.summary` is needed only to *receive* `avi:confluence:*:page` events (G-4.2, `[nice]`; the spike already uses it). `read:space:confluence` is **not** requested: the setup screen takes space keys as text. The app writes nothing to Jira or Confluence, so no `write:*` scope is requested. Rovo needs no extra scope for our own agent.
**Egress (`permissions.external.fetch.backend`, object form `- address:`):** `api.osv.dev`, `www.cisa.gov`; add the EUVD host only if G-2.4 builds it.
Any change to scopes or egress is a major version: `forge deploy --approve MAJOR_VERSION_RULE`, then `forge install --upgrade` for both products.
**Remove at G-6.1:** the webtrigger module and function, `src/spikes/`, the `SPIKE_SECRET` variable, the FSSPIKE test project and space, and the `spike:` storage records.

---

## 3. The demo story (it determines what we build)

A fictional manufacturer, **"Brindlewarm Thermal"**, makes the **"Heatwise TH-200"** smart thermostat with a companion cloud backend. *(Any fictional name works, as long as it doesn't resemble a real company.)*

1. **Day A:** an engineer edits the Confluence page "Weekly security notes" and adds a line mentioning CVE-X. → `MENTIONED`
2. **Day B:** a Jira comment says "is this our version of <component>?", and the SBOM page lists that component. → `AFFECTS_PRODUCT`
3. CVE-X appears in CISA KEV (a real date). → `EXPLOITED`
4. **Day E:** a manager creates the CRA case in FirstSeen. → started clock.
5. **Result:** the dashboard shows **"Arguable clock started 3 days, 4 hours before yours. The 24h early-warning window closed on <date>."** One click opens the timeline, and every dot links to the real Jira or Confluence revision.
6. **Live moment in the video:** post a comment that mentions a new KEV CVE. The event reaches the app in about a second and a stored record exists in about 3–4 s (measured), so a new case can appear with its clocks already running within seconds. The docs allow up to 3 minutes, so keep the "Scan now" fallback and the option to cut the video.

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
| Jira/Confluence search tokenises "CVE-2024-1234" badly | Decided in S1: Jira `text ~ "CVE*"`, Confluence `text ~ "CVE"`, both followed by the local regex (2.7) |
| Forge timeouts on large scans | Queue consumers, small batches, cursor |
| Global page leaks restricted content (scans run `asApp`) | Show evidence only if the viewer can open the source, or restrict the page to an admin group (G-3.10) |
| Clock precision overstated (KEV `dateAdded` is a date, no time; it is public, not org-held, evidence) | Show day precision ("on or before") and label KEV/EUVD as public exploitation signals |
| Live demo slower than expected (docs: events up to 3 min; measured about 4 s; at-least-once delivery) | Idempotent upserts; "Scan now" fallback; cut in the video |
| App is not eligible for the Runs on Atlassian badge (checked with `forge eligibility`: "egressing data" and "webtrigger") | The webtrigger goes at G-6.1; the egress to OSV/KEV remains. Decide before G-6.1: keep live feeds, or ship snapshot-only (no egress) if the Devpost rules reward Runs on Atlassian |
| Quick consecutive saves return 409 | Retry after about 1.5 s (seed and spike scripts do) |
| Documentation says app storage is not shared across products, measurement says it is | Re-verify on a clean site (G-6.2a); if it fails, fall back to a second small store in the Confluence installation or Jira-side polling |
| Cross-product (Jira app reading Confluence) not permitted | Verified OK in S2c (asApp, one installation). Re-check on a clean site (G-6.2a) |
| Scope creep | Only goals in GOALS.md get built; new ideas are added there as `[nice]` first |

## 6. Bonus prizes (check against the official Devpost rules; Devpost returned 403 to the fetch tool, so read them in a browser)
Unofficial listings mention 2026 bonus prizes for Rovo/assignable agents, Atlassian MCP, Teamwork Graph and Marketplace-published apps. **Read the official rules on Devpost before starting M5** and decide whether the Rovo layer is worth the day.
