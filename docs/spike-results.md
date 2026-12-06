# Spike results

Site: development environment, installed in Jira and Confluence.

## Commands (multi-product install)
```
forge deploy -e development                      # add --approve MAJOR_VERSION_RULE when scopes/egress change
forge install --upgrade --site <site> --product jira -e development        # required product first
forge install --upgrade --site <site> --product confluence -e development
forge webtrigger list -e development --site <site> --product jira --non-interactive
curl -H "x-spike-secret: $SPIKE_SECRET" "<url>?spike=osv"                  # secret is in the gitignored .env
```
Changing egress or scopes is a **major version** upgrade. Both `install --upgrade` commands update the one shared installation.

## S3a: OSV from deployed Forge (G-0.6): PASS
Docs: https://google.github.io/osv.dev/api/ and https://developer.atlassian.com/platform/forge/manifest-reference/permissions/
- `POST /v1/querybatch` with 3 purls: 200 in 1291 ms. `GET /v1/vulns/{id}`: 200 in 180 ms.
- `starlette@0.40.0` matches GHSA-86qp-5c8j-p5mr (CVE-2026-48710); the fixed `starlette@1.0.1` does not.
- **Design notes for G-1.5 / G-2.4:** querybatch returns only ids (GHSA, PYSEC), never CVE ids, so each id needs a `/vulns` lookup to read `aliases`. The same CVE appears under several ids (starlette@0.40.0: 14 ids), so de-duplicate by CVE alias.
- Egress uses the `- address:` form; the plain-string form is reported deprecated by `forge lint`.

## S3b: CISA KEV inside Forge (G-0.7): PASS
Catalog: https://www.cisa.gov/known-exploited-vulnerabilities-catalog
- 1,909,400 bytes, 1811 entries (catalog 2026.12.03). Three runs: download 153-209 ms, parse 3-4 ms, RSS at most 128 MB of 512 MB.
- Snapshot: `data/snapshots/kev.json` (regenerate with `npm run snapshots`).
- `dateAdded` is a date with no time, so show it as day precision.

## REST endpoints checked against Atlassian's OpenAPI specs
Specs: https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json, https://dac-static.atlassian.com/cloud/confluence/openapi-v2.v3.json, https://dac-static.atlassian.com/cloud/confluence/swagger.v3.json
| Endpoint | Status | Classic / current scope |
|---|---|---|
| GET,POST `/rest/api/3/search/jql` (`nextPageToken`, `reconcileIssues`) | current | `read:jira-work` |
| GET `/rest/api/3/search` | **deprecated** | |
| GET `/rest/api/3/issue/{id}/comment`, `/changelog` | current | `read:jira-work` |
| GET `/wiki/api/v2/pages/{id}` (`version`, `body-format`) | current | `read:page:confluence` |
| GET `/wiki/api/v2/pages/{id}/versions` | current | `read:page:confluence` |
| GET `/wiki/rest/api/search?cql=` | current | `search:confluence` |
| GET `/wiki/rest/api/content/{id}` | **not in the v1 spec**: do not use | |

Whether the historical body really comes back is still to be proven live (G-0.4).

## S1a: Jira search for CVE ids (G-0.2): PASS
Docs: POST `/rest/api/3/search/jql` (https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/), scope `read:jira-work`. Run as the app (`asApp`) from the deployed spike against project FSSPIKE.
Four issues were created through the REST API (`npm run spike:s1a`): id in the summary only, in the description only, in a comment only, and a look-alike id with one more digit (`CVE-2024-30940`).

| Query | Summary | Description | Comment | Look-alike |
|---|---|---|---|---|
| `text ~ "\"CVE-2024-3094\""` | found | found | found | not returned |
| `text ~ "CVE-2024-3094"` (no inner quotes) | found | found | found | not returned |
| `summary` / `description` / `comment ~ "\"CVE-2024-3094\""` | only its own field | | | not returned |
| `text ~ "CVE"` (bare word) | **nothing** | | | |
| `text ~ "CVE*"` or `"CVE-2024*"` (trailing wildcard) | found | found | found | found |
| `text ~ "*3094"` (leading wildcard) | **nothing** | | | |

- **Index lag:** every placement was first returned by the first poll, **5 to 7 seconds** after creation (polling every 10 s, so the true lag is at most that). Comments are indexed as quickly as summaries.
- **Search is token-exact:** `CVE-2024-3094` is one token, so a look-alike with another digit is never a false positive. The "search for CVE and filter locally" fallback in SPEC section 5 does **not** work, but `CVE*` does.
- **Strategy for the backfill (G-2.2):** `text ~ "CVE*"` and `text ~ "EUVD*"`, then run `cve.ts` on every returned issue's summary, description and comments, which also removes any other words that start with "CVE". Use phrase search (`text ~ "\"CVE-...\""`) when looking up one known id. Page with `nextPageToken`.
- Search covers the Jira text fields only; description *history* (an id that was added and later removed) still needs the changelog (G-2.2b).

## S1b: Confluence CQL search for CVE ids (G-0.3): PASS
Docs: GET `/wiki/rest/api/search?cql=` (https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-search/), classic scope `search:confluence`. Run as the app (`asApp().requestConfluence`) from the deployed spike against space FSSPIKE. Cursor pagination (`_links.next`); `limit` set to 50.
Four pages created via the v2 API (`npm run spike:s1b`): id in the body, id only inside a code macro (how the SBOM is stored), id only in the title, and the look-alike `CVE-2024-30940`.

| Query (all with `space = "FSSPIKE" AND type = page AND`) | body | code macro | title | look-alike |
|---|---|---|---|---|
| `text ~ "\"CVE-2024-3094\""` and `text ~ "CVE-2024-3094"` and `siteSearch ~ ...` | found | found | found | not returned |
| `title ~ "\"CVE-2024-3094\""` | no | no | found | no |
| `text ~ "CVE"` (bare word) | found | found | found | **found** |
| `text ~ "CVE*"` | found | found | found | found |
| `text ~ "CVE-2024*"` | **nothing** | | | |

- **Index lag:** 16 to 18 seconds from creation until first returned (first poll that saw it; polling every 10 s). Slower than Jira (5-7 s). Text in a code macro is indexed like body text.
- **Tokenising differs from Jira:** Confluence splits the id at hyphens, so the bare word `CVE` finds every page that mentions any CVE. A phrase query still demands the adjacent words, so the look-alike is not returned for the shorter id.
- **Strategy for the backfill (G-2.3a):** CQL `space = "<key>" AND type = page AND text ~ "CVE"` (and `"EUVD"`), paged with the cursor, then run `cve.ts` on each returned page's current body (removes pages that only contain the word "CVE"). Use the phrase query to look up one known id. Do not rely on `CVE-2024*`.
- **Scope of search:** pages only here. Footer/inline comments are separate content (`type = comment`) and are not covered; add only if the demo needs them.
- **Permissions note:** the app user could see the space and its pages without extra setup. On a customer site, pages the app user cannot view will not be found, so the product-setup screen (G-2.6) should say which spaces to grant.
- **Side result for G-0.5b:** the webtrigger URL is the same for the Jira and Confluence installs (there is one installation ID for both products), and a function that is not tied to a product module called `requestConfluence` successfully. The question that remains for G-0.5b is the same call from inside a Jira *module* (resolver or trigger).

## S2a: Confluence page versions and old bodies (G-0.4): PASS
Docs: Confluence Cloud REST API v2 (https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-version/ and `api-group-page`), classic scope `read:page:confluence`, run as the app from the deployed spike. Two pages with 8 versions each were built in FSSPIKE (`npm run spike:s2`): *continuous* (id added in v4, stays) and *flapping* (id in v3-v4, removed in v5-v6, back in v7-v8).

- **List versions:** `GET /wiki/api/v2/pages/{id}/versions?limit=100` returns `number, createdAt, authorId, message, minorEdit` per version, 8 results in 112-318 ms, no next page. Cursor paging (`_links.next`) is needed past the limit.
- **Old body:** `GET /wiki/api/v2/pages/{id}?version=N&body-format=storage` returns the body **of that version**: `body.storage.value`, with `version.number` equal to N. Verified, not assumed: for *continuous* the id is absent from v1-v3 and present from v4; for *flapping* it appears in v3-v4, vanishes in v5-v6 and returns in v7-v8.
- **Cost:** 75-220 ms per version fetch (typically about 100 ms), so a linear scan of 20 versions takes about 2 s, well inside the 55 s webtrigger/resolver limit, and the 900 s consumer limit leaves room for large pages.
- **Single-version endpoint** `GET /pages/{id}/versions/{n}` returns **no body** (keys: number, authorId, message, createdAt, minorEdit, collaborators, prevVersion, nextVersion). Do not use it for content.
- **Timestamps:** use the version's `createdAt` from the list as the evidence time (`observedAt`), which is source-system time (CLAUDE.md rule 3).
- **Gotcha:** two quick edits in a row can return `409 CONFLICT` ("unexpected row count") while the previous save is still being committed. Waiting about 1.5 s and retrying the same version number fixed it. The seed and spike scripts now retry; the real adapter must too if it ever writes.
- **Design effect:** the SPEC fallback (diffs from `/history`) is not needed. The flapping page is the fixture to replay in G-1.4 and G-0.5a: bisect can report v4-or-later where the true first mention was v3.

## S2b: first version containing an id, on real pages (G-0.5a): PASS
Run from the deployed app (`?spike=confluence-first-version&page=ID`, `npm run spike:s2b`). Both strategies from SPEC 2.5 were run on four pages; "contains" uses the real `extractFromStorage` from `src/core/cve.ts` (G-1.1) on each old body. Code: `src/spikes/firstVersion.ts` (throwaway; the permanent, tested version is G-1.4).

| Page (versions) | Truth | Linear (version / fetches / time) | Bisect | Bisect correct? |
|---|---|---|---|---|
| continuous (8): id from v4 on | v4 | v4 / 4 / 639 ms | v4 / 4 / 701 ms | yes |
| flapping (8): v3-v4, gone v5-v6, back v7-v8 | v3 | v3 / 3 / 237 ms | v3 / 4 / 370 ms | yes (by luck of where it probes) |
| earlybird (8): v2-v3, gone v4-v6, back v7-v8 | v2 | v2 / 2 / 160 ms | **v7** / 4 / 368 ms | **no**: reports "present continuously since v7" |
| long (24): id from v13 on | v13 | v13 / 13 / 1147 ms | v13 / 6 / 578 ms | yes |

- **PASS:** the required case (8 versions, id added in v4) returns v4, and the version's `createdAt` (2026-12-06T17:15:57.615Z) is available as the evidence time.
- **Linear stops at the first hit**, so its cost is the position of the first mention, not the page length: about 90-100 ms per version. Worst case on 24 versions is about 2.2 s; even 200 versions is about 20 s, fine for a background consumer (up to 900 s) but too slow for a 55 s UI call, so scanning must stay in the backfill job.
- **Bisect saves fetches only when the mention is late in a long history** (6 vs 13 on 24 versions).
- **Bisect's weakness is real, not theoretical** (earlybird): an early mention that was later removed is invisible to it. Keep the SPEC wording: report it as "present continuously since vN", basis `inferred`, and offer "full scan" (linear) on demand. A newest version without the id makes bisect impossible, so fall back to a full scan.
- **Recommendation for G-1.4 / G-2.3b:** linear when n <= 20 (exact); bisect with the caveat label above when n > 20, and a "full scan" action. Cache `contains(pageId, version, id)` so a rescan costs nothing for versions already read (versions are immutable).

## S4a: live trigger on a Jira comment (G-0.10): PASS
Trigger `avi:jira:commented:issue` (scope `read:jira-work`) -> function writes a record with Forge Key-Value Storage (`@forge/kvs`, scope `storage:app`) and logs. Docs: https://developer.atlassian.com/platform/forge/events-reference/jira/ . Test: `npm run spike:s4`, comments posted by the manager account on FSSPIKE-5; "record after" is measured from just before posting until a poll of the deployed `records` spike sees the record (polled every 2 s plus about 0.7 s call time).

| Run | Posted to record visible | Event delivered to handler |
|---|---|---|
| 1-5 | 3.9, 3.2, 3.7, 2.9, 3.2 s | 1.6, 0.6, 0.7, 0.7, 0.7 s |
| 6 (after the Confluence runs) | 3.1 s | 0.8 s |

- **Pass bar was < 60 s every time: met with a large margin** (max 3.9 s). The documented "up to 3 minutes" delivery warning did not show up in 6 runs, but it is still the documented worst case, so the "Scan now" fallback and the idempotent upsert stay.
- Payload carries the full `comment` (id, `created`, `updated`, body), `issue`, `selfGenerated`, `atlassianId`. **Jira timestamps use `+hhmm` offsets without a colon** (`2026-12-06T12:34:06.161-0500`). `Date.parse` handles that, but adapters must normalise to UTC ISO strings.

## S4b (part): live trigger on a Confluence page update
Trigger `avi:confluence:updated:page` (scope `read:confluence-content.summary`), https://developer.atlassian.com/platform/forge/events-reference/confluence/ . Three page edits by the engineer account: record visible after 3.3, 3.1 and 3.2 s.
- Payload keys: `atlassianId, eventCreatedDate, suppressNotifications, updateTrigger, content, eventType, selfGenerated, permissions, context`. `content` has `id, type, status, title, space, history, version, metadata` with `version.number` and `version.when` (the source timestamp, e.g. `2026-12-06T17:34:02.926Z`). **No page body**: the handler must fetch it (v2 pages API, scope `read:page:confluence`).

## S2c: cross-product access (G-0.5b): PASS, and it overturns an earlier assumption
1. **A function run for a Jira event can call Confluence as the app.** `asApp().requestConfluence(route\`/wiki/api/v2/pages?limit=1\`)` returned 200 in all 6 Jira-trigger runs (needs `read:page:confluence` only; `GET /spaces` would also need `read:space:confluence`, which `forge lint` flagged).
2. **Storage is shared between the two products of this installation.** The first Confluence-triggered handler saw the 5 Jira-written records (`{"jira":5}`) and the last Jira-triggered handler saw the 3 Confluence-written ones (`{"confluence":3,"jira":5}`).
   - This contradicts what I wrote in the spec review ("storage is per product"), which came from the multi-product tutorial's sentence that app data is not shared between Atlassian apps. In this setup the app has **one installation ID covering both products** (`forge install list` shows one row with two products), and the data is shared. The tutorial's statement presumably concerns separate installations.
   - **Caveat:** the documentation still says otherwise, so re-verify on the clean site in G-6.2a before relying on it for the judge's install.
3. One installation means one webtrigger URL works for both products.
- **Design effect:** a Confluence page-updated trigger can write straight into the same store the Jira global page reads (G-4.2 is viable and fast); the polling workaround proposed in G-0.11 is no longer needed, though a periodic catch-up poll is still a sensible safety net because delivery is at-least-once and can lag.
