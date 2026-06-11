-- Add handover as an organization feature gate and require ADM09 assignment.

create or replace function public.default_feature_enabled(
  plan_code text,
  subscription_status text,
  feature_key text
)
returns boolean
language sql
immutable
as $$
  select case
    when feature_key in ('max_users', 'max_rigs', 'max_wells') then true
    when feature_key in (
      'base_operational_write',
      'rig_setup_write',
      'well_setup_write',
      'mud_system_write',
      'tally_write',
      'calculation_save',
      'safety_critical_calculation',
      'tasks_write',
      'inventory_write',
      'handover'
    ) then subscription_status in ('active', 'trialing')
    when feature_key = 'csv_xlsx_export' then
      plan_code in ('basic', 'rig_team', 'pro_engineering', 'enterprise')
      and subscription_status in ('active', 'trialing')
    when feature_key = 'reports' then
      plan_code in ('rig_team', 'pro_engineering', 'enterprise')
      and subscription_status in ('active', 'trialing')
    when feature_key = 'multi_user_sync' then
      plan_code in ('rig_team', 'pro_engineering', 'enterprise')
      and subscription_status in ('active', 'trialing')
    when feature_key = 'advanced_engineering' then
      plan_code in ('pro_engineering', 'enterprise')
      and subscription_status in ('active', 'trialing')
    when feature_key = 'well_control_operational' then
      plan_code in ('basic', 'rig_team', 'pro_engineering', 'enterprise')
      and subscription_status = 'active'
    else false
  end;
$$;

create or replace function public.feature_role_codes(feature_key text)
returns text[]
language sql
immutable
as $$
  select case feature_key
    when 'rig_setup_write' then
      array['owner', 'super_admin', 'rig_admin', 'toolpusher', 'rig_manager']
    when 'well_setup_write' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer']
    when 'mud_system_write' then
      array['owner', 'super_admin', 'rig_admin', 'mud_engineer', 'drilling_supervisor', 'company_rep']
    when 'tally_write' then
      array['owner', 'super_admin', 'rig_admin', 'driller', 'drilling_supervisor', 'company_rep', 'directional_driller', 'well_control_engineer']
    when 'calculation_save' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer', 'directional_driller', 'mud_engineer']
    when 'safety_critical_calculation' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer']
    when 'well_control_operational' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer', 'driller']
    when 'csv_xlsx_export' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer', 'mud_engineer', 'directional_driller', 'materials_coordinator', 'auditor', 'viewer_auditor']
    when 'reports' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer', 'mud_engineer', 'directional_driller', 'materials_coordinator', 'auditor', 'viewer_auditor']
    when 'multi_user_sync' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'toolpusher', 'rig_manager']
    when 'advanced_engineering' then
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'well_control_engineer', 'directional_driller', 'mud_engineer']
    when 'tasks_write' then
      array['owner', 'super_admin', 'rig_admin', 'toolpusher', 'rig_manager', 'driller', 'drilling_supervisor', 'crew_member']
    when 'inventory_write' then
      array['owner', 'super_admin', 'rig_admin', 'toolpusher', 'materials_coordinator']
    when 'handover' then
      array['owner', 'super_admin', 'rig_admin', 'toolpusher', 'rig_manager', 'driller', 'drilling_supervisor', 'well_control_engineer', 'crew_member']
    else
      array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'toolpusher', 'rig_manager', 'driller', 'well_control_engineer', 'mud_engineer', 'directional_driller', 'materials_coordinator', 'crew_member']
  end;
$$;

create or replace function public.feature_module_codes(feature_key text)
returns text[]
language sql
immutable
as $$
  select case feature_key
    when 'rig_setup_write' then array['RWS01', 'RWS04', 'RWS07']
    when 'well_setup_write' then array['RWS02', 'RWS03', 'RWS05', 'RWS06']
    when 'mud_system_write' then array['MUD01', 'MUD02', 'MUD03', 'MUD05', 'MUD06']
    when 'tally_write' then array['TAL01', 'TAL02', 'TAL03', 'TAL04', 'TAL05', 'TAL06']
    when 'calculation_save' then array['ENG03', 'ENG04', 'ENG05', 'ENG06']
    when 'safety_critical_calculation' then array['ENG03', 'ENG04', 'ENG08']
    when 'well_control_operational' then array['WCT01', 'WCT02', 'WCT03', 'WCT04', 'WCT05', 'WCT06', 'WCT07']
    when 'csv_xlsx_export' then array['ADM04']
    when 'reports' then array['ADM04', 'ADM07', 'ADM10']
    when 'multi_user_sync' then array['ADM06']
    when 'advanced_engineering' then array['ENG02', 'ENG05', 'ENG06', 'ENG07']
    when 'tasks_write' then array['ADM01', 'ADM02', 'ADM09']
    when 'inventory_write' then array['ADM03']
    when 'handover' then array['ADM09']
    else array[]::text[]
  end;
$$;

create or replace function public.user_has_module_assignment(
  check_user_id uuid,
  scope_organization_id uuid,
  feature_key text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  modules text[] := public.feature_module_codes(feature_key);
begin
  if array_length(modules, 1) is null then
    return true;
  end if;

  if not exists (
    select 1
    from public.module_assignments ma
    where ma.organization_id = scope_organization_id
      and ma.module_code = any(modules)
      and ma.status = 'active'
      and (ma.starts_at is null or ma.starts_at <= now())
      and (ma.ends_at is null or ma.ends_at > now())
  ) then
    return feature_key <> 'handover';
  end if;

  return exists (
    select 1
    from public.module_assignments ma
    where ma.organization_id = scope_organization_id
      and ma.assigned_to = check_user_id
      and ma.module_code = any(modules)
      and ma.status = 'active'
      and (ma.starts_at is null or ma.starts_at <= now())
      and (ma.ends_at is null or ma.ends_at > now())
  );
end;
$$;
