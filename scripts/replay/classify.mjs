// Pure logic of the replay (docs/replay/PROTOCOL.md). No network here, so it can be tested.
import { extractIds } from '../../src/core/cve.ts';

const DAY = 86_400_000;
const names = (text, cveId) => extractIds(text ?? '').some((m) => m.id === cveId);
const at = (iso) => Date.parse(iso);

// Every moment at which this issue gained a mention of the CVE.
export function mentionTimes(issue, cveId) {
  const { created, summary, description, comment } = issue.fields;
  const times = [];
  const edits = (issue.changelog?.histories ?? [])
    .flatMap((h) => h.items.map((item) => ({ ...item, when: at(h.created) })))
    .filter((e) => e.field === 'summary' || e.field === 'description')
    .sort((a, b) => a.when - b.when);
  if (names(summary, cveId) || names(description, cveId)) {
    // Added by an edit: the edit's time. Otherwise it was there from the start.
    const added = edits.find((e) => names(e.toString, cveId) && !names(e.fromString, cveId));
    const wasThereBefore = edits.some((e) => (!added || e.when < added.when) && names(e.fromString, cveId));
    times.push(added && !wasThereBefore ? added.when : at(created));
  }
  for (const c of comment?.comments ?? []) if (names(c.body, cveId)) times.push(at(c.created));
  return times.sort((a, b) => a - b);
}

export const firstMention = (times) => (times.length ? Math.min(...times) : undefined);

// `times`: every mention in one project. `kevDate`: KEV dateAdded, 'YYYY-MM-DD'.
export function classify(times, kevDate) {
  const d = at(`${kevDate}T00:00:00Z`);
  const first = firstMention(times);
  const cls = first < d ? 'before' : first < d + 2 * DAY ? 'around' : 'late';
  const silent = cls === 'before' && !times.some((t) => t >= d && t < d + 2 * DAY);
  return { cls, silent, lagDays: (first - d) / DAY };
}
