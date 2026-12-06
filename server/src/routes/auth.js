import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { DoctorProfile, Profile, User } from '../models/index.js';
import { asyncH, requireAuth, signToken } from '../middleware/auth.js';
import { AppError, badRequest, unauthorized } from '../utils/AppError.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });

export const phoneSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))
  .refine((v) => !v || /^(\+92|0)3\d{2}[- ]?\d{7}$/.test(v.replace(/\s/g, '')), 'Use a Pakistan mobile number, e.g. +92 300 1234567');

const base = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: phoneSchema,
  city: z.string().trim().optional().default(''),
  language: z.enum(['en', 'ur']).optional(),
});

const doctorSchema = base.extend({
  pmdcNumber: z.string().trim().min(3, 'Enter your PMDC registration number'),
  specialty: z.enum(['pulmonologist', 'radiologist', 'general', 'infectious', 'other']),
  clinicName: z.string().trim().min(2, 'Enter the clinic name'),
  clinicAddress: z.string().trim().min(3, 'Enter the clinic address'),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  fee: z.coerce.number().min(0).optional(),
  whatsapp: z.string().trim().optional().default(''),
});

async function withDoctor(user) {
  const out = user.toJSON();
  if (user.role === 'doctor') out.doctorProfile = await DoctorProfile.findOne({ user: user._id }).lean();
  return out;
}

async function createUser(data, role) {
  if (await User.exists({ email: data.email })) throw badRequest('An account with this email already exists.', 'EMAIL_TAKEN');
  const passwordHash = await bcrypt.hash(data.password, 10);
  return User.create({ name: data.name, email: data.email, passwordHash, phone: data.phone || '', city: data.city, role, language: data.language || 'en' });
}

router.post('/signup', limiter, asyncH(async (req, res) => {
  const data = base.parse(req.body);
  const user = await createUser(data, 'patient');
  await Profile.create({ owner: user._id, name: user.name, relation: 'self', city: user.city });
  res.status(201).json({ token: signToken(user), user: await withDoctor(user) });
}));

router.post('/signup-doctor', limiter, asyncH(async (req, res) => {
  const data = doctorSchema.parse(req.body);
  const user = await createUser(data, 'doctor');
  await DoctorProfile.create({
    user: user._id,
    pmdcNumber: data.pmdcNumber,
    specialty: data.specialty,
    clinicName: data.clinicName,
    clinicAddress: data.clinicAddress,
    city: data.city,
    location: { type: 'Point', coordinates: [data.lng, data.lat] },
    fee: data.fee,
    phone: data.phone,
    whatsapp: data.whatsapp || data.phone,
    status: 'pending',
  });
  res.status(201).json({ token: signToken(user), user: await withDoctor(user) });
}));

router.post('/signin', limiter, asyncH(async (req, res) => {
  const { email, password, as } = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1), as: z.enum(['doctor']).optional() })
    .parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw unauthorized('Email or password is incorrect.');
  // The doctor portal only signs in doctor accounts.
  if (as === 'doctor' && user.role !== 'doctor') {
    throw new AppError(403, 'NOT_A_DOCTOR', 'This is not a doctor account. Use the patient sign-in instead.');
  }
  res.json({ token: signToken(user), user: await withDoctor(user) });
}));

router.get('/me', requireAuth, asyncH(async (req, res) => {
  res.json({ user: await withDoctor(req.user) });
}));

export default router;
