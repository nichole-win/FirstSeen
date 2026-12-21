# FirstSeen user guide

For anyone, including people with no security or legal background. Ten minutes, start to finish.

> **Not legal advice.** FirstSeen shows evidence for a person to assess. It never says that anyone "was legally aware".

## What FirstSeen is for

Sometimes attackers start using a flaw in a part that your product contains. Since 11 September 2026 the
EU Cyber Resilience Act (CRA) says that, once you know about it, you have:

- **24 hours** to send an early warning,
- **72 hours** to send a fuller notification,
- **14 days** after a fix is available to send a final report.

The hard part is the moment you *knew*. Most teams start counting when someone says "we know". Often the
company's own Jira and Confluence held the evidence days earlier. **FirstSeen finds that earlier moment and
shows the gap.**

## The idea: three facts start the clock

| Fact | In plain words | Where FirstSeen finds it |
|---|---|---|
| **Written down** | Someone at your company mentioned the flaw's ID (a CVE number such as CVE-2021-44228) | Jira issues and comments, Confluence pages |
| **In our product** | Your product contains the broken part | The parts list (SBOM) on a Confluence page |
| **Being attacked** | A public list says attackers are using it | CISA's list of exploited flaws (KEV), OSV, the EU list (EUVD) |

The time when the **last** of the three appeared is when the 24 hours could arguably start. FirstSeen calls it
the *arguable* clock. The time when your team said "we know" is the *started* clock. The difference between them is the **gap**.

## Reading the clock

- **One full circle is 24 hours.**
- Everything after the first circle winds outwards **in red**. More red means later.
- The big number says how long it has been since the three facts were all there.

## Step by step

### 1. Open FirstSeen
In Jira, open **Apps → FirstSeen**. A **Get started** list across the top always shows your next step and
ticks itself off as you go. Close it with **×**; it waits under **Get started** at the top until all four steps are done.

### 2. See the sample (no setup, nothing stored)
On a new site FirstSeen opens on a made-up case, and **Preview sample** at the top right brings it back at any time.
1. It first asks you **When did the 24 hours start?** Pick a moment. The clock shows what each choice costs.
2. Press **Replay how it happened**. Each fact appears as a coloured bar on the day it was known, and the replay
   stops at each moment with one sentence. **Show all** jumps to the end.
3. Switch between **What happened** and **With FirstSeen watching** to see the other ending: FirstSeen opens a
   Jira issue in time and the clock stays inside its first circle.
4. **Show me around** gives a short guided tour. **← Exit preview** leaves the sample.

### 3. Put real data in (a Jira administrator)
Open **Setup & scan**. Pick one of two ways:

- **Quickest: the demo.** Choose a Jira project and a Confluence space and press **Create the demo**. FirstSeen
  creates one parts-list page, one issue and one comment there, all labelled "safe to delete", and scans them.
  After about a minute you have several real cases built from real, public flaws.
- **Your own product.** Give its name, its Jira project keys, its Confluence space keys and the address of the
  page with its parts list (CycloneDX). Then press **Save and scan**.

### 4. Turn on alerts (a Jira administrator)
In **Setup & scan**, under **Be told in time**, press **Turn on for** your project. From now on, when the three
facts line up for a new case, FirstSeen opens **one** Jira issue with the 24-hour deadline on it by itself.
Jira and Confluence changes are read as they happen; the public lists once a day. Cases already on the list
when you turn it on get no issue, so an old site is not flooded.

### 5. Watch it react
The **Get started** list suggests a flaw that is in your product and under attack but that nobody has
written about yet. It gives you a one-line comment to copy. Add it to any issue in the project it names and press
**I wrote it, check now**. Naming the flaw was the missing fact: within about a minute FirstSeen opens the Jira issue.

### 6. Work through a case
The list on the left shows each case with its **next task** and how much time is left, for example
*Check 2 proofs · overdue*, *Tell your team*, or *Send early warning*. Click a case to open it:

- **The clock and the chart** at the top, as in the sample, now with your real evidence.
- **Proof**: three questions (*Written down? In our product? Being attacked?*). Each answer shows its
  source, its date and the exact words FirstSeen read, marked. For each item:
  - **Yes, this is right** or **No, leave it out**, with a reason. A banner says how the clock moved.
    **Undo** puts it back.
  - **What if this is wrong?** shows the clock without that item. Nothing is saved.
- **Start awareness clock**: press it when your team officially says "we know". It records the time, and the
  gap between the two clocks appears. Made a mistake, or just practising? Open **All deadlines**, press **Undo**
  next to "Clock started", then **Yes, undo it**. The undo stays on record, with who and when.
- **Create Jira issue**: anyone can open the deadline issue by hand.
- **Archive** hides a case that does not concern you. It stays under **Archived**.

### For a manager: Overview
The **Overview** tab adds it all up: how long, in total, the evidence sat there before anyone said "we know",
how many cases went past 24 hours, and how many issues FirstSeen opened. Below that, every open case is a small
clock, worst first. Click one to open it.

### 7. Draft the report
Open **Draft report**. For each of the three reports, FirstSeen first shows what only a person can fill in,
then what the evidence already answers, with copy buttons. **Download .json** saves an audit file
with a SHA-256 fingerprint: anyone can check later that the file was not changed. (A fingerprint shows the
file is unchanged; it is not a signature.) FirstSeen does not send anything to the authorities: their
platform has no public way in.

### 8. Where else it shows up
- **On a Jira issue** that names a tracked flaw: a FirstSeen panel under **Apps** in the right-hand column
  shows both clocks.
- **On a Confluence page** that names one: **FirstSeen: N CVEs** appears under the title. Click it.
- **Rovo chat**: pick the FirstSeen agent and ask, for example, *"Which cases are overdue?"* It only reads; it
  never decides anything.
- **Claude and other MCP apps**: the same four read-only tools, once a site admin switches them on (see
  [skill.md](../skill.md)).

## Who can do what

| | Anyone who can open the app | Jira administrator |
|---|---|---|
| See cases, the clock, the chart, the sample | ✓ | ✓ |
| See evidence from issues and pages | Only those they can open; others show as a hidden placeholder that still counts | Same |
| Create the Jira issue for a case | ✓ | ✓ |
| Accept or reject evidence, start or undo the clock, archive | | ✓ |
| Create the demo, add products, scan, turn alerts on | | ✓ |

## Questions

**Does FirstSeen decide when we were legally aware?** No. It shows when the evidence was all there. When an
assessment should have finished, and whether anyone read the ticket, is for a person to decide.

**Does an AI decide anything?** No. Every clock and every match is fixed rules with tests. Rovo only explains
stored results.

**What does it change on my site?** Only what you ask for: the demo's page, issue and comment; the one issue per
case when alerts are on or someone presses **Create Jira issue**. See [PRIVACY.md](../PRIVACY.md).

**A flaw is only called by its nickname ("Log4Shell")?** FirstSeen needs the ID (CVE or EUVD) written somewhere.
