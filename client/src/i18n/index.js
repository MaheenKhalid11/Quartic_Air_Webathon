import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import ur from './ur.json';

const STORAGE_KEY = 'seenascan.lang';
const URDU_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;500;600&display=swap';

function readStoredLanguage() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'ur' ? 'ur' : 'en';
  } catch {
    return 'en';
  }
}

function ensureUrduFont() {
  if (document.getElementById('font-urdu')) return;
  const link = document.createElement('link');
  link.id = 'font-urdu';
  link.rel = 'stylesheet';
  link.href = URDU_FONT_HREF;
  document.head.appendChild(link);
}

function applyDocumentLanguage(lng) {
  const html = document.documentElement;
  html.lang = lng;
  html.dir = lng === 'ur' ? 'rtl' : 'ltr';
  if (lng === 'ur') ensureUrduFont();
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ur: { translation: ur } },
  lng: readStoredLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

applyDocumentLanguage(i18n.language);
i18n.on('languageChanged', (lng) => {
  applyDocumentLanguage(lng);
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    /* storage unavailable */
  }
});

export default i18n;
