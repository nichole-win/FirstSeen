# FirstSeen: a 3-minute path for judges

**The question:** under the EU Cyber Resilience Act a manufacturer has 24 hours from becoming aware of an
actively exploited vulnerability to send an early warning. When did your 24 hours start? FirstSeen shows when
the evidence in Jira and Confluence suggests you could already have known, next to when someone said so.

**What is new:** the CRA reporting apps we found on the Marketplace (20 Dec 2026) help once somebody has said
"we know". None of their listings describes looking back through your history. FirstSeen does, shows the gap, and opens a Jira issue when the next
one starts.

## 1. No install (1 minute)
Open the [browser sandbox](https://nichole-win.github.io/FirstSeen/) and answer one question:
when did the 24 hours start? Your answer starts a replay: evidence arrives, the 24 hours begin and run out, and the
number climbs until someone says so. One lap of the clock is 24 hours; what comes after winds outwards in red. Press
**With FirstSeen watching** to see it unwind. In the proof, **What if this is wrong?** shows the clock without one item. **Show me around** points to the source behind each date and the drafted report. It uses three made-up cases:
the gap story, a clock nobody has started, and a flaw nobody has mentioned yet.

## 2. On your own site (1 minute)
In the app, **Get started** across the top always shows the next step and ticks itself off. The [user guide](docs/USER-GUIDE.md) explains every screen.

1. [Install FirstSeen](<https://developer.atlassian.com/console/install/de5d8d5a-5c7d-430f-9fd1-f22b3a107486?signature=AYABeBITb7luZO%2F7IndbmHSIuzgAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdZRwn1xBV9D%2BEsQ7VQdJlAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJN3RU4Gr8%2FZV25mugIBEIA7DzAZhMhPx4xXCdTJQM9ylPQJIY%2BsVdFusofC2Jk7dT5fJBBiDWZgKla%2FoCf110gPeXXIRmH%2BW7pa9OwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEJoFHgcrQL44Ht1O06pNpUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMqsIP9tOKOCgnTPk3AgEQgDvvodPQsoibc2J1CQn4diKYjMgu5kL4tT7fineYLA928w7%2Fb66ZWGClhdZ9XNbIDiXxxbHRRwGMiE9bmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXA%2FiMfbm14HqRctalLoF7oAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwpVMGvulJCIQqRKhMCARCAOxcIW8ubs55tMWktWVcD5tc7W8IsOv1%2F%2BaQVk99s66u8QU9Wr5%2BPR9JbtPKPxgy8NLMJTg5CIc7ZymB6AgAAAAAMAAAQAAAAAAAAAAAAAAAAAJIGx3wEE2dsnFvj%2Fm7FHvn%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK1vZbMG8y%2Bh7jI3iTNgjQMC3G7rk%2Fe9Ymp5%2B%2FPbKsnoc6nhAp3xi6NruRxA3GNdMgg7L%2BgYt9XxI%2Bgy%2FCF99%2FxncY%3D&product=jira&product=confluence>) on a test site with Jira and Confluence.
2. Open **Apps > FirstSeen > Try it on this site**, pick a project and a space, press **Create the demo**.
   It creates one page, one issue and one comment, labelled "safe to delete", and scans them.
3. The demo's parts list holds six real public packages. Expect **five real cases** (on 19 Dec 2026): three with
   a clock running, two in the parts list that nobody has written about, and no case for the two libraries whose
   flaws are not listed as attacked. Open CVE-2025-55182 and press **Start awareness clock** to record the other clock.
4. Open the created issue: the FirstSeen panel is on it.
5. **Be told in time:** in **Setup & scan** press **Turn on** under "Be told in time". Then pick a case that says
   "Tell your team" and write its CVE id in a comment on the demo issue. That was the last missing piece of evidence:
   FirstSeen opens a Jira issue with the 24-hour deadline on it.

## Optional: agents and search (a site administrator, in admin.atlassian.com)
Under **Apps > Sites > your site > Connected apps > FirstSeen**:
- **Rovo agent:** nothing to switch on. In Rovo chat pick **FirstSeen Compliance Assistant**.
- **MCP:** **Details** tab, **Expose tools to MCP-compatible apps > Enable tools**, then follow [skill.md](skill.md).
- **Teamwork Graph:** **Connections** tab, **Teamwork Graph connectors > Connect**, then run a scan. Search for a
  CVE id: the two clock times are in Atlassian search. Everyone on the site can find these summaries.

## 3. Proof, if you want it (1 minute)
| Claim | Where to check it |
|---|---|
| Apache Jira: in 36 of 57 cases (63%) a downstream project first named the CVE over 24 h after listing; 47% allowing for library-only tickets | [rules](docs/replay/PROTOCOL.md), [results and limits](docs/replay/RESULTS.md) |
| GitHub issues: of 547 pairs, 14% before listing, 12% within two days, 73% later | [rules](docs/replay/PROTOCOL-GITHUB.md), [results and limits](docs/replay/RESULTS-GITHUB.md) |
| The wording rule on unread public text: 21 of 22 new flags right; it still misses some | [rules](docs/replay/PROTOCOL-PRECISION.md), [results and limits](docs/replay/RESULTS-PRECISION.md) |
| Your own tracker | **Check your own export** in the sandbox (the file stays in your browser) |
| Decisions are deterministic, no model decides | `src/core/` (pure code), 535 tests: `npm test` |
| What is read, written and stored | [PRIVACY.md](PRIVACY.md) |

## What it does not do
It does not decide when you were legally aware, send any report, or find a vulnerability that is written
only as a nickname ("Log4Shell") without its CVE or EUVD id. The CRA packet's field names were not checked
against the live ENISA reporting form. No outside user has tried it yet.
