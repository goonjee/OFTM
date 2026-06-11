-- Core schema draft for Oil Rig Task Master.
-- RLS policy assumptions are documented as TODO_RLS comments only.
-- Final RLS policies are intentionally not created in this migration.

create extension if not exists pgcrypto;

do $$
begin
  create type public.approval_status as enum (
    'draft',
    'pending_review',
    'approved',
    'rejected',
    'locked',
    'superseded'
  );
exception
  when duplicate_object then null;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  default_locale text not null default 'en',
  allowed_locales text[] not null default array['en']::text[],
  default_unit_system text not null default 'oilfield',
  subscription_plan text not null default 'free_trial',
  subscription_status text not null default 'trialing',
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  billing_customer_ref text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid
);

comment on table public.organizations is
  'Tenant root for organizations. TODO_RLS: authenticated users may read organizations through active membership; organization owners/admins may update billing, locale, and unit defaults.';

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  display_name text,
  email text,
  preferred_locale text not null default 'en',
  timezone text,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.profiles is
  'Supabase auth user profile. TODO_RLS: users may read/update their own profile; organization admins may read/manage profiles in their organizations.';

alter table public.organizations
  add constraint organizations_created_by_fkey foreign key (created_by) references public.profiles(id),
  add constraint organizations_updated_by_fkey foreign key (updated_by) references public.profiles(id);

create table if not exists public.rigs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  rig_number text,
  rig_type text,
  status text not null default 'active',
  timezone text,
  default_unit_system text not null default 'oilfield',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.rigs is
  'Rig setup master record. TODO_RLS: organization members may read assigned rigs; rig setup changes require admin lock and organization/rig admin role.';

create table if not exists public.wells (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  name text not null,
  well_number text,
  field_name text,
  country text,
  region text,
  status text not null default 'planned',
  operation_type text,
  unit_system text,
  report_locale text,
  spud_at timestamptz,
  completed_at timestamptz,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.wells is
  'Well setup master record. TODO_RLS: organization members may read assigned wells; well setup changes require admin lock and assigned rig/well permissions.';

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, profile_id, role_code, rig_id, well_id)
);

comment on table public.user_roles is
  'Organization, rig, and well scoped role grants. TODO_RLS: organization admins manage role grants; users may read active grants that apply to them.';

create table if not exists public.well_sections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  section_name text not null,
  section_type text,
  top_md_value numeric,
  top_md_unit text,
  bottom_md_value numeric,
  bottom_md_unit text,
  top_tvd_value numeric,
  top_tvd_unit text,
  bottom_tvd_value numeric,
  bottom_tvd_unit text,
  hole_diameter_value numeric,
  hole_diameter_unit text,
  casing_outer_diameter_value numeric,
  casing_outer_diameter_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.well_sections is
  'Wellbore section definitions. TODO_RLS: assigned well users may read; edits require well setup lock and approver role for approved records.';

create table if not exists public.bop_components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  component_type text not null,
  name text not null,
  position_order integer,
  pressure_rating_value numeric,
  pressure_rating_unit text,
  bore_size_value numeric,
  bore_size_unit text,
  status text not null default 'active',
  last_tested_at timestamptz,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.bop_components is
  'BOP stack and pressure-control component records. TODO_RLS: assigned rig/well users may read; changes require safety-critical approval and audit logging.';

create table if not exists public.mud_pumps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  pump_number text not null,
  manufacturer text,
  model text,
  liner_size_value numeric,
  liner_size_unit text,
  stroke_length_value numeric,
  stroke_length_unit text,
  max_pressure_value numeric,
  max_pressure_unit text,
  output_per_stroke_value numeric,
  output_per_stroke_unit text,
  status text not null default 'active',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.mud_pumps is
  'Rig mud pump equipment records. TODO_RLS: assigned rig users may read; setup changes require rig setup lock and admin approval.';

create table if not exists public.tanks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  tank_name text not null,
  tank_type text,
  capacity_value numeric,
  capacity_unit text,
  current_volume_value numeric,
  current_volume_unit text,
  status text not null default 'active',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.tanks is
  'Rig tank inventory and capacity setup. TODO_RLS: assigned rig users may read; tank setup changes require rig setup lock.';

create table if not exists public.solids_control_equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  equipment_type text not null,
  name text not null,
  status text not null default 'active',
  capacity_value numeric,
  capacity_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.solids_control_equipment is
  'Solids-control equipment setup. TODO_RLS: assigned rig users may read; setup changes require rig setup lock.';

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  survey_name text not null,
  survey_method text,
  status text not null default 'draft',
  reference_datum text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.surveys is
  'Directional survey headers. TODO_RLS: assigned well users may read; approved survey changes require audit and approval workflow.';

create table if not exists public.survey_stations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  survey_id uuid not null references public.surveys(id) on delete cascade,
  station_number integer not null,
  measured_depth_value numeric not null,
  measured_depth_unit text not null,
  inclination_value numeric not null,
  inclination_unit text not null default 'deg',
  azimuth_value numeric not null,
  azimuth_unit text not null default 'deg',
  true_vertical_depth_value numeric,
  true_vertical_depth_unit text,
  north_south_value numeric,
  north_south_unit text,
  east_west_value numeric,
  east_west_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (survey_id, station_number)
);

comment on table public.survey_stations is
  'Directional survey station rows. TODO_RLS: inherit survey visibility; approved station changes require audit and approval workflow.';

create table if not exists public.tally_sets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  tally_type text not null,
  name text not null,
  is_active boolean not null default false,
  effective_at timestamptz,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.tally_sets is
  'Drill string, casing, completion, and other tally set headers. TODO_RLS: assigned well users may read; tally edits require tally lock and appropriate role.';

create table if not exists public.tally_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  tally_set_id uuid not null references public.tally_sets(id) on delete cascade,
  sequence_number integer not null,
  component_type text not null,
  description text,
  serial_number text,
  length_value numeric,
  length_unit text,
  outer_diameter_value numeric,
  outer_diameter_unit text,
  inner_diameter_value numeric,
  inner_diameter_unit text,
  weight_value numeric,
  weight_unit text,
  grade text,
  connection text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (tally_set_id, sequence_number)
);

comment on table public.tally_items is
  'Generic tally row items. TODO_RLS: inherit tally set visibility; changes require tally lock where active/approved.';

create table if not exists public.bha_components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  tally_set_id uuid references public.tally_sets(id) on delete set null,
  sequence_number integer not null,
  component_type text not null,
  description text,
  serial_number text,
  length_value numeric,
  length_unit text,
  outer_diameter_value numeric,
  outer_diameter_unit text,
  inner_diameter_value numeric,
  inner_diameter_unit text,
  fishing_neck_value numeric,
  fishing_neck_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.bha_components is
  'BHA component records. TODO_RLS: assigned well users may read; active BHA changes require tally/admin lock and audit.';

create table if not exists public.casing_tally_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  tally_set_id uuid references public.tally_sets(id) on delete set null,
  sequence_number integer not null,
  joint_number text,
  description text,
  length_value numeric,
  length_unit text,
  outer_diameter_value numeric,
  outer_diameter_unit text,
  weight_value numeric,
  weight_unit text,
  grade text,
  connection text,
  heat_number text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.casing_tally_items is
  'Casing tally row items. TODO_RLS: assigned well users may read; active casing tally changes require lock and audit.';

create table if not exists public.completion_tally_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  tally_set_id uuid references public.tally_sets(id) on delete set null,
  sequence_number integer not null,
  item_number text,
  component_type text not null,
  description text,
  length_value numeric,
  length_unit text,
  outer_diameter_value numeric,
  outer_diameter_unit text,
  inner_diameter_value numeric,
  inner_diameter_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.completion_tally_items is
  'Completion tally row items. TODO_RLS: assigned well users may read; active completion tally changes require lock and audit.';

create table if not exists public.mud_systems (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  name text not null,
  fluid_type text,
  is_active boolean not null default false,
  active_density_value numeric,
  active_density_unit text,
  active_volume_value numeric,
  active_volume_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.mud_systems is
  'Active and historical mud systems. TODO_RLS: assigned well users may read; active mud system edits require mud/admin lock.';

create table if not exists public.mud_tank_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  mud_system_id uuid not null references public.mud_systems(id) on delete cascade,
  tank_id uuid not null references public.tanks(id) on delete restrict,
  assigned_volume_value numeric,
  assigned_volume_unit text,
  is_active boolean not null default true,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (mud_system_id, tank_id)
);

comment on table public.mud_tank_assignments is
  'Mud system to tank assignments. TODO_RLS: inherit mud system visibility; edits require active mud system lock.';

create table if not exists public.mud_properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  mud_system_id uuid not null references public.mud_systems(id) on delete cascade,
  sample_at timestamptz not null default now(),
  density_value numeric,
  density_unit text,
  funnel_viscosity_value numeric,
  funnel_viscosity_unit text,
  plastic_viscosity_value numeric,
  plastic_viscosity_unit text,
  yield_point_value numeric,
  yield_point_unit text,
  gel_10_sec_value numeric,
  gel_10_sec_unit text,
  gel_10_min_value numeric,
  gel_10_min_unit text,
  ph_value numeric,
  chloride_value numeric,
  chloride_unit text,
  calcium_value numeric,
  calcium_unit text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.mud_properties is
  'Mud property sample records. TODO_RLS: assigned well users may read; approved report samples require audit on change.';

create table if not exists public.mud_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  mud_system_id uuid references public.mud_systems(id) on delete set null,
  from_tank_id uuid references public.tanks(id) on delete set null,
  to_tank_id uuid references public.tanks(id) on delete set null,
  transfer_at timestamptz not null default now(),
  volume_value numeric not null,
  volume_unit text not null,
  density_value numeric,
  density_unit text,
  reason text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.mud_transfers is
  'Mud movement and transfer records. TODO_RLS: assigned rig/well users may read; transfer edits after posting require audit and approval.';

create table if not exists public.engineering_calculations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  calculation_type text not null,
  formula_id text not null,
  source_reference text not null,
  input_snapshot jsonb not null default '{}'::jsonb,
  result_value numeric,
  result_unit text,
  result_payload jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  safety_critical boolean not null default false,
  review_notice text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.engineering_calculations is
  'Formula calculation records. TODO_RLS: assigned rig/well users may read; safety-critical calculations require review role, audit, and source trace.';

comment on column public.engineering_calculations.formula_id is
  'Stable language-neutral formula identifier. Do not replace with translated formula text.';

comment on column public.engineering_calculations.source_reference is
  'Source reference used to verify the calculation. Safety-critical records must store this reference alongside formula_id.';

comment on column public.engineering_calculations.source_trace is
  'Formula trace JSON. Store formula_id, source_reference, unit basis, reviewer notes, and TODO_SOURCE_REQUIRED markers where source confirmation is incomplete.';

create table if not exists public.well_control_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  event_type text not null,
  event_status text not null default 'open',
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  sidpp_value numeric,
  sidpp_unit text,
  sicp_value numeric,
  sicp_unit text,
  pit_gain_value numeric,
  pit_gain_unit text,
  current_mud_weight_value numeric,
  current_mud_weight_unit text,
  safety_critical boolean not null default true,
  review_notice text not null default 'For engineering review - verify before field use.',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.well_control_events is
  'Safety-critical well-control event records. TODO_RLS: paid plan and well-control role required for operational use; supervisor approval required for closure or handover.';

create table if not exists public.kill_sheets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  well_control_event_id uuid not null references public.well_control_events(id) on delete cascade,
  sheet_status text not null default 'draft',
  input_snapshot jsonb not null default '{}'::jsonb,
  calculation_snapshot jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  safety_critical boolean not null default true,
  review_notice text not null default 'For engineering review - verify before field use.',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.kill_sheets is
  'Safety-critical kill sheet snapshots linked to well-control events. TODO_RLS: well-control role required; formulas must carry source trace and review approval.';

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  item_name text not null,
  item_category text,
  sku text,
  quantity_value numeric not null default 0,
  quantity_unit text,
  reorder_level_value numeric,
  reorder_level_unit text,
  location text,
  status text not null default 'active',
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.inventory_items is
  'Organization, rig, and well inventory records. TODO_RLS: assigned users may read relevant inventory; admin/material roles manage quantities and locks.';

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  title text not null,
  description text,
  due_at timestamptz not null,
  completed_at timestamptz,
  assigned_to uuid references public.profiles(id),
  status text not null default 'open',
  priority text not null default 'normal',
  safety_critical boolean not null default false,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.reminders is
  'Operational reminders and overdue work cues. TODO_RLS: assigned users and supervisors may read; safety-critical reminders require audit on status changes.';

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'open',
  priority text not null default 'normal',
  assigned_to uuid references public.profiles(id),
  due_at timestamptz,
  completed_at timestamptz,
  safety_critical boolean not null default false,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.tasks is
  'Task Manager records. TODO_RLS: assigned users may manage their tasks; supervisors/admins may manage rig/well task queues.';

create table if not exists public.module_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  module_code text not null,
  assigned_to uuid not null references public.profiles(id) on delete cascade,
  role_code text,
  status text not null default 'active',
  starts_at timestamptz,
  ends_at timestamptz,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.module_assignments is
  'Per-module work ownership and permission hints. TODO_RLS: supervisors/admins manage assignments; assigned users may read their own assignments.';

create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete cascade,
  well_id uuid references public.wells(id) on delete cascade,
  target_table text not null,
  target_id uuid not null,
  approval_status public.approval_status not null default 'pending_review',
  requested_by uuid references public.profiles(id),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  comments text,
  safety_critical boolean not null default false,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.approvals is
  'Approval workflow records for locked, safety-critical, and admin-controlled records. TODO_RLS: approvers may review scoped requests; requesters may read their requests.';

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  target_module_code text not null,
  target_table text not null,
  file_name text not null,
  file_type text not null,
  storage_path text,
  worksheet_name text,
  file_locale text,
  header_locale text,
  detected_decimal_separator text,
  detected_thousands_separator text,
  confirmed_decimal_separator text,
  confirmed_thousands_separator text,
  confirmed_unit_system text,
  raw_headers jsonb not null default '[]'::jsonb,
  sample_rows jsonb not null default '[]'::jsonb,
  import_status text not null default 'uploaded',
  safety_critical boolean not null default false,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  constraint import_jobs_decimal_separator_check
    check (confirmed_decimal_separator is null or confirmed_decimal_separator in ('.', ',')),
  constraint import_jobs_thousands_separator_check
    check (confirmed_thousands_separator is null or confirmed_thousands_separator in ('.', ',', ' ', '''', 'none'))
);

comment on table public.import_jobs is
  'CSV/XLSX import job metadata. TODO_RLS: import/apply permissions depend on organization, rig, well, module, subscription, lock state, and safety-critical approval.';

comment on column public.import_jobs.header_locale is
  'Detected or selected language of source headers. Column mapping must not depend only on exact English names.';

comment on column public.import_jobs.confirmed_decimal_separator is
  'User-confirmed decimal separator before import apply. Internal numeric storage remains normalized.';

comment on column public.import_jobs.confirmed_thousands_separator is
  'User-confirmed thousands separator before import apply when detected or selected.';

create table if not exists public.import_column_aliases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  target_module_code text not null,
  target_table text not null,
  target_column text not null,
  locale text not null default 'en',
  alias text not null,
  normalized_alias text not null,
  unit_hint text,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, target_module_code, target_table, target_column, locale, normalized_alias)
);

comment on table public.import_column_aliases is
  'Per-organization localized aliases for import target columns. TODO_RLS: admins manage aliases; import users may read aliases for assigned modules.';

create table if not exists public.import_column_mappings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  import_job_id uuid not null references public.import_jobs(id) on delete cascade,
  source_column_index integer not null,
  source_column_header text not null,
  source_column_locale text,
  normalized_source_header text,
  target_table text not null,
  target_column text not null,
  target_field_key text not null,
  matched_alias_id uuid references public.import_column_aliases(id) on delete set null,
  match_confidence numeric,
  source_unit text,
  target_unit text,
  unit_confirmed boolean not null default false,
  decimal_format_confirmed boolean not null default false,
  parse_profile jsonb not null default '{}'::jsonb,
  transform_key text,
  is_required boolean not null default false,
  is_ignored boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (import_job_id, source_column_index)
);

comment on table public.import_column_mappings is
  'User-confirmed source-to-target column mappings with localized alias, unit, and numeric parse metadata. TODO_RLS: import users may draft mappings; safety-critical apply requires review.';

comment on column public.import_column_mappings.parse_profile is
  'Stores decimal/thousands detection evidence and normalized parsing settings. Parsed numeric values must be stored internally as normalized numbers.';

create table if not exists public.import_row_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  import_job_id uuid not null references public.import_jobs(id) on delete cascade,
  row_number integer not null,
  row_status text not null default 'pending',
  raw_row jsonb not null default '{}'::jsonb,
  normalized_row jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  source_references jsonb not null default '[]'::jsonb,
  applied_to_table text,
  applied_to_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (import_job_id, row_number)
);

comment on table public.import_row_results is
  'Row-level import validation and normalized data preview. TODO_RLS: users with import access may read results; apply writes must honor locks, approvals, and safety-critical review.';

comment on column public.import_row_results.normalized_row is
  'Normalized row data after unit conversion and decimal/thousands parsing. Do not store localized numeric strings as operational values.';

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  report_type text not null,
  report_status text not null default 'draft',
  language_mode text not null default 'english',
  locale text not null default 'en',
  safety_text_locale text not null default 'en',
  has_unapproved_safety_translation boolean not null default false,
  partial_translation_note_key text,
  partial_translation_note_params jsonb,
  unit_system text,
  generated_timezone text,
  generated_at timestamptz,
  storage_path text,
  filters jsonb not null default '{}'::jsonb,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  constraint reports_language_mode_check
    check (language_mode in ('english', 'current_user_language', 'organization_default_language'))
);

comment on table public.reports is
  'Localized report metadata. TODO_RLS: report access must follow organization, rig, well, subscription, and export permissions.';

comment on column public.reports.locale is
  'Locale used for report labels and formatting. Stored operational enum/code values remain language-neutral.';

comment on column public.reports.language_mode is
  'Language-neutral report language selection: english, current_user_language, or organization_default_language.';

comment on column public.reports.safety_text_locale is
  'Locale used for safety-critical report text. Use en when approved translation is unavailable.';

comment on column public.reports.partial_translation_note_key is
  'Message key for note: Some safety-critical text is shown in English because approved translation is unavailable.';

comment on column public.reports.unit_system is
  'Unit display system used when the report was generated; calculation storage remains locale-independent.';

comment on column public.reports.generated_timezone is
  'Timezone used for displayed report timestamps.';

create table if not exists public.export_header_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  locale text not null default 'en',
  template_type text not null default 'company',
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, name, locale)
);

comment on table public.export_header_templates is
  'Company export header templates. TODO_RLS: organization admins manage; export users may read active templates.';

create table if not exists public.export_header_template_columns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  template_id uuid not null references public.export_header_templates(id) on delete cascade,
  target_table text not null,
  target_column text not null,
  header_label text not null,
  unit_policy text not null default 'header',
  sort_order integer,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (template_id, target_table, target_column),
  constraint export_header_template_columns_unit_policy_check
    check (unit_policy in ('header', 'metadata', 'both'))
);

comment on table public.export_header_template_columns is
  'Column labels for company export templates. TODO_RLS: inherit export_header_templates access.';

create table if not exists public.export_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  report_id uuid references public.reports(id) on delete set null,
  export_format text not null,
  export_status text not null default 'draft',
  header_mode text not null default 'english',
  language_mode text not null default 'english',
  locale text not null default 'en',
  safety_text_locale text not null default 'en',
  has_unapproved_safety_translation boolean not null default false,
  partial_translation_note_key text,
  partial_translation_note_params jsonb,
  unit_system text,
  generated_timezone text,
  template_id uuid references public.export_header_templates(id) on delete set null,
  unit_header_policy text not null default 'header',
  include_source_references boolean not null default false,
  include_warnings boolean not null default false,
  safety_critical boolean not null default false,
  filters jsonb not null default '{}'::jsonb,
  storage_path text,
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  constraint export_jobs_header_mode_check
    check (header_mode in ('english', 'current_locale', 'company_template')),
  constraint export_jobs_language_mode_check
    check (language_mode in ('english', 'current_user_language', 'organization_default_language')),
  constraint export_jobs_unit_header_policy_check
    check (unit_header_policy in ('header', 'metadata', 'both')),
  constraint export_jobs_safety_metadata_check
    check (
      safety_critical = false
      or (include_source_references = true and include_warnings = true)
    )
);

comment on table public.export_jobs is
  'CSV/XLSX export jobs with header mode, locale, unit, source-reference, and warning requirements. TODO_RLS: export permissions depend on subscription, role, organization, rig, well, and safety-critical review status.';

comment on column public.export_jobs.header_mode is
  'Language-neutral code: english, current_locale, or company_template. Header labels are rendered at export time.';

comment on column public.export_jobs.language_mode is
  'Language-neutral report/export language selection: english, current_user_language, or organization_default_language.';

comment on column public.export_jobs.safety_text_locale is
  'Locale used for safety-critical export text. Use en when approved translation is unavailable.';

comment on column public.export_jobs.partial_translation_note_key is
  'Message key for note: Some safety-critical text is shown in English because approved translation is unavailable.';

comment on column public.export_jobs.unit_header_policy is
  'Controls whether units appear in headers, metadata, or both. Exports must always include units in headers or metadata.';

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_table text not null,
  target_id uuid,
  before_data jsonb,
  after_data jsonb,
  locale text,
  displayed_message_key text,
  displayed_message_params jsonb,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.audit_logs is
  'Append-only audit trail. TODO_RLS: organization admins/supervisors read scoped logs; application service role inserts logs; updates/deletes are blocked by trigger.';

comment on column public.audit_logs.displayed_message_key is
  'Optional UI translation key used when displaying this audit event. Do not store translated operational enum/code values here.';

comment on column public.audit_logs.displayed_message_params is
  'Optional ICU-style message params for localized display. Operational data remains in neutral before_data/after_data payloads.';

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

drop trigger if exists prevent_audit_log_update on public.audit_logs;
create trigger prevent_audit_log_update
  before update on public.audit_logs
  for each row execute function public.prevent_audit_log_mutation();

drop trigger if exists prevent_audit_log_delete on public.audit_logs;
create trigger prevent_audit_log_delete
  before delete on public.audit_logs
  for each row execute function public.prevent_audit_log_mutation();

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid references public.rigs(id) on delete set null,
  well_id uuid references public.wells(id) on delete set null,
  attached_to_table text not null,
  attached_to_id uuid not null,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles(id),
  locked_by uuid references public.profiles(id),
  locked_at timestamptz,
  approval_status public.approval_status not null default 'draft',
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.attachments is
  'File attachment metadata for operational records. TODO_RLS: inherit attached record visibility; safety-critical attachments require audit on add/remove.';

create table if not exists public.translation_terms (
  id uuid primary key default gen_random_uuid(),
  term_key text not null unique,
  category text not null,
  source_locale text not null default 'en',
  source_text text not null,
  safety_critical boolean not null default false,
  technical_review_required boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id)
);

comment on table public.translation_terms is
  'Optional future translation source catalog. TODO_RLS: translation managers may manage; safety-critical terms require technical review before use.';

create table if not exists public.translation_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  term_id uuid not null references public.translation_terms(id) on delete cascade,
  locale text not null,
  translated_text text,
  approval_status public.approval_status not null default 'draft',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  technical_reviewer_id uuid references public.profiles(id),
  technical_reviewed_at timestamptz,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, term_id, locale)
);

comment on table public.translation_approvals is
  'Optional future approval records for translated UI/report text. TODO_RLS: only approved safety-critical translations may be used; otherwise fall back to English.';

create table if not exists public.organization_terminology_overrides (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  term_id uuid references public.translation_terms(id) on delete cascade,
  term_key text not null,
  locale text not null,
  override_text text not null,
  approval_status public.approval_status not null default 'draft',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, term_key, locale)
);

comment on table public.organization_terminology_overrides is
  'Optional future organization-specific terminology overrides. TODO_RLS: organization admins and translation managers may manage approved overrides.';

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'organizations',
    'profiles',
    'rigs',
    'wells',
    'user_roles',
    'well_sections',
    'bop_components',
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
    'engineering_calculations',
    'well_control_events',
    'kill_sheets',
    'inventory_items',
    'reminders',
    'tasks',
    'module_assignments',
    'approvals',
    'import_jobs',
    'import_column_aliases',
    'import_column_mappings',
    'import_row_results',
    'reports',
    'export_header_templates',
    'export_header_template_columns',
    'export_jobs',
    'attachments',
    'translation_terms',
    'translation_approvals',
    'organization_terminology_overrides'
  ]
  loop
    execute format('drop trigger if exists set_%I_updated_at on public.%I', target_table, target_table);
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      target_table,
      target_table
    );
  end loop;
end $$;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'profiles',
    'rigs',
    'wells',
    'user_roles',
    'well_sections',
    'bop_components',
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
    'engineering_calculations',
    'well_control_events',
    'kill_sheets',
    'inventory_items',
    'reminders',
    'tasks',
    'module_assignments',
    'approvals',
    'import_jobs',
    'import_column_aliases',
    'import_column_mappings',
    'import_row_results',
    'reports',
    'export_header_templates',
    'export_header_template_columns',
    'export_jobs',
    'audit_logs',
    'attachments',
    'translation_approvals',
    'organization_terminology_overrides'
  ]
  loop
    execute format(
      'create index if not exists %I on public.%I (organization_id)',
      'idx_' || target_table || '_organization_id',
      target_table
    );
  end loop;

  foreach target_table in array array[
    'wells',
    'user_roles',
    'well_sections',
    'bop_components',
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
    'engineering_calculations',
    'well_control_events',
    'kill_sheets',
    'inventory_items',
    'reminders',
    'tasks',
    'module_assignments',
    'approvals',
    'import_jobs',
    'import_column_mappings',
    'import_row_results',
    'reports',
    'export_jobs',
    'audit_logs',
    'attachments'
  ]
  loop
    execute format(
      'create index if not exists %I on public.%I (rig_id)',
      'idx_' || target_table || '_rig_id',
      target_table
    );
  end loop;

  foreach target_table in array array[
    'user_roles',
    'well_sections',
    'bop_components',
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
    'engineering_calculations',
    'well_control_events',
    'kill_sheets',
    'inventory_items',
    'reminders',
    'tasks',
    'module_assignments',
    'approvals',
    'import_jobs',
    'import_column_mappings',
    'import_row_results',
    'reports',
    'export_jobs',
    'audit_logs',
    'attachments'
  ]
  loop
    execute format(
      'create index if not exists %I on public.%I (well_id)',
      'idx_' || target_table || '_well_id',
      target_table
    );
  end loop;

  foreach target_table in array array[
    'organizations',
    'profiles',
    'rigs',
    'wells',
    'user_roles',
    'well_sections',
    'bop_components',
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
    'engineering_calculations',
    'well_control_events',
    'kill_sheets',
    'inventory_items',
    'reminders',
    'tasks',
    'module_assignments',
    'approvals',
    'import_jobs',
    'import_column_aliases',
    'import_column_mappings',
    'import_row_results',
    'reports',
    'export_header_templates',
    'export_header_template_columns',
    'export_jobs',
    'audit_logs',
    'attachments',
    'translation_terms',
    'translation_approvals',
    'organization_terminology_overrides'
  ]
  loop
    execute format(
      'create index if not exists %I on public.%I (created_at)',
      'idx_' || target_table || '_created_at',
      target_table
    );
  end loop;
end $$;

create index if not exists idx_profiles_email on public.profiles (email);
create index if not exists idx_user_roles_profile_id on public.user_roles (profile_id);
create index if not exists idx_surveys_well_status on public.surveys (well_id, status);
create index if not exists idx_survey_stations_survey_depth on public.survey_stations (survey_id, measured_depth_value);
create index if not exists idx_tally_items_tally_set_sequence on public.tally_items (tally_set_id, sequence_number);
create index if not exists idx_mud_properties_sample_at on public.mud_properties (sample_at);
create index if not exists idx_engineering_calculations_formula on public.engineering_calculations (formula_id);
create index if not exists idx_well_control_events_status on public.well_control_events (well_id, event_status);
create index if not exists idx_kill_sheets_event_id on public.kill_sheets (well_control_event_id);
create index if not exists idx_tasks_assigned_to on public.tasks (assigned_to);
create index if not exists idx_reminders_due_at on public.reminders (due_at);
create index if not exists idx_approvals_target on public.approvals (target_table, target_id);
create index if not exists idx_import_jobs_target_status on public.import_jobs (target_module_code, target_table, import_status);
create index if not exists idx_import_column_aliases_lookup
  on public.import_column_aliases (target_module_code, target_table, target_column, locale, normalized_alias);
create index if not exists idx_import_column_mappings_job_target
  on public.import_column_mappings (import_job_id, target_table, target_column);
create index if not exists idx_import_row_results_job_status
  on public.import_row_results (import_job_id, row_status);
create index if not exists idx_reports_locale on public.reports (locale);
create index if not exists idx_reports_language_mode on public.reports (language_mode, locale);
create index if not exists idx_reports_type_status on public.reports (report_type, report_status);
create index if not exists idx_export_header_templates_locale
  on public.export_header_templates (organization_id, locale, is_active);
create index if not exists idx_export_header_template_columns_template
  on public.export_header_template_columns (template_id, sort_order);
create index if not exists idx_export_jobs_header_mode
  on public.export_jobs (header_mode, export_format, export_status);
create index if not exists idx_export_jobs_language_mode
  on public.export_jobs (language_mode, locale);
create index if not exists idx_audit_logs_target on public.audit_logs (target_table, target_id);
create index if not exists idx_audit_logs_message_key on public.audit_logs (displayed_message_key);
create index if not exists idx_attachments_target on public.attachments (attached_to_table, attached_to_id);
create index if not exists idx_translation_terms_category on public.translation_terms (category);
create index if not exists idx_translation_approvals_term_locale on public.translation_approvals (term_id, locale);
create unique index if not exists idx_translation_approvals_global_unique
  on public.translation_approvals (term_id, locale)
  where organization_id is null;
create index if not exists idx_organization_terminology_overrides_term_locale
  on public.organization_terminology_overrides (term_key, locale);
