import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { L, SPECIALTY } from '../lib/format.js';
import { Modal, Skeleton, Spinner } from './ui.jsx';

export default function ShareModal({ open, onClose, scanId, preselect }) {
  const { i18n } = useTranslation();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(preselect || null);
  const [message, setMessage] = useState('');
  const list = useQuery({ queryKey: ['doctor-search', q], queryFn: () => api(`/doctors/search?q=${encodeURIComponent(q)}`), enabled: open });
  const send = useMutation({
    mutationFn: () => api('/consults', { method: 'POST', body: { scanId, doctorId: picked.doctorId, message } }),
    onSuccess: () => {
      toast.success(`Report sent to ${picked.name}.`);
      qc.invalidateQueries({ queryKey: ['scan', scanId] });
      qc.invalidateQueries({ queryKey: ['consults'] });
      setPicked(null);
      setMessage('');
      onClose();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Modal open={open} onClose={onClose} title="Share with a doctor">
      {!picked ? (
        <>
          <label htmlFor="docq" className="text-sm font-medium">Search by name, specialty or city</label>
          <input id="docq" className="field mt-1.5" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Lahore, pulmonologist" />
          <ul className="mt-4 max-h-[340px] divide-y divide-line overflow-auto">
            {list.isLoading && [1, 2, 3].map((i) => <li key={i} className="py-2"><Skeleton className="h-12" /></li>)}
            {list.data?.doctors?.length === 0 && <li className="py-6 text-sm text-ink-3">No doctors match. Try another city or specialty.</li>}
            {list.data?.doctors?.map((d) => (
              <li key={d.id}>
                <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-start hover:bg-paper" onClick={() => setPicked(d)}>
                  <span>
                    <span className="block font-medium">{d.name}</span>
                    <span className="block text-sm text-ink-2">{L(SPECIALTY[d.specialty], i18n.language)} · {d.clinicName} · {d.city}</span>
                    {d.availability && <span className="block text-xs text-ink-3">{d.availability}</span>}
                  </span>
                  {d.fee != null && <span className="shrink-0 font-mono text-sm text-ink-2">PKR {d.fee}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="space-y-4">
          <div className="rounded-[10px] border border-line p-4">
            <p className="font-medium">{picked.name}</p>
            <p className="text-sm text-ink-2">{L(SPECIALTY[picked.specialty], i18n.language)} · {picked.clinicName}</p>
            <button type="button" className="mt-2 text-sm text-accent" onClick={() => setPicked(null)}>Choose someone else</button>
          </div>
          <div>
            <label htmlFor="msg" className="text-sm font-medium">Message (optional)</label>
            <textarea id="msg" rows={4} className="field mt-1.5" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Anything the doctor should know." />
          </div>
          <p className="text-sm text-ink-3">The doctor will see the X-ray, the report, the patient’s age, sex, city and symptoms. Your email and phone are not shared.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={send.isPending} onClick={() => send.mutate()}>
              {send.isPending && <Spinner />} Send report
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
