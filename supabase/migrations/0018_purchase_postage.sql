-- Postage fee recorded on purchases: the shipping the teacher paid when
-- buying stock (inbound). It is part of the teacher's invested cost for
-- cost tracking (dashboard "invested" totals, movement history amounts)
-- but deliberately NOT part of the unit cost: batch/average-cost math and
-- parent-facing amounts never include it — parents pay for the item only.
alter table stock_movements
  add column postage_fee numeric(10,2) not null default 0
  check (postage_fee >= 0);
