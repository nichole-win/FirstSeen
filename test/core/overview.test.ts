import { describe, expect, it } from 'vitest';
import { overview, type OverviewCase } from '../../src/core/overview';

const H = 3_600_000;
const NOW = Date.parse('2026-12-21T12:00:00.000Z');
const clock = (hoursAgo: number) => ({ at: new Date(NOW - hoursAgo * H).toISOString(), approximate: false, deadlines: {} as never });
const c = (id: string, extra: Partial<OverviewCase> = {}): OverviewCase => ({ id: `p:${id}`, cveId: id, productName: 'Heatwise', ...extra });

describe('overview for a manager (G-22.3)', () => {
  it('sums the silence of open cases, worst first', () => {
    const o = overview([
      c('CVE-1', { arguable: clock(10) }),
      c('CVE-2', { arguable: clock(100) }),
      c('CVE-3'),
      c('CVE-4', { arguable: clock(30) }),
    ], NOW);
    expect(o.rows.map((r) => r.cveId)).toEqual(['CVE-2', 'CVE-4', 'CVE-1', 'CVE-3']);
    expect([o.open, o.late, o.inTime, o.waiting]).toEqual([4, 2, 1, 1]);
    expect(o.totalSilenceMs).toBe(140 * H);
    expect(o.longest?.cveId).toBe('CVE-2');
  });

  it('silence ends when someone said "we know"', () => {
    const said = new Date(NOW - 90 * H).toISOString();
    const o = overview([c('CVE-1', { arguable: clock(100), startedAt: said })], NOW);
    expect(o.rows[0]).toMatchObject({ silenceMs: 10 * H, state: 'inTime', said: true });
  });

  it('leaves archived cases out and counts the issues FirstSeen opened', () => {
    const o = overview([
      c('CVE-1', { arguable: clock(5), alertIssue: 'CLSD-7' }),
      c('CVE-2', { arguable: clock(500), archived: true, alertIssue: 'CLSD-8' }),
      { ...c('CVE-3'), productName: 'Dashboard' },
    ], NOW);
    expect(o.open).toBe(2);
    expect(o.told).toBe(1);
    expect(o.products).toBe(2);
    expect(o.totalSilenceMs).toBe(5 * H);
  });

  it('with no clocks there is no longest case', () => {
    const o = overview([c('CVE-1')], NOW);
    expect(o.longest).toBeUndefined();
    expect(o.totalSilenceMs).toBe(0);
  });
});
