-- Living kits: the "make it alive" electronics add-on on orders, and the electronics catalogue and stock.

alter table public.orders
  add column if not exists life_cents integer not null default 0 check (life_cents >= 0),
  add column if not exists life_plan jsonb;

comment on column public.orders.life_cents is 'Make it alive add-on price in cents (0 = bricks only).';
comment on column public.orders.life_plan is 'Bring to life plan frozen at checkout: nodes, ports, pins, electronics to pack.';

-- Every electronic module we can pack (mirrors src/lib/life/catalog.ts; the code is the source of truth
-- for planning, this table is for buying and stock).
create table if not exists public.elec_modules (
  id text primary key,
  name text not null,
  primitive text not null,
  port_kind text,
  unit_usd numeric(8, 2) not null,
  supplier text,
  supplier_sku text,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Stock on the packing bench.
create table if not exists public.elec_stock (
  module_id text primary key references public.elec_modules (id) on delete cascade,
  on_hand integer not null default 0,
  reserved integer not null default 0,
  reorder_at integer not null default 20,
  updated_at timestamptz not null default now()
);

-- Staff only: the service role (server) reads and writes; no one else can.
alter table public.elec_modules enable row level security;
alter table public.elec_stock enable row level security;
revoke all on public.elec_modules from anon, authenticated;
revoke all on public.elec_stock from anon, authenticated;
