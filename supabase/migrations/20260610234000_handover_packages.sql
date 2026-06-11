-- Shift handover / work-continuity package storage.
-- Packages reference operational records instead of duplicating record bodies.

create table if not exists public.handover_packages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rig_id uuid not null references public.rigs(id) on delete cascade,
  well_id uuid not null references public.wells(id) on delete cascade,
  handover_type text not null,
  handover_status text not null default 'draft',
  sender_id uuid references public.profiles(id) on delete set null,
  receiver_id uuid references public.profiles(id) on delete set null,
  receiver_label text,
  supervisor_approved_by uuid references public.profiles(id) on delete set null,
  supervisor_approved_at timestamptz,
  sent_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  closed_at timestamptz,
  current_operation text,
  current_depth_md_value numeric,
  current_depth_md_unit text,
  current_depth_tvd_value numeric,
  current_depth_tvd_unit text,
  active_tally_set_id uuid references public.tally_sets(id) on delete set null,
  active_mud_system_id uuid references public.mud_systems(id) on delete set null,
  latest_mud_report_id uuid references public.mud_properties(id) on delete set null,
  well_control_event_id uuid references public.well_control_events(id) on delete set null,
  referenced_task_ids uuid[] not null default '{}'::uuid[],
  referenced_reminder_ids uuid[] not null default '{}'::uuid[],
  referenced_calculation_ids uuid[] not null default '{}'::uuid[],
  referenced_attachment_ids uuid[] not null default '{}'::uuid[],
  sender_notes text,
  receiver_checklist jsonb not null default '[]'::jsonb,
  receiver_response_notes text,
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
  constraint handover_packages_status_check
    check (handover_status in (
      'draft',
      'sent',
      'accepted',
      'rejected',
      'supervisor_approved',
      'closed'
    ))
);

comment on table public.handover_packages is
  'Shift handover/work-continuity packages. Stores references to rig, well, tallies, mud reports, tasks, reminders, calculations, well-control events, and attachments. RLS: organization membership plus handover feature gate, role, and module assignment are enforced by policies/helpers; sender/receiver/supervisor workflow is enforced by application logic.';

comment on column public.handover_packages.referenced_task_ids is
  'References tasks included in the handover package. Do not duplicate task contents.';

comment on column public.handover_packages.referenced_reminder_ids is
  'References reminders included in the handover package. Do not duplicate reminder contents.';

comment on column public.handover_packages.referenced_calculation_ids is
  'References engineering calculation records included in the handover package. Do not duplicate formula results.';

comment on column public.handover_packages.referenced_attachment_ids is
  'References attachments included in the handover package. Do not duplicate attachment files.';

create trigger set_updated_at_handover_packages
  before update on public.handover_packages
  for each row execute function public.set_updated_at();

create index if not exists idx_handover_packages_org
  on public.handover_packages (organization_id);

create index if not exists idx_handover_packages_rig
  on public.handover_packages (rig_id);

create index if not exists idx_handover_packages_well
  on public.handover_packages (well_id);

create index if not exists idx_handover_packages_status
  on public.handover_packages (handover_status);

create index if not exists idx_handover_packages_receiver
  on public.handover_packages (receiver_id);

create index if not exists idx_handover_packages_created_at
  on public.handover_packages (created_at);

alter table public.handover_packages enable row level security;

drop policy if exists handover_packages_read_org
  on public.handover_packages;
drop policy if exists handover_packages_insert_handover
  on public.handover_packages;
drop policy if exists handover_packages_update_handover
  on public.handover_packages;
drop policy if exists handover_packages_delete_admin
  on public.handover_packages;

create policy handover_packages_read_org
  on public.handover_packages
  for select
  to authenticated
  using (public.is_org_member(organization_id));

create policy handover_packages_insert_handover
  on public.handover_packages
  for insert
  to authenticated
  with check (public.can_write_feature_record(organization_id, locked_by, 'handover'));

create policy handover_packages_update_handover
  on public.handover_packages
  for update
  to authenticated
  using (public.can_write_feature_record(organization_id, locked_by, 'handover'))
  with check (public.can_write_feature_record(organization_id, locked_by, 'handover'));

create policy handover_packages_delete_admin
  on public.handover_packages
  for delete
  to authenticated
  using (
    public.is_org_admin(organization_id)
    and public.can_write_feature_record(organization_id, locked_by, 'handover')
  );

comment on policy handover_packages_insert_handover
  on public.handover_packages is
  'RLS: handover writes require active subscription/trial, handover entitlement, permitted role, and ADM09 assignment. Safety-critical close/approval sequencing is enforced by application workflow.';
