/**
 * Tamper-evident audit bundle (goal G-8.3).
 *
 * A JSON file with what the CRA packet rests on: the evidence timestamps, the review
 * decisions, both clocks and the source URLs, plus a SHA-256 digest over all of it. The same
 * digest is printed in the Markdown appendix. Change one timestamp, one decision or one link
 * in the file and the digest no longer matches: that is "tamper-evident". It is NOT a
 * signature (anyone can recompute a digest for edited data), so keep the digest where it
 * cannot be edited together with the file (a ticket, an e-mail, a registered report).
 *
 * HOW TO CHECK a file yourself: remove the `digest` property, write the rest as JSON with
 * keys sorted alphabetically at every level and no spaces, and take SHA-256 of that text.
 * With jq and a shell:  jq -S -cj 'del(.digest)' audit.json | shasum -a 256
 *
 * What the digest covers: the viewer's own view. Evidence from a source the viewer cannot open
 * is a placeholder (no link), so two people may get different digests for the same case, each
 * correct for what they could see. Excerpts are left out on purpose: the digest is about WHEN,
 * WHO decided, and WHERE, which is what a later dispute turns on.
 *
 * Pure and deterministic: no clock, no randomness, nothing about "now".
 */
import type { ClockResult } from './clocks';
import { sha256Hex } from './sha256';
import { opaqueId } from './visibility';
import type { Case, Evidence } from './types';

export const AUDIT_FORMAT = 'firstseen-audit/1';

/** JSON with object keys sorted at every level and no whitespace: one text per value. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export interface AuditInput {
  cveId: string;
  productKey: string;
  product: { name: string; version?: string };
  case: Pick<Case, 'startedAt' | 'correctiveAvailableAt' | 'undoneStarts'>;
  /** Evidence as the viewer may see it, for this CVE and product (any order). */
  evidence: Evidence[];
  clocks: ClockResult;
  feedSnapshot?: Case['feedSnapshot'];
}

export interface AuditBundle {
  format: typeof AUDIT_FORMAT;
  cveId: string;
  productKey: string;
  product: { name: string; version?: string };
  case: { startedAt?: string; correctiveAvailableAt?: string; undoneStarts?: Case['undoneStarts'] };
  feedSnapshot?: Case['feedSnapshot'];
  clocks: {
    started?: { at: string; deadlines: Record<string, string> };
    arguable?: { at: string; approximate?: boolean; decidedBy?: string; deadlines: Record<string, string> };
    gapMs?: number;
  };
  evidence: {
    id: string;
    kind: string;
    source: string;
    basis: string;
    observedAt: string;
    precision: string;
    url: string;
    issueKey?: string;
    pageId?: string;
    version?: number;
    restricted?: boolean;
    assessment?: { decision: string; by: string; at: string; reason: string };
  }[];
  disclaimer: string;
  digest: { algorithm: 'SHA-256'; value: string; covers: string; verify: string };
}

const COVERS = 'every field of this file except this digest: evidence ids, kinds, sources, timestamps and precision, source links, review decisions (who, when, why), both clocks and the case dates';
const VERIFY = "jq -S -cj 'del(.digest)' <file> | shasum -a 256   (keys sorted, no spaces, digest property removed)";

/** The bundle with its digest, and the digest alone. */
export function buildAuditBundle(input: AuditInput, disclaimer: string): { bundle: AuditBundle; digest: string; json: string } {
  const evidence = [...input.evidence]
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id))
    .map((e) => ({
      // A restricted placeholder already has an opaque id; `opaqueId` is idempotent, so a raw id passed in is hidden too.
      id: e.restricted ? opaqueId(e.id) : e.id,
      kind: e.kind,
      source: e.source,
      basis: e.basis,
      observedAt: e.observedAt,
      precision: e.precision,
      url: e.ref.url,
      issueKey: e.ref.issueKey,
      pageId: e.ref.pageId,
      version: e.ref.version,
      restricted: e.restricted ? true : undefined,
      assessment: e.assessment ? { decision: e.assessment.decision, by: e.assessment.by, at: e.assessment.at, reason: e.assessment.reason } : undefined,
    }));
  const { started, arguable } = input.clocks;
  const body = {
    format: AUDIT_FORMAT,
    cveId: input.cveId,
    productKey: input.productKey,
    product: { name: input.product.name, version: input.product.version },
    case: { startedAt: input.case.startedAt, correctiveAvailableAt: input.case.correctiveAvailableAt, undoneStarts: input.case.undoneStarts?.length ? input.case.undoneStarts : undefined },
    feedSnapshot: input.feedSnapshot,
    clocks: {
      started: started ? { at: started.at, deadlines: { ...started.deadlines } } : undefined,
      arguable: arguable ? { at: arguable.at, approximate: arguable.approximate || undefined, decidedBy: input.clocks.decidedBy, deadlines: { ...arguable.deadlines } } : undefined,
      gapMs: input.clocks.gapMs,
    },
    evidence,
    disclaimer,
  };
  const value = sha256Hex(canonicalJson(body));
  const bundle = { ...body, digest: { algorithm: 'SHA-256' as const, value, covers: COVERS, verify: VERIFY } } as AuditBundle;
  // Written with sorted keys and an indent, so the file is readable and `jq -S` reproduces it.
  return { bundle, digest: value, json: `${JSON.stringify(JSON.parse(canonicalJson(bundle)), null, 2)}\n` };
}

/** Recompute the digest of a parsed bundle (used by tests and by anyone verifying a file in code). */
export function verifyAuditBundle(bundle: AuditBundle): boolean {
  const { digest, ...rest } = bundle;
  return sha256Hex(canonicalJson(rest)) === digest.value;
}
