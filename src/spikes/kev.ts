/**
 * SPIKE ONLY (G-0.7, S3b): can a Forge function download and parse the whole
 * CISA KEV feed within its time and memory limits?
 * Catalog: https://www.cisa.gov/known-exploited-vulnerabilities-catalog
 */
import { fetch } from '@forge/api';

const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const LOOKUP = ['CVE-2026-48710', 'CVE-2026-42208', 'CVE-2025-55182', 'CVE-2021-44228'];

interface KevFeed {
  catalogVersion: string;
  count: number;
  vulnerabilities: { cveID: string; dateAdded: string }[];
}

const mb = (bytes: number) => Math.round(bytes / 1024 / 1024);

export async function runKevSpike() {
  const rssBefore = process.memoryUsage().rss;
  let started = Date.now(); // timing only: never used to date evidence
  const res = await fetch(KEV_URL);
  const text = await res.text();
  const downloadMs = Date.now() - started;
  if (!res.ok) {
    return { status: res.status, downloadMs, bodyStart: text.slice(0, 200) };
  }

  started = Date.now();
  const feed = JSON.parse(text) as KevFeed;
  const parseMs = Date.now() - started;

  return {
    status: res.status,
    bytes: Buffer.byteLength(text),
    downloadMs,
    parseMs,
    rssBeforeMb: mb(rssBefore),
    rssAfterMb: mb(process.memoryUsage().rss),
    catalogVersion: feed.catalogVersion,
    count: feed.count,
    lookups: LOOKUP.map((id) => ({
      cveId: id,
      dateAdded: feed.vulnerabilities.find((v) => v.cveID === id)?.dateAdded ?? null,
    })),
  };
}
