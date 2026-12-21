import { useEffect, useRef, useState } from 'react';
import type { ClockPart } from '../../../src/core/clocks';
import { markText, readListing, readParts, whatIf } from '../../../src/core/evidenceView';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { assess, openLink } from './api';
import { MiniDial } from './Dial';
import { formatDuration, formatEvidenceTime, formatUtc, shortDay, shortTime } from './format';
import { ArrowIcon, CheckIcon, ClockIcon, CrossIcon, KindGlyph, OpenIcon, SourceIcon, sourceName, UndoIcon } from './Icons';
import { useNow, useWrite, type WriteProps } from './useWrite';

/** The three facts the clock needs, as questions, in the same order as the timeline rows. */
const LINKS: { kind: EvidenceKind; part: ClockPart; title: string; hint: string; show: number }[] = [
  { kind: 'MENTIONED', part: 'internalMention', title: 'Did someone write it down?', hint: 'A page, issue or comment of yours names the flaw.', show: 1 },
  { kind: 'AFFECTS_PRODUCT', part: 'affects', title: 'Does it affect our product?', hint: 'Your parts list (SBOM) holds an affected version.', show: 3 },
  { kind: 'EXPLOITED', part: 'exploited', title: 'Is it being attacked?', hint: 'A public list or your own text says so.', show: 3 },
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
  if (e.ref.version) bits.push(`page version ${e.ref.version}`);
  return bits.join(' · ');
}

/** How many affects/exploited items this viewer could still check. Hidden sources cannot be checked. */
const waiting = (evidence: Evidence[]) =>
  evidence.filter((e) => (e.kind === 'AFFECTS_PRODUCT' || e.kind === 'EXPLOITED') && !e.assessment && !e.restricted).length;

/**
 * The proof as a chain (goal G-20.1): three questions on one line, and the line ends at the
 * clock. Each source looks like what it is, with the words FirstSeen read marked in it.
 */
export function EvidencePanel(props: WriteProps & { focusId?: string }) {
  const { detail, viewer } = props;
  const { clocks, evidence } = detail;
  const now = useNow();
  const left = waiting(evidence);
  const last = clocks.decidedBy && clocks.firsts[clocks.decidedBy];
  const untilNow = (at: string) => Math.max(0, (clocks.started ? Date.parse(clocks.started.at) : now) - Date.parse(at));
  return (
    <section className="card proof" aria-label="Evidence">
      <header className="proof-head">
        <div>
          <h2>Proof</h2>
          <p className="lead">The 24 hours need three facts. Here is each one, and where it came from.</p>
        </div>
        {left > 0
          ? <span className="proof-state proof-wait" title={viewer.isAdmin ? 'Open each source and say if it is right.' : 'A Jira administrator accepts or rejects each one.'}>{left} to check</span>
          : detail.ladder.assessed && <span className="proof-state proof-ok"><CheckIcon /> Checked by a person</span>}
      </header>
      <ol className="chain">
        {LINKS.map((q) => <Link key={q.kind} q={q} props={props} last={last?.id} />)}
        <li className={clocks.arguable ? 'link link-end' : 'link link-end link-missing'}>
          <div className="link-rail">
            <span className="link-node"><MiniDial elapsedMs={clocks.arguable && untilNow(clocks.arguable.at)} /></span>
            <div>
              <h3>{clocks.arguable ? 'The 24 hours start' : 'No clock yet'}</h3>
            </div>
          </div>
          <p className="link-result">
            {clocks.arguable
              ? <><strong>{formatUtc(clocks.arguable.at)}</strong> Evidence suggests you could have known from here on: all three facts were there.{clocks.arguable.approximate && ' The time is approximate: a source gives the date only.'}</>
              : 'It starts when all three questions have proof.'}
          </p>
        </li>
      </ol>
    </section>
  );
}

function Link({ q, props, last }: { q: (typeof LINKS)[number]; props: WriteProps & { focusId?: string }; last?: string }) {
  const { evidence } = props.detail;
  const items = evidence.filter((e) => e.kind === q.kind);
  const found = items.some((e) => e.assessment?.decision !== 'rejected');
  const [more, setMore] = useState(false);
  // The item that dated this fact comes first, then whatever still waits for a person.
  const first = props.detail.clocks.firsts[q.part]?.id;
  const rank = (e: Evidence) => (e.id === first ? 0 : e.assessment ? 2 : 1);
  const sorted = [...items].sort((a, b) => rank(a) - rank(b));
  const hidden = sorted.slice(q.show);
  // A timeline mark may point at a folded item: unfold then.
  const all = more || hidden.some((e) => e.id === props.focusId);
  return (
    <li className={found ? 'link' : 'link link-missing'}>
      <div className="link-rail">
        <span className="link-node"><KindGlyph kind={q.kind} /></span>
        <div>
          <h3>{q.title}</h3>
          <p className={found ? 'link-yes' : 'muted'}>{found ? 'Evidence suggests yes' : 'Nothing found yet'}</p>
          {!found && <p className="muted small">{q.hint}</p>}
        </div>
      </div>
      <div className="link-docs">
        {sorted.length > 0 && <ul>{(all ? sorted : sorted.slice(0, q.show)).map((e) => <EvidenceCard key={e.id} e={e} props={props} focused={props.focusId === e.id} decisive={e.id === last} lead={e.id === first} />)}</ul>}
        {hidden.length > 0 && !all && <button type="button" className="link-btn" onClick={() => setMore(true)}>Show {hidden.length} more</button>}
      </div>
    </li>
  );
}

/** When the source says it happened, like a page of a calendar. Always UTC. */
function When({ e }: { e: Evidence }) {
  const [d, mon] = shortDay(e.observedAt).split(' ');
  return (
    <time className="when-tile" dateTime={e.observedAt} title={formatEvidenceTime(e.observedAt, e.precision)}>
      <span className="when-month">{mon} {e.observedAt.slice(0, 4)}</span>
      <strong>{d}</strong>
      <span className="when-time">{e.precision === 'day' ? 'or before' : `${shortTime(e.observedAt)} UTC`}</span>
    </time>
  );
}

/** The content, shown as the kind of thing it is. Anything unexpected is shown as the plain quote. */
function Content({ e }: { e: Evidence }) {
  if (!e.excerpt) return null;
  const sbom = e.source === 'sbom' ? readParts(e.excerpt) : undefined;
  if (sbom) {
    return (
      <div className="doc-parts">
        {sbom.parts.map((p) => (
          <div key={`${p.ecosystem}/${p.name}@${p.version}`} className="doc-part">
            <code className="doc-part-name">{p.name}</code>
            <span className="doc-version">{p.version}</span>
            <span className="muted small">{p.ecosystem}</span>
          </div>
        ))}
        <p className="small muted">Affected version, says OSV: {sbom.advisories.join(', ')}</p>
      </div>
    );
  }
  const listing = e.source === 'kev' || e.source === 'euvd' ? readListing(e.excerpt) : undefined;
  if (listing) return <div className="doc-listing"><strong>{listing.name}</strong><p>{listing.text}</p></div>;
  return (
    <blockquote className="doc-quote">
      {markText(e.excerpt, e).map((s, i) => (s.mark ? <mark key={i} className={`mark-${s.mark}`}>{s.text}</mark> : s.text))}
    </blockquote>
  );
}

const TILE: Partial<Record<Evidence['source'], string>> = { sbom: 'purple', kev: 'teal', euvd: 'teal', osv: 'teal' };

/** "What if this is wrong?": the clock today beside the clock without this item. Nothing is saved. */
function WhatIfView({ e, detail }: { e: Evidence; detail: CaseDetail }) {
  const now = useNow();
  const r = whatIf(detail.evidence, detail.case, e.id);
  const { arguable, started } = detail.clocks;
  const since = (at?: string) => (at ? Math.max(0, (started ? Date.parse(started.at) : now) - Date.parse(at)) : undefined);
  const side = (name: string, at?: string) => (
    <div className="whatif-side">
      <MiniDial elapsedMs={since(at)} />
      <span><span className="muted small">{name}</span><strong>{at ? formatDuration(since(at)!) : 'No clock'}</strong></span>
    </div>
  );
  return (
    <div className={`whatif whatif-${r.kind}`} role="status">
      {arguable && <div className="whatif-pair">{side('With it', arguable.at)}<ArrowIcon />{side('Without it', r.at)}</div>}
      <p>{r.text}</p>
    </div>
  );
}

function EvidenceCard({ e, props, focused, decisive, lead }: { e: Evidence; props: WriteProps; focused: boolean; decisive: boolean; lead: boolean }) {
  const { viewer, detail } = props;
  const { busy, run } = useWrite(props);
  const [pending, setPending] = useState<'accepted' | 'rejected' | null>(null);
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  // A decided item folds to one line, unless it dated the fact or was read from wording:
  // there the marked words are the reason to look.
  const stays = lead || e.basis === 'inferred';
  const [open, setOpen] = useState(!e.assessment || focused || stays);
  useEffect(() => { if (focused) setOpen(true); }, [focused]);
  const ref = useRef<HTMLLIElement>(null);
  // Arriving from a timeline mark: bring this card into view.
  useEffect(() => { if (focused) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focused]);

  const decide = async (decision: 'accepted' | 'rejected' | 'clear') => {
    await run(() => assess(detail.id, e.id, decision, reason));
    setPending(null);
    setReason('');
    setAsking(false);
  };
  const a = e.assessment;
  const who = a ? (a.by === viewer.accountId ? 'you' : 'a team member') : '';
  const rejected = a?.decision === 'rejected';
  const cls = ['doc', rejected ? 'doc-out' : '', focused ? 'doc-focused' : '', decisive ? 'doc-last' : ''].filter(Boolean).join(' ');
  const stamp = a && <span className={rejected ? 'stamp stamp-out' : 'stamp'} title={formatUtc(a.at)}>{rejected ? <CrossIcon /> : <CheckIcon />} {rejected ? 'Left out' : 'Checked'} by {who}</span>;

  // A source this viewer cannot open (G-3.10): time, kind and decision only. No title, text, link or buttons.
  if (e.restricted) {
    return (
      <li ref={ref} className={cls}>
        <When e={e} />
        <div className="doc-main">
          <div className="doc-head"><strong>Restricted source</strong>{stamp}</div>
          <p className="muted small" title="You cannot open the original, so its text is hidden. It still counts toward the clocks, unless it was rejected.">
            Hidden: you cannot open the original.{rejected ? ' Left out of the clocks.' : ''}
          </p>
        </div>
      </li>
    );
  }

  const href = `${props.siteUrl ?? ''}${sourcePath(e)}`;
  const meta = [sourceName(e.source), sourcePart(e), e.actor && `by ${e.actor}`].filter((x) => x && x !== sourceTitle(e)).join(' · ');
  return (
    <li ref={ref} className={cls} id={`ev-${e.id}`}>
      <When e={e} />
      <div className="doc-main">
        <div className="doc-head">
          <span className={`doc-tile tile-${TILE[e.source] ?? 'blue'}`}><SourceIcon source={e.source} /></span>
          <div className="doc-title">
            {props.sample
              ? <strong title="Sample source: there is nothing to open.">{sourceTitle(e)}</strong>
              : <a href={href} onClick={(ev) => { ev.preventDefault(); void openLink(sourcePath(e)); }}>{sourceTitle(e)} <OpenIcon /></a>}
            <span className="muted small">{meta}</span>
          </div>
          {stamp}
          {a && !stays && <button type="button" className="link-btn small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>}
        </div>
        {open && <>
          <Content e={e} />
          {(decisive || e.basis === 'inferred') && (
            <p className="doc-notes small">
              {decisive && <span className="note-last"><ClockIcon /> Last to arrive, so it starts the clock</span>}
              {e.basis === 'inferred' && <span className="muted" title="The marked words made FirstSeen read it this way. A person should confirm it.">Read from the marked words</span>}
            </p>
          )}
          {a?.reason && !props.sample && <p className="muted small">Reason: {a.reason}</p>}
          {viewer.isAdmin && pending ? (
            <div className="doc-decide">
              {pending === 'rejected' && <WhatIfView e={e} detail={detail} />}
              <input aria-label="Reason (optional)" placeholder="Reason (optional)" value={reason} maxLength={500} onChange={(ev) => setReason(ev.target.value)} />
              <div className="doc-actions">
                <button className="btn btn-primary" disabled={busy} onClick={() => decide(pending)}>{pending === 'accepted' ? 'Confirm: it is right' : 'Confirm: leave it out'}</button>
                <button className="btn" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="doc-decide">
              <div className="doc-actions">
                {viewer.isAdmin && (a
                  ? <button className="btn" disabled={busy} onClick={() => decide('clear')}><UndoIcon /> Undo</button>
                  : e.kind !== 'MENTIONED' && (
                    <>
                      <button className="btn btn-yes" disabled={busy} onClick={() => setPending('accepted')}><CheckIcon /> Yes, this is right</button>
                      <button className="btn" disabled={busy} onClick={() => setPending('rejected')}><CrossIcon /> No, leave it out</button>
                    </>
                  ))}
                {viewer.isAdmin && !a && e.kind === 'MENTIONED' && <button className="btn" disabled={busy} onClick={() => setPending('rejected')}><CrossIcon /> Leave it out</button>}
                {!rejected && detail.clocks.arguable && <button type="button" className="link-btn" aria-expanded={asking} onClick={() => setAsking(!asking)}>{asking ? 'Close' : 'What if this is wrong?'}</button>}
              </div>
              {asking && <WhatIfView e={e} detail={detail} />}
            </div>
          )}
        </>}
      </div>
    </li>
  );
}
