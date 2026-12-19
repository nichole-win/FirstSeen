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
is published in `precision-apache.json` and `precision-github.json` so anyone can disagree line by line.

## Reported
Right flags out of flagged; misses among the candidates. No change to the rule before the numbers are
written. If the rule is changed afterwards, both the old and new numbers are reported, and the new ones are
marked as tuned on this sample.

## What this cannot show
Apache developers are not a manufacturer's security team, and their wording may differ. The word list for
missed candidates cannot find misses that use none of those words.

## Amendment 1 (added after the Apache run, before any GitHub sentence was collected)
The Apache run gave 282 sentences and **0 flags**, so it says nothing about how often a flag is right.
A second source is added, judged by the same question and drawn the same way:

- **GitHub issues** (public): for each CVE in `github.json` `selected`, the first 100 results of the search
  `"<CVE id>" is:issue in:title,body`, sorted by GitHub's default relevance; titles and bodies split into
  sentences the same way. Sentences with an email address or an `@` mention are dropped.

The Apache result is reported as it is.

## First result (rule unchanged)
GitHub: 1,238 sentences, 127 flagged, 156 missed candidates. Of 60 flagged, **59** were right (17 say so in
words, 42 only cite the KEV listing). Of 60 candidates, **41** did state real use: the rule missed them.

## Amendment 2 (written after the first result, before the rule was changed)
The rule will be extended using **only the 120 sentences already judged**. It is then tested on sentences
nobody has read: the GitHub sentences outside those samples. Two numbers will be reported: how many of up to
40 randomly drawn **newly flagged** unread sentences are right, and how many of up to 40 randomly drawn
unread missed candidates still state real use. Same question, same judge, same seed.
