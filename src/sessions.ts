// Session status, grouping, sorting and hidden-session rules.

import { RANK_BUSY, RANK_ERROR, RANK_IDLE, RANK_NEEDS } from "./constants";
import type { GroupBucket, SessionState, SortMode } from "./constants";
import { baseName, sessionKey } from "./format";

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
  server: string;
  /** projectId when the sessions belong to a project, else the directory, else "unknown". */
  scope: string;
  projectId: string;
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

/** Sessions left visible after applying the hidden-session rules. */
export function visibleSessions(sessions: Session[], hidden: HiddenMap, now: number): Session[] {
  if (!Array.isArray(sessions)) return [];
  return sessions.filter((session) => !isHiddenSpec(hidden[sessionKey(session.serverId, session.id)], session, now));
}

/** How many top-level sessions are currently hidden. */
export function hiddenCount(sessions: Session[], hidden: HiddenMap, now: number): number {
  if (!Array.isArray(sessions)) return 0;
  let count = 0;
  for (const session of sessions) {
    if (!session || session.parentId) continue;
    if (isHiddenSpec(hidden[sessionKey(session.serverId, session.id)], session, now)) count += 1;
  }
  return count;
}

/**
 * Buckets top-level sessions by server + project. Subagent sessions are skipped.
 * Pinned sessions sort first, muted sessions rank as idle, and project counts ignore muted ones.
 */
export function groupSessions(sessions: Session[], mutedKeys: string[], pinnedKeys: string[]): ProjectGroup[] {
  if (!Array.isArray(sessions)) return [];
  const muted = new Set(mutedKeys);
  const pinOrder = new Map<string, number>();
  for (const key of pinnedKeys) {
    if (!pinOrder.has(key)) pinOrder.set(key, pinOrder.size);
  }
  const groups = new Map<string, ProjectGroup>();
  for (const session of sessions) {
    if (!session || session.parentId) continue;
    const server = session.serverId || "local";
    const scope = session.projectId || session.directory || "unknown";
    const key = server + "::" + scope;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        server,
        scope,
        projectId: typeof session.projectId === "string" ? session.projectId : "",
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
      groups.set(key, group);
    }
    group.sessions.push(session);
    if (typeof session.directory === "string" && session.directory.length > 0 && (group.directory.length === 0 || session.directory.length < group.directory.length)) {
      group.directory = session.directory;
    }
  }
  const projects: ProjectGroup[] = [];
  for (const group of groups.values()) {
    const server = group.server;
    const keyOf = (session: Session) => sessionKey(session.serverId || server, session.id);
    const rankIn = (session: Session) => (muted.has(keyOf(session)) ? RANK_IDLE : rankOf(session));
    group.sessions.sort((a, b) => {
      const pinA = pinOrder.get(keyOf(a));
      const pinB = pinOrder.get(keyOf(b));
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
    const active = group.sessions.filter((session) => !muted.has(keyOf(session)));
    group.needs = active.filter(isNeeds).length;
    group.busy = active.filter(isBusy).length;
    group.errors = active.filter(isError).length;
    group.updated = group.sessions.reduce((latest, session) => Math.max(latest, updatedOf(session)), 0);
    projects.push(group);
  }
  return projects;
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
  return projects.slice().sort((a, b) => {
    const pinA = pinOrder.get(a.key);
    const pinB = pinOrder.get(b.key);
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
