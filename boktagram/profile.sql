-- Supabase > SQL Editor: run this once.
create table if not exists public.profile (
  id         int primary key check (id = 1),
  bio        text not null default '',
  image_url  text,
  updated_at timestamptz not null default now()
);
alter table public.profile enable row level security;
grant select, insert, update on public.profile to service_role;
