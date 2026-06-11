-- Supabase RLS and database audit logging foundation.
--
-- Policy intent:
-- - No anonymous access to operational data.
-- - Authenticated users can only read rows scoped to their organization.
-- - Organization admins can manage all organization records.
-- - Module assignment permissions remain application-layer gates.
-- - Safety-critical writes require safety roles and stricter entitlement checks.
-- - audit_logs is append-only; operational changes are mirrored by triggers.

create or replace function public.current_profile_id()
returns uuid
language sql
stable
as $$
  select auth.uid();
$$;

create or replace function public.is_org_member(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.organization_id = scope_organization_id
      and p.is_active = true
  );
$$;

create or replace function public.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.organization_id
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active = true
  limit 1;
$$;

create or replace function public.has_org_role(
  scope_organization_id uuid,
  allowed_role_codes text[],
  scope_rig_id uuid default null,
  scope_well_id uuid default null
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
    join public.profiles p
      on p.id = ur.profile_id
    where ur.profile_id = auth.uid()
      and ur.organization_id = scope_organization_id
      and p.organization_id = scope_organization_id
      and p.is_active = true
      and ur.is_active = true
      and ur.role_code = any(allowed_role_codes)
      and (ur.rig_id is null or scope_rig_id is null or ur.rig_id = scope_rig_id)
      and (ur.well_id is null or scope_well_id is null or ur.well_id = scope_well_id)
  );
$$;

create or replace function public.has_any_org_role(allowed_role_codes text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p
      on p.id = ur.profile_id
    where ur.profile_id = auth.uid()
      and p.organization_id = ur.organization_id
      and p.is_active = true
      and ur.is_active = true
      and ur.role_code = any(allowed_role_codes)
  );
$$;

create or replace function public.is_org_admin(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(
    scope_organization_id,
    array['owner', 'super_admin', 'rig_admin']
  );
$$;

create or replace function public.can_manage_billing(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(
    scope_organization_id,
    array['owner', 'super_admin', 'rig_admin', 'organization_billing_admin']
  );
$$;

create or replace function public.can_read_audit_log(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(
    scope_organization_id,
    array['owner', 'super_admin', 'rig_admin', 'drilling_supervisor', 'company_rep', 'auditor', 'viewer_auditor']
  );
$$;

create or replace function public.can_manage_translation(scope_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(
    scope_organization_id,
    array['owner', 'super_admin', 'rig_admin', 'translation_reviewer', 'technical_translation_reviewer']
  );
$$;

create or replace function public.can_manage_any_translation()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_any_org_role(
    array['owner', 'super_admin', 'rig_admin', 'translation_reviewer', 'technical_translation_reviewer']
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
  select exists (
    select 1
    from public.organization_entitlements oe
    where oe.organization_id = scope_organization_id
      and oe.feature_key = required_feature_key
      and oe.enabled = true
  );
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
  select public.is_org_member(scope_organization_id)
    and (row_locked_by is null or public.is_org_admin(scope_organization_id));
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
  select (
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
  select public.can_write_safety_critical_record(scope_organization_id, row_locked_by)
    and public.has_enabled_entitlement(scope_organization_id, 'well_control_operational');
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
  select public.can_write_org_record(scope_organization_id, row_locked_by)
    and public.has_enabled_entitlement(scope_organization_id, 'reports');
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
  select public.can_write_conditional_safety_record(scope_organization_id, is_safety_critical, row_locked_by)
    and public.has_enabled_entitlement(scope_organization_id, 'csv_xlsx_export');
$$;

comment on function public.is_org_member(uuid) is
  'RLS helper: true when auth.uid() has an active profile in the organization.';
comment on function public.current_organization_id() is
  'RLS helper: returns the active organization for auth.uid() without relying on client-supplied org state.';
comment on function public.is_org_admin(uuid) is
  'RLS helper: owner, super_admin, and rig_admin can manage all records inside their organization.';
comment on function public.can_write_safety_critical_record(uuid, uuid) is
  'RLS helper: safety-critical writes require admin or technical/supervisory safety role. Module assignment checks remain in application code.';
comment on function public.can_write_well_control_record(uuid, uuid) is
  'RLS helper: well-control writes require safety role/admin and paid well_control_operational entitlement.';
comment on function public.can_write_report_record(uuid, uuid) is
  'RLS helper: report writes require organization membership, lock permission, and paid reports entitlement.';
comment on function public.can_write_export_record(uuid, boolean, uuid) is
  'RLS helper: export writes require organization/safety permission plus paid csv_xlsx_export entitlement.';

create or replace function public.bootstrap_owner_role_for_first_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.user_roles ur
    where ur.organization_id = new.organization_id
      and ur.is_active = true
  ) then
    insert into public.user_roles (
      organization_id,
      profile_id,
      role_code,
      is_active,
      created_by,
      updated_by
    )
    values (
      new.organization_id,
      new.id,
      'owner',
      true,
      new.id,
      new.id
    )
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists bootstrap_owner_role_for_first_profile on public.profiles;
create trigger bootstrap_owner_role_for_first_profile
  after insert on public.profiles
  for each row execute function public.bootstrap_owner_role_for_first_profile();

insert into public.user_roles (
  organization_id,
  profile_id,
  role_code,
  is_active,
  created_by,
  updated_by
)
select first_profiles.organization_id,
       first_profiles.id,
       'owner',
       true,
       first_profiles.id,
       first_profiles.id
from (
  select distinct on (p.organization_id)
         p.organization_id,
         p.id,
         p.created_at
  from public.profiles p
  where p.is_active = true
  order by p.organization_id, p.created_at asc
) first_profiles
where not exists (
  select 1
  from public.user_roles ur
  where ur.organization_id = first_profiles.organization_id
    and ur.is_active = true
)
on conflict do nothing;

alter table public.organizations enable row level security;
drop policy if exists organizations_read on public.organizations;
drop policy if exists organizations_insert on public.organizations;
drop policy if exists organizations_update on public.organizations;
drop policy if exists organizations_delete on public.organizations;
create policy organizations_read
  on public.organizations
  for select
  to authenticated
  using (public.is_org_member(id));
create policy organizations_insert
  on public.organizations
  for insert
  to authenticated
  with check (auth.uid() is not null);
create policy organizations_update
  on public.organizations
  for update
  to authenticated
  using (public.is_org_admin(id))
  with check (public.is_org_admin(id));
create policy organizations_delete
  on public.organizations
  for delete
  to authenticated
  using (public.is_org_admin(id));

alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
drop policy if exists profiles_insert_self on public.profiles;
drop policy if exists profiles_update_self_or_admin on public.profiles;
drop policy if exists profiles_delete_admin on public.profiles;
create policy profiles_read
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_org_member(organization_id));
create policy profiles_insert_self
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid());
create policy profiles_update_self_or_admin
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid() or public.is_org_admin(organization_id))
  with check (
    (id = auth.uid() and organization_id = public.current_organization_id())
    or public.is_org_admin(organization_id)
  );
create policy profiles_delete_admin
  on public.profiles
  for delete
  to authenticated
  using (public.is_org_admin(organization_id));

alter table public.user_roles enable row level security;
drop policy if exists user_roles_read on public.user_roles;
drop policy if exists user_roles_insert_admin on public.user_roles;
drop policy if exists user_roles_update_admin on public.user_roles;
drop policy if exists user_roles_delete_admin on public.user_roles;
create policy user_roles_read
  on public.user_roles
  for select
  to authenticated
  using (public.is_org_member(organization_id));
create policy user_roles_insert_admin
  on public.user_roles
  for insert
  to authenticated
  with check (public.is_org_admin(organization_id));
create policy user_roles_update_admin
  on public.user_roles
  for update
  to authenticated
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));
create policy user_roles_delete_admin
  on public.user_roles
  for delete
  to authenticated
  using (public.is_org_admin(organization_id));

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
    'tally_sets',
    'tally_items',
    'bha_components',
    'casing_tally_items',
    'completion_tally_items',
    'mud_systems',
    'mud_tank_assignments',
    'mud_properties',
    'mud_transfers',
    'inventory_items',
    'attachments'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_read_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      target_table || '_read_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_org_record(organization_id, locked_by))',
      target_table || '_insert_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_org_record(organization_id, locked_by)) with check (public.can_write_org_record(organization_id, locked_by))',
      target_table || '_update_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_org_admin(organization_id))',
      target_table || '_delete_admin',
      target_table
    );
  end loop;
end $$;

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
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_read_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      target_table || '_read_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.is_org_member(organization_id))',
      target_table || '_insert_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id))',
      target_table || '_update_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_org_admin(organization_id))',
      target_table || '_delete_admin',
      target_table
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'bop_components',
    'engineering_calculations'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_safety', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_safety', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_safety_critical_record(organization_id, locked_by))',
      target_table || '_insert_safety',
      target_table
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_safety_critical_record(organization_id, locked_by)) with check (public.can_write_safety_critical_record(organization_id, locked_by))',
      target_table || '_update_safety',
      target_table
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_org_admin(organization_id))',
      target_table || '_delete_admin',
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
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_read_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_well_control', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_well_control', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      target_table || '_read_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_well_control_record(organization_id, locked_by))',
      target_table || '_insert_well_control',
      target_table
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_well_control_record(organization_id, locked_by)) with check (public.can_write_well_control_record(organization_id, locked_by))',
      target_table || '_update_well_control',
      target_table
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_org_admin(organization_id))',
      target_table || '_delete_admin',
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
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_read_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_insert_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_update_org', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_delete_admin', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      target_table || '_read_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.can_write_conditional_safety_record(organization_id, safety_critical, locked_by))',
      target_table || '_insert_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.can_write_conditional_safety_record(organization_id, safety_critical, locked_by)) with check (public.can_write_conditional_safety_record(organization_id, safety_critical, locked_by))',
      target_table || '_update_org',
      target_table
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.is_org_admin(organization_id))',
      target_table || '_delete_admin',
      target_table
    );
  end loop;
end $$;

alter table public.reports enable row level security;
drop policy if exists reports_read_org on public.reports;
drop policy if exists reports_insert_org on public.reports;
drop policy if exists reports_update_org on public.reports;
drop policy if exists reports_insert_paid on public.reports;
drop policy if exists reports_update_paid on public.reports;
drop policy if exists reports_delete_admin on public.reports;
create policy reports_read_org
  on public.reports
  for select
  to authenticated
  using (public.is_org_member(organization_id));
create policy reports_insert_paid
  on public.reports
  for insert
  to authenticated
  with check (public.can_write_report_record(organization_id, locked_by));
create policy reports_update_paid
  on public.reports
  for update
  to authenticated
  using (public.can_write_report_record(organization_id, locked_by))
  with check (public.can_write_report_record(organization_id, locked_by));
create policy reports_delete_admin
  on public.reports
  for delete
  to authenticated
  using (public.is_org_admin(organization_id));

alter table public.export_jobs enable row level security;
drop policy if exists export_jobs_read_org on public.export_jobs;
drop policy if exists export_jobs_insert_org on public.export_jobs;
drop policy if exists export_jobs_update_org on public.export_jobs;
drop policy if exists export_jobs_insert_paid on public.export_jobs;
drop policy if exists export_jobs_update_paid on public.export_jobs;
drop policy if exists export_jobs_delete_admin on public.export_jobs;
create policy export_jobs_read_org
  on public.export_jobs
  for select
  to authenticated
  using (public.is_org_member(organization_id));
create policy export_jobs_insert_paid
  on public.export_jobs
  for insert
  to authenticated
  with check (public.can_write_export_record(organization_id, safety_critical, locked_by));
create policy export_jobs_update_paid
  on public.export_jobs
  for update
  to authenticated
  using (public.can_write_export_record(organization_id, safety_critical, locked_by))
  with check (public.can_write_export_record(organization_id, safety_critical, locked_by));
create policy export_jobs_delete_admin
  on public.export_jobs
  for delete
  to authenticated
  using (public.is_org_admin(organization_id));

alter table public.module_assignments enable row level security;
drop policy if exists module_assignments_read_org on public.module_assignments;
drop policy if exists module_assignments_insert_admin on public.module_assignments;
drop policy if exists module_assignments_update_admin on public.module_assignments;
drop policy if exists module_assignments_delete_admin on public.module_assignments;
create policy module_assignments_read_org
  on public.module_assignments
  for select
  to authenticated
  using (public.is_org_member(organization_id));
create policy module_assignments_insert_admin
  on public.module_assignments
  for insert
  to authenticated
  with check (public.is_org_admin(organization_id));
create policy module_assignments_update_admin
  on public.module_assignments
  for update
  to authenticated
  using (public.is_org_admin(organization_id))
  with check (public.is_org_admin(organization_id));
create policy module_assignments_delete_admin
  on public.module_assignments
  for delete
  to authenticated
  using (public.is_org_admin(organization_id));

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'organization_subscriptions',
    'organization_entitlements'
  ]
  loop
    execute format('alter table public.%I enable row level security', target_table);
    execute format('drop policy if exists %I on public.%I', target_table || '_read_billing', target_table);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.can_manage_billing(organization_id) or public.can_read_audit_log(organization_id))',
      target_table || '_read_billing',
      target_table
    );
  end loop;
end $$;

alter table public.audit_logs enable row level security;
drop policy if exists audit_logs_read on public.audit_logs;
drop policy if exists audit_logs_insert on public.audit_logs;
drop policy if exists audit_logs_update_blocked on public.audit_logs;
drop policy if exists audit_logs_delete_blocked on public.audit_logs;
create policy audit_logs_read
  on public.audit_logs
  for select
  to authenticated
  using (public.can_read_audit_log(organization_id));
create policy audit_logs_insert
  on public.audit_logs
  for insert
  to authenticated
  with check (
    public.is_org_member(organization_id)
    and actor_id = auth.uid()
  );

alter table public.translation_terms enable row level security;
drop policy if exists translation_terms_read on public.translation_terms;
drop policy if exists translation_terms_insert_translation_manager on public.translation_terms;
drop policy if exists translation_terms_update_translation_manager on public.translation_terms;
drop policy if exists translation_terms_delete_translation_manager on public.translation_terms;
create policy translation_terms_read
  on public.translation_terms
  for select
  to authenticated
  using (true);
create policy translation_terms_insert_translation_manager
  on public.translation_terms
  for insert
  to authenticated
  with check (public.can_manage_any_translation());
create policy translation_terms_update_translation_manager
  on public.translation_terms
  for update
  to authenticated
  using (public.can_manage_any_translation())
  with check (public.can_manage_any_translation());
create policy translation_terms_delete_translation_manager
  on public.translation_terms
  for delete
  to authenticated
  using (public.has_any_org_role(array['owner', 'super_admin', 'rig_admin']));

alter table public.translation_approvals enable row level security;
drop policy if exists translation_approvals_read on public.translation_approvals;
drop policy if exists translation_approvals_insert_translation_manager on public.translation_approvals;
drop policy if exists translation_approvals_update_translation_manager on public.translation_approvals;
drop policy if exists translation_approvals_delete_admin on public.translation_approvals;
create policy translation_approvals_read
  on public.translation_approvals
  for select
  to authenticated
  using (organization_id is null or public.is_org_member(organization_id));
create policy translation_approvals_insert_translation_manager
  on public.translation_approvals
  for insert
  to authenticated
  with check (
    (organization_id is null and public.can_manage_any_translation())
    or (organization_id is not null and public.can_manage_translation(organization_id))
  );
create policy translation_approvals_update_translation_manager
  on public.translation_approvals
  for update
  to authenticated
  using (
    (organization_id is null and public.can_manage_any_translation())
    or (organization_id is not null and public.can_manage_translation(organization_id))
  )
  with check (
    (organization_id is null and public.can_manage_any_translation())
    or (organization_id is not null and public.can_manage_translation(organization_id))
  );
create policy translation_approvals_delete_admin
  on public.translation_approvals
  for delete
  to authenticated
  using (
    (organization_id is null and public.has_any_org_role(array['owner', 'super_admin', 'rig_admin']))
    or (organization_id is not null and public.is_org_admin(organization_id))
  );

comment on policy rigs_read_org on public.rigs is
  'RLS_TEST: org member can select own organization rigs; non-member cannot select cross-organization rigs.';
comment on policy rigs_update_org on public.rigs is
  'RLS_TEST: unlocked rig rows can be edited by organization members; locked rig rows require owner/super_admin/rig_admin.';
comment on policy bop_components_insert_safety on public.bop_components is
  'RLS_TEST: BOP component writes require admin or safety role; this is stricter than general organization membership.';
comment on policy well_control_events_insert_well_control on public.well_control_events is
  'RLS_TEST: well-control writes require safety role plus enabled well_control_operational entitlement.';
comment on policy audit_logs_insert on public.audit_logs is
  'RLS_TEST: authenticated users may only insert audit logs for their own organization and actor_id.';

create or replace function public.audit_record_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  before_payload jsonb;
  after_payload jsonb;
  row_payload jsonb;
  target_org uuid;
  target_rig uuid;
  target_well uuid;
  target_record_id uuid;
  audit_domain text := tg_argv[0];
  operation text := lower(tg_op);
  old_locked_by uuid;
  new_locked_by uuid;
  source_trace_payload jsonb := '{}'::jsonb;
begin
  if actor is not null and not exists (
    select 1
    from public.profiles p
    where p.id = actor
  ) then
    actor := null;
  end if;

  if tg_op = 'INSERT' then
    after_payload := to_jsonb(new);
    row_payload := after_payload;
  elsif tg_op = 'UPDATE' then
    before_payload := to_jsonb(old);
    after_payload := to_jsonb(new);
    row_payload := after_payload;
  elsif tg_op = 'DELETE' then
    before_payload := to_jsonb(old);
    row_payload := before_payload;
  end if;

  if tg_table_name = 'organizations' then
    target_org := (row_payload ->> 'id')::uuid;
  else
    target_org := nullif(row_payload ->> 'organization_id', '')::uuid;
  end if;

  target_rig := nullif(row_payload ->> 'rig_id', '')::uuid;
  target_well := nullif(row_payload ->> 'well_id', '')::uuid;
  target_record_id := nullif(row_payload ->> 'id', '')::uuid;

  if tg_op = 'UPDATE' then
    old_locked_by := nullif(before_payload ->> 'locked_by', '')::uuid;
    new_locked_by := nullif(after_payload ->> 'locked_by', '')::uuid;

    if old_locked_by is distinct from new_locked_by then
      if old_locked_by is null and new_locked_by is not null then
        operation := 'lock';
      elsif old_locked_by is not null and new_locked_by is null then
        operation := 'unlock';
      else
        operation := 'lock_transfer';
      end if;
    end if;

    if tg_table_name = 'organizations'
      and (before_payload ->> 'default_unit_system') is distinct from (after_payload ->> 'default_unit_system') then
      audit_domain := 'unit_system';
    elsif tg_table_name = 'rigs'
      and (before_payload ->> 'default_unit_system') is distinct from (after_payload ->> 'default_unit_system') then
      audit_domain := 'unit_system';
    elsif tg_table_name = 'wells'
      and (before_payload ->> 'unit_system') is distinct from (after_payload ->> 'unit_system') then
      audit_domain := 'unit_system';
    end if;
  end if;

  if tg_table_name = 'import_jobs' then
    if coalesce(row_payload ->> 'target_table', '') in (
      'tally_sets',
      'tally_items',
      'bha_components',
      'casing_tally_items',
      'completion_tally_items'
    ) then
      audit_domain := 'tally_import';
    elsif coalesce(row_payload ->> 'target_table', '') in ('surveys', 'survey_stations') then
      audit_domain := 'survey_import';
    end if;
  end if;

  if row_payload ? 'source_trace' then
    source_trace_payload := coalesce(row_payload -> 'source_trace', '{}'::jsonb);
  end if;

  insert into public.audit_logs (
    organization_id,
    rig_id,
    well_id,
    actor_id,
    action,
    target_table,
    target_id,
    before_data,
    after_data,
    displayed_message_key,
    displayed_message_params,
    metadata,
    source_trace
  )
  values (
    target_org,
    target_rig,
    target_well,
    actor,
    audit_domain || '.' || operation,
    tg_table_name,
    target_record_id,
    before_payload,
    after_payload,
    'audit.' || audit_domain || '.' || operation,
    jsonb_build_object(
      'table', tg_table_name,
      'recordId', target_record_id,
      'operation', operation
    ),
    jsonb_build_object(
      'trigger', tg_name,
      'audit_domain', audit_domain,
      'tg_op', tg_op,
      'module_assignment_enforced_at', 'application_layer'
    ),
    source_trace_payload
  );

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

comment on function public.audit_record_change() is
  'Database audit trigger for required operational events: rig/well/unit/BOP/tally/survey/calculation/well-control/approval/lock changes. audit_logs remains append-only.';

drop trigger if exists audit_organizations_changes on public.organizations;
create trigger audit_organizations_changes
  after insert or update on public.organizations
  for each row execute function public.audit_record_change('organization');

do $$
declare
  target_table text;
  audit_domain text;
begin
  for target_table, audit_domain in
    select *
    from (values
      ('rigs', 'rig'),
      ('wells', 'well'),
      ('well_sections', 'well_section'),
      ('bop_components', 'bop_component'),
      ('tally_sets', 'tally'),
      ('tally_items', 'tally'),
      ('bha_components', 'tally'),
      ('casing_tally_items', 'tally'),
      ('completion_tally_items', 'tally'),
      ('surveys', 'survey_import'),
      ('survey_stations', 'survey_import'),
      ('engineering_calculations', 'calculation_save'),
      ('well_control_events', 'well_control_event'),
      ('kill_sheets', 'well_control_event'),
      ('approvals', 'approval'),
      ('import_jobs', 'import'),
      ('import_row_results', 'import'),
      ('mud_systems', 'mud_system'),
      ('mud_properties', 'mud_property'),
      ('tasks', 'task'),
      ('reminders', 'reminder'),
      ('inventory_items', 'inventory'),
      ('module_assignments', 'module_assignment'),
      ('attachments', 'attachment')
    ) as trigger_targets(table_name, domain_name)
  loop
    execute format('drop trigger if exists audit_%I_changes on public.%I', target_table, target_table);
    execute format(
      'create trigger audit_%I_changes after insert or update or delete on public.%I for each row execute function public.audit_record_change(%L)',
      target_table,
      target_table,
      audit_domain
    );
  end loop;
end $$;

comment on table public.user_roles is
  'Organization, rig, and well scoped role grants. RLS: organization members read same-organization grants; owner/super_admin/rig_admin manage grants. First active profile in an organization is bootstrapped as owner.';
comment on table public.module_assignments is
  'Per-module work ownership and permission hints. RLS enforces tenant scope; module assignment controls detailed access at application layer.';
comment on table public.audit_logs is
  'Append-only audit trail. RLS: owner/super_admin/rig_admin/supervisor/auditor read scoped logs; authenticated org members may insert their own audit events; updates/deletes are blocked by trigger.';
comment on table public.well_control_events is
  'Safety-critical well-control event records. RLS: organization members may read; writes require safety role/admin and paid well_control_operational entitlement.';
