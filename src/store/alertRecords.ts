/** Stored shapes for alerts (goal G-18.1). Kept apart from the case, so a scan never overwrites them. */
import type { AlertKind } from '../core/alert';

/** Present while alerts are on for a product. */
export interface AlertSettings {
  projectKey: string;
  /** Why the last automatic issue could not be created, in plain words. */
  lastError?: string;
}

/** The one issue of a case. Without `issueKey`: being created right now, or `known`. */
export interface AlertRecord {
  /** Milliseconds: when the app acted. Not evidence. */
  at: number;
  kind: AlertKind;
  issueKey?: string;
  /** The case was already on the list when alerts were turned on, so nothing was opened. */
  known?: true;
}

export const alertSettingsKey = (productKey: string) => `alerts:${productKey}`;
export const alertRecordKey = (productKey: string, cveId: string) => `alert:${productKey}:${cveId}`;
