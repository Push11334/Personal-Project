-- TrowelPay database schema (step one).
-- Run this once in the Supabase SQL editor, or with `supabase db push`.
--
-- Security model
-- * Every job, invoice and reminder belongs to a company. People see a company's
--   data only if they are a member of it. This is enforced here, in the database,
--   by row level security, so a bug in the app cannot show one company's data to another.
-- * Two-step login: once someone has turned on an authenticator app, the database
--   refuses company data unless this sign-in passed the second step (aal2).
-- * Companies can require two-step login for owners (on by default).
-- * Billing fields are written only by the server (Stripe webhook) with the service key.
-- Tests for these rules: supabase/tests/rls_test.sql (run with scripts/test-rls.sh).

create extension if not exists pgcrypto;

-- Helper functions live in a schema the public API doesn't expose.
create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- tables

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  require_owner_mfa boolean not null default true,
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  plan text check (plan in ('starter', 'crew', 'pro')),
  subscription_status text,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  created_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_members_user_idx on public.company_members (user_id);

-- One row per person, created automatically when they sign up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  company_id uuid references public.companies (id) on delete set null,
  full_name text,
  phone text,
  cc_email text,
  email_reminders boolean not null default true,
  sms_reminders boolean not null default false,
  reminder_days int[] not null default '{7,2,0}',
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  name text not null,
  payer_name text,
  address text,
  role text not null default 'sub' check (role in ('gc', 'sub')),
  contract_value numeric(14, 2) not null default 0 check (contract_value >= 0),
  holdback_percent numeric(5, 2) not null default 10 check (holdback_percent between 0 and 100),
  contract_date date not null,
  substantial_performance_date date,
  completion_date date,
  last_supply_date date,
  holdback_received numeric(14, 2) not null default 0 check (holdback_received >= 0),
  archived boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);
create index jobs_company_idx on public.jobs (company_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  number text,
  amount numeric(14, 2) not null check (amount > 0),
  invoice_date date not null,
  paid_date date,
  paid_amount numeric(14, 2) check (paid_amount >= 0),
  created_at timestamptz not null default now()
);
create index invoices_company_idx on public.invoices (company_id);
create index invoices_job_idx on public.invoices (job_id);

-- Every reminder TrowelPay sends (or tried to send). dedupe_key stops repeats.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  "to" text not null,
  subject text,
  body text not null,
  dedupe_key text not null,
  status text not null check (status in ('sent', 'logged', 'failed')),
  error text,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, dedupe_key);

-- ---------------------------------------------------------------- helper functions
-- security definer so they can read membership without tripping over the policies themselves.

create function private.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m where m.company_id = cid and m.user_id = (select auth.uid())
  );
$$;

create function private.is_owner(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = cid and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

-- True when this sign-in passed two-step login.
create function private.is_aal2() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2';
$$;

-- True when this person has turned on an authenticator app.
create function private.has_verified_factor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified'
  );
$$;

-- The second step is satisfied if this sign-in used it, or the person hasn't turned it on
-- and isn't an owner of a company that requires it.
create function private.mfa_ok(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_aal2() or (
    not private.has_verified_factor()
    and not exists (
      select 1 from public.company_members m join public.companies c on c.id = m.company_id
      where m.company_id = cid and m.user_id = (select auth.uid()) and m.role = 'owner' and c.require_owner_mfa
    )
  );
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------- row level security

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.invoices enable row level security;
alter table public.notifications enable row level security;

-- Nobody signed out can touch anything.
revoke all on all tables in schema public from anon;

-- Companies: members can see their company (the app needs this to check plan and MFA rules).
-- Only owners who passed two-step login (where required) can rename it; nothing else is editable by users.
create policy "members see company" on public.companies for select to authenticated
  using (private.is_member(id));
create policy "owners rename company" on public.companies for update to authenticated
  using (private.is_owner(id) and private.mfa_ok(id)) with check (private.is_owner(id) and private.mfa_ok(id));
revoke insert, update, delete on public.companies from authenticated;
grant update (name) on public.companies to authenticated;

-- Memberships: you can see your own and your teammates'. Changes go through the server.
create policy "see memberships" on public.company_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_member(company_id));
revoke insert, update, delete on public.company_members from authenticated;

-- Profiles: your own row only. You may edit contact and reminder settings, not your company.
create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, cc_email, email_reminders, sms_reminders, reminder_days)
  on public.profiles to authenticated;

-- Jobs and invoices: members of the company, after two-step login where it applies.
create policy "company jobs" on public.jobs for all to authenticated
  using (private.is_member(company_id) and private.mfa_ok(company_id))
  with check (private.is_member(company_id) and private.mfa_ok(company_id));

create policy "company invoices" on public.invoices for all to authenticated
  using (private.is_member(company_id) and private.mfa_ok(company_id))
  with check (
    private.is_member(company_id) and private.mfa_ok(company_id)
    -- the invoice's job must belong to the same company
    and exists (select 1 from public.jobs j where j.id = job_id and j.company_id = invoices.company_id)
  );

-- Reminders: your own, in a company you belong to.
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and private.is_member(company_id) and private.mfa_ok(company_id));
create policy "log own notifications" on public.notifications for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_member(company_id) and private.mfa_ok(company_id));
revoke update, delete on public.notifications from authenticated;

-- ---------------------------------------------------------------- sign-up

-- Create a company (with its 14-day trial), make the new person its owner, and create their profile.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  insert into public.companies (name)
  values (coalesce(nullif(new.raw_user_meta_data ->> 'company_name', ''), split_part(new.email, '@', 1)))
  returning id into cid;
  insert into public.company_members (company_id, user_id, role) values (cid, new.id, 'owner');
  insert into public.profiles (id, email, company_id, full_name)
  values (new.id, new.email, cid, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
