# Rule accuracy protocol (written before any sentence was collected, 19 Dec 2026)

**Question.** When FirstSeen's wording rule (`findExploitationSignals` in `src/core/ladder.ts`) says a
sentence means "this CVE is being exploited", how often is that right? And which sentences does it miss?

**Already known when writing this:** the rule itself (the author wrote it). No sentence from this data had
been read for this purpose.

## Data
Public Apache Jira (`issues.apache.org/jira`, anonymous): descriptions, summaries and comments of issues
that mention a CVE listed in CISA KEV with `vendorProject` `Apache`. Each text is split into sentences; a
sentence is kept if it contains such a CVE id. Identical sentences are counted once (bots repeat text).

## Two samples, drawn with a fixed random seed
- **Flagged:** up to 60 sentences the rule flags.
- **Missed candidates:** up to 60 sentences it does not flag but that contain one of: exploit, attack,
  in the wild, KEV, ransomware, compromis.

## Judging
One question per sentence: **does it state that this CVE has been, or is being, used by someone against
real systems?** Yes or no. Saying an exploit exists or is possible, a question, a denial, advice to patch,
or a severity rating are all **no**. If the sentence alone does not settle it: **no**.

**The judge is an AI (Claude), not a person, and it also helped build the app.** Every sentence and verdict
is published in `precision.json` so anyone can disagree line by line.

## Reported
Right flags out of flagged; misses among the candidates. No change to the rule before the numbers are
written. If the rule is changed afterwards, both the old and new numbers are reported, and the new ones are
marked as tuned on this sample.

## What this cannot show
Apache developers are not a manufacturer's security team, and their wording may differ. The word list for
missed candidates cannot find misses that use none of those words.
