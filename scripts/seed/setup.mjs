// `npm run seed:setup`: creates the demo Jira project and Confluence space if they
// do not exist yet, then checks that BOTH story accounts can see them. Safe to rerun.
// Endpoints (checked in Atlassian's OpenAPI specs): Jira POST /rest/api/3/project,
// Confluence POST /wiki/rest/api/space. The creating account needs permission to
// create projects (Administer Jira) and spaces.
const KEY = process.env.SETUP_KEY || 'FSDEMO';
const NAME = process.env.SETUP_NAME || 'FirstSeen Demo';
const site = process.env.SEED_SITE.replace(/^https?:\/\//, '').replace(/\/$/, '');
const header = (who) =>
  `Basic ${Buffer.from(`${process.env[`SEED_${who}_EMAIL`]}:${process.env[`SEED_${who}_TOKEN`]}`).toString('base64')}`;
const accounts = { engineer: header('ENGINEER'), manager: process.env.SEED_MANAGER_TOKEN ? header('MANAGER') : header('ENGINEER') };

async function call(who, method, path, body) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: accounts[who], Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text };
}

// --- Jira project -----------------------------------------------------------
let project = await call('engineer', 'GET', `/rest/api/3/project/${KEY}`);
if (project.status === 404) {
  const me = await call('engineer', 'GET', '/rest/api/3/myself');
  // Company-managed Kanban: the default permission scheme lets every Jira Software
  // user browse, create and comment, so the second account needs no extra setup.
  project = await call('engineer', 'POST', '/rest/api/3/project', {
    key: KEY,
    name: NAME,
    description: 'Demo data for FirstSeen (Codegeist 2026).',
    projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
    leadAccountId: me.data.accountId,
    assigneeType: 'UNASSIGNED',
  });
  console.log(`Jira project create -> ${project.status}`, project.status >= 300 ? JSON.stringify(project.data).slice(0, 400) : '');
} else {
  console.log(`Jira project ${KEY} already exists (${project.status}).`);
}

// --- Confluence space -------------------------------------------------------
let space = await call('engineer', 'GET', `/wiki/api/v2/spaces?keys=${KEY}`);
if (space.status === 200 && space.data.results.length === 0) {
  const created = await call('engineer', 'POST', '/wiki/rest/api/space', {
    key: KEY,
    name: NAME,
    description: { plain: { value: 'Demo data for FirstSeen (Codegeist 2026).', representation: 'plain' } },
  });
  console.log(`Confluence space create -> ${created.status}`, created.status >= 300 ? JSON.stringify(created.data).slice(0, 400) : '');
} else {
  console.log(`Confluence space ${KEY}: GET answered ${space.status}, found ${space.data.results?.length ?? 0}.`);
}

// --- Both accounts can see both? -------------------------------------------
console.log('\nAccess check (HTTP status / visible):');
for (const who of Object.keys(accounts)) {
  const p = await call(who, 'GET', `/rest/api/3/project/${KEY}`);
  const s = await call(who, 'GET', `/wiki/api/v2/spaces?keys=${KEY}`);
  // Can this account create issues in the project? (Reads the permission, creates nothing.)
  const perm = await call(who, 'GET', `/rest/api/3/mypermissions?projectKey=${KEY}&permissions=CREATE_ISSUES,ADD_COMMENTS`);
  const has = (n) => perm.data.permissions?.[n]?.havePermission;
  console.log(`  ${who.padEnd(8)} project ${p.status}  space ${s.status} (${s.data.results?.length ?? 0} found)  createIssues=${has('CREATE_ISSUES')} addComments=${has('ADD_COMMENTS')}`);
}
