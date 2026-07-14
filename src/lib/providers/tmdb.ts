import { getTmdbGuestSessionCacheKeyForUser } from '../cacheKeys';
import { getCachedValue, setCachedValue } from '../localCache';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p/w500';

function getApiKey() {
  const apiKey = process.env.EXPO_PUBLIC_TMDB_API_KEY;
  if (!apiKey) {
    throw new Error('Missing EXPO_PUBLIC_TMDB_API_KEY in environment.');
  }
  return apiKey;
}

type QueryParams = Record<string, string | number | boolean | undefined>;

interface RequestOptions {
  retries?: number;
  retryDelayMs?: number;
}

interface RetryTaggedError extends Error {
  retryable?: boolean;
  statusCode?: number;
}

interface GuestSessionCacheValue {
  guestSessionId: string;
  expiresAt: string;
}

const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 350;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status: number): boolean {
  return status >= 400 && status < 600;
}

function logNetworkFailure(args: {
  path: string;
  params: QueryParams;
  statusCode?: number;
  message: string;
  attempt: number;
  maxAttempts: number;
  willRetry: boolean;
}): void {
  const statusPart = args.statusCode ? `status=${args.statusCode}` : 'status=n/a';
  const actionPart = args.willRetry ? 'retrying' : 'giving up';
  console.error(
    `[TMDB][NetworkFailure] ${actionPart} attempt=${args.attempt}/${args.maxAttempts} ${statusPart} path=${args.path} params=${JSON.stringify(args.params)} message=${args.message}`
  );
}

async function request<T>(
  path: string,
  params: QueryParams = {},
  options: RequestOptions = {}
): Promise<T> {
  const apiKey = getApiKey();
  const searchParams = new URLSearchParams();
  searchParams.set('api_key', apiKey);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      searchParams.set(key, String(value));
    }
  }

  const retries = options.retries ?? DEFAULT_RETRIES;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const url = `${TMDB_BASE_URL}${path}?${searchParams.toString()}`;

  let attempt = 0;
  while (true) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        const details = await response.text();
        const retryable = shouldRetryStatus(response.status);
        if (attempt < retries && retryable) {
          attempt += 1;
          await sleep(retryDelayMs * attempt);
          continue;
        }
        const httpError: RetryTaggedError = new Error(
          `TMDB request failed (${response.status}): ${details}`
        );
        httpError.retryable = retryable;
        httpError.statusCode = response.status;
        throw httpError;
      }

      return (await response.json()) as T;
    } catch (error) {
      const tagged = error as RetryTaggedError;
      const retryable = tagged?.retryable ?? true;
      const willRetry = attempt < retries && retryable;
      logNetworkFailure({
        path,
        params,
        statusCode: tagged?.statusCode,
        message: tagged?.message ?? 'Unknown network error',
        attempt: attempt + 1,
        maxAttempts: retries + 1,
        willRetry,
      });

      if (attempt < retries && retryable) {
        attempt += 1;
        await sleep(retryDelayMs * attempt);
        continue;
      }
      throw error;
    }
  }
}

export function getTmdbImageUrl(path?: string | null): string | null {
  if (!path) {
    return null;
  }
  return `${TMDB_IMAGE_BASE_URL}${path}`;
}

interface TmdbSearchResponse {
  results: TmdbShowSearchRaw[];
}

interface TmdbShowSearchRaw {
  id: number;
  name: string;
  overview: string;
  poster_path?: string | null;
  first_air_date?: string;
  popularity?: number;
}

interface TmdbShowDetailsRaw {
  id: number;
  name: string;
  overview: string;
  status: string;
  first_air_date?: string;
  number_of_seasons: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  seasons: TmdbSeasonSummaryRaw[];
}

interface TmdbSeasonSummaryRaw {
  id: number;
  season_number: number;
  episode_count: number;
  air_date?: string;
  name: string;
}

interface TmdbSeasonDetailsRaw {
  id: number;
  name: string;
  season_number: number;
  episodes: TmdbEpisodeRaw[];
}

interface TmdbEpisodeRaw {
  id: number;
  name: string;
  overview: string;
  season_number: number;
  episode_number: number;
  air_date?: string;
  runtime?: number;
  still_path?: string | null;
  vote_average?: number;
}

export interface TmdbShowSearchResult {
  id: number;
  name: string;
  overview: string;
  posterUrl: string | null;
  firstAirDate?: string;
  popularity?: number;
}

export interface TmdbSeasonSummary {
  id: number;
  seasonNumber: number;
  episodeCount: number;
  airDate?: string;
  name: string;
}

export interface TmdbShowDetails {
  id: number;
  name: string;
  overview: string;
  status: string;
  firstAirDate?: string;
  numberOfSeasons: number;
  posterUrl: string | null;
  backdropUrl: string | null;
  seasons: TmdbSeasonSummary[];
}

export interface TmdbEpisodeSummary {
  id: number;
  name: string;
  overview: string;
  seasonNumber: number;
  episodeNumber: number;
  airDate?: string;
  runtime?: number;
  stillUrl: string | null;
}

export interface TmdbSeasonDetails {
  id: number;
  name: string;
  seasonNumber: number;
  episodes: TmdbEpisodeSummary[];
}

export interface TmdbEpisodeDetails extends TmdbEpisodeSummary {
  voteAverage?: number;
}

export async function searchShows(query: string): Promise<TmdbShowSearchResult[]> {
  const data = await request<TmdbSearchResponse>('/search/tv', { query });
  return data.results.map((item) => ({
    id: item.id,
    name: item.name,
    overview: item.overview,
    posterUrl: getTmdbImageUrl(item.poster_path),
    firstAirDate: item.first_air_date,
    popularity: item.popularity,
  }));
}

export async function getShowDetails(showId: number, options?: RequestOptions): Promise<TmdbShowDetails> {
  const data = await request<TmdbShowDetailsRaw>(`/tv/${showId}`, {}, options);
  return {
    id: data.id,
    name: data.name,
    overview: data.overview,
    status: data.status,
    firstAirDate: data.first_air_date,
    numberOfSeasons: data.number_of_seasons,
    posterUrl: getTmdbImageUrl(data.poster_path),
    backdropUrl: getTmdbImageUrl(data.backdrop_path),
    seasons: data.seasons.map((season) => ({
      id: season.id,
      seasonNumber: season.season_number,
      episodeCount: season.episode_count,
      airDate: season.air_date,
      name: season.name,
    })),
  };
}

export async function getSeasonDetails(
  showId: number,
  seasonNumber: number,
  options?: RequestOptions
): Promise<TmdbSeasonDetails> {
  const data = await request<TmdbSeasonDetailsRaw>(`/tv/${showId}/season/${seasonNumber}`, {}, options);
  return {
    id: data.id,
    name: data.name,
    seasonNumber: data.season_number,
    episodes: data.episodes.map((episode) => ({
      id: episode.id,
      name: episode.name,
      overview: episode.overview,
      seasonNumber: episode.season_number,
      episodeNumber: episode.episode_number,
      airDate: episode.air_date,
      runtime: episode.runtime,
      stillUrl: getTmdbImageUrl(episode.still_path),
    })),
  };
}

export async function getEpisodeDetails(
  showId: number,
  seasonNumber: number,
  episodeNumber: number,
  options?: RequestOptions
): Promise<TmdbEpisodeDetails> {
  const data = await request<TmdbEpisodeRaw>(
    `/tv/${showId}/season/${seasonNumber}/episode/${episodeNumber}`,
    {},
    options
  );

  return {
    id: data.id,
    name: data.name,
    overview: data.overview,
    seasonNumber: data.season_number,
    episodeNumber: data.episode_number,
    airDate: data.air_date,
    runtime: data.runtime,
    stillUrl: getTmdbImageUrl(data.still_path),
    voteAverage: data.vote_average,
  };
}

export async function getTrendingShows(): Promise<TmdbShowSearchResult[]> {
  const data = await request<{ results: TmdbShowSearchRaw[] }>('/trending/tv/week');
  return data.results.map((item) => ({
    id: item.id,
    name: item.name,
    overview: item.overview,
    posterUrl: getTmdbImageUrl(item.poster_path),
    firstAirDate: item.first_air_date,
    popularity: item.popularity,
  }));
}

async function getOrCreateGuestSessionId(userId: string): Promise<string> {
  const cacheKey = getTmdbGuestSessionCacheKeyForUser(userId);
  const cached = await getCachedValue<GuestSessionCacheValue>(cacheKey);
  if (cached?.value?.guestSessionId && cached.value.expiresAt) {
    const expiresAtMs = new Date(cached.value.expiresAt).getTime();
    // Reuse the session if it is still valid with some buffer.
    if (Number.isFinite(expiresAtMs) && expiresAtMs > Date.now() + 1000 * 60 * 60) {
      return cached.value.guestSessionId;
    }
  }

  const created = await request<{ success: boolean; guest_session_id: string; expires_at: string }>(
    '/authentication/guest_session/new'
  );
  if (!created?.guest_session_id) {
    throw new Error('Failed to create TMDB guest session.');
  }

  await setCachedValue<GuestSessionCacheValue>(cacheKey, {
    guestSessionId: created.guest_session_id,
    expiresAt: created.expires_at,
  });
  return created.guest_session_id;
}

export async function syncEpisodeRatingToTmdb(input: {
  userId: string;
  showTmdbId: number;
  seasonNumber: number;
  episodeNumber: number;
  rating: number | null;
  options?: RequestOptions;
}): Promise<void> {
  const guestSessionId = await getOrCreateGuestSessionId(input.userId);
  const apiKey = getApiKey();
  const retries = input.options?.retries ?? DEFAULT_RETRIES;
  const retryDelayMs = input.options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const path = `/tv/${input.showTmdbId}/season/${input.seasonNumber}/episode/${input.episodeNumber}/rating`;
  const url = `${TMDB_BASE_URL}${path}?api_key=${apiKey}&guest_session_id=${guestSessionId}`;
  const method = input.rating === null || input.rating <= 0 ? 'DELETE' : 'POST';
  const body =
    method === 'POST'
      ? JSON.stringify({
          value: Math.max(0.5, Math.min(10, input.rating ?? 0)),
        })
      : undefined;

  let attempt = 0;
  while (true) {
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json;charset=utf-8',
        },
        body,
      });
      if (!response.ok) {
        const details = await response.text();
        const error = new Error(`TMDB rating sync failed (${response.status}): ${details}`) as RetryTaggedError;
        error.retryable = shouldRetryStatus(response.status);
        error.statusCode = response.status;
        throw error;
      }
      return;
    } catch (error) {
      const tagged = error as RetryTaggedError;
      const retryable = tagged?.retryable ?? true;
      const willRetry = attempt < retries && retryable;
      logNetworkFailure({
        path,
        params: { method, hasBody: method === 'POST' },
        statusCode: tagged?.statusCode,
        message: tagged?.message ?? 'Unknown TMDB rating sync error',
        attempt: attempt + 1,
        maxAttempts: retries + 1,
        willRetry,
      });
      if (willRetry) {
        attempt += 1;
        await sleep(retryDelayMs * attempt);
        continue;
      }
      throw error;
    }
  }
}
