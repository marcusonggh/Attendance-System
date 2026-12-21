-- Drop the unused low-stock threshold column. The low-stock warning
-- feature was removed from the UI in commit 5f6fa9b; nothing reads or
-- writes this column since. Safe to drop: no data loss (the column is
-- dead), instant metadata-only change.
alter table materials drop column low_stock_threshold;
