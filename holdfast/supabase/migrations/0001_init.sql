-- Holdfast database schema (step one).
-- Run this once in the Supabase SQL editor, or with `supabase db push`.

create extension if not exists pgcrypto;

-- One row per user, created automatically when they sign up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  company_name text,
  full_name text,
  phone text,
  cc_email text,
  email_reminders boolean not null default true,
  sms_reminders boolean not null default false,
  reminder_days int[] not null default '{7,2,0}',
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  plan text check (plan in ('starter', 'crew', 'pro')),
  subscription_status text,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  payer_name text,
  address text,
  role text not null default 'sub' check (role in ('gc', 'sub')),
  contract_value numeric(14, 2) not null default 0,
  holdback_percent numeric(5, 2) not null default 10,
  contract_date date not null,
  substantial_performance_date date,
  completion_date date,
  last_supply_date date,
  holdback_received numeric(14, 2) not null default 0,
  archived boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);
create index jobs_user_idx on public.jobs (user_id);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  number text,
  amount numeric(14, 2) not null,
  invoice_date date not null,
  paid_date date,
  paid_amount numeric(14, 2),
  created_at timestamptz not null default now()
);
create index invoices_user_idx on public.invoices (user_id);
create index invoices_job_idx on public.invoices (job_id);

-- Every reminder Holdfast sends (or tried to send). dedupe_key stops repeats.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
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

-- Row level security: every user sees only their own rows.
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.invoices enable row level security;
alter table public.notifications enable row level security;

create policy "own profile" on public.profiles for select using (auth.uid() = id);
-- Users may edit their contact and reminder settings, but not billing fields
-- (those are written only by the Stripe webhook with the service role key).
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke update on public.profiles from authenticated;
grant update (company_name, full_name, phone, cc_email, email_reminders, sms_reminders, reminder_days)
  on public.profiles to authenticated;

create policy "own jobs" on public.jobs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own invoices" on public.invoices for all using (auth.uid() = user_id) with check (
  auth.uid() = user_id and exists (select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid())
);
create policy "own notifications" on public.notifications for select using (auth.uid() = user_id);
create policy "log own notifications" on public.notifications for insert with check (auth.uid() = user_id);

-- Create a profile (and start the 14-day trial) when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, company_name, full_name)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'company_name',
    new.raw_user_meta_data ->> 'full_name'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
