import { useState } from 'react';

/** Copy text. Clipboard access can be blocked inside Jira's iframe, so fall back to a hidden textarea. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'offscreen';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }
}

/** A button that copies `text` and says whether it worked. */
export function CopyButton({ text, label = 'Copy', disabled }: { text: string; label?: string; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'ok' | 'failed'>('idle');
  const click = async () => {
    setState((await copyText(text)) ? 'ok' : 'failed');
    setTimeout(() => setState('idle'), 2500);
  };
  return (
    <button className="btn btn-small" onClick={click} disabled={disabled} title={disabled ? 'Nothing to copy yet' : undefined}>
      {state === 'ok' ? 'Copied ✓' : state === 'failed' ? 'Copy failed: select the text' : label}
    </button>
  );
}
