import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = process.cwd();
const migration = readFileSync(
  join(root, 'supabase/migrations/20260610213000_rls_and_audit_logging.sql'),
  'utf8'
);
const featureGateMigration = readFileSync(
  join(root, 'supabase/migrations/20260610223000_subscription_feature_gates.sql'),
  'utf8'
);

test('RLS helper functions define organization and safety boundaries', () => {
  for (const helper of [
    'public.is_org_member',
    'public.is_org_admin',
    'public.can_write_org_record',
    'public.can_write_safety_critical_record',
    'public.can_write_well_control_record',
    'public.can_write_report_record',
    'public.can_write_export_record',
    'public.has_enabled_entitlement'
  ]) {
    assert.match(migration, new RegExp(helper.replace('.', '\\.')));
  }
});

test('key operational tables have RLS enabled and organization-scoped policies', () => {
  for (const table of ['rigs', 'wells', 'tally_items', 'survey_stations', 'audit_logs']) {
    assert.match(migration, new RegExp(`['"]${table}['"]|public\\.${table}`));
  }

  assert.match(migration, /enable row level security/);
  assert.match(migration, /using \(public\.is_org_member\(organization_id\)\)/);
  assert.match(migration, /create policy organizations_read/);
  assert.match(migration, /create policy profiles_read/);
});

test('safety-critical and well-control writes are stricter than general org writes', () => {
  assert.match(migration, /bop_components_insert_safety/);
  assert.match(migration, /'engineering_calculations'/);
  assert.match(migration, /target_table \|\| '_insert_safety'/);
  assert.match(migration, /well_control_events_insert_well_control/);
  assert.match(migration, /well_control_operational/);
  assert.match(migration, /reports_insert_paid/);
  assert.match(migration, /export_jobs_insert_paid/);
  assert.match(migration, /csv_xlsx_export/);
});

test('audit logs are append-only and required domains are covered', () => {
  assert.match(migration, /audit_logs is append-only/);
  assert.match(migration, /create policy audit_logs_insert/);
  assert.match(migration, /create or replace function public\.audit_record_change/);

  for (const domain of [
    'rig',
    'well',
    'unit_system',
    'bop_component',
    'tally_import',
    'survey_import',
    'calculation_save',
    'well_control_event',
    'approval'
  ]) {
    assert.match(migration, new RegExp(domain));
  }
});

test('SQL policy comments document intended behavior for RLS review', () => {
  for (const marker of [
    'RLS_TEST: org member can select own organization rigs',
    'RLS_TEST: BOP component writes require admin or safety role',
    'RLS_TEST: well-control writes require safety role plus enabled well_control_operational entitlement',
    'module_assignment_enforced_at'
  ]) {
    assert.match(migration, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('subscription feature gates are enforced in database policies', () => {
  for (const marker of [
    'public.can_use_feature',
    'public.subscription_allows_write',
    'public.can_create_rig_record',
    'public.can_create_well_record',
    'public.can_admin_write_org_record',
    'public.can_write_safety_critical_calculation_record',
    'rigs_insert_feature_limit',
    'wells_insert_feature_limit',
    'tally_write',
    'public.can_write_report_record',
    'public.can_write_export_record',
    'reports_delete_feature',
    'export_jobs_delete_feature'
  ]) {
    assert.match(
      featureGateMigration,
      new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    );
  }
});

test('expired trial and unpaid states are read-only for restricted mutations', () => {
  assert.match(featureGateMigration, /organization_trial_expired/);
  assert.match(featureGateMigration, /organization_subscription_status\(scope_organization_id\) = 'active'/);
  assert.match(featureGateMigration, /organization_subscription_status\(scope_organization_id\) = 'trialing'/);
  assert.match(featureGateMigration, /drop policy if exists user_roles_update_admin/);
  assert.match(featureGateMigration, /drop policy if exists module_assignments_update_admin/);
  assert.match(featureGateMigration, /_delete_feature/);
});
