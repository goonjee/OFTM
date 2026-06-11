import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function getRegisterRow(register, formulaId) {
  const row = register
    .split('\n')
    .find((line) => line.startsWith(`| ${formulaId} |`));

  assert(row, `${formulaId} missing from FORMULA_REGISTER.md`);
  return row;
}

const register = readText('docs/FORMULA_REGISTER.md');
const formulas = readText('packages/calculation-engine/src/formulas.ts');
const index = readText('packages/calculation-engine/src/index.ts');
const types = readText('packages/calculation-engine/src/types.ts');
const wellControlDomain = readText('packages/domain/src/well-control.ts');
const wellControlPersistence = readText('lib/supabase/wellControlPersistence.ts');

const gatedFormulaIds = [
  'IADC-KMW-001',
  'IADC-ICP-001',
  'IADC-FCP-001',
  'IADC-MAASP-MACP-001',
  'IADC-STROKES-BIT-001',
  'IADC-BOTTOMS-UP-STROKES-001'
];

for (const formulaId of gatedFormulaIds) {
  const row = getRegisterRow(register, formulaId);
  assert(row.includes('| Source-gated |'), `${formulaId} must be source-gated`);
  assert(row.includes('TODO_SOURCE_REQUIRED'), `${formulaId} must require source verification`);
}

for (const forbiddenToken of [
  'killMudWeight',
  'initialCirculatingPressure',
  'finalCirculatingPressure',
  'maasp',
  'masp',
  'strokesToBit',
  'bottomsUpStrokes'
]) {
  assert(!formulas.includes(`function ${forbiddenToken}`), `${forbiddenToken} must not be implemented yet`);
  assert(!index.includes(`${forbiddenToken},`), `${forbiddenToken} must not be exported yet`);
  assert(!types.includes(`${forbiddenToken}`), `${forbiddenToken} input types must not be added yet`);
}

for (const placeholder of [
  'kill_mud_weight',
  'initial_circulating_pressure',
  'final_circulating_pressure',
  'maasp',
  'strokes_to_bit',
  'bottoms_up_strokes'
]) {
  assert(
    wellControlDomain.includes(`'${placeholder}'`),
    `Well Control source trace missing ${placeholder}`
  );
  assert(
    wellControlPersistence.includes(`'${placeholder}'`),
    `Well Control persistence TODO list missing ${placeholder}`
  );
}

console.log(
  JSON.stringify(
    {
      verifiedBatchImplemented: false,
      gatedFormulaIds,
      reason:
        'FORMULA_REGISTER.md lacks exact source locations, rounding rules, and reviewed examples for the requested batch.'
    },
    null,
    2
  )
);
