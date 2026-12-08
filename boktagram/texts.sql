-- Supabase > SQL Editor: run this once.
create table if not exists public.texts (
  id          bigint generated always as identity primary key,
  body        text not null check (char_length(body) between 1 and 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);
alter table public.texts enable row level security;
grant select, insert, update, delete on public.texts to service_role;
