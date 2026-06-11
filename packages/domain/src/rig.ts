import type {
  AuditableRecord,
  LockStatus,
  RigId,
  SafetyClassification,
  UnitPreference
} from './types.ts';

export type RigType = 'drilling' | 'workover' | 'completion' | 'service';

export type Rig = AuditableRecord &
  SafetyClassification & {
    readonly id: RigId;
    readonly name: string;
    readonly rigType: RigType;
    readonly status: 'active' | 'inactive' | 'standby';
    readonly unitPreference: UnitPreference;
    readonly lockStatus: LockStatus;
  };
