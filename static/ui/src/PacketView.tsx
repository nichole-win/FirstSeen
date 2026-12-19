import { useEffect, useState } from 'react';
import { stageText } from '../../../src/core/stageText';
import type { CaseDetail, Packet } from '../../../src/resolvers/types';
import { getPacket } from './api';
import { CopyButton } from './Copy';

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
    <section className="card" aria-label="CRA Art. 14 packet">
      <h2>Draft report</h2>
      <p className="lead">The law asks for three reports. Most of each one is already written from the proof.</p>

      <div className="steps" role="group" aria-label="Which report">
        {STAGES.map((s) => {
          const left = packet.fields.filter((f) => f.stage === s.id && f.needsInput).length;
          return (
            <button key={s.id} className={s.id === stageId ? 'step active' : 'step'} aria-pressed={s.id === stageId} onClick={() => setStageId(s.id)}>
              <strong>{s.title}</strong>
              <span className="muted small">{s.when}</span>
              {detail.submissions?.[s.deadline]
                ? <span className="badge badge-green" title="A person marked this report as submitted.">Submitted</span>
                : <span className={left > 0 ? 'badge badge-amber' : 'badge badge-green'}>{left > 0 ? `${left} to fill in` : 'Ready'}</span>}
            </button>
          );
        })}
      </div>

      {todo.length > 0 && (
        <div className="todo">
          <h3>Only you know this</h3>
          <ul>{todo.map((f) => <li key={f.id}><strong>{f.label}</strong><span className="muted small">{f.help}</span></li>)}</ul>
        </div>
      )}

      <div className="rows-head">
        <h3>Already written</h3>
        <CopyButton text={stageText(fields)} label="Copy this report" />
        <button className="link-btn push-right small" aria-pressed={showHelp} onClick={() => setShowHelp(!showHelp)}>{showHelp ? 'Hide explanations' : 'Explain these'}</button>
      </div>
      <dl className="rows">
        {ready.map((f) => (
          <div key={f.id} className="row">
            <dt>{f.label}</dt>
            <dd>{f.value}{showHelp && <span className="muted small row-help">{f.help}</span>}</dd>
            <CopyButton text={f.value} />
          </div>
        ))}
      </dl>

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
