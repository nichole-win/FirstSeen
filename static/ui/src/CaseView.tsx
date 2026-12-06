import { useEffect, useState } from 'react';
import type { Clock } from '../../../src/core/clocks';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { assess, openLink, setCorrectiveDate, startAwareness } from './api';
import { formatDuration, formatEvidenceTime, formatUtc } from './format';
import { PacketView } from './PacketView';

interface Props {
  detail: CaseDetail;
  viewer: { isAdmin: boolean; accountId?: string };
  siteUrl?: string;
  onChanged: (detail: CaseDetail | null) => void;
  onError: (message: string) => void;
}

/** One case: clocks, then a tab for the evidence ladder and a tab for the CRA packet. */
export function CaseView(props: Props) {
  const [tab, setTab] = useState<'evidence' | 'packet'>('evidence');
  return (
    <>
      <ClockHero {...props} />
      <nav className="tabs" aria-label="Case sections">
        <button className={tab === 'evidence' ? 'tab active' : 'tab'} onClick={() => setTab('evidence')}>Evidence</button>
        <button className={tab === 'packet' ? 'tab active' : 'tab'} onClick={() => setTab('packet')}>CRA packet</button>
      </nav>
      {tab === 'evidence' ? <EvidenceLadder {...props} /> : <PacketView id={props.detail.id} siteUrl={props.siteUrl} detail={props.detail} />}
    </>
  );
}

const PART: Record<string, string> = { internalMention: 'an internal mention', affects: 'that it affects the product', exploited: 'exploitation' };

/** Run a write, hand back the recomputed case, report a failure in plain words. */
function useWrite(props: Props) {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ detail: CaseDetail | null }>) => {
    setBusy(true);
    try {
      props.onChanged((await work()).detail);
    } catch (e) {
      props.onError(String(e).replace(/^Error: /, ''));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function ClockHero(props: Props) {
  const { detail, viewer } = props;
  const { clocks, case: c } = detail;
  const { busy, run } = useWrite(props);
  const [date, setDate] = useState(c.correctiveAvailableAt?.slice(0, 10) ?? '');
  useEffect(() => setDate(c.correctiveAvailableAt?.slice(0, 10) ?? ''), [c.correctiveAvailableAt]);

  return (
    <section className="card hero" aria-label="Two clocks">
      <h2>{detail.cveId} · {detail.productName}</h2>
      <GapBanner detail={detail} />
      <div className="tags">
        <FeedTag label="KEV" value={c.feedSnapshot?.kev} />
        <FeedTag label="OSV" value={c.feedSnapshot?.osv} />
      </div>
      <div className="clocks">
        <ClockCard
          title="Started"
          note="A person confirmed awareness in FirstSeen."
          clock={clocks.started}
          action={!c.startedAt && (
            <button className="btn btn-primary" disabled={busy || !viewer.isAdmin} onClick={() => run(() => startAwareness(detail.id))}
              title={viewer.isAdmin ? undefined : 'Only a Jira administrator can start the clock'}>
              Start awareness clock
            </button>
          )}
        />
        <ClockCard
          title="Arguable"
          note={clocks.arguable
            ? `The latest of internal mention, affects and exploited (here: ${PART[clocks.decidedBy ?? '']?.replace(/^an? /, '')}).`
            : `Not started yet. Still missing: ${clocks.missing.map((m) => PART[m]).join(', ')}.`}
          clock={clocks.arguable}
        />
      </div>
      <div className="corrective">
        <label htmlFor="corrective">Corrective measure available</label>
        <input id="corrective" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!viewer.isAdmin || busy} />
        <button className="btn btn-small" disabled={!viewer.isAdmin || busy || !date || date === c.correctiveAvailableAt?.slice(0, 10)} onClick={() => run(() => setCorrectiveDate(detail.id, date))}>Save</button>
        {c.correctiveAvailableAt && <button className="btn btn-small" disabled={!viewer.isAdmin || busy} onClick={() => run(() => setCorrectiveDate(detail.id, null))}>Clear</button>}
        <span className="muted">Starts the 14-day final report deadline (shown as start of that day, UTC).</span>
      </div>
    </section>
  );
}

function GapBanner({ detail }: { detail: CaseDetail }) {
  const { clocks } = detail;
  if (clocks.gapMs !== undefined && clocks.arguable) {
    const approx = clocks.arguable.approximate ? ' (approximate: a source gives the date only)' : '';
    return clocks.gapMs > 0
      ? <p className="gap" role="status">Evidence suggests the arguable clock started <strong>{formatDuration(clocks.gapMs)}</strong> before the started clock{approx}.</p>
      : <p className="gap" role="status">The started clock began {formatDuration(-clocks.gapMs)} before the arguable clock.</p>;
  }
  if (clocks.arguable) return <p className="gap" role="status">Evidence suggests the arguable clock started {formatUtc(clocks.arguable.at)}. Start the awareness clock to measure the gap.</p>;
  return <p className="gap" role="status">There is not enough evidence yet to say when the arguable clock started.</p>;
}

function FeedTag({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  const live = value === 'live';
  return <span className={live ? 'badge badge-green' : value.startsWith('snapshot') ? 'badge badge-amber' : 'badge badge-grey'} title={live ? 'Fetched live during the scan.' : 'The saved snapshot was used, not live data.'}>{label}: {value}</span>;
}

function ClockCard({ title, note, clock, action }: { title: string; note: string; clock?: Clock; action?: React.ReactNode }) {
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
      {action}
    </div>
  );
}

const RUNGS: { kind: EvidenceKind; title: string; hint: string }[] = [
  { kind: 'MENTIONED', title: 'Mentioned', hint: 'The CVE appears in Jira or Confluence.' },
  { kind: 'AFFECTS_PRODUCT', title: 'Affects our product', hint: 'A component in the SBOM is in the affected range.' },
  { kind: 'EXPLOITED', title: 'Exploited', hint: 'A feed or internal text says it is being exploited.' },
  { kind: 'ASSESSED', title: 'Assessed', hint: 'A person accepted the affects and exploited evidence.' },
];

function EvidenceLadder(props: Props) {
  const { detail } = props;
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
                <p className="muted">{rung.hint}{rung.kind === 'ASSESSED' && ' Accept at least one affects item and one exploited item below.'}</p>
                <ul className="evidence">{items.map((e) => <EvidenceItem key={e.id} e={e} props={props} />)}</ul>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Where to send the reader: the exact Jira issue/comment or Confluence page version. */
export function sourcePath(e: Evidence): string {
  if (e.ref.issueKey && e.ref.commentId) return `/browse/${e.ref.issueKey}?focusedCommentId=${e.ref.commentId}`;
  return e.ref.url;
}
function sourceLabel(e: Evidence): string {
  if (e.ref.issueKey) return e.ref.commentId ? `${e.ref.issueKey}, comment ${e.ref.commentId}` : e.ref.changeId ? `${e.ref.issueKey}, description change` : e.ref.issueKey;
  if (e.ref.pageId) return `Confluence page ${e.ref.pageId}${e.ref.version ? `, version ${e.ref.version}` : ''}`;
  return e.source === 'kev' ? 'CISA KEV catalogue' : e.source;
}

function EvidenceItem({ e, props }: { e: Evidence; props: Props }) {
  const { viewer } = props;
  const { busy, run } = useWrite(props);
  const [pending, setPending] = useState<'accepted' | 'rejected' | null>(null);
  const [reason, setReason] = useState('');
  const decide = async (decision: 'accepted' | 'rejected' | 'clear') => {
    await run(() => assess(props.detail.id, e.id, decision, reason));
    setPending(null);
    setReason('');
  };
  const a = e.assessment;
  const who = a ? (a.by === viewer.accountId ? 'you' : 'a team member') : '';
  const href = `${props.siteUrl ?? ''}${sourcePath(e)}`;
  // A source this viewer cannot open (G-3.10): time, kind and decision only. No text, no link, no buttons.
  if (e.restricted) {
    return (
      <li className={a?.decision === 'rejected' ? 'item rejected restricted' : 'item restricted'}>
        <span className="when">{formatEvidenceTime(e.observedAt, e.precision)}</span>
        <span className="badge badge-grey">{e.source}</span>
        <span className="badge badge-grey" title="Jira or Confluence does not let you open the original.">Restricted source</span>
        {a && <span className={a.decision === 'accepted' ? 'badge badge-green' : 'badge badge-red'}>{a.decision} by {who}</span>}
        <p className="muted">You cannot open the original, so its text is hidden. It still counts toward the clocks{a?.decision === 'rejected' ? ', unless it was rejected (then it is excluded)' : ''}.</p>
      </li>
    );
  }
  return (
    <li className={a?.decision === 'rejected' ? 'item rejected' : 'item'}>
      <span className="when">{formatEvidenceTime(e.observedAt, e.precision)}</span>
      <span className="badge badge-grey">{e.source}</span>
      {e.basis === 'inferred' && <span className="badge badge-amber" title="Read from wording or dated by a quick search; a person should confirm it.">inferred</span>}
      {a && <span className={a.decision === 'accepted' ? 'badge badge-green' : 'badge badge-red'}>{a.decision} by {who}</span>}
      <a className="source" href={href} onClick={(ev) => { ev.preventDefault(); void openLink(sourcePath(e)); }}>{sourceLabel(e)} ↗</a>
      {e.excerpt && <blockquote>{e.excerpt}</blockquote>}
      {a?.reason && <p className="muted">Reason: {a.reason}</p>}
      {a?.decision === 'rejected' && <p className="muted">Excluded from the clocks.</p>}

      {viewer.isAdmin && (pending ? (
        <div className="decide">
          <input aria-label="Reason (optional)" placeholder="Reason (optional)" value={reason} maxLength={500} onChange={(ev) => setReason(ev.target.value)} />
          <button className="btn btn-small btn-primary" disabled={busy} onClick={() => decide(pending)}>Confirm {pending === 'accepted' ? 'accept' : 'reject'}</button>
          <button className="btn btn-small" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
        </div>
      ) : (
        <div className="decide">
          <button className="btn btn-small" disabled={busy || a?.decision === 'accepted'} onClick={() => setPending('accepted')}>Accept</button>
          <button className="btn btn-small" disabled={busy || a?.decision === 'rejected'} onClick={() => setPending('rejected')}>Reject</button>
          {a && <button className="btn btn-small" disabled={busy} onClick={() => decide('clear')}>Undo</button>}
        </div>
      ))}
    </li>
  );
}
