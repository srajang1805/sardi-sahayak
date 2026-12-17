-- create rescue tables
--
-- One night of Sardi Sahayak: rescues, volunteers, blanket pickups, shelters and the night's
-- settings. Only the app's own server (/api) reads and writes these, as amplify_admin, and it
-- decides what each viewer may see (an unclaimed rescue's exact spot never leaves the server).
-- So: row level security on, no policies, and no grants to the browser roles. A request with
-- the publishable key is refused.
--
-- Each row keeps the full record as JSON in `doc` (the shape in src/api/types.ts), with the
-- fields the server filters or locks on also kept as columns.

create table public.rescues (
  id          text primary key,
  created_at  timestamptz not null,
  claimed_by  text,
  closed_at   timestamptz,
  doc         jsonb not null,
  updated_at  timestamptz not null default now()
);
create index rescues_open_idx on public.rescues (created_at desc) where closed_at is null;
create index rescues_claimed_by_idx on public.rescues (claimed_by) where closed_at is null;

create table public.volunteers (
  id          text primary key,
  pos         integer not null,
  on_duty     boolean not null,
  doc         jsonb not null,
  updated_at  timestamptz not null default now()
);

create table public.pickups (
  id          text primary key,
  pos         integer not null,
  stock       integer not null check (stock >= 0),
  doc         jsonb not null,
  updated_at  timestamptz not null default now()
);

create table public.shelters (
  id          text primary key,
  pos         integer not null,
  doc         jsonb not null,
  updated_at  timestamptz not null default now()
);

-- The night's settings: one row.
create table public.night (
  id          smallint primary key default 1 check (id = 1),
  step_ms     integer not null,
  cold_night  boolean not null default false,
  seq         integer not null default 0,
  updated_at  timestamptz not null default now()
);

alter table public.rescues    enable row level security;
alter table public.volunteers enable row level security;
alter table public.pickups    enable row level security;
alter table public.shelters   enable row level security;
alter table public.night      enable row level security;

revoke all on public.rescues, public.volunteers, public.pickups, public.shelters, public.night from anon, authenticated;
