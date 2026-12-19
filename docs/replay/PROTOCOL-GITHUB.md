# Second replay: public GitHub issues (rules written before the dates were fetched, 19 Dec 2026)

**Question.** The same as the [first replay](PROTOCOL.md), on an independent source: when a library
vulnerability is listed as actively exploited, had the teams who use it already written the CVE down?

**Already seen before writing this:** the results of the first replay (Apache Jira). Nothing from GitHub.

## Which vulnerabilities
Every CISA KEV entry that meets all three:
1. `dateAdded` from 2024-01-01 to 2026-06-30;
2. listed within 60 days of the CVE's publication (cveawg.mitre.org);
3. GitHub's reviewed advisory database ties it to a package in npm, pip, Maven, Go, RubyGems, Composer,
   NuGet or Cargo: a library that other people ship.

## Mentions
GitHub issue search for the CVE id in title or body, issues only (no pull requests). Ids are confirmed
with the app's own `src/core/cve.ts`. Unit: one (CVE, repository) pair. First mention: the creation time of
the earliest matching issue in that repository.

**Downstream** means the repository's owner is not the owner of the package's source repository.

## Left out of the primary set
- issues opened by bot accounts;
- repositories whose full name matches `cve|poc|exploit|advisor|vuln|security|nuclei|feed|threat|intel`
  (catalogues about vulnerabilities, not teams shipping software);
- repositories that mention 5 or more different CVEs from the set (the same reason).

The same tables with nothing left out are reported alongside.

## Classes
As in the first replay: **before** (first mention earlier than the listing date, 00:00 UTC), **around**
(from then up to two days later), **late** (after that).

## What this cannot show
These are not CRA manufacturers and a mention is not legal awareness. Comments are not read, and text
added to an issue by a later edit is dated by the issue's creation, so some mentions may be earlier or
later than shown. Deleted and private issues are invisible. Pairs are not independent.
