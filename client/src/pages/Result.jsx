import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, FilePdf, LinkBreak, PaperPlaneTilt, Trash } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { guestHeaders } from '../lib/format.js';
import Viewer from '../components/Viewer.jsx';
import { ReportBody } from '../components/Report.jsx';
import { ConfirmDialog, ErrorNote, Skeleton, Spinner } from '../components/ui.jsx';
import NearbyPreview from '../components/NearbyPreview.jsx';
import ShareModal from '../components/ShareModal.jsx';

export function useModelMetrics() {
  return useQuery({ queryKey: ['model'], queryFn: () => api('/system/model'), staleTime: 10 * 60_000 });
}

export default function Result() {
  const { id } = useParams();
  const { i18n } = useTranslation();
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [del, setDel] = useState(false);
  const [share, setShare] = useState(false);
  const q = useQuery({ queryKey: ['scan', id], queryFn: () => api(`/scans/${id}`, { headers: guestHeaders(id) }) });
  const model = useModelMetrics();

  const shareLink = useMutation({
    mutationFn: (on) => api(`/scans/${id}/share`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: async (res, on) => {
      qc.invalidateQueries({ queryKey: ['scan', id] });
      if (on) {
        const url = `${window.location.origin}/r/${res.token}`;
        try {
          await navigator.clipboard.writeText(url);
          toast.success('Read-only link copied.');
        } catch {
          toast.success(`Link ready: ${url}`);
        }
      } else toast.success('Link revoked. It no longer works.');
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: () => api(`/scans/${id}`, { method: 'DELETE', headers: guestHeaders(id) }),
    onSuccess: () => {
      toast.success('Scan deleted.');
      qc.invalidateQueries({ queryKey: ['scans'] });
      nav(user ? '/app/scans' : '/');
    },
    onError: (e) => toast.error(e.message),
  });

  if (q.isLoading)
    return (
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-[560px]" />
        <div className="space-y-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-32" />
          <Skeleton className="h-48" />
        </div>
      </main>
    );
  if (q.error) return <main className="mx-auto max-w-2xl px-4 py-16"><ErrorNote error={q.error} onRetry={q.refetch} /></main>;

  const { scan, consults, previous, access } = q.data;
  if (scan.status !== 'done') {
    nav(`/scan/${id}/analyzing`, { replace: true });
    return null;
  }
  const isOwner = access === 'owner';
  const shareActive = scan.share?.active;
  const lang = i18n.language;

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[3fr_2fr]">
      <div className="lg:sticky lg:top-20 lg:h-fit">
        <Viewer imageUrl={scan.image.url} heatmapUrl={scan.heatmap?.url} previous={previous} />
      </div>
      <div>
        <div className="mb-6 flex flex-wrap gap-2 print:hidden">
          <div className="inline-flex rounded-[6px] border border-line bg-surface p-0.5" role="group" aria-label="Report language">
            {[['en', 'EN'], ['ur', 'اردو']].map(([l, label]) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => i18n.changeLanguage(l)} className={`min-h-9 rounded-[4px] px-3 text-sm ${lang === l ? 'bg-ink text-white' : 'text-ink-2'}`}>
                {label}
              </button>
            ))}
          </div>
          <a href={`/scan/${id}/print`} target="_blank" rel="noreferrer" className="btn btn-secondary min-h-10" onClick={() => { const g = guestHeaders(id)['X-Guest-Token']; if (g) localStorage.setItem(`seenascan.print.${id}`, g); }}>
            <FilePdf size={18} /> Download PDF
          </a>
          {isOwner && (
            <button type="button" className="btn btn-primary min-h-10" onClick={() => setShare(true)}>
              <PaperPlaneTilt size={18} /> Share with a doctor
            </button>
          )}
          {isOwner && (
            <button type="button" className="btn btn-secondary min-h-10" onClick={() => shareLink.mutate(true)} disabled={shareLink.isPending}>
              {shareLink.isPending ? <Spinner /> : <Copy size={18} />} {shareActive ? 'Copy share link' : 'Create share link'}
            </button>
          )}
          {isOwner && shareActive && (
            <button type="button" className="btn btn-ghost min-h-10" onClick={() => shareLink.mutate(false)}>
              <LinkBreak size={18} /> Revoke link
            </button>
          )}
          {(isOwner || access === 'guest') && (
            <button type="button" className="btn btn-ghost min-h-10 text-risk-high" onClick={() => setDel(true)}>
              <Trash size={18} /> Delete
            </button>
          )}
        </div>
        {access === 'guest' && (
          <p className="mb-6 rounded-[10px] border border-line bg-surface p-4 text-sm text-ink-2">
            This result is not saved and will be deleted within 24 hours. <Link to="/signup">Create an account</Link> to keep your scans and share them with doctors.
          </p>
        )}
        <ReportBody
          scan={scan}
          consults={consults}
          metrics={model.data?.metrics}
          extra={
            <>
              {isOwner && consults.length > 0 && (
                <section>
                  <h3 className="text-[20px]">Shared with</h3>
                  <ul className="mt-2 divide-y divide-line">
                    {consults.map((c) => (
                      <li key={c._id} className="flex justify-between py-2 text-sm">
                        <span>Dr. {c.doctor?.user?.name}</span>
                        <span className="font-mono text-xs uppercase text-ink-3">{c.status}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <NearbyPreview level={scan.level} city={scan.patientSnapshot?.city} />
            </>
          }
        />
      </div>
      <ConfirmDialog open={del} danger title="Delete this scan?" body="The X-ray, heatmap and report are permanently removed. This cannot be undone." confirmLabel="Delete scan" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setDel(false)} />
      <ShareModal open={share} onClose={() => setShare(false)} scanId={id} />
    </main>
  );
}
