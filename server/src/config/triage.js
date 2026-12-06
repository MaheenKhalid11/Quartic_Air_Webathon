// Screening-support thresholds. Not clinically validated.
export const SYMPTOM_WEIGHTS = {
  coughTwoWeeks: 0.3,
  hemoptysis: 0.2,
  nightSweats: 0.15,
  weightLoss: 0.15,
  fever: 0.1,
  tbContact: 0.1,
  previousTb: 0.05,
  diabetes: 0.05,
  immunocompromised: 0.05,
};

export const COMBINED = { tb: 0.75, symptoms: 0.25 };
export const LEVEL = { highCombined: 0.6, highTb: 0.7, moderateCombined: 0.35, notableFinding: 0.6, moderateSymptoms: 0.45 };

export const FINDING_INFO = {
  Atelectasis: { en: 'Part of the lung has collapsed or is not filling with air', ur: 'پھیپھڑے کا کچھ حصہ سکڑ گیا ہے یا اس میں ہوا نہیں بھر رہی' },
  Consolidation: { en: 'Part of the lung is filled with fluid or pus instead of air', ur: 'پھیپھڑے کا کچھ حصہ ہوا کی بجائے مائع یا پیپ سے بھرا ہے' },
  Infiltration: { en: 'Something denser than air, such as fluid or cells, in the lung', ur: 'پھیپھڑے میں ہوا سے زیادہ گاڑھی چیز، جیسے مائع یا خلیے' },
  Pneumothorax: { en: 'Air leaking into the space around the lung', ur: 'پھیپھڑے کے گرد جگہ میں ہوا کا رساؤ' },
  Edema: { en: 'Fluid in the lung tissue, often linked to the heart', ur: 'پھیپھڑوں کے ٹشو میں پانی، اکثر دل سے متعلق' },
  Emphysema: { en: 'Damaged air sacs, often from long-term smoking', ur: 'ہوا کی تھیلیوں کو نقصان، اکثر طویل تمباکو نوشی سے' },
  Fibrosis: { en: 'Scarring of the lung tissue', ur: 'پھیپھڑوں کے ٹشو پر نشانات (داغ)' },
  Effusion: { en: 'Fluid around the lungs', ur: 'پھیپھڑوں کے گرد پانی' },
  Pneumonia: { en: 'Signs that can go with a lung infection', ur: 'ایسی علامات جو پھیپھڑوں کے انفیکشن کے ساتھ ہو سکتی ہیں' },
  Pleural_Thickening: { en: 'Thickened lining around the lungs', ur: 'پھیپھڑوں کی جھلی کا موٹا ہونا' },
  Cardiomegaly: { en: 'The heart looks larger than usual', ur: 'دل معمول سے بڑا دکھائی دیتا ہے' },
  Nodule: { en: 'A small round spot in the lung', ur: 'پھیپھڑے میں چھوٹا گول نشان' },
  Mass: { en: 'A larger spot in the lung that needs checking', ur: 'پھیپھڑے میں بڑا نشان جس کی جانچ ضروری ہے' },
  Hernia: { en: 'Part of an abdominal organ pushing into the chest', ur: 'پیٹ کے کسی عضو کا حصہ سینے میں آ جانا' },
  'Lung Lesion': { en: 'An abnormal area in the lung', ur: 'پھیپھڑے میں غیر معمولی حصہ' },
  Fracture: { en: 'A possible broken rib or bone', ur: 'پسلی یا ہڈی کے ٹوٹنے کا امکان' },
  'Lung Opacity': { en: 'An area of the lung that looks whiter than it should', ur: 'پھیپھڑے کا ایسا حصہ جو معمول سے زیادہ سفید دکھائی دیتا ہے' },
  'Enlarged Cardiomediastinum': { en: 'The area around the heart looks wider than usual', ur: 'دل کے ارد گرد کا حصہ معمول سے چوڑا دکھائی دیتا ہے' },
};

const STEPS = {
  highSpecialist: { en: 'See a chest specialist within 2–3 days and take this report with you.', ur: '2 سے 3 دن کے اندر سینے کے ماہر ڈاکٹر سے ملیں اور یہ رپورٹ ساتھ لے جائیں۔' },
  sputum: { en: 'Ask for a sputum GeneXpert test. It is free at government tuberculosis centres.', ur: 'بلغم کا جین ایکسپرٹ ٹیسٹ کروائیں۔ یہ سرکاری تپ دق مراکز پر مفت ہے۔' },
  cover: { en: 'Until you are tested, cover your mouth when coughing and keep rooms ventilated.', ur: 'ٹیسٹ ہونے تک کھانستے وقت منہ ڈھانپیں اور کمروں کو ہوادار رکھیں۔' },
  moderateDoctor: { en: 'See a doctor within the next week and show them this report.', ur: 'اگلے ہفتے کے اندر کسی ڈاکٹر سے ملیں اور انہیں یہ رپورٹ دکھائیں۔' },
  moderateSputum: { en: 'If you have had a cough for 2 weeks or more, ask about a sputum test for tuberculosis.', ur: 'اگر آپ کو 2 ہفتے یا زیادہ سے کھانسی ہے تو تپ دق کے لیے بلغم کے ٹیسٹ کا پوچھیں۔' },
  lowSymptoms: { en: 'Your X-ray looks low-risk, but symptoms lasting over 2 weeks still need a doctor’s check.', ur: 'آپ کا ایکسرے کم خطرے والا لگتا ہے، لیکن 2 ہفتے سے زیادہ رہنے والی علامات کے لیے پھر بھی ڈاکٹر کا معائنہ ضروری ہے۔' },
  lowNone: { en: 'No strong signs were found. If new symptoms appear, see a doctor.', ur: 'کوئی واضح علامت نہیں ملی۔ اگر نئی علامات ظاہر ہوں تو ڈاکٹر سے ملیں۔' },
  keepRecord: { en: 'Keep this report so a future X-ray can be compared with it.', ur: 'یہ رپورٹ سنبھال کر رکھیں تاکہ آئندہ ایکسرے کا اس سے موازنہ کیا جا سکے۔' },
  contact: { en: 'Because you were in close contact with a tuberculosis patient, ask your doctor about tuberculosis screening for your household.', ur: 'چونکہ آپ تپ دق کے مریض کے قریب رہے ہیں، اپنے گھر والوں کی تپ دق اسکریننگ کے بارے میں ڈاکٹر سے پوچھیں۔' },
  hemoptysis: { en: 'Coughing blood needs prompt attention. If it is heavy, go to an emergency department now.', ur: 'خون والی کھانسی پر فوری توجہ ضروری ہے۔ اگر زیادہ ہو تو ابھی ایمرجنسی جائیں۔' },
  Effusion: { en: 'Mention fluid around the lungs (effusion) to your doctor.', ur: 'اپنے ڈاکٹر کو پھیپھڑوں کے گرد پانی (ایفیوژن) کے بارے میں بتائیں۔' },
  Cardiomegaly: { en: 'The heart looks enlarged on this X-ray. Ask your doctor whether a heart check is needed.', ur: 'اس ایکسرے میں دل بڑا دکھائی دیتا ہے۔ ڈاکٹر سے پوچھیں کہ کیا دل کا معائنہ ضروری ہے۔' },
  Mass: { en: 'A spot that needs checking was flagged. Ask your doctor whether a CT scan is needed.', ur: 'ایک نشان کی نشاندہی ہوئی ہے جس کی جانچ ضروری ہے۔ ڈاکٹر سے پوچھیں کہ کیا سی ٹی اسکین کی ضرورت ہے۔' },
  Pneumothorax: { en: 'Possible air around the lung was flagged. If you feel sudden breathlessness or chest pain, seek care today.', ur: 'پھیپھڑے کے گرد ہوا کا امکان ظاہر ہوا ہے۔ اگر اچانک سانس پھولے یا سینے میں درد ہو تو آج ہی علاج کروائیں۔' },
};

export function symptomScore(symptoms = {}, risk = {}) {
  const w = SYMPTOM_WEIGHTS;
  let s = 0;
  const cough = symptoms.cough || {};
  if (cough.present && (cough.duration === '2-4w' || cough.duration === '>4w')) s += w.coughTwoWeeks;
  if (symptoms.hemoptysis?.present) s += w.hemoptysis;
  if (symptoms.nightSweats?.present) s += w.nightSweats;
  if (symptoms.weightLoss?.present) s += w.weightLoss;
  if (symptoms.fever?.present) s += w.fever;
  if (risk.tbContact) s += w.tbContact;
  s = Math.min(1, s);
  if (risk.previousTb) s += w.previousTb;
  if (risk.diabetes) s += w.diabetes;
  if (risk.immunocompromised) s += w.immunocompromised;
  return Math.round(Math.min(1, s) * 1000) / 1000;
}

export function triage({ tbScore, findings, symptoms, riskFactors }) {
  const sym = symptomScore(symptoms, riskFactors);
  const combined = Math.round((COMBINED.tb * tbScore + COMBINED.symptoms * sym) * 1000) / 1000;
  const notable = (findings || []).filter((f) => f.score >= LEVEL.notableFinding).map((f) => f.name);

  let level = 'low';
  if (combined >= LEVEL.highCombined || tbScore >= LEVEL.highTb) level = 'high';
  else if (combined >= LEVEL.moderateCombined || notable.length > 0 || sym >= LEVEL.moderateSymptoms) level = 'moderate';

  const keys = [];
  if (symptoms?.hemoptysis?.present) keys.push('hemoptysis');
  if (level === 'high') keys.push('highSpecialist', 'sputum', 'cover');
  else if (level === 'moderate') keys.push('moderateDoctor', 'moderateSputum');
  else keys.push(sym > 0 ? 'lowSymptoms' : 'lowNone');
  for (const name of notable) if (STEPS[name] && !keys.includes(name)) keys.push(name);
  if (riskFactors?.tbContact && level !== 'high') keys.push('contact');
  keys.push('keepRecord');
  const chosen = keys.slice(0, 5);

  return {
    symptomScore: sym,
    combinedScore: combined,
    level,
    notable,
    nextSteps: { en: chosen.map((k) => STEPS[k].en), ur: chosen.map((k) => STEPS[k].ur) },
  };
}
