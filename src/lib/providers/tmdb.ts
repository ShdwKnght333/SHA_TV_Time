const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

function getApiKey() {
  const apiKey = process.env.EXPO_PUBLIC_TMDB_API_KEY;
  if (!apiKey) {
    throw new Error('Missing EXPO_PUBLIC_TMDB_API_KEY in environment.');
  }
  return apiKey;
}

async function request<T>(path: string): Promise<T> {
  const apiKey = getApiKey();
  const response = await fetch(`${TMDB_BASE_URL}${path}${path.includes('?') ? '&' : '?'}api_key=${apiKey}`);
  if (!response.ok) {
    throw new Error(`TMDB request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export interface TmdbShowSearchResult {
  id: number;
  name: string;
  popularity: number;
  first_air_date?: string;
}

export interface TmdbTrendingResult {
  page: number;
  results: Array<{ id: number; name: string; popularity: number }>;
}

export async function searchShows(query: string) {
  return request<{ results: TmdbShowSearchResult[] }>(
    `/search/tv?query=${encodeURIComponent(query)}`
  );
}

export async function getTrendingShows() {
  return request<TmdbTrendingResult>('/trending/tv/week');
}
