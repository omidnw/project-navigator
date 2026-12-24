// Session status, grouping, sorting and hidden-session rules.

import { RANK_BUSY, RANK_ERROR, RANK_IDLE, RANK_NEEDS } from "./constants";
import type { GroupBucket, SessionState, SortMode } from "./constants";
import { baseName, normalizeDirectory, portableProjectKey, sessionKey, sessionKeyOf } from "./format";

/** A persisted hidden-session rule. */
export interface HiddenRule {
  until?: number;
  replyVersion?: number;
  forever?: boolean;
}

export type HiddenMap = Record<string, HiddenRule>;

/** A project bucket in the sidebar: its sessions plus derived status counts. */
export interface ProjectGroup {
  /** Stable identity: server + scope (project id, else directory). */
  key: string;
  /** Every merged constituent key; `key` is the stable representative. */
  keys: string[];
  /** Portable identity across servers: `dir:<normalized directory>`, or `key` when it has no folder. */
  portableKey: string;
  server: string;
  /** projectId when the sessions belong to a project, else the directory, else "unknown". */
  scope: string;
  projectId: string;
  /** Every project id merged into this row (duplicate records for the same path). */
  projectIds: string[];
  directory: string;
  sessions: Session[];
  name: string;
  needs: number;
  busy: number;
  errors: number;
  updated: number;
  /** Image source the host should draw for the project's tile. */
  image: string;
  /** Color token for the letter-tile fallback. */
  tile: SemanticToken;
}

/**
 * Sessions OpenCode manages itself (home-memory maintenance and `flow:` automation rows).
 * Hidden from this plugin by default; the Sessions settings toggle reveals them on request.
 */
export function isManagedSession(session: Pick<Session, "title"> | null | undefined): boolean {
  if (!session) return false;
  const title = typeof session.title === "string" ? session.title.trim() : "";
  if (!title) return false;
  if (title.toLowerCase() === "memory maintenance") return true;
  return title.startsWith("flow:");
}

export function isNeeds(session: Session): boolean {
  return session.status === "waiting-permission" || session.status === "waiting-question";
}

export function isBusy(session: Session): boolean {
  return !isNeeds(session) && (session.status === "busy" || session.busy === true);
}

export function isError(session: Session): boolean {
  return !isNeeds(session) && !isBusy(session) && session.status === "error";
}

export function rankOf(session: Session): number {
  if (isNeeds(session)) return RANK_NEEDS;
  if (isBusy(session)) return RANK_BUSY;
  if (isError(session)) return RANK_ERROR;
  return RANK_IDLE;
}

export function statusOf(session: Session): SessionState {
  const rank = rankOf(session);
  if (rank === RANK_NEEDS) return "needs";
  if (rank === RANK_BUSY) return "busy";
  if (rank === RANK_ERROR) return "error";
  return "idle";
}

export function updatedOf(session: Session): number {
  if (typeof session.updated === "number") return session.updated;
  if (typeof session.created === "number") return session.created;
  return 0;
}

/** Whether a hidden-session entry still hides the session at `now`. */
export function isHiddenSpec(spec: HiddenRule | undefined, session: Session, now: number): boolean {
  if (!spec || typeof spec !== "object") return false;
  if (spec.forever === true) return true;
  if (typeof spec.until === "number") return spec.until > now;
  if (typeof spec.replyVersion === "number") {
    const version = typeof session.messagesVersion === "number" ? session.messagesVersion : 0;
    return version === spec.replyVersion;
  }
  return false;
}

/** Hidden rule for a session, matching either the portable id key or the legacy server-scoped key. */
export function hiddenSpecFor(hidden: HiddenMap, session: Pick<Session, "serverId" | "id">): HiddenRule | undefined {
  if (!hidden || typeof hidden !== "object") return undefined;
  if (Object.prototype.hasOwnProperty.call(hidden, session.id)) return hidden[session.id];
  const legacy = sessionKey(session.serverId, session.id);
  if (Object.prototype.hasOwnProperty.call(hidden, legacy)) return hidden[legacy];
  return undefined;
}

/** Sessions left visible after applying the hidden-session rules. */
export function visibleSessions(sessions: Session[], hidden: HiddenMap, now: number): Session[] {
  if (!Array.isArray(sessions)) return [];
  return sessions.filter((session) => !isHiddenSpec(hiddenSpecFor(hidden, session), session, now));
}

/** How many top-level sessions are currently hidden. */
export function hiddenCount(sessions: Session[], hidden: HiddenMap, now: number): number {
  if (!Array.isArray(sessions)) return 0;
  let count = 0;
  for (const session of sessions) {
    if (!session || session.parentId) continue;
    if (isHiddenSpec(hiddenSpecFor(hidden, session), session, now)) count += 1;
  }
  return count;
}

/**
 * Buckets top-level sessions by server + project, then merges duplicate project records that
 * share the same normalized folder path. Subagent sessions are skipped. Pinned sessions sort
 * first, muted sessions rank as idle, and project counts ignore muted ones.
 */
export function groupSessions(sessions: Session[], mutedKeys: string[], pinnedKeys: string[]): ProjectGroup[] {
  if (!Array.isArray(sessions)) return [];
  const muted = new Set(mutedKeys);
  const pinOrder = new Map<string, number>();
  for (const key of pinnedKeys) {
    if (!pinOrder.has(key)) pinOrder.set(key, pinOrder.size);
  }
  const raw = new Map<string, ProjectGroup>();
  for (const session of sessions) {
    if (!session || session.parentId) continue;
    const server = session.serverId || "local";
    const scope = session.projectId || session.directory || "unknown";
    const key = server + "::" + scope;
    let group = raw.get(key);
    if (!group) {
      group = {
        key,
        keys: [key],
        portableKey: "",
        server,
        scope,
        projectId: typeof session.projectId === "string" ? session.projectId : "",
        projectIds: [],
        directory: typeof session.directory === "string" ? session.directory : "",
        sessions: [],
        name: "",
        needs: 0,
        busy: 0,
        errors: 0,
        updated: 0,
        image: "",
        tile: "avatar-orange",
      };
      raw.set(key, group);
    }
    if (group.projectId && !group.projectIds.includes(group.projectId)) group.projectIds.push(group.projectId);
    group.sessions.push(session);
    if (typeof session.directory === "string" && session.directory.length > 0 && (group.directory.length === 0 || session.directory.length < group.directory.length)) {
      group.directory = session.directory;
    }
  }

  // Duplicate project ids can exist for the same folder (for example after a project row is
  // re-created). Merge those groups by server + normalized directory, keeping the smallest key
  // as the stable representative so the row key does not jump between renders.
  const buckets = new Map<string, ProjectGroup[]>();
  for (const group of raw.values()) {
    const directory = normalizeDirectory(group.directory);
    const mergeKey = directory ? group.server + "::dir::" + directory : "key::" + group.key;
    const bucket = buckets.get(mergeKey);
    if (bucket) bucket.push(group);
    else buckets.set(mergeKey, [group]);
  }

  const projects: ProjectGroup[] = [];
  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => a.key.localeCompare(b.key));
    const primary = bucket[0];
    const projectIds: string[] = [];
    for (const group of bucket) {
      for (const id of group.projectIds) {
        if (!projectIds.includes(id)) projectIds.push(id);
      }
    }
    let directory = primary.directory;
    for (const group of bucket) {
      if (group.directory && (!directory || group.directory.length < directory.length)) directory = group.directory;
    }
    const group: ProjectGroup = {
      key: primary.key,
      keys: bucket.map((item) => item.key),
      portableKey: portableProjectKey(directory) || primary.key,
      server: primary.server,
      scope: primary.scope,
      projectId: primary.projectId,
      projectIds,
      directory,
      sessions: bucket.flatMap((item) => item.sessions),
      name: "",
      needs: 0,
      busy: 0,
      errors: 0,
      updated: 0,
      image: "",
      tile: primary.tile || "avatar-orange",
    };
    const server = group.server;
    const keyOf = (session: Session) => sessionKey(session.serverId || server, session.id);
    const mutedOf = (session: Session) => muted.has(session.id) || muted.has(keyOf(session));
    const pinOf = (session: Session) => {
      const direct = pinOrder.get(session.id);
      return direct != null ? direct : pinOrder.get(keyOf(session));
    };
    const rankIn = (session: Session) => (mutedOf(session) ? RANK_IDLE : rankOf(session));
    group.sessions.sort((a, b) => {
      const pinA = pinOf(a);
      const pinB = pinOf(b);
      if (pinA != null || pinB != null) {
        if (pinA != null && pinB != null) return pinA - pinB;
        return pinA != null ? -1 : 1;
      }
      return (
        rankIn(a) - rankIn(b) ||
        updatedOf(b) - updatedOf(a) ||
        String(a.title || "").localeCompare(String(b.title || ""))
      );
    });
    group.name = baseName(group.directory);
    const active = group.sessions.filter((session) => !mutedOf(session));
    group.needs = active.filter(isNeeds).length;
    group.busy = active.filter(isBusy).length;
    group.errors = active.filter(isError).length;
    group.updated = group.sessions.reduce((latest, session) => Math.max(latest, updatedOf(session)), 0);
    projects.push(group);
  }
  return projects;
}

const groupKeys = (group: ProjectGroup): string[] => {
  const base = group.keys && group.keys.length > 0 ? group.keys : [group.key];
  const portable = typeof group.portableKey === "string" ? group.portableKey : "";
  return portable && !base.includes(portable) ? base.concat(portable) : base;
};

/** Whether any merged key of a project appears in a stored key list. */
export function groupHasKey(group: ProjectGroup, keys: string[]): boolean {
  return groupKeys(group).some((key) => keys.includes(key));
}

/** The stored key for a project, preserving an older merged-alias entry when present. */
export function groupStoredKey(group: ProjectGroup, keys: string[]): string {
  return groupKeys(group).find((key) => keys.includes(key)) || group.key;
}

/** Removes every merged alias when present, otherwise adds the stable representative key. */
export function toggleGroupKey(keys: string[], group: ProjectGroup): string[] {
  const aliases = groupKeys(group);
  const next = keys.filter((key) => !aliases.includes(key));
  if (next.length === keys.length) next.push(group.key);
  return next;
}

/** Which Group by Status section a project belongs to. */
export function projectBucket(group: ProjectGroup): GroupBucket {
  if (group.needs > 0 || group.errors > 0) return "needs";
  if (group.busy > 0) return "working";
  return "idle";
}

/** Orders projects: pinned first, then by the selected sort mode. */
export function sortProjects(projects: ProjectGroup[], pinnedKeys: string[], mode: SortMode): ProjectGroup[] {
  const pinOrder = new Map<string, number>();
  for (const key of pinnedKeys) {
    if (!pinOrder.has(key)) pinOrder.set(key, pinOrder.size);
  }
  const pinIndexOf = (group: ProjectGroup): number | undefined => {
    let best: number | undefined;
    for (const key of groupKeys(group)) {
      const index = pinOrder.get(key);
      if (index != null && (best == null || index < best)) best = index;
    }
    return best;
  };
  return projects.slice().sort((a, b) => {
    const pinA = pinIndexOf(a);
    const pinB = pinIndexOf(b);
    if (pinA != null || pinB != null) {
      if (pinA != null && pinB != null) return pinA - pinB;
      return pinA != null ? -1 : 1;
    }
    if (mode === "name") return a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
    if (mode === "recent") return b.updated - a.updated || a.name.localeCompare(b.name);
    const activeA = a.needs > 0 || a.busy > 0 ? 0 : 1;
    const activeB = b.needs > 0 || b.busy > 0 ? 0 : 1;
    if (activeA !== activeB) return activeA - activeB;
    if (a.updated !== b.updated) return b.updated - a.updated;
    return a.name.localeCompare(b.name);
  });
}
