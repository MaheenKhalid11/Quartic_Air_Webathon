import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

const TEMPLATES = {
  low: {
    en: 'This X-ray does not show strong patterns linked to tuberculosis or the other findings we check. This is not a diagnosis. If you have symptoms, a doctor should still examine you.',
    ur: 'اس ایکسرے میں ٹی بی یا دیگر جانچی گئی علامات سے جڑے واضح آثار نظر نہیں آتے۔ یہ تشخیص نہیں ہے۔ اگر آپ کو علامات ہیں تو پھر بھی ڈاکٹر سے معائنہ کروائیں۔',
  },
  moderate: {
    en: 'This X-ray shows some patterns that a doctor should look at. This is not a diagnosis. Please see a doctor within the next week and take this report with you.',
    ur: 'اس ایکسرے میں کچھ ایسے آثار ہیں جنہیں ڈاکٹر کو دیکھنا چاہیے۔ یہ تشخیص نہیں ہے۔ براہ کرم اگلے ہفتے کے اندر ڈاکٹر سے ملیں اور یہ رپورٹ ساتھ لے جائیں۔',
  },
  high: {
    en: 'This X-ray shows patterns sometimes seen in tuberculosis. This is not a diagnosis. Please see a chest specialist within the next few days and ask for a sputum test.',
    ur: 'اس ایکسرے میں ایسے آثار ہیں جو بعض اوقات ٹی بی میں دیکھے جاتے ہیں۔ یہ تشخیص نہیں ہے۔ براہ کرم اگلے چند دنوں میں سینے کے ماہر سے ملیں اور بلغم کا ٹیسٹ کروائیں۔',
  },
};

function templateReport(level, nextSteps) {
  return {
    en: { summary: TEMPLATES[level].en, nextSteps: nextSteps.en },
    ur: { summary: TEMPLATES[level].ur, nextSteps: nextSteps.ur },
    source: 'template',
  };
}

const BANNED = /\b(you have|diagnos(ed|is) (with|of)|confirmed|you are infected)\b/i;

async function llmSummary(payload) {
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  const prompt = `You write short, calm screening summaries for a chest X-ray screening tool used in Pakistan.
Rules: 2-3 sentences. Plain language. Never state or imply a diagnosis. Always include "This is not a diagnosis" (and the Urdu equivalent). Recommend the action that matches the level. No alarmist words. No emoji.
Return ONLY JSON: {"en": "<English summary>", "ur": "<Urdu summary in Urdu script>"}.
Input: ${JSON.stringify(payload)}`;
  const call = ai.models.generateContent({
    model: 'gemini-2.0-flash',
    contents: prompt,
    config: { responseMimeType: 'application/json', temperature: 0.3 },
  });
  const res = await Promise.race([call, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10_000))]);
  const parsed = JSON.parse(res.text);
  if (typeof parsed.en !== 'string' || typeof parsed.ur !== 'string') throw new Error('bad shape');
  if (parsed.en.length < 40 || parsed.en.length > 600 || parsed.ur.length < 20 || parsed.ur.length > 800) throw new Error('bad length');
  if (BANNED.test(parsed.en)) throw new Error('diagnostic wording');
  return parsed;
}

export async function generateReport({ level, tbScore, findings, symptoms, symptomScore, nextSteps }) {
  if (!env.GEMINI_API_KEY) return templateReport(level, nextSteps);
  try {
    const s = await llmSummary({
      level,
      tbModelScore: tbScore,
      topFindings: findings.slice(0, 5),
      symptomsReported: Object.entries(symptoms || {})
        .filter(([, v]) => v?.present)
        .map(([k]) => k),
      symptomScore,
      nextSteps: nextSteps.en,
    });
    return { en: { summary: s.en, nextSteps: nextSteps.en }, ur: { summary: s.ur, nextSteps: nextSteps.ur }, source: 'llm' };
  } catch (err) {
    console.warn('LLM report failed, using template:', err.message);
    return templateReport(level, nextSteps);
  }
}
