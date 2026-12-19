# Replay protocol (written before the dates were fetched, 19 Dec 2026)

**Question.** When a vulnerability is listed as actively exploited, where is a team's own tracker? Had it
already written the CVE down, or did it only do so more than a day later?

**Already seen before writing this:** counts only (how many public Apache Jira issues mention each
Apache-related CVE, and in which projects). No issue dates, comment dates or timing results.

## Data
- CISA KEV catalogue: every entry whose `vendorProject` is `Apache`.
- `issues.apache.org/jira`, anonymous REST search: issues whose text contains the CVE id.
- `cveawg.mitre.org`: the date each CVE was published.

## Unit
One (CVE, Jira project) pair with at least one mention. The project that maintains the vulnerable
component is **upstream**; every other project is **downstream**, the closer match for a manufacturer
that ships someone else's component.

## First mention
The earliest of: the issue's creation (id in the summary or description from the start), the change that
first added the id to the summary or description, or the creation of the first comment containing it.
Ids are found with the app's own `src/core/cve.ts`. Bot comments count: they are text the team held.

## Classes (D = KEV `dateAdded`, a date with no time of day)
- **before**: first mention earlier than D 00:00 UTC
- **around**: from D up to D+2 00:00 UTC (could be within 24 h of the listing)
- **late**: from D+2 00:00 UTC (certainly more than 24 h after the listing)
- **silent** (a subset of *before*): no new mention anywhere in the project from D up to D+2

## Primary result
Downstream pairs, for CVEs added to KEV **within 60 days of publication**. Older entries were often added
long after exploitation was known (and in bulk when KEV began), which would inflate *before*.
Secondary, reported alongside: all downstream pairs, and upstream pairs.

## What this cannot show
These projects are not manufacturers under the CRA, and the CRA did not apply to most of these dates.
A mention is not legal awareness. A KEV listing is not the first exploitation. A mention that was later
removed, or that lives outside Jira (mail lists, chat, GitHub), is not seen. A comment edited later to add
the id is dated by its creation. Pairs are not independent: one Log4j event produces many of them.
