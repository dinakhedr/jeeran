-- Credit allocated to a month. The money moves out of the month it was
-- received in and counts in the month it pays for, so paid_on becomes the 1st
-- of that month and credit_paid_on keeps the day it was really received
-- (needed to put it back as credit if the month is removed).
-- Null on every ordinary payment.
alter table jeeran.payments
  add column credit_paid_on date,
  add constraint payments_credit_month
    check (credit_paid_on is null or (covers_from is not null and covers_from = covers_to and paid_on = covers_from));
