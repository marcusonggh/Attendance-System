-- Materials & inventory: what the teacher bought (cost tracking), what's in
-- stock, and what was handed to students (billed on a separate monthly
-- material invoice, independent of the class/tuition invoice).

-- Catalog of materials (books, workbooks, stationery...). `quantity` is the
-- current stock on hand, kept in sync by stock_movements; unit_cost is what
-- the teacher paid per unit, selling_price is what parents are billed.
-- (low_stock_threshold exists in the DB but is unused: the low-stock
-- warning feature was removed from the UI.)
create table materials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default '',
  unit_cost numeric(10,2) not null default 0,
  selling_price numeric(10,2) not null default 0,
  quantity integer not null default 0,
  low_stock_threshold integer not null default 2,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The ledger. Every purchase (stock in, money invested — supplier is free
-- text) and every issue (stock out, given to a student and billed to their
-- material invoice for that month). unit_cost/unit_price are snapshots at
-- movement time so later price changes never rewrite history.
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials(id) on delete cascade,
  type text not null check (type in ('purchase','issue')),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(10,2) not null default 0,
  unit_price numeric(10,2),
  supplier text,
  student_id uuid references students(id) on delete set null,
  notes text,
  date date not null default current_date,
  created_at timestamptz not null default now()
);

create index stock_movements_material_idx on stock_movements (material_id);
create index stock_movements_issue_month_idx on stock_movements (student_id, date) where type = 'issue';

-- Per-student monthly material invoice, separate from the tuition invoice.
-- Finalized the same way: a snapshot row wins once written; before that the
-- live sum of that month's issue movements is the amount.
create table material_invoices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  year_month text not null,
  items_count integer not null,
  amount_owed numeric(10,2) not null,
  status text not null default 'unpaid' check (status in ('paid','unpaid')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (student_id, year_month)
);

-- Public share links for material invoices — same scheme as invoice_shares
-- (separate table so a student can have both a tuition and a material link
-- for the same month; the /share/{token} route checks both).
create table material_invoice_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  student_id uuid not null references students(id) on delete cascade,
  year_month text not null,
  created_at timestamptz not null default now(),
  unique (student_id, year_month)
);

alter table materials enable row level security;
alter table stock_movements enable row level security;
alter table material_invoices enable row level security;
alter table material_invoice_shares enable row level security;

create policy "authenticated full access" on materials
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on stock_movements
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on material_invoices
  for all to authenticated using (true) with check (true);
create policy "authenticated full access" on material_invoice_shares
  for all to authenticated using (true) with check (true);
