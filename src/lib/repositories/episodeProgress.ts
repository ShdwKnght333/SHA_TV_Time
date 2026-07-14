import { syncEpisodeRatingToTmdb, TmdbEpisodeDetails, TmdbEpisodeSummary } from '../providers/tmdb';
import { TRACKED_SHOWS_CACHE_KEY } from '../cacheKeys';
import { removeCachedValue } from '../localCache';
import { LOCAL_SINGLE_USER_ID, shouldSyncTmdbRatingsForUser, supabase } from '../supabase';
import { updateUnwatchedCount } from './shows';

interface EpisodeProgressRecord {
  watched: boolean;
  rating: number | null;
  watchedAt: string | null;
}

interface EnsureEpisodeInput {
  showTmdbId: number;
  seasonNumber: number;
  episodeNumber: number;
  episode: TmdbEpisodeDetails;
}

export async function ensureShowIdForTmdb(showTmdbId: number, showName?: string): Promise<number> {
  const externalId = String(showTmdbId);
  const placeholderTitle = `TMDB Show ${externalId}`;

  // Select first to avoid overwriting a real title with the placeholder
  const { data: existing } = await supabase
    .from('shows')
    .select('id, title')
    .eq('source', 'tmdb')
    .eq('external_id', externalId)
    .maybeSingle();

  if (existing) {
    // Heal placeholder titles when we now have the real name
    if (showName && (existing.title as string) === placeholderTitle) {
      await supabase.from('shows').update({ title: showName }).eq('id', existing.id);
    }
    return existing.id as number;
  }

  const { data, error } = await supabase
    .from('shows')
    .insert({
      source: 'tmdb',
      external_id: externalId,
      title: showName ?? placeholderTitle,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to insert show.');
  }

  return data.id as number;
}

async function upsertEpisode(showId: number, input: EnsureEpisodeInput): Promise<number> {
  const { data, error } = await supabase
    .from('episodes')
    .upsert(
      {
        show_id: showId,
        season_number: input.seasonNumber,
        episode_number: input.episodeNumber,
        title:
          input.episode.name ||
          `S${String(input.seasonNumber).padStart(2, '0')}E${String(input.episodeNumber).padStart(2, '0')}`,
        overview: input.episode.overview || null,
        air_date: input.episode.airDate || null,
        runtime_minutes: input.episode.runtime ?? null,
        still_url: input.episode.stillUrl ?? null,
        external_id: String(input.episode.id),
      },
      { onConflict: 'show_id,season_number,episode_number' }
    )
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to upsert episode.');
  }

  return data.id as number;
}

export async function ensureEpisodeId(input: EnsureEpisodeInput): Promise<{ episodeId: number; dbShowId: number }> {
  const dbShowId = await ensureShowIdForTmdb(input.showTmdbId);
  const episodeId = await upsertEpisode(dbShowId, input);
  return { episodeId, dbShowId };
}

export async function getEpisodeProgress(episodeId: number): Promise<EpisodeProgressRecord | null> {
  const { data, error } = await supabase
    .from('user_episode_progress')
    .select('watched, rating, watched_at')
    .eq('user_id', LOCAL_SINGLE_USER_ID)
    .eq('episode_id', episodeId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return {
    watched: Boolean(data.watched),
    rating: (data.rating as number | null) ?? null,
    watchedAt: (data.watched_at as string | null) ?? null,
  };
}

export async function saveEpisodeProgress(
  episodeId: number,
  showId: number,
  watched: boolean,
  rating: number | null,
  tmdbContext?: {
    showTmdbId: number;
    seasonNumber: number;
    episodeNumber: number;
  }
): Promise<void> {
  const { error } = await supabase.from('user_episode_progress').upsert(
    {
      user_id: LOCAL_SINGLE_USER_ID,
      episode_id: episodeId,
      watched,
      watched_at: watched ? new Date().toISOString() : null,
      rating,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,episode_id' }
  );

  if (error) {
    throw new Error(error.message);
  }

  // Invalidate the full list cache and update the denormalized count
  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
  // Fire-and-forget — don't block the UI on the count update
  updateUnwatchedCount(showId).catch((e) =>
    console.warn('[saveEpisodeProgress] unwatched_count update failed:', e)
  );

  if (tmdbContext && shouldSyncTmdbRatingsForUser(LOCAL_SINGLE_USER_ID)) {
    syncEpisodeRatingToTmdb({
      userId: LOCAL_SINGLE_USER_ID,
      showTmdbId: tmdbContext.showTmdbId,
      seasonNumber: tmdbContext.seasonNumber,
      episodeNumber: tmdbContext.episodeNumber,
      rating,
    }).catch((e) =>
      console.error('[saveEpisodeProgress] tmdb rating sync failed:', {
        showTmdbId: tmdbContext.showTmdbId,
        seasonNumber: tmdbContext.seasonNumber,
        episodeNumber: tmdbContext.episodeNumber,
        error: e instanceof Error ? e.message : String(e),
      })
    );
  }
}

export async function markEpisodeWatchedBySummary(input: {
  showTmdbId: number;
  showName?: string;
  episode: TmdbEpisodeSummary;
}): Promise<void> {
  const dbShowId = await ensureShowIdForTmdb(input.showTmdbId, input.showName);
  const { data, error } = await supabase
    .from('episodes')
    .upsert(
      {
        show_id: dbShowId,
        season_number: input.episode.seasonNumber,
        episode_number: input.episode.episodeNumber,
        title:
          input.episode.name ||
          `S${String(input.episode.seasonNumber).padStart(2, '0')}E${String(input.episode.episodeNumber).padStart(2, '0')}`,
        overview: input.episode.overview || null,
        air_date: input.episode.airDate || null,
        runtime_minutes: input.episode.runtime ?? null,
        still_url: input.episode.stillUrl ?? null,
        external_id: String(input.episode.id),
      },
      { onConflict: 'show_id,season_number,episode_number' }
    )
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to upsert episode.');
  }

  await saveEpisodeProgress(Number(data.id), dbShowId, true, null);
}
