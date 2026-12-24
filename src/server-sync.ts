// Server-side JSON snapshot storage and RPC handlers for cross-device plugin state sync.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { applySyncEntries, emptySnapshot, normalizeSnapshot } from "./sync-state";
import type { SyncSnapshot } from "./sync-state";

export const SYNC_FILE_NAME = "project-sidebar-sync.json";

/** Location of the shared snapshot JSON file on the OpenCode server machine. */
export function syncFilePath(
  env: Record<string, string | undefined> = process.env,
  home: string = os.homedir(),
): string {
  const configured = typeof env.OPENCODE_CONFIG_DIR === "string" ? env.OPENCODE_CONFIG_DIR.trim() : "";
  const base = configured || path.join(home, ".config", "opencode");
  return path.join(base, SYNC_FILE_NAME);
}

export interface SyncFileStore {
  read(): Promise<SyncSnapshot>;
  put(device: string, entries: Record<string, unknown>, now?: number): Promise<SyncSnapshot>;
}

/** Durable JSON file snapshot store with serialized, atomic writes. */
export function createSyncFileStore(file: string): SyncFileStore {
  let queue: Promise<unknown> = Promise.resolve();
  const read = async (): Promise<SyncSnapshot> => {
    try {
      const text = await readFile(file, "utf8");
      return normalizeSnapshot(JSON.parse(text));
    } catch {
      return emptySnapshot();
    }
  };
  const put = (device: string, entries: Record<string, unknown>, now = Date.now()): Promise<SyncSnapshot> => {
    const run = async (): Promise<SyncSnapshot> => {
      const current = await read();
      const next = applySyncEntries(current, device, entries, now);
      await mkdir(path.dirname(file), { recursive: true });
      const temp = file + "." + process.pid + ".tmp";
      await writeFile(temp, JSON.stringify(next, null, 2) + "\n", "utf8");
      await rename(temp, file);
      return next;
    };
    const result = queue.then(run, run);
    queue = result.catch(() => {});
    return result;
  };
  return { read, put };
}

export interface SyncRpcHandlers {
  getState(input?: unknown): Promise<SyncSnapshot>;
  putState(input?: unknown): Promise<SyncSnapshot>;
}

/** RPC method handlers over a sync file store. */
export function createSyncRpcHandlers(store: SyncFileStore): SyncRpcHandlers {
  return {
    async getState(): Promise<SyncSnapshot> {
      return await store.read();
    },
    async putState(input: unknown): Promise<SyncSnapshot> {
      const value =
        input && typeof input === "object" && !Array.isArray(input)
          ? (input as { device?: unknown; entries?: unknown })
          : {};
      const device = typeof value.device === "string" ? value.device : "";
      const entries =
        value.entries && typeof value.entries === "object" && !Array.isArray(value.entries)
          ? (value.entries as Record<string, unknown>)
          : {};
      return await store.put(device, entries);
    },
  };
}
