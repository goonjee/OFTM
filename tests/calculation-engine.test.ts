import assert from 'node:assert/strict';
import test from 'node:test';

import {
  annularCapacity,
  basicFlowRateFromPumpOutputAndSPM,
  cylindricalHoleCapacity,
  equivalentMudWeightFromPressure,
  horizontalCylindricalTankVolume,
  hydrostaticPressure,
  pipeInternalCapacity,
  pressureGradient,
  rectangularTankVolume,
  verticalCylindricalTankVolume
} from '../packages/calculation-engine/src/index.ts';
import {convertDensity, convertLength, convertPressure, convertVolume} from '../lib/units/conversions.ts';

const tolerance = 1e-9;

function approxEqual(actual: number, expected: number, epsilon = tolerance): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

function assertResultContract(result: {
  readonly formula_id: string;
  readonly formula_name: string;
  readonly source_reference: string;
  readonly input_summary: Record<string, unknown>;
  readonly warnings: readonly string[];
  readonly safetyCritical: boolean;
}) {
  assert.ok(result.formula_id.length > 0);
  assert.ok(result.formula_name.length > 0);
  assert.ok(result.source_reference.length > 0);
  assert.ok(result.input_summary);
  assert.ok(Array.isArray(result.warnings));
  assert.equal(result.safetyCritical, true);
}

test('hydrostaticPressure uses IADC field-unit formula and converts output units', () => {
  const result = hydrostaticPressure({
    mudDensity: {value: 10, unit: 'ppg'},
    trueVerticalDepth: {value: 10_000, unit: 'ft'}
  });

  assertResultContract(result);
  assert.equal(result.formula_id, 'IADC-HYDROSTATIC-001');
  assert.match(result.source_reference, /formula 11/);
  assert.equal(result.unit, 'psi');
  approxEqual(result.value, 5200);
  assert.deepEqual(result.warnings, []);

  const metricResult = hydrostaticPressure({
    mudDensity: convertDensity({value: 10, unit: 'ppg'}, 'kg/m3'),
    trueVerticalDepth: convertLength({value: 10_000, unit: 'ft'}, 'm'),
    outputUnit: 'kPa'
  });

  assert.equal(metricResult.unit, 'kPa');
  approxEqual(
    metricResult.value,
    convertPressure({value: 5200, unit: 'psi'}, 'kPa').value
  );
});

test('pressureGradient uses IADC field-unit coefficient and converts gradient units', () => {
  const result = pressureGradient({
    mudDensity: {value: 10, unit: 'ppg'}
  });

  assertResultContract(result);
  assert.equal(result.formula_id, 'IADC-GRADIENT-001');
  assert.match(result.source_reference, /formula 12/);
  assert.equal(result.unit, 'psi/ft');
  approxEqual(result.value, 0.52);

  const metricResult = pressureGradient({
    mudDensity: {value: 10, unit: 'ppg'},
    outputUnit: 'kPa/m'
  });

  assert.equal(metricResult.unit, 'kPa/m');
  approxEqual(
    metricResult.value,
    (0.52 * convertPressure({value: 1, unit: 'psi'}, 'kPa').value) /
      convertLength({value: 1, unit: 'ft'}, 'm').value
  );
});

test('equivalentMudWeightFromPressure calculates density from pressure and TVD', () => {
  const result = equivalentMudWeightFromPressure({
    pressure: {value: 5200, unit: 'psi'},
    trueVerticalDepth: {value: 10_000, unit: 'ft'}
  });

  assertResultContract(result);
  assert.equal(result.formula_id, 'IADC-EMW-001');
  assert.match(result.source_reference, /formula 15/);
  assert.equal(result.unit, 'ppg');
  approxEqual(result.value, 10);

  const metricResult = equivalentMudWeightFromPressure({
    pressure: convertPressure({value: 5200, unit: 'psi'}, 'kPa'),
    trueVerticalDepth: convertLength({value: 10_000, unit: 'ft'}, 'm'),
    outputUnit: 'kg/m3'
  });

  assert.equal(metricResult.unit, 'kg/m3');
  approxEqual(
    metricResult.value,
    convertDensity({value: 10, unit: 'ppg'}, 'kg/m3').value
  );
});

test('capacity functions calculate bbl/ft and m3/m from diameter inputs', () => {
  const hole = cylindricalHoleCapacity({
    holeDiameter: {value: 8.5, unit: 'in'}
  });

  assertResultContract(hole);
  assert.equal(hole.formula_id, 'IADC-HOLE-CAP-001');
  approxEqual(hole.value, 8.5 ** 2 / 1029.4);
  assert.ok(hole.warnings.some((warning) => warning.includes('TODO_SOURCE_REQUIRED')));

  const pipe = pipeInternalCapacity({
    internalDiameter: {value: 5, unit: 'in'}
  });

  assertResultContract(pipe);
  assert.equal(pipe.formula_id, 'IADC-TUBULAR-CAP-001');
  assert.match(pipe.source_reference, /formula 8/);
  approxEqual(pipe.value, 5 ** 2 / 1029.4);
  assert.deepEqual(pipe.warnings, []);

  const annulus = annularCapacity({
    innerDiameter: {value: 8.5, unit: 'in'},
    outerDiameter: {value: 5, unit: 'in'}
  });

  assertResultContract(annulus);
  assert.equal(annulus.formula_id, 'IADC-ANNULAR-CAP-001');
  assert.match(annulus.source_reference, /formula 9/);
  approxEqual(annulus.value, (8.5 ** 2 - 5 ** 2) / 1029.4);

  const metricPipe = pipeInternalCapacity({
    internalDiameter: {value: 127, unit: 'mm'},
    outputUnit: 'm3/m'
  });

  assert.equal(metricPipe.unit, 'm3/m');
  approxEqual(
    metricPipe.value,
    ((5 ** 2) / 1029.4) *
      (convertVolume({value: 1, unit: 'bbl'}, 'm3').value /
        convertLength({value: 1, unit: 'ft'}, 'm').value)
  );
});

test('tank volume functions calculate source-backed volumes and convert units', () => {
  const rectangular = rectangularTankVolume({
    length: {value: 10, unit: 'ft'},
    width: {value: 8, unit: 'ft'},
    height: {value: 5, unit: 'ft'}
  });

  assertResultContract(rectangular);
  assert.equal(rectangular.formula_id, 'IADC-TANK-RECT-VOL-001');
  assert.match(rectangular.source_reference, /formula 3/);
  assert.equal(rectangular.unit, 'bbl');
  approxEqual(rectangular.value, (10 * 8 * 5) / 5.615);

  const cylindrical = verticalCylindricalTankVolume({
    diameter: {value: 10, unit: 'ft'},
    height: {value: 12, unit: 'ft'}
  });

  assertResultContract(cylindrical);
  assert.equal(cylindrical.formula_id, 'IADC-TANK-CYL-VOL-001');
  assert.match(cylindrical.source_reference, /formulas 6 and 7/);
  approxEqual(cylindrical.value, (10 ** 2 / 7.148) * 12);

  const metricRectangular = rectangularTankVolume({
    length: convertLength({value: 10, unit: 'ft'}, 'm'),
    width: convertLength({value: 8, unit: 'ft'}, 'm'),
    height: convertLength({value: 5, unit: 'ft'}, 'm'),
    outputUnit: 'm3'
  });

  assert.equal(metricRectangular.unit, 'm3');
  approxEqual(
    metricRectangular.value,
    convertVolume({value: (10 * 8 * 5) / 5.615, unit: 'bbl'}, 'm3').value
  );

  const horizontal = horizontalCylindricalTankVolume({
    diameter: {value: 10, unit: 'ft'},
    length: {value: 20, unit: 'ft'},
    fluidHeight: {value: 5, unit: 'ft'}
  });

  const halfFullRadiusM = convertLength({value: 5, unit: 'ft'}, 'm').value;
  const horizontalLengthM = convertLength({value: 20, unit: 'ft'}, 'm').value;
  const halfFullVolumeM3 = (Math.PI * halfFullRadiusM ** 2 * horizontalLengthM) / 2;

  assertResultContract(horizontal);
  assert.equal(horizontal.formula_id, 'CALC-TANK-HORIZ-CYL-VOL-001');
  assert.match(horizontal.source_reference, /REF-SOURCE-NEUTRAL-GEOMETRY/);
  assert.ok(horizontal.warnings.some((warning) => warning.includes('TODO_SOURCE_REQUIRED')));
  assert.equal(horizontal.unit, 'bbl');
  approxEqual(
    horizontal.value,
    convertVolume({value: halfFullVolumeM3, unit: 'm3'}, 'bbl').value
  );

  const metricHorizontal = horizontalCylindricalTankVolume({
    diameter: {value: 2, unit: 'm'},
    length: {value: 4, unit: 'm'},
    fluidHeight: {value: 1, unit: 'm'},
    outputUnit: 'm3'
  });

  assert.equal(metricHorizontal.unit, 'm3');
  approxEqual(metricHorizontal.value, 2 * Math.PI);
});

test('basicFlowRateFromPumpOutputAndSPM multiplies pump output and strokes per minute', () => {
  const result = basicFlowRateFromPumpOutputAndSPM({
    pumpOutput: {value: 0.1, unit: 'bbl/stk'},
    pumpSpeed: {value: 50, unit: 'SPM'}
  });

  assertResultContract(result);
  assert.equal(result.formula_id, 'CALC-PUMP-FLOW-001');
  assert.equal(result.unit, 'bbl/min');
  approxEqual(result.value, 5);
  assert.ok(result.warnings.some((warning) => warning.includes('TODO_SOURCE_REQUIRED')));

  const gpmResult = basicFlowRateFromPumpOutputAndSPM({
    pumpOutput: {value: 0.1, unit: 'bbl/stk'},
    pumpSpeed: {value: 50, unit: 'strokes/min'},
    outputUnit: 'gpm'
  });

  assert.equal(gpmResult.unit, 'gpm');
  approxEqual(gpmResult.value, convertVolume({value: 5, unit: 'bbl'}, 'gal').value);
});

test('calculation functions reject invalid inputs', () => {
  assert.throws(
    () =>
      hydrostaticPressure({
        mudDensity: {value: 0, unit: 'ppg'},
        trueVerticalDepth: {value: 10_000, unit: 'ft'}
      }),
    /Mud density/
  );
  assert.throws(
    () =>
      pressureGradient({
        mudDensity: {value: Number.NaN, unit: 'ppg'}
      }),
    /Mud density/
  );
  assert.throws(
    () =>
      equivalentMudWeightFromPressure({
        pressure: {value: -1, unit: 'psi'},
        trueVerticalDepth: {value: 10_000, unit: 'ft'}
      }),
    /Pressure/
  );
  assert.throws(
    () =>
      annularCapacity({
        innerDiameter: {value: 5, unit: 'in'},
        outerDiameter: {value: 8.5, unit: 'in'}
      }),
    /greater than outer diameter/
  );
  assert.throws(
    () =>
      rectangularTankVolume({
        length: {value: 0, unit: 'ft'},
        width: {value: 8, unit: 'ft'},
        height: {value: 5, unit: 'ft'}
      }),
    /Tank length/
  );
  assert.throws(
    () =>
      verticalCylindricalTankVolume({
        diameter: {value: 10, unit: 'ft'},
        height: {value: -12, unit: 'ft'}
      }),
    /Tank height/
  );
  assert.throws(
    () =>
      horizontalCylindricalTankVolume({
        diameter: {value: 5, unit: 'ft'},
        length: {value: 10, unit: 'ft'},
        fluidHeight: {value: 6, unit: 'ft'}
      }),
    /less than or equal to tank diameter/
  );
  assert.throws(
    () =>
      horizontalCylindricalTankVolume({
        diameter: {value: 5, unit: 'ft'},
        length: {value: 10, unit: 'ft'},
        fluidHeight: {value: 0, unit: 'ft'}
      }),
    /Tank fluid height/
  );
  assert.throws(
    () =>
      basicFlowRateFromPumpOutputAndSPM({
        pumpOutput: {value: 0.1, unit: 'bbl/stk'},
        pumpSpeed: {value: 0, unit: 'SPM'}
      }),
    /Pump speed/
  );
});
