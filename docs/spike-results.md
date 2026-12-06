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
