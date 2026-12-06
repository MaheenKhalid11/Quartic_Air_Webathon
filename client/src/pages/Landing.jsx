import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { LevelBadge } from '../components/ui.jsx';
import { findingLabel, pct } from '../lib/format.js';

const FINDINGS = [
  'Atelectasis', 'Consolidation', 'Infiltration', 'Pneumothorax', 'Edema', 'Emphysema', 'Fibrosis', 'Effusion', 'Pneumonia',
  'Pleural_Thickening', 'Cardiomegaly', 'Nodule', 'Mass', 'Hernia', 'Lung Lesion', 'Fracture', 'Lung Opacity', 'Enlarged Cardiomediastinum',
];

function HeroSample() {
  const [hero, setHero] = useState(null);
  const { i18n } = useTranslation();
  useEffect(() => {
    fetch('/samples/hero.json')
      .then((r) => (r.ok ? r.json() : null))
      .then(setHero)
      .catch(() => null);
  }, []);
  if (!hero) return <div className="aspect-[4/5] rounded-[10px] bg-lightbox" aria-hidden />;
  return (
    <figure className="rounded-[10px] bg-lightbox p-4" dir="ltr">
      <div className="relative mx-auto aspect-square max-w-[460px] overflow-hidden rounded-[6px]">
        <img src={`/samples/${hero.image}`} alt="Sample chest X-ray from the test set" className="h-full w-full object-contain" />
        <motion.img
          src={`/samples/${hero.heatmap}`}
          alt="Model heatmap over the sample"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          style={{ mixBlendMode: 'screen' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.7 }}
          transition={{ delay: 0.6, duration: 1.2, ease: 'easeOut' }}
        />
        <span className="absolute start-2 top-2 rounded-[4px] bg-black/60 px-2 py-0.5 font-mono text-[11px] text-[#D7DBDE]">SAMPLE</span>
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[6px] bg-lightbox-2 px-4 py-3 text-[#D7DBDE]" dir={i18n.language === 'ur' ? 'rtl' : 'ltr'}>
        <span className="rounded-[4px] bg-[#F5F3EE] px-2 py-1">
          <LevelBadge level={hero.level} />
        </span>
        <span className="font-mono text-sm">
          TB {pct(hero.tb)} · {findingLabel(hero.top.name, i18n.language)} {pct(hero.top.score)}
        </span>
      </figcaption>
    </figure>
  );
}

export default function Landing() {
  const { t, i18n } = useTranslation();
  const ur = i18n.language === 'ur';
  const steps = [
    [t('landing.s1', 'Details'), t('landing.s1b', 'Age, symptoms and risk factors, in under a minute.')],
    [t('landing.s2', 'Upload'), t('landing.s2b', 'A photo or scan of a frontal chest X-ray. JPG, PNG or WEBP.')],
    [t('landing.s3', 'Analysis'), t('landing.s3b', 'Quality check, 18 findings, a TB score and a heatmap.')],
    [t('landing.s4', 'Report and doctors'), t('landing.s4b', 'Plain next steps in English or Urdu, and doctors near you.')],
  ];
  return (
    <main>
      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div className="flex flex-col justify-center">
          <p className="eyebrow">{t('home.eyebrow')}</p>
          <h1 className="mt-4 text-[40px] sm:text-[56px]">{t('home.title')}</h1>
          <p className="mt-6 max-w-xl text-lg text-ink-2">{t('home.body')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/scan/new" className="btn btn-primary">{t('nav.check', 'Check an X-ray')}</Link>
            <Link to="/scan/new?sample=1" className="btn btn-secondary">{t('landing.sample', 'Try a sample')}</Link>
          </div>
          <p className="mt-6 max-w-xl text-sm text-ink-3">{t('home.disclaimer')}</p>
        </div>
        <HeroSample />
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className="eyebrow">{t('landing.problem', 'The problem')}</p>
          <div className="mt-6 grid gap-10 sm:grid-cols-3">
            {[
              ['670,000', t('landing.p1', 'TB cases in Pakistan in 2024')],
              ['140', t('landing.p2', 'people die of TB every day')],
              [ur ? 'ہزاروں' : 'Many', t('landing.p3', 'cases are never diagnosed, often because an X-ray waits days to be read')],
            ].map(([n, l]) => (
              <div key={l} className="border-t border-ink pt-4">
                <p className="font-serif text-[56px] leading-none">{n}</p>
                <p className="mt-3 text-ink-2">{l}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-xs text-ink-3">{t('landing.cite', 'Source: WHO Global TB Report 2025.')}</p>
        </div>
      </section>

      <section id="how" className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className="eyebrow">{t('landing.how', 'How it works')}</p>
          <ol className="mt-8 grid gap-8 md:grid-cols-4">
            {steps.map(([title, body], i) => (
              <li key={title} className="relative border-t border-line pt-5">
                <span className="absolute -top-[9px] start-0 h-4 w-4 rounded-full border-2 border-accent bg-surface" aria-hidden />
                <p className="font-mono text-sm text-accent">{String(i + 1).padStart(2, '0')}</p>
                <h3 className="mt-1 text-[22px]">{title}</h3>
                <p className="mt-2 text-ink-2">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_2fr]">
          <div>
            <p className="eyebrow">{t('landing.checks', 'What it checks')}</p>
            <h2 className="mt-3 text-[28px]">{t('landing.checksT', 'TB likelihood, plus 18 other chest findings.')}</h2>
            <p className="mt-3 text-ink-2">{t('landing.checksB', 'Each finding comes with a score and a one-line explanation in plain language.')}</p>
          </div>
          <ul className="columns-1 gap-10 sm:columns-2">
            <li className="mb-2 break-inside-avoid border-b border-line pb-2 font-medium">{ur ? 'ٹی بی کا امکان' : 'Tuberculosis likelihood'}</li>
            {FINDINGS.map((f) => (
              <li key={f} className="mb-2 break-inside-avoid border-b border-line pb-2 text-ink-2">
                {findingLabel(f, i18n.language)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-lightbox text-[#E8EBED]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-[#8A9096]">{t('landing.forDoctors', 'For doctors')}</p>
            <h2 className="mt-2 text-[28px] text-white">{t('landing.docT', 'Receive shared reports. Add your opinion. Get found by patients nearby.')}</h2>
          </div>
          <Link to="/signup/doctor" className="btn shrink-0 bg-[#F5F3EE] text-ink hover:bg-white">{t('landing.docCta', 'Join as a doctor')}</Link>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className="eyebrow">{t('landing.limits', 'What SeenaScan is not')}</p>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {[
              [t('landing.l1', 'Not a diagnosis'), t('landing.l1b', 'It is a screening suggestion. A doctor decides, and TB is confirmed with a sputum test.')],
              [t('landing.l2', 'Trained mostly on non-Pakistani data'), t('landing.l2b', 'Accuracy on local X-rays and phone photos of films may be lower.')],
              [t('landing.l3', 'Needs a frontal chest X-ray'), t('landing.l3b', 'Lateral views and children’s X-rays are less reliable.')],
            ].map(([h, b]) => (
              <li key={h} className="border-t border-line pt-4">
                <h3 className="text-[20px]">{h}</h3>
                <p className="mt-2 text-ink-2">{b}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
