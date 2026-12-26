import { createI18n } from 'vue-i18n';
import { defaultLanguage, languages } from './i18n/languages.js';
import en from './i18n/messages/en.json';

const numberFormatDefaults = { numberingSystem: 'latn' };
const datetimeFormatDefaults = { calendar: 'gregory', numberingSystem: 'latn' };

const currencyFormat = {
  ...numberFormatDefaults,
  style: 'currency',
};

const percentFormat = {
  ...numberFormatDefaults,
  style: 'percent',
  signDisplay: 'exceptZero',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
};

const dateTimeFormats = {
  chart1Y: {
    ...datetimeFormatDefaults,
    year: 'numeric', month: 'short', day: 'numeric',
  },
  short: {
    ...datetimeFormatDefaults,
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: 'numeric',
  },
  shortCurrentYear: {
    ...datetimeFormatDefaults,
    month: 'short', day: 'numeric',
    hour: 'numeric', minute: 'numeric',
  },
  monthOnly: {
    ...datetimeFormatDefaults,
    month: 'long',
  },
  date: {
    ...datetimeFormatDefaults,
    year: 'numeric', month: 'short', day: 'numeric',
  },
  time: {
    ...datetimeFormatDefaults,
    hour: 'numeric', minute: 'numeric',
  },
  datetime: {
    ...datetimeFormatDefaults,
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: 'numeric',
  },
  hardware: {
    ...datetimeFormatDefaults,
    hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  },
};

const numberFormats = {};
const dateTimeFormatsByLocale = {};
for (const language of languages) {
  numberFormats[language.value] = {
    currency: currencyFormat,
    percent: percentFormat,
  };
  dateTimeFormatsByLocale[language.value] = dateTimeFormats;
}

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en },
  numberFormats,
  datetimeFormats: dateTimeFormatsByLocale,
  messageResolver(obj, path) {
    let msg = obj[path];
    if (path.startsWith('[template] ')) {
      msg = obj[path.replace('[template] ', '')]?.replace(/\(\(.+?\)\)/g, '');
    }
    return msg ? msg : null;
  },
});

const loadedLanguages = new Set(['en']);

export async function setLanguage(languageCode) {
  let code = (languageCode || defaultLanguage.value).toLowerCase();
  if (code.length > 2 && !code.startsWith('zh') && !code.startsWith('pt')) {
    code = code.split('-', 2).join('-');
  }
  let language = languages.find((item) => item.value === code);
  if (!language) {
    const shortCode = code.split('-')[0];
    language = languages.find((item) => item.value === shortCode) || defaultLanguage;
  }

  if (!loadedLanguages.has(language.value)) {
    try {
      const messages = await import(`./i18n/messages/${language.value}.json`);
      i18n.global.setLocaleMessage(language.value, messages.default);
      loadedLanguages.add(language.value);
    } catch (err) {
      console.warn('No se pudo cargar el idioma', language.value, err);
    }
  }
  i18n.global.locale.value = language.value;
  document.documentElement.setAttribute('dir', language.dir || 'ltr');
  document.documentElement.setAttribute('lang', language.value);
  try {
    localStorage.setItem('_cs_language', language.value);
  } catch {}
  return language.value;
}

export default i18n;
export { languages };
