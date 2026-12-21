# FirstSeen: goal backlog

There are no dates. Work on goals whenever you like, as many or as few at a time as you want. **Each goal takes about 1 hour** and ends with something you can check.

**How to use this file**
- Go roughly top to bottom. A goal can start once the goals in its `needs` list are done.
- `[must]` goals make up the minimum winning app. `[nice]` goals get cut first if time runs short (cut from the bottom up).
- When a goal is done, tick it `[x]`, add a one-line note (what changed, anything surprising), and commit.
- If a goal turns out bigger than about 1h, split it here into G-x.a / G-x.b before continuing.

**Only two things depend on the calendar**
1. **Deadline:** 22 Dec 2026, 21:00 Berlin (12:00 PT). Aim to finish M6 (shipping) by the 21st.
2. **Demo history needs real days to pass.** Do the 10-minute chore **C1** on as many different days as you can, starting as soon as G-0.9b is done (G-0.9a/b can run right after G-0.1b, before the other spikes). Working harder can't speed this up, so start it early.

---

## Recurring chore
- [ ] **C1 · Seed a day** (10 min, as often as possible on separate days): run `npm run seed:day`. It makes the next scripted edits on the demo site (Confluence page edits, Jira comments) from `scripts/seed/story.json`. Log the date in `docs/DEMO.md`.

---

## M0 · Spikes: prove the risky parts (details in docs/SPIKES.md)
- [x] **G-0.1a** `[must]` Restructure the scaffold to match SPEC §2.6 (manifest, folders, deps, TS + vitest), add a temporary webtrigger, install into Jira. *Done:* `forge deploy` works and the webtrigger returns `{ok:true}` via curl.
  - *Note:* rovo template removed, `compatibility` (Jira required, Confluence optional) added, deployed to dev + installed in Jira; curl → `{"ok":true}` 200. Gotcha: Forge's ts-loader uses our tsconfig, so `noEmit` must not be set there (only in `npm run typecheck`). Deploy says the app is not Runs-on-Atlassian eligible: check `forge eligibility` later.
- [x] **G-0.1b** `[must]` Install into Confluence too (multi-product `compatibility`), create the test project and space. *Done:* app listed in both products; test project + space exist. *needs 0.1a*
  - *Note:* App installed in Jira (required) and Confluence. Project and space FSDEMO created via `npm run seed:setup` (idempotent); separate FSSPIKE project and space for spike content so the demo stays clean. Both accounts verified able to create issues and comments. Gotcha: API tokens must be unscoped (scoped tokens give 401 on the site URL).
- [x] **G-0.2** `[must]` S1a: find a CVE ID in the Jira summary, description and comment via search. Measure index lag. *needs 0.1*
  - *Note:* PASS: all three placements found 5-7 s after creation by `text ~ "\"CVE-...\""`; look-alike id never a false positive. Bare `CVE` finds nothing but `CVE*` finds everything, which becomes the backfill query. Details in docs/spike-results.md.
- [x] **G-0.3** `[must]` S1b: find a CVE ID in a Confluence page via CQL. Decide the search strategy. *needs 0.1*
  - *Note:* PASS: found in body, code macro and title in 16-18 s; look-alike not returned. Bare word `text ~ "CVE"` works here (unlike Jira), so backfill = `text ~ "CVE"` + local regex. Details in docs/spike-results.md.
- [x] **G-0.4** `[must]` S2a: list a page's versions and fetch the body of an old version. *needs 0.1*
  - *Note:* PASS: v2 `GET /pages/{id}?version=N&body-format=storage` really returns the historical body (checked on a continuous and a flapping page); ~100 ms per fetch; the single-version endpoint has no body. Retry on 409 when saving quickly. Details in docs/spike-results.md.
- [x] **G-0.5a** `[must]` S2b: run firstVersion against a real 8-version page and get v4. *needs 0.4*
  - *Note:* PASS: v4 found on the 8-version page (also v3 on a flapping page, v13 on 24 versions). Bisect gets the early-mention-then-removed page wrong (v7 instead of v2) so it must carry the "present continuously since" label. Linear stops at the first hit (~100 ms/version). Details in docs/spike-results.md.
- [x] **G-0.5b** `[must]` S2c: from a Jira-context function, call `requestConfluence`; confirm storage is per product (Confluence-install data not readable from Jira). **Blocker for the Confluence design.** *needs 0.1b*
  - *Note:* PASS: a Jira-event function calls Confluence as the app (200 x6) and the two products share one storage (corrects my earlier claim); the docs say otherwise, so re-verify on a clean site in G-6.2a. Details in docs/spike-results.md.
- [x] **G-0.6** `[must]` S3a: call OSV querybatch and vulns from deployed Forge. *needs 0.1*
  - *Note:* PASS from deployed Forge (querybatch 1.3 s, vulns 180 ms). querybatch returns no CVE ids, so resolve aliases. Spikes now need the `x-spike-secret` header.
- [x] **G-0.7** `[must]` S3b: download and parse the CISA KEV feed inside Forge limits. Save a trimmed snapshot. *needs 0.1*
  - *Note:* PASS from deployed Forge (1.9 MB, 1811 entries, download ~200 ms, parse ~4 ms, RSS ≤128 MB). Snapshots in `data/snapshots/` via `npm run snapshots` (KEV + OSV).
- [ ] **G-0.8** `[nice]` S3c: call the EUVD API and save a snapshot. Collect the ENISA SRP form field names. *needs 0.1*
  - *After M0:* *Skipped.* Skipped by decision (Dec 2026). EUVD stays unverified and optional; ENISA SRP field names are not verified, so G-1.6 uses CRA Art. 14 wording.
- [x] **G-0.9a** `[must]` Choose demo CVE-X (in KEV + matched by OSV via purl; a provisional pick from the KEV/OSV websites is fine so seeding can start early) and write `scripts/seed/story.json`. *needs 0.1b*
  - *Note:* CVE-X = CVE-2026-48710 (Starlette, KEV 2026-09-02, OSV matches pkg:pypi/starlette@0.40.0, not 1.0.1). 8-day story in `scripts/seed/story.json`. Ticked before 0.1b finished because the story does not depend on the project keys.
- [x] **G-0.9b** `[must]` Seed script (`npm run seed:day`, REST + API tokens for **two** accounts so edits have different actors, idempotent steps) + first run, so C1 can start. *needs 0.9a*
  - *Note:* Day 1 of 8 ran on 2026-12-06 (logged in docs/DEMO.md). Seed state lives in the gitignored `scripts/seed/state.json`. Run `npm run seed:day` once per real day.
  - *Note:* Script written and unit tested (`--dry-run` works). NOT done: the first real run needs API tokens, project key and space key in `.env`.
- [x] **G-0.10** `[must]` S4a: Jira comment trigger → record in storage in < 60s. *needs 0.1*
  - *Note:* PASS: Jira comment -> stored record in 2.9-3.9 s (6 runs, event delivery 0.6-1.6 s). Confluence page-updated trigger also works (3.1-3.3 s) but its payload has no body. Timestamps from Jira use `+hhmm` offsets: normalise.
- [ ] **G-0.11** `[nice]` S4b: queue consumer (hand the extract work from a trigger to a `consumer`). The Confluence page-updated trigger itself already works (see G-0.10 and spike-results); keep a scheduled catch-up poll as a safety net. *needs 0.10*
  - *After M0:* *Skipped.* Skipped by decision. The Confluence page-updated trigger already works (G-0.10); the queue consumer is exercised for real in G-2.5.
- [ ] **G-0.12** `[nice]` S5: test whether a CSV import keeps backdated Created dates (manual; Claude writes the CSV).
  - *After M0:* *Skipped.* Skipped by decision. Demo history comes from real seeding only.
- [x] **G-0.13** `[must]` Fold the spike results into SPEC.md, finalise scopes, and adjust the goals below if the design changed.
  - *Note:* All M0 findings are folded into SPEC (2.3, 2.4, 2.5, new 2.7 platform facts and 2.8 final permissions, 3, 5). Final scopes: `read:jira-work`, `search:confluence`, `read:page:confluence`, `storage:app` (+ `read:confluence-content.summary` only for G-4.2); egress `api.osv.dev`, `www.cisa.gov`. Goals below were adjusted where results changed the design.

## M1 · Core logic (pure TS, tests first; no Forge needed)
- [x] **G-1.1** `[must]` `cve.ts`: extract IDs + excerpts from plain text, ADF and storage format. *Done:* tests green.
  - *Note:* `src/core/cve.ts`, 24 tests. Uses lookarounds instead of `\b` (so `report_CVE-2024-3094.pdf` matches while `CVE-2024-30940` is not read as `-3094`), accepts look-alike hyphens, and offsets refer to the extracted plain text. Link URLs in ADF cards are searched; `href` attributes in Confluence markup are not.
- [x] **G-1.2** `[must]` `ladder.ts`: evidence kinds + exploitation-wording rules. *Done:* tests green.
  - *Note:* `src/core/types.ts` (Evidence and friends) and `src/core/ladder.ts`: fixed phrase list with negation/hedging/question rules, `evidenceFromText` (MENTIONED direct + EXPLOITED inferred), `exploitedFromFeed` (KEV day precision at 00:00 UTC), `evidenceId` (readable composite, not a hash), `ladderStatus`. 65 tests incl. the seeded story (only the day 7 note reads as exploitation). Assumptions to revisit: the ASSESSED rung = a human accepted both an AFFECTS and an EXPLOITED item; one clause naming several CVEs credits all of them (a human reviews inferred evidence); AFFECTS evidence is built in G-1.5.
- [x] **G-1.3** `[must]` `clocks.ts`: arguable vs started clock, gap, +24h/+72h/final deadlines, rejected evidence excluded. `arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)` (decision, Dec 2026). *Done:* tests incl. edge cases.
  - *After M0:* `Evidence.precision` is `'instant' | 'day'`: day-precision evidence (KEV) counts from 00:00 UTC of that day and the clock is flagged approximate. Test the same-day edge case. **Clock rule:** `arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)`; `firstInternalMentionAt` = earliest non-rejected `MENTIONED` evidence whose source is `jira-issue`, `jira-comment`, `jira-desc-change` or `confluence-version`; `arguableAt` is undefined while any of the three is missing. Required tests: pre-existing SBOM + old KEV date but **no** internal mention gives no arguable clock; the same data plus one Jira mention gives `arguableAt` = that mention's time; a rejected mention is ignored; a mention that is the *latest* of the three still decides the result.
  - *Note:* `src/core/clocks.ts`: `computeClocks(evidence, case)` returns `{ arguable?, started?, gapMs?, missing, decidedBy?, firsts }` with 24 h / 72 h deadlines for both clocks and one shared 14-day final deadline. The four required tests pass. `approximate` is true when any day-precision item could reach past the decisive time. Also new: `src/core/time.ts` (`isUtcIso`, `parseUtcIso`), which rejects what `Date.parse` silently fixes (Feb 31, 24:00); found while testing. 49 new tests.
- [x] **G-1.4** `[must]` `firstVersion.ts`: linear + bisect + verify, with injected fetchers. *Done:* tests incl. the "removed then re-added" case.
  - *After M0:* Linear scan stops at the first hit; bisect needs the newest version to contain the id and returns "present continuously since vN". Use the real fixture patterns from the spike pages: `FFFTTTTT` (v4), `FFTTFFTT` (v3), `FTTFFFTT` (linear v2, bisect wrongly v7: assert this and the label), 24 versions `F×12 T×12` (v13), newest version lacking the id (bisect refuses). Cache hits must avoid refetching.
  - *Note:* `src/core/firstVersion.ts`: `findFirstVersion({versions, contains, cache?}, {strategy, linearLimit})`. Linear up to 20 versions (basis `direct`), bisect above (basis `inferred`, label "present continuously since vN"), refuses when the newest version lacks the id, and falls back to a full scan when a one-fetch probe of the oldest version contradicts the "stays once added" assumption. Cache hits skip fetching; version times must be UTC ISO. All the real spike patterns tested (15 tests).
- [x] **G-1.5** `[must]` `sbomMatch.ts`: CycloneDX components → purls → OSV results → AFFECTS evidence. *Done:* tests with a fixture SBOM.
  - *After M0:* OSV `querybatch` returns advisory ids only (GHSA, PYSEC…): resolve each id with `/v1/vulns/{id}`, read `aliases`, map to CVE and de-duplicate. Fixture: the saved `data/snapshots/osv.json` (starlette 0.40.0 matches CVE-2026-48710 via GHSA-86qp-5c8j-p5mr and PYSEC-2026-161; 1.0.1 does not).
  - *Note:* `src/core/sbomMatch.ts`: `parseCycloneDx` (finds the JSON inside page text; nested components; reports skipped components), `sbomContainsPurl` (the `contains` for G-1.4), `buildOsvQueries`/`parseOsvBatch` (flags paged results as incomplete), `matchSbom` (alias lookup injected; one match per CVE+purl; unresolved ids listed, never guessed), `affectsEvidence` (direct, dated by the SBOM version). Tested against the seeded SBOM page and `data/snapshots/osv.json` (CVE-2026-48710 found once on starlette 0.40.0). The caller (G-2.3/2.4) does the HTTP and the alias lookups.
- [x] **G-1.6** `[must]` `packet.ts`: ordered packet fields + Markdown evidence appendix. *Done:* snapshot test.
  - *Note:* `src/core/packet.ts`: `buildPacket(input)` gives 16 ordered fields (early warning, notification, final report; what only a person can supply is empty and flagged `needsInput`), a Markdown appendix (oldest first, every item linked, rejected items shown but marked excluded, untrusted text escaped by `escapeMarkdown`), the clocks and a note to compare labels with the live ENISA form. Reviewed snapshot in `test/core/__snapshots__/packet-appendix.md`. `DISCLAIMER` now lives here (preview.ts imports it). M1 is complete.

## M2 · Data in (adapters, storage, scanning)
- [x] **G-2.1** `[must]` Store layer: Evidence / Case / Product with stable ids + upsert. *needs 0.13*
  - *Note:* `src/store/`: `KvStore` interface, `forgeKv` (@forge/kvs, `WhereConditions.beginsWith`, cursor paging), `memoryKv` for tests, and `store.ts` (evidence/case/product upserts; a rescan keeps a person's assessment; key parts validated). Types `Case`, `Product`, `FeedSnapshot` added to core/types.ts. `list` is eventually consistent, `get` is not. Tested in memory only; the real kvs is exercised in G-2.5.
- [x] **G-2.2a** `[must]` Jira adapter: search + issue text (ADF) → normalised mentions. *needs 2.1, 1.1*
  - *After M0:* Query `project in (…) AND text ~ "CVE*"` (and `"EUVD*"`) with `POST /rest/api/3/search/jql`, paged by `nextPageToken`; confirm each hit with `cve.ts` on the returned text. `src/core/time.ts` already has the strict checks (`isUtcIso`, `parseUtcIso`, done in G-1.3); add the adapters' normaliser there: convert Jira `+hhmm` offsets to UTC ISO, reject unparseable input, never fall back to the current time. Tests first.
  - *Note:* `src/adapters/jira.ts` (+ `forgeJira.ts`, the thin Forge client): JQL `project in (…) AND (text ~ "CVE*" OR text ~ "EUVD*")`, paged by `nextPageToken`, every hit confirmed by `cve.ts`. `normalizeSourceTime` added to time.ts (Jira `+hhmm`, Confluence `Z`; strict). Response shapes for comment/changelog/search checked against the live demo site (read-only).
- [x] **G-2.2b** `[must]` Jira adapter: comments + description changelog → normalised mentions. *needs 2.2a*
  - *After M0:* Comments: `GET /rest/api/3/issue/{key}/comment`; changelog: `GET /rest/api/3/issue/{key}/changelog` for description history. Both under `read:jira-work`. Comment `created` is the evidence time (normalised to UTC).
  - *Note:* Summary and description are dated from their changelog history (original text vs each edit; only NEW ids or new exploitation wording create evidence); comments by `created`, and an edited comment is `inferred` (Jira keeps no comment history). Paged calls. 19 tests. The `route` query-string form in forgeJira.ts is untested until deploy.
- [x] **G-2.3a** `[must]` Confluence adapter: CQL search + version list. *needs 2.1*
  - *After M0:* Query `space in (…) AND type = page AND text ~ "CVE"` with `GET /wiki/rest/api/search`, cursor-paged, then confirm with `cve.ts` on the page body. Comments are not covered (pages only).
  - *Note:* `src/adapters/confluence.ts` + `forgeConfluence.ts`: one CQL per space and word (`text ~ "CVE"`, `"EUVD"`, the verified forms), cursor from `_links.next`, version list followed through paging. Search finds pages by CURRENT text only, so an id removed from a page's latest version is not discovered by search.
- [x] **G-2.3b** `[must]` Confluence adapter: firstVersion wiring + `contains` cache → dated mentions. *needs 2.3a, 1.4*
  - *After M0:* Version list via `GET /wiki/api/v2/pages/{id}/versions` (follow `_links.next`); historical bodies via `…/pages/{id}?version=N&body-format=storage`; evidence time = the version's `createdAt`. Scan inside the consumer (≤ 900 s), never in a resolver (25 s limit).
  - *Note:* `evidenceFromPage`: per-version facts (ids + exploitation wording) cached forever under `cache:version:<pageId>:<n>`; `findFirstVersion` picks the first version per fact (exact up to 20 versions, quick search above, flagged `inferred` with a note); evidence built from the chosen versions with real excerpts. 14 tests incl. removed-then-re-added and a second scan that fetches no old versions for facts. The historical-body URL and viewpage link are from the spikes/standard Confluence URLs, not re-run live yet.
- [x] **G-2.4** `[must]` Feeds adapter: OSV/KEV(/EUVD) with snapshot fallback + `source: live|snapshot`. *needs 1.5*
  - *After M0:* KEV `dateAdded` is a bare date: store it with `precision: 'day'`. EUVD is optional and unverified: build it only if time allows, and add its host to egress then. Reuse the `scripts/snapshots.mjs` output as the fallback fixtures.
  - *Note:* `src/adapters/feeds.ts` (+ `forgeFeeds.ts`: Forge fetch and the bundled `data/snapshots`): `loadKev` and `queryOsv` try live first and fall back to the snapshot with `source: 'snapshot'`, an `asOf` date and a reason; a malformed or empty live answer counts as a failure (never "nothing exploited"); snapshot answers list purls they do not cover. KEV evidence is direct, day precision. EUVD not built (optional, unverified, no egress added). JSON snapshot import by the Forge bundler is untested until deploy.
- [x] **G-2.5** `[must]` Backfill queue job: batched and resumable with a cursor. *Done:* one call scans the demo site and stores evidence. *needs 2.2–2.4*
  - *After M0:* The consumer function needs `timeoutSeconds` (up to 900); one push carries at most 50 events and 200 KB. Progress is written to KVS so the UI can poll (resolvers time out at 25 s).
  - *Note:* `src/scan/scanner.ts` (steps sbom, jira, confluence, finish; resumable by cursor; progress at `scan:progress:<key>`; retries a failing step 4 times with a 60 s delay, skips a single bad issue/page) and `src/scan/consumer.ts` (async events v2: `consumer` module with `queue:` + `function:`, `event.body`, `timeoutSeconds: 900`, verified in the docs and `@forge/events` types). In-memory end-to-end test over a fake site shaped like the demo story: evidence from Jira, Confluence, SBOM and KEV, clocks as intended, idempotent rescan, assessment survives. Case policy: only CVEs with exploitation evidence (see SPEC 2.5). NOT run against the real site yet (deploy held).
- [x] **G-2.6** `[must]` Product setup: map product → Jira projects + SBOM location (stored config). *needs 2.1*
  - *After M0:* Space keys are typed by the admin (no `read:space:confluence` scope); show a hint that the app user can only find pages it has permission to view.
  - *Note:* `src/core/product.ts` (validation, plain-language errors, space hint) and `src/resolvers/handlers.ts` (`getProducts`, `saveProduct`, `startScan`, `getScanProgress`); saving settings and starting a scan need a Jira admin (`mypermissions` as the user, untested live). Only an SBOM on a Confluence page is supported (attachment/issue refused with a message). There is no setup screen yet: the UI part belongs to G-3.x.
- [ ] **G-2.7** `[nice]` Scheduled daily feed refresh. *needs 2.4*

## M3 · UI (Custom UI, jira:globalPage)
- [x] **G-3.1a** `[must]` Custom UI shell (`jira:globalPage`) + resolver wired to the real `ladder.ts` and `clocks.ts`, using the Brindlewarm Thermal / CVE-2026-48710 fixture, with a "Preview fixture data" badge. Read-only: case list, two-clock hero, evidence ladder. *needs 1.3*
  - *Note:* Custom UI (Vite + React + TS in `static/ui`, built to `static/ui/build` by `npm run build:ui`), resolver `src/resolvers/` (`getCases`, `getCase`) over a fixture that goes through the real `ladder.ts`/`clocks.ts` (gap 3d 4h). Deployed to development (v7, no new scopes, so no upgrade needed). Not yet looked at in a browser by the developer. CSP: inline styles are blocked, so only CSS classes are used.
- [x] **G-3.1b** `[must]` Swap the fixture in the resolver for live Forge Storage (case list from storage, clocks computed from stored evidence); remove the preview badge. *needs 2.5, 3.1a*
  - *Note:* Resolvers read live storage (`src/resolvers/cases.ts`: `loadCases`, `loadDetail`, clocks/ladder computed from stored evidence; just-written items are passed as overrides because listing is eventually consistent). Fixture removed from the app (preview.ts is now a test fixture). New resolvers: `assess` (accepted/rejected/clear + optional reason), `startAwareness`, `setCorrectiveDate`, `getPacket`; all writes need a Jira admin. KEV evidence now carries the catalogue name + description. Correction: the packet has 16 fields, not 18.
- [x] **G-3.2** `[must]` Two-clock header for a case: started vs arguable, gap banner, deadlines. *needs 3.1a, 1.3*
  - *Note:* Case hero: gap banner ("evidence suggests … before the started clock", approximate when a date-only source decides), started and arguable cards with 24 h / 72 h / final deadlines, **Start awareness clock** button (admin; idempotent), editable corrective-measure date (14-day deadline), KEV/OSV provenance tags (live green, snapshot amber). Not looked at in a browser by me.
- [x] **G-3.3** `[must]` Evidence timeline: dots by rung, each linking to the exact Jira item or Confluence version. *needs 3.1a*
  - *Note:* Evidence ladder with a link per item to the exact Jira issue/comment (`?focusedCommentId=`) or Confluence page version via `router.open`; KEV items show the catalogue name + description; date-only evidence reads "on or before".
- [x] **G-3.4** `[must]` Assess: accept/reject evidence with a reason; clocks recompute. *needs 3.2, 3.3*
  - *Note:* Inline Accept / Reject with optional reason, plus Undo; persisted to storage, and the answer carries the recomputed clocks and ladder (tested in handlers.test.ts incl. the ASSESSED rung).
- [x] **G-3.5** `[must]` "Confirm awareness" (starts the started clock) + "Scan now" button + scan progress. *needs 3.2*
  - *After M0:* "Scan now" must enqueue the backfill and return immediately; the UI polls the progress record.
  - *Note:* Setup & scan tab: product form (key, name, version, Jira projects, Confluence spaces with the permission hint, SBOM page id), Save, **Scan now** with 2 s polling of `getScanProgress` (phase, counts, feeds, problems, notes) and a switch to Cases when done. Empty states for no product / no case.
- [x] **G-3.6a** `[must]` Packet view: ordered fields with copy buttons. *needs 1.6, 3.2*
  - *Note:* CRA packet tab: the 16 ordered fields by stage, `needsInput` fields flagged amber with their help text, a copy button per field (clipboard API with a textarea fallback for the iframe).
- [x] **G-3.6b** `[must]` Evidence appendix: Markdown view + download. *needs 3.6a*
  - *Note:* Appendix: **Copy Markdown appendix**, Show/Hide view and Download .md. Download inside Jira's iframe is untested; Copy is the reliable path.
- [x] **G-3.7** `[must]` Empty, loading and error states + snapshot badge + legal disclaimer + day-precision labels ("on or before") for date-only evidence such as KEV.
  - *Note:* Loading, error (with Retry), empty states; disclaimer in the footer; snapshot/live tags; day-precision labels. Locale-independent date formatting (Node and browsers disagree on "Sep"/"Sept"). (G-3.10 later added the viewer permission filter.)
- [x] **G-3.10** `[must]` Viewer permission filter: evidence read via `asApp` is only shown if the viewing user can open the source (or the page is limited to an admin group). *needs 3.3*
  - *Note:* `src/core/visibility.ts` (pure, tested) swaps evidence from a source the viewer cannot open for a placeholder; `src/resolvers/forgeVisibility.ts` asks Jira (`POST /search/jql` with `key in (...)`) and Confluence (`GET /wiki/api/v2/pages?id=...`) AS THE VIEWER, in batches of 100, two calls for a normal case, no new scopes. Applied in getCase, assess, startAwareness, setCorrectiveDate and getPacket. Edge cases: see SPEC 2.8b.
- [ ] **G-3.8** `[nice]` Visual polish pass (frontend-design): make the gap banner the hero.
- [ ] **G-3.9** `[nice]` Timeline "replay" animation for the video.

## M4 · Live
- [x] **G-4.1** `[must]` Jira comment/issue triggers → extract → upsert → new case appears. *needs 0.10, 2.5*
  - *After M0:* Trigger payloads: Jira comment events carry the full comment and fire on edits too (idempotent upsert); `selfGenerated` is false for user actions. Measured: record stored in about 3–4 s.
  - *Done note:* `src/scan/live.ts` (pure, 13 tests) + `src/scan/liveJira.ts` (trigger `live-jira` on `avi:jira:created:issue`, `updated:issue`, `commented:issue`). It re-reads the ONE issue (`getIssue` + comments + changelog), upserts evidence, adds KEV for the CVEs found, and opens or refreshes a case for any CVE with exploitation evidence. No new scopes. Live: comment on FSDEMO-2 at 23:14:25Z, handler log 23:14:29Z, new case CVE-2030-0001 visible after reload (throwaway test id; the case cannot be removed in the app). Not covered: SBOM "affects" evidence (scan / G-4.2), deleted issues' old evidence stays, an edit that removes a CVE does not delete evidence. Spike trigger `spike-jira-comment` still deployed (removed in G-6.1).
- [ ] **G-4.2** `[nice]` Confluence page-updated trigger. *needs 0.11*
  - *After M0:* Verified in G-0.10: the page-updated event arrives in about 3 s, needs `read:confluence-content.summary`, carries `content.id` and `version.number`/`version.when` but no body (fetch it). Storage is shared with the Jira side. Keep a `fiveMinute` catch-up poll.
- [ ] **G-4.3** `[nice]` `jira:issuePanel` showing the CVE evidence on the current issue.

## M5 · Extras (bonus prizes; check the Devpost rules first)
- [ ] **G-5.1** `[nice]` Rovo agent + action "when did we first know about CVE-X?"
- [ ] **G-5.2** `[nice]` Actions "explain the gap" + "draft early warning" (from stored data only).

## M7 · Level up (UX audit, 11 Dec 2026)
Decided after clicking through the live app. Skipped on purpose: the live Confluence trigger (G-4.2) and the Rovo agent (G-5.x). Audit labels are in brackets. Wave 2 replaces G-3.8, and G-7.9 replaces G-4.3. Keep the CSP rule (no inline styles; size SVG with attributes), real stored data only, and "evidence suggests / arguable" wording.

### Wave 1 · Demo readiness
- [ ] **G-7.1** `[must]` (A2) Second story with a real multi-day gap: seed CVE-2025-55182 on 11 Dec, press **Start awareness clock** on or after 14 Dec. *Done:* the case shows a gap of 3 days or more.
  - *Note:* Seeded 11 Dec (story day 9, branch `chore/a2-second-story`); arguable clock 11 Dec 2026 04:54 UTC. CVE checked live in KEV and OSV. **Do not press Start before 14 Dec**: it cannot be undone in the app.
- [x] **G-7.2** `[must]` (A1) Copy and packet bugs from the audit. *Done:* tests green, none of the five bugs left.
  - *Note:* Fixed all five; header and packet now share `src/core/duration.ts`. Deployed to development (v8.1.0, no new scopes); the exploitation note and the gap text were checked live, the other three by tests or code.

### Wave 2 · UI redesign
- [x] **G-7.3a** `[must]` (B3) Master-detail layout: wider page, case list left, case right. *Done:* switching cases needs no scrolling; still usable when narrow.
  - *Note:* Two-column master-detail (list left, case right, sticky list), stacks under 900 px.
- [x] **G-7.3b** `[must]` (B3) Case tabs Timeline / Evidence / Packet and a compact header. *needs 7.3a*
  - *Note:* Compact header, tabs Timeline / Evidence / Packet.
- [x] **G-7.4a** `[must]` (B1) Hero: large gap number and a deadline bar for each 24 h / 72 h / final deadline (Passed / Due soon / Open; "Passed", never "Overdue", until 7.11 records submissions). State is computed in `src/core` with an injected `now` (display only, never evidence). *needs 7.3b*
  - *Note:* `src/core/deadlines.ts` (injected now, tested); bars show Passed / Due soon / Open, never Overdue.
- [x] **G-7.4b** `[must]` (B1) Summary strip of real counts (cases, passed deadlines, awaiting review) and state badges in the case list. *needs 7.4a*
  - *Note:* Summary strip of 4 real counts and a state badge per case; summaries now carry both clocks and `unreviewed`.
- [x] **G-7.5a** `[must]` (B2) Timeline layout as a pure, tested function: evidence positions, both clocks, gap span, clustering of equal times, day-precision items. *needs 7.3b*
  - *Note:* `src/core/timeline.ts`, tested, incl. stacking, day spans and pinning a months-old KEV date to the edge.
- [x] **G-7.5b** `[must]` (B2) SVG timeline: shaded gap, tooltips, click a dot to open its evidence. *needs 7.5a*
  - *Note:* SVG timeline with shaded gap, hover readout, click opens the evidence. Checked live.
- [x] **G-7.6a** `[must]` (B4) Readable source names (page title, issue key) in place of internal ids; hidden for restricted sources. *Done:* titles stored by the scan and live trigger, filtered by `visibility.ts`.
  - *Note:* `ref.title` stored by the Jira and Confluence scans (not in the evidence id), dropped for restricted sources. Needs a rescan to fill old data; SBOM items read "SBOM (Confluence)".
- [x] **G-7.6b** `[must]` (B4) Evidence cards: source icons, compact accept/reject, tooltips instead of repeated helper text, review progress bar. *needs 7.6a*
  - *Note:* Source icons, icon accept/reject/undo, tooltips for hints, review progress bar.
- [x] **G-7.7** `[nice]` (B5) Packet as a checklist: collapsible 24 h / 72 h / 14 d stages with "x of y ready"; help behind a toggle. *needs 7.3b*
  - *Note:* Collapsible stages with "x of y ready", help behind a toggle.
- [x] **G-7.8a** `[must]` (A3) Archive / restore a case (admin only, nothing deleted), so the CVE-2030-0001 test case can be hidden. A rescan must keep it archived.
  - *Note:* `setArchived` resolver (admin only); rescan keeps the flag (tested and checked live on CVE-2030-0001, which is left archived).
- [x] **G-7.8b** `[nice]` (A3) Case list filter: open / archived, and text search. *needs 7.8a*
  - *Note:* Open / Archived filter with counts and text search.

### Wave 3 · Standout features
- [x] **G-7.9a** `[must]` (C2) `jira:issuePanel`: resolver that finds the cases cited by this issue, through the viewer permission filter. Check module keys in the current docs.
  - *Note:* `getIssuePanel` resolver (tested): a case counts if the issue text names its CVE (read as the viewer) or stored evidence points at the issue; same viewer filter; archived left out. Module fields checked in the Forge docs; no new scopes.
- [x] **G-7.9b** `[must]` (C2) Panel UI: both clocks, gap, link to the case. *needs 7.9a, 7.4a*
  - *Note:* `IssuePanel.tsx` (same bundle, chosen by `moduleKey`): clocks, gap, deadline pills, link to the case via `router.navigate` module + path `/case/<id>` (read back with `view.createHistory`). Empty state is one line + link. Verify live after deploy.
- [x] **G-7.10** `[nice]` (C3) "Preview sample case" on the empty state: read-only multi-day fixture through the real core, labelled **Sample data** on every view, no writes. *needs 7.5b*
  - *Note:* `src/resolvers/sample.ts` builds a 3d 4h story with the real core (tested), in the browser, no writes; Sample data banner + badge on every view, links and write controls off. Button on the empty state, plus a small link under a non-empty case list (so it can be tried on a site that has cases).
- [x] **G-7.11a** `[nice]` (C1) "Mark as submitted" per stage: stored time and person, admin only, undoable.
  - *Note:* `setSubmitted` resolver stores `case.submissions[stage] = {at, by}`; admin only; undo removes it; a rescan keeps it (tested).
- [x] **G-7.11b** `[nice]` (C1) Deadline bars and packet show Submitted / Overdue. *needs 7.11a, 7.4a*
  - *Note:* Bars show Submitted (green) vs Passed / Due soon / Open; toggle on the arguable clock; packet stages and case list badge too. Kept "Passed", not "Overdue" (a legal judgement).

---

## M8 · Winning Sprint (12 Dec 2026)
Aim: Specialized Industries track plus the Best Agents, Best MCP App and Best Marketplace App prizes. Same rules as before: real stored data, "evidence suggests / arguable", CSP, no new scopes without explanation.

- [x] **G-8.1** `[must]` Read-only Rovo agent (`rovo:agent`) + four GET actions + `rovo:mcp` + `skill.md`. Actions: `list-open-cases`, `get-case-clocks` (CVE id, or `payload.context.jira.issueKey`), `get-cra-packet-readiness`, `check-cve-exposure`; viewer permissions always from the platform (`asUser`), never from arguments. *Done:* tests (incl. redaction and issue-key detection), lint clean, deployed to development, agent asked live on FSDEMO.
  - *Note:* `src/agent/actions.ts` (pure, tested) + `src/agent/forge.ts`; manifest has `app.rovo` (required for MCP). No new scopes. Forge CLI is 16.0.0 (needs >= 13.3.0). Deployed to development (v8.10.0, install already up to date). Checked live in Rovo: open cases answer, and the issue-key path on FSDEMO-2. Actions return ready-made `timing` and `gap` text so the agent never does date arithmetic. MCP external connection (admin toggle under Connected apps + Claude Code) not yet tried.
- [x] **G-8.2** `[must]` Confluence Content Byline (`confluence:contentBylineItem`): tracked CVE count + two-clock popover on matched pages (SBOM / security notes).
  - *Note:* `getPagePanel` resolver (tested; page text read as the viewer via `asUser`, or stored evidence pointing at the page); label from `dynamicProperties` (`FirstSeen: N CVEs`); popup reuses the issue panel UI (no Open link, the page lives in Jira). `viewportSize: large` (the linter rejects `xlarge`). No new scopes. Checked live on the SBOM page (2 CVEs, both clocks).
- [x] **G-8.3** `[must]` Daily KEV/OSV watchdog (`scheduledTrigger`, G-4.3); tamper-evident audit export (SHA-256 digest + `.json` download); live clock-shift toast on Accept/Reject; always-visible Sample Preview button.
  - *Note:* Watchdog: `src/scan/watchdog.ts` (pure, 8 tests: KEV newly-added transition, snapshot fallback, idempotency, per-product, rescan queue) + `watchdogTrigger.ts`, manifest `scheduledTrigger` `interval: day`; OSV is re-checked by queueing one rescan per product. Audit: `core/sha256.ts` (official vectors), `core/audit.ts` (canonical JSON, digest over timestamps, decisions, clocks, source links; excerpts excluded), stamped in the appendix and the `.json`; per viewer (restricted sources get opaque ids). Clock shift: `core/clockShift.ts` + banner; verified live (unchanged / lost / set, then undone). Preview sample button in the top nav, checked live. No new scopes; install already up to date. The daily run itself was not seen live yet.
- [x] **G-8.4** `[must]` Custom FirstSeen app icon; `README.md` (Mermaid architecture, legal stance); `PRIVACY.md` (Marketplace review); demo script in `docs/DEMO.md` (< 4 min).
  - *Note:* Icon: clock-in-shield. `static/ui/public/icon.svg` is used by the issue panel and byline; a 512 px logo (SVG + PNG) is in `docs/assets/` for the Developer Console and Marketplace listing, which must be uploaded by hand (no manifest key for an app-level icon was verified). `README.md`, `PRIVACY.md` and the `docs/DEMO.md` script are written. No manifest or scope change. Placeholders left: install link, contact email. G-6.3 still needs the repo made public; G-6.4 still needs the final data check (after 14 Dec).

---

- [x] **G-8.5** `[nice]` Browser sandbox on GitHub Pages: the real components on the sample case, no Forge needed. *Done:* tests, both builds, typecheck and `forge lint` green, Forge bundle byte-identical, checked in a browser.
  - *Note:* Separate Vite build (`npm run build:sandbox` -> `docs-site/`, gitignored); `@forge/bridge` is aliased to `static/ui/sandbox/bridge.ts` in that build only. Clicked through in headless Chrome with no errors. `pages.yml` skips while the repo is private and has never run; after going public set Settings -> Pages -> Source: GitHub Actions. The install link comes from the `INSTALL_URL` repository variable.

- [x] **G-8.6** `[must]` A judge's first minute: show the waiting time when no awareness clock is started (page and issue panel), sample first on an empty install, README judge steps for an install on their own site.
  - *Note:* `msSince` in `src/core/deadlines.ts` (tested). Checked live on CVE-2025-55182 (page and issue panel: 7d 19h). The empty-install screen was not seen live: it needs a clean site (G-6.2a).

- [x] **G-8.7** `[must]` Design pass: one full-width headline, level clock columns, the wait shaded up to now, and FirstSeen in the issue's right-hand column.
  - *Note:* `layoutTimeline` takes an injected `now` (tested); new `jira:issueContext` with a CVE-count label (no new scopes). Checked live on FSDEMO-3 and CVE-2025-55182.

## M9 · Proof and a moment to remember (19 Dec 2026)
- [x] **G-9.1** `[must]` Real-data replay: public Apache Jira against CISA KEV. *Done:* rules pushed before any date is fetched (`docs/replay/PROTOCOL.md`), script with tests, results and limits published as they come out, linked from the README.
  - *Note:* `scripts/replay/`. Primary set: 36 of 57 late (63%), 47% allowing for library-name tickets (post-hoc, labelled). 52 of 57 are Log4Shell.
- [x] **G-9.2** `[must]` Time machine: a slider over a case, so evidence appears, the arguable clock starts and the 24 h runs out. *Done:* computed by `src/core` (tested), works in the sandbox and the app.
  - *Note:* `src/core/replayAt.ts` (4 tests) reuses `computeClocks`. Checked in headless Chrome on the sandbox and live on development with CVE-2026-48710.
- [ ] **G-9.3** `[nice]` Check your own SBOM in the sandbox: a CycloneDX file matched against KEV in the browser, nothing uploaded. *Done:* feasibility checked first; drop it if the matching would not be honest.
- [x] **G-9.4** `[must]` Polish: readable timeline on a phone; the "Assessed" step no longer says "reached" over nothing.
  - *Note:* below 600 px the timeline is drawn at its real width; the Assessed step explains itself. Checked in headless Chrome at 390 and 1200 px.

- [x] **G-9.5** `[must]` Personal data report before sharing: weekly `privacy.reportPersonalData`, erase what it says (scope `report:personal-data`), correct PRIVACY.md. *Done:* tests, deployed, sharing turned on.
  - *Note:* `src/scan/personalData.ts` (tests). Deployed to development (9.0.0) and production (3.0.0). First run seen in development logs: reported=1, unnamed=5 (old names without an id removed; a rescan restores them with ids). Console app renamed to FirstSeen; sharing with anyone is on.

## M10 · Beat the field on the judge's path (19 Dec 2026)
- [x] **G-10.1** `[must]` First 30 seconds: a short introduction wherever the app or sandbox opens, a guided tour that ends on the replay, the biggest gap opened first, no empty "Assessed" row. *Done:* a stranger can say what the app does without scrolling; tour works on desktop and phone. *Note:* checked headless at 1280px and 390px; the in-Jira view is checked after the dev deploy.
- [x] **G-10.2** `[must]` One-click demo on the judge's own site: an admin picks a project and space, FirstSeen creates labelled demo issues and a parts-list page there and scans them. *Done:* scopes checked in the docs, tests, a real case appears on the dev site. *Note:* scopes checked against the API specs; a real case appeared on the dev site about 25 s after one press (project CLSD, space EO). Not yet tried on a clean site.
- [x] **G-10.3** `[must]` More proof: a second real-data test with rules pushed before fetching, and "check your own Jira export" in the sandbox (read in the browser, nothing uploaded). *Done:* results published as they come out, with limits. *Note:* GitHub replay, 547 pairs: 14% before listing, 12% within two days, 73% later (`docs/replay/RESULTS-GITHUB.md`); export check in the sandbox.
- [x] **G-10.4** `[must]` Design pass: less plain, same clarity. *Done:* before and after screenshots at desktop and phone width. *Note:* clocks colour-coded to the timeline, headline band, round deadline bars, segmented case tabs; screenshots checked headless.
- [x] **G-10.5** `[must]` `JUDGES.md`: a 3-minute path and every number linked to its proof. *Note:* linked from the README; its install step is true once M10 is merged and deployed to production.

## M11 · Found on the clean-site test
- [x] **G-10.6** `[must]` On a Jira-only install the demo card shows the Jira projects and says in plain words that Confluence is needed, not a raw 404. **Done:** test passes and the card is seen on `firstseen.atlassian.net` or in development.
  - *Note:* Fixed; test written first (457 pass). Card checked in a headless render with Confluence failing (desktop and phone). Seen live 19 Dec on the Jira-only site firstseen.atlassian.net (production 4.1.0).
- [x] **G-11.1** `[must]` The demo creates an ordinary work item, not an epic, on a project without a "Task" type. **Done:** test passes; the project's types checked on the live site.
  - *Note:* 19 Dec: on firstseen-dev the project "DEMO" has only Epic (level 1) and Story (level 0), Epic first. Now takes Task, else a level-0 type. Test written first.
- [x] **G-11.2** `[must]` README pictures and test counts match the current app. **Done:** screenshots retaken from the sandbox and looked at.
  - *Note:* 19 Dec: the four pictures predated the design pass (stretched progress bars). Retaken with the tour closed; counts now 458.

## M12 · Plain first and tested on real text (19 Dec 2026)
- [x] **G-12.1** `[must]` A newcomer sees the answer, two dates and one next step; deadlines and word meanings open on request. **Done:** next-step rules tested; checked at 1280 and 390 px.
  - *Note:* 19 Dec: `src/core/nextStep.ts` (5 tests). Sandbox first screen: 316 words and 14 buttons before, 271 and 10 after. Tour no longer opens by itself.
- [x] **G-12.2** `[must]` Run the app's own evidence rules over real public issue text and report how often they are right, with the sample published. **Done:** rules written before judging; results and limits in `docs/replay/`.
  - *Note:* 19 Dec: 59/60 flags right but common wording was missed; rule extended; 21/22 new flags right on unread text. `docs/replay/RESULTS-PRECISION.md`.

## M13 · The other screens, plain first (19 Dec 2026)
- [x] **G-13.1** `[must]` Proof asks two plain questions and the draft report shows one stage at a time, what a person must fill in first. **Done:** checked at 1100 and 390 px, and the administrator buttons seen.
  - *Note:* 19 Dec: decisions are worded buttons, mentions fold away, "Copy this report" added (test first). Draft screen height on the sample: 1033 px before, 730 after.
- [x] **G-13.2** `[must]` Setup leads with the next action and accepts a product name and a page address; the issue panel says in one sentence what happened. **Done:** tests pass; checked at 1100 and 390 px.
  - *Note:* 19 Dec: name makes the product ID (never reuses one), a pasted page address becomes the id, Scan now comes first. Setup height with a product: 1261 px before, 548 after. Form payload checked in a headless run.

- [x] **G-13.3** `[must]` A scan that is lost never leaves the product reading "scanning". **Done:** test passes; the stuck product in development can be scanned again.
  - *Note:* 19 Dec: found on development: the daily check's queue push was refused once (400, cause unknown) and the button stayed grey. Now marked failed, and silent scans are released after 20 minutes.

## M14 · Not a single scripted path (19 Dec 2026)
- [x] **G-14.1** `[must]` The one-click demo makes several real cases from real packages, some with a clock and some nobody has mentioned; the list shows running clocks first. **Done:** tests pass; checked through the real scanner and on the development site.
  - *Note:* 19 Dec: real scanner with live feeds: 5 cases (3 with a clock) in 9 s. On development the old demo page was updated by hand (the app never edits), and the new cases appear.
- [x] **G-14.2** `[must]` The browser sandbox shows several sample cases in different states. **Done:** checked at 1100 and 390 px.
  - *Note:* 19 Dec: three invented cases. Found on the way: an attacked flaw nobody had written about read "Nothing to do yet" (now "Raise this with your team"), and a later date-only item was labelled "Earlier than shown". Tests first for the step.
- [x] **G-14.3** `[must]` A large real parts list (several hundred components) scans correctly. **Done:** run through the real scanner; time and result written down.
  - *Note:* 19 Dec: 228 npm, Maven and PyPI components: 12 s, 149 feed requests, 11 cases, no errors or notes. Run locally with the live feeds, not inside Forge (where each step may take 900 s).
- [x] **G-14.4** `[must]` Rovo agent and MCP tools tried for real (needed for the two bonus categories). **Done:** each of the four actions answered once, or the failure written down.
  - *So far (19 Dec, development):* the Rovo agent answered one question using all four actions (6 open cases, both clocks, report readiness 5 of 6, exposure to CVE-2021-44228). Later the same day, with the tools switched on by an administrator, an outside MCP client (Claude Code) signed in and all four tools answered.

## M15 · Teamwork Graph bonus (19 Dec 2026)
- [x] **G-15.1** `[nice]` Case summaries (CVE id, product, clock times; no source text) go to Teamwork Graph once an administrator connects it. **Done:** tests and lint pass; connected on the development site and a case found in Atlassian search or Rovo. Merge only if that works.
  - *Note:* 19 Dec, development: connected by an administrator, 6 summaries accepted; Atlassian search then answered with both clock times for CVE-2025-29927 and its link opened the case.

## M16 · One story on the first screen (20 Dec 2026)
- [x] **G-16.1** `[must]` The number, the two dates and the timeline are one picture on the first screen; replaying it runs the number and shows the 24 hours running out; dark mode in the sandbox. **Done:** checked at 1280 and 390 px, light and dark, and with real cases on the development site.
  - *Note:* 20 Dec: sandbox at 1280 px (light and dark) and 390 px, no errors or overflow; on development, three real cases drawn and one replayed.
- [x] **G-16.2** `[must]` README and JUDGES say how FirstSeen differs from the CRA reporting apps that already exist, with claims that can be checked. **Done:** the listings were read and the wording claims no more than they show.
  - *Note:* two listings read on 20 Dec (CRA Clock for Jira, CRA Reporting Copilot); neither describes looking back through history.

## M17 · Ask, then show (20 Dec 2026)
- [x] **G-17.1** `[must]` The first screen is one question a newcomer can answer with a click; each case is one sentence, one picture and one next task; decided proof folds to one line; the list shows tasks instead of labels. **Done:** tests pass; checked at 1280 and 390 px, light and dark, and on the development site.
  - *Note:* 20 Dec: 506 tests; sandbox at 1280 px (light and dark) and 390 px with no errors or overflow; on development 11.2.0 the real cases, the task list and the opening question were seen.

## M18 · Told in time (20 Dec 2026)
- [x] **G-18.1** `[must]` FirstSeen opens one Jira issue with the 24-hour deadline when the evidence for a case lines up (an administrator turns it on), anyone can create it with one press, and a missed case shows what would have happened. **Done:** tests first; on the development site a comment leads to an issue without anyone pressing anything.
  - *Note:* 20 Dec, development 12.0.0: a comment naming CVE-2021-45046 led to CLSD-7, created by the app 5.5 s later with the due date set; no second issue. One new record per case, claimed before Jira is called.
- [x] **G-18.2** `[must]` Confluence changes are read as they happen: a changed parts list queues a scan, another page in a watched space is re-read (replaces G-4.2). **Done:** tests; a page edit on the development site shows up without a manual scan.
  - *Note:* 20 Dec, development 12.0.0: a new page led to issue CLSD-8 4.3 s later; saving the parts list queued a scan. New scope `read:confluence-content.summary` (only to receive page events).

## M19 · One picture people remember (20 Dec 2026)
- [x] **G-19.1** `[must]` A clock that overflows: one lap is the 24 hours, later time winds outwards in red. It answers the opening question, leads every case, runs with the replay, unwinds in "With FirstSeen watching", and appears small in the case list and on the Jira issue. **Done:** geometry tested first; checked at 1280 and 390 px, light and dark, and on the development site.
  - *Note:* 20 Dec: 553 tests; sandbox at 1280 px (light and dark) and 390 px with no errors or overflow; on development 12.3.0 real cases of 3 h 35 min and 9 days 5 h were seen, and the other ending. The small clock on a real Jira issue was not looked at on that site (a Jira survey covers issue pages).

## M20 · Proof you can follow with a finger (20 Dec 2026)
- [x] **G-20.1** `[must]` The proof is a chain of three questions that ends at the clock; each source looks like what it is, the words the rule read are marked, and "What if this is wrong?" shows the clock without it. The draft report reads as a report with its blanks marked. Colours follow the current Atlassian palette. **Done:** logic tested first; checked at 1280, 1000 and 390 px, light and dark, and with real cases on the development site.
  - *Note:* 20 Dec: 566 tests; the marks and the what-if run the same rule and clock code as the case, so they cannot disagree with it. Nothing is saved by a what-if. Colour values read from `@atlaskit/tokens` 13.0.4.

## M21 · A chart that tells the story (20 Dec 2026)
- [x] **G-21.1** `[must]` Each fact is a bar that starts when it was known and shows its source, date and words, so the 24 hours visibly start where all three overlap. A last row shows how long nobody said so, or the Jira issue FirstSeen opens. The replay stops at each moment with one sentence. **Done:** logic tested first; checked at 1280, 1000 and 390 px, light and dark, with a script that looks for clipped or overlapping text, and with real cases on the development site.
  - *Note:* 20 Dec: 579 tests. No new data is collected: the chart shows what each case already held.
- [x] **G-21.2** `[must]` An administrator can undo "Start awareness clock" (a mistaken press, or a rehearsal). The undo is never silent: the case lists who undid which start and when, and the audit file carries the list. **Done:** tested first (handler, permission, audit digest); start and undo checked on a demo case on the development site.
  - *Note:* 21 Dec: asked for by the developer to rehearse the video. Undo asks once more inline, with no browser dialog. A case without undos keeps the same audit digest as before.

## M22 · The app explains itself (21 Dec 2026)
- [x] **G-22.1** `[must]` A newcomer always sees the next step: a short "Get started" list (see the sample, try it on this site, turn on alerts, write one comment and watch FirstSeen open the issue). Each step ticks itself from what the site really holds, and the list goes away when it is done or closed. **Done:** step logic tested first; checked at 1280 and 390 px, light and dark, and on the development site.
  - *Note:* 21 Dec: 589 tests. The list shows on Cases and Setup, not over the sample. Step 4 names a CVE that only lacks a mention, so the comment itself starts its 24 hours and the issue opens (the comment claims no attack). On development 12.12.0, turning alerts off brought the list back at 3 of 4 and turning them on hid it again.
- [x] **G-22.2** `[must]` A plain user guide (`docs/USER-GUIDE.md`) for people with no security background, linked from the README and JUDGES.md, and `docs/DEMO.md` rewritten for the app as it is now (replaces G-6.4's script part). **Done:** every button named in the guide exists in the app with that label.
  - *Note:* 21 Dec: every bold button name in the guide was checked by script against the UI source. DEMO.md now follows the app as it is (opening question, replay, other ending, real case, proof, one comment that opens the issue, report, Rovo); the rehearsal uses Undo. G-6.4's demo-data check stays open.
- [x] **G-22.3** `[must]` An overview for a manager: one sentence that adds up the time between the evidence and "we know" across all open cases, four counts, and a wall of small clocks, worst first, each opening its case. **Done:** logic tested first; checked at 1280 and 390 px and on the development site.
  - *Note:* 21 Dec: asked for by the developer ("the boss page"). Archived cases are left out; the time stops when someone said "we know". Shown only once a case exists. Nothing new is stored.

## M6 · Ship (leave enough time for this)
- [x] **G-6.1** `[must]` Hardening: `forge lint` clean, no errors in `forge logs` during a full demo run, scopes minimal, spike code removed.
  - *Note:* Removed `src/spikes`, `test/spikes` (12 tests), `scripts/spikes`, the `spike:*` npm scripts, the webtrigger module and both spike triggers. Dropped scope `read:confluence-content.summary` (it was only for the cancelled G-4.2); the four remaining scopes are each used (read:jira-work, search:confluence, read:page:confluence, storage:app). That scope change made Forge ask for `--approve MAJOR_VERSION_RULE` (v8.0.0 on development, `install --upgrade` done for Jira; Confluence already current). `forge lint`: 0 errors, 0 warnings; the only line is that approval notice. Logs: 0 errors after load and live events. Kept on purpose: 4 operational `console` lines (counts and failure notes, no issue text). Still to do for production: the approval flag applies again on the first production deploy.
  - *After M0:* Also remove the webtrigger module and function, `src/spikes/`, the `SPIKE_SECRET` variable, FSSPIKE project/space and `spike:` KVS records. Decide the Runs on Atlassian trade-off (live feeds vs snapshot-only) using `forge eligibility` (currently ineligible because of egress and the webtrigger).
- [x] **G-6.2a** `[must]` Deploy to production + install on a **clean** site (Jira + Confluence). Also re-verify that storage is shared between Jira and Confluence on that site (see S2c in spike-results).
  - *Note:* 19 Dec, production 4.1.0 on the clean site firstseen-dev.atlassian.net (Jira Service Management + Confluence), install through the public link. Demo gave a real case in about 30 s; evidence, CRA packet, issue panel, Confluence byline (so storage is shared) and all 5 tour steps work. Not pressed: Start awareness clock. Found: on that site the demo issue was created as an epic-type item, not a task.
- [x] **G-6.2b** `[must]` Run through it as a judge would; fix blockers.
  - *21 Dec, production 5.0.0 on firstseen-dev:* public sandbox, case, chart, proof, What if, draft report, Confluence byline, Overview, Get started, sample, replay and the 3-step tour all work. Fixed: the sample opened squeezed into a 316 px column inside Jira (a later `.layout` rule beat `.layout-single`), "What if" said "0 min later" for a twin item seconds apart, and the Overview repeated the only case as "the longest". Not checked: the issue panel (a Jira onboarding survey covers issue pages until the developer answers it), Rovo, MCP. The demo on that site predates the six-package parts list, so it holds one case.
  - *21 Dec later, production 5.1.0:* the fixes are live. On firstseen-dev the demo parts list was brought up to the six packages the current demo creates, and one comment names CVE-2025-29927 and CVE-2021-44228 as the current demo does; the page edit and the comment were each read within seconds. Now 5 cases: 1 past 24 hours, 2 running, 2 that nobody wrote about (for Get started step 4). Issue panel checked. MCP tools enabled on that site. Left to the developer: the Teamwork Graph connector asks them to accept agreements; Rovo is not switched on for firstseen-dev (no Ask Rovo button), so Rovo is shown on the development site.
  - *21 Dec, final:* the developer connected the Teamwork Graph connector (admin shows CONNECTED; the production log shows 5 case summaries sent). Rovo checked as a judge would on the development site running the production code (12.16.0): the FirstSeen agent answered the README question with real cases, careful wording and the disclaimer. README now says Rovo needs a site with Rovo turned on.
  - *So far (19 Dec, firstseen-dev):* demo, evidence reject and undo, CRA packet, issue panel, Confluence byline, tour, manual save and scan (second scan made no duplicates): all work. Left: Start awareness clock (irreversible) and the Rovo / outside-MCP step.
- [x] **G-6.3** `[must]` README (setup, architecture diagram, legal stance) + make the repo public / share it.
  - *Note:* 19 Dec: README has setup, architecture diagram, legal stance and current pictures; the repo is public.
- [x] **G-6.4** `[must]` Final demo data check + video script in `docs/DEMO.md`.
  - *Note:* 21 Dec: firstseen-dev holds 5 cases with alerts off and no clock started (both kept for the camera); one-atlas holds the Heatwise case and the Rovo agent. `docs/DEMO.md` is an 8-scene script of about 3:40.
- [ ] **G-6.5a** `[must]` Record the video takes (< 5 min).
- [ ] **G-6.5b** `[must]` Edit + upload the video.
- [ ] **G-6.6a** `[must]` Devpost write-up + screenshots.
- [ ] **G-6.6b** `[must]` App ID, install link, category → **submit**.
