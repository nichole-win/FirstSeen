import { useEffect, useState } from 'react';
import type { CaseDetail, Packet } from '../../../src/resolvers/types';
import { getPacket } from './api';
import { CopyButton } from './Copy';
import { ChevronIcon } from './Icons';

const STAGES: { id: string; deadline: 'ew24' | 'notif72' | 'final14'; title: string }[] = [
  { id: 'early-warning', deadline: 'ew24', title: 'Early warning (within 24 h)' },
  { id: 'notification', deadline: 'notif72', title: 'Vulnerability notification (within 72 h)' },
  { id: 'final-report', deadline: 'final14', title: 'Final report (14 days after a measure is available)' },
];

/**
 * The CRA Art. 14 packet as a checklist: one collapsible section per stage, "x of y ready",
 * and the Markdown evidence appendix. `detail` is only a refresh signal: when a write above
 * (corrective date, accept/reject) replaces it, the packet is rebuilt.
 */
export function PacketView({ id, siteUrl, detail, preset }: { id: string; siteUrl?: string; detail: CaseDetail; preset?: Packet }) {
  const [packet, setPacket] = useState<Packet | null>();
  const [error, setError] = useState<string>();
  const [showAppendix, setShowAppendix] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set(['early-warning']));

  useEffect(() => {
    if (preset) { setPacket(preset); return; } // the sample case: built in the browser, no resolver call
    setPacket(undefined);
    getPacket(id, siteUrl).then(setPacket).catch((e) => setError(String(e)));
  }, [id, siteUrl, detail, preset]);

  if (error) return <div className="card error" role="alert">Could not build the packet: {error}</div>;
  if (packet === undefined) return <div className="card muted">Building the packet…</div>;
  if (packet === null) return <div className="card muted">This case no longer exists.</div>;

  const missing = packet.fields.filter((f) => f.needsInput).length;
  const toggle = (stage: string) => setOpen((s) => { const n = new Set(s); if (n.has(stage)) n.delete(stage); else n.add(stage); return n; });
  return (
    <section className="card" aria-label="CRA Art. 14 packet">
      <div className="card-head">
        <h2>CRA Art. 14 packet</h2>
        <span className={missing > 0 ? 'badge badge-amber' : 'badge badge-green'}>{missing > 0 ? `${missing} fields need your input` : 'All fields filled'}</span>
        <button className="btn btn-small push-right" aria-pressed={showHelp} onClick={() => setShowHelp(!showHelp)}>{showHelp ? 'Hide help' : 'Show help'}</button>
      </div>
      <p className="muted">{packet.formNote}</p>

      {STAGES.map((stage) => {
        const fields = packet.fields.filter((f) => f.stage === stage.id);
        const ready = fields.filter((f) => !f.needsInput).length;
        const isOpen = open.has(stage.id);
        return (
          <div key={stage.id} className="stage">
            <button className="stage-head" aria-expanded={isOpen} onClick={() => toggle(stage.id)}>
              <span className={isOpen ? 'chevron open' : 'chevron'}><ChevronIcon /></span>
              <span className="stage-title">{stage.title}</span>
              {detail.submissions?.[stage.deadline] && <span className="badge badge-green" title="A person marked this report as submitted.">Submitted</span>}
              <span className={ready === fields.length ? 'badge badge-green' : 'badge badge-amber'}>{ready} of {fields.length} ready</span>
            </button>
            {isOpen && fields.map((f) => (
              <div key={f.id} className={f.needsInput ? 'field needs-input' : 'field'}>
                <div className="field-head">
                  <strong>{f.label}</strong>
                  {f.needsInput && <span className="badge badge-amber">needs your input</span>}
                  <CopyButton text={f.value} disabled={f.needsInput} />
                </div>
                {!f.needsInput && <pre className="value">{f.value}</pre>}
                {(f.needsInput || showHelp) && <p className="muted small">{f.help}</p>}
              </div>
            ))}
          </div>
        );
      })}

      <div className="stage">
        <h3>Evidence appendix (Markdown)</h3>
        {showHelp && <p className="muted small">Every item with its time, basis and a link back to the source, oldest first.</p>}
        <div className="decide">
          <CopyButton text={packet.appendix} label="Copy Markdown appendix" />
          <DownloadButton text={packet.appendix} />
          <DownloadButton text={packet.audit.json} file="audit-bundle.json" mime="application/json" label="Download .json" title="The audit bundle: timestamps, decisions, clocks and source links with the SHA-256 digest" />
          <button className="btn btn-small" onClick={() => setShowAppendix(!showAppendix)}>{showAppendix ? 'Hide' : 'Show'} appendix</button>
        </div>
        <p className="muted small digest" title="SHA-256 over the evidence timestamps, review decisions, both clocks and source links. It is inside the .json file and at the end of the Markdown appendix. A digest shows the data was not changed afterwards; it is not a signature.">
          Integrity SHA-256: <code>{packet.audit.digest}</code> <CopyButton text={packet.audit.digest} label="Copy digest" />
        </p>
        {showAppendix && <pre className="value appendix">{packet.appendix}</pre>}
      </div>
    </section>
  );
}

/** Offer the appendix as a file. (Downloads can be blocked inside Jira's iframe: Copy is the reliable way.) */
function DownloadButton({ text, file = 'evidence-appendix.md', mime = 'text/markdown', label = 'Download .md', title }: { text: string; file?: string; mime?: string; label?: string; title?: string }) {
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
