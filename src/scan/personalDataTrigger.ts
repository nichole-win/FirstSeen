/**
 * Forge entry point for the weekly personal data report (goal G-9.5). The logic is in
 * personalData.ts. `privacy.reportPersonalData` needs the `report:personal-data` scope.
 */
import { privacy } from '@forge/api';
import { forgeKv } from '../store/forgeKv';
import { runPersonalDataReport } from './personalData';

export async function handler(): Promise<void> {
  const r = await runPersonalDataReport({ kv: forgeKv, now: () => new Date().toISOString(), report: (accounts) => privacy.reportPersonalData(accounts) });
  // Counts only: never account ids or names in logs.
  console.log(`personal-data: reported=${r.reported} erased=${r.erased} refreshed=${r.refreshed} unnamed=${r.unnamed}`);
}
