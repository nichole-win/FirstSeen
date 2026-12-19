/**
 * "Check your own Jira export" (goal G-10.3): for every CVE id in a Jira CSV export that is in
 * the CISA KEV catalogue, when did the export first mention it, compared with the listing date?
 * Pure: the caller passes the file's text and the KEV dates; nothing is sent anywhere.
 *
 * Limits, which the UI states: a description edited later is dated by the issue's creation
 * (the export has no edit history), and dates without a time zone are read as UTC.
 */
import { extractIds } from './cve';

const DAY = 86_400_000;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export type ExportClass = 'before' | 'around' | 'late';
export interface ExportRow {
  cveId: string;
  kevDate: string;
  issueKey: string;
  firstMention: string;
  cls: ExportClass;
  /** Whole days from the listing date to the first mention, rounded toward zero; negative means earlier. */
  days: number;
}
export type ExportResult =
  | { ok: true; issues: number; listed: ExportRow[]; notListed: string[]; unreadableDates: number }
  | { ok: false; error: string };

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Jira's default "05/Dec/25 3:04 PM", or "2025-12-05 15:04" style. Undefined when neither. */
export function parseExportDate(value: string): number | undefined {
  const s = value.trim();
  const jira = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2,4}) (\d{1,2}):(\d{2})(?: ?([AP]M))?$/i.exec(s);
  if (jira) {
    const [, d, mon, y, h, min, half] = jira;
    const month = MONTHS.indexOf(mon!.toLowerCase());
    if (month < 0) return undefined;
    const hour = half ? (Number(h) % 12) + (half.toUpperCase() === 'PM' ? 12 : 0) : Number(h);
    return Date.UTC(y!.length === 2 ? 2000 + Number(y) : Number(y), month, Number(d), hour, Number(min));
  }
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(:\d{2})?)?/.exec(s);
  if (!iso) return undefined;
  const t = Date.parse(`${iso[1]}T${iso[2] ?? '00:00'}${iso[3] ?? ':00'}Z`);
  return Number.isNaN(t) ? undefined : t;
}

export function checkExport(text: string, kevDates: Record<string, string>): ExportResult {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const names = (header ?? []).map((h) => h.trim().toLowerCase());
  const col = (name: string) => names.indexOf(name);
  const key = col('issue key');
  const created = col('created');
  const summary = col('summary');
  if (key < 0 || created < 0 || summary < 0) {
    return { ok: false, error: 'This does not look like a Jira CSV export: it needs the columns “Issue key”, “Summary” and “Created”.' };
  }
  const description = col('description');
  const comments = names.flatMap((n, i) => (n === 'comment' ? [i] : []));

  const first = new Map<string, { at: number; issueKey: string }>();
  const seen = new Set<string>();
  let unreadableDates = 0;
  let issues = 0;
  for (const row of rows) {
    if (!row[key]) continue;
    issues += 1;
    const note = (value: string, date: string) => {
      const ids = extractIds(value).map((m) => m.id);
      if (ids.length === 0) return;
      for (const id of ids) seen.add(id);
      const at = parseExportDate(date);
      if (at === undefined) { unreadableDates += 1; return; }
      for (const id of ids) {
        const best = first.get(id);
        if (!best || at < best.at) first.set(id, { at, issueKey: row[key]! });
      }
    };
    note(`${row[summary] ?? ''}\n${description < 0 ? '' : (row[description] ?? '')}`, row[created] ?? '');
    // A comment cell is "date;author;text".
    for (const i of comments) {
      const [date = '', , ...rest] = (row[i] ?? '').split(';');
      note(rest.join(';'), date);
    }
  }

  const listed: ExportRow[] = [];
  for (const [cveId, m] of first) {
    const kevDate = kevDates[cveId];
    if (!kevDate) continue;
    const d = Date.parse(`${kevDate}T00:00:00Z`);
    const cls: ExportClass = m.at < d ? 'before' : m.at < d + 2 * DAY ? 'around' : 'late';
    listed.push({ cveId, kevDate, issueKey: m.issueKey, firstMention: new Date(m.at).toISOString(), cls, days: Math.trunc((m.at - d) / DAY) });
  }
  listed.sort((a, b) => b.days - a.days || a.cveId.localeCompare(b.cveId));
  return { ok: true, issues, listed, notListed: [...seen].filter((id) => !kevDates[id]).sort(), unreadableDates };
}
