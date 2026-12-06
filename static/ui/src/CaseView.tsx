import type { Clock } from '../../../src/core/clocks';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { formatDuration, formatEvidenceTime, formatUtc } from './format';

/** The hero (two clocks and the gap) followed by the evidence ladder. */
export function CaseView({ detail }: { detail: CaseDetail }) {
  return (
    <>
      <ClockHero detail={detail} />
      <EvidenceLadder detail={detail} />
    </>
  );
}

function ClockHero({ detail }: { detail: CaseDetail }) {
  const { clocks } = detail;
  return (
    <section className="card hero" aria-label="Two clocks">
      <h2>{detail.cveId} · {detail.productName}</h2>
      {clocks.gapMs !== undefined && (
        <p className="gap" role="status">
          {clocks.gapMs > 0
            ? <>Evidence suggests the arguable clock started <strong>{formatDuration(clocks.gapMs)}</strong> before the started clock.</>
            : <>The started clock began {formatDuration(-clocks.gapMs)} before the arguable clock.</>}
        </p>
      )}
      <div className="clocks">
        <ClockCard title="Started" note="A person confirmed awareness in FirstSeen." clock={clocks.started} />
        <ClockCard
          title="Arguable"
          note={clocks.arguable
            ? `Latest of internal mention, affects and exploited (here: ${labelOf(clocks.decidedBy)}).`
            : `Not started yet. Still missing: ${clocks.missing.map(labelOf).join(', ')}.`}
          clock={clocks.arguable}
        />
      </div>
    </section>
  );
}

function labelOf(part: string | undefined): string {
  return part === 'internalMention' ? 'internal mention' : part === 'affects' ? 'affects our product' : part === 'exploited' ? 'exploited' : '';
}

function ClockCard({ title, note, clock }: { title: string; note: string; clock?: Clock }) {
  return (
    <div className="clock">
      <h3>{title} clock</h3>
      <p className="muted">{note}</p>
      {clock ? (
        <>
          <p className="clock-time">{clock.approximate ? 'on or before ' : ''}{formatUtc(clock.at)}</p>
          <dl className="deadlines">
            <dt>24 h early warning</dt><dd>{formatUtc(clock.deadlines.ew24)}</dd>
            <dt>72 h notification</dt><dd>{formatUtc(clock.deadlines.notif72)}</dd>
            <dt>Final report</dt><dd>{clock.deadlines.final14 ? formatUtc(clock.deadlines.final14) : <span className="muted">14 days after a fix is available</span>}</dd>
          </dl>
        </>
      ) : (
        <p className="clock-time muted">not started</p>
      )}
    </div>
  );
}

const RUNGS: { kind: EvidenceKind; title: string; hint: string }[] = [
  { kind: 'MENTIONED', title: 'Mentioned', hint: 'The CVE appears in Jira or Confluence.' },
  { kind: 'AFFECTS_PRODUCT', title: 'Affects our product', hint: 'A component in the SBOM is in the affected range.' },
  { kind: 'EXPLOITED', title: 'Exploited', hint: 'A feed or internal text says it is being exploited.' },
  { kind: 'ASSESSED', title: 'Assessed', hint: 'A person accepted the affects and exploited evidence.' },
];

function EvidenceLadder({ detail }: { detail: CaseDetail }) {
  const reached = new Set(detail.ladder.reached);
  return (
    <section className="card" aria-label="Evidence ladder">
      <h2>Evidence ladder</h2>
      <ol className="ladder">
        {RUNGS.map((rung) => {
          const items = detail.evidence.filter((e) => e.kind === rung.kind);
          return (
            <li key={rung.kind} className={reached.has(rung.kind) ? 'rung reached' : 'rung'}>
              <span className="dot" aria-hidden="true" />
              <div>
                <h3>{rung.title} {reached.has(rung.kind) ? <span className="badge badge-green">reached</span> : <span className="badge badge-grey">not yet</span>}</h3>
                <p className="muted">{rung.hint}</p>
                <ul className="evidence">
                  {items.map((e) => <EvidenceItem key={e.id} e={e} />)}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function EvidenceItem({ e }: { e: Evidence }) {
  return (
    <li>
      <span className="when">{formatEvidenceTime(e.observedAt, e.precision)}</span>
      <span className="badge badge-grey">{e.source}</span>
      {e.basis === 'inferred' && <span className="badge badge-amber" title="Read from wording; a person should confirm it.">inferred</span>}
      {e.excerpt && <blockquote>{e.excerpt}</blockquote>}
    </li>
  );
}
