import type {
  DensityUnit,
  DiameterUnit,
  LengthUnit,
  LinearWeightUnit,
  PressureUnit,
  Unit,
  UnitSystem,
  VolumeUnit
} from '../../../lib/units/units.ts';

export type {LengthUnit};

export type Brand<T, BrandName extends string> = T & {
  readonly __brand: BrandName;
};

export type OrganizationId = Brand<string, 'OrganizationId'>;
export type UserId = Brand<string, 'UserId'>;
export type RigId = Brand<string, 'RigId'>;
export type WellId = Brand<string, 'WellId'>;
export type TallyId = Brand<string, 'TallyId'>;
export type MudSystemId = Brand<string, 'MudSystemId'>;
export type WellControlEventId = Brand<string, 'WellControlEventId'>;

export type MeasuredValue<U extends Unit> = {
  readonly value: number;
  readonly unit: U;
};

export type Depth = MeasuredValue<LengthUnit>;
export type Diameter = MeasuredValue<DiameterUnit>;
export type Volume = MeasuredValue<VolumeUnit>;
export type Pressure = MeasuredValue<PressureUnit>;
export type Density = MeasuredValue<DensityUnit>;
export type LinearWeight = MeasuredValue<LinearWeightUnit>;

export type ReviewStatus =
  | 'draft'
  | 'pending_review'
  | 'reviewed'
  | 'rejected'
  | 'superseded'
  | 'locked';

export type LockStatus = {
  readonly locked: boolean;
  readonly lockedBy?: UserId;
  readonly lockedAt?: string;
  readonly reason?: string;
};

export type SourceReference = {
  readonly sourceId: string;
  readonly title: string;
  readonly url?: string;
  readonly verified: boolean;
  readonly notes?: string;
};

export type AuditableRecord = {
  readonly createdBy: UserId;
  readonly createdAt: string;
  readonly updatedBy?: UserId;
  readonly updatedAt?: string;
};

export type SafetyClassification = {
  readonly safetyCritical: boolean;
  readonly reviewStatus: ReviewStatus;
  readonly sourceReferences: readonly SourceReference[];
};

export type UnitPreference = {
  readonly unitSystem: UnitSystem;
  readonly locked: boolean;
};
