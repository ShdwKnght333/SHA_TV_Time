# TVTime Reboot (Expo + Supabase)

A replacement TV tracking mobile app foundation using React Native (Expo) and Supabase.

## What Is Included
- Expo React Native TypeScript app (iOS + Android ready)
- Single-user mode for now (no auth flow yet)
- Route scaffolding for dashboard, show details, episode details, and search
- Supabase schema migration for shows, episodes, tracking, progress, and sync logs
- TMDB integration for show, season, episode, search, and trending
- Local on-device SQLite cache for tracked show lists (with Supabase as source of truth)

## Direct Answer: Who Creates Supabase Tables?
You do not need to create tables manually one-by-one.

Use the migration SQL files:
- `supabase/migrations/0001_init.sql`
- `supabase/migrations/0002_import_helpers.sql`
- `supabase/migrations/0003_episode_rating_and_rls.sql`

Run it once in Supabase SQL Editor, and it will create all required tables and seed a local single user row.

## Quick Start
1. Copy `.env.example` to `.env` and fill values.
2. Install deps: `npm install`
3. Start app: `npm run start`
4. Run on device/emulator:
   - iOS: `npm run ios`
   - Android: `npm run android`

## Supabase Setup
1. Create a Supabase project.
2. Open SQL Editor.
3. Run `supabase/migrations/0001_init.sql`.
4. Run `supabase/migrations/0002_import_helpers.sql`.
5. Run `supabase/migrations/0003_episode_rating_and_rls.sql`.
6. Put Supabase URL + anon key into `.env`.

## Data Sources
- Primary: TMDB (free tier, good TV metadata and trending)
- Fallback (planned): TVMaze

## Daily Sync Plan
- Server-side daily scheduled job in Supabase (reliable)
- Optional app-side background refresh with Expo APIs
- On-open catch-up sync in app

## Phase Plan
### Phase 1 (current)
- Supabase schema and single-user setup
- TMDB service foundation for core TV routes
- App route scaffolding (dashboard/show/episode/search)

### Phase 2
- Trending/popular feed
- TVMaze fallback integration
- Home-screen widget support for unwatched tracked shows

### Phase 3
- Full sync jobs, retries, and monitoring
- Watch progress and calendar views wired to real data

## Important Notes
- Current RLS policies in migration are permissive for no-auth development mode.
- Tighten policies when auth is introduced.
