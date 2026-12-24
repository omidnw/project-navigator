// GUI half of cross-device state sync: portable state encoding, baseline diffs, and server RPC.

import {
  jsonEqual,
  normalizeSnapshot,
  normalizeSyncMeta,
  plainJson,
} from "./sync-state";
import type { SyncMeta, SyncOffer, SyncStatus } from "./sync-state";
import { groupSessions } from "./sessions";
import type { HiddenMap, ProjectGroup } from "./sessions";
import { serverDisplay } from "./servers";
import {
  plainObject,
  portableProjectKey,
  sessionKeyOf,
  stringList,
} from "./format";
import type { Services, Stores } from "./state";

type SyncKind = "projectList" | "sessionList" | "hidden" | "collapsed" | "scalar";

interface SyncedStoreSpec {
  name: string;
  key: keyof Stores;
  kind: SyncKind;
}

export const SYNCED_STORES: readonly SyncedStoreSpec[] = [
  { name: "pinned-projects", key: "pinned", kind: "projectList" },
  { name: "expanded-projects", key: "expanded", kind: "projectList" },
  { name: "show-all-projects", key: "showAll", kind: "projectList" },
  { name: "pinned-sessions", key: "pinnedSessions", kind: "sessionList" },
  { name: "muted-sessions", key: "mutedSessions", kind: "sessionList" },
  { name: "hidden-sessions", key: "hidden", kind: "hidden" },
  { name: "collapsed-sections", key: "collapsedSections", kind: "collapsed" },
  { name: "projects-collapsed", key: "projectsCollapsed", kind: "scalar" },
  { name: "sort-mode", key: "sortMode", kind: "scalar" },
  { name: "group-by", key: "groupBy", kind: "scalar" },
  { name: "show-time", key: "showTime", kind: "scalar" },
  { name: "row-actions", key: "rowActions", kind: "scalar" },
  { name: "hide-action", key: "hideAction", kind: "scalar" },
  { name: "placement", key: "placement", kind: "scalar" },
  { name: "opencode-actions", key: "opencodeActions", kind: "scalar" },
  { name: "project-limit", key: "projectLimit", kind: "scalar" },
  { name: "session-limit", key: "sessionLimit", kind: "scalar" },
  { name: "project-drag-handles", key: "projectDragHandles", kind: "scalar" },
  { name: "session-drag-handles", key: "sessionDragHandles", kind: "scalar" },
  { name: "pinned-session-section", key: "pinnedSessionSection", kind: "scalar" },
  { name: "pinned-project-section", key: "pinnedProjectSection", kind: "scalar" },
  { name: "project-status-style", key: "projectStatusStyle", kind: "scalar" },
  { name: "project-list-show-all", key: "projectListShowAll", kind: "scalar" },
  { name: "project-scroll", key: "projectScroll", kind: "scalar" },
  { name: "show-managed-sessions", key: "showManagedSessions", kind: "scalar" },
];

const SYNC_RPC_ID = "project-sidebar";

export interface SyncContext {
  groups: ProjectGroup[];
  sessions: Session[];
  servers: Services["servers"];
}

export function buildSyncContext(services: Services): SyncContext {
  let sessions: Session[] = [];
  try {
    if (services.sessions && typeof services.sessions.List === "function") {
      const listed = services.sessions.List({ server: "*" });
      sessions = Array.isArray(listed) ? listed : [];
    }
  } catch {
    try {
      const listed = services.sessions.List();
      sessions = Array.isArray(listed) ? listed : [];
    } catch {
      sessions = [];
    }
  }
  const top = sessions.filter((session) => session && !session.parentId);
  const groups = groupSessions(top, [], []);
  return { groups, sessions, servers: services.servers };
}

function projectPortableMap(ctx: SyncContext): Map<string, string> {
  const map = new Map<string, string>();
  for (const group of ctx.groups) {
    const portable = typeof group.portableKey === "string" && group.portableKey ? group.portableKey : group.key;
    const keys = [group.key, ...(group.keys || []), portable];
    for (const key of keys) {
      if (key && !map.has(key)) map.set(key, portable);
    }
  }
  return map;
}

function sessionIdOfKey(key: string, ctx: SyncContext): string {
  for (const session of ctx.sessions) {
    if (sessionKeyOf(session) === key) return session.id;
  }
  const at = key.lastIndexOf("::");
  return at >= 0 ? key.slice(at + 2) : key;
}

function uniqueStrings(values: unknown[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (typeof value === "string" && value && !out.includes(value)) out.push(value);
  }
  return out;
}

export function encodeProjectList(keys: string[], ctx: SyncContext): string[] {
  const map = projectPortableMap(ctx);
  const out: string[] = [];
  for (const key of keys) {
    const portable = key.startsWith("dir:") ? key : map.get(key);
    if (portable && !out.includes(portable)) out.push(portable);
  }
  return out;
}

export function decodeProjectList(portable: unknown, localKeys: string[], ctx: SyncContext): string[] {
  const map = projectPortableMap(ctx);
  const out = uniqueStrings(Array.isArray(portable) ? portable : []);
  for (const key of localKeys) {
    if (key.startsWith("dir:")) continue;
    if (map.has(key)) continue;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

export function encodeSessionList(keys: string[], ctx: SyncContext): string[] {
  const out: string[] = [];
  for (const key of keys) {
    const id = sessionIdOfKey(key, ctx);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

export function decodeSessionList(portable: unknown, localKeys: string[], ctx: SyncContext): string[] {
  const out = uniqueStrings(Array.isArray(portable) ? portable : []);
  const incoming = new Set(out);
  for (const key of localKeys) {
    if (!key.includes("::")) continue;
    const id = sessionIdOfKey(key, ctx);
    if (!incoming.has(id) && !out.includes(key)) out.push(key);
  }
  return out;
}

export function encodeHidden(map: HiddenMap, ctx: SyncContext): HiddenMap {
  const out: HiddenMap = {};
  for (const key of Object.keys(map)) {
    const id = sessionIdOfKey(key, ctx);
    if (!id) continue;
    out[id] = plainJson(map[key]) as HiddenMap[string];
  }
  return out;
}

export function decodeHidden(portable: unknown, local: HiddenMap, ctx: SyncContext): HiddenMap {
  const incoming = plainObject(portable);
  const out: HiddenMap = {};
  for (const key of Object.keys(incoming)) {
    const rule = incoming[key];
    if (rule && typeof rule === "object" && !Array.isArray(rule)) out[key] = plainJson(rule) as HiddenMap[string];
  }
  const incomingIds = new Set(Object.keys(out));
  for (const key of Object.keys(local)) {
    if (!key.includes("::")) continue;
    const id = sessionIdOfKey(key, ctx);
    if (!incomingIds.has(id) && local[key]) out[key] = plainJson(local[key]) as HiddenMap[string];
  }
  return out;
}

function encodeCollapsedKey(key: string, ctx: SyncContext): string | null {
  if (key === "projects:pinned" || key === "projects:other") return key;
  if (key.startsWith("projects-server:") || key.startsWith("server-name:")) return key;
  if (key.startsWith("sessions:")) {
    const suffix = key.endsWith(":pinned") ? ":pinned" : key.endsWith(":other") ? ":other" : "";
    if (!suffix) return null;
    const middle = key.slice("sessions:".length, key.length - suffix.length);
    if (middle.startsWith("dir:")) return key;
    const portable = projectPortableMap(ctx).get(middle);
    return portable ? "sessions:" + portable + suffix : null;
  }
  if (key.startsWith("server:")) {
    const serverKey = key.slice("server:".length);
    const name = serverDisplay(ctx.servers, serverKey).name;
    return name ? "server-name:" + name : null;
  }
  if (key.startsWith("projects:")) {
    const rest = key.slice("projects:".length);
    const suffix = rest.endsWith(":pinned") ? ":pinned" : rest.endsWith(":other") ? ":other" : "";
    if (!suffix) return null;
    const scope = rest.slice(0, rest.length - suffix.length);
    if (!scope) return null;
    const name = serverDisplay(ctx.servers, scope).name;
    return name ? "projects-server:" + name + suffix : null;
  }
  return null;
}

export function encodeCollapsed(keys: string[], ctx: SyncContext): string[] {
  const out: string[] = [];
  for (const key of keys) {
    const portable = encodeCollapsedKey(key, ctx);
    if (portable && !out.includes(portable)) out.push(portable);
  }
  return out;
}

export function decodeCollapsed(portable: unknown, localKeys: string[], ctx: SyncContext): string[] {
  const out = uniqueStrings(Array.isArray(portable) ? portable : []);
  for (const key of localKeys) {
    if (encodeCollapsedKey(key, ctx) !== null) continue;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

export function encodeValue(kind: SyncKind, value: unknown, ctx: SyncContext): unknown {
  if (kind === "projectList") return encodeProjectList(stringList(value), ctx);
  if (kind === "sessionList") return encodeSessionList(stringList(value), ctx);
  if (kind === "hidden") return encodeHidden(plainObject(value) as HiddenMap, ctx);
  if (kind === "collapsed") return encodeCollapsed(stringList(value), ctx);
  return plainJson(value);
}

export function decodeValue(kind: SyncKind, portable: unknown, localValue: unknown, ctx: SyncContext): unknown {
  if (kind === "projectList") return decodeProjectList(portable, stringList(localValue), ctx);
  if (kind === "sessionList") return decodeSessionList(portable, stringList(localValue), ctx);
  if (kind === "hidden") return decodeHidden(portable, plainObject(localValue) as HiddenMap, ctx);
  if (kind === "collapsed") return decodeCollapsed(portable, stringList(localValue), ctx);
  return plainJson(portable);
}

function isUnionKind(kind: SyncKind): boolean {
  return kind !== "scalar";
}

function mergeFirst(kind: SyncKind, local: unknown, remote: unknown): unknown {
  if (kind === "scalar") return plainJson(remote);
  if (kind === "hidden") {
    const localMap = plainObject(local);
    const remoteMap = plainObject(remote);
    return {
      ...(plainJson(localMap) as Record<string, unknown>),
      ...(plainJson(remoteMap) as Record<string, unknown>),
    };
  }
  const localList = stringList(local);
  const remoteList = stringList(remote);
  const merged = uniqueStrings(remoteList);
  for (const item of localList) {
    if (!merged.includes(item)) merged.push(item);
  }
  return merged;
}

export function mergeLocalChange(kind: SyncKind, base: unknown, local: unknown, remote: unknown): unknown {
  if (kind === "scalar") return plainJson(local);
  if (kind === "hidden") {
    const baseMap = plainObject(base);
    const localMap = plainObject(local);
    const remoteMap = plainObject(remote);
    const result: Record<string, unknown> = Object.assign({}, plainJson(remoteMap));
    for (const key of Object.keys(baseMap)) {
      if (!Object.prototype.hasOwnProperty.call(localMap, key)) delete result[key];
    }
    for (const key of Object.keys(localMap)) {
      if (!Object.prototype.hasOwnProperty.call(baseMap, key) || !jsonEqual(baseMap[key], localMap[key])) {
        result[key] = plainJson(localMap[key]);
      }
    }
    return result;
  }
  const baseList = stringList(base);
  const localList = stringList(local);
  const remoteList = stringList(remote);
  const removed = baseList.filter((item) => !localList.includes(item));
  const added = localList.filter((item) => !baseList.includes(item));
  if (removed.length === 0 && added.length === 0) return localList;
  const result = remoteList.filter((item) => !removed.includes(item));
  for (const item of added) {
    if (!result.includes(item)) result.push(item);
  }
  return result;
}

export interface SyncController {
  syncNow(reason?: string): Promise<void>;
  discover(): Promise<void>;
  acceptOffer(): void;
  dismissOffer(): void;
  schedule(seconds?: number): void;
  status(): SyncStatus;
  dispose(): void;
}

export interface SyncDeps {
  services: Services;
  stores: Stores;
  changed: ScriptSignal<[]>;
}

export function createSync(deps: SyncDeps): SyncController {
  const { services, stores, changed } = deps;
  let running = false;
  let again = false;
  let applying = false;
  let disposed = false;
  let prompting = false;
  let scheduled: any = null;
  const dismissedOffers = new Set<string>();

  const setStatus = (status: SyncStatus): void => {
    const current = stores.syncStatus.Get();
    if (current && current.phase === status.phase && current.message === status.message && current.revision === status.revision) return;
    stores.syncStatus.Set(status);
  };

  const ensureDevice = (): string => {
    let device = String(stores.syncDevice.Get() || "").trim();
    if (!device) {
      device = "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
      stores.syncDevice.Set(device);
    }
    return device;
  };

  const ensureTarget = (): string => {
    const existing = String(stores.syncServer.Get() || "").trim();
    if (existing) return existing;
    try {
      stores.syncServer.Set("local");
    } catch {
      // Store may be read-only during teardown.
    }
    return "local";
  };

  const applyValue = (spec: SyncedStoreSpec, portable: unknown, ctx: SyncContext): void => {
    const store = (stores as any)[spec.key];
    if (!store || typeof store.Set !== "function") return;
    const local = store.Get();
    const decoded = decodeValue(spec.kind, portable, local, ctx);
    if (jsonEqual(plainJson(decoded), plainJson(local))) return;
    applying = true;
    try {
      store.Set(decoded);
    } finally {
      applying = false;
    }
  };

  const schedule = (seconds = 1): void => {
    if (disposed) return;
    if (stores.syncEnabled.Get() !== true) return;
    if (scheduled != null) {
      try {
        if (typeof task.cancel === "function") task.cancel(scheduled);
      } catch {
        // Timer may already have run.
      }
      scheduled = null;
    }
    try {
      scheduled = task.delay(Math.max(0, seconds), () => {
        scheduled = null;
        void syncNow();
      });
    } catch {
      scheduled = null;
    }
  };

  const syncNow = async (_reason?: string): Promise<void> => {
    if (disposed) return;
    if (stores.syncEnabled.Get() !== true) {
      setStatus({ phase: "off", message: "Off" });
      return;
    }
    const serverKey = ensureTarget();
    if (!services.server || typeof services.server.RpcAsync !== "function") {
      setStatus({ phase: "error", message: "This host cannot call server sync.", at: Date.now() });
      return;
    }
    if (running) {
      again = true;
      return;
    }
    running = true;
    setStatus({ phase: "syncing", message: "Syncing…" });
    try {
      const device = ensureDevice();
      const meta = normalizeSyncMeta(stores.syncMeta.Get());
      const ctx = buildSyncContext(services);
      const getRes = await services.server.RpcAsync<{ revision?: number; stores?: unknown }>(
        SYNC_RPC_ID,
        "getState",
        {},
        { server: serverKey },
      );
      if (!getRes || !getRes.ok) {
        throw new Error(getRes && getRes.error ? getRes.error : "Server sync request failed");
      }
      let snapshot = normalizeSnapshot(getRes.json);
      const nextEntries: SyncMeta["entries"] = { ...meta.entries };
      const pending: Record<string, unknown> = {};
      const now = Date.now();

      for (const spec of SYNCED_STORES) {
        const localRaw = (stores as any)[spec.key].Get();
        const localPortable = encodeValue(spec.kind, localRaw, ctx);
        const base = meta.entries[spec.name];
        const remote = snapshot.stores[spec.name];

        if (!remote) {
          pending[spec.name] = localPortable;
          nextEntries[spec.name] = { updatedAt: now, device, value: plainJson(localPortable) };
          continue;
        }

        if (!base) {
          if (isUnionKind(spec.kind)) {
            const merged = mergeFirst(spec.kind, localPortable, remote.value);
            if (!jsonEqual(localPortable, merged)) applyValue(spec, merged, ctx);
            if (!jsonEqual(merged, remote.value)) {
              pending[spec.name] = merged;
              nextEntries[spec.name] = { updatedAt: now, device, value: plainJson(merged) };
            } else {
              nextEntries[spec.name] = { updatedAt: remote.updatedAt, device: remote.device, value: plainJson(remote.value) };
            }
          } else {
            if (!jsonEqual(localPortable, remote.value)) applyValue(spec, remote.value, ctx);
            nextEntries[spec.name] = { updatedAt: remote.updatedAt, device: remote.device, value: plainJson(remote.value) };
          }
          continue;
        }

        const localChanged = !jsonEqual(localPortable, base.value);
        const remoteChanged = !jsonEqual(remote.value, base.value);
        if (localChanged) {
          const merged = mergeLocalChange(spec.kind, base.value, localPortable, remote.value);
          if (!jsonEqual(localPortable, merged)) applyValue(spec, merged, ctx);
          if (!jsonEqual(merged, remote.value)) {
            pending[spec.name] = merged;
            nextEntries[spec.name] = { updatedAt: now, device, value: plainJson(merged) };
          } else {
            nextEntries[spec.name] = { updatedAt: remote.updatedAt, device: remote.device, value: plainJson(remote.value) };
          }
        } else if (remoteChanged) {
          if (!jsonEqual(localPortable, remote.value)) applyValue(spec, remote.value, ctx);
          nextEntries[spec.name] = { updatedAt: remote.updatedAt, device: remote.device, value: plainJson(remote.value) };
        } else {
          nextEntries[spec.name] = { updatedAt: remote.updatedAt, device: remote.device, value: plainJson(remote.value) };
        }
      }

      if (Object.keys(pending).length > 0) {
        const putRes = await services.server.RpcAsync(
          SYNC_RPC_ID,
          "putState",
          { device, entries: pending },
          { server: serverKey },
        );
        if (!putRes || !putRes.ok) {
          throw new Error(putRes && putRes.error ? putRes.error : "Server sync save failed");
        }
        snapshot = normalizeSnapshot(putRes.json);
        for (const spec of SYNCED_STORES) {
          const entry = snapshot.stores[spec.name];
          if (!entry) continue;
          const localRaw = (stores as any)[spec.key].Get();
          const localPortable = encodeValue(spec.kind, localRaw, ctx);
          if (!jsonEqual(localPortable, entry.value)) applyValue(spec, entry.value, ctx);
        }
      }
      const finalEntries: SyncMeta["entries"] = {};
      for (const spec of SYNCED_STORES) {
        const entry = snapshot.stores[spec.name];
        if (entry) finalEntries[spec.name] = { updatedAt: entry.updatedAt, device: entry.device, value: plainJson(entry.value) };
      }
      stores.syncMeta.Set({ revision: snapshot.revision, entries: finalEntries });
      const target = serverDisplay(services.servers, serverKey);
      setStatus({
        phase: "ok",
        message: "Synced with " + target.name + " · revision " + snapshot.revision,
        at: Date.now(),
        revision: snapshot.revision,
      });
      changed.Fire();
    } catch (error) {
      const message = error && (error as any).message ? String((error as any).message) : "Sync failed";
      setStatus({ phase: "error", message: "Sync failed: " + message, at: Date.now() });
    } finally {
      running = false;
      if (again) {
        again = false;
        schedule(0);
      }
    }
  };

  const discoveryServers = (): Array<{ key: string; name: string }> => {
    const out: Array<{ key: string; name: string }> = [];
    try {
      const listed = services.servers && typeof services.servers.List === "function" ? services.servers.List() : [];
      if (Array.isArray(listed)) {
        for (const info of listed) {
          if (!info || typeof info.key !== "string" || !info.key) continue;
          if (out.some((item) => item.key === info.key)) continue;
          out.push({ key: info.key, name: serverDisplay(services.servers, info.key).name });
        }
      }
    } catch {
      // Server list is optional on older hosts.
    }
    if (!out.some((item) => item.key === "local")) {
      out.push({ key: "local", name: serverDisplay(services.servers, "local").name });
    }
    return out;
  };

  const enableWithServer = (serverKey: string): void => {
    if (!serverKey) return;
    try {
      if (String(stores.syncServer.Get() || "").trim() !== serverKey) stores.syncServer.Set(serverKey);
      if (stores.syncEnabled.Get() !== true) stores.syncEnabled.Set(true);
    } catch {
      // Store may be unavailable during teardown.
    }
    if (stores.syncEnabled.Get() === true) void syncNow();
  };

  const setOffer = (offer: SyncOffer | null): void => {
    const offerStore = (stores as any).syncOffer;
    if (!offerStore || typeof offerStore.Set !== "function") return;
    const current = typeof offerStore.Get === "function" ? offerStore.Get() : null;
    if (!offer && !current) return;
    if (offer && current && current.serverKey === offer.serverKey && current.revision === offer.revision) return;
    offerStore.Set(offer);
  };

  const acceptOffer = (): void => {
    const offerStore = (stores as any).syncOffer;
    const offer = offerStore && typeof offerStore.Get === "function" ? (offerStore.Get() as SyncOffer | null) : null;
    if (!offer || typeof offer.serverKey !== "string" || !offer.serverKey) return;
    setOffer(null);
    enableWithServer(offer.serverKey);
  };

  const dismissOffer = (): void => {
    const offerStore = (stores as any).syncOffer;
    const offer = offerStore && typeof offerStore.Get === "function" ? (offerStore.Get() as SyncOffer | null) : null;
    if (offer && typeof offer.serverKey === "string" && offer.serverKey) dismissedOffers.add(offer.serverKey);
    setOffer(null);
  };

  const discover = async (): Promise<void> => {
    if (disposed) return;
    if (!services.server || typeof services.server.RpcAsync !== "function") return;
    const currentTarget = stores.syncEnabled.Get() === true ? String(stores.syncServer.Get() || "").trim() : "";
    const candidates = discoveryServers().filter((item) => item.key !== currentTarget);
    let best: { key: string; name: string; revision: number; latest: number } | null = null;
    for (const item of candidates) {
      try {
        const res = await services.server.RpcAsync("project-sidebar", "getState", {}, { server: item.key, timeout: 5 });
        if (!res || !res.ok) continue;
        const snapshot = normalizeSnapshot(res.json);
        if (snapshot.revision <= 0 && Object.keys(snapshot.stores).length === 0) continue;
        const latest = Object.keys(snapshot.stores).reduce(
          (max, name) => Math.max(max, snapshot.stores[name]?.updatedAt || 0),
          0,
        );
        if (!best || snapshot.revision > best.revision || (snapshot.revision === best.revision && latest > best.latest)) {
          best = { key: item.key, name: item.name, revision: snapshot.revision, latest };
        }
      } catch {
        // Server has no sync RPC, is offline, or refused the request.
      }
    }
    if (disposed) return;
    if (!best) {
      setOffer(null);
      return;
    }
    const offer: SyncOffer = { serverKey: best.key, serverName: best.name, revision: best.revision };
    setOffer(offer);
    if (prompting || dismissedOffers.has(best.key)) return;
    const dialog = services.dialog;
    if (!dialog || typeof dialog.ConfirmAsync !== "function") return;
    let anyOpen = false;
    try {
      anyOpen = typeof dialog.AnyOpen === "function" ? dialog.AnyOpen() === true : false;
    } catch {
      anyOpen = false;
    }
    if (anyOpen) return;
    prompting = true;
    try {
      const enabledAlready = stores.syncEnabled.Get() === true;
      const accepted = await dialog.ConfirmAsync({
        title: enabledAlready ? "Switch Project sidebar sync?" : "Enable Project sidebar sync?",
        body:
          'Server "' +
          best.name +
          '" has Project sidebar sync data (revision ' +
          best.revision +
          "). " +
          (enabledAlready
            ? "Use this server for sync instead?"
            : "Turn on sync with this server and load its pins and settings?"),
        confirmLabel: enabledAlready ? "Use this server" : "Enable sync",
        cancelLabel: "Not now",
      });
      if (disposed) return;
      if (accepted) {
        setOffer(null);
        enableWithServer(best.key);
      } else {
        dismissedOffers.add(best.key);
      }
    } catch {
      // Dialog helpers may be unavailable on some hosts.
    } finally {
      prompting = false;
    }
  };

  for (const spec of SYNCED_STORES) {
    const store = (stores as any)[spec.key];
    if (store && store.Changed && typeof store.Changed.Connect === "function") {
      store.Changed.Connect(() => {
        if (!applying) schedule();
      });
    }
  }
  if (stores.syncEnabled.Changed && typeof stores.syncEnabled.Changed.Connect === "function") {
    stores.syncEnabled.Changed.Connect((value: boolean) => {
      if (value === true) {
        ensureTarget();
        void syncNow();
      } else {
        setStatus({ phase: "off", message: "Off" });
      }
    });
  }
  if (stores.syncServer.Changed && typeof stores.syncServer.Changed.Connect === "function") {
    stores.syncServer.Changed.Connect(() => schedule(0));
  }
  if (stores.syncEnabled.Get() === true) {
    ensureTarget();
    void syncNow();
  } else {
    setStatus({ phase: "off", message: "Off" });
  }
  void discover();

  return {
    syncNow,
    discover,
    acceptOffer,
    dismissOffer,
    schedule,
    status: () => stores.syncStatus.Get() || { phase: "off", message: "Off" },
    dispose: () => {
      disposed = true;
      if (scheduled != null) {
        try {
          if (typeof task.cancel === "function") task.cancel(scheduled);
        } catch {
          // Timer may already have run.
        }
        scheduled = null;
      }
    },
  };
}
