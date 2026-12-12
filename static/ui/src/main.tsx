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
    const isPanel = (ctx as { moduleKey?: string } | undefined)?.moduleKey === 'firstseen-issue-panel';
    createRoot(document.getElementById('root') as HTMLElement).render(
      <StrictMode>
        <ErrorBoundary>{isPanel ? <IssuePanel /> : <App />}</ErrorBoundary>
      </StrictMode>,
    );
  });
