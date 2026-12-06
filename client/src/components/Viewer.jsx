import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { ArrowsIn, Columns, Keyboard, MagnifyingGlassMinus, MagnifyingGlassPlus } from '@phosphor-icons/react';
import { fmtDate } from '../lib/format.js';

function Slider({ label, value, min, max, onChange, suffix = '%' }) {
  const id = `s-${label.replace(/\s/g, '')}`;
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-24 shrink-0 text-xs text-[#AEB4B9]">
        {label}
      </label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#6FB59A]" />
      <span className="w-10 text-end font-mono text-xs text-[#D7DBDE]">
        {value}
        {suffix}
      </span>
    </div>
  );
}

const ctl = 'inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-[#2A3136] px-2.5 text-sm text-[#D7DBDE] hover:border-[#4A545B] focus-visible:shadow-[0_0_0_3px_rgba(111,181,154,.4)]';

export default function Viewer({ imageUrl, heatmapUrl, previous, alt = 'Chest X-ray', compact = false }) {
  const { i18n } = useTranslation();
  const ur = i18n.language === 'ur';
  const [showHeat, setShowHeat] = useState(true);
  const [opacity, setOpacity] = useState(60);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [invert, setInvert] = useState(false);
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(50);
  const [help, setHelp] = useState(false);
  const api = useRef(null);
  const root = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.metaKey || e.ctrlKey) return;
      if (e.key === 'h' || e.key === 'H') setShowHeat((v) => !v);
      else if (e.key === 'i' || e.key === 'I') setInvert((v) => !v);
      else if (e.key === '+' || e.key === '=') api.current?.zoomIn();
      else if (e.key === '-') api.current?.zoomOut();
      else if (e.key === '0') {
        api.current?.resetTransform();
        setBrightness(100);
        setContrast(100);
        setInvert(false);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filter = `brightness(${brightness}%) contrast(${contrast}%)${invert ? ' invert(1)' : ''}`;

  return (
    <div ref={root} className="flex h-full flex-col rounded-[10px] bg-lightbox text-[#D7DBDE]" dir="ltr">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#20262A] p-3">
        <button type="button" className={ctl} onClick={() => api.current?.zoomIn()} aria-label="Zoom in">
          <MagnifyingGlassPlus size={16} />
        </button>
        <button type="button" className={ctl} onClick={() => api.current?.zoomOut()} aria-label="Zoom out">
          <MagnifyingGlassMinus size={16} />
        </button>
        <button type="button" className={ctl} onClick={() => api.current?.resetTransform()} aria-label="Fit to screen">
          <ArrowsIn size={16} /> {ur ? 'فٹ' : 'Fit'}
        </button>
        {heatmapUrl && (
          <button type="button" className={ctl} aria-pressed={showHeat} onClick={() => setShowHeat((v) => !v)} style={showHeat ? { borderColor: '#6FB59A', color: '#fff' } : undefined}>
            {ur ? 'ہیٹ میپ' : 'Heatmap'} <span className="font-mono text-xs text-[#8A9096]">H</span>
          </button>
        )}
        <button type="button" className={ctl} aria-pressed={invert} onClick={() => setInvert((v) => !v)} style={invert ? { borderColor: '#6FB59A', color: '#fff' } : undefined}>
          {ur ? 'الٹ' : 'Invert'} <span className="font-mono text-xs text-[#8A9096]">I</span>
        </button>
        {previous?.image?.url && (
          <button type="button" className={ctl} aria-pressed={compare} onClick={() => setCompare((v) => !v)} style={compare ? { borderColor: '#6FB59A', color: '#fff' } : undefined}>
            <Columns size={16} /> {ur ? 'پچھلے سے موازنہ' : 'Compare with previous'}
          </button>
        )}
        <div className="relative ms-auto">
          <button type="button" className={ctl} onClick={() => setHelp((v) => !v)} aria-expanded={help} aria-label="Keyboard shortcuts">
            <Keyboard size={16} /> ?
          </button>
          {help && (
            <div className="absolute end-0 z-20 mt-2 w-56 rounded-[6px] border border-[#2A3136] bg-lightbox-2 p-3 text-sm">
              {[
                ['H', ur ? 'ہیٹ میپ' : 'Toggle heatmap'],
                ['I', ur ? 'الٹ رنگ' : 'Invert'],
                ['+ / −', ur ? 'زوم' : 'Zoom'],
                ['0', ur ? 'ری سیٹ' : 'Reset view'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-1">
                  <span>{v}</span>
                  <kbd className="font-mono text-xs text-[#AEB4B9]">{k}</kbd>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={`relative flex-1 overflow-hidden ${compact ? 'min-h-[320px]' : 'min-h-[420px] lg:min-h-[560px]'}`}>
        {compare && previous?.image?.url ? (
          <div className="relative h-full w-full select-none">
            <div className="absolute inset-0 flex items-center justify-center p-3">
              <img src={imageUrl} alt={`${alt} — current`} className="max-h-full max-w-full object-contain" style={{ filter }} draggable={false} />
            </div>
            <div className="absolute inset-0 flex items-center justify-center p-3" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
              <img src={previous.image.url} alt={`${alt} — previous`} className="max-h-full max-w-full object-contain" style={{ filter }} draggable={false} />
            </div>
            <div className="pointer-events-none absolute inset-y-0 w-px bg-[#6FB59A]" style={{ left: `${split}%` }} />
            <span className="absolute start-3 top-3 rounded-[6px] bg-black/60 px-2 py-1 font-mono text-xs">
              {ur ? 'پچھلا' : 'Previous'} · {fmtDate(previous.createdAt, i18n.language)}
            </span>
            <span className="absolute end-3 top-3 rounded-[6px] bg-black/60 px-2 py-1 font-mono text-xs">{ur ? 'موجودہ' : 'Current'}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={split}
              onChange={(e) => setSplit(Number(e.target.value))}
              aria-label="Compare split position"
              className="absolute inset-x-6 bottom-4 accent-[#6FB59A]"
            />
          </div>
        ) : (
          <TransformWrapper ref={api} minScale={0.5} maxScale={8} centerOnInit wheel={{ step: 0.15 }} doubleClick={{ mode: 'zoomIn' }}>
            <TransformComponent wrapperStyle={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }} contentStyle={{ width: '100%', height: '100%' }}>
              <div className="flex h-full w-full items-center justify-center p-3">
                <div className="relative inline-block max-h-full">
                  <img src={imageUrl} alt={alt} className="block max-h-[calc(100%)] max-w-full object-contain" style={{ filter, maxHeight: compact ? 300 : 'min(70vh, 640px)' }} draggable={false} />
                  {heatmapUrl && (
                    <img
                      src={heatmapUrl}
                      alt="Heatmap of the areas the model weighted most"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      style={{ opacity: showHeat ? opacity / 100 : 0, transition: 'opacity 200ms ease-out', mixBlendMode: invert ? 'normal' : 'screen' }}
                      draggable={false}
                    />
                  )}
                </div>
              </div>
            </TransformComponent>
          </TransformWrapper>
        )}
      </div>

      <div className="grid gap-2 border-t border-[#20262A] p-3 sm:grid-cols-3">
        {heatmapUrl && <Slider label={ur ? 'ہیٹ میپ' : 'Heatmap'} value={opacity} min={0} max={100} onChange={setOpacity} />}
        <Slider label={ur ? 'روشنی' : 'Brightness'} value={brightness} min={40} max={200} onChange={setBrightness} />
        <Slider label={ur ? 'کنٹراسٹ' : 'Contrast'} value={contrast} min={40} max={250} onChange={setContrast} />
      </div>
    </div>
  );
}
