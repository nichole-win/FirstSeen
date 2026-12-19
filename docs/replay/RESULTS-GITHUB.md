# Second replay: results (public GitHub issues)

Rules, committed and pushed before any date was fetched: [PROTOCOL-GITHUB.md](PROTOCOL-GITHUB.md).
Tables as the script wrote them: [TABLES-GITHUB.md](TABLES-GITHUB.md). Every pair: [github.json](github.json).

## Result
19 of 577 catalogue entries in the window met the selection rules. In the primary set, **547 (vulnerability,
repository) pairs** across 17 vulnerabilities, the repository first named the CVE in an issue:

| When | Pairs |
|---|---|
| before CISA listed it | 78 (14%) |
| within two days of the listing | 67 (12%) |
| more than a day after | 402 (73%), median 76 days after |

## How to read it
- **About one repository in four had the id written down by two days after the listing.** For those, the
  question FirstSeen asks ("when did you first have this?") has an answer in their own tracker.
- **Most first mentions came much later.** A median of 76 days suggests many of these are ordinary upgrade
  or audit tickets, not a team first hearing of the problem. This test cannot tell the two apart.
- **It does not measure the gap itself.** Nobody on GitHub records when they "became aware", so there is no
  started clock to compare with. It only shows whether a written trace existed, and when.

## Things that weaken it (noted after the run; the rules were not changed)
- One vulnerability, CVE-2025-55182, hit GitHub's 1,000-result search limit. Results were read oldest first,
  so later repositories are missing for it, which **raises** the early share. Without it, *before* is 10% (33
  of 315).
- The catalogue filter is by name only, so some non-product repositories (for example a personal blog)
  remain in the primary set.
- Only 19 entries qualified, and a few of them produce most pairs.

## Beside the first replay
The [Apache Jira replay](RESULTS.md) found 63% late (47% after a check on tickets that named only the
library). This one finds 73% late. The sources, periods and rules differ, so the numbers should not be
combined, but both say the same thing: a team's tracker often names an exploited vulnerability long after
the public listing, and sometimes before it.
