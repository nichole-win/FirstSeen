import type { EvidenceKind, Source } from '../../../src/core/types';

/**
 * Small inline SVG icons. They use `currentColor`, so CSS classes set their colour, and
 * they carry no inline styles (Forge's CSP blocks those).
 */
function Svg({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {children}
    </svg>
  );
}

/** A bell: FirstSeen tells you in time. */
export const BellIcon = () => <Svg><path d="M8 2.2a3.8 3.8 0 0 0-3.8 3.8c0 3.6-1.4 4.8-1.4 4.8h10.4s-1.4-1.2-1.4-4.8A3.8 3.8 0 0 0 8 2.2z" /><path d="M6.8 13.2a1.3 1.3 0 0 0 2.4 0" /></Svg>;

const ICONS: Record<Source, { label: string; body: React.ReactNode }> = {
  'jira-issue': { label: 'Jira issue', body: <><rect x="2.5" y="2.5" width="11" height="11" rx="2" /><path d="M5.5 8.2l1.8 1.8 3.4-3.6" /></> },
  'jira-comment': { label: 'Jira comment', body: <><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" /></> },
  'jira-desc-change': { label: 'Jira description change', body: <><path d="M3 13l.6-2.8 6.9-6.9 2.2 2.2-6.9 6.9z" /><path d="M9.2 4.6l2.2 2.2" /></> },
  'confluence-version': { label: 'Confluence page', body: <><path d="M4 2.5h5.5L12.5 5.5v8H4z" /><path d="M9.5 2.5v3h3M6 8.5h4.5M6 10.8h4.5" /></> },
  sbom: { label: 'SBOM component', body: <><path d="M8 2l5 2.5v5L8 12 3 9.5v-5z" /><path d="M3 4.5L8 7l5-2.5M8 7v5" /></> },
  kev: { label: 'CISA KEV catalogue', body: <><path d="M8 2l5.5 10h-11z" /><path d="M8 6.5v3M8 11v.1" /></> },
  euvd: { label: 'EUVD advisory', body: <><path d="M8 2l5 2v4c0 3-2.2 4.8-5 6-2.8-1.2-5-3-5-6V4z" /></> },
  osv: { label: 'OSV advisory', body: <><path d="M8 2l5 2v4c0 3-2.2 4.8-5 6-2.8-1.2-5-3-5-6V4z" /><path d="M5.8 8l1.6 1.6L10.4 6.4" /></> },
  human: { label: 'Person', body: <><circle cx="8" cy="5.5" r="2.5" /><path d="M3 13.5c.6-2.6 2.5-4 5-4s4.4 1.4 5 4" /></> },
};

const KIND_SOURCE: Record<EvidenceKind, Source> = { MENTIONED: 'confluence-version', AFFECTS_PRODUCT: 'sbom', EXPLOITED: 'kev', ASSESSED: 'human' };

/** The picture of one kind of evidence, drawn inside another SVG (the timeline marks). */
export function KindGlyph({ kind, x, y }: { kind: EvidenceKind; x?: number; y?: number }) {
  return <svg className="kind-glyph" x={x} y={y} width="14" height="14" viewBox="0 0 16 16" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[KIND_SOURCE[kind]].body}</svg>;
}

/** The icon for where a piece of evidence came from. */
export function SourceIcon({ source }: { source: Source }) {
  const i = ICONS[source] ?? ICONS.human;
  return <Svg label={i.label}>{i.body}</Svg>;
}

/** What the source is called in words (also used as a tooltip). */
export const sourceName = (source: Source): string => (ICONS[source] ?? ICONS.human).label;

export const CheckIcon = () => <Svg><path d="M3.5 8.5l3 3 6-6.5" /></Svg>;
export const CrossIcon = () => <Svg><path d="M4 4l8 8M12 4l-8 8" /></Svg>;
export const UndoIcon = () => <Svg><path d="M5.5 3.5L3 6l2.5 2.5" /><path d="M3 6h6a3.5 3.5 0 010 7H6" /></Svg>;
export const OpenIcon = () => <Svg><path d="M6 3.5H3.5v9h9V10M9.5 3h3.5v3.5M13 3L7.5 8.5" /></Svg>;
export const PenIcon = () => <Svg>{ICONS['jira-desc-change'].body}</Svg>;
export const ArrowIcon = () => <Svg><path d="M2.5 8h11M9.5 4l4 4-4 4" /></Svg>;
export const ClockIcon = () => <Svg><circle cx="8" cy="8" r="6" /><path d="M8 4.5V8l2.3 1.5" /></Svg>;
export const InfoIcon = () => <Svg><circle cx="8" cy="8" r="6" /><path d="M8 7.2V11M8 5v.1" /></Svg>;
export const ArchiveIcon = () => <Svg><rect x="2" y="3" width="12" height="3" rx="1" /><path d="M3 6v6.5h10V6M6.5 9h3" /></Svg>;

/** A thin horizontal bar, drawn in SVG so no inline style is needed. `fraction` is 0 to 1. */
export function Bar({ fraction, className }: { fraction: number; className?: string }) {
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <svg className={`bar ${className ?? ''}`} viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
      <rect className="bar-track" x="0" y="0" width="100" height="6" />
      {f > 0 && <rect className="bar-fill" x="0" y="0" width={Math.max(f * 100, 3)} height="6" />}
    </svg>
  );
}

/** Replay controls. Drawn, not typed: a "▶" character turns into an emoji on some phones. */
export const PlayIcon = () => <svg className="icon" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 1.8v10.4c0 .6.7 1 1.2.7l8-5.2c.5-.3.5-1 0-1.4l-8-5.2C3.7.8 3 1.2 3 1.8z" /></svg>;
export const PauseIcon = () => <svg className="icon" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path fill="currentColor" d="M3 1.5h3v11H3zM8 1.5h3v11H8z" /></svg>;
