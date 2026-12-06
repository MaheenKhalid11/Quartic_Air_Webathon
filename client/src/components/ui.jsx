import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle, Info, Warning, WarningOctagon, SpinnerGap } from '@phosphor-icons/react';
import { LEVEL_META, L, pct } from '../lib/format.js';

export function Spinner({ size = 16 }) {
  return <SpinnerGap size={size} className="animate-spin" aria-hidden />;
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-[6px] bg-line/70 ${className}`} aria-hidden />;
}

export function Field({ label, error, hint, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-ink-3">{hint}</p>}
      {error && (
        <p className="mt-1 text-xs text-risk-high" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const LEVEL_ICON = { low: CheckCircle, moderate: Warning, high: WarningOctagon };

export function LevelBadge({ level, size = 'sm' }) {
  const { i18n } = useTranslation();
  if (!level) return null;
  const meta = LEVEL_META[level];
  const Icon = LEVEL_ICON[level];
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${size === 'sm' ? 'text-sm' : 'text-base'}`} style={{ color: meta.color }}>
      <Icon size={size === 'sm' ? 16 : 20} weight="fill" aria-hidden />
      {L(meta, i18n.language)}
    </span>
  );
}

export function LevelCard({ level, summary }) {
  const { i18n } = useTranslation();
  const meta = LEVEL_META[level];
  const Icon = LEVEL_ICON[level];
  return (
    <section className="rounded-[10px] border border-line bg-surface p-5" style={{ borderInlineStartWidth: 4, borderInlineStartColor: meta.color }}>
      <p className="eyebrow">{i18n.language === 'ur' ? 'تجویز کی سطح' : 'Suggestion level'}</p>
      <div className="mt-2 flex items-center gap-2" style={{ color: meta.color }}>
        <Icon size={24} weight="fill" aria-hidden />
        <h2 className="text-[24px] font-semibold">{L(meta, i18n.language)}</h2>
      </div>
      {summary && <p className="mt-3 text-ink-2">{summary}</p>}
    </section>
  );
}

export function Gauge({ value, animate = true }) {
  const { i18n } = useTranslation();
  const [shown, setShown] = useState(animate ? 0 : value);
  useEffect(() => {
    if (!animate) return setShown(value);
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value, animate]);
  const r = 70;
  const circ = Math.PI * r;
  const color = value >= 0.7 ? 'var(--risk-high)' : value >= 0.35 ? 'var(--risk-mid)' : 'var(--risk-low)';
  return (
    <div className="flex flex-col items-center" dir="ltr">
      <svg viewBox="0 0 180 100" className="w-[200px]" role="img" aria-label={`Tuberculosis model score ${pct(value)}`}>
        <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="var(--line)" strokeWidth="14" strokeLinecap="round" />
        <path
          d="M20 90 A70 70 0 0 1 160 90"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - shown)}
          style={{ transition: 'stroke-dashoffset 900ms ease-out' }}
        />
        <text x="90" y="82" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="30" fontWeight="500" fill="var(--ink)">
          {pct(value)}
        </text>
      </svg>
      <p className="mt-1 max-w-[260px] text-center text-xs text-ink-3">
        {i18n.language === 'ur' ? 'ماڈل اسکور، بیماری کا امکان نہیں' : 'Model score, not a probability of disease'}
      </p>
    </div>
  );
}

export function Disclaimer({ className = '' }) {
  const { i18n } = useTranslation();
  return (
    <p className={`flex gap-2 text-sm text-ink-2 ${className}`}>
      <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
      {i18n.language === 'ur'
        ? 'سینا اسکین صرف اسکریننگ کی تجویز دیتا ہے، تشخیص نہیں۔ ہر نتیجے کی تصدیق کسی مستند ڈاکٹر سے کروائیں، اور تپ دق کے لیے بلغم کا ٹیسٹ ضروری ہے۔'
        : 'SeenaScan gives a screening suggestion, not a diagnosis. Every result should be confirmed by a qualified doctor and, for tuberculosis, a sputum test.'}
    </p>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel, danger, onConfirm, onClose, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(440px,calc(100vw-32px))] rounded-[10px] border border-line bg-surface p-0 text-ink backdrop:bg-black/40">
      <div className="p-6">
        <h2 className="text-[22px]">{title}</h2>
        {body && <p className="mt-2 text-ink-2">{body}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={danger ? { background: 'var(--risk-high)' } : undefined}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy && <Spinner />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function Modal({ open, onClose, title, children, width = 560 }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto rounded-[10px] border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
      style={{ width: `min(${width}px, calc(100vw - 32px))` }}
    >
      <div className="flex items-center justify-between border-b border-line px-6 py-4">
        <h2 className="text-[22px]">{title}</h2>
        <button type="button" className="btn btn-ghost min-h-9 px-2" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="p-6">{open && children}</div>
    </dialog>
  );
}

export function EmptyState({ title, body, action }) {
  return (
    <div className="rounded-[10px] border border-dashed border-line px-6 py-12 text-center">
      <p className="font-serif text-[22px] text-ink">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-md text-ink-2">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error, onRetry }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface p-5" role="alert">
      <p className="font-medium text-risk-high">Could not load this.</p>
      <p className="mt-1 text-sm text-ink-2">{error?.message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary mt-3" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
