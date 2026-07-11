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

async function request<T>(path: string, params: QueryParams = {}): Promise<T> {
  const apiKey = getApiKey();
  const searchParams = new URLSearchParams();
  searchParams.set('api_key', apiKey);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      searchParams.set(key, String(value));
    }
  }

  const response = await fetch(`${TMDB_BASE_URL}${path}?${searchParams.toString()}`);
  if (!response.ok) {
    const details = await response.text();
    throw new Error(`TMDB request failed (${response.status}): ${details}`);
  }

  return (await response.json()) as T;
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

export async function getShowDetails(showId: number): Promise<TmdbShowDetails> {
  const data = await request<TmdbShowDetailsRaw>(`/tv/${showId}`);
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
  seasonNumber: number
): Promise<TmdbSeasonDetails> {
  const data = await request<TmdbSeasonDetailsRaw>(`/tv/${showId}/season/${seasonNumber}`);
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
  episodeNumber: number
): Promise<TmdbEpisodeDetails> {
  const data = await request<TmdbEpisodeRaw>(
    `/tv/${showId}/season/${seasonNumber}/episode/${episodeNumber}`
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
