export const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
export const shortId = (id) => (id ? String(id).slice(-6).toUpperCase() : '');

export function fmtDate(d, lang = 'en', withTime = false) {
  if (!d) return '';
  const date = new Date(d);
  const opts = withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' };
  try {
    return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-GB', opts).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function fmtIsoDate(d) {
  return d ? new Date(d).toISOString().slice(0, 10) : '';
}

export const GUEST_KEY = 'seenascan.guest';
export function saveGuestToken(id, token) {
  try {
    const all = JSON.parse(sessionStorage.getItem(GUEST_KEY) || '{}');
    all[id] = token;
    sessionStorage.setItem(GUEST_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}
export function guestHeaders(id) {
  try {
    const t = JSON.parse(sessionStorage.getItem(GUEST_KEY) || '{}')[id];
    return t ? { 'X-Guest-Token': t } : {};
  } catch {
    return {};
  }
}

export const LEVEL_META = {
  low: { color: 'var(--risk-low)', en: 'Low suspicion', ur: 'کم شبہ' },
  moderate: { color: 'var(--risk-mid)', en: 'Moderate — see a doctor', ur: 'درمیانہ — ڈاکٹر سے ملیں' },
  high: { color: 'var(--risk-high)', en: 'High — see a chest specialist soon', ur: 'زیادہ — جلد سینے کے ماہر سے ملیں' },
};

export const SPECIALTY = {
  pulmonologist: { en: 'Pulmonologist / Chest specialist', ur: 'ماہر امراض سینہ' },
  radiologist: { en: 'Radiologist', ur: 'ریڈیالوجسٹ' },
  general: { en: 'General physician', ur: 'جنرل فزیشن' },
  infectious: { en: 'Infectious disease', ur: 'متعدی امراض' },
  other: { en: 'Other', ur: 'دیگر' },
};

export const FINDING_INFO = {
  Atelectasis: { en: 'Part of the lung has collapsed or is not filling with air', ur: 'پھیپھڑے کا کچھ حصہ سکڑ گیا ہے' },
  Consolidation: { en: 'Part of the lung is filled with fluid or pus instead of air', ur: 'پھیپھڑے کا حصہ ہوا کی بجائے مائع سے بھرا ہے' },
  Infiltration: { en: 'Something denser than air, such as fluid or cells, in the lung', ur: 'پھیپھڑے میں ہوا سے زیادہ گاڑھی چیز' },
  Pneumothorax: { en: 'Air leaking into the space around the lung', ur: 'پھیپھڑے کے گرد ہوا کا رساؤ' },
  Edema: { en: 'Fluid in the lung tissue, often linked to the heart', ur: 'پھیپھڑوں کے ٹشو میں پانی' },
  Emphysema: { en: 'Damaged air sacs, often from long-term smoking', ur: 'ہوا کی تھیلیوں کو نقصان' },
  Fibrosis: { en: 'Scarring of the lung tissue', ur: 'پھیپھڑوں کے ٹشو پر داغ' },
  Effusion: { en: 'Fluid around the lungs', ur: 'پھیپھڑوں کے گرد پانی' },
  Pneumonia: { en: 'Signs that can go with a lung infection', ur: 'پھیپھڑوں کے انفیکشن کی علامات' },
  Pleural_Thickening: { en: 'Thickened lining around the lungs', ur: 'پھیپھڑوں کی جھلی کا موٹا ہونا' },
  Cardiomegaly: { en: 'The heart looks larger than usual', ur: 'دل معمول سے بڑا دکھائی دیتا ہے' },
  Nodule: { en: 'A small round spot in the lung', ur: 'پھیپھڑے میں چھوٹا گول نشان' },
  Mass: { en: 'A larger spot in the lung that needs checking', ur: 'پھیپھڑے میں بڑا نشان' },
  Hernia: { en: 'Part of an abdominal organ pushing into the chest', ur: 'پیٹ کے عضو کا سینے میں آنا' },
  'Lung Lesion': { en: 'An abnormal area in the lung', ur: 'پھیپھڑے میں غیر معمولی حصہ' },
  Fracture: { en: 'A possible broken rib or bone', ur: 'ہڈی ٹوٹنے کا امکان' },
  'Lung Opacity': { en: 'An area of the lung that looks whiter than it should', ur: 'پھیپھڑے کا زیادہ سفید حصہ' },
  'Enlarged Cardiomediastinum': { en: 'The area around the heart looks wider than usual', ur: 'دل کے ارد گرد کا حصہ چوڑا' },
};

export const FINDING_NAMES_UR = {
  Atelectasis: 'ایٹیلیکٹیسس', Consolidation: 'کنسولیڈیشن', Infiltration: 'انفلٹریشن', Pneumothorax: 'نیوموتھوریکس',
  Edema: 'ایڈیما', Emphysema: 'ایمفیسیما', Fibrosis: 'فائبروسس', Effusion: 'ایفیوژن', Pneumonia: 'نمونیا',
  Pleural_Thickening: 'پلورل تھکننگ', Cardiomegaly: 'کارڈیومیگلی', Nodule: 'نوڈیول', Mass: 'ماس', Hernia: 'ہرنیا',
  'Lung Lesion': 'لنگ لیژن', Fracture: 'فریکچر', 'Lung Opacity': 'لنگ اوپیسٹی', 'Enlarged Cardiomediastinum': 'بڑھا ہوا کارڈیومیڈیاسٹینم',
};

export const findingLabel = (name, lang) => (lang === 'ur' ? FINDING_NAMES_UR[name] || name : name.replace('_', ' '));

export const SYMPTOMS = [
  { key: 'cough', en: 'Cough', ur: 'کھانسی', who: true },
  { key: 'fever', en: 'Fever', ur: 'بخار', who: true },
  { key: 'nightSweats', en: 'Night sweats', ur: 'رات کو پسینہ', who: true },
  { key: 'weightLoss', en: 'Unexplained weight loss', ur: 'بلا وجہ وزن میں کمی', who: true },
  { key: 'hemoptysis', en: 'Coughing blood', ur: 'کھانسی میں خون', who: false },
  { key: 'chestPain', en: 'Chest pain', ur: 'سینے میں درد', who: false },
  { key: 'breathlessness', en: 'Shortness of breath', ur: 'سانس پھولنا', who: false },
  { key: 'fatigue', en: 'Fatigue', ur: 'تھکاوٹ', who: false },
];

export const RISKS = [
  { key: 'tbContact', en: 'Close contact with a tuberculosis patient', ur: 'تپ دق کے مریض سے قریبی رابطہ' },
  { key: 'previousTb', en: 'Previous tuberculosis treatment', ur: 'پہلے تپ دق کا علاج' },
  { key: 'diabetes', en: 'Diabetes', ur: 'ذیابیطس' },
  { key: 'smoker', en: 'Smoker', ur: 'تمباکو نوشی' },
  { key: 'immunocompromised', en: 'Weakened immunity (HIV, steroids, chemotherapy)', ur: 'کمزور قوت مدافعت (ایچ آئی وی، اسٹیرائڈز، کیموتھراپی)' },
];

export const COUGH_DURATIONS = [
  { value: '<2w', en: 'Less than 2 weeks', ur: '2 ہفتوں سے کم' },
  { value: '2-4w', en: '2–4 weeks', ur: '2 سے 4 ہفتے' },
  { value: '>4w', en: 'More than 4 weeks', ur: '4 ہفتوں سے زیادہ' },
];

export const ACTIONS = {
  sputum: { en: 'Sputum test (GeneXpert)', ur: 'بلغم کا ٹیسٹ (جین ایکسپرٹ)' },
  ct: { en: 'CT scan', ur: 'سی ٹی اسکین' },
  visit: { en: 'Clinic visit', ur: 'کلینک کا دورہ' },
  none: { en: 'No action needed', ur: 'کسی کارروائی کی ضرورت نہیں' },
  other: { en: 'Other', ur: 'دیگر' },
};

export const AGREEMENT = {
  agree: { en: 'Agrees with the AI suggestion', ur: 'تجویز سے متفق' },
  partly: { en: 'Partly agrees', ur: 'جزوی طور پر متفق' },
  disagree: { en: 'Disagrees with the AI suggestion', ur: 'تجویز سے غیر متفق' },
};

export const L = (obj, lang) => (obj ? obj[lang] || obj.en : '');
