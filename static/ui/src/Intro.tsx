/** What a first-time viewer reads before any number (goal G-10.1). */
export function Intro({ onTour, children }: { onTour?: () => void; children?: React.ReactNode }) {
  return (
    <section className="intro" aria-label="What FirstSeen does">
      <div className="intro-text">
        <h1>When did your 24 hours start?</h1>
        <p>
          If attackers are using a flaw in your product, EU law gives you <strong>24 hours</strong> to report it. FirstSeen
          shows when your Jira and Confluence history suggests you could already have known.
        </p>
      </div>
      <div className="intro-actions">
        {onTour && <button type="button" className="btn btn-primary btn-large" onClick={onTour}>Take the 1-minute tour</button>}
        {children}
      </div>
    </section>
  );
}
