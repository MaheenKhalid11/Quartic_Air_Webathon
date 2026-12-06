import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowCounterClockwise, ArrowClockwise, Camera, Crop, Plus, UploadSimple, Warning } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { COUGH_DURATIONS, L, RISKS, SYMPTOMS, saveGuestToken } from '../lib/format.js';
import { Field, Spinner } from '../components/ui.jsx';

const KEY = 'seenascan.wizard';
const emptySymptoms = () => Object.fromEntries(SYMPTOMS.map((s) => [s.key, s.key === 'cough' ? { present: false, duration: '' } : { present: false }]));
const emptyRisks = () => Object.fromEntries(RISKS.map((r) => [r.key, false]));
const initial = () => ({
  step: 0,
  profileId: null,
  patient: { name: '', age: '', sex: '', city: '', weightKg: '' },
  symptoms: emptySymptoms(),
  riskFactors: emptyRisks(),
  noRisk: false,
  note: '',
  consent: false,
  consentResearch: false,
});

function loadState() {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return s ? { ...initial(), ...s } : initial();
  } catch {
    return initial();
  }
}

async function dataUrlToFile(dataUrl, name) {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || 'image/png' });
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Keep uploads well under the 4.5 MB request limit: cap the long side and use JPEG for large images.
const MAX_SIDE = 2048;
const MAX_BYTES = 3.8 * 1024 * 1024;
async function shrinkForUpload(dataUrl, name) {
  const img = await loadImg(dataUrl);
  const original = await dataUrlToFile(dataUrl, name);
  if (original.size <= MAX_BYTES && Math.max(img.naturalWidth, img.naturalHeight) <= MAX_SIDE) return original;
  let side = MAX_SIDE;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (blob && blob.size <= MAX_BYTES) return new File([blob], name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    side = Math.round(side * 0.75);
  }
  throw new Error('This image is too large. Try a smaller photo of the X-ray.');
}

async function analyseClientSide(src) {
  const img = await loadImg(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const c = document.createElement('canvas');
  const scale = Math.min(1, 256 / Math.max(w, h));
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let sum = 0;
  let sat = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sum += 0.299 * r + 0.587 * g + 0.114 * b;
    sat += mx === 0 ? 0 : (mx - mn) / mx;
  }
  const mean = sum / n;
  const warnings = [];
  if (Math.min(w, h) < 300) warnings.push({ level: 'error', text: `The image is small (${w}×${h} px). Use a photo at least 300 px on its shortest side.` });
  if (mean < 30) warnings.push({ level: 'warn', text: 'The image is very dark. Retake it in better light.' });
  if (mean > 230) warnings.push({ level: 'warn', text: 'The image is very bright. Avoid glare and direct light.' });
  if (sat / n > 0.2) warnings.push({ level: 'warn', text: 'This looks like a color photo. Photograph the film flat, in good light, filling the frame.' });
  return { w, h, warnings };
}

function ImageEditor({ src, onChange, onReset, original }) {
  const [crop, setCrop] = useState(false);
  const [box, setBox] = useState(null);
  const imgRef = useRef(null);
  const drag = useRef(null);

  const rotate = async (dir) => {
    const img = await loadImg(src);
    const c = document.createElement('canvas');
    c.width = img.naturalHeight;
    c.height = img.naturalWidth;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((dir * Math.PI) / 2);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    onChange(c.toDataURL('image/png'));
  };

  const pos = (e) => {
    const r = imgRef.current.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return { x: Math.min(Math.max(0, p.clientX - r.left), r.width), y: Math.min(Math.max(0, p.clientY - r.top), r.height) };
  };
  const start = (e) => {
    if (!crop) return;
    e.preventDefault();
    const p = pos(e);
    drag.current = p;
    setBox({ x: p.x, y: p.y, w: 0, h: 0 });
  };
  const move = (e) => {
    if (!crop || !drag.current) return;
    const p = pos(e);
    const s = drag.current;
    setBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const end = () => {
    drag.current = null;
  };
  const applyCrop = async () => {
    if (!box || box.w < 20 || box.h < 20) return toast.error('Drag a larger box over the chest area first.');
    const el = imgRef.current;
    const img = await loadImg(src);
    const sx = img.naturalWidth / el.clientWidth;
    const sy = img.naturalHeight / el.clientHeight;
    const c = document.createElement('canvas');
    c.width = Math.round(box.w * sx);
    c.height = Math.round(box.h * sy);
    c.getContext('2d').drawImage(img, box.x * sx, box.y * sy, box.w * sx, box.h * sy, 0, 0, c.width, c.height);
    onChange(c.toDataURL('image/png'));
    setCrop(false);
    setBox(null);
  };

  return (
    <div className="rounded-[10px] bg-lightbox p-3" dir="ltr">
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="relative inline-block touch-none select-none" onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end} onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
          <img ref={imgRef} src={src} alt="Selected X-ray preview" className="block max-h-[420px] max-w-full" draggable={false} style={{ cursor: crop ? 'crosshair' : 'default' }} />
          {box && <div className="pointer-events-none absolute border-2 border-[#6FB59A] bg-[rgba(111,181,154,0.12)]" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          [<ArrowCounterClockwise key="l" size={16} />, 'Rotate left', () => rotate(-1)],
          [<ArrowClockwise key="r" size={16} />, 'Rotate right', () => rotate(1)],
        ].map(([icon, label, fn]) => (
          <button key={label} type="button" onClick={fn} className="inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-[#2A3136] px-3 text-sm text-[#D7DBDE] hover:border-[#4A545B]">
            {icon} {label}
          </button>
        ))}
        <button type="button" onClick={() => { setCrop((c) => !c); setBox(null); }} aria-pressed={crop} className="inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border px-3 text-sm text-[#D7DBDE] hover:border-[#4A545B]" style={{ borderColor: crop ? '#6FB59A' : '#2A3136' }}>
          <Crop size={16} /> {crop ? 'Drag over the chest' : 'Crop'}
        </button>
        {crop && (
          <button type="button" onClick={applyCrop} className="inline-flex min-h-9 items-center rounded-[6px] bg-[#6FB59A] px-3 text-sm font-medium text-[#0E1113]">
            Apply crop
          </button>
        )}
        {src !== original && (
          <button type="button" onClick={onReset} className="ms-auto inline-flex min-h-9 items-center rounded-[6px] px-3 text-sm text-[#AEB4B9] hover:text-white">
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

function ProgressRail({ step, setStep, canGo }) {
  const names = ['Who is this for?', 'Upload the X-ray', 'Review and consent'];
  return (
    <ol className="grid grid-cols-3 gap-2 border-b border-line pb-4" aria-label="Progress">
      {names.map((n, i) => (
        <li key={n}>
          <button type="button" disabled={!canGo(i)} onClick={() => setStep(i)} className="w-full text-start disabled:cursor-not-allowed" aria-current={step === i ? 'step' : undefined}>
            <span className={`block h-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-line'}`} />
            <span className={`mt-2 block font-mono text-xs ${i === step ? 'text-accent' : 'text-ink-3'}`}>0{i + 1}</span>
            <span className={`block text-sm ${i === step ? 'font-medium text-ink' : 'text-ink-2'}`}>{n}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export default function ScanNew() {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [s, setS] = useState(loadState);
  const [image, setImage] = useState(() => sessionStorage.getItem(`${KEY}.image`) || null);
  const [original, setOriginal] = useState(() => sessionStorage.getItem(`${KEY}.original`) || null);
  const [isSample, setIsSample] = useState(() => sessionStorage.getItem(`${KEY}.sample`) === '1');
  const [checks, setChecks] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [samples, setSamples] = useState([]);
  const [addingFamily, setAddingFamily] = useState(false);
  const fileRef = useRef(null);
  const camRef = useRef(null);

  const profiles = useQuery({ queryKey: ['profiles'], queryFn: () => api('/profiles'), enabled: !!user && user.role === 'patient' });

  useEffect(() => {
    fetch('/samples/manifest.json').then((r) => (r.ok ? r.json() : [])).then(setSamples).catch(() => setSamples([]));
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, [s]);

  useEffect(() => {
    try {
      if (image) sessionStorage.setItem(`${KEY}.image`, image);
      else sessionStorage.removeItem(`${KEY}.image`);
      if (original) sessionStorage.setItem(`${KEY}.original`, original);
      sessionStorage.setItem(`${KEY}.sample`, isSample ? '1' : '0');
    } catch {
      /* image too large for session storage; fine */
    }
    if (image) analyseClientSide(image).then(setChecks).catch(() => setChecks(null));
    else setChecks(null);
  }, [image, original, isSample]);

  // Prefill from "self" profile / account
  useEffect(() => {
    if (!user || s.patient.name) return;
    const self = profiles.data?.profiles?.find((p) => p.relation === 'self');
    if (self) pickProfile(self);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles.data, user]);

  useEffect(() => {
    if (params.get('sample') === '1' && s.step === 0 && !s.patient.name) {
      setS((x) => ({
        ...x,
        patient: { name: 'Sample patient', age: 35, sex: 'male', city: 'Islamabad', weightKg: '' },
        symptoms: { ...emptySymptoms(), cough: { present: true, duration: '2-4w' }, nightSweats: { present: true } },
        step: 1,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch) => setS((x) => ({ ...x, ...patch }));
  const setPatient = (k, v) => setS((x) => ({ ...x, patient: { ...x.patient, [k]: v } }));

  function pickProfile(p) {
    setS((x) => ({
      ...x,
      profileId: p._id,
      patient: { name: p.name, age: p.age || '', sex: p.sex || '', city: p.city || user?.city || '', weightKg: p.weightKg || '' },
    }));
  }

  const validate1 = () => {
    const e = {};
    if (!s.patient.name.trim()) e.name = 'Enter the full name';
    const age = Number(s.patient.age);
    if (!age || age < 1 || age > 110) e.age = 'Age must be between 1 and 110';
    if (!s.patient.sex) e.sex = 'Choose one';
    if (s.patient.weightKg && (Number(s.patient.weightKg) < 1 || Number(s.patient.weightKg) > 400)) e.weightKg = 'Enter a weight in kg';
    if (s.symptoms.cough.present && !s.symptoms.cough.duration) e.cough = 'How long has the cough lasted?';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const canGo = (i) => (i === 0 ? true : i === 1 ? !!s.patient.name && !!s.patient.age && !!s.patient.sex : !!image && !!s.patient.name);

  const onFile = (file) => {
    if (!file) return;
    if (/\.(dcm|dicom)$/i.test(file.name) || file.type === 'application/dicom') return toast.error('DICOM is coming soon. Export the image as JPG or PNG from your X-ray viewer.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Please choose a JPG, PNG or WEBP image.');
    if (file.size > 10 * 1024 * 1024) return toast.error('The file is larger than 10 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result);
      setOriginal(reader.result);
      setIsSample(false);
    };
    reader.readAsDataURL(file);
  };

  const pickSample = async (smp) => {
    const blob = await (await fetch(`/samples/${smp.file}`)).blob();
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result);
      setOriginal(reader.result);
      setIsSample(true);
    };
    reader.readAsDataURL(blob);
  };

  const submit = async () => {
    if (!s.consent) return setErrors({ consent: 'Please confirm to continue.' });
    setSubmitting(true);
    try {
      const file = await shrinkForUpload(image, isSample ? 'sample.png' : 'xray.png');
      const fd = new FormData();
      fd.append('image', file);
      fd.append(
        'details',
        JSON.stringify({
          profileId: s.profileId,
          patient: { ...s.patient, age: Number(s.patient.age), weightKg: s.patient.weightKg ? Number(s.patient.weightKg) : null },
          symptoms: s.symptoms,
          riskFactors: s.riskFactors,
          note: s.note,
          consent: true,
          consentResearch: s.consentResearch,
          isSample,
        }),
      );
      const res = await api('/scans', { method: 'POST', body: fd });
      if (res.guestToken) saveGuestToken(res.id, res.guestToken);
      sessionStorage.setItem(`seenascan.preview.${res.id}`, image.length < 3_000_000 ? image : '');
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem(`${KEY}.image`);
      sessionStorage.removeItem(`${KEY}.original`);
      sessionStorage.removeItem(`${KEY}.sample`);
      qc.invalidateQueries({ queryKey: ['scans'] });
      nav(`/scan/${res.id}/analyzing`);
    } catch (e) {
      toast.error(e.message);
      setSubmitting(false);
    }
  };

  const hardError = checks?.warnings?.some((w) => w.level === 'error');
  const toggleSymptom = (k) =>
    setS((x) => ({ ...x, symptoms: { ...x.symptoms, [k]: { ...x.symptoms[k], present: !x.symptoms[k].present, ...(k === 'cough' && x.symptoms[k].present ? { duration: '' } : {}) } } }));

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="eyebrow">New analysis</p>
      <h1 className="mt-2 text-[40px]">Check a chest X-ray</h1>
      <div className="mt-6">
        <ProgressRail step={s.step} setStep={(i) => set({ step: i })} canGo={canGo} />
      </div>

      {s.step === 0 && (
        <section className="mt-8 space-y-8">
          {user && user.role === 'patient' && (
            <div>
              <p className="mb-2 text-sm font-medium">Who is this for?</p>
              <div className="flex flex-wrap gap-2">
                {(profiles.data?.profiles || []).map((p) => (
                  <button key={p._id} type="button" onClick={() => pickProfile(p)} aria-pressed={s.profileId === p._id} className={`rounded-[6px] border px-3 py-2 text-sm ${s.profileId === p._id ? 'border-accent bg-[rgba(31,95,74,0.06)] text-accent' : 'border-line bg-surface'}`}>
                    {p.name} <span className="text-ink-3">· {p.relation === 'self' ? 'You' : p.relation}</span>
                  </button>
                ))}
                <button type="button" onClick={() => { setAddingFamily(true); setS((x) => ({ ...x, profileId: null, patient: { name: '', age: '', sex: '', city: user.city || '', weightKg: '' } })); }} className="inline-flex items-center gap-1 rounded-[6px] border border-dashed border-line px-3 py-2 text-sm text-ink-2">
                  <Plus size={14} /> Add family member
                </button>
              </div>
              {addingFamily && !s.profileId && <p className="mt-2 text-sm text-ink-3">Enter their details below. A new family profile is saved when you run the analysis.</p>}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="pname" error={errors.name}>
              <input id="pname" className="field" value={s.patient.name} onChange={(e) => setPatient('name', e.target.value)} />
            </Field>
            <Field label="Age (years)" htmlFor="age" error={errors.age}>
              <input id="age" inputMode="numeric" className="field font-mono" value={s.patient.age} onChange={(e) => setPatient('age', e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Sex</legend>
              <div className="flex gap-2">
                {[['male', 'Male'], ['female', 'Female'], ['other', 'Other']].map(([v, l]) => (
                  <label key={v} className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[6px] border text-sm ${s.patient.sex === v ? 'border-accent bg-[rgba(31,95,74,0.06)] text-accent' : 'border-line bg-surface'}`}>
                    <input type="radio" name="sex" value={v} checked={s.patient.sex === v} onChange={() => setPatient('sex', v)} className="sr-only" />
                    {l}
                  </label>
                ))}
              </div>
              {errors.sex && <p className="mt-1 text-xs text-risk-high">{errors.sex}</p>}
            </fieldset>
            <div className="grid grid-cols-2 gap-4">
              <Field label="City" htmlFor="pcity">
                <input id="pcity" className="field" value={s.patient.city} onChange={(e) => setPatient('city', e.target.value)} />
              </Field>
              <Field label="Weight (kg, optional)" htmlFor="weight" error={errors.weightKg}>
                <input id="weight" inputMode="decimal" className="field font-mono" value={s.patient.weightKg} onChange={(e) => setPatient('weightKg', e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} />
              </Field>
            </div>
          </div>

          <fieldset className="border-t border-line pt-6">
            <legend className="text-[20px] font-serif">Symptoms</legend>
            <p className="mt-1 text-sm text-ink-2">Select any that apply now.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SYMPTOMS.map((sy) => {
                const on = s.symptoms[sy.key]?.present;
                return (
                  <button key={sy.key} type="button" aria-pressed={on} onClick={() => toggleSymptom(sy.key)} className={`rounded-[6px] border px-3 py-2 text-sm ${on ? 'border-accent bg-accent text-white' : 'border-line bg-surface text-ink'}`}>
                    {L(sy, lang)}
                  </button>
                );
              })}
            </div>
            {s.symptoms.cough.present && (
              <div className="mt-4 max-w-xs">
                <Field label="How long has the cough lasted?" htmlFor="coughdur" error={errors.cough}>
                  <select id="coughdur" className="field" value={s.symptoms.cough.duration} onChange={(e) => setS((x) => ({ ...x, symptoms: { ...x.symptoms, cough: { present: true, duration: e.target.value } } }))}>
                    <option value="">Choose…</option>
                    {COUGH_DURATIONS.map((d) => (
                      <option key={d.value} value={d.value}>{L(d, lang)}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
          </fieldset>

          <fieldset className="border-t border-line pt-6">
            <legend className="text-[20px] font-serif">Risk factors</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {RISKS.map((r) => (
                <label key={r.key} className="flex items-start gap-2.5 py-1">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-[#1F5F4A]" checked={s.riskFactors[r.key]} onChange={(e) => setS((x) => ({ ...x, noRisk: false, riskFactors: { ...x.riskFactors, [r.key]: e.target.checked } }))} />
                  <span>{L(r, lang)}</span>
                </label>
              ))}
              <label className="flex items-start gap-2.5 py-1">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#1F5F4A]" checked={s.noRisk} onChange={(e) => setS((x) => ({ ...x, noRisk: e.target.checked, riskFactors: e.target.checked ? emptyRisks() : x.riskFactors }))} />
                <span>None</span>
              </label>
            </div>
          </fieldset>

          <Field label="Note (optional)" htmlFor="note">
            <textarea id="note" rows={3} className="field" value={s.note} maxLength={1000} onChange={(e) => set({ note: e.target.value })} />
          </Field>

          <div className="flex justify-end border-t border-line pt-6">
            <button type="button" className="btn btn-primary" onClick={() => validate1() && set({ step: 1 })}>
              Continue to upload
            </button>
          </div>
        </section>
      )}

      {s.step === 1 && (
        <section className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-4">
            {!image ? (
              <div
                className="flex min-h-[320px] flex-col items-center justify-center rounded-[10px] border-2 border-dashed border-line bg-surface p-8 text-center"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  onFile(e.dataTransfer.files?.[0]);
                }}
              >
                <UploadSimple size={32} className="text-ink-3" aria-hidden />
                <p className="mt-3 font-medium">Drag and drop the X-ray here</p>
                <p className="mt-1 text-sm text-ink-3">JPG, PNG or WEBP, up to 10 MB. DICOM: coming soon — export as JPG/PNG from your X-ray viewer.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                    Choose file
                  </button>
                  <button type="button" className="btn btn-secondary sm:hidden" onClick={() => camRef.current?.click()}>
                    <Camera size={18} /> Take photo
                  </button>
                </div>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,.dcm" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose X-ray file" />
                <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Take a photo of the X-ray" />
              </div>
            ) : (
              <>
                <ImageEditor src={image} original={original} onChange={setImage} onReset={() => setImage(original)} />
                {isSample && <p className="font-mono text-xs text-ink-3">SAMPLE · from the dataset test split</p>}
                {checks?.warnings?.map((w) => (
                  <p key={w.text} className="flex gap-2 rounded-[6px] border border-line bg-surface p-3 text-sm" style={{ borderInlineStartWidth: 3, borderInlineStartColor: w.level === 'error' ? 'var(--risk-high)' : 'var(--risk-mid)' }}>
                    <Warning size={18} className="shrink-0" style={{ color: w.level === 'error' ? 'var(--risk-high)' : 'var(--risk-mid)' }} />
                    {w.text}
                  </p>
                ))}
                <button type="button" className="text-sm text-accent" onClick={() => { setImage(null); setOriginal(null); setIsSample(false); }}>
                  Choose a different image
                </button>
              </>
            )}
            {samples.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium">Or use a sample X-ray</p>
                <div className="grid grid-cols-4 gap-2">
                  {samples.map((smp, i) => (
                    <button key={smp.file} type="button" onClick={() => pickSample(smp)} className="group overflow-hidden rounded-[6px] border border-line bg-lightbox text-start">
                      <img src={`/samples/${smp.file}`} alt={`Sample X-ray ${i + 1}`} className="aspect-square w-full object-cover opacity-90 group-hover:opacity-100" />
                      <span className="block px-2 py-1 font-mono text-[11px] text-[#AEB4B9]">Sample {i + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <aside className="h-fit rounded-[10px] border border-line bg-surface p-5">
            <h2 className="text-[20px]">Photographing a film</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-2">
              <li>Lay the film flat or hold it against a bright window or screen.</li>
              <li>Avoid glare: turn off overhead lights that reflect on the film.</li>
              <li>Fill the frame with the whole chest, top of shoulders to below the ribs.</li>
              <li>Hold the phone straight above, not at an angle.</li>
              <li>Use a frontal (PA or AP) view. Side views are less reliable.</li>
            </ul>
          </aside>
          <div className="flex justify-between border-t border-line pt-6 lg:col-span-2">
            <button type="button" className="btn btn-secondary" onClick={() => set({ step: 0 })}>Back</button>
            <button type="button" className="btn btn-primary" disabled={!image || hardError} onClick={() => set({ step: 2 })}>
              Continue to review
            </button>
          </div>
        </section>
      )}

      {s.step === 2 && (
        <section className="mt-8 space-y-6">
          <div className="grid gap-6 md:grid-cols-[1fr_220px]">
            <dl className="divide-y divide-line rounded-[10px] border border-line bg-surface">
              <div className="flex items-start justify-between gap-4 p-4">
                <div>
                  <dt className="eyebrow">Patient</dt>
                  <dd className="mt-1">{s.patient.name} · {s.patient.age} yrs · {s.patient.sex}{s.patient.city ? ` · ${s.patient.city}` : ''}{s.patient.weightKg ? ` · ${s.patient.weightKg} kg` : ''}</dd>
                </div>
                <button type="button" className="text-sm text-accent" onClick={() => set({ step: 0 })}>Edit</button>
              </div>
              <div className="flex items-start justify-between gap-4 p-4">
                <div>
                  <dt className="eyebrow">Symptoms</dt>
                  <dd className="mt-1">{SYMPTOMS.filter((x) => s.symptoms[x.key]?.present).map((x) => L(x, lang) + (x.key === 'cough' ? ` (${L(COUGH_DURATIONS.find((d) => d.value === s.symptoms.cough.duration), lang)})` : '')).join(', ') || 'None reported'}</dd>
                </div>
                <button type="button" className="text-sm text-accent" onClick={() => set({ step: 0 })}>Edit</button>
              </div>
              <div className="flex items-start justify-between gap-4 p-4">
                <div>
                  <dt className="eyebrow">Risk factors</dt>
                  <dd className="mt-1">{RISKS.filter((r) => s.riskFactors[r.key]).map((r) => L(r, lang)).join(', ') || 'None'}</dd>
                </div>
                <button type="button" className="text-sm text-accent" onClick={() => set({ step: 0 })}>Edit</button>
              </div>
            </dl>
            <div>
              <img src={image} alt="X-ray to analyse" className="w-full rounded-[10px] bg-lightbox object-contain" style={{ maxHeight: 240 }} />
              <button type="button" className="mt-2 text-sm text-accent" onClick={() => set({ step: 1 })}>Change image</button>
            </div>
          </div>
          <div className="space-y-3 border-t border-line pt-6">
            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#1F5F4A]" checked={s.consent} onChange={(e) => { set({ consent: e.target.checked }); setErrors({}); }} />
              <span>I understand SeenaScan gives a screening suggestion, not a medical diagnosis.</span>
            </label>
            {errors.consent && <p className="text-sm text-risk-high">{errors.consent}</p>}
            <label className="flex items-start gap-2.5 text-ink-2">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#1F5F4A]" checked={s.consentResearch} onChange={(e) => set({ consentResearch: e.target.checked })} />
              <span>Allow my anonymised scan to help improve the model.</span>
            </label>
            {!user && (
              <p className="text-sm text-ink-3">
                You are not signed in, so this result will not be saved. <Link to="/signin?next=/scan/new">Sign in</Link> or <Link to="/signup?next=/scan/new">create an account</Link> to keep it.
              </p>
            )}
          </div>
          <div className="flex justify-between border-t border-line pt-6">
            <button type="button" className="btn btn-secondary" onClick={() => set({ step: 1 })}>Back</button>
            <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting}>
              {submitting && <Spinner />} Run analysis
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
