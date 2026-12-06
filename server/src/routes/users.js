import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Consult, DoctorProfile, Notification, Profile, Scan, User } from '../models/index.js';
import { asyncH, requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../utils/AppError.js';
import { destroyMany } from '../services/cloudinary.js';
import { phoneSchema } from './auth.js';

const router = Router();
router.use(requireAuth);

router.patch('/me', asyncH(async (req, res) => {
  const data = z
    .object({ name: z.string().trim().min(2).optional(), phone: phoneSchema, city: z.string().trim().optional(), language: z.enum(['en', 'ur']).optional() })
    .parse(req.body);
  Object.assign(req.user, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)));
  await req.user.save();
  res.json({ user: req.user });
}));

router.patch('/me/password', asyncH(async (req, res) => {
  const { currentPassword, newPassword } = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8, 'New password must be at least 8 characters') }).parse(req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw badRequest('Current password is incorrect.');
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ ok: true });
}));

router.delete('/me', asyncH(async (req, res) => {
  const uid = req.user._id;
  const scans = await Scan.find({ owner: uid }).select('image.publicId heatmap.publicId').lean();
  await destroyMany(scans.flatMap((s) => [s.image?.publicId, s.heatmap?.publicId]));
  const scanIds = scans.map((s) => s._id);
  const doctor = await DoctorProfile.findOne({ user: uid });
  await Promise.all([
    Scan.deleteMany({ owner: uid }),
    Consult.deleteMany({ $or: [{ patient: uid }, { scan: { $in: scanIds } }, ...(doctor ? [{ doctor: doctor._id }] : [])] }),
    Profile.deleteMany({ owner: uid }),
    Notification.deleteMany({ user: uid }),
    doctor ? doctor.deleteOne() : null,
  ]);
  await User.deleteOne({ _id: uid });
  res.json({ ok: true });
}));

// Profiles
const profileSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  relation: z.enum(['self', 'parent', 'child', 'spouse', 'sibling', 'other']).default('other'),
  age: z.coerce.number().int().min(1).max(110).optional(),
  sex: z.enum(['male', 'female', 'other']).optional(),
  city: z.string().trim().optional(),
  weightKg: z.coerce.number().min(1).max(400).optional().nullable(),
});

export const profiles = Router();
profiles.use(requireAuth);
profiles.get('/', asyncH(async (req, res) => {
  const list = await Profile.find({ owner: req.user._id }).sort({ relation: 1, createdAt: 1 }).lean();
  const counts = await Scan.aggregate([{ $match: { owner: req.user._id, status: 'done' } }, { $group: { _id: '$profile', n: { $sum: 1 }, last: { $max: '$createdAt' } } }]);
  const byId = Object.fromEntries(counts.map((c) => [String(c._id), c]));
  res.json({ profiles: list.map((p) => ({ ...p, scanCount: byId[p._id]?.n || 0, lastScanAt: byId[p._id]?.last || null })) });
}));
profiles.post('/', asyncH(async (req, res) => {
  const p = await Profile.create({ ...profileSchema.parse(req.body), owner: req.user._id });
  res.status(201).json({ profile: p });
}));
profiles.get('/:id', asyncH(async (req, res) => {
  const p = await Profile.findOne({ _id: req.params.id, owner: req.user._id }).lean();
  if (!p) throw notFound('Profile not found.');
  res.json({ profile: p });
}));
profiles.patch('/:id', asyncH(async (req, res) => {
  const p = await Profile.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, profileSchema.partial().parse(req.body), { returnDocument: 'after' });
  if (!p) throw notFound('Profile not found.');
  res.json({ profile: p });
}));
profiles.delete('/:id', asyncH(async (req, res) => {
  const p = await Profile.findOne({ _id: req.params.id, owner: req.user._id });
  if (!p) throw notFound('Profile not found.');
  if (p.relation === 'self') throw badRequest('Your own profile cannot be deleted.');
  await Scan.updateMany({ profile: p._id }, { $set: { profile: null } });
  await p.deleteOne();
  res.json({ ok: true });
}));

export default router;
