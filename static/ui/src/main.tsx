import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import { App } from './App';
import { IssuePanel } from './IssuePanel';
import { ErrorBoundary } from './ErrorBoundary';
import './styles.css';

// Turn on Atlassian Design System tokens (CSS variables such as --ds-surface) BEFORE
// the app mounts, as the Forge docs require. If it fails (for example when the page is
// opened outside Jira) we still render with our fallback colours.
view.theme
  .enable()
  .catch(() => undefined)
  .then(() => view.getContext())
  .catch(() => undefined)
  .then((ctx) => {
    // One bundle serves two modules: the Jira issue panel and the full FirstSeen page.
    // (the Confluence byline popup, G-8.2, shows the same panel for a page instead of an issue)
    const moduleKey = (ctx as { moduleKey?: string } | undefined)?.moduleKey;
    const isPanel = moduleKey === 'firstseen-issue-panel' || moduleKey === 'firstseen-issue-context' || moduleKey === 'firstseen-byline';
    createRoot(document.getElementById('root') as HTMLElement).render(
      <StrictMode>
        <ErrorBoundary>{isPanel ? <IssuePanel /> : <App />}</ErrorBoundary>
      </StrictMode>,
    );
  });
