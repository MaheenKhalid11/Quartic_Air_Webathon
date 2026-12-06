import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { L, SPECIALTY, fmtDate, pct } from '../lib/format.js';
import { EmptyState, Modal, Skeleton, Spinner } from '../components/ui.jsx';

function Bars({ data }) {
  if (!data?.length) return <p className="text-sm text-ink-3">No scans in the last 30 days.</p>;
  const max = Math.max(...data.map((d) => d.n), 1);
  return (
    <div className="flex h-36 items-end gap-1" dir="ltr" role="img" aria-label="Scans per day, last 30 days">
      {data.map((d) => (
        <div key={d._id} className="group relative flex-1">
          <div className="rounded-t-[2px] bg-accent" style={{ height: `${(d.n / max) * 128}px`, minHeight: 2 }} />
          <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-ink px-1.5 py-0.5 font-mono text-[11px] text-white group-hover:block">{d._id.slice(5)}: {d.n}</span>
        </div>
      ))}
    </div>
  );
}

export default function Admin() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [reject, setReject] = useState(null);
  const [reason, setReason] = useState('');
  const doctors = useQuery({ queryKey: ['admin-doctors', status], queryFn: () => api(`/admin/doctors?status=${status}`) });
  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: () => api('/admin/stats') });
  const ai = useQuery({ queryKey: ['ai-health'], queryFn: () => api('/system/ai-health'), refetchInterval: 30_000 });
  const decide = useMutation({
    mutationFn: ({ id, status, reason }) => api(`/admin/doctors/${id}`, { method: 'PATCH', body: { status, reason } }),
    onSuccess: (_, v) => {
      toast.success(v.status === 'approved' ? 'Doctor approved.' : 'Doctor rejected.');
      setReject(null);
      setReason('');
      qc.invalidateQueries({ queryKey: ['admin-doctors'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
    onError: (e) => toast.error(e.message),
  });
  const s = stats.data;
  const lv = s?.levels || {};
  const totalLv = (lv.low || 0) + (lv.moderate || 0) + (lv.high || 0) || 1;
  const m = ai.data?.metrics;

  return (
    <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      <div>
        <p className="eyebrow">Admin</p>
        <h1 className="mt-2 text-[40px]">Platform</h1>
      </div>

      <section>
        {stats.isLoading ? <Skeleton className="h-24" /> : (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line md:grid-cols-5">
            {[
              ['Patients', s.users],
              ['Approved doctors', s.doctors],
              ['Pending doctors', s.pendingDoctors],
              ['Completed scans', s.scans],
              ['AI–doctor agreement', s.agreement.rate == null ? '—' : pct(s.agreement.rate)],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface p-4">
                <dt className="text-sm text-ink-3">{k}</dt>
                <dd className="mt-1 font-serif text-[32px] leading-none">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-[10px] border border-line bg-surface p-5">
          <h2 className="text-[20px]">Scans per day</h2>
          <div className="mt-4">{stats.isLoading ? <Skeleton className="h-36" /> : <Bars data={s.perDay} />}</div>
        </div>
        <div className="rounded-[10px] border border-line bg-surface p-5">
          <h2 className="text-[20px]">Suggestion levels</h2>
          {stats.isLoading ? <Skeleton className="mt-4 h-24" /> : (
            <ul className="mt-4 space-y-3">
              {[['high', 'High', 'var(--risk-high)'], ['moderate', 'Moderate', 'var(--risk-mid)'], ['low', 'Low', 'var(--risk-low)']].map(([k, l, c]) => (
                <li key={k} className="flex items-center gap-3 text-sm">
                  <span className="w-20">{l}</span>
                  <div className="h-2 flex-1 rounded-full bg-line" dir="ltr"><div className="h-2 rounded-full" style={{ width: `${((lv[k] || 0) / totalLv) * 100}%`, background: c }} /></div>
                  <span className="w-10 text-end font-mono">{lv[k] || 0}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm text-ink-3">Consults: <span className="font-mono">{s?.consults ?? '—'}</span> · responded <span className="font-mono">{s?.agreement?.responded ?? '—'}</span></p>
        </div>
      </section>

      <section className="rounded-[10px] border border-line bg-surface p-5">
        <h2 className="text-[20px]">Model</h2>
        {ai.isLoading ? <Skeleton className="mt-3 h-16" /> : (
          <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-ink-3">AI service</dt>
              <dd className={ai.data?.reachable && ai.data.health?.ok ? 'text-risk-low' : 'text-risk-high'}>{ai.data?.reachable ? (ai.data.health?.ok ? 'Healthy' : 'Loading') : `Unreachable — ${ai.data?.error || ''}`}</dd>
              <dt className="text-ink-3">Findings model</dt>
              <dd className="font-mono">{ai.data?.health?.models?.findings || '—'}</dd>
              <dt className="text-ink-3">Tuberculosis head</dt>
              <dd className="font-mono">{ai.data?.health?.models?.tbHead || 'not loaded (heuristic)'}</dd>
            </dl>
            {m?.test && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-ink-3">Test ROC-AUC</dt><dd className="font-mono">{m.test.roc_auc}</dd>
                <dt className="text-ink-3">Accuracy</dt><dd className="font-mono">{pct(m.test.accuracy)}</dd>
                <dt className="text-ink-3">Sensitivity</dt><dd className="font-mono">{pct(m.test.sensitivity)}</dd>
                <dt className="text-ink-3">Specificity</dt><dd className="font-mono">{pct(m.test.specificity)}</dd>
                <dt className="text-ink-3">Data</dt><dd className="font-mono text-xs">{m.n.train}/{m.n.val}/{m.n.test} · {m.trained_on}</dd>
              </dl>
            )}
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[28px]">Doctors</h2>
          <div className="inline-flex rounded-[6px] border border-line bg-surface p-0.5" role="group" aria-label="Filter doctors">
            {['pending', 'approved', 'rejected'].map((k) => (
              <button key={k} type="button" aria-pressed={status === k} onClick={() => setStatus(k)} className={`min-h-9 rounded-[4px] px-3 text-sm capitalize ${status === k ? 'bg-ink text-white' : 'text-ink-2'}`}>{k}</button>
            ))}
          </div>
        </div>
        {doctors.isLoading ? <Skeleton className="mt-4 h-32" /> : (doctors.data?.doctors || []).length === 0 ? (
          <div className="mt-4"><EmptyState title={`No ${status} doctors`} /></div>
        ) : (
          <ul className="mt-4 divide-y divide-line rounded-[10px] border border-line bg-surface">
            {doctors.data.doctors.map((d) => (
              <li key={d._id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <p className="font-medium">Dr. {d.user?.name} <span className="text-sm font-normal text-ink-3">· {d.user?.email}</span></p>
                  <p className="text-sm text-ink-2">{L(SPECIALTY[d.specialty], 'en')} · {d.clinicName} · {d.city}</p>
                  <p className="font-mono text-xs text-ink-3">PMDC {d.pmdcNumber} · signed up {fmtDate(d.createdAt)}</p>
                  {d.rejectionReason && <p className="text-sm text-risk-high">Reason: {d.rejectionReason}</p>}
                </div>
                {status === 'pending' && (
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-secondary" onClick={() => setReject(d)}>Reject</button>
                    <button type="button" className="btn btn-primary" disabled={decide.isPending} onClick={() => decide.mutate({ id: d._id, status: 'approved' })}>Approve</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal open={!!reject} onClose={() => setReject(null)} title="Reject doctor" width={460}>
        <form onSubmit={(e) => { e.preventDefault(); decide.mutate({ id: reject._id, status: 'rejected', reason }); }} className="space-y-4">
          <p className="text-ink-2">Dr. {reject?.user?.name} will be told the reason.</p>
          <label htmlFor="reason" className="text-sm font-medium">Reason</label>
          <textarea id="reason" rows={3} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. PMDC number could not be verified" required />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setReject(null)}>Cancel</button>
            <button className="btn btn-primary" style={{ background: 'var(--risk-high)' }} disabled={decide.isPending || !reason.trim()}>{decide.isPending && <Spinner />} Reject</button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
