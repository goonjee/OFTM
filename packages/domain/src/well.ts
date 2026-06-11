import type {
  AuditableRecord,
  Depth,
  Diameter,
  LockStatus,
  RigId,
  SafetyClassification,
  WellId
} from './types.ts';

export type WellOperationMode = 'drilling' | 'workover' | 'completion';

export type HoleSection = SafetyClassification & {
  readonly name: string;
  readonly topMd: Depth;
  readonly bottomMd: Depth;
  readonly topTvd?: Depth;
  readonly bottomTvd?: Depth;
  readonly holeDiameter: Diameter;
  readonly casingId?: Diameter;
};

export type Well = AuditableRecord &
  SafetyClassification & {
    readonly id: WellId;
    readonly rigId: RigId;
    readonly name: string;
    readonly field?: string;
    readonly status: 'planned' | 'active' | 'suspended' | 'closed';
    readonly operationMode: WellOperationMode;
    readonly holeSections: readonly HoleSection[];
    readonly lockStatus: LockStatus;
  };
