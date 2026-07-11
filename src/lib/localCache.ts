import { openDatabaseAsync, SQLiteDatabase } from 'expo-sqlite';

let dbPromise: Promise<SQLiteDatabase> | null = null;

interface CacheRow {
  cache_key: string;
  payload_json: string;
  updated_at_ms: number;
}

async function getDatabase(): Promise<SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await openDatabaseAsync('tvtime-local-cache.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS cache_entries (
          cache_key TEXT PRIMARY KEY NOT NULL,
          payload_json TEXT NOT NULL,
          updated_at_ms INTEGER NOT NULL
        );
      `);
      return db;
    })();
  }

  return dbPromise;
}

export async function getCachedValue<T>(key: string): Promise<{ value: T; updatedAtMs: number } | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<CacheRow>(
    'SELECT cache_key, payload_json, updated_at_ms FROM cache_entries WHERE cache_key = ?',
    key
  );

  if (!row) {
    return null;
  }

  return {
    value: JSON.parse(row.payload_json) as T,
    updatedAtMs: row.updated_at_ms,
  };
}

export async function setCachedValue<T>(key: string, value: T): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `
      INSERT INTO cache_entries (cache_key, payload_json, updated_at_ms)
      VALUES (?, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at_ms = excluded.updated_at_ms
    `,
    key,
    JSON.stringify(value),
    Date.now()
  );
}

export async function removeCachedValue(key: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM cache_entries WHERE cache_key = ?', key);
}
