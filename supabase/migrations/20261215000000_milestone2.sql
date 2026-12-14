-- Milestone 2: recurring expenses and expense funds.

-- A recurring expense, e.g. stair cleaning: 100 a week, paid monthly on the
-- last day. Each month that is paid becomes a row in jeeran.expenses.
create table jeeran.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  building_id uuid not null references jeeran.buildings(id) on delete cascade,
  category_id uuid references jeeran.expense_categories(id),
  fee_type_id uuid references jeeran.fee_types(id),
  description text not null,
  unit_amount numeric(12,2) not null check (unit_amount > 0),
  unit text not null check (unit in ('week', 'month')),
  default_units smallint not null default 4 check (default_units between 1 and 6),
  -- Day of the month it is paid; null = last day of the month.
  pay_day smallint check (pay_day between 1 and 28),
  starts_on date not null,
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table jeeran.recurring_expenses enable row level security;

alter table jeeran.expenses
  add column fee_type_id uuid references jeeran.fee_types(id),
  add column recurring_id uuid references jeeran.recurring_expenses(id) on delete set null,
  add column for_month date,
  add column units smallint,
  add column method jeeran.payment_method;
create unique index expenses_recurring_month on jeeran.expenses (recurring_id, for_month) where recurring_id is not null;

-- Same lock-down as the other tables: nothing for the public API roles.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on jeeran.recurring_expenses from anon, authenticated;
  end if;
end $$;
