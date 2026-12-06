import { useState } from 'react';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { Spinner } from './ui.jsx';

export default function CitySearch({ onSelect, placeholder = 'Search a city or area in Pakistan' }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const search = async (e) => {
    e?.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true);
    setErr('');
    try {
      const { results } = await api(`/geocode?q=${encodeURIComponent(q.trim())}`);
      setResults(results);
      if (!results.length) setErr('No places found. Try a different spelling.');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative">
      <div className="flex gap-2">
        <label htmlFor="city-search" className="sr-only">
          {placeholder}
        </label>
        <input
          id="city-search"
          className="field"
          value={q}
          placeholder={placeholder}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && search(e)}
        />
        <button type="button" className="btn btn-secondary px-3" onClick={search} disabled={busy} aria-label="Search">
          {busy ? <Spinner /> : <MagnifyingGlass size={18} />}
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-risk-high">{err}</p>}
      {results.length > 0 && (
        <ul className="absolute z-[1000] mt-1 w-full rounded-[6px] border border-line bg-surface">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button
                type="button"
                className="block w-full px-3 py-2 text-start text-sm hover:bg-paper"
                onClick={() => {
                  onSelect({ lat: r.lat, lng: r.lng, name: r.name });
                  setQ(r.name.split(',')[0]);
                  setResults([]);
                }}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
