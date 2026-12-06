import { useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Crosshair } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { pinIcon } from './mapIcons.js';
import CitySearch from './CitySearch.jsx';
import { Spinner } from './ui.jsx';

function ClickHandler({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Fly({ to }) {
  const map = useMap();
  if (to) map.flyTo([to.lat, to.lng], Math.max(map.getZoom(), 14), { duration: 0.4 });
  return null;
}

export default function LocationPicker({ value, onChange }) {
  const [busy, setBusy] = useState(false);
  const [flyTo, setFlyTo] = useState(null);
  const useMine = () => {
    if (!navigator.geolocation) return toast.error('Location is not available in this browser.');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const v = { lat: p.coords.latitude, lng: p.coords.longitude };
        onChange(v);
        setFlyTo(v);
        setBusy(false);
      },
      () => {
        toast.error('Could not get your location. Search for the city or click the map instead.');
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary" onClick={useMine} disabled={busy}>
          {busy ? <Spinner /> : <Crosshair size={18} />} Use my location
        </button>
        <div className="min-w-[240px] flex-1">
          <CitySearch onSelect={(v) => setFlyTo(v)} placeholder="Search an area, then click the map" />
        </div>
      </div>
      <div className="h-[300px] overflow-hidden rounded-[10px] border border-line">
        <MapContainer center={value ? [value.lat, value.lng] : [30.3753, 69.3451]} zoom={value ? 14 : 5} className="h-full w-full">
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <ClickHandler onPick={onChange} />
          {flyTo && <Fly to={flyTo} />}
          {value && <Marker position={[value.lat, value.lng]} icon={pinIcon('platform', true)} />}
        </MapContainer>
      </div>
      <p className="mt-2 font-mono text-xs text-ink-3">{value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : 'Click on the map to place your clinic.'}</p>
    </div>
  );
}
