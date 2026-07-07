# TVTime Reboot (Expo + Supabase)

A replacement TV tracking mobile app foundation using React Native (Expo) and Supabase.

## What Is Included
- Expo React Native TypeScript app (iOS + Android ready)
- Single-user mode for now (no auth flow yet)
- Modern MVP UI shell with tracked/search/settings sections
- Supabase schema migration for shows, episodes, tracking, progress, and sync logs
- TMDB client stubs for search and trending

## Direct Answer: Who Creates Supabase Tables?
You do not need to create tables manually one-by-one.

Use the migration SQL file:
- `supabase/migrations/0001_init.sql`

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
4. Put Supabase URL + anon key into `.env`.

## Data Sources
- Primary: TMDB (free tier, good TV metadata and trending)
- Fallback (planned): TVMaze

## Daily Sync Plan
- Server-side daily scheduled job in Supabase (reliable)
- Optional app-side background refresh with Expo APIs
- On-open catch-up sync in app

## Phase Plan
### Phase 1 (current)
- Tracked shows listing UI shell
- Supabase schema and single-user setup
- TMDB integration stubs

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
