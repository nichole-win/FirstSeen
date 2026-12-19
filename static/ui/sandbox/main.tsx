/**
 * Entry point of the browser sandbox (GitHub Pages). It mounts the SAME components as the Forge
 * app on the built-in sample case. Nothing is fetched and nothing is stored.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DISCLAIMER } from '../../../src/core/packet';
import { sampleDetail } from '../../../src/resolvers/sample';
import { CaseView } from '../src/CaseView';
import { ErrorBoundary } from '../src/ErrorBoundary';
import { IssuePanel } from '../src/IssuePanel';
import { Intro } from '../src/Intro';
import { Tour } from '../src/Tour';
import { ExportCheck } from './ExportCheck';
import '../src/styles.css';
import './sandbox.css';
import { host } from './bridge';

const REPO_URL = 'https://github.com/nichole-win/FirstSeen';
// Set at build time (the INSTALL_URL repository variable). Empty until the app has an install link.
const INSTALL_URL = import.meta.env.VITE_INSTALL_URL as string | undefined;

type Surface = 'app' | 'issue' | 'page' | 'export';
const SURFACES: { id: Surface; label: string }[] = [
  { id: 'app', label: 'FirstSeen page' },
  { id: 'issue', label: 'Jira issue panel' },
  { id: 'page', label: 'Confluence byline' },
  { id: 'export', label: 'Check your own export' },
];

const detail = sampleDetail();

function Sandbox() {
  const [surface, setSurface] = useState<Surface>('app');
  const [error, setError] = useState<string>();
  // Open from the start on a wide screen: the sandbox exists to show a stranger around. On a
  // phone the card would cover the first number, so there it waits for the button.
  const [touring, setTouring] = useState(() => window.matchMedia('(min-width: 800px)').matches);
  const show = (next: Surface) => {
    if (next === 'issue' || next === 'page') host.surface = next;
    setSurface(next);
  };
  host.openFirstSeen = () => show('app');

  return (
    <>
      <div className="sandbox-banner" role="note">
        <span><strong>FirstSeen for Jira and Confluence</strong> — this is a browser sandbox with sample data</span>
        <span className="sandbox-links">
          {INSTALL_URL ? <a href={INSTALL_URL}>Install FirstSeen</a> : <span>Install link coming soon</span>}
          <a href={REPO_URL}>GitHub</a>
        </span>
      </div>
      <main className="page">
        <Intro onTour={() => { show('app'); setTouring(true); }} />
        {touring && surface === 'app' && <Tour onClose={() => setTouring(false)} />}
        <nav className="tabs" aria-label="Where FirstSeen appears">
          {SURFACES.map((s) => (
            <button key={s.id} className={surface === s.id ? 'tab active' : 'tab'} aria-pressed={surface === s.id} onClick={() => show(s.id)}>{s.label}</button>
          ))}
        </nav>
        {error && <div className="card error" role="alert">{error}</div>}

        {/* Kept mounted, so the chosen case tab survives a look at the previews. */}
        <div className="detail" hidden={surface !== 'app'}>
          <CaseView detail={detail} viewer={{ isAdmin: false }} sample onChanged={() => undefined} onError={setError} />
        </div>

        {surface === 'export' && <ExportCheck />}
        {(surface === 'issue' || surface === 'page') && (
          <section className="sandbox-host">
            <p className="muted">
              {surface === 'issue'
                ? 'In Jira, this panel sits on any issue that cites a tracked CVE. Here: sample issue SAMPLE-12.'
                : 'In Confluence, a “FirstSeen: 1 CVE” item sits under the title of a page that cites a tracked CVE, such as an SBOM page. Clicking it opens this popup.'}
            </p>
            <div className="card">
              <h2>{surface === 'issue' ? 'SAMPLE-12 · Partner security report' : 'Sample: security watch notes'}</h2>
              {surface === 'page' && <p className="muted small">FirstSeen: 1 CVE</p>}
              <IssuePanel key={surface} />
            </div>
            <p className="muted small">The installed app also has a read-only Rovo agent and MCP server that answer from the same stored evidence. They need Atlassian, so they are not in this sandbox.</p>
          </section>
        )}
        <footer className="disclaimer" role="note">{DISCLAIMER}</footer>
      </main>
    </>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ErrorBoundary><Sandbox /></ErrorBoundary>
  </StrictMode>,
);
