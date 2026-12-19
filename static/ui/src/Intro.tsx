/** What a first-time viewer reads before any number (goal G-10.1). */
export function Intro({ onTour, children }: { onTour?: () => void; children?: React.ReactNode }) {
  return (
    <section className="intro" aria-label="What FirstSeen does">
      <div className="intro-text">
        <h1>When did your 24 hours start?</h1>
        <p>
          Under the EU Cyber Resilience Act, a manufacturer has <strong>24 hours</strong> from becoming aware of an actively
          exploited vulnerability to send an early warning. FirstSeen reads your Jira and Confluence history and shows when
          the evidence suggests you could already have known, next to when someone said so.
        </p>
      </div>
      <div className="intro-actions">
        {onTour && <button type="button" className="btn btn-primary btn-large" onClick={onTour}>Take the 1-minute tour</button>}
        {children}
      </div>
    </section>
  );
}
