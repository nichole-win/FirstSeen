import { useEffect, useMemo, useState } from 'react';
import { describeClockShift, type ClockShift } from '../../../src/core/clockShift';
import type { CaseDetail } from '../../../src/resolvers/types';
import { setArchived } from './api';
import { Hero } from './Hero';
import { ArchiveIcon } from './Icons';
import { EvidencePanel } from './Evidence';
import { feedTag } from './format';
import { PacketView } from './PacketView';
import { samplePacket } from '../../../src/resolvers/sample';
import { useWrite, type WriteProps } from './useWrite';

export { sourcePath } from './Evidence';

type CaseTab = 'evidence' | 'packet';

/** One case: a compact header, the story with its timeline, then tabs for the proof and the draft report. */
export function CaseView(props: WriteProps) {
  const { detail } = props;
  const [tab, setTab] = useState<CaseTab>('evidence');
  const [focusId, setFocusId] = useState<string>();
  // What the last Accept / Reject / Undo did to the arguable clock (G-8.3). Shown for a few seconds.
  const [shift, setShift] = useState<ClockShift>();
  useEffect(() => {
    if (!shift) return;
    const t = setTimeout(() => setShift(undefined), 15_000);
    return () => clearTimeout(t);
  }, [shift]);
  /** Evidence decisions go through here so the clocks before and after can be compared. */
  const onDecided = (d: CaseDetail | null) => {
    if (d) setShift(describeClockShift(detail.clocks.arguable, d.clocks.arguable));
    props.onChanged(d);
  };
  // Built once per case (a fresh object each render would make the packet reload in a loop).
  const presetPacket = useMemo(() => (props.sample ? samplePacket(detail) : undefined), [props.sample, detail]);

  /** Opens a tab and brings it into view; the buttons that call this sit further up the page. */
  const go = (next: CaseTab) => {
    setTab(next);
    setTimeout(() => document.querySelector('[data-tour="panel"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 0);
  };
  /** A click on a timeline dot: show that evidence (the proof panel scrolls to it). */
  const openEvidence = (id: string) => {
    setFocusId(id);
    setTab('evidence');
  };
  const tabs: { id: CaseTab; label: string }[] = [
    { id: 'evidence', label: `Proof (${detail.evidence.length})` },
    { id: 'packet', label: 'Draft report' },
  ];

  return (
    <div className="case">
      <CaseHeader {...props} />
      <Hero {...props} onGo={go} onOpen={openEvidence} />
      <nav className="tabs case-tabs" aria-label="Case sections" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} data-tour={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => { setTab(t.id); if (t.id !== 'evidence') setFocusId(undefined); }}>{t.label}</button>
        ))}
      </nav>
      {shift && (
        <div className={`shift-banner shift-${shift.kind}`} role="status">
          <span>{shift.text}</span>
          <button className="icon-btn" aria-label="Dismiss" title="Dismiss" onClick={() => setShift(undefined)}>×</button>
        </div>
      )}
      <div data-tour="panel">
        {tab === 'evidence' && <EvidencePanel {...props} onChanged={onDecided} focusId={focusId} />}
        {tab === 'packet' && <PacketView id={detail.id} siteUrl={props.siteUrl} detail={detail} preset={presetPacket} />}
      </div>
    </div>
  );
}

function CaseHeader(props: WriteProps) {
  const { detail, viewer } = props;
  const { busy, run } = useWrite(props);
  const c = detail.case;
  return (
    <header className="case-header">
      <h2>{detail.productName} <span className="muted case-product">· security flaw {detail.cveId}</span></h2>
      <div className="tags">
        {props.sample && <span className="badge badge-amber" title="A made-up case to explore. Nothing is stored.">Sample data</span>}
        {/* Live feeds are the normal case and stay quiet; anything else must be visible. */}
        <FeedTag label="KEV" value={c.feedSnapshot?.kev} />
        <FeedTag label="OSV" value={c.feedSnapshot?.osv} />
        {detail.archived && <span className="badge badge-grey" title="Hidden from the default case list. Nothing was deleted.">Archived</span>}
      </div>
      {viewer.isAdmin && (
        <button className="btn btn-small push-right" disabled={busy} onClick={() => run(() => setArchived(detail.id, !detail.archived))}
          title={detail.archived ? 'Show this case in the default list again' : 'Hide this case from the default list. Nothing is deleted and a rescan keeps it archived.'}>
          <ArchiveIcon /> {detail.archived ? 'Restore' : 'Archive'}
        </button>
      )}
    </header>
  );
}

function FeedTag({ label, value }: { label: string; value?: string }) {
  if (!value || value === 'live') return null;
  const { className, title } = feedTag(value);
  return <span className={className} title={title}>{label}: {value}</span>;
}
