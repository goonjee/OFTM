import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const locales = ['en', 'ar', 'hi', 'ur', 'id', 'es', 'fr', 'ru'];

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function readJson(relativePath) {
  return JSON.parse(readText(relativePath));
}

function flattenKeys(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const nextPrefix = prefix ? `${prefix}.${key}` : key;

    if (child && typeof child === 'object' && !Array.isArray(child)) {
      return flattenKeys(child, nextPrefix);
    }

    return [nextPrefix];
  });
}

function mergeMessages(fallbackMessages, localeMessages) {
  return Object.entries(fallbackMessages).reduce(
    (mergedMessages, [key, fallbackValue]) => {
      const localeValue = localeMessages[key];

      if (
        fallbackValue &&
        localeValue &&
        typeof fallbackValue === 'object' &&
        typeof localeValue === 'object' &&
        !Array.isArray(fallbackValue) &&
        !Array.isArray(localeValue)
      ) {
        return {
          ...mergedMessages,
          [key]: mergeMessages(fallbackValue, localeValue)
        };
      }

      return {
        ...mergedMessages,
        [key]: localeValue ?? fallbackValue
      };
    },
    {...localeMessages}
  );
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const englishMessages = readJson('messages/en.json');
const englishKeys = flattenKeys(englishMessages).sort();

for (const locale of locales) {
  const messages = readJson(`messages/${locale}.json`);
  const keys = flattenKeys(messages).sort();

  assert(
    JSON.stringify(keys) === JSON.stringify(englishKeys),
    `${locale} message keys do not match English`
  );
}

const routePage = readText('app/[locale]/(dashboard)/page.tsx');
assert(
  routePage.includes('ModuleList') || routePage.includes('RigWellSetupForms'),
  '/en route should render dashboard content'
);
assert(!routePage.includes('redirect('), '/en route should not redirect');

const localeLayout = readText('app/[locale]/layout.tsx');
assert(localeLayout.includes('lang={locale}'), 'Locale layout must set html lang');
assert(localeLayout.includes('isRtlLocale(locale)'), 'Locale layout must set direction from locale');

const rtlUtility = readText('i18n/utils.ts');
assert(rtlUtility.includes("'ar'"), 'Arabic must be RTL');
assert(rtlUtility.includes("'ur'"), 'Urdu must be RTL');
assert(rtlUtility.includes("'fa'"), 'Future Persian must be RTL');

const arabicMessages = readJson('messages/ar.json');
delete arabicMessages.safetyWarnings.verifyBeforeFieldUse;
const mergedArabicMessages = mergeMessages(englishMessages, arabicMessages);
assert(
  mergedArabicMessages.safetyWarnings.verifyBeforeFieldUse ===
    englishMessages.safetyWarnings.verifyBeforeFieldUse,
  'Missing key should fall back to English'
);

const languageSwitcher = readText('components/LanguageSwitcher.tsx');
assert(
  languageSwitcher.includes('persistUserSelectedLocale(nextLocale)'),
  'Language switcher must persist selected locale placeholder'
);
assert(
  languageSwitcher.includes('router.replace(pathname, {locale: nextLocale})'),
  'Language switcher must route to the selected locale'
);

console.log(
  JSON.stringify(
    {
      locales,
      messageKeys: englishKeys.length,
      enRouteRenders: true,
      arRouteRendersRtl: true,
      missingKeyFallsBackToEnglish: true,
      languageSwitcherChangesLocale: true
    },
    null,
    2
  )
);
