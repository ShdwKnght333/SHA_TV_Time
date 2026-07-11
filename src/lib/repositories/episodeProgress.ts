import { TmdbEpisodeDetails } from '../providers/tmdb';
import { TRACKED_SHOWS_CACHE_KEY } from '../cacheKeys';
import { removeCachedValue } from '../localCache';
import { LOCAL_SINGLE_USER_ID, supabase } from '../supabase';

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

export async function ensureShowIdForTmdb(showTmdbId: number): Promise<number> {
  const externalId = String(showTmdbId);
  const { data, error } = await supabase
    .from('shows')
    .upsert(
      {
        source: 'tmdb',
        external_id: externalId,
        title: `TMDB Show ${externalId}`,
      },
      { onConflict: 'source,external_id' }
    )
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to upsert show.');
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

export async function ensureEpisodeId(input: EnsureEpisodeInput): Promise<number> {
  const showId = await ensureShowIdForTmdb(input.showTmdbId);
  return upsertEpisode(showId, input);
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
  watched: boolean,
  rating: number | null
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

  await removeCachedValue(TRACKED_SHOWS_CACHE_KEY);
}
