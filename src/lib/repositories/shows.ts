import { TmdbEpisodeSummary } from '../providers/tmdb';
import { getCachedValue, removeCachedValue, setCachedValue } from '../localCache';
import { TRACKED_SHOWS_CACHE_KEY } from '../cacheKeys';
import { ensureShowIdForTmdb } from './episodeProgress';
import { LOCAL_SINGLE_USER_ID, supabase } from '../supabase';

export interface TrackedShowListItem {
  showId: number;
  tmdbShowId: number | null;
  title: string;
  status: string;
  watchedEpisodes: number;
  releasedEpisodes: number;
  unwatchedEpisodes: number;
  latestReleasedAirDate: string | null;
}

interface ShowRow {
  show_id: number;
  tracking_status: string;
  shows:
    | {
        id: number;
        source: string;
        external_id: string;
        title: string;
        status: string;
      }
    | {
        id: number;
        source: string;
        external_id: string;
        title: string;
        status: string;
      }[]
    | null;
}

interface ShowDetails {
  id: number;
  source: string;
  external_id: string;
  title: string;
  status: string;
}

function normalizeShowDetails(show: ShowRow['shows']): ShowDetails | null {
  if (!show) {
    return null;
  }
  if (Array.isArray(show)) {
    return (show[0] as ShowDetails | undefined) ?? null;
  }
  return show as ShowDetails;
}

interface EpisodeRow {
  id: number;
  show_id: number;
  air_date: string | null;
}

const TRACKED_SHOWS_CACHE_TTL_MS = 1000 * 60 * 10;

function isReleased(airDate: string | null): boolean {
  if (!airDate) {
    return true;
  }
  return airDate <= new Date().toISOString().slice(0, 10);
}

export async function getTrackedShows(): Promise<TrackedShowListItem[]> {
  const cached = await getCachedValue<TrackedShowListItem[]>(TRACKED_SHOWS_CACHE_KEY);
  const cacheIsFresh = cached && Date.now() - cached.updatedAtMs <= TRACKED_SHOWS_CACHE_TTL_MS;
  if (cacheIsFresh) {
    return cached.value;
  }

  try {
    const fresh = await getTrackedShowsFromSupabase();
    await setCachedValue(TRACKED_SHOWS_CACHE_KEY, fresh);
    return fresh;
  } catch (error) {
    if (cached) {
      return cached.value;
    }
    throw error;
  }
}

async function getTrackedShowsFromSupabase(): Promise<TrackedShowListItem[]> {
  const { data: trackedData, error: trackedError } = await supabase
    .from('user_tracked_shows')
    .select('show_id, tracking_status, shows(id, source, external_id, title, status)')
    .eq('user_id', LOCAL_SINGLE_USER_ID);

  if (trackedError) {
    throw new Error(trackedError.message);
  }

  const trackedRows = ((trackedData ?? []) as unknown) as ShowRow[];
  if (trackedRows.length === 0) {
    return [];
  }

  const showIds = trackedRows.map((row) => row.show_id);
  const { data: episodeData, error: episodeError } = await supabase
    .from('episodes')
    .select('id, show_id, air_date')
    .in('show_id', showIds);

  if (episodeError) {
    throw new Error(episodeError.message);
  }

  const episodes = (episodeData ?? []) as EpisodeRow[];
  const episodeIds = episodes.map((item) => item.id);
  let watchedEpisodeIds = new Set<number>();

  if (episodeIds.length > 0) {
    const { data: progressData, error: progressError } = await supabase
      .from('user_episode_progress')
      .select('episode_id, watched')
      .eq('user_id', LOCAL_SINGLE_USER_ID)
      .in('episode_id', episodeIds);

    if (progressError) {
      throw new Error(progressError.message);
    }

    watchedEpisodeIds = new Set(
      (progressData ?? [])
        .filter((row) => row.watched)
        .map((row) => Number(row.episode_id))
    );
  }

  return trackedRows
    .map((row): TrackedShowListItem | null => {
      const show = normalizeShowDetails(row.shows);
      if (!show) {
        return null;
      }

      const tmdbShowId = show.source === 'tmdb' ? Number(show.external_id) : null;
      if (!tmdbShowId) {
        return null;
      }

      const showEpisodes = episodes.filter((item) => item.show_id === row.show_id);
      const releasedEpisodes = showEpisodes.filter((item) => isReleased(item.air_date));
      const watchedEpisodes = releasedEpisodes.filter((item) => watchedEpisodeIds.has(item.id)).length;
      const releasedCount = releasedEpisodes.length;
      const unwatchedEpisodes = Math.max(releasedCount - watchedEpisodes, 0);
      const latestReleasedAirDate = releasedEpisodes
        .map((item) => item.air_date)
        .filter((date): date is string => typeof date === 'string' && date.length > 0)
        .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0))[0] ?? null;

      return {
        showId: show.id,
        tmdbShowId,
        title: show.title,
        status: show.status ?? row.tracking_status ?? 'watching',
        watchedEpisodes,
        releasedEpisodes: releasedCount,
        unwatchedEpisodes,
        latestReleasedAirDate,
      };
    })
    .filter((item): item is TrackedShowListItem => item !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function invalidateTrackedShowsCache(): Promise<void> {
  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
}

export async function getToSeeShows(): Promise<TrackedShowListItem[]> {
  const tracked = await getTrackedShows();
  return tracked
    .filter((item) => item.unwatchedEpisodes > 0 && item.tmdbShowId !== null)
    .sort((a, b) => {
      if (a.latestReleasedAirDate && b.latestReleasedAirDate) {
        if (a.latestReleasedAirDate > b.latestReleasedAirDate) {
          return -1;
        }
        if (a.latestReleasedAirDate < b.latestReleasedAirDate) {
          return 1;
        }
      } else if (a.latestReleasedAirDate) {
        return -1;
      } else if (b.latestReleasedAirDate) {
        return 1;
      }
      return a.title.localeCompare(b.title);
    });
}

export async function getSeasonEpisodeWatchMap(
  showTmdbId: number,
  seasonNumber: number,
  episodes: TmdbEpisodeSummary[]
): Promise<Map<number, boolean>> {
  const showId = await ensureShowIdForTmdb(showTmdbId);
  if (episodes.length === 0) {
    return new Map();
  }

  const upsertRows = episodes.map((episode) => ({
    show_id: showId,
    season_number: episode.seasonNumber,
    episode_number: episode.episodeNumber,
    title:
      episode.name ||
      `S${String(episode.seasonNumber).padStart(2, '0')}E${String(episode.episodeNumber).padStart(2, '0')}`,
    overview: episode.overview || null,
    air_date: episode.airDate || null,
    runtime_minutes: episode.runtime ?? null,
    still_url: episode.stillUrl ?? null,
    external_id: String(episode.id),
  }));

  const { error: upsertError } = await supabase
    .from('episodes')
    .upsert(upsertRows, { onConflict: 'show_id,season_number,episode_number' });

  if (upsertError) {
    throw new Error(upsertError.message);
  }

  const episodeNumbers = episodes.map((episode) => episode.episodeNumber);
  const { data: episodeRows, error: rowsError } = await supabase
    .from('episodes')
    .select('id, episode_number')
    .eq('show_id', showId)
    .eq('season_number', seasonNumber)
    .in('episode_number', episodeNumbers);

  if (rowsError) {
    throw new Error(rowsError.message);
  }

  const rows = (episodeRows ?? []) as { id: number; episode_number: number }[];
  if (rows.length === 0) {
    return new Map();
  }

  const { data: progressRows, error: progressError } = await supabase
    .from('user_episode_progress')
    .select('episode_id, watched')
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .in(
      'episode_id',
      rows.map((row) => row.id)
    );

  if (progressError) {
    throw new Error(progressError.message);
  }

  const watchedByEpisodeId = new Set(
    (progressRows ?? [])
      .filter((row) => row.watched)
      .map((row) => Number(row.episode_id))
  );

  const map = new Map<number, boolean>();
  for (const row of rows) {
    map.set(row.episode_number, watchedByEpisodeId.has(row.id));
  }

  return map;
}

export async function syncTrackedShowsCacheToSupabase(): Promise<void> {
  try {
    const tracked = await getTrackedShows();
    if (tracked.length === 0) {
      return;
    }

    const updateRows = tracked.map((show) => ({
      show_id: show.showId,
      user_id: LOCAL_SINGLE_USER_ID,
      tracking_status: show.status,
    }));

    const { error } = await supabase
      .from('user_tracked_shows')
      .upsert(updateRows, { onConflict: 'user_id,show_id' });

    if (error) {
      console.warn('Failed to sync tracked shows cache to Supabase:', error);
    }
  } catch (error) {
    console.warn('Failed to sync tracked shows cache to Supabase:', error);
  }
}

export async function debugLogTrackedShows(): Promise<void> {
  try {
    const tracked = await getTrackedShows();
    console.log('Tracked Shows:', JSON.stringify(tracked, null, 2));

    const toSee = await getToSeeShows();
    console.log('To See Shows:', JSON.stringify(toSee, null, 2));

    const { data: allTracked } = await supabase
      .from('user_tracked_shows')
      .select('*')
      .eq('user_id', LOCAL_SINGLE_USER_ID);
    console.log('All tracked in Supabase:', JSON.stringify(allTracked, null, 2));
  } catch (error) {
    console.error('Debug error:', error);
  }
}

