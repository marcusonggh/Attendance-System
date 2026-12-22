-- Stocktake adjustments. Stock can be corrected two ways, both recorded
-- as an 'adjustment' movement so the ledger stays reconciled:
--   * per batch: editing a batch's counted stock records an adjustment
--     with source_movement_id pointing at the batch (purchase movement)
--     it corrects — the batch list is the source of truth and the card
--     total is the sum of batch remainings.
--   * materials with no batches at all: the main stock count is edited
--     directly; the adjustment has no source batch (a positive delta
--     becomes a batch of its own).
alter table stock_movements
  drop constraint stock_movements_type_check;
alter table stock_movements
  add constraint stock_movements_type_check
  check (type in ('purchase','issue','adjustment'));

alter table stock_movements
  add column source_movement_id uuid references stock_movements(id) on delete set null;
