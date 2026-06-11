-- Billing foundation for organization-level Stripe subscriptions.
-- RLS policy assumptions are documented as TODO_RLS comments only.

alter table public.organizations
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

create unique index if not exists organizations_stripe_customer_id_idx
  on public.organizations (stripe_customer_id)
  where stripe_customer_id is not null;

create unique index if not exists organizations_stripe_subscription_id_idx
  on public.organizations (stripe_subscription_id)
  where stripe_subscription_id is not null;

create table if not exists public.organization_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_code text not null default 'free_trial',
  subscription_status text not null default 'trialing',
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_start timestamptz,
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id),
  unique (stripe_subscription_id),
  constraint organization_subscriptions_status_check
    check (
      subscription_status in (
        'trialing',
        'active',
        'past_due',
        'canceled',
        'unpaid',
        'incomplete'
      )
    )
);

comment on table public.organization_subscriptions is
  'Organization-level Stripe subscription state. TODO_RLS: billing admins may read; service role/webhook writes; feature gates must read this server-side state.';

create table if not exists public.organization_entitlements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  feature_key text not null,
  enabled boolean not null default false,
  limit_value numeric,
  limit_unit text,
  source_plan_code text not null,
  source_subscription_id uuid references public.organization_subscriptions(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  source_trace jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  unique (organization_id, feature_key)
);

comment on table public.organization_entitlements is
  'Server-side organization feature gates derived from subscription status and plan. TODO_RLS: billing/admin roles may read; only service role should write derived entitlement rows.';

drop trigger if exists set_organization_subscriptions_updated_at
  on public.organization_subscriptions;
create trigger set_organization_subscriptions_updated_at
  before update on public.organization_subscriptions
  for each row execute function public.set_updated_at();

drop trigger if exists set_organization_entitlements_updated_at
  on public.organization_entitlements;
create trigger set_organization_entitlements_updated_at
  before update on public.organization_entitlements
  for each row execute function public.set_updated_at();

create index if not exists organization_subscriptions_organization_id_idx
  on public.organization_subscriptions (organization_id);
create index if not exists organization_subscriptions_status_idx
  on public.organization_subscriptions (subscription_status);
create index if not exists organization_entitlements_organization_id_idx
  on public.organization_entitlements (organization_id);
create index if not exists organization_entitlements_feature_key_idx
  on public.organization_entitlements (feature_key);
