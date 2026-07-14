# TV Time-like App Implementation Plan

## Goal
Build a TV tracking app (powered by TMDB + Supabase) where users can:
- View individual **TV Show** screens
- View individual **Episode** screens
- Mark episodes as **watched** and rate them
- See ongoing shows in a dashboard that are **not fully watched**
- Search and add new shows to track
- Archive shows they no longer want to watch
- View list of all tracked shows and archived shows

---

## ✅ Completed Milestones

### Milestone 1 ✅ — Foundation
- [x] Supabase schema with rating constraints (`>= 0`)
- [x] TMDB service layer with typed endpoints (show/season/episode/search)
- [x] Route scaffolding (Home/My Shows/To See/Search/Show/Episode)
- [x] User-scoped RLS policies

### Milestone 2 ✅ — Core Screens  
- [x] Show Details screen with season/episode selection
- [x] Episode Details screen with watched toggle & rating input
- [x] My Shows page (list all tracked shows)
- [x] To See page (pending episodes, sorted by latest release)
- [x] Search screen (TMDB search + add show)
- [x] Dark theme UI

### Milestone 3 ✅ — Tracking Persistence
- [x] Watched toggle persisted to Supabase
- [x] Episode rating (0–10) persisted and validated
- [x] Watch state reflected before opening episode details
- [x] Local SQLite cache with 10-minute TTL

### Milestone 4 ✅ — Dashboard + Data Sync
- [x] Dashboard shows pending episodes sorted by latest release date
- [x] Background sync service (`syncTrackedShowsEpisodes`) pre-fetches all episodes from TMDB
- [x] Auto-sync on app startup (1-hour interval)
- [x] Pull-to-refresh on Dashboard with sync indicator
- [x] Removed duplicate shows (19 tvtime/TMDB duplicates cleaned up)
- [x] Filtered out shows without TMDB mapping (22 tvtime-only shows hidden)

### Milestone 5 ⏳ — Bug Fixes & Data Quality (Just Completed)
- [x] Fixed missing shows on To See list (episode pre-fetch issue)
- [x] Created background sync service for episode data
- [x] Cleaned up 19 duplicate show entries in Supabase
- [x] Filtered UI to exclude shows without TMDB IDs
- [x] Added manual refresh capability to Dashboard
- [x] Created BUGFIX_SUMMARY.md documenting all issues and fixes

### Milestone 6 ✅ — Critical Bug Fixes Round 2
- [x] **Fixed Supabase 1000-row pagination bug** — episode and progress queries now paginate
  with `fetchAllPages()` helper across all tracked shows. Root cause: 24,628 episodes exist
  but only 1000 were returned, making 120 shows appear fully watched.
- [x] **Fixed show title overwrite** — `ensureShowIdForTmdb` now selects before insert;
  only heals placeholder "TMDB Show XXXXX" titles, never overwrites real ones.
- [x] **Fixed season sync off-by-one** — loop now goes `0..numberOfSeasons` inclusive.
- [x] **Fixed sync throttle** — replaced broken `globalThis.localStorage` with module-level
  state (`syncInProgress`, `lastSyncAtMs`) that works in React Native.
- [x] **Added `unwatched_count` denormalized column** to `user_tracked_shows` (migration
  `0004_unwatched_count.sql`). Updated after every `saveEpisodeProgress` call and after
  each show's sync completes.
- [x] **Archive feature** — see Milestone 7 below.

### Milestone 7 ✅ — Archive Shows
- [x] **Archive / Restore** toggle on Show Details screen (Archive & Restore buttons)
- [x] `tracking_status = 'archived'` persisted via new `setTrackingStatus()` repository function
- [x] Archived shows filtered out of To See and Dashboard automatically
- [x] New **Archived Shows** tab in navigation with "Restore to watching" per-show action
- [x] `getArchivedShows()` repository function returns archived shows sorted alphabetically

---

## Upcoming Features

### Milestone 6 (Future) — Performance & Discovery
**Status:** Pending

Features:
- Season-level quick actions (mark whole season watched)
- Genre / network filters on search
- Data backfill for missing air_dates
- Better show status badges (Returning, Ended, Cancelled)

---

## Current Tech Stack

**Frontend:**
- React Native (Expo)
- TypeScript
- React Navigation (tabs + stack)
- Dark theme with design tokens

**Backend:**
- Supabase PostgreSQL
- Row-level security (RLS) for user isolation
- Tables: profiles, shows, episodes, user_tracked_shows, user_episode_progress

**Data Sources:**
- TMDB API (show/season/episode metadata)
- Local SQLite cache (Expo SQLite) for performance

**Services:**
- `src/lib/repositories/shows.ts` — tracked show queries & filtering
- `src/lib/repositories/episodeProgress.ts` — watched state & rating persistence
- `src/lib/services/syncService.ts` — background TMDB episode sync
- `src/lib/providers/tmdb.ts` — TMDB API integration

---

## Product Scope

### MVP ✅ (All Complete)
1. ✅ Show Details screen (TMDB-driven)
2. ✅ Episode Details screen (TMDB-driven)
3. ✅ Episode watch-state toggle (watched/unwatched)
4. ✅ Episode rating (0–10 per user)
5. ✅ Dashboard: "To See" for shows with pending episodes
6. ✅ Search + Add show to tracking

### V1 Enhancements ⏳
- Archive/unarchive shows
- Season-level progress UI
- Quick actions (mark full season watched)
- Better discovery filters (genre/network/status)
- Denormalized episode counts for faster dashboard loads

---

## Known Issues & Limitations

### Data Quality
- Some shows have missing/null `air_date` from TMDB import
- Some shows show as "TMDB Show {ID}" (missing titles in Supabase)
- These require backfilling from TMDB API

### Performance
- First app launch syncs all tracked shows' episodes (1–2 min for 250+ shows)
- This is one-time cost; subsequent syncs only update recent changes
- Could optimize further with denormalized counts in `user_tracked_shows`

### New Show Addition
- When adding a show via Search, episodes aren't fetched until next sync or manual refresh
- Dashboard may show "0 episodes" until user clicks show or triggers sync

---

## File Structure

```
src/
├── lib/
│   ├── repositories/
│   │   ├── shows.ts              # Tracked shows queries, filtering, cache
│   │   └── episodeProgress.ts    # Watch state & rating persistence
│   ├── services/
│   │   └── syncService.ts        # Background TMDB episode sync
│   ├── providers/
│   │   └── tmdb.ts               # TMDB API integration
│   ├── localCache.ts             # SQLite cache abstraction
│   ├── cacheKeys.ts              # Cache key constants
│   └── supabase.ts               # Supabase client & auth
├── features/
│   ├── dashboard/
│   │   └── DashboardScreen.tsx   # Home with pending shows
│   ├── show/
│   │   └── ShowDetailsScreen.tsx # Show with seasons/episodes
│   ├── episode/
│   │   └── EpisodeDetailsScreen.tsx # Episode with watched/rating
│   ├── search/
│   │   └── SearchScreen.tsx      # TMDB search + add
│   ├── my-shows/
│   │   └── MyShowsScreen.tsx     # All tracked shows
│   └── to-see/
│       └── ToSeeScreen.tsx       # Shows with pending episodes
├── navigation/
│   ├── AppNavigator.tsx          # Tab + stack navigation
│   └── routes.ts                 # Route type definitions
└── theme/
    └── tokens.ts                 # Dark theme colors & spacing

supabase/
└── migrations/
    ├── 0001_init.sql             # Schema + profiles/shows/episodes
    ├── 0002_import_helpers.sql   # Helper functions
    └── 0003_episode_rating_and_rls.sql # Rating constraints + RLS

App.tsx                            # App entry + startup sync
```

---

## Acceptance Criteria (MVP) ✅

- ✅ User can open any tracked show and see accurate show metadata
- ✅ User can open any episode and mark watched/unwatched reliably
- ✅ User can rate episodes (0–10) and see saved values persist
- ✅ Dashboard shows tracked shows with unfinished progress, sorted by latest release
- ✅ User can search TMDB and add shows without duplicates
- ✅ All actions are user-scoped via RLS
- ✅ Episodes are pre-fetched on app startup (background sync)
- ✅ UI indicates watched state before opening episode details
- ✅ Duplicate shows cleaned up (19 removed)
- ✅ Untrackable shows filtered out (22 tvtime-only shows hidden)

---

## Product Scope (MVP → V1)

### MVP
1. Show Details screen (TMDB-driven)
2. Episode Details screen (TMDB-driven)
3. Episode watch-state toggle (watched/unwatched)
4. Episode rating (per user, optional until schema is ready)
5. Dashboard section: "Continue Watching" for tracked shows not fully watched
6. Search + Add show to tracked list

### V1 Enhancements
- Season-level progress UI
- Quick actions (mark full season watched)
- Better discovery filters (genre/network/airing status)
- Sync improvements and caching

---

## Core Data Model Plan (Supabase)

## 1) Validate Existing Schema
Review current tables and confirm what already exists for:
- User-tracked shows
- Episode watch states
- Ratings (episode-level)

## 2) Target Tables (if missing, add incrementally)

### `tracked_shows`
- `id` (pk)
- `user_id` (fk to auth user)
- `tmdb_show_id` (int, indexed)
- `status` (watching, completed, dropped, planned)
- `added_at`
- Optional: `last_synced_at`, `next_episode_air_date`

### `episode_progress`
- `id` (pk)
- `user_id` (fk)
- `tmdb_show_id` (int, indexed)
- `season_number` (int)
- `episode_number` (int)
- `watched` (bool)
- `watched_at` (timestamp nullable)
- `rating` (numeric/int nullable; enforce bounds e.g. 1–10)
- Unique constraint: `(user_id, tmdb_show_id, season_number, episode_number)`

> If ratings already exist in another table, reuse that model instead of duplicating.

## 3) RLS / Security
- Users can only read/write their own tracking and progress rows.
- Ensure all insert/update/delete policies are user-scoped.

---

## TMDB Integration Plan

## 1) Endpoints Required
- Show details: `/tv/{id}`
- Seasons/episodes: `/tv/{id}/season/{season_number}`
- Episode details: `/tv/{id}/season/{season_number}/episode/{episode_number}`
- Search: `/search/tv`
- Optional: airing/upcoming context `/tv/{id}` + status/next_episode_to_air fields

## 2) Service Layer
Create/organize a centralized TMDB client:
- Typed response models
- Error handling + retry rules
- Mapping functions from TMDB payload → app view models

## 3) Caching Strategy
- Cache show/season/episode metadata locally (memory or persisted cache)
- Keep user progress in Supabase as source of truth

---

## Screen-by-Screen Delivery Plan

## Phase A — Show Details Screen
**Outcome:** A dedicated page for a single show with progress context.

Features:
- Show title, poster/backdrop, genres, overview, runtime/network/status
- Season list with episode counts
- Per-season progress summary (`watched_count / total_count`)
- CTA: navigate into season/episode

Dependencies:
- TMDB show + season fetch
- `episode_progress` join for watched counts

---

## Phase B — Episode Details Screen
**Outcome:** Dedicated page per episode with actionable tracking.

Features:
- Episode name, still image, air date, runtime, overview
- Watched toggle
- Rating input (if schema supports)
- Immediate UI update after save

Dependencies:
- TMDB episode endpoint
- Upsert logic for `episode_progress`

---

## Phase C — Episode Watch + Rating Persistence
**Outcome:** Reliable per-episode tracking and rating writes.

Features:
- Upsert on toggle watched/unwatched
- Save/clear rating
- Optimistic UI with rollback on failure
- Validation (rating range, auth required)

Technical checks:
- Confirm unique conflict target for idempotent upsert
- Ensure RLS policies permit expected operations

---

## Phase D — Dashboard "Continue Watching"
**Outcome:** Main dashboard highlights ongoing tracked shows not fully watched.

Definition:
- Show is tracked by user
- Show is still active/relevant (returning/ongoing or has unseen aired episodes)
- User has remaining unwatched episodes in released content

Data strategy:
1. Load user tracked shows
2. Compute watched progress from `episode_progress`
3. Combine with TMDB metadata (status + next/last aired episode)
4. Return sorted cards by urgency/recency (e.g., next air date or last watched date)

UI:
- Continue Watching carousel/list
- Progress bar + quick resume CTA

---

## Phase E — Search + Add New Show to Track
**Outcome:** User can discover and start tracking new series.

Features:
- Search input with debounced TMDB `/search/tv`
- Result cards (poster, title, year, overview snippet)
- "Add to Tracking" action
- Prevent duplicates in `tracked_shows`
- Optional "Added" state feedback/toast

---

## Cross-Cutting Engineering Tasks

## 1) Routing
- Define canonical routes:
  - `/show/:tmdbId`
  - `/show/:tmdbId/season/:seasonNumber/episode/:episodeNumber`
  - `/search`
  - `/dashboard`

## 2) State Management
- Separate remote metadata state (TMDB) from user progress state (Supabase)
- Standardize loading/error/empty states on all screens

## 3) Error/Edge Cases
- Missing episode metadata from TMDB
- Unauthenticated user actions
- Rate-limited TMDB responses
- Shows with specials (`season 0`) handling policy

## 4) Performance
- Request batching where possible
- Lazy-load seasons/episodes
- Cache frequent show metadata

---

## Delivery Milestones

## Milestone 1 (Foundation)
- Schema validation/migrations complete
- TMDB service finalized
- Route scaffolding done

## Milestone 2 (Core Screens)
- Show Details screen shipped
- Episode Details screen shipped

## Milestone 3 (Tracking)
- Watched toggle persisted
- Episode rating persisted + validated

## Milestone 4 (Main Experience)
- Continue Watching dashboard section live
- Search + Add flow live

## Milestone 5 (Stabilization)
- Edge case handling complete
- QA pass + regression pass

---

## Acceptance Criteria (Done Definition)
- User can open any tracked show and see accurate show metadata.
- User can open any episode and mark watched/unwatched reliably.
- User can rate episodes and see saved values persist across sessions.
- Dashboard shows only tracked shows with unfinished progress.
- User can search TMDB and add a show once without duplicates.
- All user progress actions are secured by RLS and scoped to the logged-in user.

---

## Suggested Build Order (Practical)
1. Validate/patch Supabase schema + RLS
2. Build TMDB service layer + typed models
3. Implement Show Details screen
4. Implement Episode Details screen
5. Wire watched/rating writes to Supabase
6. Implement Continue Watching query + dashboard UI
7. Implement Search + Add flow
8. Polish + QA

---

---

## Tracking Checklist

### MVP ✅
- [x] Schema and RLS verified
- [x] TMDB integration layer complete
- [x] Show Details implemented
- [x] Episode Details implemented
- [x] Watched toggle persistence complete
- [x] Episode rating persistence complete
- [x] Dashboard unfinished-shows logic complete
- [x] Search and add-show flow complete
- [x] Dark theme UI
- [x] Local SQLite caching
- [x] Background episode sync on startup
- [x] Pull-to-refresh on Dashboard
- [x] Duplicate show cleanup
- [x] Shows without TMDB mapping filtered

### V1 (Future)
- [x] Archive shows feature
- [x] Restore archived shows
- [x] Archived Shows page/tab
- [ ] Season-level quick actions
- [ ] Genre/network filters
- [ ] Data backfill for missing air_dates

- [ ] QA + regression complete
