import type {
  DensityUnit,
  DiameterUnit,
  LengthUnit,
  PressureUnit,
  VolumeUnit
} from '../../../lib/units/units.ts';

export type PressureGradientUnit = 'kPa/m' | 'psi/ft';
export type CapacityUnit = 'm3/m' | 'bbl/ft';
export type PumpOutputUnit = 'm3/stroke' | 'bbl/stk';
export type PumpSpeedUnit = 'SPM' | 'strokes/min';
export type FlowRateUnit = 'm3/min' | 'bbl/min' | 'gpm';

export type CalculationUnit =
  | CapacityUnit
  | DensityUnit
  | DiameterUnit
  | FlowRateUnit
  | LengthUnit
  | PressureGradientUnit
  | PressureUnit
  | PumpOutputUnit
  | PumpSpeedUnit
  | VolumeUnit;

export type MeasuredValue<Unit extends string> = {
  readonly value: number;
  readonly unit: Unit;
};

export type CalculationResult<Unit extends string> = {
  readonly value: number;
  readonly unit: Unit;
  readonly formula_id: string;
  readonly formula_name: string;
  readonly source_reference: string;
  readonly input_summary: Record<string, unknown>;
  readonly warnings: readonly string[];
  readonly safetyCritical: boolean;
};

export type HydrostaticPressureInput = {
  readonly mudDensity: MeasuredValue<DensityUnit>;
  readonly trueVerticalDepth: MeasuredValue<LengthUnit>;
  readonly outputUnit?: PressureUnit;
};

export type PressureGradientInput = {
  readonly mudDensity: MeasuredValue<DensityUnit>;
  readonly outputUnit?: PressureGradientUnit;
};

export type EquivalentMudWeightFromPressureInput = {
  readonly pressure: MeasuredValue<PressureUnit>;
  readonly trueVerticalDepth: MeasuredValue<LengthUnit>;
  readonly outputUnit?: DensityUnit;
};

export type CylindricalHoleCapacityInput = {
  readonly holeDiameter: MeasuredValue<DiameterUnit>;
  readonly outputUnit?: CapacityUnit;
};

export type PipeInternalCapacityInput = {
  readonly internalDiameter: MeasuredValue<DiameterUnit>;
  readonly outputUnit?: CapacityUnit;
};

export type AnnularCapacityInput = {
  readonly outerDiameter: MeasuredValue<DiameterUnit>;
  readonly innerDiameter: MeasuredValue<DiameterUnit>;
  readonly outputUnit?: CapacityUnit;
};

export type RectangularTankVolumeInput = {
  readonly length: MeasuredValue<LengthUnit>;
  readonly width: MeasuredValue<LengthUnit>;
  readonly height: MeasuredValue<LengthUnit>;
  readonly outputUnit?: VolumeUnit;
};

export type VerticalCylindricalTankVolumeInput = {
  readonly diameter: MeasuredValue<LengthUnit>;
  readonly height: MeasuredValue<LengthUnit>;
  readonly outputUnit?: VolumeUnit;
};

export type HorizontalCylindricalTankVolumeInput = {
  readonly diameter: MeasuredValue<LengthUnit>;
  readonly length: MeasuredValue<LengthUnit>;
  readonly fluidHeight: MeasuredValue<LengthUnit>;
  readonly outputUnit?: VolumeUnit;
};

export type BasicFlowRateFromPumpOutputAndSpmInput = {
  readonly pumpOutput: MeasuredValue<PumpOutputUnit>;
  readonly pumpSpeed: MeasuredValue<PumpSpeedUnit>;
  readonly outputUnit?: FlowRateUnit;
};
