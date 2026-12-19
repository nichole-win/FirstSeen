# How well the wording rule reads real text

Rules, written before each step: [PROTOCOL-PRECISION.md](PROTOCOL-PRECISION.md). Run 19 Dec 2026.
**The judge was an AI (Claude) that also helped build the app, not a person.** Every sentence and verdict is in
[precision-apache.json](precision-apache.json), [precision-github.json](precision-github.json) and
[precision-holdout.json](precision-holdout.json).

| Test | Result |
|---|---|
| Apache Jira, 282 sentences naming a listed flaw | **0 flagged.** None of the 19 sentences that talk about attacks states real use |
| GitHub, first sample, rule as it was: flags that are right | **59 of 60** (17 say so in words, 42 only cite the KEV listing) |
| GitHub, first sample, rule as it was: unflagged attack-talk that does state real use | **41 of 60** (missed) |
| Unread sentences after the fix: new flags that are right | **21 of 22** (all there were) |
| Unread sentences after the fix: unflagged attack-talk that does state real use | **18 of 40** (still missed) |

## What the run changed
The old rule did not recognise wording such as "hackers are actively exploiting", "exploited within 10 hours"
or "was compromised". It was extended using only the first sample, then tested on sentences nobody had read.

Very roughly, counting only sentences that use attack words, the share of real statements the rule catches went
from about 55% to about 80%. Treat that as an estimate: it scales small samples up.

## Limits
- It **still misses** wording such as "attackers used", "exploit attempts", "exploiting CVE-…" after "by", and
  "had compromised releases". A person reads the evidence; FirstSeen does not replace that.
- One wrong new flag: "All tool versions are pinned to prevent supply chain attacks".
- Most flags only cite the government list, which FirstSeen also checks directly.
- GitHub issues are often written by bots and copy the same headlines. They are not a manufacturer's tracker.
