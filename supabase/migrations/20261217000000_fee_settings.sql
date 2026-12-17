-- Fee type settings the treasurer can edit: banner colour, which ways to pay,
-- due day and grace period, and whether a payment may cover next year.
-- Defaults keep today's behaviour: all three ways, 1st of the month, no grace,
-- no prepaying into a new year.
alter table jeeran.fee_types
  add column color text not null default 'indigo'
    check (color in ('indigo', 'violet', 'amber', 'green', 'orange')),
  add column pay_options jeeran.rate_unit[] not null default '{month,quarter,year}'
    check (cardinality(pay_options) >= 1),
  add column due_day smallint not null default 1 check (due_day between 1 and 28),
  add column grace_days smallint not null default 0 check (grace_days between 0 and 60),
  add column allow_prepay_next_year boolean not null default false;
