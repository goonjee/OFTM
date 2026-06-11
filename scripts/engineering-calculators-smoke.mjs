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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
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

const component = readText(
  'components/engineering/EngineeringHydraulicsCalculators.tsx'
);
const page = readText('app/[locale]/(dashboard)/engineering-hydraulics/page.tsx');
const css = readText('app/globals.css');
const englishMessages = readJson('messages/en.json');
const englishKeys = flattenKeys(englishMessages).sort();

assert(
  page.includes('<EngineeringHydraulicsCalculators />'),
  'Engineering page must render calculator component'
);

for (const requiredToken of [
  "from 'react-hook-form'",
  "from 'zod'",
  'makeZodResolver',
  'hydrostaticPressure',
  'pressureGradient',
  'equivalentMudWeightFromPressure',
  'cylindricalHoleCapacity',
  'pipeInternalCapacity',
  'annularCapacity',
  'rectangularTankVolume',
  'verticalCylindricalTankVolume',
  'horizontalCylindricalTankVolume',
  'basicFlowRateFromPumpOutputAndSPM',
  'ResultTracePanel',
  'result.warnings',
  'safetyWarnings',
  'navigator.clipboard.writeText',
  'resetCalculator'
]) {
  assert(component.includes(requiredToken), `Missing token: ${requiredToken}`);
}

for (const calculatorTitle of [
  'hydrostaticPressure',
  'pressureGradient',
  'equivalentMudWeight',
  'holeCapacity',
  'pipeInternalCapacity',
  'annularCapacity',
  'rectangularTankVolume',
  'cylindricalTankVolume',
  'flowRate'
]) {
  assert(
    component.includes(`calculators.${calculatorTitle}.title`),
    `${calculatorTitle} title key missing`
  );
}

for (const sectionKey of ['pressure', 'volume', 'pump']) {
  assert(
    component.includes(`sections.${sectionKey}.title`),
    `${sectionKey} section missing`
  );
}

for (const requiredClass of [
  '.engineering-calculator-grid',
  '.calculator-section',
  '.calculator-form-grid',
  '.calculator-result-panel',
  '.calculator-warnings',
  '.calculator-trace-list',
  '.calculator-input-summary'
]) {
  assert(css.includes(requiredClass), `CSS missing ${requiredClass}`);
}

for (const locale of locales) {
  const localeKeys = flattenKeys(readJson(`messages/${locale}.json`)).sort();

  assert(
    JSON.stringify(localeKeys) === JSON.stringify(englishKeys),
    `${locale} message keys do not match English`
  );
}

console.log(
  JSON.stringify(
    {
      engineeringCalculators: true,
      modulesChecked: 3,
      calculatorsChecked: 9,
      usesReactHookForm: true,
      usesZod: true,
      formulaTracePanel: true,
      safetyWarnings: true,
      copyAndResetActions: true
    },
    null,
    2
  )
);
