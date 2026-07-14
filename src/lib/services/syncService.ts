import { getShowDetails, getSeasonDetails } from '../providers/tmdb';
import { getTrackedShows, getSeasonEpisodeWatchMap, updateUnwatchedCount, invalidateTrackedShowsCache } from '../repositories/shows';
import { supabase } from '../supabase';

// Module-level state replaces the broken globalThis.localStorage approach on React Native
let syncInProgress = false;
let lastSyncAtMs = 0;
const SYNC_INTERVAL_MS = 1000 * 60 * 60; // 1 hour

export async function syncTrackedShowsEpisodes(options?: { force?: boolean }): Promise<void> {
  const now = Date.now();

  if (!options?.force && lastSyncAtMs > 0 && now - lastSyncAtMs < SYNC_INTERVAL_MS) {
    console.log('[Sync] Skipping: synced recently');
    return;
  }

  if (syncInProgress) {
    console.log('[Sync] Skipping: already in progress');
    return;
  }

  syncInProgress = true;
  console.log('[Sync] Starting episode sync for tracked shows...');

  try {
    const tracked = await getTrackedShows();
    const nonArchived = tracked.filter((show) => show.trackingStatus !== 'archived');
    const archivedSkipped = tracked.length - nonArchived.length;
    console.log(
      `[Sync] Found ${tracked.length} tracked shows (${nonArchived.length} active, ${archivedSkipped} archived skipped)`
    );
    const toSeeFirst = nonArchived.filter(
      (show) => show.unwatchedEpisodes > 0 && show.trackingStatus !== 'archived'
    );
    const activeRemaining = nonArchived.filter(
      (show) => show.unwatchedEpisodes === 0 && show.trackingStatus !== 'archived'
    );
    const prioritized = [...toSeeFirst, ...activeRemaining];
    console.log(
      `[Sync] Priority order => to-see: ${toSeeFirst.length}, active: ${activeRemaining.length}`
    );

    let synced = 0;
    let failed = 0;

    for (const show of prioritized) {
      if (!show.tmdbShowId) {
        console.log(`[Sync] Skipping ${show.title}: no TMDB ID`);
        continue;
      }

      try {
        const showDetails = await getShowDetails(show.tmdbShowId, { retries: 0 });
        if (showDetails.numberOfSeasons <= 0) {
          console.log(`[Sync] ${show.title}: no regular seasons reported, skipping`);
          await updateUnwatchedCount(show.showId);
          synced++;
          continue;
        }

        const latestSeason = showDetails.numberOfSeasons;
        console.log(`[Sync] ${show.title}: checking latest season S${latestSeason}`);

        // Fast path: fetch latest season first.
        // Only backfill older seasons if latest season has released unwatched episodes.
        const latestSeasonDetails = await getSeasonDetails(show.tmdbShowId, latestSeason, { retries: 0 });
        const latestWatchMap = await getSeasonEpisodeWatchMap(
          show.tmdbShowId,
          latestSeason,
          latestSeasonDetails.episodes,
          showDetails.name
        );

        const today = new Date().toISOString().slice(0, 10);
        const latestHasReleasedUnwatched = latestSeasonDetails.episodes.some((episode) => {
          const isReleased = !episode.airDate || episode.airDate <= today;
          return isReleased && !latestWatchMap.get(episode.episodeNumber);
        });
        console.log(
          `[Sync] ${show.title} S${latestSeason}: ${latestSeasonDetails.episodes.length} episodes (unwatched on latest: ${latestHasReleasedUnwatched})`
        );

        if (latestHasReleasedUnwatched && latestSeason > 1) {
          for (let seasonNum = 1; seasonNum < latestSeason; seasonNum++) {
            try {
              const seasonDetails = await getSeasonDetails(show.tmdbShowId, seasonNum, { retries: 0 });
              await getSeasonEpisodeWatchMap(
                show.tmdbShowId,
                seasonNum,
                seasonDetails.episodes,
                showDetails.name
              );
              console.log(
                `[Sync] ${show.title} S${seasonNum}: ${seasonDetails.episodes.length} episodes (backfill)`
              );
            } catch (error) {
              console.warn(`[Sync] Failed to fetch season ${seasonNum} of ${show.title}:`, error);
            }
          }
        }

        // Update denormalized unwatched count after all seasons are synced
        await updateUnwatchedCount(show.showId);

        synced++;
      } catch (error) {
        console.warn(`[Sync] Failed to sync ${show.title}:`, error);
        failed++;
      }
    }

    lastSyncAtMs = Date.now();
    console.log(`[Sync] Complete: synced ${synced}, failed ${failed}`);
    // Invalidate cache so next read picks up updated unwatched_count values
    await invalidateTrackedShowsCache();
  } catch (error) {
    console.error('[Sync] Fatal error:', error);
  } finally {
    syncInProgress = false;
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
