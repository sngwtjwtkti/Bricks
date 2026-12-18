-- Production line: one job per paid order (with the kit identity), per-board flash/test records,
-- checklist ticks, stock moves, draft supplier orders, parcels. Contract section 5.
-- Staff only: the service role (server) reads and writes; anon and signed-in users cannot.

create table if not exists public.production_jobs (
  order_id uuid primary key references public.orders (id) on delete cascade,
  identity jsonb,
  fw_sha text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.production_jobs.identity is 'KitIdentity (src/lib/kit/identity.ts): Wi-Fi name and password, radio key. Needed for card reprints and support.';

create table if not exists public.production_boards (
  order_id uuid not null references public.orders (id) on delete cascade,
  node_id text not null,
  board_mac text,
  fw_sha text not null,
  test_passed boolean,
  tested_at timestamptz,
  primary key (order_id, node_id)
);

create table if not exists public.production_steps (
  order_id uuid not null references public.orders (id) on delete cascade,
  key text not null,
  done_by text not null,
  done_at timestamptz not null default now(),
  note text,
  primary key (order_id, key)
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  supplier text not null,
  kind text not null check (kind in ('bricks', 'electronics')),
  status text not null default 'draft' check (status in ('draft', 'approved', 'sent', 'received', 'cancelled')),
  lines jsonb not null default '[]',
  total_usd numeric(10, 2) not null default 0,
  order_ids uuid[] not null default '{}',
  note text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.purchase_orders is 'Draft supplier orders built from paid orders. Never sent automatically: a person places them by hand after approval.';

create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  module_id text not null,
  on_hand_delta integer not null default 0,
  reserved_delta integer not null default 0,
  reason text not null,
  actor text not null,
  order_id uuid references public.orders (id) on delete set null,
  po_id uuid references public.purchase_orders (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.parcels (
  order_id uuid primary key references public.orders (id) on delete cascade,
  weight_g integer,
  box text,
  carrier text,
  tracking text,
  updated_at timestamptz not null default now()
);

alter table public.production_jobs enable row level security;
alter table public.production_boards enable row level security;
alter table public.production_steps enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.stock_moves enable row level security;
alter table public.parcels enable row level security;
revoke all on public.production_jobs from anon, authenticated;
revoke all on public.production_boards from anon, authenticated;
revoke all on public.production_steps from anon, authenticated;
revoke all on public.purchase_orders from anon, authenticated;
revoke all on public.stock_moves from anon, authenticated;
revoke all on public.parcels from anon, authenticated;

-- The electronics catalogue rows (mirror of src/lib/life/catalog.ts) and empty stock rows, so the
-- stock page has a line for every part. Prices are shop prices; code stays the source of truth.
insert into public.elec_modules (id, name, primitive, port_kind, unit_usd, supplier) values
  ('board', 'Seeed XIAO ESP32S3 with headers', 'brain', null, 7.5, 'seeed'),
  ('servo_cont', 'Brick-compatible servo, continuous rotation', 'rotate', 'motor', 10, 'geekservo'),
  ('gearmotor', 'N20 gear motor with encoder + driver', 'rotate', 'motor', 9, 'oem-servo'),
  ('servo_pos', 'Brick-compatible servo, positional', 'push', 'servo', 10, 'geekservo'),
  ('linear_servo', 'Micro linear servo, 10 mm stroke', 'push', 'servo', 8, 'oem-servo'),
  ('solenoid', 'Mini push solenoid 5 V with driver', 'push', 'switch', 6, 'lcsc'),
  ('magnet', '5 V electromagnet module with driver', 'grip', 'switch', 7, 'lcsc'),
  ('led_strip', 'Addressable LED strip, 5 V, 1 m (60 LEDs)', 'light', 'leds', 12, 'lcsc'),
  ('led_ring', 'Addressable LED ring, 12 LEDs', 'light', 'leds', 4, 'lcsc'),
  ('led_matrix', 'Addressable LED matrix 8x8', 'light', 'leds', 8, 'lcsc'),
  ('lamp', 'Dimmable LED with resistor (single colour)', 'light', 'light', 0.5, 'lcsc'),
  ('speaker', 'MP3 player module + 3 W speaker + microSD', 'sound', 'sound', 6, 'lcsc'),
  ('oled', '0.96" OLED screen, I2C', 'show', 'display', 4, 'lcsc'),
  ('mist', 'Ultrasonic mist module, 5 V (cool mist)', 'atmosphere', 'switch', 5, 'lcsc'),
  ('fan', 'Mini 5 V fan (30 mm)', 'atmosphere', 'light', 3, 'lcsc'),
  ('rumble', 'Vibration motor disc with driver', 'atmosphere', 'switch', 2, 'lcsc'),
  ('beam', 'Infrared break-beam sensor pair', 'sense', 'beam', 4, 'lcsc'),
  ('button', 'Push button (tactile)', 'sense', 'button', 0.5, 'lcsc'),
  ('touch', 'Touch pad (copper tape or a metal part)', 'sense', 'touch', 0.5, 'lcsc'),
  ('tilt', 'Tilt switch', 'sense', 'button', 0.5, 'lcsc'),
  ('hall', 'Magnet sensor (Hall switch)', 'sense', 'button', 1, 'lcsc'),
  ('light_sensor', 'Light sensor (photoresistor module)', 'sense', 'analog', 1, 'lcsc'),
  ('oid_camera', 'Position camera (reads printed dots)', 'sense', null, 4, 'lcsc'),
  ('power_bank', 'Small USB power bank, about 5,000 mAh', 'power', null, 12, 'lipo'),
  ('wall_adapter', 'USB wall charger, 5 V 2 A', 'power', null, 6, 'lcsc'),
  ('lipo', '1-cell LiPo with protection, 500 mAh', 'power', null, 5, 'lipo'),
  ('breadboard', 'Mini breadboard, 170 holes', 'connect', null, 1.5, 'jlcpcb'),
  ('jumpers', 'Jumper wire pack (male-male and male-female)', 'connect', null, 5, 'lcsc'),
  ('usb_cable', 'Short USB-C cable', 'connect', null, 3, 'lcsc'),
  ('servo_ext', 'Servo extension cable 30 cm', 'connect', null, 0.5, 'lcsc'),
  ('turntable', 'Brick turntable 4x4', 'mechanics', null, 1, 'gobricks'),
  ('track_loop', 'Brick train track, small loop', 'mechanics', null, 15, 'gobricks')
on conflict (id) do update set name = excluded.name, primitive = excluded.primitive, port_kind = excluded.port_kind, unit_usd = excluded.unit_usd, supplier = excluded.supplier, updated_at = now();

insert into public.elec_stock (module_id, on_hand, reserved, reorder_at)
select id, 0, 0, case when id in ('board', 'usb_cable') then 20 when id in ('servo_cont', 'servo_pos', 'power_bank', 'breadboard', 'jumpers') then 10 else 5 end
from public.elec_modules
on conflict (module_id) do nothing;
