import { describe, expect, it } from 'vitest';
import { keyFromName, pageIdFrom } from '../../src/core/plainInput';
import { validateProduct } from '../../src/core/product';

describe('keyFromName', () => {
  it('turns a product name into a valid key', () => {
    expect(keyFromName('Heatwise TH-200')).toBe('heatwise-th-200');
    expect(keyFromName('  Zähler 3000 (EU)!  ')).toBe('zahler-3000-eu');
  });
  it('keeps to 40 characters without a trailing dash', () => {
    const key = keyFromName('a'.repeat(39) + ' tail');
    expect(key).toBe('a'.repeat(39));
  });
  it('gives the validator a key it accepts, even for a name with no Latin letters', () => {
    for (const name of ['Heatwise', '温度計', '---']) {
      expect(validateProduct({ key: keyFromName(name), name, jiraProjectKeys: 'ABC' }).ok).toBe(true);
    }
  });
  it('never reuses the key of a product that already exists', () => {
    expect(keyFromName('Heatwise', ['heatwise', 'heatwise-2'])).toBe('heatwise-3');
    expect(keyFromName('a'.repeat(40), ['a'.repeat(40)])).toBe('a'.repeat(38) + '-2');
  });
  it('is empty for an empty name', () => expect(keyFromName('  ')).toBe(''));
});

describe('pageIdFrom', () => {
  it('reads the number out of a pasted page address', () => {
    expect(pageIdFrom('https://x.atlassian.net/wiki/spaces/DOCS/pages/4128769/Parts+list')).toBe('4128769');
    expect(pageIdFrom('https://x.atlassian.net/wiki/spaces/~71/pages/edit-v2/196611?draftShareId=ab')).toBe('196611');
    expect(pageIdFrom('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=55')).toBe('55');
  });
  it('leaves a number, or anything it does not recognise, as typed', () => {
    expect(pageIdFrom(' 4128769 ')).toBe('4128769');
    expect(pageIdFrom('not a page')).toBe('not a page');
  });
});
