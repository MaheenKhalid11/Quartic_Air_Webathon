const KEY = 'seenascan.location';

export function getSavedLocation() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveLocation(loc) {
  try {
    localStorage.setItem(KEY, JSON.stringify(loc));
  } catch {
    /* ignore */
  }
}

export function getBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, name: 'Your location' }),
      () => reject(new Error('Location permission was denied. Search for your city instead.')),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  });
}

export const directionsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
export const telUrl = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;
export const waUrl = (p) => `https://wa.me/${String(p).replace(/\D/g, '').replace(/^0/, '92')}`;
