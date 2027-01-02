-- Cuentas de efectivo enlazadas a secciones, recurrentes y movimientos, y transferencias entre cuentas.
--
-- Cómo usarlo: Supabase → SQL Editor → New query → pega este archivo → Run. Una sola vez.
-- (Un proyecto nuevo no lo necesita: schema.sql ya lo incluye.)
-- No cambia ni borra datos existentes.

begin;

-- Default account of personal movements (at most one, kept by the app).
alter table assets add column personal_default boolean not null default false;

-- null = the section's account when its movements are generated.
alter table recurrings add column account_id uuid references assets (id) on delete set null;
alter table transactions add column account_id uuid references assets (id) on delete set null;
create index recurrings_account_idx on recurrings (account_id);
create index transactions_account_idx on transactions (account_id);

-- Default account of each section (its own table: assets already reference properties).
create table section_accounts (
  property_id uuid primary key references properties (id) on delete cascade,
  account_id uuid not null references assets (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade
);

-- Money moved between two own cash accounts: neither income nor expense.
create table transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  amount bigint not null check (amount > 0),
  from_account_id uuid not null references assets (id) on delete cascade,
  to_account_id uuid not null references assets (id) on delete cascade,
  concept text not null default '',
  created_at timestamptz not null default now(),
  check (from_account_id <> to_account_id)
);

alter table section_accounts enable row level security;
alter table transfers enable row level security;
create policy "own rows" on section_accounts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on transfers for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create index section_accounts_user_idx on section_accounts (user_id);
create index section_accounts_account_idx on section_accounts (account_id);
create index transfers_user_idx on transfers (user_id);
create index transfers_from_idx on transfers (from_account_id);
create index transfers_to_idx on transfers (to_account_id);

revoke all on section_accounts, transfers from anon;
grant select, insert, update, delete on section_accounts, transfers to authenticated;

commit;
