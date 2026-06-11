import {describe, expect, it} from 'vitest';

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

function expectClose(actual: number, expected: number, epsilon = tolerance) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon);
}

function expectContract(result: {
  readonly formula_id: string;
  readonly formula_name: string;
  readonly source_reference: string;
  readonly input_summary: Record<string, unknown>;
  readonly warnings: readonly string[];
  readonly safetyCritical: boolean;
}) {
  expect(result.formula_id.length).toBeGreaterThan(0);
  expect(result.formula_name.length).toBeGreaterThan(0);
  expect(result.source_reference.length).toBeGreaterThan(0);
  expect(result.input_summary).toBeTruthy();
  expect(Array.isArray(result.warnings)).toBe(true);
  expect(result.safetyCritical).toBe(true);
}

describe('calculation engine formulas', () => {
  it('calculates hydrostatic pressure and converts output units', () => {
    const result = hydrostaticPressure({
      mudDensity: {value: 10, unit: 'ppg'},
      trueVerticalDepth: {value: 10_000, unit: 'ft'}
    });

    expectContract(result);
    expect(result.formula_id).toBe('IADC-HYDROSTATIC-001');
    expect(result.source_reference).toContain('formula 11');
    expect(result.unit).toBe('psi');
    expectClose(result.value, 5200);

    const metricResult = hydrostaticPressure({
      mudDensity: convertDensity({value: 10, unit: 'ppg'}, 'kg/m3'),
      trueVerticalDepth: convertLength({value: 10_000, unit: 'ft'}, 'm'),
      outputUnit: 'kPa'
    });

    expect(metricResult.unit).toBe('kPa');
    expectClose(
      metricResult.value,
      convertPressure({value: 5200, unit: 'psi'}, 'kPa').value
    );
  });

  it('calculates pressure gradient and equivalent mud weight', () => {
    const gradient = pressureGradient({
      mudDensity: {value: 10, unit: 'ppg'},
      outputUnit: 'kPa/m'
    });

    expectContract(gradient);
    expect(gradient.formula_id).toBe('IADC-GRADIENT-001');
    expectClose(
      gradient.value,
      (0.52 * convertPressure({value: 1, unit: 'psi'}, 'kPa').value) /
        convertLength({value: 1, unit: 'ft'}, 'm').value
    );

    const emw = equivalentMudWeightFromPressure({
      pressure: convertPressure({value: 5200, unit: 'psi'}, 'kPa'),
      trueVerticalDepth: convertLength({value: 10_000, unit: 'ft'}, 'm'),
      outputUnit: 'kg/m3'
    });

    expectContract(emw);
    expect(emw.formula_id).toBe('IADC-EMW-001');
    expectClose(emw.value, convertDensity({value: 10, unit: 'ppg'}, 'kg/m3').value);
  });

  it('calculates hole, pipe, and annular capacities', () => {
    const hole = cylindricalHoleCapacity({
      holeDiameter: {value: 8.5, unit: 'in'}
    });
    expectContract(hole);
    expect(hole.warnings.join(' ')).toContain('TODO_SOURCE_REQUIRED');
    expectClose(hole.value, 8.5 ** 2 / 1029.4);

    const pipe = pipeInternalCapacity({
      internalDiameter: {value: 5, unit: 'in'}
    });
    expectContract(pipe);
    expectClose(pipe.value, 5 ** 2 / 1029.4);

    const annulus = annularCapacity({
      innerDiameter: {value: 8.5, unit: 'in'},
      outerDiameter: {value: 5, unit: 'in'}
    });
    expectContract(annulus);
    expectClose(annulus.value, (8.5 ** 2 - 5 ** 2) / 1029.4);
  });

  it('calculates tank volumes and pump flow rate', () => {
    const rectangular = rectangularTankVolume({
      length: {value: 10, unit: 'ft'},
      width: {value: 8, unit: 'ft'},
      height: {value: 5, unit: 'ft'}
    });
    expectContract(rectangular);
    expectClose(rectangular.value, (10 * 8 * 5) / 5.615);

    const cylindrical = verticalCylindricalTankVolume({
      diameter: {value: 10, unit: 'ft'},
      height: {value: 12, unit: 'ft'}
    });
    expectContract(cylindrical);
    expectClose(cylindrical.value, (10 ** 2 / 7.148) * 12);

    const horizontal = horizontalCylindricalTankVolume({
      diameter: {value: 10, unit: 'ft'},
      length: {value: 20, unit: 'ft'},
      fluidHeight: {value: 5, unit: 'ft'}
    });
    const halfFullRadiusM = convertLength({value: 5, unit: 'ft'}, 'm').value;
    const horizontalLengthM = convertLength({value: 20, unit: 'ft'}, 'm').value;
    const halfFullVolumeM3 =
      (Math.PI * halfFullRadiusM ** 2 * horizontalLengthM) / 2;
    expectContract(horizontal);
    expect(horizontal.formula_id).toBe('CALC-TANK-HORIZ-CYL-VOL-001');
    expect(horizontal.source_reference).toContain('REF-SOURCE-NEUTRAL-GEOMETRY');
    expect(horizontal.warnings.join(' ')).toContain('TODO_SOURCE_REQUIRED');
    expectClose(
      horizontal.value,
      convertVolume({value: halfFullVolumeM3, unit: 'm3'}, 'bbl').value
    );

    const metricHorizontal = horizontalCylindricalTankVolume({
      diameter: {value: 2, unit: 'm'},
      length: {value: 4, unit: 'm'},
      fluidHeight: {value: 1, unit: 'm'},
      outputUnit: 'm3'
    });
    expect(metricHorizontal.unit).toBe('m3');
    expectClose(metricHorizontal.value, 2 * Math.PI);

    const flow = basicFlowRateFromPumpOutputAndSPM({
      pumpOutput: {value: 0.1, unit: 'bbl/stk'},
      pumpSpeed: {value: 50, unit: 'SPM'},
      outputUnit: 'gpm'
    });
    expectContract(flow);
    expect(flow.warnings.join(' ')).toContain('TODO_SOURCE_REQUIRED');
    expectClose(flow.value, convertVolume({value: 5, unit: 'bbl'}, 'gal').value);
  });

  it('rejects invalid inputs', () => {
    expect(() =>
      hydrostaticPressure({
        mudDensity: {value: 0, unit: 'ppg'},
        trueVerticalDepth: {value: 10_000, unit: 'ft'}
      })
    ).toThrow(/Mud density/);

    expect(() =>
      annularCapacity({
        innerDiameter: {value: 5, unit: 'in'},
        outerDiameter: {value: 8.5, unit: 'in'}
      })
    ).toThrow(/greater than outer diameter/);

    expect(() =>
      horizontalCylindricalTankVolume({
        diameter: {value: 5, unit: 'ft'},
        length: {value: 10, unit: 'ft'},
        fluidHeight: {value: 6, unit: 'ft'}
      })
    ).toThrow(/less than or equal to tank diameter/);

    expect(() =>
      basicFlowRateFromPumpOutputAndSPM({
        pumpOutput: {value: 0.1, unit: 'bbl/stk'},
        pumpSpeed: {value: 0, unit: 'SPM'}
      })
    ).toThrow(/Pump speed/);
  });
});
