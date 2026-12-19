/**
 * Weekly personal data report (goal G-9.5).
 *
 * The app keeps account ids (who accepted or rejected evidence, who marked a report submitted,
 * who wrote a piece of evidence) and, beside the last one, a display name. Atlassian requires
 * apps that store these to report the ids and then erase what it says to:
 *   closed  -> the person's account is gone: erase the name and the id. The decision and its
 *              time stay, with `by: 'erased'`, so the audit trail keeps its shape.
 *   updated -> our copy of the profile is stale: erase the name. A later scan reads it again.
 * A name with no account id could never be erased this way, so it is removed outright.
 *
 * `account:<id>` records when we first reported holding that id (`updatedAt` in the report).
 * The reporting call is injected, so this is testable without Forge.
 */
import type { Case, Evidence } from '../core/types';
import type { KvStore } from '../store/kv';
import { keys, listAllEvidence, listCases } from '../store/store';

export interface PersonalDataDeps {
  kv: KvStore;
  now: () => string;
  report: (accounts: { accountId: string; updatedAt: string }[]) => Promise<{ accountId: string; status: 'updated' | 'closed' }[]>;
}

const ERASED = 'erased';
const real = (id: string | undefined): id is string => !!id && id !== ERASED && id !== 'unknown';
const accountKey = (id: string) => `account:${id.replace(/[^a-zA-Z0-9._#-]/g, '#')}`;

export async function runPersonalDataReport({ kv, now, report }: PersonalDataDeps) {
  const evidence = await listAllEvidence(kv);
  const cases = await listCases(kv);

  const ids = new Set<string>();
  for (const e of evidence) for (const id of [e.actorId, e.assessment?.by]) if (real(id)) ids.add(id);
  for (const c of cases) for (const s of Object.values(c.submissions ?? {})) if (real(s?.by)) ids.add(s.by);

  const accounts: { accountId: string; updatedAt: string }[] = [];
  for (const accountId of ids) {
    let seen = await kv.get<{ updatedAt: string }>(accountKey(accountId));
    if (!seen) {
      seen = { updatedAt: now() };
      await kv.set(accountKey(accountId), seen);
    }
    accounts.push({ accountId, updatedAt: seen.updatedAt });
  }
  const answers = accounts.length ? await report(accounts) : [];
  const closed = new Set(answers.filter((a) => a.status === 'closed').map((a) => a.accountId));
  const stale = new Set(answers.filter((a) => a.status === 'updated').map((a) => a.accountId));

  let unnamed = 0;
  for (const e of evidence) {
    const next: Evidence = { ...e };
    let changed = false;
    if (e.actor && (!e.actorId || closed.has(e.actorId) || stale.has(e.actorId))) {
      delete next.actor;
      if (!e.actorId) unnamed++;
      changed = true;
    }
    if (e.actorId && closed.has(e.actorId)) {
      delete next.actorId;
      changed = true;
    }
    if (e.assessment && closed.has(e.assessment.by)) {
      next.assessment = { ...e.assessment, by: ERASED };
      changed = true;
    }
    if (changed) await kv.set(keys.evidence(e.cveId, e.id), next);
  }
  for (const c of cases) {
    const entries = Object.entries(c.submissions ?? {});
    if (!entries.some(([, s]) => s && closed.has(s.by))) continue;
    const submissions = Object.fromEntries(entries.map(([k, s]) => [k, s && closed.has(s.by) ? { ...s, by: ERASED } : s])) as Case['submissions'];
    await kv.set(keys.case(c.productKey, c.cveId), { ...c, submissions });
  }
  for (const id of closed) await kv.delete(accountKey(id));
  for (const id of stale) await kv.set(accountKey(id), { updatedAt: now() });

  return { reported: accounts.length, erased: closed.size, refreshed: stale.size, unnamed };
}
