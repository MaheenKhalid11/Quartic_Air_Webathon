import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretDown, Info, SealCheck } from '@phosphor-icons/react';
import { ACTIONS, AGREEMENT, FINDING_INFO, L, SPECIALTY, SYMPTOMS, findingLabel, fmtDate, pct, shortId } from '../lib/format.js';
import { Disclaimer, Gauge, LevelCard } from './ui.jsx';

export function ReportHeader({ scan }) {
  const { i18n } = useTranslation();
  const p = scan.patientSnapshot || {};
  const sex = { male: i18n.language === 'ur' ? 'مرد' : 'Male', female: i18n.language === 'ur' ? 'عورت' : 'Female', other: i18n.language === 'ur' ? 'دیگر' : 'Other' }[p.sex];
  return (
    <header className="border-b border-line pb-4">
      <h1 className="text-[28px]">{p.name}</h1>
      <p className="mt-1 text-ink-2">
        {p.age} {i18n.language === 'ur' ? 'سال' : 'yrs'} · {sex}
        {p.city ? ` · ${p.city}` : ''}
      </p>
      <p className="mt-2 font-mono text-xs text-ink-3">
        {fmtDate(scan.createdAt, 'en', true)} · ID {shortId(scan._id)}
        {scan.isSample ? ' · SAMPLE' : ''}
      </p>
    </header>
  );
}

function FindingRow({ f, lang }) {
  const [open, setOpen] = useState(false);
  const notable = f.score >= 0.6;
  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <button type="button" className="flex w-44 shrink-0 items-center gap-1 text-start text-sm text-ink" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {findingLabel(f.name, lang)}
          <Info size={14} className="text-ink-3" aria-hidden />
        </button>
        <div className="h-2 flex-1 rounded-full bg-line" dir="ltr">
          <div className="h-2 rounded-full" style={{ width: `${Math.round(f.score * 100)}%`, background: notable ? 'var(--risk-mid)' : 'var(--ink-3)' }} />
        </div>
        <span className="w-10 text-end font-mono text-sm">{pct(f.score)}</span>
      </div>
      {notable && <span className="ms-0 mt-1 inline-block rounded-[4px] border border-risk-mid px-1.5 text-xs font-medium text-risk-mid">{lang === 'ur' ? 'قابل ذکر' : 'Notable'}</span>}
      {open && <p className="mt-1 text-sm text-ink-2">{L(FINDING_INFO[f.name], lang) || f.name}</p>}
    </li>
  );
}

export function Findings({ findings }) {
  const { i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const list = [...(findings || [])].sort((a, b) => b.score - a.score);
  return (
    <section>
      <h3 className="text-[20px]">{i18n.language === 'ur' ? 'دیگر علامات' : 'Other findings'}</h3>
      <ul className="mt-2 divide-y divide-line">{(all ? list : list.slice(0, 5)).map((f) => <FindingRow key={f.name} f={f} lang={i18n.language} />)}</ul>
      {list.length > 5 && (
        <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm text-accent" onClick={() => setAll((a) => !a)}>
          <CaretDown size={14} style={{ transform: all ? 'rotate(180deg)' : undefined }} />
          {all ? (i18n.language === 'ur' ? 'کم دکھائیں' : 'Show top 5') : i18n.language === 'ur' ? `تمام ${list.length} دکھائیں` : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}

export function SymptomScreen({ scan }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const reported = SYMPTOMS.filter((s) => scan.symptoms?.[s.key]?.present);
  const who = reported.filter((s) => s.who);
  return (
    <section>
      <h3 className="text-[20px]">{lang === 'ur' ? 'علامات کی اسکریننگ' : 'Symptom screen'}</h3>
      <p className="mt-1 text-sm text-ink-2">
        {lang === 'ur' ? 'ڈبلیو ایچ او کی تپ دق اسکریننگ علامات:' : 'WHO tuberculosis screening symptoms reported:'} <span className="font-mono">{who.length}/4</span> ·{' '}
        {lang === 'ur' ? 'علامات اسکور' : 'Symptom score'} <span className="font-mono">{pct(scan.symptomScore)}</span>
      </p>
      {reported.length ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {reported.map((s) => (
            <li key={s.key} className="rounded-[6px] border border-line bg-surface px-2.5 py-1 text-sm">
              {L(s, lang)}
              {s.key === 'cough' && scan.symptoms.cough.duration ? <span className="font-mono text-xs text-ink-3"> · {scan.symptoms.cough.duration}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-3">{lang === 'ur' ? 'کوئی علامت درج نہیں کی گئی' : 'No symptoms reported.'}</p>
      )}
    </section>
  );
}

export function NextSteps({ steps }) {
  const { i18n } = useTranslation();
  return (
    <section>
      <h3 className="text-[20px]">{i18n.language === 'ur' ? 'آگے کیا کریں' : 'What to do next'}</h3>
      <ol className="mt-3 space-y-2">
        {(steps || []).map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 font-mono text-sm text-accent">{String(i + 1).padStart(2, '0')}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DoctorOpinions({ consults }) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const done = (consults || []).filter((c) => c.status === 'responded');
  if (!done.length) return null;
  return (
    <section>
      <h3 className="text-[20px]">{lang === 'ur' ? 'ڈاکٹر کی رائے' : 'Doctor opinions'}</h3>
      <ul className="mt-3 space-y-3">
        {done.map((c) => (
          <li key={c._id} className="rounded-[10px] border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">Dr. {c.doctor?.user?.name}</p>
              <span className="inline-flex items-center gap-1 text-xs text-accent">
                <SealCheck size={14} weight="fill" /> {lang === 'ur' ? 'تصدیق شدہ' : 'Verified'}
              </span>
              <span className="text-sm text-ink-3">· {L(SPECIALTY[c.doctor?.specialty], lang)}</span>
            </div>
            <p className="mt-2 text-sm font-medium">{L(AGREEMENT[c.response.agreement], lang)}</p>
            <p className="text-sm text-ink-2">
              {lang === 'ur' ? 'تجویز کردہ:' : 'Recommended:'} {L(ACTIONS[c.response.action], lang)}
            </p>
            <p className="mt-2 whitespace-pre-line">{c.response.note}</p>
            <p className="mt-2 font-mono text-xs text-ink-3">{fmtDate(c.response.respondedAt, 'en', true)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AboutResult({ scan, metrics }) {
  const { i18n } = useTranslation();
  const ur = i18n.language === 'ur';
  const m = metrics?.test;
  return (
    <details className="rounded-[10px] border border-line bg-surface p-4">
      <summary className="cursor-pointer font-medium">{ur ? 'اس نتیجے کے بارے میں' : 'About this result'}</summary>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-ink-3">{ur ? 'علامات ماڈل' : 'Findings model'}</dt>
        <dd className="font-mono">{scan.modelInfo?.findingsModel}</dd>
        <dt className="text-ink-3">{ur ? 'تپ دق ماڈل' : 'Tuberculosis model'}</dt>
        <dd className="font-mono">{scan.tb?.method === 'heuristic' ? 'Heuristic estimate (Tuberculosis model not loaded)' : scan.modelInfo?.tbHead}</dd>
        <dt className="text-ink-3">{ur ? 'وقت' : 'Inference'}</dt>
        <dd className="font-mono">{scan.modelInfo?.inferenceMs} ms</dd>
        <dt className="text-ink-3">{ur ? 'رپورٹ متن' : 'Report text'}</dt>
        <dd className="font-mono">{scan.report?.source}</dd>
        {m && (
          <>
            <dt className="text-ink-3">{ur ? 'ٹیسٹ نتائج' : 'Tuberculosis test metrics'}</dt>
            <dd className="font-mono">
              AUC {m.roc_auc} · acc {pct(m.accuracy)} · sens {pct(m.sensitivity)} · spec {pct(m.specificity)}
              <span className="block text-xs text-ink-3">n={metrics.n?.test} test images, {metrics.dataset}</span>
            </dd>
          </>
        )}
      </dl>
      <p className="mt-3 text-sm text-ink-2">
        {ur
          ? 'حدود صرف اسکریننگ کی معاونت کے لیے ہیں اور طبی طور پر تصدیق شدہ نہیں۔ ماڈلز زیادہ تر غیر پاکستانی ڈیٹا پر تربیت یافتہ ہیں۔ سامنے سے لیا گیا سینے کا ایکسرے درکار ہے۔'
          : 'Thresholds are for screening support and are not clinically validated. The models were trained mostly on non-Pakistani data, and need a frontal (PA/AP) chest X-ray. Phone photos of films and children’s X-rays may be less reliable.'}
      </p>
    </details>
  );
}

export function ReportBody({ scan, consults, metrics, extra }) {
  const { i18n } = useTranslation();
  const r = scan.report?.[i18n.language] || scan.report?.en || {};
  return (
    <div className="space-y-6">
      <ReportHeader scan={scan} />
      <LevelCard level={scan.level} summary={r.summary} />
      <section className="flex flex-col items-center rounded-[10px] border border-line bg-surface p-5">
        <p className="eyebrow self-start">{i18n.language === 'ur' ? 'تپ دق کا امکان' : 'Tuberculosis likelihood'}</p>
        <Gauge value={scan.tb?.score ?? 0} />
        {scan.tb?.method === 'heuristic' && <p className="mt-2 text-xs text-risk-mid">Heuristic estimate (Tuberculosis model not loaded)</p>}
      </section>
      {scan.quality?.warnings?.length > 0 && (
        <ul className="rounded-[10px] border border-risk-mid/40 bg-surface p-4 text-sm text-ink-2">
          {scan.quality.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <SymptomScreen scan={scan} />
      <Findings findings={scan.findings} />
      <NextSteps steps={r.nextSteps} />
      {extra}
      <DoctorOpinions consults={consults} />
      <AboutResult scan={scan} metrics={metrics} />
      <Disclaimer className="border-t border-line pt-4" />
    </div>
  );
}
