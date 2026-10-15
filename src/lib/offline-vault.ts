// Encrypted offline cache (É7, PWA): the react-query cache — which holds the
// records a doctor last opened — is kept on the device encrypted with
// AES-GCM. The key is generated in the browser, stored non-extractable in
// IndexedDB, bound to the signed-in user (additional authenticated data) and
// destroyed with the cache on sign-out, so nothing stays readable afterwards.
import type { PersistedClient, Persister } from "@tanstack/query-persist-client-core";

export type VaultStore = {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
};

export type VaultRecord = { owner: string; iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer };

/** Plain-text cache written by earlier versions; removed at start-up. */
export const LEGACY_CACHE_KEY = "medilink-query-cache";
/** Most recent queries kept on the device ("derniers dossiers consultés"). */
export const MAX_OFFLINE_QUERIES = 60;

const KEY_ID = "key";
const CACHE_ID = "cache";

const enc = new TextEncoder();
const dec = new TextDecoder();

export async function generateVaultKey(subtle: SubtleCrypto = crypto.subtle): Promise<CryptoKey> {
  return subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function encryptJson(
  key: CryptoKey,
  value: unknown,
  owner: string,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<VaultRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(owner) },
    key,
    enc.encode(JSON.stringify(value)),
  );
  return { owner, iv, data };
}

/** Throws when the record was altered or belongs to another user. */
export async function decryptJson<T>(
  key: CryptoKey,
  record: VaultRecord,
  owner: string,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<T> {
  const plain = await subtle.decrypt(
    { name: "AES-GCM", iv: record.iv, additionalData: enc.encode(owner) },
    key,
    record.data,
  );
  return JSON.parse(dec.decode(plain)) as T;
}

/** Keeps only the most recently updated queries, to bound what stays on the device. */
export function trimClient(client: PersistedClient, max = MAX_OFFLINE_QUERIES): PersistedClient {
  const queries = [...client.clientState.queries]
    .sort((a, b) => (b.state.dataUpdatedAt ?? 0) - (a.state.dataUpdatedAt ?? 0))
    .slice(0, max);
  return { ...client, clientState: { ...client.clientState, queries } };
}

export function createEncryptedPersister(opts: {
  store: VaultStore;
  /** Signed-in user id, or null: nothing is saved or restored without one. */
  getOwner: () => Promise<string | null>;
  throttleMs?: number;
  maxQueries?: number;
}): Persister {
  const { store, getOwner, throttleMs = 1000, maxQueries = MAX_OFFLINE_QUERIES } = opts;

  const getKey = async () => {
    const existing = await store.get<CryptoKey>(KEY_ID);
    if (existing) return existing;
    const key = await generateVaultKey();
    await store.set(KEY_ID, key);
    return key;
  };

  const save = async (client: PersistedClient) => {
    const owner = await getOwner();
    if (!owner) return;
    const record = await encryptJson(await getKey(), trimClient(client, maxQueries), owner);
    // Signed out while encrypting: do not write anything back.
    if ((await getOwner()) !== owner) return;
    await store.set(CACHE_ID, record);
  };

  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: PersistedClient | null = null;

  return {
    persistClient: async (client) => {
      if (throttleMs <= 0) return save(client);
      latest = client;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const next = latest;
        latest = null;
        if (next) save(next).catch(() => {});
      }, throttleMs);
    },
    restoreClient: async () => {
      const record = await store.get<VaultRecord>(CACHE_ID);
      if (!record) return undefined;
      const owner = await getOwner();
      // No session yet: keep the cache (sign-out already wipes it).
      if (!owner) return undefined;
      const key = await store.get<CryptoKey>(KEY_ID);
      if (!key || record.owner !== owner) {
        await store.clear();
        return undefined;
      }
      try {
        return await decryptJson<PersistedClient>(key, record, owner);
      } catch {
        await store.clear();
        return undefined;
      }
    },
    removeClient: () => store.delete(CACHE_ID),
  };
}

/** IndexedDB-backed store (browser only). CryptoKey objects are stored as-is. */
export function idbVaultStore(dbName = "medilink-vault"): VaultStore {
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("kv");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest) => {
    const db = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction("kv", mode).objectStore("kv"));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  };
  return {
    get: (key) => run("readonly", (s) => s.get(key)),
    set: (key, value) => run("readwrite", (s) => s.put(value, key)),
    delete: (key) => run("readwrite", (s) => s.delete(key)),
    clear: () => run("readwrite", (s) => s.clear()),
  };
}

/**
 * Erases everything kept for offline use: encrypted cache and its key, the
 * legacy plain-text cache, and the service worker's page cache.
 */
export async function wipeOfflineData(store: VaultStore = idbVaultStore()): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_CACHE_KEY);
  } catch {
    // storage unavailable
  }
  try {
    await store.clear();
  } catch {
    // IndexedDB unavailable: nothing was stored
  }
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "medilink:wipe" });
  } catch {
    // no service worker
  }
}
