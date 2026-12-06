/**
 * CVE / EUVD identifier extraction (SPEC 2.5, goal G-1.1).
 *
 * Pure functions only: no `@forge/*` imports, no network, no clock. That keeps
 * this file fully unit-testable (CLAUDE.md rule 2). Adapters fetch Jira and
 * Confluence content and hand it to the functions below.
 *
 * The pipeline is always the same two steps:
 *   1. turn the source format into plain text
 *      (`adfToText` for Jira, `storageToText` for Confluence), then
 *   2. find identifiers in that text (`extractIds`).
 * `extractFromAdf` and `extractFromStorage` run both steps in one call.
 *
 * Offsets (`start`, `end`) always refer to the plain text produced by step 1,
 * not to the original ADF or storage markup.
 */

/** Which family an identifier belongs to. */
export type IdKind = 'CVE' | 'EUVD';

/** One identifier found in a piece of text. */
export interface Mention {
  /** Normalised upper-case id, e.g. `CVE-2024-3094`. */
  id: string;
  kind: IdKind;
  /** Offset of the first character in the plain text. */
  start: number;
  /** Offset just after the last character (like `String.slice`). */
  end: number;
  /** Up to 240 characters around the match, whitespace collapsed. */
  excerpt: string;
}

/** The longest excerpt we keep (SPEC 2.4 `Evidence.excerpt`). */
const MAX_EXCERPT_LENGTH = 240;

/**
 * Editors and chat tools often swap a plain "-" for a look-alike. We map these
 * to "-" before matching. Every one of them is a single UTF-16 character, so
 * replacing them never moves an offset.
 *   U+2010 hyphen, U+2011 non-breaking hyphen, U+2012 figure dash,
 *   U+2013 en dash, U+2014 em dash, U+2015 horizontal bar, U+2212 minus sign,
 *   U+FE58 small em dash, U+FE63 small hyphen-minus, U+FF0D full-width hyphen.
 */
const LOOKALIKE_HYPHENS = /[‐-―−﹘﹣－]/g;

/**
 * Matches `CVE-YYYY-NNNN` (4 to 7 digits) and `EUVD-YYYY-NNNN` (4 or more).
 *
 * Why lookarounds instead of `\b`: `\b` treats "_" as a word character, so it
 * would miss file names such as `report_CVE-2024-3094.pdf`. Instead we require
 * that the id is not glued to a preceding letter or digit, and not followed by
 * another digit. The second rule is what stops `CVE-2024-30940` from being
 * reported as `CVE-2024-3094`, and stops an 8-digit number from matching at all.
 */
const ID_PATTERN =
  /(?<![A-Za-z0-9])(?:(CVE)-\d{4}-\d{4,7}|(EUVD)-\d{4}-\d{4,})(?!\d)/gi;

/**
 * Build the excerpt for a match: the text on both sides, with runs of
 * whitespace collapsed. A "…" marks each end that was cut. The result is never
 * longer than MAX_EXCERPT_LENGTH.
 */
function buildExcerpt(text: string, start: number, end: number): string {
  // Characters we may keep on each side. We reserve 2 for the two "…" marks.
  const radius = Math.max(0, Math.floor((MAX_EXCERPT_LENGTH - (end - start) - 2) / 2));
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  const middle = text.slice(from, to).replace(/\s+/g, ' ').trim();
  return `${from > 0 ? '…' : ''}${middle}${to < text.length ? '…' : ''}`;
}

/**
 * Find every CVE and EUVD identifier in plain text, in order of appearance.
 * The same id is reported once per occurrence; use `uniqueIds` to de-duplicate.
 */
export function extractIds(text: string): Mention[] {
  const searchable = text.replace(LOOKALIKE_HYPHENS, '-');
  const mentions: Mention[] = [];

  // `matchAll` needs a fresh regex state per call, which a global regex
  // constant shared across calls would not give us, so it clones the pattern.
  for (const match of searchable.matchAll(ID_PATTERN)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    mentions.push({
      id: match[0].toUpperCase(),
      kind: match[1] ? 'CVE' : 'EUVD',
      start,
      end,
      // Cut the excerpt from the original text so it reads as the author wrote it.
      excerpt: buildExcerpt(text, start, end),
    });
  }
  return mentions;
}

/** Keep only the first occurrence of each id, preserving order. */
export function uniqueIds(mentions: Mention[]): Mention[] {
  const seen = new Set<string>();
  return mentions.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Jira: Atlassian Document Format (ADF)
// ---------------------------------------------------------------------------

/** The small part of an ADF node that we need. ADF is a tree of these. */
export interface AdfNode {
  type: string;
  /** Only present on the root `doc` node. */
  version?: number;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

/** ADF node types that start a new line of text when they end. */
const ADF_BLOCK_TYPES = new Set([
  'paragraph',
  'heading',
  'blockquote',
  'codeBlock',
  'panel',
  'rule',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'decisionList',
  'decisionItem',
  'table',
  'tableRow',
  'tableCell',
  'tableHeader',
  'expand',
  'nestedExpand',
  'layoutSection',
  'layoutColumn',
  'mediaSingle',
  'mediaGroup',
]);

/** Read a string attribute from an ADF node, or '' if it is missing. */
function stringAttr(node: AdfNode, name: string): string {
  const value = node.attrs?.[name];
  return typeof value === 'string' ? value : '';
}

/** Turn one ADF node (and everything below it) into plain text. */
function renderAdf(node: AdfNode): string {
  switch (node.type) {
    case 'text':
      // Marks (bold, links, ...) are ignored: only the visible text matters.
      return node.text ?? '';
    case 'hardBreak':
      return '\n';
    case 'mention':
      return stringAttr(node, 'text');
    case 'emoji':
      return stringAttr(node, 'text') || stringAttr(node, 'shortName');
    case 'status':
      return stringAttr(node, 'text');
    case 'inlineCard':
    case 'blockCard':
    case 'embedCard':
      // A pasted link such as an NVD advisory URL: the URL itself can hold the id.
      return `${stringAttr(node, 'url')}${ADF_BLOCK_TYPES.has(node.type) ? '\n' : ''}`;
    default: {
      // Unknown node types are still walked, so new ADF features do not hide text.
      const inner = (node.content ?? []).map(renderAdf).join('');
      return ADF_BLOCK_TYPES.has(node.type) ? `${inner}\n` : inner;
    }
  }
}

/** Plain text of a Jira description or comment body (ADF). */
export function adfToText(doc: AdfNode | null | undefined): string {
  return doc ? renderAdf(doc) : '';
}

/** Find identifiers in a Jira description or comment body (ADF). */
export function extractFromAdf(doc: AdfNode | null | undefined): Mention[] {
  return extractIds(adfToText(doc));
}

// ---------------------------------------------------------------------------
// Confluence: storage format (XHTML with extra `ac:` / `ri:` tags)
// ---------------------------------------------------------------------------

/** Tags that separate pieces of text; everything else (b, em, a, span...) is inline. */
const STORAGE_BLOCK_TAGS = new Set([
  'p', 'div', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'table', 'tr', 'td', 'th', 'blockquote', 'pre',
  'ac:structured-macro', 'ac:rich-text-body', 'ac:plain-text-body', 'ac:task', 'ac:task-body',
]);

/** Named entities that appear in storage format text. */
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decode `&amp;`, `&#45;`, `&#x2d;` and friends in one pass (no double decoding). */
function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|([a-zA-Z]+));/g, (whole, dec, hex, name) => {
    if (name) return NAMED_ENTITIES[name] ?? whole;
    const code = dec ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16);
    // Guard against values outside the Unicode range, which would throw.
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/**
 * One regex that walks the markup from left to right. Each match is exactly
 * one of: a CDATA section, a comment, a tag, or a run of text. Walking in one
 * pass matters: stripping tags first would also strip "tags" inside CDATA code.
 *   1 = CDATA content, 2 = "/" when closing tag, 3 = tag name, 4 = text
 */
const STORAGE_TOKEN =
  /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:.-]*)(?:[^>"']|"[^"]*"|'[^']*')*>|([^<]+)|</g;

/** Plain text of a Confluence page body in storage format. */
export function storageToText(storage: string): string {
  let text = '';
  for (const token of storage.matchAll(STORAGE_TOKEN)) {
    const [, cdata, , tagName, plain] = token;
    if (cdata !== undefined) {
      // Code macros keep their text in CDATA, which is not entity-encoded.
      text += cdata;
    } else if (tagName !== undefined) {
      if (STORAGE_BLOCK_TAGS.has(tagName.toLowerCase())) text += '\n';
    } else if (plain !== undefined) {
      text += decodeEntities(plain);
    }
  }
  return text;
}

/** Find identifiers in a Confluence page body in storage format. */
export function extractFromStorage(storage: string): Mention[] {
  return extractIds(storageToText(storage));
}
