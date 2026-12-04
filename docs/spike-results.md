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
