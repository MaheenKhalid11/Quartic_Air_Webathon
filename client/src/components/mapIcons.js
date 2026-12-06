import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const COLORS = { platform: '#1F5F4A', tb: '#B42318', chest: '#B7791F', hospital: '#16191C', clinic: '#4A5056', radiology: '#4A5056', you: '#2563A8' };

export function pinIcon(type = 'clinic', active = false) {
  const c = COLORS[type] || COLORS.clinic;
  const s = active ? 30 : 22;
  return L.divIcon({
    className: '',
    iconSize: [s, s],
    iconAnchor: [s / 2, s],
    html: `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 23s-8-7.2-8-13a8 8 0 1 1 16 0c0 5.8-8 13-8 13z" fill="${c}" stroke="#fff" stroke-width="${active ? 2.5 : 1.5}"/><circle cx="12" cy="10" r="3" fill="#fff"/></svg>`,
  });
}

export const youIcon = L.divIcon({
  className: '',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
  html: '<span style="display:block;width:16px;height:16px;border-radius:50%;background:#2563A8;border:3px solid #fff;box-shadow:0 0 0 1px #2563A8"></span>',
});
