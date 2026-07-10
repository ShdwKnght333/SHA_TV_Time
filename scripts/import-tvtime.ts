#!/usr/bin/env ts-node
/**
 * TVTime GDPR export importer.
 * Reads CSVs from gdpr-data/, enriches shows with TMDB metadata, then imports
 * tracked shows, episode watch history, rewatch counts, and episode ratings.
 *
 * Usage:
 *   npx ts-node scripts/import-tvtime.ts
 *
 * Requirements:
 *   - .env with EXPO_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *     and EXPO_PUBLIC_TMDB_API_KEY
 *   - Run supabase/migrations/0001_init.sql + 0002_import_helpers.sql first
 *   - gdpr-data/ folder at project root
 */

import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  '';
const TMDB_API_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY ?? '';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p/w500';
const GDPR_DIR = path.resolve(__dirname, '../gdpr-data');
const LOCAL_USER_ID = '00000000-0000-0000-0000-000000000001';
const BATCH_SIZE = 200;
const TMDB_DELAY_MS = 120; // ~8 req/s, well within TMDB free tier limit

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('ERROR: Missing Supabase URL or key in .env');
  process.exit(1);
}
if (!TMDB_API_KEY) {
  console.error('ERROR: Missing EXPO_PUBLIC_TMDB_API_KEY in .env');
  process.exit(1);
}

const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// TMDB search
// ---------------------------------------------------------------------------

interface TmdbSearchResult {
  id: number;
  name: string;
  overview?: string;
  poster_path?: string;
  backdrop_path?: string;
  first_air_date?: string;
  popularity?: number;
}

async function searchTmdb(showName: string): Promise<TmdbSearchResult | null> {
  try {
    const url = `${TMDB_BASE}/search/tv?query=${encodeURIComponent(showName)}&api_key=${TMDB_API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as { results: TmdbSearchResult[] };
    return data.results?.[0] ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

async function readCsv(filename: string): Promise<Record<string, string>[]> {
  const filePath = path.join(GDPR_DIR, filename);
  if (!fs.existsSync(filePath)) {
    console.warn(`  [skip] ${filename} not found`);
    return [];
  }

  const rows: Record<string, string>[] = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });

  let headers: string[] = [];
  let isFirst = true;

  for await (const rawLine of rl) {
    const line = rawLine.trim();
    if (!line) continue;
    const cols = parseCsvLine(line);
    if (isFirst) {
      headers = cols;
      isFirst = false;
      continue;
    }
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h.trim()] = (cols[i] ?? '').trim();
    });
    rows.push(row);
  }

  return rows;
}

/** Minimal CSV line parser handling double-quoted fields. */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}

// ---------------------------------------------------------------------------
// Batch upsert helper
// ---------------------------------------------------------------------------

async function batchUpsert(
  table: string,
  rows: object[],
  onConflict?: string
): Promise<void> {
  if (rows.length === 0) return;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from(table).upsert(batch as any[], {
      onConflict,
      ignoreDuplicates: false,
    });
    if (error) {
      console.error(`  [error] upsert into ${table} batch ${i / BATCH_SIZE}:`, error.message);
    } else {
      process.stdout.write(`\r  ${table}: ${Math.min(i + BATCH_SIZE, rows.length)} / ${rows.length}`);
    }
  }
  console.log();
}

function dedupeByKeys<T extends Record<string, any>>(rows: T[], keys: string[]): T[] {
  const seen = new Map<string, T>();
  for (const row of rows) {
    const sig = keys.map((k) => String(row[k] ?? '')).join('||');
    seen.set(sig, row);
  }
  return Array.from(seen.values());
}

// ---------------------------------------------------------------------------
// Step 1: Import shows, enriched with TMDB IDs
// ---------------------------------------------------------------------------

async function importShows(): Promise<Map<string, number>> {
  console.log('\n[1/4] Importing shows from followed_tv_show.csv + TMDB enrichment...');
  const rows = await readCsv('followed_tv_show.csv');
  const total = rows.length;

  const showRows: object[] = [];
  // tvtime_show_id → tmdb result, used when building the showIdMap below
  const tmdbByTvtimeId = new Map<string, TmdbSearchResult>();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    process.stdout.write(`\r  TMDB search: ${i + 1} / ${total} — "${r.tv_show_name}"`);

    const tmdb = await searchTmdb(r.tv_show_name);
    await sleep(TMDB_DELAY_MS);

    if (tmdb) {
      tmdbByTvtimeId.set(r.tv_show_id, tmdb);
      showRows.push({
        source: 'tmdb',
        external_id: String(tmdb.id),
        title: tmdb.name || r.tv_show_name,
        overview: tmdb.overview ?? null,
        poster_url: tmdb.poster_path ? `${TMDB_IMG_BASE}${tmdb.poster_path}` : null,
        backdrop_url: tmdb.backdrop_path ? `${TMDB_IMG_BASE}${tmdb.backdrop_path}` : null,
        first_air_date: tmdb.first_air_date || null,
        popularity: tmdb.popularity ?? null,
        status: 'unknown', // enriched further during daily TMDB sync
        metadata: { tvtime_id: r.tv_show_id },
      });
    } else {
      // Fallback: store with tvtime source so daily sync can try to re-match later
      showRows.push({
        source: 'tvtime',
        external_id: r.tv_show_id,
        title: r.tv_show_name,
        status: 'unknown',
        metadata: { tvtime_id: r.tv_show_id },
      });
    }
  }
  console.log();

  const tmdbHits = showRows.filter((s: any) => s.source === 'tmdb').length;
  console.log(`  TMDB matched: ${tmdbHits}  |  tvtime fallback: ${showRows.length - tmdbHits}`);

  const uniqueShowRows = dedupeByKeys(showRows as Record<string, any>[], [
    'source',
    'external_id',
  ]);
  await batchUpsert('shows', uniqueShowRows, 'source,external_id');

  // Fetch back all show DB ids — use metadata.tvtime_id to build the map
  const { data: inserted } = await supabase
    .from('shows')
    .select('id, source, external_id, metadata');

  const showIdMap = new Map<string, number>(); // tvtime_show_id → DB id
  for (const s of (inserted ?? []) as any[]) {
    const tvtimeId = s.metadata?.tvtime_id ?? (s.source === 'tvtime' ? s.external_id : null);
    if (tvtimeId) showIdMap.set(String(tvtimeId), s.id);
  }

  // Insert user_tracked_shows
  const trackedRows = rows
    .map((r) => {
      const showId = showIdMap.get(r.tv_show_id);
      if (!showId) return null;
      let trackingStatus = 'watching';
      if (r.archived === '1') trackingStatus = 'archived';
      else if (r.active === '0') trackingStatus = 'paused';
      return {
        user_id: LOCAL_USER_ID,
        show_id: showId,
        tracked_since: r.created_at || new Date().toISOString(),
        tracking_status: trackingStatus,
      };
    })
    .filter(Boolean) as Record<string, any>[];

  const uniqueTrackedRows = dedupeByKeys(trackedRows, ['user_id', 'show_id']);

  await batchUpsert('user_tracked_shows', uniqueTrackedRows as object[], 'user_id,show_id');
  console.log(`  Done. ${total} shows tracked.`);
  return showIdMap;
}

// ---------------------------------------------------------------------------
// Step 2: Import episode watch history
// ---------------------------------------------------------------------------

async function importEpisodes(showIdMap: Map<string, number>): Promise<void> {
  console.log('\n[2/4] Importing episode history from tracking-prod-records-v2.csv...');
  const rows = await readCsv('tracking-prod-records-v2.csv');

  // Deduplicate by episode_id (TVTime internal). Keep the most recent watched entry.
  const byEpisodeId = new Map<string, Record<string, string>>();
  for (const row of rows) {
    const epId = row.episode_id;
    const seasonNum = parseInt(row.season_number);
    const episodeNum = parseInt(row.episode_number);
    if (!epId || isNaN(seasonNum) || isNaN(episodeNum)) continue;
    const existing = byEpisodeId.get(epId);
    if (!existing || row.created_at > existing.created_at) {
      byEpisodeId.set(epId, row);
    }
  }

  console.log(`  ${byEpisodeId.size} unique episodes after dedup.`);

  // Map tv_show_id → showId in DB.
  // tracking-prod-records-v2 has s_id = TVTime show id (same as followed_tv_show.tv_show_id)
  const episodeInserts: Record<string, any>[] = [];
  const progressInserts: object[] = [];

  for (const row of byEpisodeId.values()) {
    const showId = showIdMap.get(row.s_id);
    if (!showId) continue; // show not in tracking list, skip

    const seasonNum = parseInt(row.season_number);
    const episodeNum = parseInt(row.episode_number);

    episodeInserts.push({
      show_id: showId,
      season_number: seasonNum,
      episode_number: episodeNum,
      title: `S${String(seasonNum).padStart(2, '0')}E${String(episodeNum).padStart(2, '0')}`,
      external_id: row.episode_id,
    });
  }

  const uniqueEpisodeInserts = dedupeByKeys(episodeInserts, ['external_id']);

  // Preload existing episodes by external_id so reruns don't hit unique index errors.
  const existingByExternalId = new Map<string, number>();
  const uniqueExternalIds = uniqueEpisodeInserts
    .map((row) => String(row.external_id || ''))
    .filter((v) => !!v);
  for (let i = 0; i < uniqueExternalIds.length; i += 500) {
    const chunk = uniqueExternalIds.slice(i, i + 500);
    const { data } = await supabase
      .from('episodes')
      .select('id, external_id')
      .in('external_id', chunk);
    for (const ep of (data ?? []) as { id: number; external_id: string }[]) {
      if (ep.external_id) existingByExternalId.set(String(ep.external_id), ep.id);
    }
  }

  const missingEpisodeInserts = uniqueEpisodeInserts.filter(
    (row) => !existingByExternalId.has(String(row.external_id || ''))
  );
  const insertableEpisodeInserts = dedupeByKeys(missingEpisodeInserts, [
    'show_id',
    'season_number',
    'episode_number',
  ]);

  await batchUpsert('episodes', insertableEpisodeInserts, 'show_id,season_number,episode_number');

  // Fetch back episode IDs by canonical key (show_id + season + episode)
  const showIds = Array.from(
    new Set(uniqueEpisodeInserts.map((row) => Number(row.show_id)).filter((n) => !isNaN(n)))
  );
  const dbEpisodeMap = new Map<string, number>();

  for (let i = 0; i < showIds.length; i += 200) {
    const chunk = showIds.slice(i, i + 200);
    const { data } = await supabase
      .from('episodes')
      .select('id, show_id, season_number, episode_number')
      .in('show_id', chunk);
    if (data) {
      for (const ep of data as {
        id: number;
        show_id: number;
        season_number: number;
        episode_number: number;
      }[]) {
        const key = `${ep.show_id}||${ep.season_number}||${ep.episode_number}`;
        dbEpisodeMap.set(key, ep.id);
      }
    }
    process.stdout.write(`\r  fetching episode IDs: ${Math.min(i + 200, showIds.length)} / ${showIds.length}`);
  }
  console.log();

  // Build progress rows
  for (const row of byEpisodeId.values()) {
    const showId = showIdMap.get(row.s_id);
    if (!showId) continue;
    const seasonNum = parseInt(row.season_number);
    const episodeNum = parseInt(row.episode_number);
    if (isNaN(seasonNum) || isNaN(episodeNum)) continue;

    const key = `${showId}||${seasonNum}||${episodeNum}`;
    const epDbId =
      existingByExternalId.get(String(row.episode_id || '')) ?? dbEpisodeMap.get(key);
    if (!epDbId) continue;
    progressInserts.push({
      user_id: LOCAL_USER_ID,
      episode_id: epDbId,
      watched: true,
      watched_at: row.created_at || null,
      rewatch_count: parseInt(row.rewatch_count) || 0,
    });
  }

  const uniqueProgressInserts = dedupeByKeys(progressInserts as Record<string, any>[], [
    'user_id',
    'episode_id',
  ]);

  await batchUpsert('user_episode_progress', uniqueProgressInserts, 'user_id,episode_id');
  console.log(`  Done. ${uniqueProgressInserts.length} episode progress records imported.`);
}

// ---------------------------------------------------------------------------
// Step 3: Patch rewatch counts from rewatched_episode.csv
// ---------------------------------------------------------------------------

async function patchRewatches(): Promise<void> {
  console.log('\n[3/4] Patching rewatch counts from rewatched_episode.csv...');
  const rows = await readCsv('rewatched_episode.csv');
  if (rows.length === 0) return;

  // Group by episode_id → max rewatch count
  const rewatchMap = new Map<string, number>();
  for (const row of rows) {
    const epId = row.episode_id;
    const cpt = parseInt(row.cpt) || 1;
    rewatchMap.set(epId, Math.max(rewatchMap.get(epId) ?? 0, cpt));
  }

  // Fetch episodes that match these external_ids
  const externalIds = [...rewatchMap.keys()];
  const dbEpisodeMap = new Map<string, number>();

  for (let i = 0; i < externalIds.length; i += 500) {
    const chunk = externalIds.slice(i, i + 500);
    const { data } = await supabase
      .from('episodes')
      .select('id, external_id')
      .in('external_id', chunk);
    if (data) {
      for (const ep of data as { id: number; external_id: string }[]) {
        dbEpisodeMap.set(ep.external_id, ep.id);
      }
    }
  }

  let patched = 0;
  for (const [extId, count] of rewatchMap.entries()) {
    const epDbId = dbEpisodeMap.get(extId);
    if (!epDbId) continue;
    const { error } = await supabase
      .from('user_episode_progress')
      .update({ rewatch_count: count })
      .eq('user_id', LOCAL_USER_ID)
      .eq('episode_id', epDbId);
    if (!error) patched++;
  }

  console.log(`  Done. ${patched} rewatch counts updated.`);
}

// ---------------------------------------------------------------------------
// Step 4: Import episode ratings
// ---------------------------------------------------------------------------

async function importRatings(): Promise<void> {
  console.log('\n[4/4] Importing ratings from ratings-3-prod-episode_votes.csv...');
  // ratings-3 has 1,795 rows; ratings-v2 only has 20 — combine and dedupe by episode_id
  const rows3 = await readCsv('ratings-3-prod-episode_votes.csv');
  const rowsV2 = await readCsv('ratings-v2-prod-votes.csv');
  const allRatings = [...rows3, ...rowsV2];
  if (allRatings.length === 0) { console.log('  Skipped (empty).'); return; }

  // vote_key format: "{episode_id}-{user_id}-{vote_value}" — last segment is the raw TVTime reaction ID
  const ratingMap = new Map<string, number>();
  for (const row of allRatings) {
    const epId = row.episode_id;
    if (!epId) continue;
    const parts = (row.vote_key ?? '').split('-');
    const voteValue = parseInt(parts[parts.length - 1]);
    if (!isNaN(voteValue)) ratingMap.set(epId, voteValue);
  }
  console.log(`  ${ratingMap.size} unique episode ratings found.`);

  // Fetch DB episode IDs by external_id
  const externalIds = [...ratingMap.keys()];
  const dbEpisodeMap = new Map<string, number>();
  for (let i = 0; i < externalIds.length; i += 500) {
    const chunk = externalIds.slice(i, i + 500);
    const { data } = await supabase
      .from('episodes')
      .select('id, external_id')
      .in('external_id', chunk);
    for (const ep of (data ?? []) as any[]) dbEpisodeMap.set(ep.external_id, ep.id);
  }

  let rated = 0;
  for (const [extId, voteValue] of ratingMap.entries()) {
    const epDbId = dbEpisodeMap.get(extId);
    if (!epDbId) continue;
    const { error } = await supabase
      .from('user_episode_progress')
      .upsert(
        { user_id: LOCAL_USER_ID, episode_id: epDbId, watched: true, rating: voteValue },
        { onConflict: 'user_id,episode_id' }
      );
    if (!error) rated++;
  }
  console.log(`  Done. ${rated} ratings imported (raw TVTime reaction IDs — mapped to labels in Phase 2).`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('TVTime GDPR Import');
  console.log('==================');
  console.log(`Supabase: ${SUPABASE_URL}`);
  console.log(`TMDB:     api key present = ${!!TMDB_API_KEY}`);
  console.log(`GDPR dir: ${GDPR_DIR}\n`);

  if (!fs.existsSync(GDPR_DIR)) {
    console.error(`[error] gdpr-data folder not found at: ${GDPR_DIR}`);
    process.exit(1);
  }

  const showIdMap = await importShows();
  await importEpisodes(showIdMap);
  await patchRewatches();
  await importRatings();

  console.log('\nImport complete.');
}

main().catch((err) => {
  console.error('\nFatal error:', err);
  process.exit(1);
});
