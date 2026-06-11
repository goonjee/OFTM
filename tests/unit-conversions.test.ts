import assert from 'node:assert/strict';
import test from 'node:test';

import {
  convertDensity,
  convertDiameter,
  convertLength,
  convertLinearWeight,
  convertPressure,
  convertUnit,
  convertVolume
} from '../lib/units/conversions.ts';
import {
  validateMudWeightRange,
  validatePositiveDepth,
  validatePositiveDiameter,
  validatePositiveVolume,
  validatePressureRange
} from '../lib/units/validation.ts';

const tolerance = 1e-9;

function approxEqual(actual: number, expected: number, epsilon = tolerance): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

test('converts ft to m and m to ft', () => {
  approxEqual(convertLength({value: 10, unit: 'ft'}, 'm').value, 3.048);
  approxEqual(convertLength({value: 3.048, unit: 'm'}, 'ft').value, 10);
});

test('converts in to mm and mm to in', () => {
  approxEqual(convertDiameter({value: 8.5, unit: 'in'}, 'mm').value, 215.9);
  approxEqual(convertDiameter({value: 215.9, unit: 'mm'}, 'in').value, 8.5);
});

test('converts bbl to m3 and m3 to bbl', () => {
  approxEqual(convertVolume({value: 1, unit: 'bbl'}, 'm3').value, 0.158987294928);
  approxEqual(convertVolume({value: 0.158987294928, unit: 'm3'}, 'bbl').value, 1);
});

test('converts gal to L and L to gal', () => {
  approxEqual(convertVolume({value: 1, unit: 'gal'}, 'L').value, 3.785411784);
  approxEqual(convertVolume({value: 3.785411784, unit: 'L'}, 'gal').value, 1);
});

test('converts psi to kPa, bar, MPa and back to psi', () => {
  approxEqual(convertPressure({value: 1, unit: 'psi'}, 'kPa').value, 6.894757293168);
  approxEqual(convertPressure({value: 1, unit: 'psi'}, 'bar').value, 0.06894757293168);
  approxEqual(convertPressure({value: 1, unit: 'psi'}, 'MPa').value, 0.006894757293168);
  approxEqual(convertPressure({value: 6.894757293168, unit: 'kPa'}, 'psi').value, 1);
  approxEqual(convertPressure({value: 0.06894757293168, unit: 'bar'}, 'psi').value, 1);
  approxEqual(convertPressure({value: 0.006894757293168, unit: 'MPa'}, 'psi').value, 1);
});

test('converts ppg to kg/m3 and kg/m3 to ppg', () => {
  approxEqual(convertDensity({value: 1, unit: 'ppg'}, 'kg/m3').value, 119.826427316704);
  approxEqual(convertDensity({value: 119.826427316704, unit: 'kg/m3'}, 'ppg').value, 1);
});

test('converts ppg to SG and SG to ppg', () => {
  approxEqual(convertDensity({value: 8.34540445201933, unit: 'ppg'}, 'SG').value, 1);
  approxEqual(convertDensity({value: 1, unit: 'SG'}, 'ppg').value, 8.34540445201933);
});

test('converts lb/ft to kg/m and kg/m to lb/ft', () => {
  approxEqual(convertLinearWeight({value: 1, unit: 'lb/ft'}, 'kg/m').value, 1.48816394356955);
  approxEqual(convertLinearWeight({value: 1.48816394356955, unit: 'kg/m'}, 'lb/ft').value, 1);
});

test('rejects incompatible unit families', () => {
  assert.throws(
    () => convertUnit({value: 1, unit: 'ft'}, 'psi'),
    /Units are not compatible/
  );
});

test('validates positive depth, diameter, and volume', () => {
  assert.equal(validatePositiveDepth({value: 1, unit: 'ft'}).valid, true);
  assert.equal(validatePositiveDepth({value: 0, unit: 'm'}).valid, false);
  assert.equal(validatePositiveDiameter({value: 1, unit: 'in'}).valid, true);
  assert.equal(validatePositiveDiameter({value: -1, unit: 'mm'}).valid, false);
  assert.equal(validatePositiveVolume({value: 1, unit: 'bbl'}).valid, true);
  assert.equal(validatePositiveVolume({value: 0, unit: 'm3'}).valid, false);
});

test('validates pressure and mud weight ranges', () => {
  assert.equal(
    validatePressureRange({value: 1000, unit: 'psi'}, {minKpa: 0, maxKpa: 10000}).valid,
    true
  );
  assert.equal(
    validatePressureRange({value: 2000, unit: 'psi'}, {minKpa: 0, maxKpa: 10000}).valid,
    false
  );
  assert.equal(
    validateMudWeightRange({value: 10, unit: 'ppg'}, {minPpg: 5, maxPpg: 20}).valid,
    true
  );
  assert.equal(
    validateMudWeightRange({value: 2, unit: 'ppg'}, {minPpg: 5, maxPpg: 20}).valid,
    false
  );
});
