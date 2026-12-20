import { useEffect, useState } from 'react';
import { stageText } from '../../../src/core/stageText';
import type { CaseDetail, Packet } from '../../../src/resolvers/types';
import { getPacket } from './api';
import { CopyButton } from './Copy';
import { PenIcon } from './Icons';

const STAGES: { id: string; deadline: 'ew24' | 'notif72' | 'final14'; title: string; when: string }[] = [
  { id: 'early-warning', deadline: 'ew24', title: 'Early warning', when: 'within 24 h' },
  { id: 'notification', deadline: 'notif72', title: 'Notification', when: 'within 72 h' },
  { id: 'final-report', deadline: 'final14', title: 'Final report', when: '14 days after a fix' },
];

/**
 * The draft of the three CRA Art. 14 reports, one at a time: first what a person still has to
 * write, then what the proof already answers. `detail` is only a refresh signal: when a write
 * above (corrective date, accept/reject) replaces it, the draft is rebuilt.
 */
export function PacketView({ id, siteUrl, detail, preset }: { id: string; siteUrl?: string; detail: CaseDetail; preset?: Packet }) {
  const [packet, setPacket] = useState<Packet | null>();
  const [error, setError] = useState<string>();
  const [showAppendix, setShowAppendix] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  // Start at the first report that nobody has marked as submitted.
  const [stageId, setStageId] = useState(() => (STAGES.find((s) => !detail.submissions?.[s.deadline]) ?? STAGES[0]!).id);

  useEffect(() => {
    if (preset) { setPacket(preset); return; } // the sample case: built in the browser, no resolver call
    setPacket(undefined);
    getPacket(id, siteUrl).then(setPacket).catch((e) => setError(String(e)));
  }, [id, siteUrl, detail, preset]);

  if (error) return <div className="card error" role="alert">Could not build the draft: {error}</div>;
  if (packet === undefined) return <div className="card muted">Writing the draft…</div>;
  if (packet === null) return <div className="card muted">This case no longer exists.</div>;

  const fields = packet.fields.filter((f) => f.stage === stageId);
  const todo = fields.filter((f) => f.needsInput);
  const ready = fields.filter((f) => !f.needsInput);
  return (
    <section className="card proof" aria-label="CRA Art. 14 packet">
      <header className="proof-head">
        <div>
          <h2>Draft report</h2>
          <p className="lead">Three reports, mostly written from the proof. FirstSeen sends nothing: you do.</p>
        </div>
      </header>

      <div className="stages" role="group" aria-label="Which report">
        {STAGES.map((s) => {
          const of = packet.fields.filter((f) => f.stage === s.id);
          const left = of.filter((f) => f.needsInput).length;
          const sent = detail.submissions?.[s.deadline];
          return (
            <button key={s.id} type="button" className={s.id === stageId ? 'stage-btn active' : 'stage-btn'} aria-pressed={s.id === stageId} onClick={() => setStageId(s.id)}>
              <FilledRing part={sent ? 1 : (of.length - left) / Math.max(of.length, 1)} done={!!sent} />
              <span>
                <strong>{s.title}</strong>
                <span className="muted small">{s.when}</span>
                <span className={sent || left === 0 ? 'stage-left stage-ok' : 'stage-left'} title={sent ? 'A person marked this report as submitted.' : undefined}>{sent ? 'Submitted' : left > 0 ? `${left} for you to write` : 'Ready'}</span>
              </span>
            </button>
          );
        })}
      </div>

      <article className="paper">
        <header className="paper-head">
          <div>
            <h3>{STAGES.find((s) => s.id === stageId)!.title}</h3>
            <p className="muted">{detail.productName} · {detail.cveId}</p>
          </div>
          <CopyButton text={stageText(fields)} label="Copy this report" />
        </header>
        {/* The blanks come first: they are the only part a person has to write. */}
        {todo.map((f) => (
          <div key={f.id} className="blank">
            <span className="blank-pen"><PenIcon /></span>
            <div><strong>{f.label}</strong><p className="muted">{f.help}</p></div>
            <span className="blank-tag">Only you know this</span>
          </div>
        ))}
        <dl className="rows">
          {ready.map((f) => (
            <div key={f.id} className="row">
              <dt>{f.label}</dt>
              <dd>{f.value}{showHelp && <span className="muted small row-help">{f.help}</span>}</dd>
              <CopyButton text={f.value} />
            </div>
          ))}
        </dl>
        <button type="button" className="link-btn small" aria-pressed={showHelp} onClick={() => setShowHelp(!showHelp)}>{showHelp ? 'Hide explanations' : 'Explain these'}</button>
      </article>

      <details className="more">
        <summary>Proof to attach for auditors</summary>
        <p className="muted small">Every item with its time and a link back to the source, oldest first.</p>
        <div className="decide">
          <CopyButton text={packet.appendix} label="Copy proof list" />
          <DownloadButton text={packet.appendix} label="Download .md" />
          <DownloadButton text={packet.audit.json} file="audit-bundle.json" mime="application/json" label="Download .json" title="The audit bundle: timestamps, decisions, clocks and source links with the SHA-256 digest" />
          <button className="btn btn-small" onClick={() => setShowAppendix(!showAppendix)}>{showAppendix ? 'Hide' : 'Show'} proof list</button>
        </div>
        <p className="muted small digest" title="SHA-256 over the evidence timestamps, review decisions, both clocks and source links. It is inside the .json file and at the end of the proof list. A digest shows the data was not changed afterwards; it is not a signature.">
          Fingerprint (SHA-256) to show nothing changed later: <code>{packet.audit.digest}</code> <CopyButton text={packet.audit.digest} label="Copy fingerprint" />
        </p>
        {showAppendix && <pre className="value appendix">{packet.appendix}</pre>}
      </details>

      <p className="muted small">{packet.formNote}</p>
    </section>
  );
}

/** How much of a report is written already: a ring that fills. `part` is 0 to 1. */
function FilledRing({ part, done }: { part: number; done: boolean }) {
  return (
    <svg className={done || part === 1 ? 'ring ring-done' : 'ring'} viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
      <circle className="ring-track" cx="20" cy="20" r="16" />
      <circle className="ring-fill" cx="20" cy="20" r="16" pathLength={100} strokeDasharray={`${Math.round(part * 100)} 100`} transform="rotate(-90 20 20)" />
      {done || part === 1
        ? <path className="ring-check" d="M13.5 20.5l4.5 4.5 8.5-9.5" />
        : <text x="20" y="24" textAnchor="middle">{Math.round(part * 100)}%</text>}
    </svg>
  );
}

/** Offer the text as a file. (Downloads can be blocked inside Jira's iframe: Copy is the reliable way.) */
function DownloadButton({ text, file = 'evidence-appendix.md', mime = 'text/markdown', label, title }: { text: string; file?: string; mime?: string; label: string; title?: string }) {
  const click = () => {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <button className="btn btn-small" title={title} onClick={click}>{label}</button>;
}
