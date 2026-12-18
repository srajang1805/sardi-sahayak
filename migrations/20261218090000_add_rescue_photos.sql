-- add rescue photos
--
-- The reporter's photo of the person who needs help, so the volunteer finds the right person.
-- One photo per rescue, kept apart from the rescue's JSON so the night's state stays small.
-- Only the app's server reads it, and only for the volunteer going and the coordinator; it is
-- deleted when the rescue closes, and with the rescue when the night restarts.

create table public.rescue_photos (
  rescue_id   text primary key references public.rescues (id) on delete cascade,
  image       bytea not null,
  created_at  timestamptz not null default now()
);

alter table public.rescue_photos enable row level security;
revoke all on public.rescue_photos from anon, authenticated;
