# CLAUDE.md: FirstSeen (Codegeist 2026)

@AGENTS.md

## What this is
A Forge app for Jira and Confluence. It rebuilds when an organisation first had evidence of an actively exploited vulnerability (EU CRA Art. 14, 24h early warning) and shows the "started" vs "arguable" clocks. **The source of truth is `docs/SPEC.md`. Read it before any non-trivial work.** The work backlog is `docs/GOALS.md`, spike details are in `docs/SPIKES.md`, and findings go in `docs/spike-results.md`.

Deadline: 22 Dec 2026, 21:00 Berlin. No other dates: the developer works goal by goal, whenever they choose. Solo developer. Pick the simplest thing that works and demos well.

## Decisions that override AGENTS.md (made by the developer, Dec 2026)
- **UI is Custom UI** (React in `static/ui/`), not UI Kit. AGENTS.md's "UI Kit only" and "no custom-ui" rules do not apply to this app.
- **Language is TypeScript** (Forge compiles it natively), not vanilla JS. Keep AGENTS.md's verbose-commentary rule.

## Hard rules
1. **Never invent Forge APIs, module keys, scopes, event names or REST endpoints.** Check the current docs on developer.atlassian.com or the `forge` CLI. If you can't check, say so and stop.
2. `src/core/**` is pure TypeScript: no `@forge/*` imports and no network calls. Inject anything it needs. Write tests first (vitest) using fixtures in `test/fixtures/`.
3. Evidence timestamps come **only from source systems**. Never call `Date.now()` to date evidence.
4. Every external feed (OSV, KEV, EUVD) has a snapshot fallback in `data/snapshots/`, and the UI shows when a snapshot is in use.
5. No LLM makes decisions. Rovo is optional and only explains and drafts from stored data. The app must work fully without Rovo.
6. Wording: "evidence suggests" and "arguable", never "you were legally aware". Keep the disclaimer visible.
7. Run `forge lint` before every `forge deploy`. Keep manifest scopes minimal and explain each new one in the commit message.
8. Make small commits with clear messages. Run `npm test` before each commit.
9. Work happens **one goal at a time from `docs/GOALS.md`** (each about 1h). Do only that goal, check its "Done" condition, tick it with a one-line note, commit, then stop and report. If a goal is bigger than about 1h, split it in GOALS.md first. If a task isn't in GOALS.md, ask before starting it.
10. Spike code lives in `src/spikes/` with a temporary `webtrigger`. Both are deleted before submission.

## Commands
- `forge tunnel`: live dev against the dev site
- `forge deploy` / `forge deploy -e production`
- `forge install --upgrade` (Jira **and** Confluence; see spike-results for the exact commands)
- `forge logs -e development`
- `npm test`
