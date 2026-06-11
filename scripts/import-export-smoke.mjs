import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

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

const packageJson = readJson('package.json');
const wizard = readText('components/tables/ImportWizard.tsx');
const mappingStep = readText('components/tables/ColumnMappingStep.tsx');
const previewTable = readText('components/tables/ImportPreviewTable.tsx');
const parseCsv = readText('lib/import-export/parseCsv.ts');
const parseXlsx = readText('lib/import-export/parseXlsx.ts');
const validators = readText('lib/import-export/validators.ts');
const columnMapper = readText('lib/import-export/columnMapper.ts');
const css = readText('app/globals.css');

assert(packageJson.dependencies?.papaparse, 'papaparse dependency must be declared');
assert(!packageJson.dependencies?.xlsx, 'xlsx dependency must remain disabled');

for (const token of [
  'parseCsvFile',
  "import('papaparse')",
  'exportRowsToCsv',
  'exportRowsToCsvWithPapa'
]) {
  assert(parseCsv.includes(token), `parseCsv missing ${token}`);
}

for (const token of ['XLSX_DISABLED_MESSAGE', 'loadXlsxWorkbook', 'parseXlsxFile', 'exportRowsToXlsxBuffer']) {
  assert(parseXlsx.includes(token), `parseXlsx disabled stub missing ${token}`);
}
assert(!parseXlsx.includes("import('xlsx')"), 'parseXlsx must not import the disabled xlsx package');

for (const token of [
  'suggestColumnMappings',
  'createMappingProfile',
  'applyMappingProfile',
  'getMissingRequiredMappings'
]) {
  assert(columnMapper.includes(token), `columnMapper missing ${token}`);
}

for (const token of [
  'detectNumberFormat',
  'parseLocalizedNumber',
  'validateMappedRows',
  'rowValidators',
  'convertUnit'
]) {
  assert(validators.includes(token), `validators missing ${token}`);
}

for (const token of [
  'upload',
  'preview',
  'mapping',
  'validation',
  'confirm',
  'loadMockRows',
  'saveMappingProfile',
  'exportValidatedRows',
  'localStorage'
]) {
  assert(wizard.includes(token), `ImportWizard missing ${token}`);
}

for (const token of ['sourceUnit', 'targetUnit', 'selected', 'profiles']) {
  assert(mappingStep.includes(token), `ColumnMappingStep missing ${token}`);
}

for (const token of ['issues', 'maxRows', 'setup-table']) {
  assert(previewTable.includes(token), `ImportPreviewTable missing ${token}`);
}

for (const className of [
  '.import-wizard',
  '.import-steps',
  '.import-panel',
  '.import-mapping-table',
  '.import-preview-table'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

console.log(
  JSON.stringify(
    {
      importExportInfrastructure: true,
      parsers: ['csv'],
      xlsxDisabled: true,
      wizardFlowSteps: 5,
      mappingProfiles: true,
      unitNormalization: true,
      csvExport: true,
      xlsxExport: false
    },
    null,
    2
  )
);
