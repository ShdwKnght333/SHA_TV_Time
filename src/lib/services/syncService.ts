import { getShowDetails, getSeasonDetails } from '../providers/tmdb';
import { getTrackedShows, getSeasonEpisodeWatchMap } from '../repositories/shows';
import { supabase } from '../supabase';

const SYNC_LOCK_KEY = 'sync_in_progress';
const SYNC_LAST_RUN_KEY = 'sync_last_run_ms';
const SYNC_INTERVAL_MS = 1000 * 60 * 60; // 1 hour

export async function syncTrackedShowsEpisodes(options?: { force?: boolean }): Promise<void> {
  try {
    const lastRun = globalThis.localStorage?.getItem(SYNC_LAST_RUN_KEY);
    const now = Date.now();

    // Skip if recently synced, unless forced
    if (!options?.force && lastRun && now - Number(lastRun) < SYNC_INTERVAL_MS) {
      console.log('[Sync] Skipping: synced recently');
      return;
    }

    // Prevent concurrent syncs
    if (globalThis.localStorage?.getItem(SYNC_LOCK_KEY) === 'true') {
      console.log('[Sync] Skipping: already in progress');
      return;
    }

    globalThis.localStorage?.setItem(SYNC_LOCK_KEY, 'true');
    console.log('[Sync] Starting episode sync for tracked shows...');

    const tracked = await getTrackedShows();
    console.log(`[Sync] Found ${tracked.length} tracked shows to sync`);

    let synced = 0;
    let failed = 0;

    for (const show of tracked) {
      if (!show.tmdbShowId) {
        console.log(`[Sync] Skipping ${show.title}: no TMDB ID`);
        continue;
      }

      try {
        // Fetch show details to get season count
        const showDetails = await getShowDetails(show.tmdbShowId);
        console.log(`[Sync] ${show.title}: fetching ${showDetails.numberOfSeasons} seasons`);

        // Fetch all seasons
        for (let seasonNum = 0; seasonNum < showDetails.numberOfSeasons; seasonNum++) {
          try {
            const seasonDetails = await getSeasonDetails(show.tmdbShowId, seasonNum);
            await getSeasonEpisodeWatchMap(show.tmdbShowId, seasonNum, seasonDetails.episodes);
            console.log(`[Sync] ${show.title} S${seasonNum}: ${seasonDetails.episodes.length} episodes`);
          } catch (error) {
            console.warn(`[Sync] Failed to fetch season ${seasonNum} of ${show.title}:`, error);
          }
        }

        synced++;
      } catch (error) {
        console.warn(`[Sync] Failed to sync ${show.title}:`, error);
        failed++;
      }
    }

    globalThis.localStorage?.setItem(SYNC_LAST_RUN_KEY, String(now));
    console.log(`[Sync] Complete: synced ${synced}, failed ${failed}`);
  } catch (error) {
    console.error('[Sync] Fatal error:', error);
  } finally {
    globalThis.localStorage?.setItem(SYNC_LOCK_KEY, 'false');
  }
}

export async function getDbSyncStats(): Promise<{ trackedShows: number; episodesInDb: number }> {
  const tracked = await getTrackedShows();
  let episodeCount = 0;

  for (const show of tracked) {
    const { data: episodes } = await supabase
      .from('episodes')
      .select('id', { count: 'exact', head: true })
      .eq('show_id', show.showId);

    if (episodes) {
      episodeCount += episodes.length;
    }
  }

  return { trackedShows: tracked.length, episodesInDb: episodeCount };
}
