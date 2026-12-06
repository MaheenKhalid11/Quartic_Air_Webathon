import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, default: '' },
    city: { type: String, default: '' },
    role: { type: String, enum: ['patient', 'doctor', 'admin'], default: 'patient' },
    language: { type: String, enum: ['en', 'ur'], default: 'en' },
  },
  { timestamps: true },
);
userSchema.set('toJSON', {
  transform: (_, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

const profileSchema = new Schema(
  {
    owner: { ...ref('User'), required: true, index: true },
    name: { type: String, required: true, trim: true },
    relation: { type: String, enum: ['self', 'parent', 'child', 'spouse', 'sibling', 'other'], default: 'self' },
    age: Number,
    sex: { type: String, enum: ['male', 'female', 'other'] },
    city: String,
    weightKg: Number,
  },
  { timestamps: true },
);

const symptom = { present: { type: Boolean, default: false } };
const scanSchema = new Schema(
  {
    owner: { ...ref('User'), default: null, index: true },
    profile: { ...ref('Profile'), default: null, index: true },
    guestTokenHash: { type: String, default: null, select: false },
    guestExpiresAt: { type: Date, default: null },
    patientSnapshot: { name: String, age: Number, sex: String, city: String, weightKg: Number },
    symptoms: {
      cough: { present: { type: Boolean, default: false }, duration: { type: String, default: '' } },
      fever: symptom,
      nightSweats: symptom,
      weightLoss: symptom,
      hemoptysis: symptom,
      chestPain: symptom,
      breathlessness: symptom,
      fatigue: symptom,
    },
    riskFactors: {
      tbContact: { type: Boolean, default: false },
      previousTb: { type: Boolean, default: false },
      diabetes: { type: Boolean, default: false },
      smoker: { type: Boolean, default: false },
      immunocompromised: { type: Boolean, default: false },
    },
    note: { type: String, default: '' },
    image: { url: String, publicId: String, width: Number, height: Number },
    heatmap: { url: String, publicId: String },
    status: {
      type: String,
      enum: ['uploaded', 'quality', 'findings', 'tb', 'heatmap', 'report', 'done', 'failed'],
      default: 'uploaded',
    },
    stageTimings: { upload: Number, quality: Number, findings: Number, tb: Number, heatmap: Number, report: Number },
    error: { stage: String, message: String },
    quality: { ok: Boolean, warnings: [String], reasons: [String] },
    findings: [{ _id: false, name: String, score: Number }],
    tb: { score: Number, method: { type: String, enum: ['trained_head', 'heuristic'] } },
    symptomScore: Number,
    combinedScore: Number,
    level: { type: String, enum: ['low', 'moderate', 'high'] },
    report: {
      en: { summary: String, nextSteps: [String] },
      ur: { summary: String, nextSteps: [String] },
      source: { type: String, enum: ['llm', 'template'] },
    },
    modelInfo: { findingsModel: String, tbHead: String, inferenceMs: Number },
    share: { token: { type: String, index: true, sparse: true }, active: { type: Boolean, default: false }, createdAt: Date },
    consentResearch: { type: Boolean, default: false },
    isSample: { type: Boolean, default: false },
  },
  { timestamps: true },
);
scanSchema.index({ guestExpiresAt: 1 }, { expireAfterSeconds: 0 });
scanSchema.index({ owner: 1, createdAt: -1 });

const doctorProfileSchema = new Schema(
  {
    user: { ...ref('User'), required: true, unique: true },
    pmdcNumber: { type: String, required: true, trim: true },
    specialty: {
      type: String,
      enum: ['pulmonologist', 'radiologist', 'general', 'infectious', 'other'],
      default: 'pulmonologist',
    },
    clinicName: { type: String, default: '' },
    clinicAddress: { type: String, default: '' },
    city: { type: String, default: '' },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [73.0479, 33.6844] },
    },
    fee: Number,
    phone: String,
    whatsapp: String,
    availability: { type: String, default: '' },
    acceptingShares: { type: Boolean, default: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    rejectionReason: String,
    approvedAt: Date,
  },
  { timestamps: true },
);
doctorProfileSchema.index({ location: '2dsphere' });

const consultSchema = new Schema(
  {
    scan: { ...ref('Scan'), required: true },
    patient: { ...ref('User'), required: true, index: true },
    doctor: { ...ref('DoctorProfile'), required: true, index: true },
    message: { type: String, default: '' },
    status: { type: String, enum: ['sent', 'viewed', 'responded'], default: 'sent' },
    viewedAt: Date,
    response: {
      agreement: { type: String, enum: ['agree', 'partly', 'disagree'] },
      action: String,
      note: String,
      respondedAt: Date,
    },
  },
  { timestamps: true },
);

const notificationSchema = new Schema(
  {
    user: { ...ref('User'), required: true, index: true },
    type: String,
    title: String,
    body: String,
    link: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const facilityCacheSchema = new Schema({
  key: { type: String, unique: true },
  results: [Object],
  fetchedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 },
});

export const User = model('User', userSchema);
export const Profile = model('Profile', profileSchema);
export const Scan = model('Scan', scanSchema);
export const DoctorProfile = model('DoctorProfile', doctorProfileSchema);
export const Consult = model('Consult', consultSchema);
export const Notification = model('Notification', notificationSchema);
export const FacilityCache = model('FacilityCache', facilityCacheSchema);
