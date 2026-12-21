# Demo video script (G-6.5)

**Length:** about 3:45 (the limit is 5:00). **Format:** screen recording with a voice-over, 1080p, browser zoom 110%. No outside music and no other companies' logos.

**The one idea a judge must take away:** *EU law says "report within 24 hours of knowing". Your own Jira and Confluence usually knew days before anyone said so. FirstSeen shows when, with proof, and makes sure it never happens again.*

**Story:** Brindlewarm Thermal makes the **Heatwise TH-200**, a connected thermostat. A part inside it has a flaw that attackers are using (**CVE-2025-55182**). The team's own records held all three facts on **11 Dec 2026, 04:54 UTC**. Nobody said "we know" until the day of recording, which makes a gap of about **10 days**.

For how the app works, see [USER-GUIDE.md](USER-GUIDE.md).

---

## Part A: set up (10 minutes, before you record anything)

**Your Mac**
1. Turn on Do Not Disturb: Control Centre → Focus → Do Not Disturb.
2. Close Slack, Mail and any other app that might pop up.
3. In Chrome, hide the bookmarks bar (Cmd + Shift + B) and close all other tabs.

**Window A: one-atlas** (used for scenes 1–5, 7 and 8)
- Tab 1: Jira → Apps → **FirstSeen**. Click **Preview sample** so the screen shows **When did the 24 hours start?**
- Tab 2: the Jira issue of the Heatwise case, with the FirstSeen panel visible on the right.
- Tab 3: the Confluence **parts list** page, with the **FirstSeen: N CVEs** line visible under the title.
- Zoom each tab to 110% (Cmd + Plus).

**Window B: firstseen-dev** (used for scene 6 only)
- Tab 1: Jira → Apps → **FirstSeen** (Get started is visible; alerts are still OFF).
- Tab 2: the Jira issue **DEMO-1**.
- Zoom to 110%.

**Rovo** (scene 8): in Window A, open Ask Rovo, choose **FirstSeen Compliance Assistant**, ask *"Which cases have a passed or due-soon deadline?"* once now. Then open a new Rovo chat with the agent still chosen, ready for the camera.

**Two buttons you can only press once on camera. Don't press them while rehearsing:**
- **Start awareness clock** on the Heatwise case (scene 4)
- **Turn on alerts** on firstseen-dev (scene 6)

Everything else you can click as often as you like to practise.

## Part B: how to record (the easy way)

1. **Record the screen with no sound, one clip per scene.** Press Cmd + Shift + 5 → **Record Selected Portion** → draw the box around the Chrome window → **Record**. Click through the scene slowly. Stop with the ■ button in the menu bar. If you make a mistake, record that scene again. Only that one.
2. **Add your voice afterwards in iMovie.** New project → drag the 8 clips in order → put the playhead at the start of a clip → press **V** (Voiceover) → read that scene's lines. This is easier than talking and clicking at the same time, and you can redo a line until it sounds calm.
3. **Add three short text titles in iMovie** (Titles → "Standard Lower Third"). Many judges watch with the sound off:
   - Scene 1: **"EU law: report within 24 hours of knowing"**
   - Scene 4: **"Evidence suggests: 10 days earlier"**
   - Scene 6: **"Told in time"**
4. Cut any waiting (loading, Rovo thinking) with the blade (Cmd + B). Fast is good.
5. Export: File → Share → File → 1080p → upload to YouTube as **Unlisted** or **Public**.

Speak slowly and simply. A calm voice matters more than a perfect accent. Every line below is short on purpose.

---

## Part C: the scenes

### Scene 1: the problem (0:00 – 0:25), Window A, tab 1
**Screen:** the sample, showing **When did the 24 hours start?** and the moments on the timeline.
**Do:** move the mouse slowly over each moment, one by one. Each time, the clock winds. Don't click yet.
**Say:**
> "Attackers are using a flaw in a product you sell.
> New EU law, the Cyber Resilience Act, gives you 24 hours to warn the authorities.
> 24 hours from when you *knew*.
> So when did you know?
> When an engineer mentioned it in Jira? When the part was listed in Confluence? When the attack went public?"

### Scene 2: why it matters, and how FirstSeen answers (0:25 – 1:00)
**Do:** click one moment. The replay runs: the bars appear, the 24 hours start where they overlap, the clock winds into red. Keep the mouse still. **Hold 2 seconds at the end.**
**Say:**
> "Most teams start counting when someone finally says *we know*.
> But your own records often knew days earlier, and a regulator can see that.
> FirstSeen reads your Jira, your Confluence and the public attack lists, and finds three facts:
> someone wrote about the flaw, it is in our product, and it is being attacked.
> When all three are on record, the 24 hours start.
> One lap of this clock is one day. Every red lap is time you were late."

### Scene 3: the other ending (1:00 – 1:15)
**Do:** click **With FirstSeen watching**. The red laps unwind to one green lap.
**Say:**
> "Same story, with FirstSeen watching.
> The moment the three facts line up, it opens a Jira issue with the deadline.
> One lap. Never late."

### Scene 4: a real case (1:15 – 1:45)
**Do:**
1. Click **← Exit preview**.
2. Open the case **Heatwise TH-200, CVE-2025-55182**.
3. Click **Start awareness clock** (the one-time button). Wait for the gap to appear. **Hold 2 seconds.**

**Say:**
> "That was a sample. This is a real case on a real Jira site: a connected thermostat.
> Like most teams, I press start today.
> And FirstSeen shows the gap. Evidence suggests we could have known about ten days earlier.
> It says *arguable*, never *guilty*. A person makes the call."

### Scene 5: why you can trust it (1:45 – 2:15)
**Do:**
1. Click **Proof**. The three facts appear, each with its source.
2. Open one item. Click **What if this is wrong?**
3. Click **No, leave it out**, type a short reason (for example *"Not our product"*) and confirm. The banner shows the clock move.
4. Click **Undo**.

**Say:**
> "Why trust it? Every date links to its source: the Jira comment, the Confluence page version, the public list.
> Think something is wrong? Leave it out, and watch the clock move.
> Undo puts it back.
> No AI decides any of this. Just clear rules you can check."

### Scene 6: preventing it, live (2:15 – 2:55), Window B
**Do:**
1. Switch to **Window B** (firstseen-dev), the FirstSeen tab, **Get started**.
2. Click **Turn on alerts** (the one-time button).
3. At the next step, click **Copy** next to the ready comment.
4. Go to tab 2 (**DEMO-1**), click into the comment box, paste (Cmd + V), click **Save**.
5. Go back to tab 1 and click **I wrote it, check now**.
6. The new FirstSeen issue with its due date appears. **Hold 2 seconds.** (If it takes a while, cut the wait in iMovie.)

**Say:**
> "Now let's stop it from happening, on a fresh site.
> Turn on alerts: one click.
> This flaw is in our product and under attack, but nobody has written about it yet.
> I write one comment in Jira…
> and FirstSeen opens an issue with the 24-hour deadline.
> Told in time."

### Scene 7: the report, where people work (2:55 – 3:20), Window A
**Do:**
1. Tab 1: on the Heatwise case, click **Draft report**. Scroll once slowly. Click **Download .json**.
2. Tab 2: the Jira issue with the FirstSeen panel (2 seconds).
3. Tab 3: the Confluence page with the **FirstSeen: N CVEs** line (2 seconds).

**Say:**
> "When it is time to report, the draft is ready for all three EU deadlines,
> with an audit file that proves nothing was changed afterwards.
> And the clocks show up where people already work: on the Jira issue, and on the Confluence page."

### Scene 8: Rovo and the close (3:20 – 3:45)
**Do:**
1. Rovo chat (FirstSeen Compliance Assistant chosen). Type **Which cases have a passed or due-soon deadline?** and press Enter.
2. Let the answer appear (cut the waiting in iMovie). Leave it on screen for 3 seconds.
3. End card: the FirstSeen sample or icon with the title **"FirstSeen: when did you first have the evidence?"** (iMovie title on black is fine).

**Say:**
> "Anyone can ask Rovo, and it answers from the same evidence, with the same careful words.
> FirstSeen, for Jira and Confluence.
> Not when you *said* you knew, but when the evidence says you could have.
> Not legal advice, just the evidence."

---

## If something goes wrong

| Problem | What to do |
|---|---|
| You pressed **Start awareness clock** by mistake | On the case: **All deadlines → Undo → Yes, undo it**, then record scene 4 again. The undo stays listed on the case, so keep that part off camera. |
| The step with a ready comment doesn't appear in scene 6 | Open a case whose task says **Tell your team** and write its CVE id in a comment on DEMO-1. |
| Rovo is slow or doesn't answer | Record it again later, or cut scene 8 to the end card. The video still works without it. |
| A real case isn't ready | Use **Preview sample** for scene 4 too and say "a sample case" out loud. |
| Jira shows a survey or a pop-up | Close it and record that scene again. |

## Final checks before uploading
- [ ] Under 5 minutes, no music, no personal data (email, other sites) on screen.
- [ ] The three titles are on screen; you can follow the story with the sound off.
- [ ] The words "evidence suggests" or "arguable" are said, and "not legal advice" is at the end.
- [ ] Write the real numbers here: arguable `11 Dec 2026, 04:54 UTC`, started `____`, gap `____`.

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
