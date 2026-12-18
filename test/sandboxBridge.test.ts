import { describe, expect, it } from 'vitest';
import { invoke, samplePanel, view, host } from '../static/ui/sandbox/bridge';

describe('browser sandbox bridge', () => {
  it('serves the sample case to the panel, with its 3d 4h gap', () => {
    const [c] = samplePanel().cases;
    expect(c?.cveId).toBe('CVE-2026-99001');
    expect(c?.gapMs).toBe((3 * 24 + 4) * 3_600_000);
  });

  it('gives the context of the surface being previewed', async () => {
    host.surface = 'page';
    expect((await view.getContext()).extension).toHaveProperty('content');
    host.surface = 'issue';
    expect((await view.getContext()).extension).toHaveProperty('issue');
  });

  it('refuses calls that need the real app', async () => {
    await expect(invoke('startAwareness')).rejects.toThrow('sandbox');
  });
});
