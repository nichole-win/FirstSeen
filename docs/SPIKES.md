# Spikes (milestone M0 in GOALS.md)

Each spike below maps to one or two ~1h goals in `docs/GOALS.md` (G-0.2 … G-0.12). Do them in any order the dependencies allow.

**Rules for all spikes**
- Spike code is throwaway. Put it in `src/spikes/` and expose it through a **temporary `webtrigger`** module so it can be called with `curl` and return JSON. Remove both before submission.
- **Never guess a Forge API, module key, scope or REST endpoint.** Check the current docs on developer.atlassian.com (or `forge --help`, `forge lint`) first, and cite the doc URL in the results.
- Each goal is about **1h**; give a spike at most twice that. If it still doesn't pass, write down what failed, pick the fallback, and move on.
- Record every spike in `docs/spike-results.md`: **PASS / PARTIAL / FAIL**, what was tried, the numbers (latency, counts, index lag), the doc links, and the design change, if any, for `docs/SPEC.md`.
- Use `forge tunnel` for fast iteration. Run the final check of each spike on a **deployed** app.

---

## S1: Find CVE IDs in Jira and Confluence
**Setup:** create, via REST from the spike (or by hand), in a test project or space:
- issue A with `CVE-2024-3094` in the summary;
- issue B with it only in the description;
- issue C with it only in a comment;
- a Confluence page with it in the body.

**Try:**
1. Jira enhanced search (`/rest/api/3/search/jql`; check that this is the current endpoint) with `text ~ "\"CVE-2024-3094\""`, `text ~ "CVE-2024-3094"`, `comment ~ ...`.
2. Confluence CQL search with `text ~ "CVE-2024-3094"` and `siteSearch ~`.
3. Measure the **index lag**: how long after creation each item becomes findable.

**Pass:** all 4 items are found by some query within 5 minutes of creation, with no false positives from `CVE-2024-30940`-style IDs (or those are filterable by local regex).
**Fallback:** query for `CVE` (or recently updated items) and filter with the local regex, or rely on our own index built from triggers (S4) plus a paginated backfill.

## S2: Confluence page versions (and cross-product access)
**Setup:** one page with **8+ versions**; the CVE is added in version 4 and stays.

**Try:**
1. List versions (v2 API: `/wiki/api/v2/pages/{id}/versions`, to be verified) and get the number, createdAt and author for each.
2. Fetch the **body of a specific historical version** in storage format. Find the endpoint that actually works: v2 `?version=N&body-format=storage` vs v1 `/wiki/rest/api/content/{id}?version=N&expand=body.storage`.
3. Implement `firstVersion()` against it (linear + bisect) and check that it returns **v4** with v4's timestamp.
4. **Cross-product:** call Confluence from a function triggered in the Jira context (`requestConfluence`). Record whether the app must be installed in both products, and what the commands are.

**Pass:** v4 is found correctly; record ms per version fetch; cross-product works or the workaround is documented.
**Fallback:** if historical bodies are unavailable, use the version list plus diffs from `/history` or the page's comment/version message. Change the design to "first version where the page changed after the CVE's publication date" and mark it `inferred`.

## S3: External feeds from Forge
**Setup:** add egress in `manifest.yml` (`permissions.external.fetch.backend`; check the current syntax).

**Try, from a deployed function:**
1. **OSV:** `POST https://api.osv.dev/v1/querybatch` with 2–3 purls; `GET /v1/vulns/{id}`.
2. **CISA KEV JSON** (official feed URL from cisa.gov): download, parse, measure size and time against the Forge memory and time limits; look up `dateAdded` for a CVE.
3. **ENISA EUVD API:** find the current official endpoints (search by CVE, list exploited); record the rate limits and response shape.
4. **Pick CVE-X for the demo:** in KEV, resolvable in OSV via a purl that is plausible in a thermostat's companion backend or firmware SBOM, and ideally not Log4Shell. Propose 2–3 candidates with the reasons.
5. Find out what fields the **ENISA Single Reporting Platform** early warning and notification forms ask for (public guidance only), so `packet.ts` uses the right labels.

**Pass:** all three feeds work from deployed Forge within the time limits; a demo CVE has been chosen.
**Fallback:** if a feed fails, fetch it once from a laptop, trim it to the demo CVEs, and bundle it in `data/snapshots/`. Save trimmed snapshots **in any case** (they are required by SPEC §2.1.3).

## S4: Live trigger on a Jira comment (and a Confluence update)
**Try:**
1. A `trigger` on Jira issue commented (check the event name, e.g. `avi:jira:commented:issue`) → extract the CVE → write a record to storage → log it.
2. The same for a Confluence page update.
3. Also try handing work to an **async queue consumer** from the trigger.
4. Measure the time from posting the comment to the record in storage, five times.

**Pass:** Jira comment → stored record in < 60s every time.
**Fallback:** a scheduled trigger that polls recently updated items every few minutes, plus a "Scan now" button.

## S5: Backdated history (manual, about 30 min; Claude only writes the CSV)
Have Claude Code generate a small CSV (3 issues with `Created` dates 10–14 days ago, plus a comment carrying an old date) for **Jira Settings → System → External system import → CSV**. Import it and check whether the created and comment dates are kept.
**Pass:** dates are kept, which gives us more seeding options. **Fail:** we rely on real seeding from Dec 6.

---

## After the spikes (goal G-0.13)
Update `docs/SPEC.md` with every design change, set out the manifest scopes the app actually needs, and adjust the M1–M6 goals in `docs/GOALS.md` if the design changed.
