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

const page = readText('app/[locale]/(dashboard)/well-control/page.tsx');
const component = readText('components/well-control/WellControlWorkspace.tsx');
const persistence = readText('lib/supabase/wellControlPersistence.ts');
const genericPersistence = readText('lib/supabase/persistence.ts');
const domain = readText('packages/domain/src/well-control.ts');
const moduleMap = readText('lib/ui-shell/module-map.ts');
const css = readText('app/globals.css');
const packageJson = readJson('package.json');
const englishMessages = readJson('messages/en.json');
const englishKeys = flattenKeys(englishMessages).sort();

assert(
  page.includes('<WellControlWorkspace />'),
  'Well Control route must render the workspace component'
);

for (const token of [
  "from 'react-hook-form'",
  "from 'zod'",
  'makeZodResolver',
  'ShutInFormValues',
  'timeOfKick',
  'bitDepthMd',
  'bitDepthTvd',
  'casingShoeMd',
  'casingShoeTvd',
  'currentMudWeight',
  'pitGain',
  'sidpp',
  'sicp',
  'shutInChokePressure',
  'flowCheckResult',
  'bopClosedStatus',
  'chokePosition',
  'comments',
  'reviewConfirmed',
  'saveWellControlEvent',
  'WELL_CONTROL_REVIEW_NOTICE',
  'wellControlSourceTracePlaceholders',
  'SourceTracePanel',
  'supervisorApprovalPlaceholder'
]) {
  assert(component.includes(token), `WellControlWorkspace missing ${token}`);
}

for (const moduleId of [
  'WCT01',
  'WCT02',
  'WCT03',
  'WCT04',
  'WCT05',
  'WCT06',
  'WCT07',
  'WCT08',
  'WCT09'
]) {
  const moduleStart = moduleMap.indexOf(`id: '${moduleId}'`);
  const moduleEnd = moduleMap.indexOf('adminLockRequired', moduleStart);
  const moduleSlice = moduleMap.slice(moduleStart, moduleEnd);
  assert(moduleStart >= 0, `${moduleId} missing from module map`);
  assert(
    moduleSlice.includes('safetyCritical: true'),
    `${moduleId} must remain safety-critical`
  );
  assert(
    component.includes(`case '${moduleId}'`) ||
      component.includes('moduleTabs.wellControl.modules.map'),
    `${moduleId} must be represented in the workspace`
  );
}

for (const title of [
  'Shut-In Data',
  'Kill Sheet',
  'Driller’s Method',
  'Wait & Weight Method',
  'Volumetric Method',
  'Stripping / Snubbing',
  'Kick Tolerance',
  'BOP / Well-Control Equipment Status',
  'Well-Control Event Report'
]) {
  assert(
    englishMessages.moduleTitles &&
      Object.values(englishMessages.moduleTitles).includes(title),
    `English messages missing module title ${title}`
  );
}

for (const token of [
  'engineeringReviewConfirmed',
  'throw new Error',
  'well_control_events',
  'event_status',
  'pending_review',
  'approval_status',
  'source_trace',
  'TODO_SOURCE_REQUIRED'
]) {
  assert(persistence.includes(token), `Well control persistence missing ${token}`);
}

assert(
  genericPersistence.includes("'well_control_events'"),
  'Generic persistence table union must include well_control_events'
);

for (const token of [
  'WellControlEventDraft',
  'ShutInData',
  'WellControlApprovalWorkflow',
  'wellControlFormulaPlaceholders',
  'WELL_CONTROL_TODO_SOURCE_WARNING',
  'WELL_CONTROL_REVIEW_NOTICE'
]) {
  assert(domain.includes(token), `Domain model missing ${token}`);
}

for (const forbiddenFormula of [
  'killMudWeight(',
  'initialCirculatingPressure(',
  'finalCirculatingPressure(',
  'maasp(',
  'strokesToBit(',
  'bottomsUpStrokes('
]) {
  assert(
    !component.includes(forbiddenFormula) &&
      !domain.includes(forbiddenFormula) &&
      !persistence.includes(forbiddenFormula),
    `Advanced well-control formula must not be implemented yet: ${forbiddenFormula}`
  );
}

for (const requiredClass of [
  '.well-control-page',
  '.well-control-module',
  '.well-control-form-grid',
  '.well-control-review-confirmation',
  '.well-control-source-trace',
  '.well-control-approval',
  '.well-control-report'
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

assert(
  packageJson.scripts?.['smoke:well-control'],
  'package.json must expose smoke:well-control'
);

console.log(
  JSON.stringify(
    {
      wellControlWorkspace: true,
      modulesChecked: 9,
      safetyCriticalModules: true,
      reviewConfirmationGate: true,
      sourceTracePlaceholders: true,
      advancedWellControlFormulasImplemented: false
    },
    null,
    2
  )
);
