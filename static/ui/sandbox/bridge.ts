/**
 * A stand-in for `@forge/bridge`, used ONLY by the browser sandbox (vite.sandbox.config.ts
 * aliases the import to this file). The Forge build never sees it.
 *
 * It answers just what the reused components ask in sample mode: the context of the issue panel
 * or byline popup, the panel data, and navigation back to the FirstSeen page. Everything else
 * fails loudly, so a missing piece is visible instead of silently doing nothing.
 */
import { sampleDetail } from '../../../src/resolvers/sample';
import type { IssuePanelResponse } from '../../../src/resolvers/types';

/** Which Atlassian surface is being previewed; the sandbox shell sets it before mounting a panel. */
export const host: { surface: 'issue' | 'page'; openFirstSeen: () => void } = {
  surface: 'issue',
  openFirstSeen: () => undefined,
};

/** The sample case in the shape the issue panel and byline popup receive. */
export function samplePanel(): IssuePanelResponse {
  const d = sampleDetail();
  return {
    cases: [{ id: d.id, cveId: d.cveId, productName: d.productName, gapMs: d.gapMs, arguable: d.arguable, started: d.started, unreviewed: d.unreviewed }],
  };
}

export async function invoke(name: string): Promise<unknown> {
  if (name === 'getIssuePanel' || name === 'getPagePanel') return samplePanel();
  throw new Error(`"${name}" needs the installed Forge app; the sandbox is read-only sample data.`);
}

export const view = {
  getContext: async () => ({
    extension: host.surface === 'page' ? { content: { id: 'sample-page' } } : { issue: { key: 'SAMPLE-12' } },
  }),
};

export const router = {
  navigate: async () => host.openFirstSeen(),
  // Sample sources are not links, so there is never anything to open.
  open: async () => undefined,
};
