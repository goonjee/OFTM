import type {
  AuditableRecord,
  Density,
  Depth,
  LockStatus,
  Pressure,
  SafetyClassification,
  SourceReference,
  UserId,
  Volume,
  WellControlEventId,
  WellId
} from './types.ts';

export type WellControlEventStatus = 'draft' | 'active' | 'pending_review' | 'closed';

export type FlowCheckResult =
  | 'not_checked'
  | 'flowing'
  | 'static'
  | 'inconclusive';

export type BopClosedStatus =
  | 'open'
  | 'closed'
  | 'partial'
  | 'unknown';

export type ChokePosition =
  | 'open'
  | 'closed'
  | 'partially_open'
  | 'unknown';

export type WellControlApprovalStep =
  | 'draft'
  | 'engineering_review_confirmed'
  | 'supervisor_approval_required'
  | 'closed';

export type WellControlApprovalWorkflow = {
  readonly currentStep: WellControlApprovalStep;
  readonly supervisorApprovalRequired: boolean;
  readonly status: 'draft' | 'pending_supervisor_review' | 'approved' | 'rejected';
  readonly notes?: string;
};

export type WellControlSourceTraceItem = {
  readonly formulaId: string;
  readonly sourceReference: string;
  readonly status: 'TODO_SOURCE_REQUIRED' | 'verified';
  readonly warning: string;
};

export const WELL_CONTROL_REVIEW_NOTICE =
  'For engineering review — verify before field use.';

export const WELL_CONTROL_TODO_SOURCE_WARNING =
  'TODO_SOURCE_REQUIRED: source verification, assumptions, and tests are required before implementing or using this well-control formula.';

export const wellControlSourceReferences = [
  {
    sourceId: 'IADC_WELLSHARP_FIELD_UNITS',
    title: 'IADC WellSharp Formula Sheet — Field Units',
    url: 'https://iadc.org/wp-content/uploads/2018/05/WSP-FormulaSheet_FieldUnits_rev3.pdf',
    verified: false,
    notes: 'Reference candidate only for future reviewed well-control formula implementation.'
  },
  {
    sourceId: 'IWCF_WELL_CONTROL_PRESSURE_CONTROL_CALCULATIONS',
    title: 'IWCF Well Control & Pressure Control Calculations',
    url: 'https://www.iwcf.org/programmes/well-control-pressure-control-calculations/',
    verified: false,
    notes: 'Reference candidate only; no formula is implemented from this source in this stage.'
  },
  {
    sourceId: 'API_STANDARD_53',
    title: 'API Standard 53',
    url: 'https://www.apiwebstore.org/standards/53',
    verified: false,
    notes: 'Reference candidate for BOP and well-control equipment status workflows.'
  }
] as const satisfies readonly SourceReference[];

export const wellControlFormulaPlaceholders = [
  'kill_mud_weight',
  'initial_circulating_pressure',
  'final_circulating_pressure',
  'maasp',
  'strokes_to_bit',
  'bottoms_up_strokes',
  'kick_tolerance',
  'volumetric_method',
  'stripping_snubbing'
] as const;

export type WellControlFormulaPlaceholder =
  (typeof wellControlFormulaPlaceholders)[number];

export const wellControlSourceTracePlaceholders =
  wellControlFormulaPlaceholders.map<WellControlSourceTraceItem>((formulaId) => ({
    formulaId,
    sourceReference: 'TODO_SOURCE_REQUIRED',
    status: 'TODO_SOURCE_REQUIRED',
    warning: WELL_CONTROL_TODO_SOURCE_WARNING
  }));

export type ShutInData = {
  readonly timeOfKick: string;
  readonly bitDepthMd: Depth;
  readonly bitDepthTvd: Depth;
  readonly casingShoeMd: Depth;
  readonly casingShoeTvd: Depth;
  readonly currentMudWeight: Density;
  readonly pitGain: Volume;
  readonly sidpp: Pressure;
  readonly sicp: Pressure;
  readonly shutInChokePressure: Pressure;
  readonly flowCheckResult: FlowCheckResult;
  readonly bopClosedStatus: BopClosedStatus;
  readonly chokePosition: ChokePosition;
  readonly comments?: string;
};

export type WellControlEventDraft = SafetyClassification & {
  readonly shutInData: ShutInData;
  readonly reviewNotice: typeof WELL_CONTROL_REVIEW_NOTICE;
  readonly engineeringReviewConfirmed: boolean;
  readonly approvalWorkflow: WellControlApprovalWorkflow;
  readonly sourceTrace: readonly WellControlSourceTraceItem[];
};

export type ShutInSnapshot = AuditableRecord &
  SafetyClassification & {
    readonly recordedAt: string;
    readonly recordedBy: UserId;
    readonly sidpp?: Pressure;
    readonly sicp?: Pressure;
    readonly sitp?: Pressure;
    readonly pitGain?: Volume;
    readonly activeMudWeight?: Density;
  };

export type WellControlEvent = AuditableRecord &
  SafetyClassification & {
    readonly id: WellControlEventId;
    readonly wellId: WellId;
    readonly status: WellControlEventStatus;
    readonly snapshots: readonly ShutInSnapshot[];
    readonly lockStatus: LockStatus;
  };
