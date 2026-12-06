import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChartBar, Tray, UserCircle, HourglassMedium } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { ACTIONS, AGREEMENT, COUGH_DURATIONS, L, RISKS, fmtDate, pct, shortId } from '../lib/format.js';
import { SideNavLayout } from './Dashboard.jsx';
import Viewer from '../components/Viewer.jsx';
import { ReportBody } from '../components/Report.jsx';
import LocationPicker from '../components/LocationPicker.jsx';
import { EmptyState, ErrorNote, Field, LevelBadge, Skeleton, Spinner } from '../components/ui.jsx';
import { useModelMetrics } from './Result.jsx';

const NAV = [
  ['/doctor', 'Inbox', Tray, true],
  ['/doctor/profile', 'Profile', UserCircle],
  ['/doctor/stats', 'Stats', ChartBar],
];

export default function DoctorArea() {
  const { user } = useAuth();
  const status = user.doctorProfile?.status;
  if (status !== 'approved') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-20 sm:px-6">
        <HourglassMedium size={36} className="text-ink-3" />
        <p className="eyebrow mt-4">Doctor account</p>
        <h1 className="mt-2 text-[40px]">{status === 'rejected' ? 'Verification was not approved' : 'Verification pending'}</h1>
        {status === 'rejected' ? (
          <p className="mt-4 text-ink-2">Reason: {user.doctorProfile?.rejectionReason}. Contact us if you think this is a mistake.</p>
        ) : (
          <p className="mt-4 text-ink-2">
            We are checking PMDC number <span className="font-mono text-ink">{user.doctorProfile?.pmdcNumber}</span>. Once approved, you will appear in “Doctors on SeenaScan” and patients can share reports with you. You will get a notification.
          </p>
        )}
      </main>
    );
  }
  return <SideNavLayout nav={NAV} title="Doctor workspace" />;
}

export function Inbox() {
  const q = useQuery({ queryKey: ['consults'], queryFn: () => api('/consults'), refetchInterval: 20_000 });
  return (
    <div>
      <p className="eyebrow">Doctor workspace</p>
      <h1 className="mt-2 text-[40px]">Inbox</h1>
      <p className="mt-1 text-ink-2">Shared cases, highest suspicion first.</p>
      {q.isLoading ? <Skeleton className="mt-6 h-40" /> : q.error ? <ErrorNote error={q.error} onRetry={q.refetch} /> : (q.data.consults || []).length === 0 ? (
        <div className="mt-6"><EmptyState title="No shared cases yet" body="When a patient shares a report with you, it appears here." /></div>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-[10px] border border-line bg-surface">
          {q.data.consults.map((c) => (
            <li key={c._id}>
              <Link to={`/doctor/cases/${c._id}`} className="flex flex-wrap items-center gap-4 p-4 text-ink no-underline hover:bg-paper">
                {c.scan?.image?.url && <img src={c.scan.image.url.replace('/upload/', '/upload/c_fill,w_96,h_96/')} alt="" className="h-12 w-12 rounded-[6px] bg-lightbox object-cover" />}
                <span className="min-w-0 flex-1">
                  <span className={`block ${c.status === 'sent' ? 'font-semibold' : ''}`}>
                    {c.scan?.patientSnapshot?.name} · {c.scan?.patientSnapshot?.age} yrs
                  </span>
                  <LevelBadge level={c.scan?.level} />
                  <span className="block font-mono text-xs text-ink-3">{fmtDate(c.createdAt, 'en', true)} · Tuberculosis {pct(c.scan?.tb?.score)}</span>
                </span>
                <span className={`font-mono text-xs uppercase ${c.status === 'sent' ? 'text-risk-high' : c.status === 'responded' ? 'text-accent' : 'text-ink-3'}`}>{c.status === 'sent' ? 'new' : c.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CaseReview() {
  const { id } = useParams();
  const { i18n } = useTranslation();
  const qc = useQueryClient();
  const consult = useQuery({ queryKey: ['consult', id], queryFn: () => api(`/consults/${id}`) });
  const scanId = consult.data?.consult?.scan;
  const scan = useQuery({ queryKey: ['scan', String(scanId)], queryFn: () => api(`/scans/${scanId}`), enabled: !!scanId });
  const model = useModelMetrics();
  const [v, setV] = useState({ agreement: '', action: '', note: '' });
  const [err, setErr] = useState('');

  useEffect(() => {
    if (consult.data?.consult?.status === 'sent') {
      api(`/consults/${id}/viewed`, { method: 'PATCH' }).then(() => qc.invalidateQueries({ queryKey: ['consults'] }));
    }
    if (consult.data?.consult?.response?.agreement) setV(consult.data.consult.response);
  }, [consult.data, id, qc]);

  const respond = useMutation({
    mutationFn: () => api(`/consults/${id}/respond`, { method: 'POST', body: v }),
    onSuccess: () => {
      toast.success('Opinion sent to the patient.');
      qc.invalidateQueries({ queryKey: ['consult', id] });
      qc.invalidateQueries({ queryKey: ['consults'] });
      qc.invalidateQueries({ queryKey: ['scan', String(scanId)] });
    },
    onError: (e) => setErr(e.message),
  });

  if (consult.isLoading || scan.isLoading) return <Skeleton className="h-[480px]" />;
  if (consult.error || scan.error) return <ErrorNote error={consult.error || scan.error} />;
  const c = consult.data.consult;
  const s = scan.data.scan;
  const responded = c.status === 'responded';

  const submit = (e) => {
    e.preventDefault();
    if (!v.agreement || !v.action) return setErr('Choose your agreement and a recommended action.');
    if (v.note.trim().length < 3) return setErr('Please add a short note for the patient.');
    setErr('');
    respond.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <Link to="/doctor" className="text-sm">← Inbox</Link>
        <h1 className="mt-2 text-[32px]">Case {shortId(c._id)}</h1>
      </div>
      {c.message && (
        <blockquote className="rounded-[10px] border border-line bg-surface p-4">
          <p className="eyebrow">Message from patient</p>
          <p className="mt-1 whitespace-pre-line">{c.message}</p>
        </blockquote>
      )}
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <Viewer imageUrl={s.image.url} heatmapUrl={s.heatmap?.url} />
        <div className="space-y-6">
          <section className="rounded-[10px] border border-line bg-surface p-4 text-sm">
            <p className="eyebrow">Risk factors</p>
            <p className="mt-1">{RISKS.filter((r) => s.riskFactors?.[r.key]).map((r) => L(r, 'en')).join(', ') || 'None reported'}</p>
            {s.symptoms?.cough?.present && <p className="mt-1 text-ink-2">Cough duration: {L(COUGH_DURATIONS.find((d) => d.value === s.symptoms.cough.duration), 'en')}</p>}
          </section>
          <form onSubmit={submit} className="space-y-4 rounded-[10px] border-2 border-accent bg-surface p-5">
            <h2 className="text-[22px]">Your opinion</h2>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Do you agree with the AI suggestion?</legend>
              <div className="flex flex-wrap gap-2">
                {[['agree', 'Agree'], ['partly', 'Partly'], ['disagree', 'Disagree']].map(([k, l]) => (
                  <label key={k} className={`cursor-pointer rounded-[6px] border px-3 py-2 text-sm ${v.agreement === k ? 'border-accent bg-accent text-white' : 'border-line'}`}>
                    <input type="radio" name="agreement" className="sr-only" value={k} checked={v.agreement === k} onChange={() => setV({ ...v, agreement: k })} disabled={responded} />
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Recommended action" htmlFor="action">
              <select id="action" className="field" value={v.action} disabled={responded} onChange={(e) => setV({ ...v, action: e.target.value })}>
                <option value="">Choose…</option>
                {Object.entries(ACTIONS).map(([k, a]) => <option key={k} value={k}>{a.en}</option>)}
              </select>
            </Field>
            <Field label="Note to the patient" htmlFor="note">
              <textarea id="note" rows={5} className="field" value={v.note} disabled={responded} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Plain language. What should they do next?" />
            </Field>
            {err && <p className="text-sm text-risk-high">{err}</p>}
            {responded ? (
              <p className="text-sm text-accent">Sent {fmtDate(c.response.respondedAt, 'en', true)} · {L(AGREEMENT[c.response.agreement], 'en')}</p>
            ) : (
              <button className="btn btn-primary" disabled={respond.isPending}>{respond.isPending && <Spinner />} Send to patient</button>
            )}
          </form>
        </div>
      </div>
      <div className="max-w-3xl" lang={i18n.language}>
        <ReportBody scan={s} consults={scan.data.consults} metrics={model.data?.metrics} />
      </div>
    </div>
  );
}

export function DoctorProfilePage() {
  const { user, refresh } = useAuth();
  const dp = user.doctorProfile;
  const [v, setV] = useState({
    clinicName: dp.clinicName || '',
    clinicAddress: dp.clinicAddress || '',
    city: dp.city || '',
    fee: dp.fee ?? '',
    phone: dp.phone || '',
    whatsapp: dp.whatsapp || '',
    availability: dp.availability || '',
    acceptingShares: dp.acceptingShares,
  });
  const [loc, setLoc] = useState({ lat: dp.location.coordinates[1], lng: dp.location.coordinates[0] });
  const save = useMutation({
    mutationFn: () => api('/doctor/profile', { method: 'PATCH', body: { ...v, fee: v.fee === '' ? null : Number(v.fee), lat: loc.lat, lng: loc.lng } }),
    onSuccess: () => { toast.success('Profile updated.'); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const f = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  return (
    <form className="max-w-2xl space-y-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div>
        <p className="eyebrow">Doctor workspace</p>
        <h1 className="mt-2 text-[40px]">Profile</h1>
        <p className="mt-1 font-mono text-sm text-ink-3">PMDC {dp.pmdcNumber} · verified</p>
      </div>
      <label className="flex items-center gap-3 rounded-[10px] border border-line bg-surface p-4">
        <input type="checkbox" className="h-5 w-5 accent-[#1F5F4A]" checked={v.acceptingShares} onChange={(e) => setV({ ...v, acceptingShares: e.target.checked })} />
        <span>
          <span className="block font-medium">Accepting shared reports</span>
          <span className="text-sm text-ink-2">Turn off to stop new patients sharing with you.</span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Clinic name" htmlFor="dp-cn"><input id="dp-cn" className="field" {...f('clinicName')} /></Field>
        <Field label="City" htmlFor="dp-city"><input id="dp-city" className="field" {...f('city')} /></Field>
        <div className="sm:col-span-2"><Field label="Clinic address" htmlFor="dp-addr"><input id="dp-addr" className="field" {...f('clinicAddress')} /></Field></div>
        <Field label="Fee (PKR)" htmlFor="dp-fee"><input id="dp-fee" inputMode="numeric" className="field font-mono" {...f('fee')} /></Field>
        <Field label="Phone" htmlFor="dp-ph"><input id="dp-ph" className="field" {...f('phone')} /></Field>
        <Field label="WhatsApp" htmlFor="dp-wa"><input id="dp-wa" className="field" {...f('whatsapp')} /></Field>
        <div className="sm:col-span-2"><Field label="Availability" htmlFor="dp-av" hint="e.g. Mon–Sat, 5–9 pm"><input id="dp-av" className="field" {...f('availability')} /></Field></div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Clinic location</p>
        <LocationPicker value={loc} onChange={setLoc} />
      </div>
      <button className="btn btn-primary" disabled={save.isPending}>{save.isPending && <Spinner />} Save profile</button>
    </form>
  );
}

export function DoctorStats() {
  const q = useQuery({ queryKey: ['consults'], queryFn: () => api('/consults') });
  const list = q.data?.consults || [];
  const responded = list.filter((c) => c.status === 'responded');
  const avgMs = responded.length ? responded.reduce((s, c) => s + (new Date(c.response.respondedAt) - new Date(c.createdAt)), 0) / responded.length : null;
  const agree = responded.filter((c) => c.response.agreement === 'agree').length;
  const fmtDur = (ms) => (ms == null ? '—' : ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : ms < 86_400_000 ? `${(ms / 3_600_000).toFixed(1)} h` : `${(ms / 86_400_000).toFixed(1)} d`);
  return (
    <div>
      <p className="eyebrow">Doctor workspace</p>
      <h1 className="mt-2 text-[40px]">Stats</h1>
      {q.isLoading ? <Skeleton className="mt-6 h-24" /> : (
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line lg:grid-cols-4">
          {[
            ['Cases received', list.length],
            ['Responded', responded.length],
            ['Average response time', fmtDur(avgMs)],
            ['Agreement with AI', responded.length ? pct(agree / responded.length) : '—'],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface p-5">
              <dt className="text-sm text-ink-3">{k}</dt>
              <dd className="mt-1 font-serif text-[40px] leading-none">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
