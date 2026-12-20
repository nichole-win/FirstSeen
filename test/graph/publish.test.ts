import { describe, expect, it } from 'vitest';
import { forgetConnection, publishCases, rememberConnection } from '../../src/graph/publish';
import { memoryKv } from '../../src/store/memoryKv';
import { saveEvidence, saveProduct, upsertCase } from '../../src/store/store';
import type { Evidence } from '../../src/core/types';

const SECRET = 'internal wording from a restricted ticket';
const evidence = (kind: Evidence['kind'], source: Evidence['source'], at: string): Evidence => ({
  id: `p:${source}:${kind}`, cveId: 'CVE-2026-48710', productKey: 'p', kind, source,
  ref: { url: '/browse/X-1', issueKey: 'X-1' }, observedAt: at, precision: 'instant', basis: 'direct', excerpt: SECRET,
});

async function setup() {
  const kv = memoryKv();
  await saveProduct(kv, { key: 'p', name: 'Gateway', jiraProjectKeys: [], confluenceSpaceKeys: [], sbom: {} });
  await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'p' });
  await saveEvidence(kv, evidence('MENTIONED', 'jira-comment', '2026-12-03T09:00:00.000Z'));
  await saveEvidence(kv, evidence('AFFECTS_PRODUCT', 'sbom', '2026-12-04T09:00:00.000Z'));
  await saveEvidence(kv, evidence('EXPLOITED', 'kev', '2026-12-02T00:00:00.000Z'));
  const sent: { objects: any[]; connectionId: string }[] = [];
  const deps = { kv, sequence: 7, caseUrl: (id: string) => `https://x.atlassian.net/jira/apps/a/e/case/${encodeURIComponent(id)}`,
    send: async (objects: any[], connectionId: string) => void sent.push({ objects, connectionId }) };
  return { kv, deps, sent };
}

describe('publishing cases to Teamwork Graph (G-15.1)', () => {
  it('sends nothing until an administrator has connected it', async () => {
    const { deps, sent } = await setup();
    expect(await publishCases(deps)).toBe(0);
    expect(sent).toEqual([]);
  });

  it('sends one summary per case, dated from the sources, with no source text', async () => {
    const { kv, deps, sent } = await setup();
    await rememberConnection(kv, 'conn-1');
    expect(await publishCases(deps)).toBe(1);
    expect(sent[0]!.connectionId).toBe('conn-1');
    const doc = sent[0]!.objects[0];
    expect(doc).toMatchObject({
      schemaVersion: '1.0', id: 'p_CVE-2026-48710', updateSequenceNumber: 7,
      displayName: 'CVE-2026-48710 in Gateway: reporting clocks',
      url: 'https://x.atlassian.net/jira/apps/a/e/case/p%3ACVE-2026-48710',
      createdAt: '2026-12-02T00:00:00.000Z', lastUpdatedAt: '2026-12-04T09:00:00.000Z',
    });
    const text = doc['atlassian:document'].content.text;
    expect(text).toContain('Arguable clock');
    expect(text).toContain('2026-12-04 09:00 UTC');
    expect(text).toContain('not legal advice');
    expect(JSON.stringify(doc)).not.toContain(SECRET);
    expect(JSON.stringify(doc)).not.toContain('X-1');
  });

  it('stops after the connection is removed, and leaves archived cases out', async () => {
    const { kv, deps, sent } = await setup();
    await rememberConnection(kv, 'conn-1');
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'p', archived: true } as never);
    expect(await publishCases(deps)).toBe(0);
    await forgetConnection(kv, 'conn-1');
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'p', archived: false } as never);
    expect(await publishCases(deps)).toBe(0);
    expect(sent).toEqual([]);
  });
});
