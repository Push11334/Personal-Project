-- Checks that each company's data is walled off and that two-step login is enforced.
-- Run with scripts/test-rls.sh. Any failed check stops the script with an error.
\set ON_ERROR_STOP on

-- Two companies: Alice owns A (two-step login turned on), Bob owns B, Carol is a member of A.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@a.test', '{"company_name":"Alpha Electric"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@b.test', '{"company_name":"Beta Plumbing"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@a.test', '{}');
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-00000000000a', 'verified');

create or replace function pg_temp.act_as(uid text, aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'aal', aal, 'role', 'authenticated')::text, false);
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.expect(ok boolean, what text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;


-- Sign-up created a company, an owner membership and a profile for each person.
select pg_temp.expect((select count(*) from public.companies) = 3, 'sign-up creates a company per person');
select pg_temp.expect((select count(*) from public.company_members where role = 'owner') = 3, 'sign-up makes each person an owner');

-- Carol joins Alpha as a member (in the app this happens through an invite on the server).
delete from public.company_members where user_id = '00000000-0000-0000-0000-00000000000c';
insert into public.company_members (company_id, user_id, role)
  select company_id, '00000000-0000-0000-0000-00000000000c', 'member' from public.profiles
  where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set company_id = (select company_id from public.profiles where id = '00000000-0000-0000-0000-00000000000a')
  where id = '00000000-0000-0000-0000-00000000000c';
-- Bob's company doesn't require two-step login for owners.
update public.companies set require_owner_mfa = false where name = 'Beta Plumbing';

-- ---- Alice (owner of Alpha, two-step login on), after passing the second step
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal2');
insert into public.jobs (company_id, name, contract_date)
  select company_id, 'Alpha job', '2026-03-01' from public.profiles where id = auth.uid();
insert into public.invoices (company_id, job_id, amount, invoice_date)
  select company_id, id, 1000, '2026-11-01' from public.jobs where name = 'Alpha job';
select pg_temp.expect((select count(*) from public.jobs) = 1, 'Alice sees her own job');
reset role;

-- ---- Bob (owner of Beta, no two-step login, not required)
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal1');
select pg_temp.expect((select count(*) from public.jobs) = 0, 'Bob cannot see Alpha''s jobs');
select pg_temp.expect((select count(*) from public.invoices) = 0, 'Bob cannot see Alpha''s invoices');
select pg_temp.expect((select count(*) from public.companies) = 1, 'Bob sees only his own company');
select pg_temp.expect((select count(*) from public.profiles) = 1, 'Bob sees only his own profile');
insert into public.jobs (company_id, name, contract_date)
  select company_id, 'Beta job', '2026-03-01' from public.profiles where id = auth.uid();
select pg_temp.expect((select count(*) from public.jobs) = 1, 'Bob can add a job to his company');

-- Bob tries to write into Alpha's company: must be refused.
do $$
declare alpha uuid := (select id from public.companies where name = 'Alpha Electric');
begin
  begin
    insert into public.jobs (company_id, name, contract_date) values (alpha, 'sneaky', '2026-01-01');
    raise exception 'FAILED: Bob inserted a job into Alpha';
  exception when insufficient_privilege then raise notice 'ok: Bob cannot add jobs to Alpha';
  end;
end $$;

-- Bob tries to attach an invoice in his company to Alpha's job: refused.
do $$
declare alpha_job uuid;
begin
  reset role;
  alpha_job := (select id from public.jobs where name = 'Alpha job');
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","aal":"aal1"}', false);
  set role authenticated;
  begin
    insert into public.invoices (company_id, job_id, amount, invoice_date)
      select company_id, alpha_job, 5, '2026-01-01' from public.profiles where id = auth.uid();
    raise exception 'FAILED: Bob attached an invoice to Alpha''s job';
  exception when insufficient_privilege then raise notice 'ok: Bob cannot attach invoices to Alpha''s jobs';
  end;
end $$;

-- Bob cannot move his job into Alpha, edit Alpha's job, or change billing fields.
do $$ begin
  begin
    update public.jobs set company_id = (select id from public.companies where name = 'Alpha Electric') where name = 'Beta job';
    raise exception 'FAILED: Bob moved a job into Alpha';
  exception when insufficient_privilege then raise notice 'ok: Bob cannot move a job into Alpha';
  end;
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'aal1');
update public.jobs set name = 'hacked' where name = 'Alpha job';
do $$ begin
  begin
    update public.companies set plan = 'pro', subscription_status = 'active';
    raise exception 'FAILED: Bob changed his own billing';
  exception when insufficient_privilege then raise notice 'ok: users cannot change billing fields';
  end;
  begin
    insert into public.company_members (company_id, user_id, role)
      select id, '00000000-0000-0000-0000-00000000000b', 'owner' from public.companies limit 1;
    raise exception 'FAILED: Bob added himself to a company';
  exception when insufficient_privilege then raise notice 'ok: users cannot add themselves to companies';
  end;
end $$;
reset role;
select pg_temp.expect((select count(*) from public.jobs where name = 'Alpha job') = 1, 'Bob cannot edit Alpha''s job');

-- ---- Alice signed in with password only (aal1): two-step login is on, so no company data.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1');
select pg_temp.expect((select count(*) from public.jobs) = 0, 'Alice must pass two-step login to see jobs');
select pg_temp.expect((select count(*) from public.invoices) = 0, 'Alice must pass two-step login to see invoices');
reset role;

-- ---- Carol (member of Alpha, no two-step login): sees Alpha's data, as a teammate.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'aal1');
select pg_temp.expect((select count(*) from public.jobs) = 1, 'Carol sees her company''s job');
select pg_temp.expect((select count(*) from public.invoices) = 1, 'Carol sees her company''s invoice');
reset role;

-- ---- An owner whose company requires two-step login but who hasn't set it up yet: locked out of data.
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'aal1');
select pg_temp.expect((select count(*) from public.jobs) = 0, 'Owners must set up two-step login when their company requires it');
select pg_temp.expect((select count(*) from public.companies) = 1, 'They can still see their company to be told why');
reset role;

-- ---- Signed out (anon): nothing.
set role anon;
do $$ begin
  begin
    perform count(*) from public.jobs;
    raise exception 'FAILED: anon read jobs';
  exception when insufficient_privilege then raise notice 'ok: signed-out visitors see nothing';
  end;
end $$;
reset role;

\echo 'All security checks passed.'
