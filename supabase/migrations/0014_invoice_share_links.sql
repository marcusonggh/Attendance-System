-- Public share links for invoices sent to parents via WhatsApp/email.
-- A share row is created by the authenticated teacher from the invoices
-- page; the parent then opens /share/{token} — no login. The token is a
-- long random string, generated in the app layer (crypto.randomUUID x2
-- joined, ~70+ chars of entropy), so guessing is infeasible.
create table invoice_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  student_id uuid not null references students(id) on delete cascade,
  year_month text not null,
  created_at timestamptz not null default now(),
  unique (student_id, year_month)
);

-- RLS: the teacher (authenticated) manages share rows; the public page
-- reads them with the service-role key server-side, so no anon policy is
-- needed (and none would be safe to add — anon read would expose every
-- token to anyone who can query the API with the anon key).
alter table invoice_shares enable row level security;
create policy "authenticated full access" on invoice_shares
  for all to authenticated using (true) with check (true);

-- The share page renders the LIVE state of the invoice (unfinalized uses
-- current rate math; finalized shows the snapshot), so no amount is copied
-- into the share row — it can never go stale in a dangerous direction.
