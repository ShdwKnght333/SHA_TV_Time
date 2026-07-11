# Supabase Setup

## Do You Need To Manually Create Tables?
No table-by-table manual work is needed.

Run the SQL migrations below, and they create all tables, indexes, helper fields, and policies:
- `supabase/migrations/0001_init.sql`
- `supabase/migrations/0002_import_helpers.sql`
- `supabase/migrations/0003_episode_rating_and_rls.sql`

## How To Apply Migration
1. Open your Supabase project dashboard.
2. Go to SQL Editor.
3. Run `supabase/migrations/0001_init.sql`.
4. Run `supabase/migrations/0002_import_helpers.sql`.
5. Run `supabase/migrations/0003_episode_rating_and_rls.sql`.

If you use Supabase CLI later, these same files can be applied as migrations in CI/CD.

## Required Env Vars
Set these for the app:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_TMDB_API_KEY`

## Daily Sync Plan
- Use Supabase scheduled job (pg_cron or scheduled edge function) to run once every 24h.
- Sync tracked shows from TMDB and upsert `shows` + `episodes`.
- Update `user_tracked_shows.last_synced_at`.
- Log each run in `sync_runs` and `sync_run_items`.
