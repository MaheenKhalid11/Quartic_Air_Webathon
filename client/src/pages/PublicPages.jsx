import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { api, ApiError } from '../lib/api.js';
import { ACTIONS, AGREEMENT, L, LEVEL_META, SYMPTOMS, findingLabel, fmtDate, guestHeaders, pct, shortId } from '../lib/format.js';
import Viewer from '../components/Viewer.jsx';
import { ReportBody } from '../components/Report.jsx';
import { Disclaimer, ErrorNote, Skeleton } from '../components/ui.jsx';
import { useModelMetrics } from './Result.jsx';

export function PublicReport() {
  const { token } = useParams();
  const { i18n } = useTranslation();
  const model = useModelMetrics();
  const q = useQuery({ queryKey: ['public', token], queryFn: () => api(`/public/report/${token}`), retry: false });
  if (q.isLoading) return <main className="mx-auto max-w-7xl px-4 py-8"><Skeleton className="h-[480px]" /></main>;
  if (q.error) {
    const revoked = q.error instanceof ApiError && q.error.code === 'REVOKED';
    return (
      <main className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
        <p className="eyebrow">Shared report</p>
        <h1 className="mt-2 text-[40px]">{revoked ? 'Link revoked' : 'Link not found'}</h1>
        <p className="mt-4 text-ink-2">{revoked ? 'The owner of this report has turned off this link.' : 'This link does not exist or was mistyped.'}</p>
        <Link to="/doctors" className="btn btn-primary mt-8">Find a doctor near you</Link>
      </main>
    );
  }
  const { scan, consults } = q.data;
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <p className="eyebrow">Shared read-only report</p>
        <div className="flex gap-2">
          <div className="inline-flex rounded-[6px] border border-line bg-surface p-0.5" role="group" aria-label="Report language">
            {[['en', 'EN'], ['ur', 'اردو']].map(([l, label]) => (
              <button key={l} type="button" aria-pressed={i18n.language === l} onClick={() => i18n.changeLanguage(l)} className={`min-h-9 rounded-[4px] px-3 text-sm ${i18n.language === l ? 'bg-ink text-white' : 'text-ink-2'}`}>{label}</button>
            ))}
          </div>
          <Link to="/doctors" className="btn btn-primary min-h-10">Find a doctor near you</Link>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="lg:sticky lg:top-20 lg:h-fit"><Viewer imageUrl={scan.image.url} heatmapUrl={scan.heatmap?.url} /></div>
        <ReportBody scan={scan} consults={consults} metrics={model.data?.metrics} />
      </div>
    </main>
  );
}

export function PrintReport() {
  const { id } = useParams();
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const [qr, setQr] = useState('');
  const headers = { ...guestHeaders(id) };
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(`seenascan.print.${id}`) : null;
  if (!headers['X-Guest-Token'] && stored) headers['X-Guest-Token'] = stored;
  const q = useQuery({ queryKey: ['scan', id, 'print'], queryFn: () => api(`/scans/${id}`, { headers }) });

  useEffect(() => {
    const scan = q.data?.scan;
    if (!scan) return;
    const url = scan.share?.active && scan.share?.token ? `${window.location.origin}/r/${scan.share.token}` : `${window.location.origin}/doctors`;
    QRCode.toDataURL(url, { margin: 0, width: 160, color: { dark: '#16191C', light: '#FFFFFF' } }).then(setQr);
  }, [q.data]);

  useEffect(() => {
    if (!q.data || !qr) return;
    const imgs = [...document.querySelectorAll('.print-root img')];
    Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; })))).then(() => {
      document.fonts?.ready.then(() => setTimeout(() => window.print(), 300));
    });
  }, [q.data, qr]);

  if (q.isLoading) return <p className="p-8 text-ink-3">Preparing the report…</p>;
  if (q.error) return <div className="p-8"><ErrorNote error={q.error} /></div>;
  const { scan, consults } = q.data;
  const r = scan.report?.[lang] || scan.report?.en;
  const p = scan.patientSnapshot;
  const opinions = (consults || []).filter((c) => c.status === 'responded');
  const ur = lang === 'ur';
  return (
    <div className="print-root mx-auto max-w-[800px] bg-white p-8 text-[13px] text-ink print:p-0">
      <style>{`@page { size: A4; margin: 14mm; } @media print { header.sticky, footer, .no-print { display: none !important; } body, html { background: #fff !important; } }`}</style>
      <div className="no-print mb-6 flex gap-2">
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print / Save as PDF</button>
        <div className="inline-flex rounded-[6px] border border-line p-0.5">
          {[['en', 'EN'], ['ur', 'اردو']].map(([l, label]) => (
            <button key={l} type="button" onClick={() => i18n.changeLanguage(l)} className={`min-h-9 rounded-[4px] px-3 text-sm ${lang === l ? 'bg-ink text-white' : ''}`}>{label}</button>
          ))}
        </div>
      </div>
      <header className="flex items-start justify-between border-b-2 border-ink pb-3">
        <div>
          <p className="font-serif text-[26px] font-semibold">{ur ? 'سینا اسکین' : 'SeenaScan'}</p>
          <p className="text-ink-2">{ur ? 'سینے کے ایکسرے کی اسکریننگ رپورٹ' : 'Chest X-ray screening report'}</p>
        </div>
        <div className="text-end font-mono text-xs">
          <p>ID {shortId(scan._id)}</p>
          <p>{fmtDate(scan.createdAt, 'en', true)}</p>
        </div>
      </header>
      <section className="mt-4 grid grid-cols-4 gap-2 border-b border-line pb-3">
        {[[ur ? 'نام' : 'Name', p.name], [ur ? 'عمر' : 'Age', p.age], [ur ? 'جنس' : 'Sex', p.sex], [ur ? 'شہر' : 'City', p.city || '—']].map(([k, v]) => (
          <div key={k}><p className="text-xs text-ink-3">{k}</p><p className="font-medium">{v}</p></div>
        ))}
      </section>
      <section className="mt-4 grid grid-cols-2 gap-3" dir="ltr">
        <figure className="bg-[#0E1113] p-2"><img src={scan.image.url} alt="X-ray" className="mx-auto max-h-[260px] object-contain" /><figcaption className="mt-1 text-center font-mono text-[10px] text-[#AEB4B9]">X-RAY</figcaption></figure>
        <figure className="bg-[#0E1113] p-2">
          <div className="relative mx-auto w-fit"><img src={scan.image.url} alt="" className="max-h-[260px] object-contain" />{scan.heatmap?.url && <img src={scan.heatmap.url} alt="Heatmap" className="absolute inset-0 h-full w-full opacity-70" style={{ mixBlendMode: 'screen' }} />}</div>
          <figcaption className="mt-1 text-center font-mono text-[10px] text-[#AEB4B9]">HEATMAP</figcaption>
        </figure>
      </section>
      <section className="mt-4 border-s-4 p-3" style={{ borderColor: LEVEL_META[scan.level].color }}>
        <p className="text-[18px] font-semibold" style={{ color: LEVEL_META[scan.level].color }}>{L(LEVEL_META[scan.level], lang)}</p>
        <p className="mt-1">{r.summary}</p>
        <p className="mt-2 font-mono">{ur ? 'تپ دق ماڈل اسکور' : 'Tuberculosis model score'}: {pct(scan.tb.score)} · {ur ? 'علامات اسکور' : 'Symptom score'}: {pct(scan.symptomScore)}</p>
      </section>
      <div className="mt-4 grid grid-cols-2 gap-6">
        <section>
          <h2 className="text-[16px] font-semibold">{ur ? 'علامات' : 'Findings'}</h2>
          <table className="mt-1 w-full">
            <tbody>
              {[...scan.findings].sort((a, b) => b.score - a.score).map((f) => (
                <tr key={f.name} className="border-b border-line"><td className="py-0.5">{findingLabel(f.name, lang)}</td><td className="py-0.5 text-end font-mono">{pct(f.score)}{f.score >= 0.6 ? ' *' : ''}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-ink-3">* {ur ? 'قابل ذکر' : 'Notable'} (≥ 60%)</p>
        </section>
        <section className="space-y-4">
          <div>
            <h2 className="text-[16px] font-semibold">{ur ? 'رپورٹ کردہ علامات' : 'Reported symptoms'}</h2>
            <p className="mt-1">{SYMPTOMS.filter((s) => scan.symptoms?.[s.key]?.present).map((s) => L(s, lang)).join('، ') || '—'}</p>
          </div>
          <div>
            <h2 className="text-[16px] font-semibold">{ur ? 'آگے کیا کریں' : 'Next steps'}</h2>
            <ol className="mt-1 list-decimal space-y-1 ps-5">{r.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
          {opinions.map((c) => (
            <div key={c._id} className="border border-line p-2">
              <p className="font-semibold">Dr. {c.doctor?.user?.name}</p>
              <p>{L(AGREEMENT[c.response.agreement], lang)} · {L(ACTIONS[c.response.action], lang)}</p>
              <p className="mt-1">{c.response.note}</p>
            </div>
          ))}
          {qr && (
            <div className="flex items-center gap-3">
              <img src={qr} alt="QR code" className="h-20 w-20" />
              <p className="text-[11px] text-ink-3">{scan.share?.active ? (ur ? 'آن لائن رپورٹ کے لیے اسکین کریں' : 'Scan to open the online report') : (ur ? 'قریبی ڈاکٹر تلاش کریں' : 'Scan to find a doctor nearby')}</p>
            </div>
          )}
        </section>
      </div>
      <Disclaimer className="mt-6 border-t border-line pt-3 text-[12px]" />
      <p className="mt-2 font-mono text-[10px] text-ink-3">{scan.modelInfo?.findingsModel} · {scan.modelInfo?.tbHead || 'heuristic'}</p>
    </div>
  );
}

export function AboutModel() {
  const model = useModelMetrics();
  const m = model.data?.metrics;
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="eyebrow">About the model</p>
      <h1 className="mt-2 text-[40px]">How SeenaScan reads an X-ray</h1>
      <ol className="mt-8 space-y-6">
        {[
          ['Quality check', 'The image is checked for size, brightness, flatness and colour. Colour photos, blank images and non-X-rays are stopped before any result is shown.'],
          ['18 chest findings', 'A DenseNet-121 model from the open-source TorchXRayVision project (weights “densenet121-res224-all”, trained on several large public chest X-ray datasets) scores 18 findings such as effusion, consolidation and cardiomegaly.'],
          ['Tuberculosis likelihood', 'A small logistic-regression layer, trained by us on the frozen features of that model, estimates how strongly the image resembles tuberculosis cases.'],
          ['Heatmap', 'Grad-CAM highlights the regions that pushed the tuberculosis score up the most. It shows where the model looked, not a lesion outline.'],
          ['Triage', 'The tuberculosis score is combined with reported symptoms (WHO screening symptoms, tuberculosis contact, diabetes and others) to choose a suggestion level and next steps. These thresholds support screening and are not clinically validated.'],
        ].map(([h, b], i) => (
          <li key={h} className="grid grid-cols-[40px_1fr] gap-2 border-t border-line pt-4">
            <span className="font-mono text-sm text-accent">{String(i + 1).padStart(2, '0')}</span>
            <div><h2 className="text-[22px]">{h}</h2><p className="mt-1 text-ink-2">{b}</p></div>
          </li>
        ))}
      </ol>
      <section className="mt-12 border-t border-line pt-6">
        <h2 className="text-[28px]">Test results</h2>
        {model.isLoading ? <Skeleton className="mt-4 h-24" /> : m?.test ? (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-4">
              {[['ROC-AUC', m.test.roc_auc], ['Accuracy', pct(m.test.accuracy)], ['Sensitivity', pct(m.test.sensitivity)], ['Specificity', pct(m.test.specificity)]].map(([k, v]) => (
                <div key={k} className="bg-surface p-4"><dt className="text-sm text-ink-3">{k}</dt><dd className="mt-1 font-mono text-[24px]">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-ink-2">
              Measured on {m.n.test} held-out test images ({m.per_class} per class sampled; split {m.n.train}/{m.n.val}/{m.n.test}) from the {m.dataset}, at a 0.5 threshold, trained {m.trained_on}.
            </p>
            <p className="mt-3 text-sm text-ink-2">
              These numbers are very high because test images come from the same public dataset as training images, which share sources and image style. Real-world performance on Pakistani X-rays, different machines and phone photos of films will be lower and has not been measured yet.
            </p>
          </>
        ) : (
          <p className="mt-4 text-ink-3">The model service is not reachable right now, so metrics cannot be shown.</p>
        )}
      </section>
      <section className="mt-12 border-t border-line pt-6">
        <h2 className="text-[28px]">Limitations</h2>
        <ul className="mt-4 list-disc space-y-2 ps-5 text-ink-2">
          <li>Screening suggestion only, not a diagnosis. Every result should be confirmed by a doctor and, for tuberculosis, a sputum test.</li>
          <li>Models are trained mostly on non-Pakistani datasets. Performance on local X-rays and phone photos of films may be lower.</li>
          <li>Requires a frontal (PA/AP) chest X-ray. Lateral views and children’s X-rays are less reliable.</li>
          <li>Doctor feedback (agree / disagree and notes) is stored to support future retraining on local data, only for scans whose owners consented.</li>
        </ul>
      </section>
      <section className="mt-12 border-t border-line pt-6 text-sm text-ink-2">
        <h2 className="text-[20px] text-ink">Credits</h2>
        <p className="mt-2">Training data: Tuberculosis Chest X-ray Database, Tawsifur Rahman, Amith Khandakar et al., Qatar University and University of Dhaka (Kaggle). Findings model: TorchXRayVision, Cohen et al. Sample images on this site come from the dataset’s held-out test split. Maps © OpenStreetMap contributors.</p>
      </section>
    </main>
  );
}

export function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-[40px]">Privacy</h1>
      <div className="mt-6 space-y-4 text-ink-2">
        <p>We store the X-rays you upload, the details you enter, and the results, so you can see your history and share it with doctors you choose.</p>
        <p>Guest scans (without an account) are deleted automatically within 24 hours.</p>
        <p>Doctors only see a scan when you share it with them. They see the patient’s name, age, sex, city, symptoms, the X-ray and the report, not your email or phone number.</p>
        <p>Share links are random and can be revoked at any time. Deleting a scan or your account permanently removes the images from our storage.</p>
        <p>If you tick “Allow my anonymised scan to help improve the model”, the scan may be used, without your name, to retrain the model. You can delete it at any time.</p>
      </div>
    </main>
  );
}

export function Terms() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-[40px]">Terms</h1>
      <div className="mt-6 space-y-4 text-ink-2">
        <p>SeenaScan provides a screening suggestion, not a medical diagnosis, and is not a substitute for a qualified doctor.</p>
        <p>Do not delay seeking care because of a result. If you are coughing blood heavily, struggling to breathe, or have severe chest pain, go to an emergency department.</p>
        <p>Doctor accounts must hold a valid PMDC registration. Sample doctors shown in the demo are fictional and labelled “Sample doctor (demo)”.</p>
      </div>
    </main>
  );
}
