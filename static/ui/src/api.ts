import { invoke, router, view } from '@forge/bridge';
import type { CaseResponse, CasesResponse, Packet, Product, ScanProgress } from '../../../src/resolvers/types';

/** Typed calls to the resolver functions defined in src/resolvers/index.ts. */
const call = <T>(name: string, payload?: Record<string, unknown>) => invoke(name, payload) as Promise<T>;

export const getCases = () => call<CasesResponse>('getCases');
export const getCase = (id: string) => call<CaseResponse>('getCase', { id });
export const assess = (id: string, evidenceId: string, decision: 'accepted' | 'rejected' | 'clear', reason?: string) =>
  call<CaseResponse>('assess', { id, evidenceId, decision, reason });
export const startAwareness = (id: string) => call<CaseResponse>('startAwareness', { id });
export const setCorrectiveDate = (id: string, date: string | null) => call<CaseResponse>('setCorrectiveDate', { id, date });
export const getPacket = (id: string, siteUrl?: string) => call<Packet | null>('getPacket', { id, siteUrl });
export const saveProduct = (product: Record<string, unknown>) =>
  call<{ ok: true; product: Product } | { ok: false; errors: string[] }>('saveProduct', product);
export const startScan = (productKey: string) => call<{ jobId: string }>('startScan', { productKey });
export const getScanProgress = (productKey: string) => call<ScanProgress | null>('getScanProgress', { productKey });

/** The Jira site address (https://<site>.atlassian.net), if Forge tells us. */
export async function getSiteUrl(): Promise<string | undefined> {
  try {
    return ((await view.getContext()) as { siteUrl?: string }).siteUrl;
  } catch {
    return undefined;
  }
}

/** Open a Jira or Confluence page. Relative paths ("/browse/KEY-1") open without a prompt. */
export const openLink = (url: string) => router.open(url).catch(() => undefined);
