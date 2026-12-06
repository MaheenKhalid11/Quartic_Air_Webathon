import { Router } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { env } from '../config/env.js';
import { DoctorProfile, FacilityCache } from '../models/index.js';
import { asyncH, requireAuth, requireRole } from '../middleware/auth.js';
import { notFound } from '../utils/AppError.js';

const router = Router();
const OVERPASS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function classify(tags) {
  const text = Object.values(tags).join(' ').toLowerCase();
  const spec = (tags['healthcare:speciality'] || '').toLowerCase();
  if (/tuberculosis|\btb\b|t\.b\./.test(text) || spec.includes('tuberculosis')) return 'tb';
  if (/pulmon|chest|respirat|lung/.test(text) || spec.includes('pulmonology')) return 'chest';
  if (/radiolog|x-ray|xray|imaging|diagnostic/.test(text) || spec.includes('radiology') || tags.healthcare === 'laboratory') return 'radiology';
  if (tags.amenity === 'hospital' || tags.healthcare === 'hospital') return 'hospital';
  return 'clinic';
}

async function fetchFacilities(lat, lng, radiusKm) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${radiusKm}`;
  const cached = await FacilityCache.findOne({ key }).lean();
  if (cached) return cached.results;

  const r = Math.round(radiusKm * 1000);
  const query = `[out:json][timeout:20];(
    nwr["amenity"~"^(hospital|clinic|doctors)$"](around:${r},${lat},${lng});
    nwr["healthcare"~"^(hospital|clinic|doctor|centre|laboratory)$"](around:${r},${lat},${lng});
  );out center tags 300;`;
  let data = null;
  for (const url of OVERPASS) {
    try {
      const res = await axios.post(url, `data=${encodeURIComponent(query)}`, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': env.NOMINATIM_USER_AGENT, Accept: 'application/json' },
        timeout: 25_000,
      });
      // Some mirrors answer 200 with an HTML error page; only accept real JSON results.
      if (!Array.isArray(res.data?.elements)) throw new Error('invalid response');
      data = res.data;
      break;
    } catch (err) {
      console.warn('Overpass failed:', url, err.message);
    }
  }
  if (!data) return null;

  const seen = new Set();
  const results = [];
  for (const el of data.elements || []) {
    const t = el.tags || {};
    const name = t.name || t['name:en'];
    if (!name) continue;
    const plat = el.lat ?? el.center?.lat;
    const plng = el.lon ?? el.center?.lon;
    if (plat == null || plng == null) continue;
    const dedupe = `${name.toLowerCase()}|${plat.toFixed(3)}|${plng.toFixed(3)}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const address = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'] || t['addr:district'], t['addr:city']].filter(Boolean).join(', ');
    results.push({
      id: `osm-${el.type}-${el.id}`,
      source: 'osm',
      name,
      nameUr: t['name:ur'] || null,
      type: classify(t),
      lat: plat,
      lng: plng,
      address: address || t['addr:full'] || null,
      phone: t.phone || t['contact:phone'] || null,
      website: t.website || t['contact:website'] || null,
      speciality: t['healthcare:speciality'] || null,
    });
  }
  await FacilityCache.updateOne({ key }, { $set: { results, fetchedAt: new Date() } }, { upsert: true });
  return results;
}

function platformDoctorView(d, lat, lng) {
  const [dlng, dlat] = d.location.coordinates;
  return {
    id: `doc-${d._id}`,
    doctorId: d._id,
    source: 'platform',
    name: d.user?.name ? `Dr. ${d.user.name.replace(/^dr\.?\s*/i, '')}` : 'Doctor',
    type: d.specialty === 'pulmonologist' ? 'chest' : d.specialty === 'radiologist' ? 'radiology' : 'clinic',
    specialty: d.specialty,
    clinicName: d.clinicName,
    address: d.clinicAddress,
    city: d.city,
    lat: dlat,
    lng: dlng,
    phone: d.phone || null,
    whatsapp: d.whatsapp || null,
    fee: d.fee ?? null,
    availability: d.availability,
    acceptingShares: d.acceptingShares,
    distanceKm: lat != null ? Math.round(distanceKm(lat, lng, dlat, dlng) * 10) / 10 : null,
  };
}

router.get('/nearby', asyncH(async (req, res) => {
  const q = z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      radius: z.coerce.number().refine((v) => [2, 5, 10, 25].includes(v)).default(10),
      type: z.string().optional(),
      platformOnly: z.enum(['true', 'false']).optional(),
    })
    .parse(req.query);
  const types = q.type ? q.type.split(',').filter(Boolean) : [];

  const platform = await DoctorProfile.aggregate([
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [q.lng, q.lat] },
        distanceField: 'dist',
        maxDistance: Math.max(q.radius, 25) * 1000 * 4,
        query: { status: 'approved' },
        spherical: true,
      },
    },
    { $limit: 50 },
    { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'user', pipeline: [{ $project: { name: 1 } }] } },
    { $unwind: '$user' },
  ]);
  let platformItems = platform.map((d) => platformDoctorView(d, q.lat, q.lng)).filter((d) => d.distanceKm <= q.radius || q.platformOnly === 'true');

  let osm = [];
  let osmError = false;
  if (q.platformOnly !== 'true') {
    const fetched = await fetchFacilities(q.lat, q.lng, q.radius);
    if (fetched === null) osmError = true;
    osm = (fetched || []).map((f) => ({ ...f, distanceKm: Math.round(distanceKm(q.lat, q.lng, f.lat, f.lng) * 10) / 10 }));
  }

  if (types.length) {
    platformItems = platformItems.filter((d) => types.includes(d.type) || (types.includes('chest') && d.specialty === 'pulmonologist'));
    osm = osm.filter((f) => types.includes(f.type));
  }
  const priority = { tb: 0, chest: 1, radiology: 2, hospital: 3, clinic: 4 };
  osm.sort((a, b) => a.distanceKm - b.distanceKm || priority[a.type] - priority[b.type]);
  platformItems.sort((a, b) => a.distanceKm - b.distanceKm);

  res.json({ center: { lat: q.lat, lng: q.lng }, radius: q.radius, platform: platformItems, facilities: osm.slice(0, 150), osmError });
}));

router.get('/search', asyncH(async (req, res) => {
  const q = z.object({ q: z.string().optional(), city: z.string().optional(), specialty: z.string().optional() }).parse(req.query);
  const filter = { status: 'approved', acceptingShares: true };
  if (q.city) filter.city = new RegExp(q.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (q.specialty) filter.specialty = q.specialty;
  let docs = await DoctorProfile.find(filter).populate('user', 'name').limit(100).lean();
  if (q.q) {
    const re = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    docs = docs.filter((d) => re.test(d.user?.name || '') || re.test(d.clinicName || '') || re.test(d.city || '') || re.test(d.specialty || ''));
  }
  res.json({ doctors: docs.map((d) => platformDoctorView(d)) });
}));

// Doctor edits their own profile.
export const doctorSelf = Router();
doctorSelf.patch('/profile', requireAuth, requireRole('doctor'), asyncH(async (req, res) => {
  const d = z
    .object({
      clinicName: z.string().trim().min(2).optional(),
      clinicAddress: z.string().trim().min(3).optional(),
      city: z.string().trim().optional(),
      fee: z.number().min(0).nullable().optional(),
      phone: z.string().trim().optional(),
      whatsapp: z.string().trim().optional(),
      availability: z.string().trim().max(200).optional(),
      acceptingShares: z.boolean().optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
    })
    .parse(req.body);
  const dp = await DoctorProfile.findOne({ user: req.user._id });
  if (!dp) throw notFound('Doctor profile not found.');
  const { lat, lng, ...rest } = d;
  Object.assign(dp, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)));
  if (lat != null && lng != null) dp.location = { type: 'Point', coordinates: [lng, lat] };
  await dp.save();
  res.json({ doctorProfile: dp });
}));

// Nominatim proxy: cached, max ~1 req/s.
const geoCache = new Map();
let lastGeo = 0;
export const geocode = Router();
geocode.get('/', asyncH(async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(2).max(120) }).parse(req.query);
  const key = q.toLowerCase();
  if (geoCache.has(key)) return res.json({ results: geoCache.get(key) });
  const wait = Math.max(0, lastGeo + 1100 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  lastGeo = Date.now();
  const r = await axios.get('https://nominatim.openstreetmap.org/search', {
    params: { q, format: 'jsonv2', countrycodes: 'pk', limit: 5, addressdetails: 0 },
    headers: { 'User-Agent': env.NOMINATIM_USER_AGENT, 'Accept-Language': 'en' },
    timeout: 10_000,
  });
  const results = (r.data || []).map((p) => ({ name: p.display_name, lat: Number(p.lat), lng: Number(p.lon) }));
  geoCache.set(key, results);
  res.json({ results });
}));

export default router;
