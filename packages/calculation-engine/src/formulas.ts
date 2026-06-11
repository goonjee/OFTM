import {
  convertDensity,
  convertDiameter,
  convertLength,
  convertPressure,
  convertVolume
} from '../../../lib/units/conversions.ts';
import type {
  AnnularCapacityInput,
  BasicFlowRateFromPumpOutputAndSpmInput,
  CalculationResult,
  CapacityUnit,
  CylindricalHoleCapacityInput,
  EquivalentMudWeightFromPressureInput,
  FlowRateUnit,
  HorizontalCylindricalTankVolumeInput,
  HydrostaticPressureInput,
  MeasuredValue,
  PipeInternalCapacityInput,
  PressureGradientInput,
  PressureGradientUnit,
  PumpOutputUnit,
  RectangularTankVolumeInput,
  VerticalCylindricalTankVolumeInput
} from './types.ts';
import type {DensityUnit, PressureUnit, VolumeUnit} from '../../../lib/units/units.ts';

type FormulaDefinition = {
  readonly formula_id: string;
  readonly formula_name: string;
  readonly source_reference: string;
  readonly safetyCritical: boolean;
  readonly warnings?: readonly string[];
};

const iadcFieldRev3 =
  'REF-IADC-WSP-FIELD: IADC WellSharp Formula Sheet - Field Units, Revision 3, 07 May 2018';

const todoSourceRequired =
  'TODO_SOURCE_REQUIRED: confirm source applicability, assumptions, and review status before field use.';

const pumpCalibrationWarning =
  'TODO_SOURCE_REQUIRED: pump output must come from a verified pump calibration or source-backed rig setup record before operational use.';

const horizontalTankCalibrationWarning =
  'TODO_SOURCE_REQUIRED: horizontal cylindrical tank geometry must be verified against field tank strapping/calibration tables before operational use.';

const formulas = {
  hydrostaticPressure: {
    formula_id: 'IADC-HYDROSTATIC-001',
    formula_name: 'Hydrostatic pressure',
    source_reference: `${iadcFieldRev3}, page 2, formula 11.`,
    safetyCritical: true
  },
  pressureGradient: {
    formula_id: 'IADC-GRADIENT-001',
    formula_name: 'Hydrostatic pressure gradient',
    source_reference: `${iadcFieldRev3}, page 2, formula 12.`,
    safetyCritical: true
  },
  equivalentMudWeightFromPressure: {
    formula_id: 'IADC-EMW-001',
    formula_name: 'Equivalent mud weight from pressure and TVD',
    source_reference: `${iadcFieldRev3}, page 3, formula 15.`,
    safetyCritical: true
  },
  cylindricalHoleCapacity: {
    formula_id: 'IADC-HOLE-CAP-001',
    formula_name: 'Cylindrical hole capacity',
    source_reference: `${iadcFieldRev3}, page 2, formula 8 adapted to open-hole diameter; TODO_SOURCE_REQUIRED for explicit open-hole source wording.`,
    safetyCritical: true,
    warnings: [todoSourceRequired]
  },
  pipeInternalCapacity: {
    formula_id: 'IADC-TUBULAR-CAP-001',
    formula_name: 'Pipe internal capacity',
    source_reference: `${iadcFieldRev3}, page 2, formula 8.`,
    safetyCritical: true
  },
  annularCapacity: {
    formula_id: 'IADC-ANNULAR-CAP-001',
    formula_name: 'Annular capacity',
    source_reference: `${iadcFieldRev3}, page 2, formula 9.`,
    safetyCritical: true
  },
  rectangularTankVolume: {
    formula_id: 'IADC-TANK-RECT-VOL-001',
    formula_name: 'Rectangular tank volume',
    source_reference: `${iadcFieldRev3}, page 2, formula 3.`,
    safetyCritical: true
  },
  verticalCylindricalTankVolume: {
    formula_id: 'IADC-TANK-CYL-VOL-001',
    formula_name: 'Vertical cylindrical tank volume',
    source_reference: `${iadcFieldRev3}, page 2, formulas 6 and 7.`,
    safetyCritical: true
  },
  horizontalCylindricalTankVolume: {
    formula_id: 'CALC-TANK-HORIZ-CYL-VOL-001',
    formula_name: 'Horizontal cylindrical tank volume',
    source_reference:
      'REF-SOURCE-NEUTRAL-GEOMETRY: circular segment geometry for a horizontal cylinder; TODO_SOURCE_REQUIRED for field tank strapping/calibration applicability.',
    safetyCritical: true,
    warnings: [horizontalTankCalibrationWarning]
  },
  basicFlowRateFromPumpOutputAndSPM: {
    formula_id: 'CALC-PUMP-FLOW-001',
    formula_name: 'Basic flow rate from pump output and SPM',
    source_reference:
      'REF-SOURCE-NEUTRAL-ARITHMETIC: Source-neutral unit arithmetic; pump output source/calibration required.',
    safetyCritical: true,
    warnings: [pumpCalibrationWarning]
  }
} as const satisfies Record<string, FormulaDefinition>;

function assertPositiveFinite(input: MeasuredValue<string>, label: string): void {
  if (!Number.isFinite(input.value) || input.value <= 0) {
    throw new RangeError(`${label} must be a positive finite number.`);
  }
}

function makeResult<Unit extends string>(
  definition: FormulaDefinition,
  value: number,
  unit: Unit,
  input_summary: Record<string, unknown>
): CalculationResult<Unit> {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${definition.formula_name} result must be finite.`);
  }

  return {
    value,
    unit,
    formula_id: definition.formula_id,
    formula_name: definition.formula_name,
    source_reference: definition.source_reference,
    input_summary,
    warnings: definition.warnings ?? [],
    safetyCritical: definition.safetyCritical
  };
}

function convertPressureGradient(
  value: number,
  fromUnit: PressureGradientUnit,
  toUnit: PressureGradientUnit
): number {
  if (fromUnit === toUnit) {
    return value;
  }

  const kpaPerPsi = convertPressure({value: 1, unit: 'psi'}, 'kPa').value;
  const metersPerFoot = convertLength({value: 1, unit: 'ft'}, 'm').value;

  if (fromUnit === 'psi/ft') {
    return (value * kpaPerPsi) / metersPerFoot;
  }

  return (value * metersPerFoot) / kpaPerPsi;
}

function convertCapacity(
  value: number,
  fromUnit: CapacityUnit,
  toUnit: CapacityUnit
): number {
  if (fromUnit === toUnit) {
    return value;
  }

  const cubicMetersPerBbl = convertVolume({value: 1, unit: 'bbl'}, 'm3').value;
  const metersPerFoot = convertLength({value: 1, unit: 'ft'}, 'm').value;

  if (fromUnit === 'bbl/ft') {
    return (value * cubicMetersPerBbl) / metersPerFoot;
  }

  return (value * metersPerFoot) / cubicMetersPerBbl;
}

function convertPumpOutputToBblPerStroke(
  input: MeasuredValue<PumpOutputUnit>
): number {
  if (input.unit === 'bbl/stk') {
    return input.value;
  }

  return convertVolume({value: input.value, unit: 'm3'}, 'bbl').value;
}

function convertFlowRateFromBblPerMinute(
  value: number,
  outputUnit: FlowRateUnit
): number {
  if (outputUnit === 'bbl/min') {
    return value;
  }

  if (outputUnit === 'm3/min') {
    return convertVolume({value, unit: 'bbl'}, 'm3').value;
  }

  return convertVolume({value, unit: 'bbl'}, 'gal').value;
}

function summarizeInputs(
  original: Record<string, unknown>,
  canonical: Record<string, unknown>,
  formulaBasis: Record<string, unknown>
): Record<string, unknown> {
  return {
    original,
    canonical,
    formula_basis: formulaBasis
  };
}

export function hydrostaticPressure({
  mudDensity,
  outputUnit = 'psi',
  trueVerticalDepth
}: HydrostaticPressureInput): CalculationResult<PressureUnit> {
  assertPositiveFinite(mudDensity, 'Mud density');
  assertPositiveFinite(trueVerticalDepth, 'True vertical depth');

  const mudDensityPpg = convertDensity(mudDensity, 'ppg').value;
  const trueVerticalDepthFt = convertLength(trueVerticalDepth, 'ft').value;
  const pressurePsi = mudDensityPpg * 0.052 * trueVerticalDepthFt;
  const output = convertPressure({value: pressurePsi, unit: 'psi'}, outputUnit);

  return makeResult(formulas.hydrostaticPressure, output.value, output.unit, {
    ...summarizeInputs(
      {mudDensity, trueVerticalDepth},
      {
        mudDensity: convertDensity(mudDensity, 'kg/m3'),
        trueVerticalDepth: convertLength(trueVerticalDepth, 'm')
      },
      {
        mudDensity: {value: mudDensityPpg, unit: 'ppg'},
        trueVerticalDepth: {value: trueVerticalDepthFt, unit: 'ft'},
        coefficient: {value: 0.052, unit: 'psi/ft/ppg'}
      }
    )
  });
}

export function pressureGradient({
  mudDensity,
  outputUnit = 'psi/ft'
}: PressureGradientInput): CalculationResult<PressureGradientUnit> {
  assertPositiveFinite(mudDensity, 'Mud density');

  const mudDensityPpg = convertDensity(mudDensity, 'ppg').value;
  const gradientPsiPerFoot = mudDensityPpg * 0.052;

  return makeResult(
    formulas.pressureGradient,
    convertPressureGradient(gradientPsiPerFoot, 'psi/ft', outputUnit),
    outputUnit,
    summarizeInputs(
      {mudDensity},
      {mudDensity: convertDensity(mudDensity, 'kg/m3')},
      {
        mudDensity: {value: mudDensityPpg, unit: 'ppg'},
        coefficient: {value: 0.052, unit: 'psi/ft/ppg'}
      }
    )
  );
}

export function equivalentMudWeightFromPressure({
  outputUnit = 'ppg',
  pressure,
  trueVerticalDepth
}: EquivalentMudWeightFromPressureInput): CalculationResult<DensityUnit> {
  assertPositiveFinite(pressure, 'Pressure');
  assertPositiveFinite(trueVerticalDepth, 'True vertical depth');

  const pressurePsi = convertPressure(pressure, 'psi').value;
  const trueVerticalDepthFt = convertLength(trueVerticalDepth, 'ft').value;
  const equivalentMudWeightPpg = pressurePsi / 0.052 / trueVerticalDepthFt;
  const output = convertDensity(
    {value: equivalentMudWeightPpg, unit: 'ppg'},
    outputUnit
  );

  return makeResult(
    formulas.equivalentMudWeightFromPressure,
    output.value,
    output.unit,
    summarizeInputs(
      {pressure, trueVerticalDepth},
      {
        pressure: convertPressure(pressure, 'kPa'),
        trueVerticalDepth: convertLength(trueVerticalDepth, 'm')
      },
      {
        pressure: {value: pressurePsi, unit: 'psi'},
        trueVerticalDepth: {value: trueVerticalDepthFt, unit: 'ft'},
        coefficient: {value: 0.052, unit: 'psi/ft/ppg'}
      }
    )
  );
}

export function cylindricalHoleCapacity({
  holeDiameter,
  outputUnit = 'bbl/ft'
}: CylindricalHoleCapacityInput): CalculationResult<CapacityUnit> {
  assertPositiveFinite(holeDiameter, 'Hole diameter');

  const holeDiameterIn = convertDiameter(holeDiameter, 'in').value;
  const capacityBblPerFoot = holeDiameterIn ** 2 / 1029.4;

  return makeResult(
    formulas.cylindricalHoleCapacity,
    convertCapacity(capacityBblPerFoot, 'bbl/ft', outputUnit),
    outputUnit,
    summarizeInputs(
      {holeDiameter},
      {holeDiameter: convertDiameter(holeDiameter, 'mm')},
      {
        holeDiameter: {value: holeDiameterIn, unit: 'in'},
        denominator: {value: 1029.4, unit: 'in2-ft/bbl'}
      }
    )
  );
}

export function pipeInternalCapacity({
  internalDiameter,
  outputUnit = 'bbl/ft'
}: PipeInternalCapacityInput): CalculationResult<CapacityUnit> {
  assertPositiveFinite(internalDiameter, 'Internal diameter');

  const internalDiameterIn = convertDiameter(internalDiameter, 'in').value;
  const capacityBblPerFoot = internalDiameterIn ** 2 / 1029.4;

  return makeResult(
    formulas.pipeInternalCapacity,
    convertCapacity(capacityBblPerFoot, 'bbl/ft', outputUnit),
    outputUnit,
    summarizeInputs(
      {internalDiameter},
      {internalDiameter: convertDiameter(internalDiameter, 'mm')},
      {
        internalDiameter: {value: internalDiameterIn, unit: 'in'},
        denominator: {value: 1029.4, unit: 'in2-ft/bbl'}
      }
    )
  );
}

export function annularCapacity({
  innerDiameter,
  outerDiameter,
  outputUnit = 'bbl/ft'
}: AnnularCapacityInput): CalculationResult<CapacityUnit> {
  assertPositiveFinite(innerDiameter, 'Inner diameter');
  assertPositiveFinite(outerDiameter, 'Outer diameter');

  const innerDiameterIn = convertDiameter(innerDiameter, 'in').value;
  const outerDiameterIn = convertDiameter(outerDiameter, 'in').value;

  if (innerDiameterIn <= outerDiameterIn) {
    throw new RangeError(
      'Inner diameter must be greater than outer diameter for annular capacity.'
    );
  }

  const capacityBblPerFoot =
    (innerDiameterIn ** 2 - outerDiameterIn ** 2) / 1029.4;

  return makeResult(
    formulas.annularCapacity,
    convertCapacity(capacityBblPerFoot, 'bbl/ft', outputUnit),
    outputUnit,
    summarizeInputs(
      {innerDiameter, outerDiameter},
      {
        innerDiameter: convertDiameter(innerDiameter, 'mm'),
        outerDiameter: convertDiameter(outerDiameter, 'mm')
      },
      {
        innerDiameter: {value: innerDiameterIn, unit: 'in'},
        outerDiameter: {value: outerDiameterIn, unit: 'in'},
        denominator: {value: 1029.4, unit: 'in2-ft/bbl'}
      }
    )
  );
}

export function rectangularTankVolume({
  height,
  length,
  outputUnit = 'bbl',
  width
}: RectangularTankVolumeInput): CalculationResult<VolumeUnit> {
  assertPositiveFinite(length, 'Tank length');
  assertPositiveFinite(width, 'Tank width');
  assertPositiveFinite(height, 'Tank height');

  const lengthFt = convertLength(length, 'ft').value;
  const widthFt = convertLength(width, 'ft').value;
  const heightFt = convertLength(height, 'ft').value;
  const volumeBbl = (lengthFt * widthFt * heightFt) / 5.615;
  const output = convertVolume({value: volumeBbl, unit: 'bbl'}, outputUnit);

  return makeResult(
    formulas.rectangularTankVolume,
    output.value,
    output.unit,
    summarizeInputs(
      {height, length, width},
      {
        height: convertLength(height, 'm'),
        length: convertLength(length, 'm'),
        width: convertLength(width, 'm')
      },
      {
        height: {value: heightFt, unit: 'ft'},
        length: {value: lengthFt, unit: 'ft'},
        width: {value: widthFt, unit: 'ft'},
        divisor: {value: 5.615, unit: 'ft3/bbl'}
      }
    )
  );
}

export function verticalCylindricalTankVolume({
  diameter,
  height,
  outputUnit = 'bbl'
}: VerticalCylindricalTankVolumeInput): CalculationResult<VolumeUnit> {
  assertPositiveFinite(diameter, 'Tank diameter');
  assertPositiveFinite(height, 'Tank height');

  const diameterFt = convertLength(diameter, 'ft').value;
  const heightFt = convertLength(height, 'ft').value;
  const capacityBblPerFoot = diameterFt ** 2 / 7.148;
  const volumeBbl = capacityBblPerFoot * heightFt;
  const output = convertVolume({value: volumeBbl, unit: 'bbl'}, outputUnit);

  return makeResult(
    formulas.verticalCylindricalTankVolume,
    output.value,
    output.unit,
    summarizeInputs(
      {diameter, height},
      {
        diameter: convertLength(diameter, 'm'),
        height: convertLength(height, 'm')
      },
      {
        diameter: {value: diameterFt, unit: 'ft'},
        height: {value: heightFt, unit: 'ft'},
        capacity: {value: capacityBblPerFoot, unit: 'bbl/ft'},
        denominator: {value: 7.148, unit: 'ft2-ft/bbl'}
      }
    )
  );
}

export function horizontalCylindricalTankVolume({
  diameter,
  fluidHeight,
  length,
  outputUnit = 'bbl'
}: HorizontalCylindricalTankVolumeInput): CalculationResult<VolumeUnit> {
  assertPositiveFinite(diameter, 'Tank diameter');
  assertPositiveFinite(length, 'Tank length');
  assertPositiveFinite(fluidHeight, 'Tank fluid height');

  const diameterM = convertLength(diameter, 'm').value;
  const lengthM = convertLength(length, 'm').value;
  const fluidHeightM = convertLength(fluidHeight, 'm').value;

  if (fluidHeightM > diameterM) {
    throw new RangeError(
      'Tank fluid height must be less than or equal to tank diameter.'
    );
  }

  const radiusM = diameterM / 2;
  const acosInput = Math.max(
    -1,
    Math.min(1, (radiusM - fluidHeightM) / radiusM)
  );
  const segmentRadicand = Math.max(
    0,
    2 * radiusM * fluidHeightM - fluidHeightM ** 2
  );
  const circularSegmentAreaM2 =
    radiusM ** 2 * Math.acos(acosInput) -
    (radiusM - fluidHeightM) * Math.sqrt(segmentRadicand);
  const volumeM3 = circularSegmentAreaM2 * lengthM;
  const output = convertVolume({value: volumeM3, unit: 'm3'}, outputUnit);

  return makeResult(
    formulas.horizontalCylindricalTankVolume,
    output.value,
    output.unit,
    summarizeInputs(
      {diameter, fluidHeight, length},
      {
        diameter: {value: diameterM, unit: 'm'},
        fluidHeight: {value: fluidHeightM, unit: 'm'},
        length: {value: lengthM, unit: 'm'}
      },
      {
        radius: {value: radiusM, unit: 'm'},
        fluidHeight: {value: fluidHeightM, unit: 'm'},
        length: {value: lengthM, unit: 'm'},
        circularSegmentArea: {value: circularSegmentAreaM2, unit: 'm2'}
      }
    )
  );
}

export function basicFlowRateFromPumpOutputAndSPM({
  outputUnit = 'bbl/min',
  pumpOutput,
  pumpSpeed
}: BasicFlowRateFromPumpOutputAndSpmInput): CalculationResult<FlowRateUnit> {
  assertPositiveFinite(pumpOutput, 'Pump output');
  assertPositiveFinite(pumpSpeed, 'Pump speed');

  const pumpOutputBblPerStroke = convertPumpOutputToBblPerStroke(pumpOutput);
  const pumpSpeedSpm = pumpSpeed.value;
  const flowRateBblPerMinute = pumpOutputBblPerStroke * pumpSpeedSpm;

  return makeResult(
    formulas.basicFlowRateFromPumpOutputAndSPM,
    convertFlowRateFromBblPerMinute(flowRateBblPerMinute, outputUnit),
    outputUnit,
    summarizeInputs(
      {pumpOutput, pumpSpeed},
      {
        pumpOutput: {
          value: convertVolume(
            {
              value: pumpOutput.unit === 'm3/stroke' ? pumpOutput.value : pumpOutputBblPerStroke,
              unit: pumpOutput.unit === 'm3/stroke' ? 'm3' : 'bbl'
            },
            'm3'
          ).value,
          unit: 'm3/stroke'
        },
        pumpSpeed: {value: pumpSpeedSpm, unit: 'strokes/min'}
      },
      {
        pumpOutput: {value: pumpOutputBblPerStroke, unit: 'bbl/stk'},
        pumpSpeed: {value: pumpSpeedSpm, unit: 'SPM'}
      }
    )
  );
}
