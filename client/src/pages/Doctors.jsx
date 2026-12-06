import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MapContainer, Marker, Popup, TileLayer, Circle, useMap } from 'react-leaflet';
import { Crosshair, NavigationArrow, Phone, WhatsappLogo, PaperPlaneTilt } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { L, SPECIALTY } from '../lib/format.js';
import { directionsUrl, getBrowserLocation, getSavedLocation, saveLocation, telUrl, waUrl } from '../lib/location.js';
import { pinIcon, youIcon } from '../components/mapIcons.js';
import CitySearch from '../components/CitySearch.jsx';
import ShareModal from '../components/ShareModal.jsx';
import { EmptyState, Skeleton, Spinner } from '../components/ui.jsx';

const TYPES = [
  ['chest', 'Chest specialist'],
  ['tb', 'Tuberculosis centre'],
  ['hospital', 'Hospital'],
  ['clinic', 'Clinic'],
  ['radiology', 'Radiology'],
];
const TYPE_LABEL = Object.fromEntries(TYPES);

function FitBounds({ center, items, radius }) {
  const map = useMap();
  useEffect(() => {
    if (!center) return;
    const zoom = radius <= 2 ? 14 : radius <= 5 ? 13 : radius <= 10 ? 12 : 10;
    map.setView([center.lat, center.lng], zoom, { animate: true });
  }, [center?.lat, center?.lng, radius, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FlyTo({ item }) {
  const map = useMap();
  useEffect(() => {
    if (item) map.panTo([item.lat, item.lng], { animate: true });
  }, [item, map]);
  return null;
}

export default function Doctors() {
  const { i18n } = useTranslation();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [loc, setLoc] = useState(getSavedLocation);
  const [radius, setRadius] = useState(10);
  const [types, setTypes] = useState(() => (params.get('type') ? params.get('type').split(',') : []));
  const [platformOnly, setPlatformOnly] = useState(false);
  const [active, setActive] = useState(null);
  const [focus, setFocus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shareTo, setShareTo] = useState(null);
  const listRefs = useRef({});

  const latestScan = useQuery({
    queryKey: ['scans', 'latest'],
    queryFn: () => api('/scans?limit=1'),
    enabled: !!user && user.role === 'patient',
  });
  const scanId = latestScan.data?.items?.find((s) => s.status === 'done')?._id;

  const q = useQuery({
    queryKey: ['nearby', loc?.lat, loc?.lng, radius, types.join(','), platformOnly],
    queryFn: () => api(`/doctors/nearby?lat=${loc.lat}&lng=${loc.lng}&radius=${radius}${types.length ? `&type=${types.join(',')}` : ''}${platformOnly ? '&platformOnly=true' : ''}`),
    enabled: !!loc,
  });

  const items = useMemo(() => (q.data ? [...q.data.platform, ...q.data.facilities] : []), [q.data]);

  const useMine = async () => {
    setBusy(true);
    setErr('');
    try {
      const l = await getBrowserLocation();
      saveLocation(l);
      setLoc(l);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const select = (id, scroll) => {
    setActive(id);
    if (scroll) listRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="eyebrow">Find a doctor</p>
      <h1 className="mt-2 text-[40px]">Doctors and facilities near you</h1>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-start">
        <button type="button" className="btn btn-secondary shrink-0" onClick={useMine} disabled={busy}>
          {busy ? <Spinner /> : <Crosshair size={18} />} Use my location
        </button>
        <div className="flex-1">
          <CitySearch onSelect={(l) => { saveLocation(l); setLoc(l); }} />
        </div>
      </div>
      {err && <p className="mt-2 text-sm text-risk-high">{err}</p>}
      {loc && <p className="mt-2 text-sm text-ink-3">Showing results around <span className="text-ink">{loc.name?.split(',')[0] || 'the selected point'}</span></p>}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-line py-3">
        {TYPES.map(([v, l]) => {
          const on = types.includes(v);
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => setTypes((t) => (on ? t.filter((x) => x !== v) : [...t, v]))} className={`rounded-[6px] border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-white' : 'border-line bg-surface'}`}>
              {l}
            </button>
          );
        })}
        <label className="ms-2 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[#1F5F4A]" checked={platformOnly} onChange={(e) => setPlatformOnly(e.target.checked)} /> On SeenaScan only
        </label>
        <label className="ms-auto flex items-center gap-2 text-sm">
          Radius
          <select className="field min-h-9 w-auto py-1" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
            {[2, 5, 10, 25].map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </label>
      </div>

      {!loc ? (
        <div className="mt-8">
          <EmptyState title="Where are you?" body="Use your location or search for your city to see chest specialists, tuberculosis centres and hospitals nearby." />
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(340px,2fr)_3fr]">
          <div className="order-2 max-h-[640px] overflow-auto rounded-[10px] border border-line bg-surface lg:order-1">
            {q.isLoading && <div className="space-y-2 p-3">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20" />)}</div>}
            {q.error && <p className="p-4 text-sm text-risk-high">{q.error.message}</p>}
            {q.data?.osmError && <p className="border-b border-line p-3 text-sm text-risk-mid">The OpenStreetMap service did not respond, so only SeenaScan doctors are shown. Try again in a minute.</p>}
            {q.data && items.length === 0 && (
              <div className="p-6 text-center">
                <p className="text-ink-2">Nothing found within {radius} km.</p>
                {radius < 25 && <button type="button" className="btn btn-secondary mt-3" onClick={() => setRadius(radius < 5 ? 5 : radius < 10 ? 10 : 25)}>Widen the radius</button>}
              </div>
            )}
            <ul className="divide-y divide-line">
              {items.map((d) => (
                <li
                  key={d.id}
                  ref={(el) => (listRefs.current[d.id] = el)}
                  onMouseEnter={() => setActive(d.id)}
                  className={`p-4 ${active === d.id ? 'bg-[rgba(31,95,74,0.05)]' : ''}`}
                >
                  <button type="button" className="block w-full text-start" onClick={() => { select(d.id); setFocus(d); }}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium">{i18n.language === 'ur' && d.nameUr ? d.nameUr : d.name}</p>
                      <span className="shrink-0 font-mono text-sm text-ink-2">{d.distanceKm} km</span>
                    </div>
                    <p className="mt-0.5 text-sm text-ink-2">
                      {d.source === 'platform' && <span className="me-1.5 rounded-[4px] bg-accent px-1.5 py-0.5 text-xs text-white">On SeenaScan</span>}
                      {d.source === 'platform' ? `${L(SPECIALTY[d.specialty], i18n.language)} · ${d.clinicName}` : TYPE_LABEL[d.type]}
                      {d.fee != null && <span className="font-mono"> · PKR {d.fee}</span>}
                    </p>
                    {d.address && <p className="mt-0.5 text-sm text-ink-3">{d.address}</p>}
                    {d.availability && <p className="mt-0.5 text-xs text-ink-3">{d.availability}</p>}
                  </button>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={directionsUrl(d.lat, d.lng)} target="_blank" rel="noreferrer" className="btn btn-secondary min-h-9 px-3 text-sm">
                      <NavigationArrow size={16} /> Directions
                    </a>
                    {d.phone && (
                      <a href={telUrl(d.phone)} className="btn btn-secondary min-h-9 px-3 text-sm">
                        <Phone size={16} /> Call
                      </a>
                    )}
                    {d.source === 'platform' && d.whatsapp && (
                      <a href={waUrl(d.whatsapp)} target="_blank" rel="noreferrer" className="btn btn-secondary min-h-9 px-3 text-sm">
                        <WhatsappLogo size={16} /> WhatsApp
                      </a>
                    )}
                    {d.source === 'platform' && user?.role === 'patient' && scanId && d.acceptingShares && (
                      <button type="button" className="btn btn-primary min-h-9 px-3 text-sm" onClick={() => setShareTo(d)}>
                        <PaperPlaneTilt size={16} /> Send my report
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="order-1 h-[360px] overflow-hidden rounded-[10px] border border-line lg:order-2 lg:h-[640px]">
            <MapContainer center={[loc.lat, loc.lng]} zoom={12} className="h-full w-full">
              <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <FitBounds center={loc} items={items} radius={radius} />
              <FlyTo item={focus} />
              <Marker position={[loc.lat, loc.lng]} icon={youIcon} />
              <Circle center={[loc.lat, loc.lng]} radius={radius * 1000} pathOptions={{ color: '#1F5F4A', weight: 1, fillOpacity: 0.03 }} />
              {items.map((d) => (
                <Marker
                  key={d.id}
                  position={[d.lat, d.lng]}
                  icon={pinIcon(d.source === 'platform' ? 'platform' : d.type, active === d.id)}
                  zIndexOffset={active === d.id ? 1000 : d.source === 'platform' ? 500 : 0}
                  eventHandlers={{ click: () => select(d.id, true), mouseover: () => setActive(d.id) }}
                >
                  <Popup>
                    <strong>{d.name}</strong>
                    <br />
                    {d.source === 'platform' ? L(SPECIALTY[d.specialty], i18n.language) : TYPE_LABEL[d.type]} · {d.distanceKm} km
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </div>
      )}
      {shareTo && <ShareModal open={!!shareTo} onClose={() => setShareTo(null)} scanId={scanId} preselect={shareTo} />}
    </main>
  );
}
