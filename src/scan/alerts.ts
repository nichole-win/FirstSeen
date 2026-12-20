/**
 * Opening the Jira issue (goal G-18.1). Two ways in:
 *  - a person presses "Create Jira issue" on a case (made as that person), or
 *  - an administrator turned alerts on for a product, and the evidence for a case lines up
 *    (made as the app, from the live triggers and at the end of a scan).
 *
 * One issue per case, ever: the record is claimed with "fail if it exists" BEFORE Jira is called,
 * so two events arriving together cannot open two issues.
 * Turning alerts on does not open issues for cases that are already on the list: those are marked
 * as known, so a site with twenty old cases is not flooded.
 *
 * Storage: `alerts:<productKey>` is the setting, `alert:<productKey>:<cveId>` the record.
 */
import { alertKind, alertText, type AlertKind } from '../core/alert';
import type { Evidence } from '../core/types';
import { loadCases, loadDetail } from '../resolvers/cases';
import type { CaseDetail } from '../resolvers/types';
import type { KvStore } from '../store/kv';
import { alertRecordKey, alertSettingsKey, type AlertRecord, type AlertSettings } from '../store/alertRecords';
import { getProduct } from '../store/store';
import { getProgress } from './scanner';

/** One Jira REST call that returns parsed JSON and throws a readable Error on failure. */
export type JiraApi = (method: 'GET' | 'POST', path: string, body?: unknown) => Promise<any>;

export interface AlertDeps {
  kv: KvStore;
  jira: JiraApi;
  /** Milliseconds. Dates the app's own action and says what is overdue; never dates evidence. */
  now(): number;
}

/** A claim without an issue this old was lost (the run died): it may be tried again. */
const LOST_MS = 10 * 60_000;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

/**
 * Which type to create. Not every project has "Task". Then take an ordinary work item (hierarchy
 * level 0): Jira may list Epic (level 1) first, and an epic is an odd home for a small check.
 */
export function issueTypeOf(project: any): { id: string } | undefined {
  const types: any[] = (project?.issueTypes ?? []).filter((t: any) => !t.subtask);
  return types.find((t) => t.name === 'Task') ?? types.find((t) => t.hierarchyLevel === 0) ?? types[0];
}

/** Paragraphs in Atlassian Document Format (Jira REST v3). */
export const adfOf = (lines: string[]) => ({ type: 'doc', version: 1, content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });

async function createIssue(deps: AlertDeps, detail: CaseDetail, projectKey: string): Promise<string> {
  if (!PROJECT_KEY.test(projectKey)) throw new Error('Choose a Jira project.');
  const type = issueTypeOf(await deps.jira('GET', `/rest/api/3/project/${projectKey}`));
  if (!type) throw new Error(`Project ${projectKey} has no issue type to create.`);
  const text = alertText({ cveId: detail.cveId, productName: detail.productName, arguable: detail.clocks.arguable }, deps.now());
  const fields = { project: { key: projectKey }, issuetype: { id: type.id }, summary: text.summary, description: adfOf(text.lines) };
  if (text.dueDate) {
    try {
      return String((await deps.jira('POST', '/rest/api/3/issue', { fields: { ...fields, duedate: text.dueDate } })).key);
    } catch (e) {
      // Some projects do not have the due date field on their create screen. The deadline is in
      // the summary and the text as well, so the issue is still worth making without it.
      if (!/duedate/i.test(String(e))) throw e;
    }
  }
  return String((await deps.jira('POST', '/rest/api/3/issue', { fields })).key);
}

/** Open the one issue of a case. Returns its key, or undefined when another run is doing it. */
async function openOnce(deps: AlertDeps, detail: CaseDetail, projectKey: string, kind: AlertKind, replaceKnown: boolean): Promise<string | undefined> {
  const key = alertRecordKey(detail.productKey, detail.cveId);
  const old = await deps.kv.get<AlertRecord>(key);
  if (old?.issueKey) return old.issueKey;
  if (old) {
    const lost = !old.known && deps.now() - old.at > LOST_MS;
    if (!lost && !(old.known && replaceKnown)) return undefined;
    await deps.kv.delete(key);
  }
  const record: AlertRecord = { at: deps.now(), kind };
  if (!(await deps.kv.setIfAbsent(key, record))) return undefined;
  try {
    const issueKey = await createIssue(deps, detail, projectKey);
    await deps.kv.set(key, { ...record, issueKey });
    return issueKey;
  } catch (e) {
    await deps.kv.delete(key); // nothing was made: let the next event or press try again
    throw e;
  }
}

/** A person pressed the button. */
export async function openIssueByHand(deps: AlertDeps, caseId: unknown): Promise<string> {
  const detail = await loadDetail(deps.kv, caseId);
  if (!detail) throw new Error('Unknown case.');
  const settings = await deps.kv.get<AlertSettings>(alertSettingsKey(detail.productKey));
  const projectKey = settings?.projectKey ?? detail.product.jiraProjectKeys[0];
  if (!projectKey) throw new Error('Add a Jira project to this product in Setup & scan first.');
  const issueKey = await openOnce(deps, detail, projectKey, alertKind(detail.clocks) ?? 'clock', true);
  if (!issueKey) throw new Error('The issue is being created already. Reload the page in a moment.');
  return issueKey;
}

/**
 * The evidence of a case changed: open its issue if alerts are on and it is time. Never throws,
 * because a failed alert must not lose the evidence; the reason is shown in Setup instead.
 * `fresh` is evidence written a moment ago (listing storage can lag behind).
 */
export async function alertIfDue(deps: AlertDeps, caseId: string, fresh: Evidence[] = []): Promise<string | undefined> {
  const productKey = caseId.slice(0, caseId.lastIndexOf(':'));
  const settings = await deps.kv.get<AlertSettings>(alertSettingsKey(productKey));
  if (!settings) return undefined;
  try {
    const detail = await loadDetail(deps.kv, caseId, fresh);
    const kind = detail && !detail.archived ? alertKind(detail.clocks) : undefined;
    if (!detail || !kind) return undefined;
    const old = await deps.kv.get<AlertRecord>(alertRecordKey(productKey, detail.cveId));
    // Known as "nobody wrote about it" when alerts were turned on, and now its 24 hours started: tell.
    const moved = !!old?.known && old.kind === 'raise' && kind === 'clock';
    const issueKey = await openOnce(deps, detail, settings.projectKey, kind, moved);
    if (settings.lastError) await deps.kv.set(alertSettingsKey(productKey), { projectKey: settings.projectKey });
    return issueKey;
  } catch (e) {
    await deps.kv.set(alertSettingsKey(productKey), { ...settings, lastError: String(e).replace(/^Error: /, '').slice(0, 200) });
    return undefined;
  }
}

/** After a scan: the cases come from its progress record, because listing storage can lag behind. */
export async function alertAfterScan(deps: AlertDeps, productKey: string): Promise<void> {
  const progress = await getProgress(deps.kv, productKey);
  if (progress?.status !== 'done') return;
  for (const cveId of progress.exploitedCves) await alertIfDue(deps, `${productKey}:${cveId}`);
}

/** Turn alerts on (with a project) or off (null). Returns the setting now in force. */
export async function setAlerts(deps: AlertDeps, productKey: string, projectKey: string | null): Promise<AlertSettings | null> {
  const product = await getProduct(deps.kv, productKey);
  if (!product) throw new Error('Unknown product.');
  if (projectKey === null) {
    await deps.kv.delete(alertSettingsKey(productKey));
    return null;
  }
  // Only a watched project: otherwise what people write on the issue would never be read.
  if (!product.jiraProjectKeys.includes(projectKey)) throw new Error('Choose one of the Jira projects of this product.');
  // Ask as the app, because the app will create the issue. Better to fail here than at the alarm.
  const mine = await deps.jira('GET', `/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=CREATE_ISSUES`);
  if (mine?.permissions?.CREATE_ISSUES?.havePermission !== true) {
    throw new Error(`FirstSeen may not create issues in ${projectKey}. Ask a Jira administrator to allow apps to create issues there.`);
  }
  for (const c of (await loadCases(deps.kv)).cases) {
    if (c.productKey !== productKey) continue;
    const kind = alertKind({ arguable: c.arguable, started: c.started, missing: c.missing ?? [] });
    if (kind) await deps.kv.setIfAbsent<AlertRecord>(alertRecordKey(productKey, c.cveId), { at: deps.now(), kind, known: true });
  }
  const settings: AlertSettings = { projectKey };
  await deps.kv.set(alertSettingsKey(productKey), settings);
  return settings;
}
