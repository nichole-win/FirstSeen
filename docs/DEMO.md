# Demo script (G-6.4)

**Track:** Apps for Specialized Industries (connected-product manufacturing) · **Length:** 3:45 (hard cap 4:00; the contest limit is 5:00) · **Voice-over + screen capture**, 1080p, browser zoom 110%.

**Story:** Brindlewarm Thermal makes the **Heatwise TH-200**, a connected thermostat. Under CRA Art. 14 it has 24 hours from *awareness* to send an early warning for an actively exploited vulnerability. A dependency CVE (**CVE-2025-55182**) was already in the team's own records for **3 days** before anyone pressed "start". FirstSeen shows that gap.

## Before recording (checklist)

- [ ] **Not before 14 Dec 2026, 04:54 UTC.** The arguable clock for CVE-2025-55182 started 2026-12-11 04:54 UTC. Press **Start awareness clock** once, on or after that point, then confirm the case shows a gap of 3 days or more. It cannot be undone, so do not press it earlier and do not press it while testing.
- [ ] Write the real numbers here after pressing Start: arguable `____`, started `____`, gap `____`. The narration below says "three days"; change it to the true figure.
- [ ] Deployed version is the one that passes `npm test`, typecheck and `forge lint`; `forge logs -e development` is clean.
- [ ] Rovo agent works on the site (ask it once off-camera). MCP (Claude Code) is optional: only show it if the admin toggle under Connected apps has been tested, otherwise stay in Rovo chat.
- [ ] Windows ready in order: FirstSeen dashboard · Jira issue `FSDEMO-2` · Confluence SBOM page · Rovo chat · Downloads folder (for the `.json`).
- [ ] If the real case is not ready, **Preview sample** (3 d 4 h gap) is the fallback for Scenes 2, 5 and 6. Say "sample case" out loud if you use it.
- [ ] Notifications off, browser bookmarks bar hidden, no personal data on screen.

## Scenes

| # | Time | Screen | Voice-over |
|---|---|---|---|
| 1 | 0:00 – 0:25 | Title card with the icon, then the Heatwise TH-200 product page (or a still). | "Since September, the EU Cyber Resilience Act gives manufacturers 24 hours to send an early warning once they become aware of an actively exploited vulnerability. Then 72 hours, then 14 days. But *aware* is the hard part. Every tool starts the clock when someone presses start. Your own Jira and Confluence usually knew days earlier. FirstSeen finds that moment." |
| 2 | 0:25 – 1:05 | FirstSeen dashboard → open CVE-2025-55182 for Heatwise TH-200. Hover the two clocks and the gap. | "Brindlewarm Thermal makes the Heatwise TH-200, a connected thermostat. Here is a real case. The *started* clock is when our team pressed start. The *arguable* clock is when the evidence was already there: someone mentioned the CVE, the SBOM showed the component in our product, and exploitation was public. Between them, **three days**. That gap is what an auditor would ask about. Note the wording: the evidence *suggests*, the clock is *arguable*. We never say you were legally aware." |
| 3 | 1:05 – 1:35 | Scroll the SVG timeline and the evidence list. Open one item: source link, source timestamp. | "Every point on the timeline is a real record with the source system's own timestamp: a Jira comment, a Confluence page version, a line in the SBOM, the CISA KEV listing. Nothing is dated by when we scanned it. A daily watchdog re-checks KEV and OSV, so the case updates itself." |
| 4 | 1:35 – 2:05 | Jira issue `FSDEMO-2`: the **FirstSeen** issue panel. Cut to the Confluence SBOM page: the **FirstSeen: N CVEs** byline, click it. | "Engineers do not live in a dashboard. On the Jira issue the panel shows both clocks and the deadline pills for the CVEs this ticket cites. On the Confluence SBOM page, a byline under the title shows the same. Same data, where people already work." |
| 5 | 2:05 – 2:40 | Rovo chat, FirstSeen agent. Type: "Which cases have a passed or due-soon deadline, and what is the gap for CVE-2025-55182?" Show the answer. (Optional 5 s cut to Claude Code using the same tools via MCP.) | "Ask Rovo. The agent has four read-only actions and it runs as *you*, so it only reports what you may see. It reads stored results; it does not do date arithmetic and it does not decide anything. The same four tools are exposed through the Atlassian MCP server, with a `skill.md`, so Claude Code or any MCP client gets the same answers." |
| 6 | 2:40 – 3:10 | Case view → **Proof** tab → an item → **No, leave it out**, with reason "Mention was about another product" → the clock-shift banner appears. Then **Undo**. | "Judgment stays with people. Reject an item, say why, and the clock moves live: the banner shows exactly how far the arguable clock shifted and the deadlines recalculate. Undo puts it back. And if you cannot open the original issue, you see a placeholder: the time still counts, the text, the key and even the id are hidden." |
| 7 | 3:10 – 3:40 | **Draft report** tab: what you must fill in, **Copy this report**, then open **Proof to attach for auditors**, **Download .json**, and show the fingerprint line. | "When it is time to report, the draft lays out the Art. 14 fields for each of the three reports, shows what only you can fill in, and attaches the proof. The export carries a SHA-256 digest over the timestamps, decisions, clocks and source links, so you can show later that the file was not changed. We do not submit anything for you, and the digest is integrity, not a signature." |
| 8 | 3:40 – 3:50 | Click **Preview sample** (top right), then end card with the icon and "FirstSeen: when did you first have the evidence?" | "Anyone can try it in one click with Preview sample. FirstSeen: the clock your team started, and the clock the evidence supports. All data stays in Forge, read-only access, two public feeds. Not legal advice, just the evidence." |

**Total:** about 3:50. Narration is roughly 460 words at a calm pace; if a take runs long, shorten Scene 3 first, then Scene 4.

## Shot notes

- Keep the cursor still while the voice reads; click only on the beats listed.
- Scene 6 is the signature moment: hold on the banner for two seconds before clicking Undo.
- Scene 2: zoom into the gap number, then back out.
- The app runs in a cross-origin iframe, so capture with the screen recorder rather than a browser automation tool.
- Judges' criteria to hit on screen: runs on Forge (Jira + Confluence + Rovo), real stored data, human in the loop, permission-aware, no LLM decisions.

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
