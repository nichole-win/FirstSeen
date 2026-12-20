import { useEffect, useRef, useState } from 'react';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import { assess, openLink } from './api';
import { formatEvidenceTime, formatUtc } from './format';
import { CheckIcon, CrossIcon, SourceIcon, sourceName, UndoIcon } from './Icons';
import { useWrite, type WriteProps } from './useWrite';

/** The two questions a person answers, in plain words. Plain mentions are background and fold away. */
const QUESTIONS: { kind: EvidenceKind; title: string; hint: string }[] = [
  { kind: 'AFFECTS_PRODUCT', title: 'Does it affect our product?', hint: 'A part in your parts list (SBOM) is an affected version.' },
  { kind: 'EXPLOITED', title: 'Is it being attacked?', hint: 'A public list or your own text says attackers are using it.' },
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

/** The Assessed step is worked out from the Accept decisions: say what it took, or what is left. */
function assessedNote(evidence: Evidence[], reached: boolean): string {
  if (!reached) return 'The check is complete once you accept at least one item under each question.';
  const latest = evidence.flatMap((e) => (e.assessment?.decision === 'accepted' ? [e.assessment.at] : [])).sort().pop();
  return `A person has checked both answers${latest ? ` (latest decision ${formatUtc(latest)})` : ''}.`;
}

/** How many affects/exploited items this viewer could still check. Hidden sources cannot be checked. */
const waiting = (evidence: Evidence[]) =>
  evidence.filter((e) => (e.kind === 'AFFECTS_PRODUCT' || e.kind === 'EXPLOITED') && !e.assessment && !e.restricted).length;

export function EvidencePanel(props: WriteProps & { focusId?: string }) {
  const { detail, viewer } = props;
  const reached = new Set(detail.ladder.reached);
  const left = waiting(detail.evidence);
  const card = (e: Evidence) => <EvidenceCard key={e.id} e={e} props={props} focused={props.focusId === e.id} />;
  const mentions = detail.evidence.filter((e) => e.kind === 'MENTIONED');
  return (
    <section className="card" aria-label="Evidence">
      <h2>Proof</h2>
      <p className="lead">
        {left === 0
          ? 'Nothing is waiting for a check.'
          : `${left} ${left === 1 ? 'item waits' : 'items wait'} for a check. ${viewer.isAdmin ? 'Open each source and say if it is right.' : 'A Jira administrator accepts or rejects each one.'}`}
      </p>
      {QUESTIONS.map((q) => {
        const items = detail.evidence.filter((e) => e.kind === q.kind);
        return (
          <div key={q.kind} className="question">
            <h3 title={q.hint}>
              {q.title}
              {reached.has(q.kind) ? <span className="badge badge-green">Evidence suggests yes</span> : <span className="badge badge-grey">No proof yet</span>}
            </h3>
            <ul className="evidence">{items.map(card)}</ul>
          </div>
        );
      })}
      <p className="muted">{assessedNote(detail.evidence, reached.has('ASSESSED'))}</p>
      {mentions.length > 0 && (
        // Opens by itself when the timeline sent the reader to one of these items.
        <details className="more" open={mentions.some((e) => e.id === props.focusId) || undefined}>
          <summary>Where it was mentioned <span className="muted">{mentions.length}</span></summary>
          <ul className="evidence">{mentions.map(card)}</ul>
        </details>
      )}
    </section>
  );
}

function EvidenceCard({ e, props, focused }: { e: Evidence; props: WriteProps; focused: boolean }) {
  const { viewer } = props;
  const { busy, run } = useWrite(props);
  const [pending, setPending] = useState<'accepted' | 'rejected' | null>(null);
  const [reason, setReason] = useState('');
  // A decided item folds to one line; what still needs a person stays open.
  const [open, setOpen] = useState(!e.assessment || focused);
  useEffect(() => { if (focused) setOpen(true); }, [focused]);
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
          {e.basis === 'inferred' && <span className="badge badge-amber" title="Read from wording or dated by a quick search; a person should confirm it.">read from wording</span>}
          {a && <span className={a.decision === 'accepted' ? 'badge badge-green' : 'badge badge-red'}>{a.decision} by {who}</span>}
          {a && <button type="button" className="link-btn small push-right" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>}
        </div>
        {open && <>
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
        {viewer.isAdmin && !pending && (
          <div className="decide">
            {a
              ? <button className="btn btn-small" disabled={busy} onClick={() => decide('clear')}><UndoIcon /> Undo</button>
              : (
                <>
                  <button className="btn btn-small" disabled={busy} onClick={() => setPending('accepted')}><CheckIcon /> Yes, this is right</button>
                  <button className="btn btn-small" disabled={busy} onClick={() => setPending('rejected')}><CrossIcon /> No, leave it out</button>
                </>
              )}
          </div>
        )}
        </>}
      </div>
    </li>
  );
}
