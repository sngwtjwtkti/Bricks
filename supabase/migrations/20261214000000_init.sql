-- Wishbrick schema v1. Row level security is on for every table.
-- The app's server uses the secret key (bypasses RLS). Signed-in users may read their own rows
-- through the public key; nobody can write through the public key.

create extension if not exists pgcrypto;

-- Profiles: one per auth user, created by trigger.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Designs and their versions (each chat edit makes a new version).
create table public.designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete set null,
  guest_id text,
  prompt text not null,
  title text not null,
  tier text not null check (tier in ('small', 'medium', 'large')),
  quality text not null default 'standard' check (quality in ('standard', 'premium')),
  status text not null default 'queued' check (status in ('queued', 'running', 'ready', 'failed', 'blocked')),
  current_version integer not null default 0,
  visibility text not null default 'private' check (visibility in ('private', 'unlisted', 'public')),
  cost_usd numeric(10, 4) not null default 0,
  error text,
  source text not null default 'web' check (source in ('web', 'api', 'mcp')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index designs_owner_idx on public.designs (owner_id, created_at desc);
create index designs_guest_idx on public.designs (guest_id, created_at desc);

create table public.design_versions (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  version integer not null,
  instruction text,
  blueprint jsonb not null,
  model jsonb not null,
  piece_count integer not null,
  engine text not null,
  notes jsonb not null default '[]',
  cost_usd numeric(10, 4) not null default 0,
  created_at timestamptz not null default now(),
  unique (design_id, version)
);

-- Background design jobs.
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('design', 'edit')),
  design_id uuid not null references public.designs (id) on delete cascade,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index jobs_queue_idx on public.jobs (status, created_at);
create index jobs_design_idx on public.jobs (design_id, created_at desc);

-- Orders and their history.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  user_id uuid references public.profiles (id) on delete set null,
  guest_id text,
  email text,
  design_id uuid not null references public.designs (id),
  version integer not null,
  title text not null,
  tier text not null,
  piece_count integer not null,
  kit_cents integer not null,
  shipping_cents integer not null,
  tax_cents integer not null default 0,
  total_cents integer not null,
  currency text not null default 'usd',
  country text not null,
  shipping_address jsonb,
  stripe_session_id text unique,
  stripe_payment_intent text,
  supplier text,
  supplier_order_id text,
  supplier_status text,
  tracking_url text,
  staff_notes text,
  status text not null default 'pending_payment' check (status in ('pending_payment', 'in_review', 'approved', 'placed', 'shipped', 'delivered', 'on_hold', 'cancelled', 'refunded')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  kind text not null,
  message text not null,
  actor text not null,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

-- Public API keys (only a hash is stored).
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  prefix text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create table public.api_usage (
  id bigint generated always as identity primary key,
  key_id uuid not null references public.api_keys (id) on delete cascade,
  endpoint text not null,
  created_at timestamptz not null default now()
);
create index api_usage_key_idx on public.api_usage (key_id, created_at desc);

create table public.moderation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  guest_id text,
  prompt text not null,
  category text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  target text not null,
  data jsonb,
  created_at timestamptz not null default now()
);

-- Catalog (seeded from src/lib/engine/catalog.ts).
create table public.colors (
  name text primary key,
  ldraw_id integer not null,
  bricklink_id integer not null,
  hex text not null
);

create table public.parts_catalog (
  part text primary key,
  name text not null,
  kind text not null,
  active boolean not null default true
);

-- Row level security: on everywhere.
alter table public.profiles enable row level security;
alter table public.designs enable row level security;
alter table public.design_versions enable row level security;
alter table public.jobs enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.api_keys enable row level security;
alter table public.api_usage enable row level security;
alter table public.moderation_events enable row level security;
alter table public.audit_log enable row level security;
alter table public.colors enable row level security;
alter table public.parts_catalog enable row level security;

-- Read-only policies for signed-in users on their own rows.
create policy "own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own or public designs" on public.designs for select to anon, authenticated
  using (visibility = 'public' or owner_id = (select auth.uid()));
create policy "versions of readable designs" on public.design_versions for select to anon, authenticated
  using (exists (select 1 from public.designs d where d.id = design_id and (d.visibility = 'public' or d.owner_id = (select auth.uid()))));
create policy "own orders" on public.orders for select to authenticated using (user_id = (select auth.uid()));
create policy "own order events" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "own api keys" on public.api_keys for select to authenticated using (user_id = (select auth.uid()));
create policy "catalog colors" on public.colors for select to anon, authenticated using (true);
create policy "catalog parts" on public.parts_catalog for select to anon, authenticated using (true);

-- Seeds.
insert into public.colors (name, ldraw_id, bricklink_id, hex) values
  ('red', 4, 5, '#c91a09'),
  ('dark red', 320, 59, '#720e0f'),
  ('orange', 25, 4, '#fe8a18'),
  ('yellow', 14, 3, '#f2cd37'),
  ('tan', 19, 2, '#e4cd9e'),
  ('dark tan', 28, 69, '#958a73'),
  ('reddish brown', 70, 88, '#5f3109'),
  ('lime', 27, 34, '#bbe90b'),
  ('bright green', 10, 36, '#4b9f4a'),
  ('green', 2, 6, '#237841'),
  ('trans light blue', 43, 15, '#96d7e6'),
  ('medium azure', 322, 156, '#36aebf'),
  ('blue', 1, 7, '#0055bf'),
  ('dark blue', 272, 63, '#0a3463'),
  ('bright pink', 29, 104, '#e4adc8'),
  ('white', 15, 1, '#f2f2f0'),
  ('light gray', 71, 86, '#a0a5a9'),
  ('dark gray', 72, 85, '#6c6e68'),
  ('black', 0, 11, '#282828')
on conflict (name) do nothing;

insert into public.parts_catalog (part, name, kind) values
  ('3007', 'Brick 2 x 8', 'brick'),
  ('2456', 'Brick 2 x 6', 'brick'),
  ('3001', 'Brick 2 x 4', 'brick'),
  ('3002', 'Brick 2 x 3', 'brick'),
  ('3003', 'Brick 2 x 2', 'brick'),
  ('3008', 'Brick 1 x 8', 'brick'),
  ('3009', 'Brick 1 x 6', 'brick'),
  ('3010', 'Brick 1 x 4', 'brick'),
  ('3622', 'Brick 1 x 3', 'brick'),
  ('3004', 'Brick 1 x 2', 'brick'),
  ('3005', 'Brick 1 x 1', 'brick'),
  ('3040', 'Slope 45 2 x 1', 'slope'),
  ('3039', 'Slope 45 2 x 2', 'slope'),
  ('3038', 'Slope 45 2 x 3', 'slope'),
  ('3037', 'Slope 45 2 x 4', 'slope'),
  ('3044', 'Slope 45 2 x 1 Double', 'ridge'),
  ('3043', 'Slope 45 2 x 2 Double', 'ridge'),
  ('30165', 'Slope Curved 2 x 2 with Lip', 'curve'),
  ('93606', 'Slope Curved 4 x 2', 'curve'),
  ('91405', 'Plate 16 x 16', 'baseplate'),
  ('3811', 'Baseplate 32 x 32', 'baseplate')
on conflict (part) do nothing;
