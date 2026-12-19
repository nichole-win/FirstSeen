import { describe, expect, it } from 'vitest';
import { validateProduct } from '../../src/core/product';

const good = { key: 'th-200', name: 'Heatwise TH-200', version: '2.4.0', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } };

describe('validateProduct', () => {
  it('accepts a good product and returns a clean copy', () => {
    expect(validateProduct(good)).toEqual({ ok: true, product: good });
  });
  it('accepts comma or space separated text, trims, upper-cases Jira keys and removes repeats', () => {
    const r = validateProduct({ ...good, jiraProjectKeys: ' fsdemo, FSDEMO  ops ', confluenceSpaceKeys: 'FSDEMO,FSDEMO' });
    expect(r).toMatchObject({ ok: true, product: { jiraProjectKeys: ['FSDEMO', 'OPS'], confluenceSpaceKeys: ['FSDEMO'] } });
  });
  it('allows a product without an SBOM page (mentions only) and leaves version out when empty', () => {
    const r = validateProduct({ ...good, version: '', sbom: {} });
    expect(r).toEqual({ ok: true, product: { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: {} } });
  });
  it.each([
    [{ ...good, key: 'Bad Key!' }, /Product ID:/],
    [{ ...good, key: '' }, /Product ID:/],
    [{ ...good, name: '' }, /Product name:/],
    [{ ...good, jiraProjectKeys: ['A B OR 1=1'] }, /Jira project key/],
    [{ ...good, confluenceSpaceKeys: ['X" OR space = "Y'] }, /space key/],
    [{ ...good, jiraProjectKeys: [], confluenceSpaceKeys: [] }, /at least one/],
    [{ ...good, sbom: { pageId: '12/../3' } }, /Parts list/],
    [{ ...good, sbom: { issueKey: 'FS-1' } }, /Confluence page/],
    [null, /Product ID:/],
  ])('rejects %j', (input, message) => {
    const r = validateProduct(input);
    expect(r.ok).toBe(false);
    expect((r as { errors: string[] }).errors.join(' ')).toMatch(message);
  });
  it('reports every problem at once', () => {
    const r = validateProduct({ key: '', name: '', jiraProjectKeys: [], confluenceSpaceKeys: [] });
    expect((r as { errors: string[] }).errors.length).toBeGreaterThanOrEqual(3);
  });
});
