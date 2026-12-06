import { Router } from 'express';
import { z } from 'zod';
import { Consult, DoctorProfile, Notification, Scan } from '../models/index.js';
import { asyncH, requireAuth, requireRole } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';

const router = Router();
router.use(requireAuth);

async function myDoctorProfile(user) {
  const dp = await DoctorProfile.findOne({ user: user._id });
  if (!dp) throw forbidden('Doctor profile not found.');
  if (dp.status !== 'approved') throw forbidden('Your doctor account is waiting for verification.');
  return dp;
}

router.post('/', asyncH(async (req, res) => {
  const { scanId, doctorId, message } = z
    .object({ scanId: z.string(), doctorId: z.string(), message: z.string().max(1000).optional().default('') })
    .parse(req.body);
  const scan = await Scan.findOne({ _id: scanId, owner: req.user._id });
  if (!scan) throw notFound('Scan not found.');
  if (scan.status !== 'done') throw badRequest('Only finished reports can be shared.');
  const doctor = await DoctorProfile.findOne({ _id: doctorId, status: 'approved' }).populate('user', 'name');
  if (!doctor) throw notFound('Doctor not found.');
  if (!doctor.acceptingShares) throw badRequest('This doctor is not accepting shared reports right now.');
  const existing = await Consult.findOne({ scan: scan._id, doctor: doctor._id });
  if (existing) throw badRequest('You have already shared this report with this doctor.', 'DUPLICATE');

  const consult = await Consult.create({ scan: scan._id, patient: req.user._id, doctor: doctor._id, message });
  await Notification.create({
    user: doctor.user._id,
    type: 'consult_new',
    title: 'New shared report',
    body: `${scan.patientSnapshot?.name || 'A patient'} shared an X-ray report (${scan.level} suspicion).`,
    link: `/doctor/cases/${consult._id}`,
  });
  res.status(201).json({ consult });
}));

router.get('/', asyncH(async (req, res) => {
  if (req.user.role === 'doctor') {
    const dp = await DoctorProfile.findOne({ user: req.user._id });
    if (!dp) return res.json({ consults: [] });
    const list = await Consult.find({ doctor: dp._id })
      .populate('scan', 'patientSnapshot level tb combinedScore image createdAt symptoms')
      .populate('patient', 'name city')
      .lean();
    const order = { high: 0, moderate: 1, low: 2 };
    list.sort((a, b) => {
      const ua = a.status === 'responded' ? 1 : 0;
      const ub = b.status === 'responded' ? 1 : 0;
      return ua - ub || (order[a.scan?.level] ?? 3) - (order[b.scan?.level] ?? 3) || new Date(b.createdAt) - new Date(a.createdAt);
    });
    return res.json({ consults: list });
  }
  const list = await Consult.find({ patient: req.user._id })
    .populate('scan', 'patientSnapshot level tb image createdAt')
    .populate({ path: 'doctor', select: 'specialty clinicName city user', populate: { path: 'user', select: 'name' } })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ consults: list });
}));

router.get('/:id', requireRole('doctor'), asyncH(async (req, res) => {
  const dp = await myDoctorProfile(req.user);
  const consult = await Consult.findOne({ _id: req.params.id, doctor: dp._id }).populate('patient', 'name city').lean();
  if (!consult) throw notFound('Case not found.');
  res.json({ consult });
}));

router.patch('/:id/viewed', requireRole('doctor'), asyncH(async (req, res) => {
  const dp = await myDoctorProfile(req.user);
  const consult = await Consult.findOne({ _id: req.params.id, doctor: dp._id });
  if (!consult) throw notFound('Case not found.');
  if (consult.status === 'sent') {
    consult.status = 'viewed';
    consult.viewedAt = new Date();
    await consult.save();
  }
  res.json({ consult });
}));

router.post('/:id/respond', requireRole('doctor'), asyncH(async (req, res) => {
  const dp = await myDoctorProfile(req.user);
  const data = z
    .object({
      agreement: z.enum(['agree', 'partly', 'disagree']),
      action: z.enum(['sputum', 'ct', 'visit', 'none', 'other']),
      note: z.string().trim().min(3, 'Please add a short note for the patient').max(2000),
    })
    .parse(req.body);
  const consult = await Consult.findOne({ _id: req.params.id, doctor: dp._id }).populate('scan', 'patientSnapshot');
  if (!consult) throw notFound('Case not found.');
  consult.status = 'responded';
  consult.response = { ...data, respondedAt: new Date() };
  if (!consult.viewedAt) consult.viewedAt = new Date();
  await consult.save();
  await Notification.create({
    user: consult.patient,
    type: 'consult_response',
    title: `Dr. ${req.user.name.replace(/^dr\.?\s*/i, '')} replied`,
    body: `A doctor added an opinion to ${consult.scan?.patientSnapshot?.name || 'your'} report.`,
    link: `/scan/${consult.scan._id}`,
  });
  res.json({ consult });
}));

export const notifications = Router();
notifications.use(requireAuth);
notifications.get('/', asyncH(async (req, res) => {
  const items = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(30).lean();
  const unread = await Notification.countDocuments({ user: req.user._id, read: false });
  res.json({ items, unread });
}));
notifications.patch('/read-all', asyncH(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
}));
notifications.patch('/:id/read', asyncH(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { $set: { read: true } });
  res.json({ ok: true });
}));

export default router;
