import { useEffect, useState } from 'react';
import type { Packet } from '../../../src/resolvers/types';
import { getPacket } from './api';
import { CopyButton } from './Copy';

const STAGES: { id: string; title: string }[] = [
  { id: 'early-warning', title: 'Early warning (within 24 h)' },
  { id: 'notification', title: 'Vulnerability notification (within 72 h)' },
  { id: 'final-report', title: 'Final report (14 days after a measure is available)' },
];

/** The CRA Art. 14 packet: ordered fields with copy buttons, and the Markdown evidence appendix. */
/** `detail` is only a refresh signal: when a write above (corrective date, accept/reject) replaces it, the packet is rebuilt. */
export function PacketView({ id, siteUrl, detail }: { id: string; siteUrl?: string; detail: unknown }) {
  const [packet, setPacket] = useState<Packet | null>();
  const [error, setError] = useState<string>();
  const [showAppendix, setShowAppendix] = useState(false);

  useEffect(() => {
    setPacket(undefined);
    getPacket(id, siteUrl).then(setPacket).catch((e) => setError(String(e)));
  }, [id, siteUrl, detail]);

  if (error) return <div className="card error" role="alert">Could not build the packet: {error}</div>;
  if (packet === undefined) return <div className="card muted">Building the packet…</div>;
  if (packet === null) return <div className="card muted">This case no longer exists.</div>;

  const missing = packet.fields.filter((f) => f.needsInput).length;
  return (
    <section className="card" aria-label="CRA Art. 14 packet">
      <h2>CRA Art. 14 packet</h2>
      <p className="muted">{packet.formNote}</p>
      <p><span className={missing > 0 ? 'badge badge-amber' : 'badge badge-green'}>{missing > 0 ? `${missing} fields need your input` : 'All fields filled'}</span></p>

      {STAGES.map((stage) => (
        <div key={stage.id} className="stage">
          <h3>{stage.title}</h3>
          {packet.fields.filter((f) => f.stage === stage.id).map((f) => (
            <div key={f.id} className={f.needsInput ? 'field needs-input' : 'field'}>
              <div className="field-head">
                <strong>{f.label}</strong>
                {f.needsInput && <span className="badge badge-amber">needs your input</span>}
                <CopyButton text={f.value} disabled={f.needsInput} />
              </div>
              {f.needsInput ? <p className="muted">{f.help}</p> : <><pre className="value">{f.value}</pre><p className="muted">{f.help}</p></>}
            </div>
          ))}
        </div>
      ))}

      <div className="stage">
        <h3>Evidence appendix (Markdown)</h3>
        <p className="muted">Every item with its time, basis and a link back to the source, oldest first.</p>
        <div className="decide">
          <CopyButton text={packet.appendix} label="Copy Markdown appendix" />
          <DownloadButton text={packet.appendix} />
          <button className="btn btn-small" onClick={() => setShowAppendix(!showAppendix)}>{showAppendix ? 'Hide' : 'Show'} appendix</button>
        </div>
        {showAppendix && <pre className="value appendix">{packet.appendix}</pre>}
      </div>
    </section>
  );
}

/** Offer the appendix as a file. (Downloads can be blocked inside Jira's iframe: Copy is the reliable way.) */
function DownloadButton({ text }: { text: string }) {
  const click = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'evidence-appendix.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <button className="btn btn-small" onClick={click}>Download .md</button>;
}
