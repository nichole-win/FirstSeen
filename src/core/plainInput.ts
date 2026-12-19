/**
 * Forgiving input for the setup form (goal G-13.2): a person types a product name and pastes
 * a page address, and these turn them into the key and the page id that validateProduct wants.
 * Pure code.
 */

/**
 * "Heatwise TH-200" -> "heatwise-th-200". A name with no Latin letters or digits still needs
 * a key, so it falls back to "product". A key already in `taken` gets "-2", "-3" and so on,
 * so a new product can never overwrite an old one. Empty only when the name is empty.
 */
export function keyFromName(name: string, taken: string[] = []): string {
  if (!name.trim()) return '';
  const key = name
    .normalize('NFKD') // split "ä" into "a" + a mark, then drop the mark
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  const base = key || 'product';
  let unique = base;
  // Shorten the base so that the number still fits inside 40 characters.
  for (let n = 2; taken.includes(unique); n++) unique = `${base.slice(0, 39 - String(n).length).replace(/-+$/, '')}-${n}`;
  return unique;
}

/** The page id inside a pasted Confluence address; anything else is returned trimmed. */
export function pageIdFrom(input: string): string {
  const text = input.trim();
  const found = /\/pages\/(?:edit-v2\/)?(\d+)/.exec(text) ?? /[?&]pageId=(\d+)/.exec(text);
  return found?.[1] ?? text;
}
