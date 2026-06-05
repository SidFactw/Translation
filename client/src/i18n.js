import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import Backend from 'i18next-http-backend';

// The loadPath hits the backend Read API, which returns the flat
// { "10010": "1 Star", ... } shape i18next expects.
i18n
  .use(Backend)
  .use(initReactI18next)
  .init({
    lng: 'en',
    fallbackLng: 'en',          // missing keys (e.g. PT gaps) fall back to English
    ns: ['common'],
    defaultNS: 'common',
    interpolation: { escapeValue: false },   // React escapes; uses {{var}} tokens
    backend: {
      loadPath: '/api/i18n/{{lng}}/{{ns}}'
    },
    react: { useSuspense: false }
  });

export default i18n;
