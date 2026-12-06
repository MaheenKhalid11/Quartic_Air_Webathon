import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Crosshair, NavigationArrow } from '@phosphor-icons/react';
import { api } from '../lib/api.js';
import { getBrowserLocation, getSavedLocation, saveLocation, directionsUrl } from '../lib/location.js';
import { L, SPECIALTY } from '../lib/format.js';
import { Skeleton, Spinner } from './ui.jsx';

export default function NearbyPreview({ level, city }) {
  const { i18n } = useTranslation();
  const [loc, setLoc] = useState(getSavedLocation);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const types = level === 'high' ? 'chest,tb' : '';

  useEffect(() => {
    if (loc || !city) return;
    api(`/geocode?q=${encodeURIComponent(city)}`)
      .then(({ results }) => results[0] && setLoc({ ...results[0], name: city }))
      .catch(() => null);
  }, [city, loc]);

  const q = useQuery({
    queryKey: ['nearby-preview', loc?.lat, loc?.lng, types],
    queryFn: () => api(`/doctors/nearby?lat=${loc.lat}&lng=${loc.lng}&radius=25${types ? `&type=${types}` : ''}`),
    enabled: !!loc,
    staleTime: 5 * 60_000,
  });

  const items = q.data ? [...q.data.platform, ...q.data.facilities].slice(0, 3) : [];
  const mapLink = `/doctors${level === 'high' ? '?type=chest,tb' : ''}`;

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="text-[20px]">{i18n.language === 'ur' ? 'آپ کے قریب ڈاکٹر' : 'Doctors near you'}</h3>
        <Link to={mapLink} className="text-sm">{i18n.language === 'ur' ? 'نقشے پر سب دیکھیں' : 'See all on map'}</Link>
      </div>
      {!loc ? (
        <div className="mt-3">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const l = await getBrowserLocation();
                saveLocation(l);
                setLoc(l);
              } catch (e) {
                setErr(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Spinner /> : <Crosshair size={18} />} Use my location
          </button>
          {err && <p className="mt-2 text-sm text-ink-3">{err} <Link to={mapLink}>Search by city</Link></p>}
        </div>
      ) : q.isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {items.length === 0 && <li className="py-3 text-sm text-ink-3">Nothing found nearby. <Link to={mapLink}>Widen the search on the map</Link>.</li>}
          {items.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{d.name}</p>
                <p className="text-sm text-ink-2">
                  {d.source === 'platform' ? <span className="me-1 rounded-[4px] bg-accent px-1.5 py-0.5 text-xs text-white">On SeenaScan</span> : null}
                  {d.source === 'platform' ? L(SPECIALTY[d.specialty], i18n.language) : d.type} · <span className="font-mono">{d.distanceKm} km</span>
                </p>
              </div>
              <a href={directionsUrl(d.lat, d.lng)} target="_blank" rel="noreferrer" className="btn btn-ghost min-h-9 shrink-0 px-2" aria-label={`Directions to ${d.name}`}>
                <NavigationArrow size={18} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
