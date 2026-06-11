import assert from 'node:assert/strict';
import test from 'node:test';

import {convertLength, convertVolume} from '../lib/units/conversions.ts';
import {
  calculateMudGroupVolumes,
  calculateTankVolumeBbl,
  type MudTank
} from '../lib/mud-system/volumes.ts';

const tolerance = 1e-9;

function approxEqual(actual: number, expected: number, epsilon = tolerance): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

test('calculates rectangular mud tank volume through the calculation engine', () => {
  const calculation = calculateTankVolumeBbl({
    id: 'rect-1',
    label: 'Rectangular pit',
    shape: 'rectangular',
    lengthFt: 10,
    widthFt: 8,
    currentLevelFt: 5,
    fluidType: 'Water-based mud',
    mudGroup: 'active_mud'
  });

  assert.ok(calculation.result);
  assert.equal(calculation.result.formula_id, 'IADC-TANK-RECT-VOL-001');
  assert.equal(calculation.result.unit, 'bbl');
  approxEqual(calculation.result.value, (10 * 8 * 5) / 5.615);
});

test('calculates vertical cylindrical mud tank volume through the calculation engine', () => {
  const calculation = calculateTankVolumeBbl({
    id: 'vertical-1',
    label: 'Vertical tank',
    shape: 'vertical_cylindrical',
    diameterFt: 10,
    currentLevelFt: 12,
    fluidType: 'Kill mud',
    mudGroup: 'kill_mud'
  });

  assert.ok(calculation.result);
  assert.equal(calculation.result.formula_id, 'IADC-TANK-CYL-VOL-001');
  approxEqual(calculation.result.value, (10 ** 2 / 7.148) * 12);
});

test('calculates horizontal cylindrical mud tank volume and preserves source warning', () => {
  const calculation = calculateTankVolumeBbl({
    id: 'horizontal-1',
    label: 'Horizontal brine tank',
    shape: 'horizontal_cylindrical',
    diameterFt: 10,
    lengthFt: 20,
    currentLevelFt: 5,
    fluidType: 'Brine',
    mudGroup: 'brine'
  });
  const radiusM = convertLength({value: 5, unit: 'ft'}, 'm').value;
  const lengthM = convertLength({value: 20, unit: 'ft'}, 'm').value;
  const expectedBbl = convertVolume(
    {value: (Math.PI * radiusM ** 2 * lengthM) / 2, unit: 'm3'},
    'bbl'
  ).value;

  assert.ok(calculation.result);
  assert.equal(calculation.result.formula_id, 'CALC-TANK-HORIZ-CYL-VOL-001');
  assert.ok(
    calculation.result.warnings.some((warning) =>
      warning.includes('TODO_SOURCE_REQUIRED')
    )
  );
  approxEqual(calculation.result.value, expectedBbl);
});

test('sums tank volumes by mud group', () => {
  const tanks: readonly MudTank[] = [
    {
      id: 'active-1',
      label: 'Active 1',
      shape: 'rectangular',
      lengthFt: 10,
      widthFt: 8,
      currentLevelFt: 5,
      fluidType: 'Mud',
      mudGroup: 'active_mud'
    },
    {
      id: 'active-2',
      label: 'Active 2',
      shape: 'vertical_cylindrical',
      diameterFt: 10,
      currentLevelFt: 12,
      fluidType: 'Mud',
      mudGroup: 'active_mud'
    },
    {
      id: 'water-1',
      label: 'Water 1',
      shape: 'rectangular',
      lengthFt: 6,
      widthFt: 6,
      currentLevelFt: 4,
      fluidType: 'Water',
      mudGroup: 'water'
    }
  ];
  const groups = calculateMudGroupVolumes(tanks);
  const activeMud = groups.find((group) => group.group === 'active_mud');
  const water = groups.find((group) => group.group === 'water');

  assert.ok(activeMud);
  assert.ok(water);
  assert.equal(activeMud.tankCount, 2);
  assert.equal(water.tankCount, 1);
  approxEqual(
    activeMud.volumeBbl,
    (10 * 8 * 5) / 5.615 + (10 ** 2 / 7.148) * 12
  );
  approxEqual(water.volumeBbl, (6 * 6 * 4) / 5.615);
});

test('returns validation error for invalid tank dimensions', () => {
  const calculation = calculateTankVolumeBbl({
    id: 'bad-horizontal',
    label: 'Bad horizontal tank',
    shape: 'horizontal_cylindrical',
    diameterFt: 8,
    lengthFt: 20,
    currentLevelFt: 9,
    fluidType: 'Brine',
    mudGroup: 'brine'
  });

  assert.equal(calculation.result, null);
  assert.match(calculation.error ?? '', /less than or equal to tank diameter/);
});
