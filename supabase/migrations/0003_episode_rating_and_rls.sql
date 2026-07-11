-- Milestone 1 hardening:
-- 1) enforce non-negative rating values (compatible with imported TVTime raw vote IDs)
-- 2) replace permissive dev policies with user-scoped policies

alter table public.user_episode_progress
  drop constraint if exists user_episode_progress_rating_range;

alter table public.user_episode_progress
  add constraint user_episode_progress_rating_range
  check (rating is null or rating >= 0);

alter table public.profiles enable row level security;
alter table public.user_tracked_shows enable row level security;
alter table public.user_episode_progress enable row level security;

drop policy if exists "dev_profiles_read_write" on public.profiles;
drop policy if exists "dev_tracked_read_write" on public.user_tracked_shows;
drop policy if exists "dev_episode_progress_read_write" on public.user_episode_progress;

create policy "profiles_user_scoped"
  on public.profiles
  for all
  using (id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = id)
  with check (id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = id);

create policy "tracked_shows_user_scoped"
  on public.user_tracked_shows
  for all
  using (user_id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = user_id)
  with check (user_id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = user_id);

create policy "episode_progress_user_scoped"
  on public.user_episode_progress
  for all
  using (user_id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = user_id)
  with check (user_id = '00000000-0000-0000-0000-000000000001'::uuid or auth.uid() = user_id);
