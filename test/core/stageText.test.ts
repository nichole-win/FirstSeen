import { describe, expect, it } from 'vitest';
import { stageText } from '../../src/core/stageText';

describe('stageText', () => {
  it('lists every field and marks the ones a person must write', () => {
    expect(stageText([
      { label: 'Vulnerability', value: 'CVE-2026-1', needsInput: false },
      { label: 'Member States', value: '', needsInput: true },
    ])).toBe('Vulnerability:\nCVE-2026-1\n\nMember States:\n[fill in]');
  });
});
