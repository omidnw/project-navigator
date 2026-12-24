// Portable JSON sync snapshot format and server-side entry application.

export interface SyncStoreEntry {
  /** Server timestamp (milliseconds) when the entry was stored. */
  updatedAt: number;
  /** Device that wrote the entry. */
  device: string;
  /** Portable store value. */
  value: unknown;
}

export interface SyncSnapshot {
  version: 1;
  revision: number;
  stores: Record<string, SyncStoreEntry>;
}

/** Local per-device baseline of the last synced portable snapshot. */
export interface SyncMeta {
  revision: number;
  entries: Record<string, SyncStoreEntry>;
}

export type SyncPhase = "off" | "syncing" | "ok" | "error";

export interface SyncStatus {
  phase: SyncPhase;
  message: string;
  at?: number;
  revision?: number;
}

/** A connected server that offers Project sidebar sync data. */
export interface SyncOffer {
  serverKey: string;
  serverName: string;
  revision: number;
}

export function emptySnapshot(): SyncSnapshot {
  return { version: 1, revision: 0, stores: {} };
}

/** Returns a detached plain-JSON copy of a value. */
export function plainJson(value: unknown): unknown {
  if (value === undefined) return null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}

function snapshotSource(raw: unknown): any {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const value = raw as any;
  if (value.stores && typeof value.stores === "object" && !Array.isArray(value.stores)) return value;
  if (value.output && typeof value.output === "object") return snapshotSource(value.output);
  if (value.snapshot && typeof value.snapshot === "object") return snapshotSource(value.snapshot);
  if (value.data && typeof value.data === "object") return snapshotSource(value.data);
  return value;
}

/** Coerces unknown/partial data into a valid snapshot. */
export function normalizeSnapshot(raw: unknown): SyncSnapshot {
  const source = snapshotSource(raw);
  const rawStores = source.stores && typeof source.stores === "object" && !Array.isArray(source.stores) ? source.stores : {};
  const stores: Record<string, SyncStoreEntry> = {};
  for (const name of Object.keys(rawStores)) {
    if (!name) continue;
    const entry = rawStores[name];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const updatedAt = Number((entry as any).updatedAt);
    const device = typeof (entry as any).device === "string" ? (entry as any).device : "";
    stores[name] = {
      updatedAt: Number.isFinite(updatedAt) && updatedAt >= 0 ? updatedAt : 0,
      device,
      value: plainJson((entry as any).value),
    };
  }
  const revision = Number(source.revision);
  return {
    version: 1,
    revision: Number.isFinite(revision) && revision >= 0 ? Math.floor(revision) : 0,
    stores,
  };
}

/** Stores client-resolved portable store values, stamping server time and bumping revision. */
export function applySyncEntries(
  current: SyncSnapshot,
  device: string,
  entries: unknown,
  now = Date.now(),
): SyncSnapshot {
  const base = normalizeSnapshot(current);
  const input = entries && typeof entries === "object" && !Array.isArray(entries) ? (entries as Record<string, unknown>) : {};
  const names = Object.keys(input);
  if (names.length === 0) return base;
  const stores = { ...base.stores };
  for (const name of names) {
    if (!name) continue;
    stores[name] = { updatedAt: now, device: device || "unknown", value: plainJson(input[name]) };
  }
  return { version: 1, revision: base.revision + 1, stores };
}

/** Coerces the local sync baseline store into a valid meta record. */
export function normalizeSyncMeta(raw: unknown): SyncMeta {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as any) : {};
  const snapshot = normalizeSnapshot({ revision: source.revision, stores: source.entries || source.stores || {} });
  return { revision: snapshot.revision, entries: snapshot.stores };
}

/** Deterministic JSON text with sorted object keys, for value comparison. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const text = JSON.stringify(value);
    return text === undefined ? "null" : text;
  }
  if (Array.isArray(value)) return "[" + value.map((item) => stableStringify(item)).join(",") + "]";
  const source = value as Record<string, unknown>;
  const keys = Object.keys(source).sort();
  return "{" + keys.map((key) => JSON.stringify(key) + ":" + stableStringify(source[key])).join(",") + "}";
}

/** Structural equality for plain JSON values. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b);
}
