import { Router } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { env, useRemoteAi } from '../config/env.js';
import { localHealth, modelMetrics } from '../services/inference.js';
import { Consult, DoctorProfile, Notification, Scan, User } from '../models/index.js';
import { asyncH, requireAuth, requireRole } from '../middleware/auth.js';
import { notFound } from '../utils/AppError.js';
import { publicScan } from './scans.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

router.get('/doctors', asyncH(async (req, res) => {
  const { status } = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }).parse(req.query);
  const docs = await DoctorProfile.find(status ? { status } : {}).populate('user', 'name email phone city createdAt').sort({ createdAt: -1 }).lean();
  res.json({ doctors: docs });
}));

router.patch('/doctors/:id', asyncH(async (req, res) => {
  const { status, reason } = z.object({ status: z.enum(['approved', 'rejected']), reason: z.string().trim().optional() }).parse(req.body);
  const dp = await DoctorProfile.findById(req.params.id);
  if (!dp) throw notFound('Doctor not found.');
  dp.status = status;
  dp.rejectionReason = status === 'rejected' ? reason || 'Not specified' : undefined;
  dp.approvedAt = status === 'approved' ? new Date() : undefined;
  await dp.save();
  await Notification.create({
    user: dp.user,
    type: 'doctor_status',
    title: status === 'approved' ? 'Your doctor account is verified' : 'Your doctor account was not approved',
    body: status === 'approved' ? 'Patients can now find you and share reports with you.' : `Reason: ${dp.rejectionReason}`,
    link: '/doctor',
  });
  res.json({ doctor: dp });
}));

router.get('/stats', asyncH(async (req, res) => {
  const since = new Date(Date.now() - 29 * 86_400_000);
  const [users, doctors, pending, scans, consults, levels, perDay, agreement] = await Promise.all([
    User.countDocuments({ role: 'patient' }),
    DoctorProfile.countDocuments({ status: 'approved' }),
    DoctorProfile.countDocuments({ status: 'pending' }),
    Scan.countDocuments({ status: 'done' }),
    Consult.countDocuments(),
    Scan.aggregate([{ $match: { status: 'done' } }, { $group: { _id: '$level', n: { $sum: 1 } } }]),
    Scan.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Consult.aggregate([{ $match: { status: 'responded' } }, { $group: { _id: '$response.agreement', n: { $sum: 1 } } }]),
  ]);
  const agreeMap = Object.fromEntries(agreement.map((a) => [a._id, a.n]));
  const responded = agreement.reduce((s, a) => s + a.n, 0);
  res.json({
    users,
    doctors,
    pendingDoctors: pending,
    scans,
    consults,
    levels: Object.fromEntries(levels.map((l) => [l._id, l.n])),
    perDay,
    agreement: { ...agreeMap, responded, rate: responded ? (agreeMap.agree || 0) / responded : null },
  });
}));

export const system = Router();

async function modelStatus() {
  if (!useRemoteAi) {
    const [health, metrics] = await Promise.all([localHealth(), modelMetrics()]);
    return { reachable: true, health, metrics };
  }
  const base = env.AI_SERVICE_URL.replace(/\/$/, '');
  const [h, m] = await Promise.all([axios.get(`${base}/health`, { timeout: 15_000 }), axios.get(`${base}/metrics`, { timeout: 15_000 })]);
  return { reachable: true, health: h.data, metrics: m.data };
}

system.get('/ai-health', requireAuth, requireRole('admin'), asyncH(async (req, res) => {
  try {
    res.json(await modelStatus());
  } catch (err) {
    res.json({ reachable: false, error: err.message });
  }
}));

// Public: model metrics for "About the model" and the result page.
system.get('/model', asyncH(async (req, res) => {
  try {
    res.json(await modelStatus());
  } catch {
    res.json({ reachable: false });
  }
}));

export const publicRoutes = Router();
publicRoutes.get('/report/:token', asyncH(async (req, res) => {
  const scan = await Scan.findOne({ 'share.token': req.params.token });
  if (!scan) throw notFound('This link does not exist.');
  if (!scan.share.active) return res.status(410).json({ error: { code: 'REVOKED', message: 'This link has been revoked by its owner.' } });
  const consults = await Consult.find({ scan: scan._id, status: 'responded' })
    .populate({ path: 'doctor', select: 'specialty clinicName city', populate: { path: 'user', select: 'name' } })
    .lean();
  const s = publicScan(scan, { hidePrivate: true });
  delete s.profile;
  res.json({ scan: s, consults });
}));

export default router;
