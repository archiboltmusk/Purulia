/**
 * Unified i18n Service
 * Centralizes Bengali (bn), English (en), and Hindi (hi) translations.
 */
const SUPPORTED_LANGS = ['en', 'bn', 'hi'];
const STORAGE_KEY = 'parishkar:lang';

export function getActiveLanguage() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('lang');
  if (fromQuery && SUPPORTED_LANGS.includes(fromQuery)) {
    return fromQuery;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

export function setActiveLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.lang = lang;
}

export function createTranslator(dictionaries, lang = getActiveLanguage()) {
  const dict = dictionaries[lang] || dictionaries.en || {};
  const fallback = dictionaries.en || {};
  return (key, defaultValue = key) => dict[key] ?? fallback[key] ?? defaultValue;
}
