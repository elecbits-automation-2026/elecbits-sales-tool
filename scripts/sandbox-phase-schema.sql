-- A faithful-enough replica of the live schema for trigger testing ONLY.
-- Column names, types, defaults and check constraints copied from
-- supabase/10-sales-port.sql, 23-pipeline-brain.sql and 24-rfq-links.sql.
create extension if not exists pgcrypto;
create schema if not exists core;
create schema if not exists sales;
create schema if not exists auth;

-- Supabase's auth.uid() stands in as a settable session variable, so a test
-- can "sign in" as any person.
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.uid', true), '')::uuid;
$$;
create or replace function public.is_admin() returns boolean language sql stable as $$
  select false;
$$;

create table core.people (
  id uuid primary key default gen_random_uuid(),
  name text, email text, auth_id uuid
);
create table core.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null, owner_id uuid references core.people(id) on delete set null
);
create table sales.people_detail (
  person_id uuid primary key references core.people(id) on delete cascade,
  role text not null default 'agent' check (role in ('admin','dept_head','agent')),
  dept text, active boolean not null default true, capacity int
);
create table sales.deals (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  org_id uuid not null references core.orgs(id) on delete cascade,
  owner_id uuid references core.people(id) on delete set null,
  secondary_owner_id uuid references core.people(id) on delete set null,
  value numeric(14,2) not null default 0,
  currency text not null default 'INR',
  stage text not null default 'lead'
    check (stage in ('lead','first_meeting','physical_meeting','rfq','project_id',
                     'pm_added','quote_lld','negotiation','closure','po')),
  lost boolean not null default false,
  lost_note text,
  product text, contact_id uuid, context text,
  temperature text default 'cold' check (temperature in ('cold','warm','rfq','hot')),
  temperature_at timestamptz, temperature_why text,
  plan_summary text, plan_updated_at timestamptz, plan_log jsonb,
  request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table sales.deal_moves (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references sales.deals(id) on delete cascade,
  from_stage text, to_stage text not null,
  summary text, facts jsonb not null default '{}'::jsonb, risks jsonb not null default '[]'::jsonb,
  author_id uuid references core.people(id) on delete set null,
  at timestamptz not null default now()
);
create table sales.temperature_moves (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references sales.deals(id) on delete cascade,
  from_temp text,
  to_temp text not null check (to_temp in ('cold','warm','rfq','hot','won','lost')),
  why text, evidence text,
  decided text not null default 'ai' check (decided in ('ai','human','ai_confirmed')),
  by_id uuid references core.people(id) on delete set null,
  at timestamptz not null default now()
);
create table sales.rfq_links (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid references sales.deals(id) on delete set null,
  org_id uuid references core.orgs(id) on delete cascade,
  status text not null default 'created', response jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table sales.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.orgs(id) on delete cascade,
  deal_id uuid references sales.deals(id) on delete set null,
  assignee_id uuid references core.people(id) on delete cascade,
  author_id uuid references core.people(id) on delete set null,
  title text not null, details text, due date,
  status text not null default 'open' check (status in ('open','doing','done')),
  source text not null default 'manual',
  created_at timestamptz not null default now()
);
create table core.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.orgs(id) on delete cascade,
  name text, is_primary boolean default false
);
create table sales.org_activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.orgs(id) on delete cascade,
  deal_id uuid, kind text, direction text, body text,
  author_id uuid, occurred_at timestamptz default now(), at timestamptz default now()
);
create table sales.commitments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references core.orgs(id) on delete cascade,
  side text, what text, owner_id uuid, due date, status text default 'open',
  certainty text, created_at timestamptz default now()
);

-- The live admin test, copied verbatim from 10-sales-port.sql:325-331.
create or replace function sales.is_sales_admin() returns boolean
  language sql stable security definer set search_path = sales, core, public as $$
  select exists (
    select 1 from sales.people_detail d
    join core.people p on p.id = d.person_id
    where coalesce(p.auth_id, p.id) = auth.uid()
      and d.role in ('admin','dept_head') and d.active
  ) or public.is_admin();
$$;
/* sales.auth_person_id() is deliberately NOT created here. It ships in
   37-task-read-policy.sql, and the sandbox used to pre-create it — which is
   precisely why 38's dependency on it went unnoticed until the migration hit a
   production database that had never run 37. The migration now creates it
   itself (step 0), and leaving it out here is what proves that. */
