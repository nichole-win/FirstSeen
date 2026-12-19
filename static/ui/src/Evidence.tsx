import { useEffect, useRef, useState } from 'react';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import { assess, openLink } from './api';
import { formatEvidenceTime, formatUtc } from './format';
import { Bar, CheckIcon, CrossIcon, InfoIcon, SourceIcon, sourceName, UndoIcon } from './Icons';
import { useWrite, type WriteProps } from './useWrite';

const RUNGS: { kind: EvidenceKind; title: string; hint: string }[] = [
  { kind: 'MENTIONED', title: 'Mentioned', hint: 'The CVE appears in Jira or Confluence.' },
  { kind: 'AFFECTS_PRODUCT', title: 'Affects our product', hint: 'A component in the SBOM is in the affected range.' },
  { kind: 'EXPLOITED', title: 'Exploited', hint: 'A feed or internal text says it is being exploited.' },
  { kind: 'ASSESSED', title: 'Assessed', hint: 'A person accepted the affects and exploited evidence. Accept at least one affects item and one exploited item.' },
];

/** Where to send the reader: the exact Jira issue/comment or Confluence page version. */
export function sourcePath(e: Evidence): string {
  if (e.ref.issueKey && e.ref.commentId) return `/browse/${e.ref.issueKey}?focusedCommentId=${e.ref.commentId}`;
  return e.ref.url;
}

/** What to call the source: its title, or the issue key / page id when the scan stored no title yet. */
function sourceTitle(e: Evidence): string {
  if (e.ref.title) return e.ref.title;
  if (e.ref.issueKey) return e.ref.issueKey;
  if (e.source === 'sbom') return 'SBOM (Confluence)';
  if (e.ref.pageId) return `Confluence page ${e.ref.pageId}`;
  return e.source === 'kev' ? 'CISA KEV catalogue' : sourceName(e.source);
}
/** The smaller line under the title: which part of the source. */
function sourcePart(e: Evidence): string {
  const bits: string[] = [];
  if (e.ref.issueKey && e.ref.title) bits.push(e.ref.issueKey);
  if (e.ref.commentId) bits.push('comment');
  else if (e.ref.changeId) bits.push('description change');
  if (e.ref.version) bits.push(`page version ${e.ref.version}`);
  return bits.join(' · ');
}

/** The Assessed step is worked out from the Accept decisions, so it has no items of its own: say so. */
function assessedNote(evidence: Evidence[], reached: boolean): string {
  if (!reached) return 'Accept at least one item under “Affects our product” and one under “Exploited” to reach this step.';
  const latest = evidence.flatMap((e) => (e.assessment?.decision === 'accepted' ? [e.assessment.at] : [])).sort().pop();
  return `A person accepted the evidence above${latest ? ` (latest decision ${formatUtc(latest)})` : ''}.`;
}

/** The review progress: how many affects/exploited items a person has accepted or rejected. */
function reviewProgress(evidence: Evidence[]) {
  const needs = evidence.filter((e) => e.kind === 'AFFECTS_PRODUCT' || e.kind === 'EXPLOITED');
  return { done: needs.filter((e) => e.assessment).length, total: needs.length };
}

export function EvidencePanel(props: WriteProps & { focusId?: string }) {
  const { detail } = props;
  const reached = new Set(detail.ladder.reached);
  const { done, total } = reviewProgress(detail.evidence);
  return (
    <section className="card" aria-label="Evidence">
      <div className="card-head">
        <h2>Evidence</h2>
        {total > 0 && (
          <div className="progress-line" title="Affects and exploited items a person has accepted or rejected. The Assessed step needs at least one of each accepted.">
            <span>Reviewed {done} of {total}</span>
            <Bar fraction={total ? done / total : 0} className={done === total ? 'state-open' : 'state-due-soon'} />
          </div>
        )}
      </div>
      <ol className="ladder">
        {RUNGS.map((rung) => {
          const items = detail.evidence.filter((e) => e.kind === rung.kind);
          return (
            <li key={rung.kind} className={reached.has(rung.kind) ? 'rung reached' : 'rung'}>
              <span className="dot" aria-hidden="true" />
              <div className="rung-body">
                <h3>
                  {rung.title}
                  <span className="tip" title={rung.hint}><InfoIcon /></span>
                  {reached.has(rung.kind) ? <span className="badge badge-green">reached</span> : <span className="badge badge-grey">not yet</span>}
                </h3>
                {rung.kind === 'ASSESSED' && items.length === 0 && <p className="muted">{assessedNote(detail.evidence, reached.has('ASSESSED'))}</p>}
                <ul className="evidence">{items.map((e) => <EvidenceCard key={e.id} e={e} props={props} focused={props.focusId === e.id} />)}</ul>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function EvidenceCard({ e, props, focused }: { e: Evidence; props: WriteProps; focused: boolean }) {
  const { viewer } = props;
  const { busy, run } = useWrite(props);
  const [pending, setPending] = useState<'accepted' | 'rejected' | null>(null);
  const [reason, setReason] = useState('');
  const ref = useRef<HTMLLIElement>(null);
  // Arriving from a timeline dot: bring this card into view.
  useEffect(() => { if (focused) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focused]);

  const decide = async (decision: 'accepted' | 'rejected' | 'clear') => {
    await run(() => assess(props.detail.id, e.id, decision, reason));
    setPending(null);
    setReason('');
  };
  const a = e.assessment;
  const who = a ? (a.by === viewer.accountId ? 'you' : 'a team member') : '';
  const cls = ['item', a?.decision === 'rejected' ? 'rejected' : '', e.restricted ? 'restricted' : '', focused ? 'focused' : ''].filter(Boolean).join(' ');
  const when = formatEvidenceTime(e.observedAt, e.precision);

  // A source this viewer cannot open (G-3.10): time, kind and decision only. No title, text, link or buttons.
  if (e.restricted) {
    return (
      <li ref={ref} className={cls}>
        <span className="src-icon"><SourceIcon source={e.source} /></span>
        <div className="item-main">
          <div className="item-title"><strong>Restricted source</strong><span className="muted">{when}</span></div>
          <p className="muted small" title="You cannot open the original, so its text is hidden. It still counts toward the clocks, unless it was rejected.">
            Hidden: you cannot open the original.{a?.decision === 'rejected' ? ' Rejected, so excluded.' : ''}
          </p>
        </div>
        {a && <span className={a.decision === 'accepted' ? 'badge badge-green' : 'badge badge-red'}>{a.decision} by {who}</span>}
      </li>
    );
  }

  const href = `${props.siteUrl ?? ''}${sourcePath(e)}`;
  const part = sourcePart(e);
  return (
    <li ref={ref} className={cls} id={`ev-${e.id}`}>
      <span className="src-icon" title={sourceName(e.source)}><SourceIcon source={e.source} /></span>
      <div className="item-main">
        <div className="item-title">
          {props.sample
            ? <span className="source" title="Sample source: there is nothing to open.">{sourceTitle(e)}</span>
            : <a className="source" href={href} onClick={(ev) => { ev.preventDefault(); void openLink(sourcePath(e)); }}>{sourceTitle(e)} ↗</a>}
          <span className="muted">{when}</span>
          {e.basis === 'inferred' && <span className="badge badge-amber" title="Read from wording or dated by a quick search; a person should confirm it.">inferred</span>}
          {a && <span className={a.decision === 'accepted' ? 'badge badge-green' : 'badge badge-red'}>{a.decision} by {who}</span>}
        </div>
        {part && <div className="muted small">{part}</div>}
        {e.excerpt && <blockquote>{e.excerpt}</blockquote>}
        {a?.reason && <p className="muted small">Reason: {a.reason}</p>}
        {a?.decision === 'rejected' && <p className="muted small">Excluded from the clocks.</p>}
        {viewer.isAdmin && pending && (
          <div className="decide">
            <input aria-label="Reason (optional)" placeholder="Reason (optional)" value={reason} maxLength={500} onChange={(ev) => setReason(ev.target.value)} />
            <button className="btn btn-small btn-primary" disabled={busy} onClick={() => decide(pending)}>Confirm {pending === 'accepted' ? 'accept' : 'reject'}</button>
            <button className="btn btn-small" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
          </div>
        )}
      </div>
      {viewer.isAdmin && !pending && (
        <div className="item-actions">
          <button className="icon-btn icon-accept" title="Accept: this evidence is right" aria-label="Accept this evidence" disabled={busy || a?.decision === 'accepted'} onClick={() => setPending('accepted')}><CheckIcon /></button>
          <button className="icon-btn icon-reject" title="Reject: exclude this evidence from the clocks" aria-label="Reject this evidence" disabled={busy || a?.decision === 'rejected'} onClick={() => setPending('rejected')}><CrossIcon /></button>
          {a && <button className="icon-btn" title="Undo the decision" aria-label="Undo the decision" disabled={busy} onClick={() => decide('clear')}><UndoIcon /></button>}
        </div>
      )}
    </li>
  );
}
