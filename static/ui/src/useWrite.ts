import { useEffect, useState } from 'react';
import type { CaseDetail } from '../../../src/resolvers/types';

/** What every part of the case view receives. */
export interface WriteProps {
  detail: CaseDetail;
  viewer: { isAdmin: boolean; accountId?: string };
  siteUrl?: string;
  /** The read-only sample case (G-7.10): nothing is stored, links are off, every write control is disabled. */
  sample?: boolean;
  onChanged: (detail: CaseDetail | null) => void;
  onError: (message: string) => void;
  /** Opens Setup & scan; absent on samples. */
  onSetup?: () => void;
}

/** Run a write, hand back the recomputed case, report a failure in plain words. */
export function useWrite(props: Pick<WriteProps, 'onChanged' | 'onError'>) {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ detail: CaseDetail | null }>) => {
    setBusy(true);
    try {
      props.onChanged((await work()).detail);
    } catch (e) {
      props.onError(String(e).replace(/^Error: /, ''));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/**
 * The browser's current time in milliseconds, refreshed every minute. DISPLAY ONLY (how far
 * away a deadline is): it never dates evidence.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
