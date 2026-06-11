import type {
  AuditableRecord,
  Diameter,
  LengthUnit,
  LinearWeight,
  LockStatus,
  MeasuredValue,
  SafetyClassification,
  TallyId,
  WellId
} from './types.ts';

export type TallyType = 'drill_string' | 'bha' | 'casing' | 'tubing';

export type TallyItem = SafetyClassification & {
  readonly sequenceNumber: number;
  readonly componentType: string;
  readonly length: MeasuredValue<LengthUnit>;
  readonly outerDiameter?: Diameter;
  readonly innerDiameter?: Diameter;
  readonly linearWeight?: LinearWeight;
  readonly grade?: string;
  readonly connection?: string;
  readonly serialNumber?: string;
};

export type Tally = AuditableRecord &
  SafetyClassification & {
    readonly id: TallyId;
    readonly wellId: WellId;
    readonly tallyType: TallyType;
    readonly name: string;
    readonly items: readonly TallyItem[];
    readonly lockStatus: LockStatus;
  };
