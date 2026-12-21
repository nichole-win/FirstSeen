# Demo script (G-6.4, rewritten for G-22.2)

**Track:** Apps for Specialized Industries (connected-product manufacturing) · **Length:** about 3:40 (the contest limit is 5:00) · voice-over and screen capture, 1080p, browser zoom 110%. No outside music, no other companies' logos.

**Story:** Brindlewarm Thermal makes the **Heatwise TH-200**, a connected thermostat. A part it uses has a flaw that attackers are using (**CVE-2025-55182**). The team's own Jira and Confluence held all three facts on **11 Dec 2026, 04:54 UTC**. Nobody said "we know" for days. FirstSeen shows that gap, and the ending where it would not have happened.

For how the app works, see [USER-GUIDE.md](USER-GUIDE.md).

## Before recording

- [ ] Production holds the latest version, and firstseen-dev has the update approved. `npm test`, typecheck and `forge lint` pass, and `forge logs` is clean.
- [ ] **Start awareness clock** on the Heatwise case is pressed on camera, in Scene 4. To rehearse, press it and then **All deadlines → Undo → Yes, undo it**. Each undo stays listed on the case, so rehearse on another case if that line should not be in the video.
- [ ] Alerts are on for the demo product, and the **Get started** step 4 shows a CVE with a ready comment (Scene 6). If no CVE is offered, use a case whose task says **Tell your team** and write its CVE id in a comment.
- [ ] Rovo works on the site (ask it once off camera). Show MCP only if it has been tested that day.
- [ ] Windows ready in order: FirstSeen · a Jira issue in the demo project · the Confluence parts-list page · Rovo chat.
- [ ] Notifications off, bookmarks bar hidden, no personal data on screen. Answer or close any Jira survey first.
- [ ] Fallback: if a real case is not ready, use **Preview sample** (gap 3 days 4 hours) and say "sample case" out loud.

Write the real numbers here before recording: arguable `11 Dec 2026, 04:54 UTC`, started `____`, gap `____`.

## Scenes

| # | Time | Screen | Voice-over |
|---|---|---|---|
| 1 | 0:00 – 0:20 | **Preview sample**: the question **When did the 24 hours start?** Point at each moment slowly so the clock winds. | "Attackers are using a flaw in a product you sell. EU law gives you 24 hours to report it, from the moment you knew. Which moment is that? Every tool starts counting when someone says so. Your own records usually knew earlier." |
| 2 | 0:20 – 0:55 | Pick a moment. The replay runs: the bars appear, the 24 hours start where all three overlap, the clock winds into red. | "FirstSeen rebuilds that moment. Each bar is a fact, from the day it was on record: someone wrote it down, it is in our product, it is being attacked. When all three are there, the 24 hours start. One lap of the clock is 24 hours. Everything after winds outwards in red." |
| 3 | 0:55 – 1:15 | Press **With FirstSeen watching**. The laps unwind to one green lap; the silent row turns green. | "And this is the other ending. With FirstSeen watching, a Jira issue opens the moment the evidence lines up, and the clock never leaves its first lap." |
| 4 | 1:15 – 1:50 | **← Exit preview**, open the real Heatwise TH-200 case (CVE-2025-55182). Press **Start awareness clock**. The gap appears. | "Now a real case on a real site. Brindlewarm Thermal makes a connected thermostat. I press start now, as most teams would, and FirstSeen shows the gap: evidence suggests we could have known ___ earlier. Arguable, not a legal finding: a person decides." |
| 5 | 1:50 – 2:25 | **Proof**: the three questions with their sources and marked words. Open one item, press **What if this is wrong?**, then **No, leave it out** with a reason; the banner shows the clock move. **Undo**. | "Every date has a source: a Jira comment, a Confluence page version, the public list. The marked words are exactly what the rule read. If something is wrong, ask what if, or leave it out with a reason, and the clock moves in front of you. No AI decides any of this." |
| 6 | 2:25 – 2:55 | **Get started** step 4: copy the comment, paste it on the Jira issue, come back, press **I wrote it, check now**. The new FirstSeen issue with its due date appears. | "Now the ending we want. This flaw is in our product and under attack, but nobody has written about it. I write one comment. Seconds later FirstSeen opens a Jira issue with the 24-hour deadline on it. Told in time." |
| 7 | 2:55 – 3:20 | **Draft report**: what only you fill in, the rest written, **Download .json**. Cut to the FirstSeen panel on the Jira issue and the **FirstSeen: N CVEs** line on the Confluence page. | "When it is time to report, the draft is there for all three CRA deadlines, with an audit file whose fingerprint proves it was not changed later. And people see the clocks where they already work: on the Jira issue and on the Confluence page." |
| 8 | 3:20 – 3:40 | Rovo chat: "Which cases are overdue?" Then the end card: icon and "FirstSeen: when did you first have the evidence?" | "Ask Rovo or any MCP app, and it reads the same results as you. FirstSeen: the clock your team started, and the clock the evidence supports. Not legal advice, just the evidence." |

## Shot notes

- Keep the cursor still while the voice talks; click only on the beats above.
- Scenes 2 and 6 are the moments to remember: give each a two-second pause at its end.
- The app runs in a frame inside Jira, so record with a screen recorder.
- On screen, cover the judging criteria: Jira and Confluence and Rovo, real stored data, a person decides, permission-aware, no model decides.

---

# Demo notes (seed log)

## Seed log (chore C1)
- 2026-12-06: story day 1 (Set up the product workspace)
- 2026-12-06: story day 2 (Routine work)
- 2026-12-06: story day 3 (Day A: first mention of the CVE)
- 2026-12-06: story day 4 (Day B: the component is linked to the product)
- 2026-12-06: story day 5 (Quiet follow-up)
- 2026-12-06: story day 6 (Upgrade is discussed)
- 2026-12-06: story day 7 (Exploitation wording appears internally)
- 2026-12-06: story day 8 (Escalation)
- 2026-12-11: story day 9 (Second story: the customer dashboard (CVE-2025-55182))
