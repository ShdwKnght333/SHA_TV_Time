import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase env vars are missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.'
  );
}

export const supabase = createClient(
  supabaseUrl ?? 'https://example.supabase.co',
  supabaseAnonKey ?? 'public-anon-key-placeholder'
);

export const LOCAL_SINGLE_USER_ID = '00000000-0000-0000-0000-000000000001';
const tmdbRatingSyncUserId =
  process.env.EXPO_PUBLIC_TMDB_RATING_SYNC_USER_ID?.trim() || LOCAL_SINGLE_USER_ID;

export function shouldSyncTmdbRatingsForUser(userId: string): boolean {
  return userId === tmdbRatingSyncUserId;
}
