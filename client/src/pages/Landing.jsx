import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle, ClipboardText, FileText, MapPin, Scan, UploadSimple } from '@phosphor-icons/react';
import { LevelBadge } from '../components/ui.jsx';
import { FINDING_INFO, findingLabel, L, pct } from '../lib/format.js';

const FINDINGS = [
  'Atelectasis', 'Consolidation', 'Infiltration', 'Pneumothorax', 'Edema', 'Emphysema', 'Fibrosis', 'Effusion', 'Pneumonia',
  'Pleural_Thickening', 'Cardiomegaly', 'Nodule', 'Mass', 'Hernia', 'Lung Lesion', 'Fracture', 'Lung Opacity', 'Enlarged Cardiomediastinum',
];

function Reveal({ children, delay = 0, className = '' }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.45, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

function useCountUp(target, run, ms = 1100) {
  const [v, setV] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!run || target == null) return;
    if (reduce) return setV(target);
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms, reduce]);
  return v;
}

/* ---------- Hero: interactive sample result ---------- */
function HeroSample() {
  const [hero, setHero] = useState(null);
  const [opacity, setOpacity] = useState(0);
  const [touched, setTouched] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const { t, i18n } = useTranslation();
  useEffect(() => {
    fetch('/samples/hero.json')
      .then((r) => (r.ok ? r.json() : null))
      .then(setHero)
      .catch(() => null);
  }, []);
  // Fade the heatmap in once, then hand control to the slider.
  useEffect(() => {
    if (!hero || !inView || touched) return;
    const id = setTimeout(() => setOpacity(70), 500);
    return () => clearTimeout(id);
  }, [hero, inView, touched]);
  const tb = useCountUp(hero?.tb, !!hero && inView);
  const top = useCountUp(hero?.top?.score, !!hero && inView);

  if (!hero) return <div ref={ref} className="aspect-[4/5] animate-pulse rounded-[14px] bg-lightbox" aria-hidden />;
  return (
    <motion.figure
      ref={ref}
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="rounded-[14px] bg-lightbox p-4 shadow-[0_30px_60px_-30px_rgba(14,17,19,0.6)]"
      dir="ltr"
    >
      <div className="group relative mx-auto aspect-square max-w-[460px] overflow-hidden rounded-[8px]">
        <img src={`/samples/${hero.image}`} alt="Sample chest X-ray from the test set" className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.03]" />
        <img
          src={`/samples/${hero.heatmap}`}
          alt="Model heatmap over the sample"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-[opacity,transform] duration-500 group-hover:scale-[1.03]"
          style={{ mixBlendMode: 'screen', opacity: opacity / 100, transitionDuration: touched ? '0ms, 500ms' : '1200ms, 500ms' }}
        />
        <span className="absolute start-2 top-2 rounded-[4px] bg-black/60 px-2 py-0.5 font-mono text-[11px] text-[#D7DBDE]">SAMPLE</span>
      </div>
      <div className="mx-auto mt-4 max-w-[460px] px-1">
        <label htmlFor="hero-heat" className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A9096]">
          <span>{t('landing.heatLabel', 'Where the model looked')}</span>
          <span className="text-[#D7DBDE]">{Math.round(opacity)}%</span>
        </label>
        <input
          id="hero-heat"
          type="range"
          min="0"
          max="100"
          value={opacity}
          onChange={(e) => {
            setTouched(true);
            setOpacity(Number(e.target.value));
          }}
          className="range mt-2"
        />
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] bg-lightbox-2 px-4 py-3 text-[#D7DBDE]" dir={i18n.language === 'ur' ? 'rtl' : 'ltr'}>
        <span className="rounded-[4px] bg-[#F5F3EE] px-2 py-1">
          <LevelBadge level={hero.level} />
        </span>
        <span className="font-mono text-sm tabular-nums">
          Tuberculosis {pct(tb)} · {findingLabel(hero.top.name, i18n.language)} {pct(top)}
        </span>
      </figcaption>
    </motion.figure>
  );
}

/* ---------- Quick symptom check (same weights as the report) ---------- */
const CHECKS = [
  { key: 'cough', w: 0.3, en: 'Cough for 2 weeks or more', ur: 'دو ہفتے یا زیادہ سے کھانسی' },
  { key: 'hemoptysis', w: 0.2, en: 'Coughing blood', ur: 'کھانسی میں خون' },
  { key: 'nightSweats', w: 0.15, en: 'Night sweats', ur: 'رات کو پسینہ' },
  { key: 'weightLoss', w: 0.15, en: 'Unexplained weight loss', ur: 'بلا وجہ وزن میں کمی' },
  { key: 'fever', w: 0.1, en: 'Fever', ur: 'بخار' },
  { key: 'tbContact', w: 0.1, en: 'Lives with someone who has tuberculosis', ur: 'تپ دق کے مریض کے ساتھ رہائش' },
  { key: 'previousTb', w: 0.05, extra: true, en: 'Had tuberculosis before', ur: 'پہلے تپ دق ہو چکی ہے' },
  { key: 'diabetes', w: 0.05, extra: true, en: 'Diabetes', ur: 'ذیابیطس' },
];

function SymptomCheck() {
  const { t, i18n } = useTranslation();
  const [on, setOn] = useState({});
  const base = Math.min(1, CHECKS.filter((c) => !c.extra && on[c.key]).reduce((s, c) => s + c.w, 0));
  const score = Math.round(Math.min(1, base + CHECKS.filter((c) => c.extra && on[c.key]).reduce((s, c) => s + c.w, 0)) * 1000) / 1000;
  const count = Object.values(on).filter(Boolean).length;
  const band = score >= 0.45 ? 'high' : score >= 0.2 ? 'moderate' : 'low';
  const msg = {
    low: [t('landing.qc.lowT', 'Few tuberculosis warning signs so far'), t('landing.qc.lowB', 'If you have an X-ray, a quick check can still put your mind at rest.')],
    moderate: [t('landing.qc.midT', 'Some tuberculosis warning signs'), t('landing.qc.midB', 'Checking a chest X-ray will give you a much clearer picture.')],
    high: [t('landing.qc.highT', 'Several tuberculosis warning signs'), t('landing.qc.highB', 'Please get checked soon. Upload your X-ray now and see a doctor this week.')],
  }[band];
  const color = { low: 'bg-risk-low', moderate: 'bg-risk-mid', high: 'bg-risk-high' }[band];

  return (
    <div className="grid gap-8 rounded-[14px] border border-line bg-surface p-6 sm:p-8 lg:grid-cols-[1.3fr_1fr]">
      <div>
        <p className="text-sm text-ink-2">{t('landing.qc.pick', 'Tap everything that applies to you:')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {CHECKS.map((c) => (
            <button key={c.key} type="button" className="chip" aria-pressed={!!on[c.key]} onClick={() => setOn((s) => ({ ...s, [c.key]: !s[c.key] }))}>
              <AnimatePresence initial={false}>
                {on[c.key] && (
                  <motion.span initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="inline-flex overflow-hidden">
                    <CheckCircle size={16} weight="fill" />
                  </motion.span>
                )}
              </AnimatePresence>
              {L(c, i18n.language)}
            </button>
          ))}
        </div>
        {count > 0 && (
          <button type="button" className="mt-4 text-sm text-ink-3 underline-offset-2 hover:text-ink hover:underline" onClick={() => setOn({})}>
            {t('landing.qc.clear', 'Clear all')}
          </button>
        )}
      </div>
      <div className="flex flex-col justify-between rounded-[10px] bg-paper p-5" aria-live="polite">
        <div>
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">{t('landing.qc.signs', 'Warning signs')}</p>
            <p className="font-mono text-sm tabular-nums text-ink-2">{Math.round(score * 100)}/100</p>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line">
            <motion.div className={`h-full rounded-full ${color}`} animate={{ width: `${Math.max(3, score * 100)}%` }} transition={{ type: 'spring', stiffness: 140, damping: 20 }} />
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={band} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
              <p className="mt-5 font-serif text-[22px] leading-tight">{msg[0]}</p>
              <p className="mt-2 text-sm text-ink-2">{msg[1]}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="mt-6">
          <Link to="/scan/new" className="btn btn-primary w-full">
            {t('nav.check', 'Check an X-ray')} <ArrowRight size={18} className="rtl:rotate-180" />
          </Link>
          <p className="mt-3 text-xs text-ink-3">{t('landing.qc.note', 'Symptoms alone cannot rule tuberculosis in or out. Only a doctor can diagnose tuberculosis.')}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- How it works: auto-playing, clickable stepper ---------- */
const STEP_MS = 4500;

function StepPreview({ i }) {
  const box = 'h-full rounded-[10px] bg-lightbox p-5 text-[#D7DBDE]';
  if (i === 0)
    return (
      <div className={box}>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A9096]">Patient</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          {['Ahmed', '42', 'Male'].map((v, k) => (
            <motion.span key={v} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + k * 0.12 }} className="rounded-[6px] bg-lightbox-2 px-3 py-2">{v}</motion.span>
          ))}
        </div>
        <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A9096]">Symptoms</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {['Cough 2–4 weeks', 'Night sweats', 'Fever'].map((v, k) => (
            <motion.span key={v} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 + k * 0.15 }} className="rounded-full bg-accent px-3 py-1.5 text-white">{v}</motion.span>
          ))}
        </div>
      </div>
    );
  if (i === 1)
    return (
      <div className={`${box} grid place-items-center`}>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex w-full flex-col items-center rounded-[10px] border-2 border-dashed border-white/15 px-6 py-10 text-center">
          <motion.span animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}>
            <UploadSimple size={34} className="text-[#7FC8AE]" />
          </motion.span>
          <p className="mt-3 text-sm text-white">chest-xray.jpg</p>
          <div className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full bg-[#7FC8AE]" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 1.8, ease: 'easeOut' }} />
          </div>
        </motion.div>
      </div>
    );
  if (i === 2)
    return (
      <div className={box}>
        {['Image quality', '18 chest findings', 'Tuberculosis score', 'Heatmap'].map((s, k) => (
          <motion.div key={s} initial={{ opacity: 0.25 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + k * 0.6 }} className="flex items-center gap-3 border-b border-white/5 py-3 text-sm last:border-0">
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4 + k * 0.6, type: 'spring' }}>
              <CheckCircle size={18} weight="fill" className="text-[#7FC8AE]" />
            </motion.span>
            <span className="flex-1">{s}</span>
            <span className="font-mono text-xs text-[#8A9096]">{['0.1s', '0.8s', '0.1s', '0.1s'][k]}</span>
          </motion.div>
        ))}
      </div>
    );
  return (
    <div className={box}>
      <div className="flex items-center justify-between">
        <span className="rounded-[4px] bg-[#F5F3EE] px-2 py-1"><LevelBadge level="moderate" /></span>
        <span className="font-mono text-sm">Tuberculosis 47%</span>
      </div>
      <p className="mt-4 text-sm">Get a sputum test for tuberculosis this week. Cover your mouth when coughing.</p>
      <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8A9096]">Near you</p>
      {[['Chest clinic', '1.2 km'], ['Tuberculosis centre', '2.8 km']].map(([n, d], k) => (
        <motion.div key={n} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + k * 0.15 }} className="mt-2 flex items-center gap-2 rounded-[6px] bg-lightbox-2 px-3 py-2 text-sm">
          <MapPin size={16} className="text-[#7FC8AE]" />
          <span className="flex-1">{n}</span>
          <span className="font-mono text-xs">{d}</span>
        </motion.div>
      ))}
    </div>
  );
}

function HowItWorks() {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref, { margin: '-100px' });
  const steps = [
    [ClipboardText, t('landing.s1', 'Tell us about you'), t('landing.s1b', 'Age, symptoms and risk factors, in under a minute.')],
    [UploadSimple, t('landing.s2', 'Upload your X-ray'), t('landing.s2b', 'A photo or scan of a frontal chest X-ray. JPG, PNG or WEBP.')],
    [Scan, t('landing.s3', 'Instant analysis'), t('landing.s3b', 'Quality check, 18 findings, a tuberculosis score and a heatmap.')],
    [FileText, t('landing.s4', 'Your report and doctors'), t('landing.s4b', 'Plain next steps in English or Urdu, and doctors near you.')],
  ];
  const playing = !paused && inView && !reduce;
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => setActive((a) => (a + 1) % steps.length), STEP_MS);
    return () => clearTimeout(id);
  }, [active, playing, steps.length]);

  return (
    <div ref={ref} className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.1fr]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <ol className="space-y-2" role="tablist" aria-label={t('landing.how', 'How it works')}>
        {steps.map(([Icon, title, body], i) => {
          const on = i === active;
          return (
            <li key={title}>
              <button
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(i)}
                className={`relative w-full overflow-hidden rounded-[10px] border p-4 text-start transition-colors duration-200 ${on ? 'border-accent bg-surface' : 'border-transparent hover:bg-surface/70'}`}
              >
                <span className="flex items-start gap-4">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] transition-colors ${on ? 'bg-accent text-white' : 'bg-line/60 text-ink-2'}`}>
                    <Icon size={20} />
                  </span>
                  <span>
                    <span className="font-mono text-xs text-accent">{String(i + 1).padStart(2, '0')}</span>
                    <span className="block font-serif text-[19px] text-ink">{title}</span>
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.span initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="block overflow-hidden text-ink-2">
                          <span className="block pt-1">{body}</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                </span>
                {on && playing && (
                  <motion.span key={`bar-${active}`} className="absolute bottom-0 start-0 h-[3px] bg-accent" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: STEP_MS / 1000, ease: 'linear' }} />
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="min-h-[300px]" dir="ltr">
        <AnimatePresence mode="wait">
          <motion.div key={active} className="h-full" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
            <StepPreview i={active} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Findings explorer ---------- */
function FindingsExplorer() {
  const { t, i18n } = useTranslation();
  const ur = i18n.language === 'ur';
  const [sel, setSel] = useState('TB');
  const info = sel === 'TB'
    ? (ur ? 'تپ دق کے آثار کے لیے خاص طور پر تربیت یافتہ اسکور، ایک واضح خطرے کی سطح کے ساتھ۔' : 'A score trained specifically on tuberculosis X-rays, turned into a clear risk level with next steps.')
    : L(FINDING_INFO[sel], i18n.language);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip font-medium" aria-pressed={sel === 'TB'} onClick={() => setSel('TB')}>
          {ur ? 'تپ دق کا امکان' : 'Tuberculosis likelihood'}
        </button>
        {FINDINGS.map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={sel === f} onClick={() => setSel(f)}>
            {findingLabel(f, i18n.language)}
          </button>
        ))}
      </div>
      <div className="mt-5 min-h-[76px] rounded-[10px] border border-line bg-surface p-4" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div key={sel} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.18 }}>
            <p className="font-medium">{sel === 'TB' ? (ur ? 'تپ دق کا امکان' : 'Tuberculosis likelihood') : findingLabel(sel, i18n.language)}</p>
            <p className="mt-1 text-ink-2">{info || t('landing.findingGeneric', 'Flagged with a score and a plain-language note when it shows up.')}</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function Landing() {
  const { t } = useTranslation();
  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div className="flex flex-col justify-center">
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="eyebrow">
            {t('home.eyebrow')}
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.08 }} className="mt-4 text-[40px] sm:text-[56px]">
            {t('home.title')}
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.16 }} className="mt-6 max-w-xl text-lg text-ink-2">
            {t('home.body')}
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.24 }} className="mt-8 flex flex-wrap gap-3">
            <Link to="/scan/new" className="btn btn-primary">
              {t('nav.check', 'Check an X-ray')} <ArrowRight size={18} className="rtl:rotate-180" />
            </Link>
            <Link to="/scan/new?sample=1" className="btn btn-secondary">{t('landing.sample', 'Try a sample')}</Link>
          </motion.div>
          <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {[t('landing.b1', 'Free'), t('landing.b2', 'No account needed'), t('landing.b3', 'English and Urdu')].map((b) => (
              <li key={b} className="flex items-center gap-1.5">
                <CheckCircle size={16} weight="fill" className="text-accent" /> {b}
              </li>
            ))}
          </motion.ul>
          <p className="mt-6 max-w-xl text-sm text-ink-3">{t('home.disclaimer')}</p>
        </div>
        <HeroSample />
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <Reveal>
            <p className="eyebrow">{t('landing.qc.eyebrow', 'Quick symptom check')}</p>
            <h2 className="mt-3 max-w-2xl text-[30px] sm:text-[36px]">{t('landing.qc.title', 'Not sure if you should get checked? Start here.')}</h2>
          </Reveal>
          <Reveal delay={0.1} className="mt-8">
            <SymptomCheck />
          </Reveal>
        </div>
      </section>

      <section id="how" className="scroll-mt-20 border-t border-line bg-surface/60">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <Reveal>
            <p className="eyebrow">{t('landing.how', 'How it works')}</p>
            <h2 className="mt-3 text-[30px] sm:text-[36px]">{t('landing.howT', 'Four steps. About a minute.')}</h2>
          </Reveal>
          <HowItWorks />
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_2fr]">
          <Reveal>
            <p className="eyebrow">{t('landing.checks', 'What it checks')}</p>
            <h2 className="mt-3 text-[28px]">{t('landing.checksT', 'Tuberculosis likelihood, plus 18 other chest findings.')}</h2>
            <p className="mt-3 text-ink-2">{t('landing.checksB2', 'Tap any finding to see what it means in plain language.')}</p>
          </Reveal>
          <Reveal delay={0.1}>
            <FindingsExplorer />
          </Reveal>
        </div>
      </section>

      <section className="border-t border-line bg-lightbox text-[#E8EBED]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <Reveal>
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-[#8A9096]">{t('landing.forDoctors', 'For doctors')}</p>
            <h2 className="mt-2 text-[28px] text-white">{t('landing.docT', 'Receive shared reports. Add your opinion. Get found by patients nearby.')}</h2>
          </Reveal>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to="/doctor/signin" className="btn border-white/20 bg-transparent text-white hover:border-white/50">{t('landing.docSignIn', 'Doctor sign in')}</Link>
            <Link to="/signup/doctor" className="btn bg-[#F5F3EE] text-ink hover:bg-white">{t('landing.docCta', 'Join as a doctor')}</Link>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <Reveal>
            <p className="eyebrow">{t('landing.limits', 'Good to know')}</p>
          </Reveal>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              [t('landing.l1', 'Not a diagnosis'), t('landing.l1b', 'It is a screening suggestion. A doctor decides, and tuberculosis is confirmed with a sputum test.')],
              [t('landing.l2', 'Best with clear X-rays'), t('landing.l2b', 'Accuracy on local X-rays and phone photos of films may be lower.')],
              [t('landing.l3', 'Needs a frontal chest X-ray'), t('landing.l3b', 'Lateral views and children’s X-rays are less reliable.')],
            ].map(([h, b], i) => (
              <Reveal key={h} delay={i * 0.08}>
                <div className="lift h-full rounded-[10px] border border-line bg-surface p-5">
                  <h3 className="text-[20px]">{h}</h3>
                  <p className="mt-2 text-ink-2">{b}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
