// Seeds an admin, six clearly-labelled sample doctors and a demo patient with real analysed scans.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDb } from '../config/db.js';
import { DoctorProfile, Profile, Scan, User } from '../models/index.js';
import { runAnalysis } from '../services/analysis.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES = path.resolve(here, '../../../client/public/samples');
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'SeenaDemo2026';

const DOCTORS = [
  { name: 'Ayesha Malik', email: 'dr.ayesha@demo.seenascan.pk', city: 'Islamabad', specialty: 'pulmonologist', clinic: 'Margalla Chest Clinic (sample)', address: 'F-8 Markaz, Islamabad', lat: 33.7094, lng: 73.0377, fee: 2500 },
  { name: 'Hamza Qureshi', email: 'dr.hamza@demo.seenascan.pk', city: 'Islamabad', specialty: 'radiologist', clinic: 'Blue Area Imaging (sample)', address: 'Jinnah Avenue, Blue Area, Islamabad', lat: 33.7182, lng: 73.0712, fee: 2000 },
  { name: 'Sana Rehman', email: 'dr.sana@demo.seenascan.pk', city: 'Rawalpindi', specialty: 'pulmonologist', clinic: 'Saddar Lung Care (sample)', address: 'Saddar, Rawalpindi', lat: 33.5973, lng: 73.0479, fee: 1800 },
  { name: 'Bilal Ahmed', email: 'dr.bilal@demo.seenascan.pk', city: 'Lahore', specialty: 'infectious', clinic: 'Gulberg Infection Clinic (sample)', address: 'Main Boulevard, Gulberg III, Lahore', lat: 31.5204, lng: 74.3487, fee: 2200 },
  { name: 'Nadia Hussain', email: 'dr.nadia@demo.seenascan.pk', city: 'Lahore', specialty: 'general', clinic: 'Model Town Family Practice (sample)', address: 'Model Town, Lahore', lat: 31.4834, lng: 74.3237, fee: 1200 },
  { name: 'Faisal Siddiqui', email: 'dr.faisal@demo.seenascan.pk', city: 'Karachi', specialty: 'pulmonologist', clinic: 'Clifton Chest Centre (sample)', address: 'Block 5, Clifton, Karachi', lat: 24.8138, lng: 67.0300, fee: 3000 },
];

async function upsertUser({ name, email, role, city, password }) {
  let user = await User.findOne({ email });
  const passwordHash = await bcrypt.hash(password, 10);
  if (!user) user = await User.create({ name, email, role, city, passwordHash });
  else Object.assign(user, { name, role, city, passwordHash });
  await user.save();
  return user;
}

async function waitForScan(id, timeoutMs = 90_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const s = await Scan.findById(id).lean();
    if (s.status === 'done' || s.status === 'failed') return s;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return Scan.findById(id).lean();
}

async function main() {
  await connectDb();

  if (env.ADMIN_PASSWORD) {
    await upsertUser({ name: 'SeenaScan Admin', email: env.ADMIN_EMAIL.toLowerCase(), role: 'admin', city: 'Islamabad', password: env.ADMIN_PASSWORD });
    console.log(`Admin: ${env.ADMIN_EMAIL}`);
  } else console.warn('ADMIN_PASSWORD not set, admin skipped.');

  for (const d of DOCTORS) {
    const user = await upsertUser({ name: d.name, email: d.email, role: 'doctor', city: d.city, password: DEMO_PASSWORD });
    await DoctorProfile.findOneAndUpdate(
      { user: user._id },
      {
        user: user._id,
        pmdcNumber: `DEMO-${d.email.split('@')[0].slice(3).toUpperCase()}`,
        specialty: d.specialty,
        clinicName: d.clinic,
        clinicAddress: d.address,
        city: d.city,
        location: { type: 'Point', coordinates: [d.lng, d.lat] },
        fee: d.fee,
        phone: '+92 300 0000000',
        whatsapp: '+92 300 0000000',
        availability: 'Sample doctor (demo). Mon–Sat, 5–9 pm.',
        acceptingShares: true,
        status: 'approved',
        approvedAt: new Date(),
      },
      { upsert: true, returnDocument: 'after' },
    );
  }
  console.log(`Sample doctors: ${DOCTORS.length} (password for demo accounts: ${DEMO_PASSWORD})`);

  const patient = await upsertUser({ name: 'Demo Patient', email: 'patient@demo.seenascan.pk', role: 'patient', city: 'Islamabad', password: DEMO_PASSWORD });
  let self = await Profile.findOne({ owner: patient._id, relation: 'self' });
  if (!self) self = await Profile.create({ owner: patient._id, name: 'Demo Patient', relation: 'self', age: 35, sex: 'male', city: 'Islamabad' });
  let father = await Profile.findOne({ owner: patient._id, name: 'Rashid (father)' });
  if (!father) father = await Profile.create({ owner: patient._id, name: 'Rashid (father)', relation: 'parent', age: 62, sex: 'male', city: 'Rawalpindi' });
  console.log('Demo patient: patient@demo.seenascan.pk');

  const existing = await Scan.countDocuments({ owner: patient._id, status: 'done' });
  if (existing >= 3) {
    console.log('Demo scans already present.');
  } else if (!fs.existsSync(SAMPLES)) {
    console.warn('No sample images found; run the TB head training first. Demo scans skipped.');
  } else {
    const plan = [
      { file: 'sample-normal-1.png', profile: self, daysAgo: 60, symptoms: { cough: { present: true, duration: '<2w' } } },
      { file: 'sample-tb-1.png', profile: self, daysAgo: 3, symptoms: { cough: { present: true, duration: '2-4w' }, nightSweats: { present: true }, weightLoss: { present: true } }, risk: { tbContact: true } },
      { file: 'sample-normal-2.png', profile: father, daysAgo: 10, symptoms: { breathlessness: { present: true } }, risk: { smoker: true } },
    ];
    for (const p of plan) {
      const buffer = fs.readFileSync(path.join(SAMPLES, p.file));
      const createdAt = new Date(Date.now() - p.daysAgo * 86_400_000);
      const scan = await Scan.create({
        owner: patient._id,
        profile: p.profile._id,
        patientSnapshot: { name: p.profile.name, age: p.profile.age, sex: p.profile.sex, city: p.profile.city },
        symptoms: p.symptoms,
        riskFactors: p.risk || {},
        isSample: true,
        createdAt,
      });
      await runAnalysis(scan._id, { buffer, originalname: p.file, mimetype: 'image/png' });
      const done = await waitForScan(scan._id);
      await Scan.updateOne({ _id: scan._id }, { $set: { createdAt } }, { timestamps: false });
      console.log(`  ${p.file}: ${done.status}${done.level ? ` (${done.level}, TB ${done.tb?.score})` : done.error ? ` — ${done.error.message}` : ''}`);
    }
  }

  await mongoose.disconnect();
  console.log('Seed complete.');
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
