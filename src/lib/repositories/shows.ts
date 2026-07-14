import { TmdbEpisodeSummary } from '../providers/tmdb';
import { getCachedValue, removeCachedValue, setCachedValue } from '../localCache';
import { TRACKED_SHOWS_CACHE_KEY } from '../cacheKeys';
import { ensureShowIdForTmdb } from './episodeProgress';
import { LOCAL_SINGLE_USER_ID, supabase } from '../supabase';

export interface TrackedShowListItem {
  showId: number;
  tmdbShowId: number | null;
  title: string;
  /** tracking_status from user_tracked_shows: 'watching' | 'archived' | 'paused' etc */
  trackingStatus: string;
  status: string;
  watchedEpisodes: number;
  releasedEpisodes: number;
  unwatchedEpisodes: number;
  latestReleasedAirDate: string | null;
  /** ISO datetime when the user added this show to tracking */
  trackedSince: string | null;
  /** ISO datetime of the most recently watched episode */
  lastWatchedAt: string | null;
}

interface ShowRow {
  show_id: number;
  tracking_status: string;
  tracked_since: string | null;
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
  season_number: number;
  air_date: string | null;
}

interface ProgressRow {
  episode_id: number;
  watched: boolean;
  watched_at: string | null;
}

const SUPABASE_PAGE_SIZE = 1000;

/** Fetches all rows from a Supabase table query by paginating automatically. */
async function fetchAllPages<T>(
  queryBuilder: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await queryBuilder(from, from + SUPABASE_PAGE_SIZE - 1);
    if (error) {
      throw new Error(error.message);
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) {
      break;
    }
    from += SUPABASE_PAGE_SIZE;
  }
  return rows;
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
  // Tracked shows table is small (<1000), no pagination needed here
  const { data: trackedData, error: trackedError } = await supabase
    .from('user_tracked_shows')
    .select('show_id, tracking_status, tracked_since, shows(id, source, external_id, title, status)')
    .eq('user_id', LOCAL_SINGLE_USER_ID);

  if (trackedError) {
    throw new Error(trackedError.message);
  }

  const trackedRows = ((trackedData ?? []) as unknown) as ShowRow[];
  if (trackedRows.length === 0) {
    return [];
  }

  const showIds = trackedRows.map((row) => row.show_id);

  // Fetch episodes across all tracked shows with full pagination.
  // We batch the show IDs to keep the IN() clause manageable.
  const episodes: EpisodeRow[] = [];
  const SHOW_BATCH = 100;
  for (let i = 0; i < showIds.length; i += SHOW_BATCH) {
    const chunk = showIds.slice(i, i + SHOW_BATCH);
    const chunkEps = await fetchAllPages<EpisodeRow>((from, to) =>
      supabase
        .from('episodes')
        .select('id, show_id, season_number, air_date')
        .in('show_id', chunk)
        .range(from, to) as any
    );
    episodes.push(...chunkEps);
  }

  const episodeIds = episodes.map((item) => item.id);
  let watchedEpisodeIds = new Set<number>();
  let progressByEpisodeId = new Map<number, ProgressRow>();

  if (episodeIds.length > 0) {
    // Fetch progress in batches of 1000 episode IDs (Supabase IN limit)
    const EP_BATCH = 1000;
    for (let i = 0; i < episodeIds.length; i += EP_BATCH) {
      const chunk = episodeIds.slice(i, i + EP_BATCH);
      const chunkProgress = await fetchAllPages<ProgressRow>((from, to) =>
        supabase
          .from('user_episode_progress')
          .select('episode_id, watched, watched_at')
          .eq('user_id', LOCAL_SINGLE_USER_ID)
          .in('episode_id', chunk)
          .range(from, to) as any
      );
      for (const row of chunkProgress) {
        progressByEpisodeId.set(Number(row.episode_id), row);
      }
    }
    watchedEpisodeIds = new Set(
      [...progressByEpisodeId.entries()]
        .filter(([, row]) => row.watched)
        .map(([id]) => id)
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

      const showEpisodes = episodes.filter(
        (item) => item.show_id === row.show_id && item.season_number > 0
      );
      const releasedEpisodes = showEpisodes.filter((item) => isReleased(item.air_date));
      const watchedEpisodes = releasedEpisodes.filter((item) => watchedEpisodeIds.has(item.id)).length;
      const releasedCount = releasedEpisodes.length;
      const unwatchedEpisodes = Math.max(releasedCount - watchedEpisodes, 0);
      const latestReleasedAirDate = releasedEpisodes
        .map((item) => item.air_date)
        .filter((date): date is string => typeof date === 'string' && date.length > 0)
        .sort((a, b) => (a > b ? -1 : a < b ? 1 : 0))[0] ?? null;

      const lastWatchedAt = releasedEpisodes
        .map((ep) => progressByEpisodeId.get(ep.id)?.watched_at ?? null)
        .filter((d): d is string => d !== null)
        .sort((a, b) => (a > b ? -1 : 1))[0] ?? null;

      return {
        showId: show.id,
        tmdbShowId,
        title: show.title,
        trackingStatus: row.tracking_status ?? 'watching',
        status: show.status ?? row.tracking_status ?? 'watching',
        watchedEpisodes,
        releasedEpisodes: releasedCount,
        unwatchedEpisodes,
        latestReleasedAirDate,
        trackedSince: row.tracked_since ?? null,
        lastWatchedAt,
      };
    })
    .filter((item): item is TrackedShowListItem => item !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function invalidateTrackedShowsCache(): Promise<void> {
  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
}

/** Update the denormalized unwatched_count on user_tracked_shows for a single show. */
export async function updateUnwatchedCount(showId: number): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);

  // Count released episodes excluding season 0 (specials)
  const { data: epData, error: epError } = await supabase
    .from('episodes')
    .select('id, air_date')
    .eq('show_id', showId)
    .gt('season_number', 0);

  if (epError) {
    throw new Error(epError.message);
  }

  const releasedIds = (epData ?? [])
    .filter((e: { air_date: string | null }) => !e.air_date || e.air_date <= today)
    .map((e: { id: number }) => e.id);

  let watchedCount = 0;
  if (releasedIds.length > 0) {
    for (let i = 0; i < releasedIds.length; i += 1000) {
      const chunk = releasedIds.slice(i, i + 1000);
      const { count: wc, error: progressError } = await supabase
        .from('user_episode_progress')
        .select('episode_id', { count: 'exact', head: true })
        .eq('user_id', LOCAL_SINGLE_USER_ID)
        .in('episode_id', chunk)
        .eq('watched', true);
      if (progressError) {
        throw new Error(progressError.message);
      }
      watchedCount += wc ?? 0;
    }
  }

  const unwatched = Math.max(releasedIds.length - watchedCount, 0);
  await supabase
    .from('user_tracked_shows')
    .update({ unwatched_count: unwatched })
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .eq('show_id', showId);
}

export async function getToSeeShows(): Promise<TrackedShowListItem[]> {
  const tracked = await getTrackedShows();
  return tracked
    .filter(
      (item) =>
        item.unwatchedEpisodes > 0 &&
        item.tmdbShowId !== null &&
        item.trackingStatus !== 'archived'
    )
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

const DASHBOARD_WINDOW_DAYS = 14;

export async function getDashboardShows(): Promise<TrackedShowListItem[]> {
  const tracked = await getTrackedShows();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - DASHBOARD_WINDOW_DAYS);
  const cutoffIso = cutoff.toISOString();
  const cutoffDate = cutoffIso.slice(0, 10);

  return tracked
    .filter((item) => {
      if (
        item.unwatchedEpisodes === 0 ||
        item.tmdbShowId === null ||
        item.trackingStatus === 'archived'
      ) {
        return false;
      }
      const hasRecentAir = item.latestReleasedAirDate !== null && item.latestReleasedAirDate >= cutoffDate;
      const addedRecently = item.trackedSince !== null && item.trackedSince >= cutoffIso;
      const watchedRecently = item.lastWatchedAt !== null && item.lastWatchedAt >= cutoffIso;
      return hasRecentAir || addedRecently || watchedRecently;
    })
    .sort((a, b) => {
      const toDateStr = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');
      const aTime = toDateStr(a.lastWatchedAt) || toDateStr(a.trackedSince) || (a.latestReleasedAirDate ?? '');
      const bTime = toDateStr(b.lastWatchedAt) || toDateStr(b.trackedSince) || (b.latestReleasedAirDate ?? '');
      if (aTime > bTime) return -1;
      if (aTime < bTime) return 1;
      return a.title.localeCompare(b.title);
    });
}

export async function getArchivedShows(): Promise<TrackedShowListItem[]> {
  const tracked = await getTrackedShows();
  return tracked
    .filter((item) => item.trackingStatus === 'archived' && item.tmdbShowId !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getTrackingStatusForTmdbShow(
  showTmdbId: number,
  showName?: string
): Promise<'watching' | 'archived' | 'paused' | null> {
  const dbShowId = await ensureShowIdForTmdb(showTmdbId, showName);
  const { data, error } = await supabase
    .from('user_tracked_shows')
    .select('tracking_status')
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .eq('show_id', dbShowId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const status = data.tracking_status as 'watching' | 'archived' | 'paused' | null;
  return status ?? null;
}

export async function setTrackingStatus(
  showId: number,
  status: 'watching' | 'archived' | 'paused'
): Promise<void> {
  const { error } = await supabase
    .from('user_tracked_shows')
    .update({ tracking_status: status })
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .eq('show_id', showId);
  if (error) {
    throw new Error(error.message);
  }
  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
}

export async function trackShowByTmdbId(showTmdbId: number, showName?: string): Promise<void> {
  const showId = await ensureShowIdForTmdb(showTmdbId, showName);
  const { error } = await supabase.from('user_tracked_shows').upsert(
    {
      user_id: LOCAL_SINGLE_USER_ID,
      show_id: showId,
      tracking_status: 'watching',
      tracked_since: new Date().toISOString(),
    },
    { onConflict: 'user_id,show_id' }
  );

  if (error) {
    throw new Error(error.message);
  }

  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
}

export async function untrackShowByTmdbId(showTmdbId: number): Promise<boolean> {
  const { data: showRow, error: showError } = await supabase
    .from('shows')
    .select('id')
    .eq('source', 'tmdb')
    .eq('external_id', String(showTmdbId))
    .maybeSingle();

  if (showError) {
    throw new Error(showError.message);
  }

  if (!showRow) {
    return false;
  }

  const { error } = await supabase
    .from('user_tracked_shows')
    .delete()
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .eq('show_id', Number(showRow.id));

  if (error) {
    throw new Error(error.message);
  }

  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
  return true;
}

export async function getSeasonEpisodeWatchMap(
  showTmdbId: number,
  seasonNumber: number,
  episodes: TmdbEpisodeSummary[],
  showName?: string
): Promise<Map<number, boolean>> {
  const showId = await ensureShowIdForTmdb(showTmdbId, showName);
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
      tracking_status: show.trackingStatus,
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
