/**
 * Entry point of the browser sandbox (GitHub Pages). It mounts the SAME components as the Forge
 * app on the built-in sample case. Nothing is fetched and nothing is stored.
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DISCLAIMER } from '../../../src/core/packet';
import { sampleCases } from '../../../src/resolvers/sample';
import { CaseList, SummaryStrip } from '../src/CaseList';
import { useNow } from '../src/useWrite';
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

const cases = sampleCases();

/** Light or dark: the visitor's own setting at first, then whatever they press. */
function useDark(): [boolean, () => void] {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  return [dark, () => setDark((d) => !d)];
}

function Sandbox() {
  const [surface, setSurface] = useState<Surface>('app');
  const [error, setError] = useState<string>();
  // Closed at first: the screen now says what matters by itself, and the card hid its main button.
  const [touring, setTouring] = useState(false);
  // The first sample (the story with the gap) opens first; the list lets a visitor try the others.
  const [selected, setSelected] = useState(cases[0]!.id);
  const detail = cases.find((c) => c.id === selected) ?? cases[0]!;
  const now = useNow();
  const [dark, flipDark] = useDark();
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
          <button type="button" className="sandbox-theme" onClick={flipDark}>{dark ? 'Light mode' : 'Dark mode'}</button>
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
          <SummaryStrip cases={cases} now={now} />
          <div className="layout">
            <CaseList cases={cases} selected={selected} onSelect={setSelected} now={now} empty={null} />
            <div className="detail">
              <CaseView key={detail.id} detail={detail} viewer={{ isAdmin: false }} sample onChanged={() => undefined} onError={setError} />
            </div>
          </div>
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
