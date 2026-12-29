/** IndexedDB cache of downloaded terrain, so replanning needs no new download. */

export type TerrainRasters = {
  elevations: Float32Array<ArrayBuffer>;
  /** NVE hazard image, RGBA. */
  rgba: Uint8Array<ArrayBuffer>;
};

type Entry = TerrainRasters & { savedAt: number };

const DB_NAME = "fjelllift-route-terrain";
const STORE = "rasters";
/** One entry can reach 20 MB. */
const MAX_ENTRIES = 8;
/** Refetch after this long, so corrected source data arrives. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const open = indexedDB.open(DB_NAME, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore(STORE).createIndex("savedAt", "savedAt");
  };
  const db = await request(open);
  return db.transaction(STORE, mode).objectStore(STORE);
}

/** Null on a miss, and also when storage is unavailable. */
export async function getCachedTerrain(key: string): Promise<TerrainRasters | null> {
  try {
    const entry = await request<Entry | undefined>((await openStore("readonly")).get(key));
    return entry && Date.now() - entry.savedAt < MAX_AGE_MS ? entry : null;
  } catch {
    return null;
  }
}

export async function setCachedTerrain(key: string, rasters: TerrainRasters): Promise<void> {
  try {
    const store = await openStore("readwrite");
    await request(store.put({ ...rasters, savedAt: Date.now() } satisfies Entry, key));
    const oldestFirst = await request(store.index("savedAt").getAllKeys());
    const excess = Math.max(0, oldestFirst.length - MAX_ENTRIES);
    for (const old of oldestFirst.slice(0, excess)) await request(store.delete(old));
  } catch {
    /* A full or blocked store only costs a new download. */
  }
}
