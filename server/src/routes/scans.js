import { Router } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Consult, DoctorProfile, Profile, Scan } from '../models/index.js';
import { asyncH, optionalAuth, requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { runAnalysis } from '../services/analysis.js';
import { background } from '../utils/background.js';
import { destroyMany } from '../services/cloudinary.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(badRequest('Only JPG, PNG or WEBP images are accepted.', 'UPLOAD'));
  },
});
const scanLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const flag = z.object({ present: z.boolean().default(false) }).default({ present: false });
const detailsSchema = z.object({
  profileId: z.string().optional().nullable(),
  patient: z.object({
    name: z.string().trim().min(1, 'Enter the patient name'),
    age: z.coerce.number().int().min(1).max(110),
    sex: z.enum(['male', 'female', 'other']),
    city: z.string().trim().optional().default(''),
    weightKg: z.coerce.number().min(1).max(400).optional().nullable(),
  }),
  symptoms: z
    .object({
      cough: z.object({ present: z.boolean().default(false), duration: z.enum(['', '<2w', '2-4w', '>4w']).default('') }).default({ present: false, duration: '' }),
      fever: flag,
      nightSweats: flag,
      weightLoss: flag,
      hemoptysis: flag,
      chestPain: flag,
      breathlessness: flag,
      fatigue: flag,
    })
    .default({}),
  riskFactors: z
    .object({
      tbContact: z.boolean().default(false),
      previousTb: z.boolean().default(false),
      diabetes: z.boolean().default(false),
      smoker: z.boolean().default(false),
      immunocompromised: z.boolean().default(false),
    })
    .default({}),
  note: z.string().max(1000).optional().default(''),
  consent: z.literal(true, { message: 'Please confirm you understand this is a screening suggestion.' }),
  consentResearch: z.boolean().optional().default(false),
  isSample: z.boolean().optional().default(false),
});

// Access: owner, guest token, or doctor with a consult on it.
async function loadScanFor(req, { allowDoctor = false } = {}) {
  const scan = await Scan.findById(req.params.id).select('+guestTokenHash');
  if (!scan) throw notFound('Scan not found.');
  if (req.user && scan.owner && String(scan.owner) === String(req.user._id)) return { scan, access: 'owner' };
  const guest = req.headers['x-guest-token'];
  if (!scan.owner && guest && scan.guestTokenHash === sha(String(guest))) return { scan, access: 'guest' };
  if (allowDoctor && req.user?.role === 'doctor') {
    const dp = await DoctorProfile.findOne({ user: req.user._id }).select('_id');
    if (dp && (await Consult.exists({ scan: scan._id, doctor: dp._id }))) return { scan, access: 'doctor' };
  }
  if (req.user?.role === 'admin') return { scan, access: 'admin' };
  throw forbidden('You do not have access to this scan.');
}

export function publicScan(scan, { hidePrivate = false } = {}) {
  const s = scan.toObject ? scan.toObject() : { ...scan };
  delete s.guestTokenHash;
  delete s.__v;
  if (hidePrivate) {
    delete s.owner;
    delete s.note;
    s.share = { active: s.share?.active };
  }
  return s;
}

router.post('/', scanLimiter, optionalAuth, upload.single('image'), asyncH(async (req, res) => {
  if (!req.file) throw badRequest('Please attach an X-ray image.', 'UPLOAD');
  let raw;
  try {
    raw = JSON.parse(req.body.details || '{}');
  } catch {
    throw badRequest('Details are not valid JSON.');
  }
  const d = detailsSchema.parse(raw);

  const doc = {
    patientSnapshot: d.patient,
    symptoms: d.symptoms,
    riskFactors: d.riskFactors,
    note: d.note,
    consentResearch: d.consentResearch,
    isSample: d.isSample,
    status: 'uploaded',
  };
  let guestToken = null;
  if (req.user) {
    doc.owner = req.user._id;
    let profile = d.profileId ? await Profile.findOne({ _id: d.profileId, owner: req.user._id }) : null;
    if (!profile) {
      profile = await Profile.findOne({ owner: req.user._id, relation: 'self' });
      if (!profile || profile.name.toLowerCase() !== d.patient.name.toLowerCase()) {
        profile = await Profile.findOne({ owner: req.user._id, name: new RegExp(`^${d.patient.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
      }
      if (!profile) profile = await Profile.create({ owner: req.user._id, name: d.patient.name, relation: 'other', age: d.patient.age, sex: d.patient.sex, city: d.patient.city });
    }
    profile.age = d.patient.age;
    profile.sex = d.patient.sex;
    if (d.patient.city) profile.city = d.patient.city;
    if (d.patient.weightKg) profile.weightKg = d.patient.weightKg;
    await profile.save();
    doc.profile = profile._id;
  } else {
    guestToken = crypto.randomBytes(24).toString('base64url');
    doc.guestTokenHash = sha(guestToken);
    doc.guestExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  const scan = await Scan.create(doc);
  res.status(201).json({ id: scan._id, guestToken });
  background(() => runAnalysis(scan._id, req.file));
}));

router.get('/', requireAuth, asyncH(async (req, res) => {
  const q = z
    .object({
      profile: z.string().optional(),
      level: z.enum(['low', 'moderate', 'high']).optional(),
      from: z.string().optional(),
      to: z.string().optional(),
      q: z.string().optional(),
      sort: z.enum(['new', 'old', 'tb']).optional().default('new'),
      page: z.coerce.number().int().min(1).optional().default(1),
      limit: z.coerce.number().int().min(1).max(100).optional().default(50),
    })
    .parse(req.query);
  const filter = { owner: req.user._id };
  if (q.profile) filter.profile = q.profile;
  if (q.level) filter.level = q.level;
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = new Date(q.from);
    if (q.to) filter.createdAt.$lte = new Date(new Date(q.to).getTime() + 86_399_999);
  }
  if (q.q) filter['patientSnapshot.name'] = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const sort = q.sort === 'old' ? { createdAt: 1 } : q.sort === 'tb' ? { 'tb.score': -1 } : { createdAt: -1 };
  const [items, total] = await Promise.all([
    Scan.find(filter)
      .sort(sort)
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .select('patientSnapshot profile image heatmap status level tb combinedScore createdAt error')
      .lean(),
    Scan.countDocuments(filter),
  ]);
  const reviewed = await Consult.find({ scan: { $in: items.map((i) => i._id) }, status: 'responded' }).distinct('scan');
  const set = new Set(reviewed.map(String));
  res.json({ items: items.map((i) => ({ ...i, doctorReviewed: set.has(String(i._id)) })), total, page: q.page });
}));

router.post('/bulk-delete', requireAuth, asyncH(async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string()).min(1).max(100) }).parse(req.body);
  const scans = await Scan.find({ _id: { $in: ids }, owner: req.user._id }).lean();
  await destroyMany(scans.flatMap((s) => [s.image?.publicId, s.heatmap?.publicId]));
  await Consult.deleteMany({ scan: { $in: scans.map((s) => s._id) } });
  await Scan.deleteMany({ _id: { $in: scans.map((s) => s._id) } });
  res.json({ deleted: scans.length });
}));

router.get('/:id/status', optionalAuth, asyncH(async (req, res) => {
  const { scan } = await loadScanFor(req, { allowDoctor: true });
  res.json({ id: scan._id, status: scan.status, stageTimings: scan.stageTimings, error: scan.error, quality: scan.quality, image: scan.image });
}));

router.get('/:id', optionalAuth, asyncH(async (req, res) => {
  const { scan, access } = await loadScanFor(req, { allowDoctor: true });
  const consults = await Consult.find({ scan: scan._id })
    .populate({ path: 'doctor', select: 'specialty clinicName city status user', populate: { path: 'user', select: 'name' } })
    .sort({ createdAt: -1 })
    .lean();
  let previous = null;
  if (scan.profile && scan.owner) {
    previous = await Scan.findOne({ profile: scan.profile, status: 'done', createdAt: { $lt: scan.createdAt } })
      .sort({ createdAt: -1 })
      .select('image heatmap createdAt level tb')
      .lean();
  }
  res.json({ scan: publicScan(scan, { hidePrivate: access === 'doctor' }), access, consults, previous });
}));

router.delete('/:id', optionalAuth, asyncH(async (req, res) => {
  const { scan, access } = await loadScanFor(req);
  if (access !== 'owner' && access !== 'guest') throw forbidden();
  await destroyMany([scan.image?.publicId, scan.heatmap?.publicId]);
  await Consult.deleteMany({ scan: scan._id });
  await scan.deleteOne();
  res.json({ ok: true });
}));

router.post('/:id/share', requireAuth, asyncH(async (req, res) => {
  const { scan, access } = await loadScanFor(req);
  if (access !== 'owner') throw forbidden();
  if (scan.status !== 'done') throw badRequest('Only finished reports can be shared.');
  if (!scan.share?.token) scan.share = { token: crypto.randomBytes(24).toString('base64url'), active: true, createdAt: new Date() };
  else scan.share.active = true;
  await scan.save();
  res.json({ token: scan.share.token, active: true });
}));

router.delete('/:id/share', requireAuth, asyncH(async (req, res) => {
  const { scan, access } = await loadScanFor(req);
  if (access !== 'owner') throw forbidden();
  if (scan.share) scan.share.active = false;
  await scan.save();
  res.json({ active: false });
}));

export default router;
