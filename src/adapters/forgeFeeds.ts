/**
 * The real feed client (Forge `fetch`) and the bundled snapshots. Egress is limited to
 * the hosts in manifest.yml (`api.osv.dev`, `www.cisa.gov`). Only package identifiers
 * (purls) leave the site: no Jira or Confluence content is ever sent.
 * Snapshots come from `npm run snapshots` (scripts/snapshots.mjs).
 */
import { fetch } from '@forge/api';
import kevSnapshot from '../../data/snapshots/kev.json';
import osvSnapshot from '../../data/snapshots/osv.json';
import type { FeedHttp } from './feeds';

export const snapshots = { kev: kevSnapshot as unknown, osv: osvSnapshot as unknown };

export const forgeFeedHttp: FeedHttp = {
  async getJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`status ${res.status}`);
    return res.json();
  },
  async postJson(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    return res.json();
  },
};
