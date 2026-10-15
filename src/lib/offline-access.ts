// Offline access snapshot (É7, PWA): the inputs of the access decision
// (roles, verification, account status) from the last time the server
// answered, so a signed-in doctor can still open the app without network.
// No medical data here; erased on sign-out with the encrypted cache.

export type AccessSnapshot = {
  userId: string;
  roles: string[];
  mustChangePassword: boolean;
  verificationStatus: string | null;
  accountStatus: string | null;
  savedAt: number;
};

export const ACCESS_SNAPSHOT_KEY = "medilink-offline-access";
/** Same lifetime as the encrypted cache. */
export const ACCESS_SNAPSHOT_MAX_AGE = 1000 * 60 * 60 * 24;

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const storage = (): KV | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function readAccessSnapshot(
  userId: string,
  now = Date.now(),
  kv: KV | null = storage(),
): AccessSnapshot | null {
  try {
    const raw = kv?.getItem(ACCESS_SNAPSHOT_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as AccessSnapshot;
    if (snap.userId !== userId || now - snap.savedAt > ACCESS_SNAPSHOT_MAX_AGE) return null;
    return snap;
  } catch {
    return null;
  }
}

export function saveAccessSnapshot(
  userId: string,
  patch: Partial<Omit<AccessSnapshot, "userId" | "savedAt">>,
  now = Date.now(),
  kv: KV | null = storage(),
): void {
  try {
    const prev = readAccessSnapshot(userId, now, kv);
    const next: AccessSnapshot = {
      userId,
      roles: [],
      mustChangePassword: false,
      verificationStatus: null,
      accountStatus: null,
      ...prev,
      ...patch,
      savedAt: now,
    };
    kv?.setItem(ACCESS_SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // storage full or unavailable: offline access simply won't be possible
  }
}

export function clearAccessSnapshot(kv: KV | null = storage()): void {
  try {
    kv?.removeItem(ACCESS_SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}

/**
 * Session kept by Supabase in localStorage. Used only while offline, when an
 * expired access token cannot be refreshed: Supabase then reports no session
 * without signing out, and refreshes it as soon as the network is back.
 */
export function readStoredSession<S = { user: { id: string } }>(
  kv: Storage | null = null,
): S | null {
  try {
    const store = kv ?? (typeof localStorage === "undefined" ? null : localStorage);
    if (!store) return null;
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const parsed = JSON.parse(store.getItem(k) ?? "null") as { user?: { id?: string } } | null;
      if (parsed?.user?.id) return parsed as S;
    }
  } catch {
    // unreadable
  }
  return null;
}

export const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;
