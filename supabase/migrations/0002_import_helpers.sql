-- Adds fields needed to store TVTime import data.
-- Run this after 0001_init.sql in Supabase SQL Editor.

alter table public.episodes
  add column if not exists external_id text;

create unique index if not exists idx_episodes_external_id
  on public.episodes(external_id)
  where external_id is not null;

alter table public.user_episode_progress
  add column if not exists rewatch_count int not null default 0;

-- rating stores TVTime's raw reaction/vote ID (mapped to display labels in Phase 2)
alter table public.user_episode_progress
  add column if not exists rating smallint;
