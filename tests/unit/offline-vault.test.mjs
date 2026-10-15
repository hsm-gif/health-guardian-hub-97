// Encrypted offline cache and access snapshot (É7, PWA).
import { loadTs, check, done } from "./load-ts.mjs";

const { encryptJson, decryptJson, generateVaultKey, trimClient, createEncryptedPersister } =
  await loadTs("src/lib/offline-vault.ts");
const { readAccessSnapshot, saveAccessSnapshot, clearAccessSnapshot, readStoredSession } =
  await loadTs("src/lib/offline-access.ts");

const memoryStore = () => {
  const m = new Map();
  return {
    m,
    get: async (k) => m.get(k),
    set: async (k, v) => void m.set(k, v),
    delete: async (k) => void m.delete(k),
    clear: async () => m.clear(),
  };
};

const client = (n) => ({
  timestamp: 1,
  buster: "",
  clientState: {
    mutations: [],
    queries: Array.from({ length: n }, (_, i) => ({
      queryKey: ["record", i],
      queryHash: `q${i}`,
      state: {
        status: "success",
        data: { patient: `Patient ${i}`, diagnosis: "HTA" },
        dataUpdatedAt: i,
      },
    })),
  },
});

// Encryption
const key = await generateVaultKey();
const rec = await encryptJson(key, { diagnosis: "HTA" }, "user-a");
const bytes = new TextDecoder().decode(new Uint8Array(rec.data));
check("ciphertext does not contain the plain text", !bytes.includes("HTA"));
check("decrypts for the same user", (await decryptJson(key, rec, "user-a")).diagnosis === "HTA");
let refused = false;
try {
  await decryptJson(key, rec, "user-b");
} catch {
  refused = true;
}
check("refuses to decrypt for another user", refused);
let tamperRefused = false;
try {
  const data = new Uint8Array(rec.data.slice(0));
  data[0] ^= 1;
  await decryptJson(key, { ...rec, data: data.buffer }, "user-a");
} catch {
  tamperRefused = true;
}
check("refuses an altered record", tamperRefused);
let exportRefused = false;
try {
  await crypto.subtle.exportKey("raw", key);
} catch {
  exportRefused = true;
}
check("key is not extractable", exportRefused);

// Trimming
const trimmed = trimClient(client(100), 10);
check(
  "keeps only the most recent queries",
  trimmed.clientState.queries.length === 10 &&
    trimmed.clientState.queries[0].state.dataUpdatedAt === 99,
);

// Persister
let owner = "user-a";
const store = memoryStore();
const p = createEncryptedPersister({
  store,
  getOwner: async () => owner,
  throttleMs: 0,
  maxQueries: 5,
});
await p.persistClient(client(8));
check("cache stored encrypted", store.m.get("cache") && !("clientState" in store.m.get("cache")));
const restored = await p.restoreClient();
check("restored for the owner", restored?.clientState.queries.length === 5);

owner = "user-b";
check("not restored for another user", (await p.restoreClient()) === undefined);
check("and the other user's data is erased", store.m.size === 0);

owner = "user-a";
await p.persistClient(client(3));
owner = null;
await p.persistClient(client(4));
check(
  "nothing saved without a session",
  (await p.restoreClient()) === undefined && store.m.has("cache"),
);
owner = "user-a";
check(
  "still readable once the session is back",
  (await p.restoreClient())?.clientState.queries.length === 3,
);
await p.removeClient();
check("removeClient drops the cache", !store.m.has("cache"));

// Access snapshot
const kv = (() => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
  };
})();
saveAccessSnapshot("u1", { roles: ["doctor"] }, 1000, kv);
saveAccessSnapshot("u1", { verificationStatus: "verified" }, 2000, kv);
const snap = readAccessSnapshot("u1", 3000, kv);
check(
  "snapshot merges successive answers",
  snap?.roles[0] === "doctor" && snap.verificationStatus === "verified",
);
check("snapshot is per user", readAccessSnapshot("u2", 3000, kv) === null);
check(
  "snapshot expires after 24 h",
  readAccessSnapshot("u1", 2000 + 24 * 3600 * 1000 + 1, kv) === null,
);
clearAccessSnapshot(kv);
check("snapshot cleared", readAccessSnapshot("u1", 3000, kv) === null);

kv.setItem("sb-abc-auth-token", JSON.stringify({ access_token: "x", user: { id: "u9" } }));
check("stored Supabase session found", readStoredSession(kv)?.user.id === "u9");

done();
