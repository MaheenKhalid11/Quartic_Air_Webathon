import { Router } from 'express';
import mongoose from 'mongoose';
import auth from './auth.js';
import users, { profiles } from './users.js';
import scans from './scans.js';
import doctors, { doctorSelf, geocode } from './doctors.js';
import consults, { notifications } from './consults.js';
import admin, { publicRoutes, system } from './admin.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', time: new Date().toISOString() });
});

router.use('/auth', auth);
router.use('/users', users);
router.use('/profiles', profiles);
router.use('/scans', scans);
router.use('/doctors', doctors);
router.use('/geocode', geocode);
router.use('/doctor', doctorSelf);
router.use('/consults', consults);
router.use('/notifications', notifications);
router.use('/admin', admin);
router.use('/system', system);
router.use('/public', publicRoutes);

export default router;
