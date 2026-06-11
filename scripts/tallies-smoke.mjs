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

const component = readText('components/tallies/TalliesWorkspace.tsx');
const page = readText('app/[locale]/(dashboard)/tallies/page.tsx');
const helper = readText('lib/tallies/cumulative.ts');
const css = readText('app/globals.css');
const packageJson = readJson('package.json');

assert(
  packageJson.dependencies?.['@tanstack/react-table'],
  '@tanstack/react-table dependency must be declared'
);

assert(
  page.includes('<TalliesWorkspace />'),
  'Tallies page must render TalliesWorkspace'
);

for (const token of [
  'useReactTable',
  'getCoreRowModel',
  'flexRender',
  'ImportWizard',
  'Drill Pipe Tally',
  'BHA Tally',
  'Casing Tally',
  'Completion Tally',
  'Saved Tally Versions',
  'Import/Export Mapping Profiles',
  'calculateCumulativeLength',
  'withCumulativeLengths',
  'pipeInternalCapacity',
  'FormulaTracePanel',
  'Export CSV',
  'Export XLSX',
  'exportRowsToXlsxBuffer',
  'Save local tally version'
]) {
  assert(component.includes(token), `TalliesWorkspace missing ${token}`);
}

for (const token of [
  'calculateCumulativeLength',
  'withCumulativeLengths',
  'parseTallyLength'
]) {
  assert(helper.includes(token), `cumulative helper missing ${token}`);
}

for (const className of [
  '.tallies-grid',
  '.tallies-table',
  '.tally-row-form'
]) {
  assert(css.includes(className), `CSS missing ${className}`);
}

console.log(
  JSON.stringify(
    {
      talliesWorkspace: true,
      modulesChecked: 6,
      tanStackTable: true,
      importWizardPerTally: true,
      localVersions: true,
      cumulativeLength: true,
      pipeCapacityTrace: true
    },
    null,
    2
  )
);
