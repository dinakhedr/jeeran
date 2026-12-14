-- Move Jeeran into its own schema so it can share a Supabase project with
-- other apps. The schema is not exposed through the Supabase API, and the
-- API roles get no rights on it: only the server's database connection
-- (DATABASE_URL) can reach these tables. Row level security stays on for
-- every table with no policies, so access is denied by default.

create schema if not exists jeeran;

do $$
declare t text;
begin
  foreach t in array array[
    'buildings','floors','flats','contacts','flat_statuses','ownerships','tenancies',
    'flat_year_labels','fee_types','fee_rates','flat_fee_overrides','payments',
    'flat_credits','expense_categories','expenses','balance_adjustments'
  ] loop
    execute format('alter table public.%I set schema jeeran', t);
  end loop;
  foreach t in array array[
    'floor_kind','flat_status','rate_unit','fee_kind','billed_to','override_rule',
    'payment_method','payment_status','record_source'
  ] loop
    execute format('alter type public.%I set schema jeeran', t);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema jeeran from anon, authenticated';
    execute 'revoke all on all tables in schema jeeran from anon, authenticated';
    execute 'alter default privileges in schema jeeran revoke all on tables from anon, authenticated';
  end if;
end $$;
