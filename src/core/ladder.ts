/**
 * The evidence ladder (SPEC 1.2 and 2.5, goal G-1.2).
 *
 *   MENTIONED -> AFFECTS_PRODUCT -> EXPLOITED -> ASSESSED (a human confirmed it)
 *
 * This file does three things, all with pure functions (no Forge, no network, no clock):
 *   1. `findExploitationSignals`: reads text and decides whether the words next to a
 *      CVE id say it is being exploited. This is a fixed phrase list with negation and
 *      hedging rules. No LLM, no guessing (CLAUDE.md rule 5).
 *   2. `evidenceFromText` / `exploitedFromFeed`: build `Evidence` records.
 *      AFFECTS_PRODUCT evidence comes from SBOM matching and is built in sbomMatch.ts (G-1.5).
 *   3. `ladderStatus`: says how far up the ladder one CVE and product have got.
 *
 * Evidence times always come from the source system. The caller passes `observedAt`;
 * this file refuses anything that is not a UTC ISO string and never reads the clock.
 */
import { extractIds, type Mention } from './cve';
import { isUtcIso, parseUtcIso } from './time';
import type { Evidence, EvidenceKind, EvidenceRef, Precision, Source } from './types';

// ---------------------------------------------------------------------------
// Ladder order and status
// ---------------------------------------------------------------------------

const RUNG_ORDER: EvidenceKind[] = ['MENTIONED', 'AFFECTS_PRODUCT', 'EXPLOITED', 'ASSESSED'];

/** 1 (lowest) to 4 (highest). */
export function rungRank(kind: EvidenceKind): number {
  return RUNG_ORDER.indexOf(kind) + 1;
}

export interface LadderStatus {
  /** The highest rung reached by non-rejected evidence, or NONE. */
  rung: EvidenceKind | 'NONE';
  /** Every rung reached, lowest first. */
  reached: EvidenceKind[];
  /** True when a human accepted both AFFECTS_PRODUCT and EXPLOITED evidence. */
  assessed: boolean;
}

/**
 * How far up the ladder the evidence for ONE CVE and product has got.
 *  - Evidence a human rejected is ignored.
 *  - The ASSESSED rung means a human has accepted at least one AFFECTS_PRODUCT item
 *    AND at least one EXPLOITED item (the two facts that start the reporting duty).
 *    Accepting only a mention does not reach it.
 */
export function ladderStatus(evidence: Evidence[]): LadderStatus {
  const live = evidence.filter((e) => e.assessment?.decision !== 'rejected');
  const has = (kind: EvidenceKind) => live.some((e) => e.kind === kind);
  const accepted = (kind: EvidenceKind) => live.some((e) => e.kind === kind && e.assessment?.decision === 'accepted');

  const assessed = (accepted('AFFECTS_PRODUCT') && accepted('EXPLOITED')) || has('ASSESSED');
  const reached = RUNG_ORDER.filter((kind) => (kind === 'ASSESSED' ? assessed : has(kind)));
  return { rung: reached[reached.length - 1] ?? 'NONE', reached, assessed };
}

// ---------------------------------------------------------------------------
// Evidence ids and time checks
// ---------------------------------------------------------------------------

/** Characters Forge storage keys accept (also keeps the id readable in logs). */
const unsafeKeyChars = /[^a-zA-Z0-9:._#-]/g;

/**
 * A stable, readable id: scanning the same item twice gives the same id, so saving
 * is an upsert. (SPEC 2.4 says "hash"; a composite string is collision-free, easy to
 * debug and already a valid storage key, so we use that instead.)
 */
export function evidenceId(parts: {
  productKey: string;
  source: Source;
  ref: EvidenceRef;
  cveId: string;
  kind: EvidenceKind;
}): string {
  const { ref } = parts;
  const refParts = [ref.issueKey, ref.commentId, ref.changeId, ref.pageId, ref.version]
    .filter((p) => p !== undefined && p !== '')
    .map(String);
  const id = [parts.productKey, parts.source, ...refParts, parts.cveId, parts.kind]
    .map((p) => p.replace(unsafeKeyChars, '_'))
    .join(':');
  if (id.length <= MAX_EVIDENCE_ID_LENGTH) return id;
  // Too long for a tidy key: keep a readable start and add a hash of the WHOLE id so
  // two long ids that share a start still get different keys.
  const hash = hash53(id).toString(16).padStart(14, '0');
  return `${id.slice(0, MAX_EVIDENCE_ID_LENGTH - hash.length - 1)}:${hash}`;
}

/**
 * Longest evidence id we produce. Forge storage keys may be 500 characters; the store
 * adds its own prefix (for example `evidence:<cve id>:`), so ids stay well below that.
 */
export const MAX_EVIDENCE_ID_LENGTH = 200;

/** A small, fast, deterministic 53-bit string hash (cyrb53). Not for security, only for keys. */
function hash53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

// ---------------------------------------------------------------------------
// Exploitation wording
// ---------------------------------------------------------------------------

/**
 * The fixed phrase list. A phrase next to a CVE id (same clause) means "this CVE is
 * being exploited". Deliberately NOT here: "exploit", "exploitable", "PoC", "public
 * exploit": those say an exploit may exist, not that anyone is using it.
 */
const EXPLOITATION_PHRASES: { label: string; pattern: RegExp }[] = [
  { label: 'exploited in the wild', pattern: /\bexploit(?:ed|ation|ing)\s+(?:was\s+|is\s+)?(?:seen\s+|observed\s+|confirmed\s+)?in[\s-]the[\s-]wild\b/gi },
  { label: 'exploited in the wild', pattern: /\bin[\s-]the[\s-]wild\s+exploit(?:ed|ation|ing)\b/gi },
  { label: 'actively exploited', pattern: /\bactively\s+(?:being\s+)?exploited\b/gi },
  { label: 'active exploitation', pattern: /\bactive\s+exploitation\b/gi },
  { label: 'under active attack', pattern: /\bunder\s+active\s+(?:attack|exploitation)\b/gi },
  { label: 'being exploited', pattern: /\bbeing\s+exploited\b/gi },
  { label: 'has been exploited', pattern: /\b(?:has|have)\s+been\s+exploited\b/gi },
  { label: 'known to be exploited', pattern: /\bknown\s+to\s+be\s+(?:actively\s+)?exploited\b/gi },
  { label: 'exploited by attackers', pattern: /\bexploited\s+by\s+(?:threat\s+actors?|attackers?|criminals?|hackers?|botnets?|ransomware)\b/gi },
  { label: 'exploited as a zero-day', pattern: /\bexploited\s+as\s+(?:a\s+)?(?:zero|0)[\s-]?day\b/gi },
  // Added after the accuracy run on public text (docs/replay/PROTOCOL-PRECISION.md, G-12.2).
  { label: 'actively exploiting', pattern: /\bactively\s+exploiting\b/gi },
  // "allows attackers to exploit" has "to" in between; "lets attackers exploit" is excluded here.
  { label: 'attackers exploiting', pattern: /(?<!\b(?:lets?|allows?|enables?)\s+(?:\w+\s+)?)\b(?:threat\s+actors?|attackers?|hackers?|botnets?)\s+(?:(?:are|have|have\s+been)\s+)?exploit(?:ing|ed)?\b/gi },
  { label: 'exploited soon after disclosure', pattern: /(?<!\b(?:can|will|may)\s+be\s+)\bexploited\s+(?:(?:with)?in\s+(?:(?:just|under)\s+)?(?:~\s*)?(?:\d+\s*)?(?:minutes|hours?|days)|~?\s*\d+\s*(?:h|hours?|days?)\s+after)\b/gi },
  { label: 'active attacks', pattern: /\bactive\s+attacks?\b(?!\s+surface)/gi },
  { label: 'attacks seen', pattern: /\btriggers?\s+attacks\b|\battacks\s+hit\b/gi },
  // For malicious-package advisories the flaw IS the attack.
  { label: 'was compromised', pattern: /\b(?:was|were)\s+compromised\b/gi },
  { label: 'supply chain attack', pattern: /\bsupply[\s-]chain\s+(?:attack|compromise)s?\b/gi },
  { label: 'ransomware campaign', pattern: /\bransomware\s+campaigns?\b/gi },
  { label: 'weaponized', pattern: /\bweaponi[sz](?:e|ed|es|ing)\b/gi },
  { label: 'CISA KEV', pattern: /\bCISA\s+KEV\b/gi },
  { label: 'known exploited vulnerabilities', pattern: /\bknown\s+exploited\s+vulnerabilit(?:y|ies)\b/gi },
  // Upper case only, so a person called "Kev" is not mistaken for the catalogue.
  { label: 'KEV', pattern: /\bKEV\b/g },
];

/**
 * Words that cancel or weaken a statement when they appear in the same clause BEFORE
 * the phrase: negation ("not", "no evidence"), doubt ("unconfirmed", "rumour") and
 * hedging ("if", "whether", "could"). The check covers only the stretch since the
 * last comma, colon, bracket or dash, so "No patch, actively exploited" still counts.
 */
const CANCEL_BEFORE =
  /\b(?:not|no|never|without|neither|nor|none|cannot|unexploited|unconfirmed|unverified|unclear|unknown|rumou?rs?|rumou?red|alleged(?:ly)?|suspected|if|whether|unless|could|might|would|should|possibly|potentially|perhaps)\b|\b\w+n't\b/i;
/** "may" is hedging only in lower case; "May" is a month. */
const MAY_MODAL = /\bmay\b/;
/** Negation that comes AFTER the phrase: "exploitation in the wild has not been observed". */
const CANCEL_AFTER =
  /^\s*(?:has|have|had|is|are|was|were|does|do|did)?\s*(?:not|never)\b|\b(?:not|never)\s+(?:yet\s+)?(?:been\s+)?(?:observed|seen|reported|confirmed|detected|verified|known)\b|^\s*(?:is|are)?\s*(?:unconfirmed|unverified|unknown)\b/i;

/** Where a statement stops applying: a new sentence, `;`, or a line break. */
const SENTENCE_BREAK = /(?<=[.!?])\s+|[;\n]+/g;
/** A contrast word starts a new clause, so "not exploited but X is" is read as two statements. */
const CLAUSE_BREAK = /\b(?:but|however|although|whereas)\b/gi;
/** Boundaries inside a clause that end the reach of a negation word. */
const SCOPE_BOUNDARY = /[,:()–—]|\s-\s/g;
/** How far apart (in characters) a CVE id and its phrase may be. */
const MAX_DISTANCE = 200;

export interface ExploitationSignal {
  /** The CVE (or EUVD) mention the statement is about. */
  mention: Mention;
  /** The first phrase found (by position). */
  phrase: string;
  /** Every distinct phrase label found in the same clause. */
  phrases: string[];
  /** Where those phrases stand in the text, so the UI can mark the words that were read. */
  spans: { start: number; end: number }[];
  /** The whole sentence, for the evidence excerpt. */
  sentence: string;
}

interface Range {
  start: number;
  end: number;
}

/** Split text into non-empty ranges around the matches of a global regex. */
function splitRanges(text: string, start: number, end: number, breaker: RegExp): Range[] {
  const ranges: Range[] = [];
  let from = start;
  for (const m of text.slice(start, end).matchAll(breaker)) {
    const at = start + (m.index ?? 0);
    if (at > from) ranges.push({ start: from, end: at });
    from = at + m[0].length;
  }
  if (end > from) ranges.push({ start: from, end });
  return ranges.filter((r) => text.slice(r.start, r.end).trim() !== '');
}

/** Is the phrase cancelled by negation, doubt or hedging around it? */
function isCancelled(text: string, clause: Range, phraseStart: number, phraseEnd: number): boolean {
  // Look back only to the last boundary (comma, colon, bracket, dash) in this clause.
  let scopeStart = clause.start;
  for (const b of text.slice(clause.start, phraseStart).matchAll(SCOPE_BOUNDARY)) {
    scopeStart = clause.start + (b.index ?? 0) + b[0].length;
  }
  const before = text.slice(scopeStart, phraseStart);
  if (CANCEL_BEFORE.test(before) || MAY_MODAL.test(before)) return true;
  return CANCEL_AFTER.test(text.slice(phraseEnd, Math.min(clause.end, phraseEnd + 60)));
}

/**
 * For each CVE mention, decide whether the text says it is being exploited.
 * Rules: the phrase and the id are in the same clause of the same sentence (at most
 * 200 characters apart); questions are skipped; negated, doubtful or hedged phrases are
 * skipped. Limitation: "CVE-A is patched, CVE-B and CVE-C are exploited" is read per
 * clause, so a clause naming several ids credits all of them. The result is `inferred`
 * evidence that a human reviews (the ASSESSED rung).
 */
export function findExploitationSignals(text: string, mentions: Mention[]): ExploitationSignal[] {
  // Curly apostrophes become straight ones (same length, so offsets stay valid).
  const norm = text.replace(/[‘’]/g, "'");
  const sentences = splitRanges(norm, 0, norm.length, SENTENCE_BREAK);
  const signals: ExploitationSignal[] = [];

  for (const mention of mentions) {
    const sentence = sentences.find((s) => mention.start >= s.start && mention.start < s.end);
    if (!sentence) continue;
    const sentenceText = norm.slice(sentence.start, sentence.end).trim();
    if (sentenceText.endsWith('?')) continue; // a question is not a statement

    const clause = splitRanges(norm, sentence.start, sentence.end, CLAUSE_BREAK).find(
      (c) => mention.start >= c.start && mention.start < c.end,
    );
    if (!clause) continue;

    // Collect every phrase in this clause, in order of position.
    const found: { label: string; start: number; end: number }[] = [];
    for (const { label, pattern } of EXPLOITATION_PHRASES) {
      for (const m of norm.slice(clause.start, clause.end).matchAll(pattern)) {
        const start = clause.start + (m.index ?? 0);
        found.push({ label, start, end: start + m[0].length });
      }
    }
    found.sort((a, b) => a.start - b.start);

    const usable = found.filter((f) => {
      const distance = f.start >= mention.end ? f.start - mention.end : Math.max(0, mention.start - f.end);
      return distance <= MAX_DISTANCE && !isCancelled(norm, clause, f.start, f.end);
    });
    if (usable.length === 0) continue;
    signals.push({
      mention,
      phrase: usable[0]!.label,
      phrases: [...new Set(usable.map((u) => u.label))],
      spans: usable.map(({ start, end }) => ({ start, end })),
      sentence: sentenceText,
    });
  }
  return signals;
}

// ---------------------------------------------------------------------------
// Building evidence
// ---------------------------------------------------------------------------

/** Everything the caller knows about a piece of text that comes from Jira or Confluence. */
export interface TextSource {
  productKey: string;
  source: Source;
  ref: EvidenceRef;
  /** UTC ISO time FROM THE SOURCE SYSTEM (comment created, page version createdAt, ...). */
  observedAt: string;
  precision?: Precision;
  actor?: string;
  actorId?: string;
}

/** Cut a sentence down to the 240 characters evidence may keep. */
function clip(sentence: string): string {
  const flat = sentence.replace(/\s+/g, ' ').trim();
  return flat.length <= 240 ? flat : `${flat.slice(0, 239)}…`;
}

/**
 * Turn the text of one Jira or Confluence item into evidence.
 *  - one MENTIONED item per CVE (however often it appears), `direct`;
 *  - plus one EXPLOITED item per CVE whose wording says so, `inferred`.
 * `resolveAlias` maps an EUVD id to its CVE id (the feed knows this); EUVD ids it
 * cannot map are returned in `unresolved` so nothing is guessed.
 */
export function evidenceFromText(
  text: string,
  src: TextSource,
  resolveAlias?: (euvdId: string) => string | undefined,
): { evidence: Evidence[]; unresolved: string[] } {
  parseUtcIso(src.observedAt, 'observedAt');
  const mentions = extractIds(text);
  const unresolved: string[] = [];

  /** The CVE id a mention stands for, or undefined if it cannot be mapped. */
  const toCve = (m: Mention): string | undefined => {
    if (m.kind === 'CVE') return m.id;
    const mapped = resolveAlias?.(m.id)?.toUpperCase();
    if (!mapped || !/^CVE-\d{4}-\d{4,7}$/.test(mapped)) {
      if (!unresolved.includes(m.id)) unresolved.push(m.id);
      return undefined;
    }
    return mapped;
  };

  const make = (cveId: string, kind: EvidenceKind, basis: 'direct' | 'inferred', excerpt: string): Evidence => ({
    id: evidenceId({ ...src, cveId, kind }),
    cveId,
    productKey: src.productKey,
    kind,
    source: src.source,
    ref: src.ref,
    observedAt: src.observedAt,
    precision: src.precision ?? 'instant',
    ...(src.actor ? { actor: src.actor } : {}),
    ...(src.actorId ? { actorId: src.actorId } : {}),
    excerpt,
    basis,
  });

  const evidence: Evidence[] = [];
  const mentioned = new Set<string>();
  for (const m of mentions) {
    const cveId = toCve(m);
    if (cveId && !mentioned.has(cveId)) {
      mentioned.add(cveId);
      evidence.push(make(cveId, 'MENTIONED', 'direct', m.excerpt));
    }
  }
  const exploited = new Set<string>();
  for (const signal of findExploitationSignals(text, mentions)) {
    const cveId = toCve(signal.mention);
    if (cveId && !exploited.has(cveId)) {
      exploited.add(cveId);
      evidence.push(make(cveId, 'EXPLOITED', 'inferred', clip(signal.sentence)));
    }
  }
  return { evidence, unresolved };
}

/** Where a feed entry links to (the feeds have no per-entry page we rely on). */
const FEED_URL: Record<'kev' | 'euvd', string> = {
  kev: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
  euvd: 'https://euvd.enisa.europa.eu/',
};

/** A KEV or EUVD "exploited" entry as the feed adapter reads it. */
export interface FeedEntry {
  source: 'kev' | 'euvd';
  cveId: string;
  /** KEV: `YYYY-MM-DD` (dateAdded). EUVD: a UTC ISO instant, or a date. */
  date: string;
  productKey: string;
  /** A short description to show with the entry (at most 240 characters). */
  excerpt?: string;
}

/**
 * Direct EXPLOITED evidence from a feed, dated by the feed's own date.
 * A bare date has no time of day, so it becomes the start of that UTC day with
 * precision `day` (shown as "on or before"). Anything else must be a UTC ISO instant.
 */
export function exploitedFromFeed(entry: FeedEntry): Evidence {
  const cveId = entry.cveId.toUpperCase();
  if (!/^CVE-\d{4}-\d{4,7}$/.test(cveId)) throw new Error(`invalid CVE id "${entry.cveId}"`);

  let observedAt: string;
  let precision: Precision;
  if (/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
    observedAt = `${entry.date}T00:00:00.000Z`;
    precision = 'day';
    // Rejects impossible dates such as 2026-02-31, which Date would silently roll over.
    const parsed = new Date(observedAt);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== entry.date) {
      throw new Error(`invalid feed date "${entry.date}"`);
    }
  } else if (isUtcIso(entry.date)) {
    observedAt = entry.date;
    precision = 'instant';
  } else {
    throw new Error(`invalid feed date "${entry.date}"`);
  }

  const ref: EvidenceRef = { url: FEED_URL[entry.source] };
  return {
    id: evidenceId({ productKey: entry.productKey, source: entry.source, ref, cveId, kind: 'EXPLOITED' }),
    cveId,
    productKey: entry.productKey,
    kind: 'EXPLOITED',
    source: entry.source,
    ref,
    observedAt,
    precision,
    ...(entry.excerpt ? { excerpt: entry.excerpt } : {}),
    basis: 'direct',
  };
}
