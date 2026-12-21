import { invoke, router, view } from '@forge/bridge';
import type { DemoResult, DemoTargets } from '../../../src/resolvers/demo';
import type { AlertSettings } from '../../../src/store/alertRecords';
import type { CaseResponse, CasesResponse, IssuePanelResponse, Packet, Product, ScanProgress } from '../../../src/resolvers/types';

/** Typed calls to the resolver functions defined in src/resolvers/index.ts. */
const call = <T>(name: string, payload?: Record<string, unknown>) => invoke(name, payload) as Promise<T>;

export const getCases = () => call<CasesResponse>('getCases');
export const getCase = (id: string) => call<CaseResponse>('getCase', { id });
export const getIssuePanel = (issueKey: string) => call<IssuePanelResponse>('getIssuePanel', { issueKey });
export const getPagePanel = (pageId: string) => call<IssuePanelResponse>('getPagePanel', { pageId });
export const assess = (id: string, evidenceId: string, decision: 'accepted' | 'rejected' | 'clear', reason?: string) =>
  call<CaseResponse>('assess', { id, evidenceId, decision, reason });
export const startAwareness = (id: string) => call<CaseResponse>('startAwareness', { id });
export const undoAwareness = (id: string) => call<CaseResponse>('undoAwareness', { id });
export const setArchived = (id: string, archived: boolean) => call<CaseResponse>('setArchived', { id, archived });
export const setSubmitted = (id: string, stage: 'ew24' | 'notif72' | 'final14', submitted: boolean) => call<CaseResponse>('setSubmitted', { id, stage, submitted });
export const setCorrectiveDate = (id: string, date: string | null) => call<CaseResponse>('setCorrectiveDate', { id, date });
/** Creates the Jira issue of a case as the person pressing the button (G-18.1). */
export const createIssue = (id: string) => call<CaseResponse>('createIssue', { id });
export const getAlerts = (productKey: string) => call<{ alerts: AlertSettings | null }>('getAlerts', { productKey });
export const setAlerts = (productKey: string, projectKey: string | null) => call<{ alerts: AlertSettings | null }>('setAlerts', { productKey, projectKey });
export const getPacket = async (id: string, siteUrl?: string): Promise<Packet | null> => {
  const p = await call<Packet | null>('getPacket', { id, siteUrl });
  return p && Array.isArray(p.fields) ? p : null; // invoke turns null into {}
};
export const saveProduct = (product: Record<string, unknown>) =>
  call<{ ok: true; product: Product } | { ok: false; errors: string[] }>('saveProduct', product);
export const startScan = (productKey: string) => call<{ jobId: string }>('startScan', { productKey });
/** Forge's invoke turns a resolver's `null` into `{}`, so "no scan yet" must be detected by shape. */
export const getScanProgress = async (productKey: string): Promise<ScanProgress | null> => {
  const p = await call<ScanProgress | null>('getScanProgress', { productKey });
  return p && p.productKey ? p : null;
};

export const getDemoTargets = () => call<DemoTargets>('getDemoTargets');
export const createDemo = (projectKey: string, spaceKey: string) => call<DemoResult>('createDemo', { projectKey, spaceKey });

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
