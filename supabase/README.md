# Supabase Setup

## Do You Need To Manually Create Tables?
No table-by-table manual work is needed.

Run the SQL migration file below once, and it creates all tables, indexes, seed user, and policies:
- `supabase/migrations/0001_init.sql`

## How To Apply Migration
1. Open your Supabase project dashboard.
2. Go to SQL Editor.
3. Paste the contents of `supabase/migrations/0001_init.sql`.
4. Run it.

If you use Supabase CLI later, this same file can be applied as a migration in CI/CD.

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
