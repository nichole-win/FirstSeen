/**
 * Resolver for the Custom UI. The browser calls these by name through
 * `invoke('getCases')` from `@forge/bridge`. Resolvers must answer within 25 seconds,
 * so they only read and write stored data and never scan (the scan runs on the queue).
 *
 * Changing anything (settings, scans, decisions, the started clock) needs a Jira
 * administrator, checked with the viewer's own permissions (forgeAuth.ts).
 */
import Resolver from '@forge/resolver';
import { Queue } from '@forge/events';
import { SCAN_QUEUE_KEY } from '../scan/consumer';
import { forgeKv } from '../store/forgeKv';
import { isJiraAdmin } from './forgeAuth';
import { lookupIssueCves } from './forgeIssue';
import { lookupPageCves } from './forgePage';
import { lookupViewable } from './forgeVisibility';
import { makeDemo } from './demo';
import { confluenceAsUser, jiraAsUser } from './forgeDemo';
import { alertsAsApp } from '../scan/forgeAlerts';
import { makeHandlers } from './handlers';

const resolver = new Resolver();

/** Handlers for one request, knowing who is asking (`context.accountId` from Forge). */
export const forRequest = (context: { accountId?: string } | undefined) =>
  makeHandlers({
    kv: forgeKv,
    isAdmin: isJiraAdmin,
    pushScan: async (event) => (await new Queue({ key: SCAN_QUEUE_KEY }).push({ body: event })).jobId,
    issueCves: lookupIssueCves, // the issue panel: CVE ids in the issue the viewer is looking at
    pageCves: lookupPageCves, // the Confluence byline: CVE ids on the page the viewer is reading
    viewable: lookupViewable, // asked as the viewer: Jira and Confluence apply their own permissions
    jiraAsUser, // "Create Jira issue", made as the viewer
    jiraAsApp: alertsAsApp.jira, // checks that the app may create issues before alerts are turned on
    now: () => new Date().toISOString(), // stamps a person's action only, never evidence
    viewer: { accountId: context?.accountId },
  });

resolver.define('getCases', ({ context }) => forRequest(context).getCases());
resolver.define('getCase', ({ payload, context }) => forRequest(context).getCase(payload?.id));
resolver.define('getIssuePanel', ({ payload, context }) => forRequest(context).getIssuePanel(payload?.issueKey));
resolver.define('getPagePanel', ({ payload, context }) => forRequest(context).getPagePanel(payload?.pageId));
resolver.define('assess', ({ payload, context }) => forRequest(context).assess(payload ?? {}));
resolver.define('startAwareness', ({ payload, context }) => forRequest(context).startAwareness(payload?.id));
resolver.define('undoAwareness', ({ payload, context }) => forRequest(context).undoAwareness(payload?.id));
resolver.define('setArchived', ({ payload, context }) => forRequest(context).setArchived(payload ?? {}));
resolver.define('setSubmitted', ({ payload, context }) => forRequest(context).setSubmitted(payload ?? {}));
resolver.define('setCorrectiveDate', ({ payload, context }) => forRequest(context).setCorrectiveDate(payload ?? {}));
resolver.define('getPacket', ({ payload, context }) => forRequest(context).getPacket(payload ?? {}));
resolver.define('createIssue', ({ payload, context }) => forRequest(context).createIssue(payload?.id));
resolver.define('getAlerts', ({ payload, context }) => forRequest(context).getAlerts(payload?.productKey));
resolver.define('setAlerts', ({ payload, context }) => forRequest(context).setAlerts(payload ?? {}));
resolver.define('getProducts', ({ context }) => forRequest(context).getProducts());
resolver.define('saveProduct', ({ payload, context }) => forRequest(context).saveProduct(payload));
resolver.define('startScan', ({ payload, context }) => forRequest(context).startScan(payload?.productKey));
resolver.define('getScanProgress', ({ payload, context }) => forRequest(context).getScanProgress(payload?.productKey));

/** The one-click demo (G-10.2), made as the viewer. */
const demoFor = (context: { accountId?: string } | undefined) =>
  makeDemo({ kv: forgeKv, isAdmin: isJiraAdmin, jira: jiraAsUser, confluence: confluenceAsUser, startScan: async (k) => void (await forRequest(context).startScan(k)) });

resolver.define('getDemoTargets', ({ context }) => demoFor(context).targets());
resolver.define('createDemo', ({ payload, context }) => demoFor(context).create(payload ?? {}));

// Forge calls this exported name (see `handler: resolvers/index.handler` in manifest.yml).
export const handler = resolver.getDefinitions();
