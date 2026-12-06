// `npm run seed:day`: makes the next day of scripted edits on the demo site
// (chore C1). Timestamps are whatever Jira and Confluence record; nothing is
// backdated. Add `-- --dry-run` to preview, `npm run seed:day:force` to run a second day on the same date.
//
// REST endpoints (checked against Atlassian's OpenAPI specs, see
// docs/spike-results.md): Jira v3 issue and comment, Confluence v2 spaces/pages.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { nextDay, toAdf, toStorage } from './lib.mjs';

const here = (p) => new URL(p, import.meta.url);
const story = JSON.parse(readFileSync(here('./story.json'), 'utf8'));
const statePath = here('./state.json'); // gitignored: local ids and progress
const state = existsSync(statePath)
  ? JSON.parse(readFileSync(statePath, 'utf8'))
  : { done: [], runDates: [], issues: {}, pages: {} };
const save = () => writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
// Local calendar date (YYYY-MM-DD), used only to pace runs.
const today = new Date().toLocaleDateString('sv-SE');

const plan = nextDay(story, state, today, args.includes('--force') || dryRun);
if (plan.status === 'finished') {
  console.log('The story is finished: every step has run.');
  process.exit(0);
}
if (plan.status === 'already-ran-today') {
  console.log('A story day already ran today. Use `npm run seed:day:force` to run the next day anyway.');
  process.exit(0);
}
console.log(`Story day ${plan.day.day}/${story.days.length}: ${plan.day.title}`);
for (const s of plan.steps) console.log(`  ${s.actor.padEnd(8)} ${s.do} ${s.page ?? s.issue}`);
if (dryRun) process.exit(0);

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Fill in .env (see scripts/seed/env.example).`);
    process.exit(1);
  }
  return value;
}
const site = required('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const projectKey = required('SEED_JIRA_PROJECT');
const spaceKey = required('SEED_CONFLUENCE_SPACE');
const issueType = process.env.SEED_ISSUE_TYPE || 'Task';
const actors = {
  engineer: [required('SEED_ENGINEER_EMAIL'), required('SEED_ENGINEER_TOKEN')],
  manager: [process.env.SEED_MANAGER_EMAIL, process.env.SEED_MANAGER_TOKEN],
};
if (!actors.manager[0] || !actors.manager[1]) {
  console.warn('WARNING: no manager account set, so every edit will be by the engineer.');
  actors.manager = actors.engineer;
}

/** Call the site's REST API as one of the two story actors. */
async function api(actor, method, path, body, attempt = 1) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(actors[actor].join(':')).toString('base64')}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  // Confluence answers 409 when an edit lands while the previous save is still being
  // committed; waiting a moment and retrying the same request fixes it.
  if (res.status === 409 && attempt < 6) {
    await new Promise((r) => setTimeout(r, 1500));
    return api(actor, method, path, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`${method} ${path} as ${actor}: ${res.status} ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

async function spaceId() {
  const found = await api('engineer', 'GET', `/wiki/api/v2/spaces?keys=${encodeURIComponent(spaceKey)}`);
  if (!found.results.length) throw new Error(`Confluence space ${spaceKey} not found`);
  return found.results[0].id;
}

const handlers = {
  async createPage(s) {
    const page = await api(s.actor, 'POST', '/wiki/api/v2/pages', {
      spaceId: await spaceId(),
      status: 'current',
      title: s.title,
      body: { representation: 'storage', value: toStorage(s.body) },
    });
    state.pages[s.page] = page.id;
  },
  async updatePage(s) {
    const id = state.pages[s.page];
    const current = await api(s.actor, 'GET', `/wiki/api/v2/pages/${id}`);
    await api(s.actor, 'PUT', `/wiki/api/v2/pages/${id}`, {
      id,
      status: 'current',
      title: s.title,
      body: { representation: 'storage', value: toStorage(s.body) },
      version: { number: current.version.number + 1 },
    });
  },
  async createIssue(s) {
    const issue = await api(s.actor, 'POST', '/rest/api/3/issue', {
      fields: { project: { key: projectKey }, issuetype: { name: issueType }, summary: s.summary, description: toAdf(s.text) },
    });
    state.issues[s.issue] = issue.key;
  },
  async comment(s) {
    await api(s.actor, 'POST', `/rest/api/3/issue/${state.issues[s.issue]}/comment`, { body: toAdf(s.text) });
  },
  async updateDescription(s) {
    await api(s.actor, 'PUT', `/rest/api/3/issue/${state.issues[s.issue]}`, { fields: { description: toAdf(s.text) } });
  },
};

for (const step of plan.steps) {
  await handlers[step.do](step);
  state.done.push(step.id);
  if (!state.runDates.includes(today)) state.runDates.push(today);
  save(); // after every step, so a failed run resumes without repeating work
  console.log(`  done: ${step.id}`);
}
const demo = here('../../docs/DEMO.md');
if (!existsSync(demo)) writeFileSync(demo, '# Demo notes\n\n## Seed log (chore C1)\n');
appendFileSync(demo, `- ${today}: story day ${plan.day.day} (${plan.day.title})\n`);
console.log('Logged in docs/DEMO.md.');
