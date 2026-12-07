-- Run this once in the Supabase SQL Editor.

create table if not exists public.posts (
  id            bigint generated always as identity primary key,
  image_url     text not null,
  thumb_url     text not null,
  thumb_sm_url  text not null,
  caption       text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz
);

alter table public.posts enable row level security;

-- The bucket is public because visitors need to view the artwork.
-- Writes are performed by the server using the Supabase secret key.
insert into storage.buckets (id, name, public)
values ('posts', 'posts', true)
on conflict (id) do update set public = excluded.public;
