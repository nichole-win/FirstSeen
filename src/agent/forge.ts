/**
 * Forge wiring for the Rovo actions (goal M8.1). Each exported function is the `handler` of
 * one `action` module in manifest.yml. Rovo calls it as `(payload, context)`; the platform
 * runs it as the person asking, and every lookup here uses `asUser`, so Jira and Confluence
 * apply that person's own permissions. Nothing is read from the arguments to decide WHO.
 */
import { forgeKv } from '../store/forgeKv';
import { lookupIssueCves } from '../resolvers/forgeIssue';
import { lookupViewable } from '../resolvers/forgeVisibility';
import { makeAgentActions, type ActionPayload } from './actions';

const actions = () =>
  makeAgentActions({ kv: forgeKv, viewable: lookupViewable, issueCves: lookupIssueCves, nowMs: () => Date.now() });

export const listOpenCases = () => actions().listOpenCases();
export const getCaseClocks = (payload: ActionPayload) => actions().getCaseClocks(payload);
export const getCraPacketReadiness = (payload: ActionPayload) => actions().getCraPacketReadiness(payload);
export const checkCveExposure = (payload: ActionPayload) => actions().checkCveExposure(payload);
