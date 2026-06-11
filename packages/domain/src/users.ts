import type {OrganizationId, UserId} from './types.ts';

export type UserRole =
  | 'owner'
  | 'rig_admin'
  | 'drilling_supervisor'
  | 'toolpusher'
  | 'driller'
  | 'well_control_engineer'
  | 'mud_engineer'
  | 'directional_driller'
  | 'inventory_materials_coordinator'
  | 'crew_member'
  | 'organization_billing_admin'
  | 'translation_reviewer'
  | 'technical_translation_reviewer'
  | 'viewer_auditor';

export type UserProfile = {
  readonly id: UserId;
  readonly organizationId: OrganizationId;
  readonly displayName: string;
  readonly email: string;
  readonly preferredLocale?: string;
  readonly roles: readonly UserRole[];
  readonly active: boolean;
};
