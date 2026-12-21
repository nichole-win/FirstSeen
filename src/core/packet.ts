/**
 * The CRA Art. 14 reporting packet (SPEC 2.5, goal G-1.6).
 *
 * `buildPacket` turns one case (a CVE in one product) and its evidence into:
 *   1. an ordered list of fields (early warning, notification, final report), each with
 *      a value to copy, a help text, and a flag for what only a person can fill in;
 *   2. a Markdown evidence appendix that links back to every source.
 *
 * Pure code: no Forge, no network, no clock. Evidence times come from the source systems.
 * The ENISA platform has no API and its exact form labels were NOT verified, so labels
 * follow the CRA Art. 14 wording and `formNote` tells the user to compare with the live form.
 * Wording is "evidence suggests" and "arguable", never a statement that anyone "was aware".
 */
import { RESTRICTED_LABEL } from './visibility';
import { computeClocks, type Clock, type ClockPart, type ClockResult } from './clocks';
import type { Evidence } from './types';
import { formatDuration } from './duration';
import type { Case } from './types';
import { buildAuditBundle, type AuditInput } from './audit';

/** Shown on every screen and in every appendix (CLAUDE.md rule 6). */
export const DISCLAIMER =
  'Evidence suggests when your organisation may have had the information; "arguable" is not a legal determination and not legal advice. ' +
  'The "started" clock is when a person confirmed awareness in FirstSeen.';

const FORM_NOTE =
  'Field names follow the CRA Art. 14 wording. They were not checked against the live ENISA Single Reporting Platform form: compare them before you submit.';

export type PacketStage = 'early-warning' | 'notification' | 'final-report';

export interface PacketField {
  id: string;
  stage: PacketStage;
  label: string;
  /** Text to copy. Empty when `needsInput` is true. */
  value: string;
  /** Explains what to enter and where it comes from. */
  help: string;
  /** True when only a person can supply the value (nothing is invented). */
  needsInput: boolean;
}

export interface PacketInput {
  cveId: string;
  productKey: string;
  product: { name: string; version?: string };
  company?: string;
  case: { startedAt?: string; correctiveAvailableAt?: string; status: string; undoneStarts?: Case['undoneStarts'] };
  /** Any evidence; items for other CVEs or products are ignored. */
  evidence: Evidence[];
  /** Where the feed data came from: "live" or a snapshot date. */
  feedSnapshot?: { kev?: string; osv?: string; euvd?: string };
  /** Short description of the vulnerability (for example OSV's summary), if known. */
  vulnerabilitySummary?: string;
  /** Jira/Confluence base URL, used to make relative evidence links absolute. */
  siteUrl?: string;
}

export interface Packet {
  fields: PacketField[];
  /** SHA-256 over timestamps, decisions, clocks and source links, and the JSON file it belongs to (G-8.3). */
  audit: { digest: string; json: string };
  /** Markdown, ready to download or paste. */
  appendix: string;
  clocks: ClockResult;
  disclaimer: string;
  formNote: string;
}

// ---------------------------------------------------------------------------
// Formatting helpers (deterministic: always UTC, never the local time zone)
// ---------------------------------------------------------------------------

/** `2026-12-09T10:00:00.000Z` -> `2026-12-09 10:00 UTC`. */
function utc(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/** Day-precision evidence is only known to the day, so it is "on or before" that day. */
function when(e: Pick<Evidence, 'observedAt' | 'precision'>): string {
  return e.precision === 'day' ? `on or before ${e.observedAt.slice(0, 10)}` : utc(e.observedAt);
}

function clockTime(c: Clock): string {
  return c.approximate ? `on or before ${utc(c.at)}` : utc(c.at);
}

const PART_LABEL: Record<ClockPart, string> = {
  internalMention: 'internal mention',
  affects: 'affects',
  exploited: 'exploited',
};

/**
 * Make untrusted text (excerpts, reasons, names) safe inside Markdown: line breaks
 * become spaces and every character that Markdown or HTML could act on is escaped, so
 * a Jira comment cannot inject links, headings, tables or tags into the appendix.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]()<>|#]/g, '\\$&');
}

/** Link target: absolute when the site is known, with characters that end a link encoded. */
function linkUrl(url: string, siteUrl?: string): string {
  const absolute = /^https?:/i.test(url) ? url : `${(siteUrl ?? '').replace(/\/$/, '')}${url}`;
  return absolute.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

// ---------------------------------------------------------------------------
// The packet
// ---------------------------------------------------------------------------

export function buildPacket(input: PacketInput): Packet {
  const evidence = input.evidence
    .filter((e) => e.cveId === input.cveId && e.productKey === input.productKey)
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
  const clocks = computeClocks(evidence, input.case);
  const live = evidence.filter((e) => e.assessment?.decision !== 'rejected');
  const ofKind = (kind: Evidence['kind']) => live.filter((e) => e.kind === kind);

  const fields: PacketField[] = [];
  const add = (stage: PacketStage, id: string, label: string, value: string, help: string) =>
    fields.push({ id, stage, label, value, help, needsInput: value === '' });

  const productName = input.product.version ? `${input.product.name} (version ${input.product.version})` : input.product.name;
  const exploited = ofKind('EXPLOITED');
  const firstExploit = exploited[0];

  // --- Early warning (24 h) ---
  add('early-warning', 'vulnerability', 'Vulnerability', [input.cveId, input.vulnerabilitySummary].filter(Boolean).join(': '),
    'The CVE identifier of the actively exploited vulnerability.');
  add('early-warning', 'product', 'Product with digital elements', productName,
    'The product the vulnerability affects.');
  add('early-warning', 'exploitation', 'Evidence of active exploitation',
    firstExploit
      ? `Evidence suggests this vulnerability is being actively exploited. Earliest signal: ${when(firstExploit)} (${firstExploit.source}, ${firstExploit.basis === 'direct' ? 'from a feed or source' : 'inferred from wording, confirm it'}).`
      : '',
    firstExploit
      ? 'The earliest exploitation signal that has not been rejected. Check it in the evidence list before you copy it.'
      : 'No exploitation evidence is recorded yet. Add or accept evidence in FirstSeen, or write your own statement.');
  add('early-warning', 'awareness', 'When the manufacturer became aware', awarenessText(clocks),
    'The started clock is your confirmed awareness. The arguable clock is what the evidence suggests; it is not a legal finding. Decide which to report.');
  add('early-warning', 'member-states', 'Member States where the product is made available', '',
    'FirstSeen does not know where you sell the product. Enter the Member States yourself.');
  add('early-warning', 'deadline-early-warning', 'Early warning due (24 h)', deadlineText(clocks, 'ew24'),
    'Due 24 hours after awareness. Both clocks are shown so you can see the difference.');

  // --- Vulnerability notification (72 h) ---
  add('notification', 'description', 'Description of the vulnerability', input.vulnerabilitySummary ?? '',
    'A short description of the weakness. FirstSeen can only fill this from the advisory summary.');
  add('notification', 'affected-components', 'How the product is affected',
    ofKind('AFFECTS_PRODUCT').map((e) => e.excerpt).filter(Boolean).join('\n'),
    'Taken from the SBOM match. Add the affected versions and any context.');
  add('notification', 'exploit-nature', 'General nature of the exploit',
    exploited.map((e) => `${when(e)} (${e.source}): ${e.excerpt ?? 'listed as exploited'}`).join('\n'),
    'What the evidence says about the exploitation. Add what you know about how it works.');
  add('notification', 'corrective-measures', 'Corrective or mitigating measures taken',
    input.case.correctiveAvailableAt ? `A corrective or mitigating measure became available ${utc(input.case.correctiveAvailableAt)}.` : '',
    'Describe what you did or plan to do. FirstSeen only knows the date once you enter it.');
  add('notification', 'user-mitigation', 'How users can mitigate', '',
    'Tell users what to do (update, configuration change, workaround).');
  add('notification', 'deadline-notification', 'Notification due (72 h)', deadlineText(clocks, 'notif72'),
    'Due 72 hours after awareness.');

  // --- Final report (14 days after a corrective measure is available) ---
  add('final-report', 'severity-impact', 'Severity and impact', '', 'Describe the severity and the impact on users and on your product.');
  add('final-report', 'threat-actor', 'Information about the threat actor', '', 'Only if known. Leave out anything you cannot support.');
  add('final-report', 'security-update', 'Security update or other corrective measure', '', 'Describe the update or measure and how it is delivered.');
  const finalDue = finalDeadlineText(clocks);
  add('final-report', 'deadline-final-report', 'Final report due (14 days after a measure is available)', finalDue,
    finalDue
      ? 'Counted from the date you entered for the corrective or mitigating measure.'
      : 'Needs the date a corrective or mitigating measure became available.');

  const audit = buildAuditBundle({ cveId: input.cveId, productKey: input.productKey, product: input.product, case: input.case, evidence, clocks, feedSnapshot: input.feedSnapshot as AuditInput['feedSnapshot'] }, DISCLAIMER);
  return {
    fields,
    audit: { digest: audit.digest, json: audit.json },
    appendix: appendix(input, evidence, clocks, audit.digest),
    clocks,
    disclaimer: DISCLAIMER,
    formNote: FORM_NOTE,
  };
}

function awarenessText(clocks: ClockResult): string {
  const started = clocks.started ? `Started: ${clockTime(clocks.started)}` : 'Started: not started (no person has confirmed awareness yet)';
  const arguable = clocks.arguable
    ? `Arguable (evidence suggests): ${clockTime(clocks.arguable)}`
    : `Arguable: not available yet (missing: ${clocks.missing.map((m) => PART_LABEL[m]).join(', ')})`;
  const gap =
    clocks.gapMs === undefined ? '' : clocks.gapMs > 0
      ? `\nThe arguable clock started ${formatDuration(Math.abs(clocks.gapMs))} before the started clock.`
      : `\nThe started clock began ${formatDuration(Math.abs(clocks.gapMs))} before the arguable clock.`;
  return `${started}\n${arguable}${gap}`;
}

function deadlineText(clocks: ClockResult, which: 'ew24' | 'notif72'): string {
  const lines: string[] = [];
  if (clocks.started) lines.push(`From started clock: ${utc(clocks.started.deadlines[which])}`);
  if (clocks.arguable) lines.push(`From arguable clock: ${clocks.arguable.approximate ? 'on or before ' : ''}${utc(clocks.arguable.deadlines[which])}`);
  return lines.join('\n');
}

function finalDeadlineText(clocks: ClockResult): string {
  const final = (clocks.started ?? clocks.arguable)?.deadlines.final14;
  return final ? utc(final) : '';
}

// ---------------------------------------------------------------------------
// Evidence appendix (Markdown)
// ---------------------------------------------------------------------------

function appendix(input: PacketInput, evidence: Evidence[], clocks: ClockResult, digest: string): string {
  const out: string[] = [];
  const title = [input.company, input.product.name].filter(Boolean).join(' · ');
  out.push(`# Evidence appendix: ${escapeMarkdown(input.cveId)} · ${escapeMarkdown(title)}`, '');
  out.push(`> ${DISCLAIMER}`, '');

  out.push('## Clocks', '');
  out.push(`- Started: ${clocks.started ? clockTime(clocks.started) : 'not started'}`);
  out.push(`- Arguable: ${clocks.arguable ? clockTime(clocks.arguable) : `not available (missing: ${clocks.missing.map((m) => PART_LABEL[m]).join(', ')})`}`);
  if (clocks.decidedBy) out.push(`- The arguable clock was set by: ${PART_LABEL[clocks.decidedBy]}`);
  if (clocks.arguable?.approximate) out.push('- The arguable clock depends on a date-only source, so it is shown as "on or before".');
  out.push('');

  const feeds = input.feedSnapshot;
  if (feeds) {
    const parts = [feeds.kev && `KEV: ${feeds.kev}`, feeds.osv && `OSV: ${feeds.osv}`, feeds.euvd && `EUVD: ${feeds.euvd}`].filter(Boolean);
    out.push('## Data sources', '', `Feeds used: ${parts.join(' · ')}`, '');
  }

  out.push(`## Evidence (${evidence.length}, oldest first)`, '');
  if (evidence.length === 0) out.push('No evidence recorded.', '');
  evidence.forEach((e, i) => {
    const rejected = e.assessment?.decision === 'rejected';
    out.push(`### ${i + 1}. ${e.kind.replace('_', ' ')} · ${escapeMarkdown(e.source)}${rejected ? ' (rejected)' : ''}`, '');
    out.push(`- Time: ${when(e)}${e.precision === 'day' ? ' (the source gives the date only)' : ''}`);
    out.push(`- Basis: ${e.basis === 'direct' ? 'direct (read from the source)' : 'inferred (read from wording)'}`);
    if (e.actor) out.push(`- By: ${escapeMarkdown(e.actor)}`);
    if (e.restricted) out.push(`- Source: ${RESTRICTED_LABEL} (the person who built this packet cannot open the original)`);
    else out.push(`- Source: [${escapeMarkdown(e.ref.issueKey ?? (e.ref.pageId ? `page ${e.ref.pageId}${e.ref.version ? ` v${e.ref.version}` : ''}` : e.ref.url))}](${linkUrl(e.ref.url, input.siteUrl)})`);
    if (e.assessment) {
      const { decision, by, at, reason } = e.assessment;
      out.push(`- ${decision === 'rejected' ? 'Rejected' : 'Accepted'} by ${escapeMarkdown(by)}, ${utc(at)}: ${escapeMarkdown(reason)}${rejected ? ' (excluded from the clocks)' : ''}`);
    }
    if (e.excerpt) out.push('', `> ${escapeMarkdown(e.excerpt)}`);
    out.push('');
  });
  out.push('## Integrity', '');
  out.push(`SHA-256: \`${digest}\``, '');
  out.push('The digest covers the evidence timestamps, source links, review decisions, both clocks and the case dates, as shown to the person who built this packet. The same digest is inside the downloadable `.json` audit bundle, which explains how to recompute it. A digest shows that the data was not changed afterwards; it is not a signature.', '');
  return `${out.join('\n').trimEnd()}\n`;
}
