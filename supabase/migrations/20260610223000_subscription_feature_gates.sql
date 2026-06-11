-- Subscription and trial feature gates for server/database enforcement.
--
-- Intent:
-- - Users may read existing organization data after trial expiry or nonpayment.
-- - Restricted mutations are blocked by database RLS helper functions.
-- - Admin roles cannot bypass unpaid, canceled, incomplete, or expired trial state.
-- - Feature gates combine subscription status, entitlement snapshot, role, and
--   module assignment.

create or replace function public.is_org_member_for_user(
  check_user_id uuid,
  scope_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = check_user_id
      and p.organization_id = scope_organization_id
      and p.is_active = true
  );
$$;

create or replace function public.organization_plan_code(scope_organization_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(os.plan_code, o.subscription_plan, 'free_trial')
  from public.organizations o
  left join public.organization_subscriptions os
    on os.organization_id = o.id
  where o.id = scope_organization_id
  limit 1;
$$;

create or replace function public.organization_subscription_status(scope_organization_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(os.subscription_status, o.subscription_status, 'trialing')
  from public.organizations o
  left join public.organization_subscriptions os
    on os.organization_id = o.id
  where o.id = scope_organization_id
  limit 1;
$$;

create or replace function public.organization_trial_ends_at(scope_organization_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(os.trial_end, o.trial_ends_at)
  from public.organizations o
  left join public.organization_subscriptions os
    on os.organization_id = o.id
  where o.id = scope_organization_id
  limit 1;
$$;

create or replace function public.organization_trial_expired(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.organization_subscription_status(scope_organization_id) = 'trialing'
    and coalesce(
      public.organization_trial_ends_at(scope_organization_id),
      'infinity'::timestamptz
    ) <= now();
$$;

create or replace function public.subscription_allows_write(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.organization_subscription_status(scope_organization_id) = 'active' then true
    when public.organization_subscription_status(scope_organization_id) = 'trialing' then
      not public.organization_trial_expired(scope_organization_id)
    else false
  end;
$$;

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
      'inventory_write'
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

create or replace function public.default_feature_limit(
  plan_code text,
  feature_key text
)
returns numeric
language sql
immutable
as $$
  select case feature_key
    when 'max_users' then case plan_code
      when 'free_trial' then 1
      when 'basic' then 3
      when 'rig_team' then 25
      when 'pro_engineering' then 100
      else null
    end
    when 'max_rigs' then case plan_code
      when 'free_trial' then 1
      when 'basic' then 1
      when 'rig_team' then 1
      when 'pro_engineering' then 5
      else null
    end
    when 'max_wells' then case plan_code
      when 'free_trial' then 1
      when 'basic' then 3
      when 'rig_team' then 10
      when 'pro_engineering' then 50
      else null
    end
    else null
  end;
$$;

create or replace function public.feature_entitlement_enabled(
  scope_organization_id uuid,
  required_feature_key text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select oe.enabled
      from public.organization_entitlements oe
      where oe.organization_id = scope_organization_id
        and oe.feature_key = required_feature_key
      limit 1
    ),
    public.default_feature_enabled(
      public.organization_plan_code(scope_organization_id),
      public.organization_subscription_status(scope_organization_id),
      required_feature_key
    ),
    false
  );
$$;

create or replace function public.feature_entitlement_limit(
  scope_organization_id uuid,
  required_feature_key text
)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select oe.limit_value
      from public.organization_entitlements oe
      where oe.organization_id = scope_organization_id
        and oe.feature_key = required_feature_key
      limit 1
    ),
    public.default_feature_limit(
      public.organization_plan_code(scope_organization_id),
      required_feature_key
    )
  );
$$;

create or replace function public.has_enabled_entitlement(
  scope_organization_id uuid,
  required_feature_key text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.feature_entitlement_enabled(scope_organization_id, required_feature_key);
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
    else array[]::text[]
  end;
$$;

create or replace function public.user_has_feature_role(
  check_user_id uuid,
  scope_organization_id uuid,
  feature_key text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.profile_id = check_user_id
      and ur.organization_id = scope_organization_id
      and ur.is_active = true
      and ur.role_code = any(public.feature_role_codes(feature_key))
  );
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
    return true;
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

create or replace function public.can_use_feature(
  check_user_id uuid,
  scope_organization_id uuid,
  required_feature_key text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_org_member_for_user(check_user_id, scope_organization_id)
    and public.subscription_allows_write(scope_organization_id)
    and public.feature_entitlement_enabled(scope_organization_id, required_feature_key)
    and public.user_has_feature_role(check_user_id, scope_organization_id, required_feature_key)
    and public.user_has_module_assignment(check_user_id, scope_organization_id, required_feature_key);
$$;

create or replace function public.can_write_org_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'base_operational_write')
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
$$;

create or replace function public.can_write_feature_record(
  scope_organization_id uuid,
  row_locked_by uuid default null,
  required_feature_key text default 'base_operational_write'
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, required_feature_key)
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
$$;

create or replace function public.can_admin_write_org_record(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'base_operational_write')
    and public.is_org_admin(scope_organization_id);
$$;

create or replace function public.can_create_rig_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_write_feature_record(scope_organization_id, row_locked_by, 'rig_setup_write')
    and (
      public.feature_entitlement_limit(scope_organization_id, 'max_rigs') is null
      or (
        select count(*)
        from public.rigs r
        where r.organization_id = scope_organization_id
      ) < public.feature_entitlement_limit(scope_organization_id, 'max_rigs')
    );
$$;

create or replace function public.can_create_well_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_write_feature_record(scope_organization_id, row_locked_by, 'well_setup_write')
    and (
      public.feature_entitlement_limit(scope_organization_id, 'max_wells') is null
      or (
        select count(*)
        from public.wells w
        where w.organization_id = scope_organization_id
      ) < public.feature_entitlement_limit(scope_organization_id, 'max_wells')
    );
$$;

create or replace function public.can_write_safety_critical_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'base_operational_write')
    and (
      public.is_org_admin(scope_organization_id)
      or public.has_org_role(
        scope_organization_id,
        array[
          'drilling_supervisor',
          'company_rep',
          'well_control_engineer',
          'technical_translation_reviewer'
        ]
      )
    )
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
$$;

create or replace function public.can_write_safety_critical_calculation_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'safety_critical_calculation')
    and (
      public.is_org_admin(scope_organization_id)
      or public.has_org_role(
        scope_organization_id,
        array[
          'drilling_supervisor',
          'company_rep',
          'well_control_engineer',
          'technical_translation_reviewer'
        ]
      )
    )
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
$$;

create or replace function public.can_write_conditional_safety_record(
  scope_organization_id uuid,
  is_safety_critical boolean,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when is_safety_critical then public.can_write_safety_critical_record(scope_organization_id, row_locked_by)
    else public.can_write_org_record(scope_organization_id, row_locked_by)
  end;
$$;

create or replace function public.can_write_well_control_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'well_control_operational')
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
$$;

create or replace function public.can_write_report_record(
  scope_organization_id uuid,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_write_feature_record(scope_organization_id, row_locked_by, 'reports');
$$;

create or replace function public.can_write_export_record(
  scope_organization_id uuid,
  is_safety_critical boolean,
  row_locked_by uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_use_feature(auth.uid(), scope_organization_id, 'csv_xlsx_export')
    and (
      case
        when is_safety_critical then public.can_write_safety_critical_record(scope_organization_id, row_locked_by)
        else (row_locked_by is null or public.is_org_admin(scope_organization_id))
      end
    );
$$;

drop policy if exists rigs_insert_org on public.rigs;
drop policy if exists rigs_update_org on public.rigs;
drop policy if exists rigs_insert_feature_limit on public.rigs;
drop policy if exists rigs_update_feature on public.rigs;
create policy rigs_insert_feature_limit
  on public.rigs
  for insert
  to authenticated
  with check (public.can_create_rig_record(organization_id, locked_by));
create policy rigs_update_feature
  on public.rigs
  for update
  to authenticated
  using (public.can_write_feature_record(organization_id, locked_by, 'rig_setup_write'))
  with check (public.can_write_feature_record(organization_id, locked_by, 'rig_setup_write'));

drop policy if exists wells_insert_org on public.wells;
drop policy if exists wells_update_org on public.wells;
drop policy if exists wells_insert_feature_limit on public.wells;
drop policy if exists wells_update_feature on public.wells;
create policy wells_insert_feature_limit
  on public.wells
  for insert
  to authenticated
  with check (public.can_create_well_record(organization_id, locked_by));
create policy wells_update_feature
  on public.wells
  for update
  to authenticated
  using (public.can_write_feature_record(organization_id, locked_by, 'well_setup_write'))
  with check (public.can_write_feature_record(organization_id, locked_by, 'well_setup_write'));

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'tally_sets',
    'tally_items',
    'bha_components',
    'casing_tally_items',
    'completion_tally_items'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_feature', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_feature', target_table);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_feature_record(organization_id, locked_by, %L))',
      target_table || '_insert_feature',
      target_table,
      'tally_write'
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_feature_record(organization_id, locked_by, %L)) with check (public.can_write_feature_record(organization_id, locked_by, %L))',
      target_table || '_update_feature',
      target_table,
      'tally_write',
      'tally_write'
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'rigs',
    'wells',
    'well_sections',
    'mud_pumps',
    'tanks',
    'solids_control_equipment',
    'surveys',
    'survey_stations',
    'mud_systems',
    'mud_tank_assignments',
    'mud_properties',
    'mud_transfers',
    'inventory_items',
    'attachments'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_org_record(organization_id, locked_by) and public.is_org_admin(organization_id))',
      target_table || '_delete_feature',
      target_table
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'tally_sets',
    'tally_items',
    'bha_components',
    'casing_tally_items',
    'completion_tally_items'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_feature_record(organization_id, locked_by, %L) and public.is_org_admin(organization_id))',
      target_table || '_delete_feature',
      target_table,
      'tally_write'
    );
  end loop;
end $$;

drop policy if exists engineering_calculations_insert_safety on public.engineering_calculations;
drop policy if exists engineering_calculations_update_safety on public.engineering_calculations;
drop policy if exists engineering_calculations_insert_feature on public.engineering_calculations;
drop policy if exists engineering_calculations_update_feature on public.engineering_calculations;
create policy engineering_calculations_insert_feature
  on public.engineering_calculations
  for insert
  to authenticated
  with check (public.can_write_safety_critical_calculation_record(organization_id, locked_by));
create policy engineering_calculations_update_feature
  on public.engineering_calculations
  for update
  to authenticated
  using (public.can_write_safety_critical_calculation_record(organization_id, locked_by))
  with check (public.can_write_safety_critical_calculation_record(organization_id, locked_by));
drop policy if exists engineering_calculations_delete_admin on public.engineering_calculations;
drop policy if exists engineering_calculations_delete_feature on public.engineering_calculations;
create policy engineering_calculations_delete_feature
  on public.engineering_calculations
  for delete
  to authenticated
  using (
    public.can_write_safety_critical_calculation_record(organization_id, locked_by)
    and public.is_org_admin(organization_id)
  );

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'bop_components'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_safety_critical_record(organization_id, locked_by) and public.is_org_admin(organization_id))',
      target_table || '_delete_feature',
      target_table
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'well_control_events',
    'kill_sheets'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_well_control_record(organization_id, locked_by) and public.is_org_admin(organization_id))',
      target_table || '_delete_feature',
      target_table
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'reminders',
    'tasks',
    'approvals',
    'import_jobs'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_write_conditional_safety_record(organization_id, safety_critical, locked_by) and public.is_org_admin(organization_id))',
      target_table || '_delete_feature',
      target_table
    );
  end loop;
end $$;

drop policy if exists reports_delete_admin on public.reports;
drop policy if exists reports_delete_feature on public.reports;
create policy reports_delete_feature
  on public.reports
  for delete
  to authenticated
  using (
    public.can_write_report_record(organization_id, locked_by)
    and public.is_org_admin(organization_id)
  );

drop policy if exists export_jobs_delete_admin on public.export_jobs;
drop policy if exists export_jobs_delete_feature on public.export_jobs;
create policy export_jobs_delete_feature
  on public.export_jobs
  for delete
  to authenticated
  using (
    public.can_write_export_record(organization_id, safety_critical, locked_by)
    and public.is_org_admin(organization_id)
  );

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'import_column_aliases',
    'import_column_mappings',
    'import_row_results',
    'export_header_templates',
    'export_header_template_columns',
    'organization_terminology_overrides'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_feature', target_table);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.can_admin_write_org_record(organization_id))',
      target_table || '_delete_feature',
      target_table
    );
  end loop;
end $$;

drop policy if exists user_roles_insert_admin on public.user_roles;
drop policy if exists user_roles_update_admin on public.user_roles;
drop policy if exists user_roles_delete_admin on public.user_roles;
drop policy if exists user_roles_insert_feature on public.user_roles;
drop policy if exists user_roles_update_feature on public.user_roles;
drop policy if exists user_roles_delete_feature on public.user_roles;
create policy user_roles_insert_feature
  on public.user_roles
  for insert
  to authenticated
  with check (public.can_admin_write_org_record(organization_id));
create policy user_roles_update_feature
  on public.user_roles
  for update
  to authenticated
  using (public.can_admin_write_org_record(organization_id))
  with check (public.can_admin_write_org_record(organization_id));
create policy user_roles_delete_feature
  on public.user_roles
  for delete
  to authenticated
  using (public.can_admin_write_org_record(organization_id));

drop policy if exists module_assignments_insert_admin on public.module_assignments;
drop policy if exists module_assignments_update_admin on public.module_assignments;
drop policy if exists module_assignments_delete_admin on public.module_assignments;
drop policy if exists module_assignments_insert_feature on public.module_assignments;
drop policy if exists module_assignments_update_feature on public.module_assignments;
drop policy if exists module_assignments_delete_feature on public.module_assignments;
create policy module_assignments_insert_feature
  on public.module_assignments
  for insert
  to authenticated
  with check (public.can_admin_write_org_record(organization_id));
create policy module_assignments_update_feature
  on public.module_assignments
  for update
  to authenticated
  using (public.can_admin_write_org_record(organization_id))
  with check (public.can_admin_write_org_record(organization_id));
create policy module_assignments_delete_feature
  on public.module_assignments
  for delete
  to authenticated
  using (public.can_admin_write_org_record(organization_id));

comment on function public.can_use_feature(uuid, uuid, text) is
  'Server/database feature gate: combines organization subscription status, entitlement snapshot or plan defaults, user role, and module assignment. Expired trials and inactive subscriptions are read-only.';
comment on function public.subscription_allows_write(uuid) is
  'Returns false for expired trial, past_due, canceled, unpaid, and incomplete states; read policies remain separate.';
comment on policy rigs_insert_feature_limit on public.rigs is
  'RLS_TEST: free trial and paid plan rig limits are enforced server-side; unpaid admins cannot create rigs.';
comment on policy wells_insert_feature_limit on public.wells is
  'RLS_TEST: free trial and paid plan well limits are enforced server-side; unpaid admins cannot create wells.';
