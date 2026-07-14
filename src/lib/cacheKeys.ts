export const TRACKED_SHOWS_CACHE_KEY = 'tracked_shows_v1';
export const TMDB_GUEST_SESSION_CACHE_KEY = 'tmdb_guest_session_v1';

export function getTmdbGuestSessionCacheKeyForUser(userId: string): string {
  return `${TMDB_GUEST_SESSION_CACHE_KEY}:${userId}`;
}
