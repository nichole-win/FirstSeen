/**
 * SPIKE ONLY (G-0.6, S3a): can deployed Forge call OSV?
 * Docs: https://google.github.io/osv.dev/api/
 */
import { fetch } from '@forge/api';

// Two vulnerable versions from the demo SBOM plus a fixed one as a control.
const PURLS = [
  'pkg:pypi/starlette@0.40.0',
  'pkg:pypi/litellm@1.60.0',
  'pkg:pypi/starlette@1.0.1',
];
const DEMO_ADVISORY = 'GHSA-86qp-5c8j-p5mr'; // the GitHub advisory for CVE-2026-48710

export async function runOsvSpike() {
  let started = Date.now(); // timing only: never used to date evidence
  const batchRes = await fetch('https://api.osv.dev/v1/querybatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries: PURLS.map((purl) => ({ package: { purl } })) }),
  });
  const batch = (await batchRes.json()) as { results: { vulns?: { id: string }[] }[] };
  const batchMs = Date.now() - started;

  started = Date.now();
  const vulnRes = await fetch(`https://api.osv.dev/v1/vulns/${DEMO_ADVISORY}`);
  const vuln = (await vulnRes.json()) as { id: string; aliases?: string[] };
  const vulnMs = Date.now() - started;

  return {
    querybatch: {
      status: batchRes.status,
      ms: batchMs,
      results: batch.results.map((r, i) => ({
        purl: PURLS[i],
        count: r.vulns?.length ?? 0,
        includesDemoAdvisory: r.vulns?.some((v) => v.id === DEMO_ADVISORY) ?? false,
      })),
    },
    vulns: { status: vulnRes.status, ms: vulnMs, id: vuln.id, aliases: vuln.aliases },
  };
}
