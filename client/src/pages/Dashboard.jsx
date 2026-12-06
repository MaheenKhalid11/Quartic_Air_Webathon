import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChartLine, FileText, Gear, House, MapPin, ShareNetwork, Users, Plus, SealCheck } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmtDate, pct, shortId } from '../lib/format.js';
import { ConfirmDialog, EmptyState, ErrorNote, Field, LevelBadge, Modal, Skeleton, Spinner } from '../components/ui.jsx';

const NAV = [
  ['/app', 'Overview', House, true],
  ['/app/scans', 'Scans', FileText],
  ['/app/profiles', 'Profiles', Users],
  ['/doctors', 'Doctors', MapPin],
  ['/app/shared', 'Shared', ShareNetwork],
  ['/app/settings', 'Settings', Gear],
];

export function SideNavLayout({ nav, title }) {
  return (
    <div className="mx-auto flex max-w-7xl gap-8 px-4 pb-24 pt-8 sm:px-6 md:pb-8">
      <aside className="hidden w-52 shrink-0 md:block">
        <p className="eyebrow mb-3">{title}</p>
        <nav className="flex flex-col gap-0.5" aria-label={title}>
          {nav.map(([to, label, Icon, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-2.5 rounded-[6px] px-3 py-2 text-sm no-underline ${isActive ? 'bg-surface font-medium text-ink' : 'text-ink-2 hover:text-ink'}`} style={({ isActive }) => (isActive ? { boxShadow: 'inset 2px 0 0 var(--accent)' } : undefined)}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-paper md:hidden" aria-label={`${title} mobile`}>
        {nav.slice(0, 5).map(([to, label, Icon, end]) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] no-underline ${isActive ? 'text-accent' : 'text-ink-3'}`}>
            <Icon size={20} /> {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export default function Dashboard() {
  return <SideNavLayout nav={NAV} title="Your account" />;
}

function ScanThumb({ scan, size = 56 }) {
  return scan.image?.url ? (
    <img src={scan.image.url.replace('/upload/', `/upload/c_fill,w_${size * 2},h_${size * 2}/`)} alt="" className="shrink-0 rounded-[6px] bg-lightbox object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="block shrink-0 rounded-[6px] bg-lightbox" style={{ width: size, height: size }} />
  );
}

export function Overview() {
  const { user } = useAuth();
  const scans = useQuery({ queryKey: ['scans', 'overview'], queryFn: () => api('/scans?limit=50') });
  const consults = useQuery({ queryKey: ['consults'], queryFn: () => api('/consults') });
  const last = scans.data?.items?.find((s) => s.status === 'done');
  const pending = (consults.data?.consults || []).filter((c) => c.status !== 'responded');
  const replies = (consults.data?.consults || []).filter((c) => c.status === 'responded').slice(0, 3);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="mt-2 text-[40px]">{greet}, {user.name.split(' ')[0]}.</h1>
        </div>
        <Link to="/scan/new" className="btn btn-primary"><Plus size={18} /> New analysis</Link>
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-3">
        {[
          ['Total scans', scans.data?.total ?? '—'],
          ['Last scan', last ? fmtDate(last.createdAt) : '—'],
          ['Awaiting doctor', pending.length],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface p-4">
            <dt className="text-sm text-ink-3">{k}</dt>
            <dd className="mt-1 font-serif text-[28px]">{v}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-[22px]">Last scan</h2>
        {scans.isLoading ? <Skeleton className="mt-3 h-24" /> : !last ? (
          <div className="mt-3"><EmptyState title="No scans yet" body="Run your first analysis. It takes about a minute." action={<Link to="/scan/new" className="btn btn-primary">Check an X-ray</Link>} /></div>
        ) : (
          <Link to={`/scan/${last._id}`} className="mt-3 flex items-center gap-4 rounded-[10px] border border-line bg-surface p-4 text-ink no-underline hover:border-ink-3">
            <ScanThumb scan={last} size={72} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{last.patientSnapshot?.name}</p>
              <LevelBadge level={last.level} />
              <p className="font-mono text-xs text-ink-3">{fmtDate(last.createdAt, 'en', true)} · Tuberculosis {pct(last.tb?.score)}</p>
            </div>
          </Link>
        )}
      </section>
      <section>
        <h2 className="text-[22px]">Doctor replies</h2>
        {consults.isLoading ? <Skeleton className="mt-3 h-16" /> : replies.length === 0 && pending.length === 0 ? (
          <p className="mt-2 text-ink-2">You have not shared a report yet. Open a result and choose “Share with a doctor”.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {[...replies, ...pending].map((c) => (
              <li key={c._id}>
                <Link to={`/scan/${c.scan?._id}`} className="flex items-center justify-between py-3 text-ink no-underline">
                  <span>Dr. {c.doctor?.user?.name} · <span className="text-ink-2">{c.scan?.patientSnapshot?.name}</span></span>
                  <span className={`font-mono text-xs uppercase ${c.status === 'responded' ? 'text-accent' : 'text-ink-3'}`}>{c.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function Scans() {
  const qc = useQueryClient();
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: () => api('/profiles') });
  const [f, setF] = useState({ profile: '', level: '', from: '', to: '', q: '', sort: 'new' });
  const [sel, setSel] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const scans = useQuery({ queryKey: ['scans', qs], queryFn: () => api(`/scans?${qs}`) });
  const del = useMutation({
    mutationFn: () => api('/scans/bulk-delete', { method: 'POST', body: { ids: sel } }),
    onSuccess: (r) => {
      toast.success(`${r.deleted} scan${r.deleted === 1 ? '' : 's'} deleted.`);
      setSel([]);
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ['scans'] });
    },
    onError: (e) => toast.error(e.message),
  });
  const items = scans.data?.items || [];
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Records</p>
          <h1 className="mt-2 text-[40px]">Scans</h1>
        </div>
        <Link to="/scan/new" className="btn btn-primary"><Plus size={18} /> New analysis</Link>
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <input className="field lg:col-span-2" placeholder="Search by name" value={f.q} onChange={set('q')} aria-label="Search by name" />
        <select className="field" value={f.profile} onChange={set('profile')} aria-label="Filter by profile">
          <option value="">All profiles</option>
          {profiles.data?.profiles?.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <select className="field" value={f.level} onChange={set('level')} aria-label="Filter by level">
          <option value="">All levels</option>
          <option value="high">High</option>
          <option value="moderate">Moderate</option>
          <option value="low">Low</option>
        </select>
        <input type="date" className="field" value={f.from} onChange={set('from')} aria-label="From date" />
        <input type="date" className="field" value={f.to} onChange={set('to')} aria-label="To date" />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          Sort
          <select className="field min-h-9 w-auto py-1" value={f.sort} onChange={set('sort')}>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="tb">Highest tuberculosis score</option>
          </select>
        </label>
        {sel.length > 0 && <button type="button" className="btn btn-secondary min-h-9 text-risk-high" onClick={() => setConfirm(true)}>Delete {sel.length} selected</button>}
      </div>
      <div className="mt-4 overflow-hidden rounded-[10px] border border-line bg-surface">
        {scans.isLoading ? <div className="space-y-2 p-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div> : scans.error ? <ErrorNote error={scans.error} onRetry={scans.refetch} /> : items.length === 0 ? (
          <div className="p-6"><EmptyState title="No scans match" body="Change the filters, or run a new analysis." /></div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-line text-start text-ink-3">
              <tr>
                <th className="w-10 p-3"><input type="checkbox" aria-label="Select all" className="h-4 w-4 accent-[#1F5F4A]" checked={sel.length === items.length} onChange={(e) => setSel(e.target.checked ? items.map((i) => i._id) : [])} /></th>
                <th className="p-3 text-start font-medium">Scan</th>
                <th className="hidden p-3 text-start font-medium sm:table-cell">Date</th>
                <th className="p-3 text-start font-medium">Level</th>
                <th className="hidden p-3 text-end font-medium sm:table-cell">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((s) => (
                <tr key={s._id} className="hover:bg-paper">
                  <td className="p-3"><input type="checkbox" aria-label={`Select scan ${shortId(s._id)}`} className="h-4 w-4 accent-[#1F5F4A]" checked={sel.includes(s._id)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, s._id] : x.filter((i) => i !== s._id)))} /></td>
                  <td className="p-3">
                    <Link to={s.status === 'done' ? `/scan/${s._id}` : `/scan/${s._id}/analyzing`} className="flex items-center gap-3 text-ink no-underline">
                      <ScanThumb scan={s} size={44} />
                      <span>
                        <span className="block font-medium">{s.patientSnapshot?.name}</span>
                        <span className="font-mono text-xs text-ink-3">{shortId(s._id)}</span>
                        {s.doctorReviewed && <span className="ms-2 inline-flex items-center gap-1 text-xs text-accent"><SealCheck size={12} weight="fill" /> Doctor reviewed</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden p-3 font-mono text-xs sm:table-cell">{fmtDate(s.createdAt)}</td>
                  <td className="p-3">{s.status === 'done' ? <LevelBadge level={s.level} /> : <span className="font-mono text-xs uppercase text-ink-3">{s.status}</span>}</td>
                  <td className="hidden p-3 text-end font-mono sm:table-cell">{pct(s.tb?.score)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <ConfirmDialog open={confirm} danger title={`Delete ${sel.length} scan${sel.length === 1 ? '' : 's'}?`} body="The X-rays, heatmaps and reports are permanently removed. This cannot be undone." confirmLabel="Delete" busy={del.isPending} onConfirm={() => del.mutate()} onClose={() => setConfirm(false)} />
    </div>
  );
}

function ProfileForm({ initial, onDone }) {
  const qc = useQueryClient();
  const [v, setV] = useState(initial || { name: '', relation: 'parent', age: '', sex: '' });
  const [err, setErr] = useState('');
  const save = useMutation({
    mutationFn: () => api(initial?._id ? `/profiles/${initial._id}` : '/profiles', { method: initial?._id ? 'PATCH' : 'POST', body: { ...v, age: v.age ? Number(v.age) : undefined, sex: v.sex || undefined } }),
    onSuccess: () => {
      toast.success('Profile saved.');
      qc.invalidateQueries({ queryKey: ['profiles'] });
      onDone();
    },
    onError: (e) => setErr(e.message),
  });
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!v.name.trim()) return setErr('Enter a name'); save.mutate(); }}>
      <Field label="Name" htmlFor="pf-name"><input id="pf-name" className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Relation" htmlFor="pf-rel">
          <select id="pf-rel" className="field" value={v.relation} disabled={v.relation === 'self'} onChange={(e) => setV({ ...v, relation: e.target.value })}>
            {['self', 'parent', 'child', 'spouse', 'sibling', 'other'].map((r) => <option key={r} value={r} disabled={r === 'self' && initial?.relation !== 'self'}>{r}</option>)}
          </select>
        </Field>
        <Field label="Age" htmlFor="pf-age"><input id="pf-age" inputMode="numeric" className="field font-mono" value={v.age ?? ''} onChange={(e) => setV({ ...v, age: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></Field>
        <Field label="Sex" htmlFor="pf-sex">
          <select id="pf-sex" className="field" value={v.sex || ''} onChange={(e) => setV({ ...v, sex: e.target.value })}>
            <option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </Field>
      </div>
      {err && <p className="text-sm text-risk-high">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-secondary" onClick={onDone}>Cancel</button>
        <button className="btn btn-primary" disabled={save.isPending}>{save.isPending && <Spinner />} Save</button>
      </div>
    </form>
  );
}

export function Profiles() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['profiles'], queryFn: () => api('/profiles') });
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const remove = useMutation({
    mutationFn: (id) => api(`/profiles/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Profile deleted. Its scans are kept.'); setDel(null); qc.invalidateQueries({ queryKey: ['profiles'] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Family</p>
          <h1 className="mt-2 text-[40px]">Profiles</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEdit({})}><Plus size={18} /> Add family member</button>
      </div>
      {q.isLoading ? <Skeleton className="mt-6 h-40" /> : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {q.data?.profiles?.map((p) => (
            <li key={p._id} className="rounded-[10px] border border-line bg-surface p-4">
              <Link to={`/app/profiles/${p._id}`} className="text-ink no-underline">
                <p className="font-serif text-[22px]">{p.name}</p>
                <p className="text-sm text-ink-2">{p.relation === 'self' ? 'You' : p.relation}{p.age ? ` · ${p.age} yrs` : ''}{p.sex ? ` · ${p.sex}` : ''}</p>
                <p className="mt-2 font-mono text-xs text-ink-3">{p.scanCount} scan{p.scanCount === 1 ? '' : 's'}{p.lastScanAt ? ` · last ${fmtDate(p.lastScanAt)}` : ''}</p>
              </Link>
              <div className="mt-3 flex gap-3 text-sm">
                <Link to={`/app/profiles/${p._id}`}>Timeline</Link>
                <button type="button" className="text-accent" onClick={() => setEdit(p)}>Edit</button>
                {p.relation !== 'self' && <button type="button" className="text-risk-high" onClick={() => setDel(p)}>Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?._id ? 'Edit profile' : 'Add family member'}>
        {edit && <ProfileForm initial={edit._id ? edit : null} onDone={() => setEdit(null)} />}
      </Modal>
      <ConfirmDialog open={!!del} danger title={`Delete ${del?.name}?`} body="The profile is removed. Its existing scans stay in your Scans list." confirmLabel="Delete profile" busy={remove.isPending} onConfirm={() => remove.mutate(del._id)} onClose={() => setDel(null)} />
    </div>
  );
}

function TbChart({ points }) {
  if (points.length < 2) return <p className="text-sm text-ink-3">A chart appears once this profile has two or more scans.</p>;
  const W = 640, H = 180, P = 32;
  const t0 = new Date(points[0].createdAt).getTime();
  const t1 = new Date(points[points.length - 1].createdAt).getTime() || t0 + 1;
  const x = (d) => P + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (v) => H - P - v * (H - 2 * P);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.createdAt)},${y(p.tb?.score ?? 0)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Tuberculosis score over time" dir="ltr">
      {[0, 0.35, 0.7, 1].map((v) => (
        <g key={v}>
          <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray={v === 0.7 ? '4 4' : undefined} />
          <text x={P - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fontFamily="var(--font-mono)" fill="var(--ink-3)">{Math.round(v * 100)}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" />
      {points.map((p) => (
        <g key={p._id}>
          <circle cx={x(p.createdAt)} cy={y(p.tb?.score ?? 0)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
          <text x={x(p.createdAt)} y={H - 10} textAnchor="middle" fontSize="11" fontFamily="var(--font-mono)" fill="var(--ink-3)">{fmtDate(p.createdAt).replace(/ \d{4}$/, '')}</text>
        </g>
      ))}
    </svg>
  );
}

export function ProfileTimeline() {
  const { id } = useParams();
  const nav = useNavigate();
  const profile = useQuery({ queryKey: ['profile', id], queryFn: () => api(`/profiles/${id}`) });
  const scans = useQuery({ queryKey: ['scans', 'profile', id], queryFn: () => api(`/scans?profile=${id}&sort=old&limit=100`) });
  const done = useMemo(() => (scans.data?.items || []).filter((s) => s.status === 'done'), [scans.data]);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const A = done.find((s) => s._id === a);
  const B = done.find((s) => s._id === b);
  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Timeline</p>
        <h1 className="mt-2 text-[40px]">{profile.data?.profile?.name || '…'}</h1>
      </div>
      <section className="rounded-[10px] border border-line bg-surface p-4">
        <h2 className="mb-2 flex items-center gap-2 text-[20px]"><ChartLine size={20} /> Tuberculosis score over time</h2>
        {scans.isLoading ? <Skeleton className="h-40" /> : <TbChart points={done} />}
      </section>
      {done.length >= 2 && (
        <section>
          <h2 className="text-[20px]">Compare two scans</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[[a, setA, 'First scan'], [b, setB, 'Second scan']].map(([v, setV, label]) => (
              <select key={label} className="field" value={v} onChange={(e) => setV(e.target.value)} aria-label={label}>
                <option value="">{label}…</option>
                {done.map((s) => <option key={s._id} value={s._id}>{fmtDate(s.createdAt)} · Tuberculosis {pct(s.tb?.score)}</option>)}
              </select>
            ))}
          </div>
          {A && B && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[A, B].map((s) => (
                <figure key={s._id} className="rounded-[10px] bg-lightbox p-3">
                  <div className="relative">
                    <img src={s.image.url} alt={`X-ray from ${fmtDate(s.createdAt)}`} className="mx-auto max-h-[360px] object-contain" />
                    {s.heatmap?.url && <img src={s.heatmap.url} alt="" className="pointer-events-none absolute inset-0 m-auto max-h-[360px] object-contain opacity-50" style={{ mixBlendMode: 'screen' }} />}
                  </div>
                  <figcaption className="mt-2 flex justify-between text-sm text-[#D7DBDE]">
                    <span className="font-mono">{fmtDate(s.createdAt)}</span>
                    <span className="font-mono">Tuberculosis {pct(s.tb?.score)}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}
      <section>
        <h2 className="text-[20px]">All scans</h2>
        <ol className="mt-3 space-y-0 border-s border-line ps-6">
          {[...done].reverse().map((s) => (
            <li key={s._id} className="relative pb-5">
              <span className="absolute -start-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-accent bg-paper" />
              <button type="button" onClick={() => nav(`/scan/${s._id}`)} className="flex w-full items-center gap-4 rounded-[10px] border border-line bg-surface p-3 text-start hover:border-ink-3">
                <ScanThumb scan={s} size={52} />
                <span className="flex-1">
                  <LevelBadge level={s.level} />
                  <span className="block font-mono text-xs text-ink-3">{fmtDate(s.createdAt, 'en', true)} · Tuberculosis {pct(s.tb?.score)}</span>
                </span>
              </button>
            </li>
          ))}
          {!scans.isLoading && done.length === 0 && <li className="text-ink-3">No scans for this profile yet.</li>}
        </ol>
      </section>
    </div>
  );
}

export function Shared() {
  const q = useQuery({ queryKey: ['consults'], queryFn: () => api('/consults') });
  return (
    <div>
      <p className="eyebrow">Collaboration</p>
      <h1 className="mt-2 text-[40px]">Shared with doctors</h1>
      {q.isLoading ? <Skeleton className="mt-6 h-32" /> : (q.data?.consults || []).length === 0 ? (
        <div className="mt-6"><EmptyState title="Nothing shared yet" body="Open a result and choose “Share with a doctor” to get a second opinion." action={<Link to="/app/scans" className="btn btn-secondary">Go to scans</Link>} /></div>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-[10px] border border-line bg-surface">
          {q.data.consults.map((c) => (
            <li key={c._id}>
              <Link to={`/scan/${c.scan?._id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 text-ink no-underline hover:bg-paper">
                <span>
                  <span className="block font-medium">Dr. {c.doctor?.user?.name}</span>
                  <span className="text-sm text-ink-2">{c.scan?.patientSnapshot?.name} · {fmtDate(c.createdAt)}</span>
                </span>
                <ol className="flex gap-1 font-mono text-xs uppercase" aria-label="Status">
                  {['sent', 'viewed', 'responded'].map((st, i) => {
                    const reached = ['sent', 'viewed', 'responded'].indexOf(c.status) >= i;
                    return <li key={st} className={`rounded-[4px] border px-2 py-0.5 ${reached ? 'border-accent text-accent' : 'border-line text-ink-3'}`}>{st}</li>;
                  })}
                </ol>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Settings() {
  const { user, setUser, signOut } = useAuth();
  const { i18n } = useTranslation();
  const nav = useNavigate();
  const [v, setV] = useState({ name: user.name, phone: user.phone || '', city: user.city || '', language: user.language || i18n.language });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [confirm, setConfirm] = useState(false);
  const save = useMutation({
    mutationFn: () => api('/users/me', { method: 'PATCH', body: v }),
    onSuccess: (r) => { setUser({ ...user, ...r.user }); i18n.changeLanguage(v.language); toast.success('Settings saved.'); },
    onError: (e) => toast.error(e.message),
  });
  const changePw = useMutation({
    mutationFn: () => api('/users/me/password', { method: 'PATCH', body: pw }),
    onSuccess: () => { setPw({ currentPassword: '', newPassword: '' }); toast.success('Password changed.'); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: () => api('/users/me', { method: 'DELETE' }),
    onSuccess: () => { signOut(); toast.success('Your account and all data were deleted.'); nav('/'); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="max-w-xl space-y-10">
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="mt-2 text-[40px]">Settings</h1>
      </div>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Name" htmlFor="st-name"><input id="st-name" className="field" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" htmlFor="st-phone"><input id="st-phone" className="field" value={v.phone} placeholder="+92 300 1234567" onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
          <Field label="City" htmlFor="st-city"><input id="st-city" className="field" value={v.city} onChange={(e) => setV({ ...v, city: e.target.value })} /></Field>
        </div>
        <Field label="Language" htmlFor="st-lang">
          <select id="st-lang" className="field" value={v.language} onChange={(e) => setV({ ...v, language: e.target.value })}>
            <option value="en">English</option><option value="ur">اردو</option>
          </select>
        </Field>
        <p className="text-sm text-ink-3">Email: <span className="font-mono">{user.email}</span></p>
        <button className="btn btn-primary" disabled={save.isPending}>{save.isPending && <Spinner />} Save changes</button>
      </form>
      <form className="space-y-4 border-t border-line pt-8" onSubmit={(e) => { e.preventDefault(); changePw.mutate(); }}>
        <h2 className="text-[22px]">Change password</h2>
        <Field label="Current password" htmlFor="pw-cur"><input id="pw-cur" type="password" autoComplete="current-password" className="field" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
        <Field label="New password" htmlFor="pw-new" hint="At least 8 characters."><input id="pw-new" type="password" autoComplete="new-password" className="field" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        <button className="btn btn-secondary" disabled={changePw.isPending || pw.newPassword.length < 8 || !pw.currentPassword}>{changePw.isPending && <Spinner />} Change password</button>
      </form>
      <section className="border-t border-line pt-8">
        <h2 className="text-[22px] text-risk-high">Delete account</h2>
        <p className="mt-2 text-ink-2">Permanently deletes your account, all profiles, scans, X-ray images and shared reports.</p>
        <button type="button" className="btn btn-secondary mt-4 text-risk-high" onClick={() => setConfirm(true)}>Delete my account</button>
      </section>
      <ConfirmDialog open={confirm} danger title="Delete your account?" body="All your data, including every X-ray image, will be permanently deleted. This cannot be undone." confirmLabel="Delete everything" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setConfirm(false)} />
    </div>
  );
}
