-- Jeeran: initial schema (milestone 1)
-- All amounts are in the building's currency, stored with 2 decimals.
-- The app reads and writes these tables only from the server, over a direct
-- database connection. Row level security is switched on for every table with
-- no policies, so the public Supabase API (anon / authenticated keys) can read
-- or change nothing.

create extension if not exists pgcrypto;

create type floor_kind as enum ('basement', 'ground', 'typical', 'roof');
create type flat_status as enum ('owner', 'rented', 'empty');
create type rate_unit as enum ('month', 'quarter', 'year');
create type fee_kind as enum ('regular', 'one_off');
create type billed_to as enum ('owner', 'tenant');
create type override_rule as enum ('exempt', 'always');
create type payment_method as enum ('instapay', 'cash', 'unknown');
create type payment_status as enum ('pending', 'confirmed', 'rejected');
create type record_source as enum ('import', 'app');

create table buildings (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text not null,
  address text,
  currency text not null default 'EGP',
  default_language text not null default 'ar' check (default_language in ('ar', 'en')),
  instapay_link text,
  is_default boolean not null default false,
  opening_balance numeric(12,2) not null default 0,
  opening_date date not null,
  -- First month the app tracks dues and arrears for. Earlier years are history.
  dues_start date not null,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index buildings_one_default on buildings (is_default) where is_default;

create table floors (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  kind floor_kind not null,
  level int not null, -- ground = 0, basement < 0; used for ordering (ground first)
  name_ar text not null,
  name_en text not null,
  unique (building_id, level)
);

create table flats (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  floor_id uuid not null references floors(id),
  number int not null,
  area_m2 numeric(8,2),
  share_weight numeric(8,4) not null default 1,
  unique (building_id, number)
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  name text not null,
  phone text,
  whatsapp text,
  other_phones text,
  preferred_language text check (preferred_language in ('ar', 'en')),
  note text
);

-- Dated status history: the status on the 1st of a month decides if it owes.
create table flat_statuses (
  id uuid primary key default gen_random_uuid(),
  flat_id uuid not null references flats(id) on delete cascade,
  status flat_status not null,
  valid_from date not null,
  unique (flat_id, valid_from)
);

create table ownerships (
  id uuid primary key default gen_random_uuid(),
  flat_id uuid not null references flats(id) on delete cascade,
  contact_id uuid not null references contacts(id),
  start_date date,
  end_date date
);

create table tenancies (
  id uuid primary key default gen_random_uuid(),
  flat_id uuid not null references flats(id) on delete cascade,
  contact_id uuid not null references contacts(id),
  start_date date,
  end_date date
);

-- Names as written in the yearly sheets before the app (history only).
create table flat_year_labels (
  flat_id uuid not null references flats(id) on delete cascade,
  year int not null,
  label text not null,
  primary key (flat_id, year)
);

create table fee_types (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  name_ar text not null,
  name_en text not null,
  kind fee_kind not null default 'regular',
  billed_to billed_to not null default 'owner',
  paying_statuses flat_status[] not null default '{owner,rented}',
  active boolean not null default true
);

create table fee_rates (
  id uuid primary key default gen_random_uuid(),
  fee_type_id uuid not null references fee_types(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  unit rate_unit not null,
  effective_from date not null,
  unique (fee_type_id, effective_from)
);

create table flat_fee_overrides (
  flat_id uuid not null references flats(id) on delete cascade,
  fee_type_id uuid not null references fee_types(id) on delete cascade,
  rule override_rule not null,
  primary key (flat_id, fee_type_id)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  flat_id uuid references flats(id),
  fee_type_id uuid references fee_types(id),
  paid_on date not null,
  amount numeric(12,2) not null check (amount > 0),
  method payment_method not null,
  status payment_status not null default 'confirmed',
  -- Months the payer meant to cover (first day of first and last month).
  covers_from date,
  covers_to date,
  payer_contact_id uuid references contacts(id),
  reference text,
  note text,
  source record_source not null default 'app',
  created_at timestamptz not null default now()
);
create index payments_flat on payments (flat_id, paid_on);
create index payments_building on payments (building_id, paid_on);

-- Credits that are not a payment in the ledger (money already counted earlier).
create table flat_credits (
  id uuid primary key default gen_random_uuid(),
  flat_id uuid not null references flats(id) on delete cascade,
  amount numeric(12,2) not null,
  granted_on date not null,
  reason text not null
);

create table expense_categories (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  key text not null,
  name_ar text not null,
  name_en text not null,
  unique (building_id, key)
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  category_id uuid references expense_categories(id),
  spent_on date not null,
  amount numeric(12,2) not null check (amount > 0),
  description text not null,
  vendor text,
  note text,
  source record_source not null default 'app',
  created_at timestamptz not null default now()
);
create index expenses_building on expenses (building_id, spent_on);

-- Manual corrections to the building balance, always with a reason.
create table balance_adjustments (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  made_on date not null,
  amount numeric(12,2) not null,
  reason text not null
);

do $$
declare t text;
begin
  foreach t in array array[
    'buildings','floors','flats','contacts','flat_statuses','ownerships','tenancies',
    'flat_year_labels','fee_types','fee_rates','flat_fee_overrides','payments',
    'flat_credits','expense_categories','expenses','balance_adjustments'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
