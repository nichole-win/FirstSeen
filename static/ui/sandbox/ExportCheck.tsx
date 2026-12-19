/**
 * "Check your own export" (goal G-10.3). The CSV is read by this page with FileReader and
 * never leaves the browser.
 */
import { useState } from 'react';
import { checkExport, type ExportResult } from '../../../src/core/exportCheck';
import kev from './kev-dates.json';

/** A made-up export of an invented team, around two real catalogue entries. */
const SAMPLE = [
  'Issue key,Summary,Created,Description,Comment,Comment',
  'WEB-12,Upgrade the dashboard server packages,01/Dec/25 9:12 AM,"We render on the server with react-server-dom-webpack.",03/Dec/25 4:40 PM;u1;Is CVE-2025-55182 ours? Needs a look.,',
  'OPS-7,Weekly security notes,10/Dec/21 8:05 AM,"Logging is still on the old library, see CVE-2021-44228.",,',
].join('\n');

const WHEN = { before: 'Before it was listed', around: 'Within two days', late: 'More than a day after' } as const;
const BADGE = { before: 'badge badge-red', around: 'badge badge-amber', late: 'badge badge-grey' } as const;

export function ExportCheck() {
  const [result, setResult] = useState<ExportResult>();
  const [name, setName] = useState('');

  const run = (text: string, label: string) => {
    setName(label);
    setResult(checkExport(text, kev.dates as Record<string, string>));
  };
  const open = async (file?: File) => {
    if (!file) return;
    if (file.size > 20_000_000) return setResult({ ok: false, error: 'That file is over 20 MB. Export fewer issues.' });
    run(await file.text(), file.name);
  };

  return (
    <section className="card export-check" aria-label="Check your own export">
      <h2>Had your tracker already seen it?</h2>
      <p>
        Drop in a Jira CSV export (Filters → Export → CSV, all fields). For each CVE that CISA lists as actively exploited, you see when
        your issues first named it. <strong>The file is read in your browser and is not uploaded.</strong>
      </p>
      <div className="export-actions">
        <label className="btn btn-primary">Choose a CSV file<input type="file" accept=".csv,text/csv" className="offscreen" onChange={(e) => void open(e.target.files?.[0])} /></label>
        <button type="button" className="btn" onClick={() => run(SAMPLE, 'sample export (invented team)')}>Use a sample export</button>
      </div>
      {result && !result.ok && <p className="errors" role="alert">{result.error}</p>}
      {result?.ok && (
        <div role="status">
          <p className="muted">
            {name}: {result.issues} issues, {result.listed.length} exploited {result.listed.length === 1 ? 'vulnerability' : 'vulnerabilities'} named.
          </p>
          {result.listed.length === 0 ? (
            <p>No issue names a vulnerability in the catalogue. That is not a clean bill of health: it may be written down somewhere else.</p>
          ) : (
            <table className="export-table">
              <thead><tr><th>Vulnerability</th><th>First named in</th><th>On</th><th>Listed by CISA</th><th>Compared with the listing</th></tr></thead>
              <tbody>
                {result.listed.map((r) => (
                  <tr key={r.cveId}>
                    <td>{r.cveId}</td>
                    <td>{r.issueKey}</td>
                    <td>{r.firstMention.slice(0, 10)}</td>
                    <td>{r.kevDate}</td>
                    <td><span className={BADGE[r.cls]}>{WHEN[r.cls]}</span> <span className="muted small">{r.days === 0 ? 'same day' : `${Math.abs(r.days)} ${Math.abs(r.days) === 1 ? 'day' : 'days'} ${r.days > 0 ? 'after' : 'earlier'}`}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {result.notListed.length > 0 && <p className="muted small">{result.notListed.length} other CVE ids are named but not in the catalogue.</p>}
          {result.unreadableDates > 0 && <p className="muted small">{result.unreadableDates} mentions have a date this page cannot read, so they are not counted.</p>}
          <p className="muted small">
            This compares dates only; it is not the arguable clock, which also needs a link to your product. A description edited later counts
            from the issue’s creation, and times are read as UTC. Catalogue version {kev.version}.
          </p>
        </div>
      )}
    </section>
  );
}
