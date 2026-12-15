-- Milestone 4: renovation projects (owners only), each with its own fund.

create table jeeran.projects (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references jeeran.buildings(id) on delete cascade,
  -- The project's fund: a fee type of kind 'one_off', so payments and expenses
  -- tagged with it stay out of the monthly dues and show as their own fund.
  fee_type_id uuid not null unique references jeeran.fee_types(id) on delete cascade,
  description text,
  total numeric(12,2) not null check (total > 0),
  method text not null check (method in ('full', 'instalments')),
  months smallint not null default 1 check (months between 1 and 24),
  start_month date not null,
  status text not null default 'collecting' check (status in ('collecting', 'in_progress', 'done')),
  created_at timestamptz not null default now()
);
alter table jeeran.projects enable row level security;

create table jeeran.project_lines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references jeeran.projects(id) on delete cascade,
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  position smallint not null default 0
);
alter table jeeran.project_lines enable row level security;

-- Flats that don't pay a share. Every flat is included unless listed here.
create table jeeran.project_exclusions (
  project_id uuid not null references jeeran.projects(id) on delete cascade,
  flat_id uuid not null references jeeran.flats(id) on delete cascade,
  primary key (project_id, flat_id)
);
alter table jeeran.project_exclusions enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on jeeran.projects, jeeran.project_lines, jeeran.project_exclusions from anon, authenticated;
  end if;
end $$;
