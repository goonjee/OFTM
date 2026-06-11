import type {
  AuditableRecord,
  Density,
  MudSystemId,
  SafetyClassification,
  UserId,
  WellId
} from './types.ts';

export type MudFluidType = 'water_based' | 'oil_based' | 'synthetic_based' | 'brine' | 'other';

export type MudCheck = AuditableRecord &
  SafetyClassification & {
    readonly sampleAt: string;
    readonly enteredBy: UserId;
    readonly density: Density;
    readonly notes?: string;
  };

export type MudSystem = AuditableRecord &
  SafetyClassification & {
    readonly id: MudSystemId;
    readonly wellId: WellId;
    readonly fluidType: MudFluidType;
    readonly activeDensity: Density;
    readonly checks: readonly MudCheck[];
  };
