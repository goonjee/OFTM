import assert from 'node:assert/strict';
import test from 'node:test';

import {
  calculateTheoreticalPumpOutputPerStroke,
  formatPumpOutputValue
} from '../lib/rig/pumpOutput.ts';

function approxEqual(actual: number, expected: number, epsilon = 1e-10): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

test('calculates efficiency-adjusted triplex pump output in oilfield units', () => {
  const result = calculateTheoreticalPumpOutputPerStroke({
    efficiencyPercent: 90,
    linerCount: 3,
    linerSize: {value: 6.5, unit: 'in'},
    outputUnit: 'bbl/stk',
    pumpType: 'Triplex',
    strokeLength: {value: 12, unit: 'in'}
  });

  const expectedCubicInches = Math.PI * (6.5 / 2) ** 2 * 12 * 3;
  const expectedBbl = (expectedCubicInches / (42 * 231)) * 0.9;

  approxEqual(result.value, expectedBbl);
  assert.equal(result.unit, 'bbl/stk');
  assert.equal(result.formula_id, 'CALC-PUMP-DISPLACEMENT-001');
  assert.equal(result.safetyCritical, true);
  assert.match(result.source_reference, /REF-SOURCE-NEUTRAL-GEOMETRY/);
  assert.match(result.warnings.join(' '), /TODO_SOURCE_REQUIRED/);
});

test('calculates pump output in SI units at 100 percent efficiency by default', () => {
  const result = calculateTheoreticalPumpOutputPerStroke({
    linerCount: 3,
    linerSize: {value: 165.1, unit: 'mm'},
    outputUnit: 'm3/stroke',
    pumpType: 'Triplex',
    strokeLength: {value: 304.8, unit: 'mm'}
  });

  const expectedM3 = Math.PI * (0.1651 / 2) ** 2 * 0.3048 * 3;

  approxEqual(result.value, expectedM3);
  assert.equal(formatPumpOutputValue(result.value), '0.01958');
});

test('supports quadruplex pump liner count', () => {
  const result = calculateTheoreticalPumpOutputPerStroke({
    efficiencyPercent: 95,
    linerCount: 4,
    linerSize: {value: 6, unit: 'in'},
    outputUnit: 'bbl/stk',
    pumpType: 'Quadruplex',
    strokeLength: {value: 12, unit: 'in'}
  });

  const expectedCubicInches = Math.PI * (6 / 2) ** 2 * 12 * 4;
  const expectedBbl = (expectedCubicInches / (42 * 231)) * 0.95;

  approxEqual(result.value, expectedBbl);
});

test('rejects invalid pump output inputs', () => {
  assert.throws(
    () =>
      calculateTheoreticalPumpOutputPerStroke({
        linerCount: 3,
        linerSize: {value: -6.5, unit: 'in'},
        outputUnit: 'bbl/stk',
        pumpType: 'Triplex',
        strokeLength: {value: 12, unit: 'in'}
      }),
    /Liner size must be a positive finite number/
  );

  assert.throws(
    () =>
      calculateTheoreticalPumpOutputPerStroke({
        linerCount: 2.5,
        linerSize: {value: 6.5, unit: 'in'},
        outputUnit: 'bbl/stk',
        pumpType: 'Triplex',
        strokeLength: {value: 12, unit: 'in'}
      }),
    /Number of liners must be a whole number/
  );

  assert.throws(
    () =>
      calculateTheoreticalPumpOutputPerStroke({
        efficiencyPercent: 105,
        linerCount: 3,
        linerSize: {value: 6.5, unit: 'in'},
        outputUnit: 'bbl/stk',
        pumpType: 'Triplex',
        strokeLength: {value: 12, unit: 'in'}
      }),
    /Pump efficiency must be less than or equal to 100%/
  );
});
