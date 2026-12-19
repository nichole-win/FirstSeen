# Replay results: public Apache Jira against CISA KEV

Rules were [written and pushed first](PROTOCOL.md) (commit `a17d97e`). Full tables: [TABLES.md](TABLES.md).

## The short version
In 57 cases where a project depended on someone else's component that was listed as exploited soon after
publication, the project's tracker first named the CVE **more than 24 hours after the listing in 36 (63%)**,
a median of 5 days after. Only 2 (4%) had named it beforehand.

**Read this before quoting it:** 52 of the 57 are one event, Log4Shell. This is mostly a picture of one very
loud week, not a rate for vulnerabilities in general.

## A check we added after seeing the numbers
Teams often write "upgrade log4j" before anyone types a CVE id. For 9 of the 34 late Log4Shell pairs, the
project had already opened an issue naming the library. Counting those as on time, **late falls from 36 to
27 of 57 (47%)**. This was not in the protocol, so both figures are given (`sensitivity.json`).

It also shows a limit of FirstSeen itself: it looks for CVE and EUVD ids, so a ticket that only says
"log4shell" is not picked up as a mention.

## The other direction
Across all 108 downstream pairs, including older vulnerabilities that were listed long after publication,
52 (48%) had written the CVE down **before** the listing, and 51 of those added nothing new on the day it
was listed or the day after. The evidence was already there and the tracker gave no new signal. That is the
case FirstSeen's daily watchdog exists for. These older entries inflate *before*, which is why they are not
the main result.

## What this does not show
These are open-source projects, not CRA manufacturers, and the CRA did not apply to most of these dates.
A mention is not legal awareness, and nobody here broke a rule. Mail lists, chat and GitHub are not seen.
The pairs are not independent.

## Reproduce
```
node scripts/replay/run.mjs
node scripts/replay/sensitivity.mjs
```
The data is live, so later runs can differ. `results.json` holds every pair from this run.
