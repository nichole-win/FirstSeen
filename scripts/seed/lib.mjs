// Pure helpers for the seed script (no network), so they can be unit tested.

const escapeXml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Turn story blocks ({p} or {code}) into Confluence storage format. */
export function toStorage(blocks) {
  return blocks
    .map((block) => {
      if (block.code === undefined) return `<p>${escapeXml(block.p)}</p>`;
      // CDATA cannot contain "]]>", so split it if it ever appears.
      const code = block.code.replaceAll(']]>', ']]]]><![CDATA[>');
      return `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${code}]]></ac:plain-text-body></ac:structured-macro>`;
    })
    .join('');
}

/** Minimal Atlassian Document Format for one paragraph (Jira REST v3). */
export function toAdf(text) {
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}

/**
 * Decide what to run now. A story day is "complete" when all its steps are done,
 * so a run that failed half way resumes the same day. Only one story day per
 * calendar date, because the point is that real days pass between them.
 */
export function nextDay(story, state, today, force = false) {
  const day = story.days.find((d) => d.steps.some((s) => !state.done.includes(s.id)));
  if (!day) return { status: 'finished' };
  const resuming = day.steps.some((s) => state.done.includes(s.id));
  if (!force && !resuming && state.runDates.includes(today)) return { status: 'already-ran-today' };
  return { status: 'run', day, steps: day.steps.filter((s) => !state.done.includes(s.id)) };
}
