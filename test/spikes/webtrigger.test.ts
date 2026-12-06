// Tests the spike web trigger's routing and its secret check. The spikes that
// need the network are not run here.
import { describe, expect, it } from 'vitest';
import type { WebTriggerRequest } from '@forge/api';
import { isAuthorised } from '../../src/spikes/auth';
import { handler } from '../../src/spikes/webtrigger';

const request = (query: Record<string, string[]> = {}, headers: Record<string, string[]> = {}) =>
  ({ method: 'GET', body: '', path: '', headers, queryParameters: query }) as WebTriggerRequest;

describe('spike webtrigger', () => {
  it('answers ping with { ok: true }', async () => {
    const res = await handler(request());
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body!)).toEqual({ ok: true });
  });

  it('refuses other spikes without the secret', async () => {
    const res = await handler(request({ spike: ['osv'] }));
    expect(res.statusCode).toBe(401);
  });

  it('never authorises when no secret is configured', () => {
    expect(isAuthorised(request({}, { 'x-spike-secret': [''] }), undefined)).toBe(false);
    expect(isAuthorised(request({}, { 'x-spike-secret': [''] }), '')).toBe(false);
  });

  it('accepts the right secret whatever the header capitalisation', () => {
    expect(isAuthorised(request({}, { 'X-Spike-Secret': ['abc'] }), 'abc')).toBe(true);
    expect(isAuthorised(request({}, { 'x-spike-secret': ['abd'] }), 'abc')).toBe(false);
  });
});

describe('jira search spike queries', () => {
  it('builds phrase queries for the target id and rejects odd project keys', async () => {
    const { buildQueries } = await import('../../src/spikes/jiraSearch');
    expect(buildQueries('FS').textPhrase).toBe('project = FS AND text ~ "\\"CVE-2024-3094\\""');
    expect(() => buildQueries('FS OR 1=1')).toThrow();
    expect(() => buildQueries('')).toThrow();
  });
});

describe('confluence search spike queries', () => {
  it('builds space-limited CQL and rejects odd space keys', async () => {
    const { buildCql } = await import('../../src/spikes/confluenceSearch');
    expect(buildCql('FSSPIKE').textPhrase).toBe('space = "FSSPIKE" AND type = page AND text ~ "\\"CVE-2024-3094\\""');
    expect(() => buildCql('X" OR space = "Y')).toThrow();
  });
});

describe('confluence versions spike', () => {
  it('only accepts numeric page ids', async () => {
    const { runConfluenceVersionsSpike } = await import('../../src/spikes/confluenceVersions');
    await expect(runConfluenceVersionsSpike('123/../456')).rejects.toThrow();
    await expect(runConfluenceVersionsSpike('')).rejects.toThrow();
  });
});
