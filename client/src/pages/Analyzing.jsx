import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle, Circle, WarningCircle } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { guestHeaders } from '../lib/format.js';
import { Spinner } from '../components/ui.jsx';

const STAGES = [
  { key: 'upload', label: 'Uploading image', status: 'uploaded' },
  { key: 'quality', label: 'Checking image quality', status: 'quality' },
  { key: 'findings', label: 'Reading chest findings (18-finding model)', status: 'findings' },
  { key: 'tb', label: 'Estimating tuberculosis likelihood', status: 'tb' },
  { key: 'heatmap', label: 'Generating heatmap', status: 'heatmap' },
  { key: 'report', label: 'Writing your report', status: 'report' },
];
const ORDER = ['uploaded', 'quality', 'findings', 'tb', 'heatmap', 'report', 'done'];

export default function Analyzing() {
  const { id } = useParams();
  const nav = useNavigate();
  const [started] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const preview = sessionStorage.getItem(`seenascan.preview.${id}`);

  const { data, error } = useQuery({
    queryKey: ['scan-status', id],
    queryFn: () => api(`/scans/${id}/status`, { headers: guestHeaders(id) }),
    refetchInterval: (q) => (['done', 'failed'].includes(q.state.data?.status) ? false : 800),
  });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (data?.status === 'done') {
      const t = setTimeout(() => nav(`/scan/${id}`, { replace: true }), 600);
      return () => clearTimeout(t);
    }
  }, [data?.status, id, nav]);

  const status = data?.status || 'uploaded';
  const failed = status === 'failed';
  const failedStage = data?.error?.stage;
  const idx = ORDER.indexOf(status);
  // "quality" status covers the upload to Cloudinary, so upload is done when imageUrl appears.
  const stageState = (st, i) => {
    if (failed) {
      const fi = STAGES.findIndex((x) => x.key === failedStage);
      if (i < fi) return 'done';
      if (i === fi) return 'failed';
      return 'pending';
    }
    if (status === 'done') return 'done';
    if (st.key === 'upload') return data?.image?.url ? 'done' : 'active';
    if (st.key === 'quality') return idx > 1 ? 'done' : data?.image?.url ? 'active' : 'pending';
    const si = ORDER.indexOf(st.status);
    if (idx > si) return 'done';
    if (idx === si) return 'active';
    return 'pending';
  };

  const img = data?.image?.url || preview;

  return (
    <main className="bg-lightbox text-[#D7DBDE]">
      <div className="mx-auto grid min-h-[calc(100dvh-64px)] max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex items-center justify-center rounded-[10px] bg-lightbox-2 p-4">
          {img ? (
            <div className="relative">
              <img src={img} alt="Uploaded X-ray being analysed" className="max-h-[70vh] max-w-full object-contain" />
              {!failed && status !== 'done' && <div className="pointer-events-none absolute inset-x-0 h-0.5 animate-[scan_2.4s_ease-in-out_infinite] bg-[rgba(111,181,154,0.7)] motion-reduce:hidden" />}
            </div>
          ) : (
            <Spinner size={28} />
          )}
        </div>
        <div className="flex flex-col justify-center">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-[#8A9096]">Analysis</p>
          <h1 className="mt-2 text-[32px] text-white">{failed ? 'The analysis stopped' : status === 'done' ? 'Done' : 'Analysing the X-ray'}</h1>
          <p className="mt-1 font-mono text-sm text-[#8A9096]">{((now - started) / 1000).toFixed(1)} s</p>
          <ol className="mt-8 space-y-0">
            {STAGES.map((st, i) => {
              const state = stageState(st, i);
              const ms = data?.stageTimings?.[st.key];
              return (
                <li key={st.key} className="flex items-start gap-3 border-s border-[#2A3136] pb-5 ps-5 last:pb-0" style={{ borderColor: state === 'done' ? '#6FB59A' : undefined }}>
                  <span className="-ms-[31px] mt-0.5 bg-lightbox">
                    {state === 'done' ? (
                      <CheckCircle size={22} weight="fill" className="text-[#6FB59A]" />
                    ) : state === 'failed' ? (
                      <WarningCircle size={22} weight="fill" className="text-[#E5604F]" />
                    ) : state === 'active' ? (
                      <span className="inline-flex h-[22px] w-[22px] items-center justify-center text-white"><Spinner size={18} /></span>
                    ) : (
                      <Circle size={22} className="text-[#3A4248]" />
                    )}
                  </span>
                  <div className="flex-1">
                    <p className={state === 'pending' ? 'text-[#6B7378]' : 'text-white'}>{st.label}</p>
                    {state === 'done' && ms != null && <p className="font-mono text-xs text-[#8A9096]">{ms} ms</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {(failed || error) && (
            <div className="mt-8 rounded-[10px] border border-[#5A2A24] bg-[#1F1513] p-5" role="alert">
              <p className="font-medium text-white">{failedStage === 'quality' ? 'This image could not be analysed' : 'Something went wrong'}</p>
              <p className="mt-2 text-sm text-[#D7DBDE]">{data?.error?.message || error?.message}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {failedStage !== 'quality' && (
                  <button type="button" className="btn bg-[#F5F3EE] text-ink" onClick={() => nav('/scan/new')}>Try again</button>
                )}
                <Link to="/scan/new" className="btn border border-[#3A4248] text-white no-underline" onClick={() => sessionStorage.setItem('seenascan.wizard', JSON.stringify({ ...JSON.parse(sessionStorage.getItem('seenascan.wizard') || '{}'), step: 1 }))}>
                  Upload a different image
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
      <style>{`@keyframes scan { 0% { top: 0% } 50% { top: calc(100% - 2px) } 100% { top: 0% } }`}</style>
    </main>
  );
}
