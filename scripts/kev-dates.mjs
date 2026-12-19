// Writes the KEV listing dates the sandbox's export check uses (public US government data).
//   node scripts/kev-dates.mjs
import { writeFileSync } from 'node:fs';
const kev = await (await fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json')).json();
const dates = Object.fromEntries(kev.vulnerabilities.map((v) => [v.cveID, v.dateAdded]).sort());
writeFileSync('static/ui/sandbox/kev-dates.json', JSON.stringify({ version: kev.catalogVersion, dates }) + '\n');
console.log(kev.catalogVersion, Object.keys(dates).length);
