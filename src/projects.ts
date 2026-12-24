// Project metadata and icons, mirroring how OpenCode Desktop picks an icon.

import { COLOR_TILES, OPENCODE_FAVICON, OPENCODE_PROJECT_IDS, TILE_COLORS } from "./constants";
import type { ProjectGroup } from "./sessions";

export interface ProjectIconInfo {
  url?: string;
  override?: string;
  color?: string;
}

export interface ProjectInfo {
  id: string;
  name?: string;
  icon?: ProjectIconInfo;
}

export interface ProjectInfoEntry {
  info: ProjectInfo | null;
  generation: number;
}

/** Picks the avatar color token for a project: its chosen color, else a stable name hash. */
export function tileColor(name: string, colorChoice?: string): SemanticToken {
  const key = typeof colorChoice === "string" ? colorChoice.trim().toLowerCase() : "";
  const chosen = Object.prototype.hasOwnProperty.call(COLOR_TILES, key) ? COLOR_TILES[key] : undefined;
  if (chosen) return chosen;
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length];
}

/**
 * Only self-contained data images are accepted from project metadata. URL, server-path and
 * plugin-relative sources from GET /api/project would make the host fetch remote or local
 * resources on render.
 */
function safeImageSource(raw: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  return /^data:image\//i.test(value) ? value : "";
}

/**
 * The image OpenCode Desktop picks for a project (ProjectIcon::source): a chosen override,
 * else none while a color is chosen, else OpenCode's own favicon for its repositories, else
 * the server-discovered icon (a data URL from GET /api/project).
 */
export function projectIcon(info: ProjectInfo | null): { image: string; color: string } {
  const icon = info && typeof info.icon === "object" && info.icon ? info.icon : {};
  const override = safeImageSource(icon.override);
  const color = typeof icon.color === "string" ? icon.color.trim() : "";
  const url = safeImageSource(icon.url);
  if (override) return { image: override, color: "" };
  if (color) return { image: "", color };
  if (info && OPENCODE_PROJECT_IDS.includes(String(info.id || ""))) return { image: OPENCODE_FAVICON, color: "" };
  if (url) return { image: url, color: "" };
  return { image: "", color: "" };
}

/** Applies the project API's display name and icon source to a session group. */
export function applyProject(group: ProjectGroup, info: ProjectInfo | null): void {
  const name = info && typeof info.name === "string" ? info.name.trim() : "";
  if (name) group.name = name;
  const icon = projectIcon(info);
  group.image = icon.image;
  group.tile = tileColor(group.name, icon.color);
}

/** Reads GET /api/project from every server our sessions live on, keyed by group key. */
export function projectInfos(Server: ServerService, groups: ProjectGroup[], version: string): Map<string, ProjectInfoEntry> {
  const byServer = new Map<string, { generation: number; projects: Map<string, ProjectInfo> }>();
  for (const group of groups) {
    if (byServer.has(group.server)) continue;
    let res: { json?: unknown; generation?: number } = { json: null, generation: 0 };
    try {
      if (Server && typeof Server.Resource === "function") {
        res = Server.Resource<ProjectInfo[]>("/api/project", version, false, { server: group.server }) || res;
      }
    } catch {
      // A server switch can briefly make one server's resource unreadable; keep its fallback tile.
      res = { json: null, generation: 0 };
    }
    const projects = new Map<string, ProjectInfo>();
    if (Array.isArray(res.json)) {
      for (const project of res.json) {
        if (project && typeof project.id === "string") projects.set(project.id, project);
      }
    }
    byServer.set(group.server, {
      generation: typeof res.generation === "number" ? res.generation : 0,
      projects,
    });
  }
  const out = new Map<string, ProjectInfoEntry>();
  for (const group of groups) {
    const entry = byServer.get(group.server);
    let info: ProjectInfo | null = null;
    if (entry) {
      const ids = [group.scope, group.projectId, ...(group.projectIds || [])];
      for (const id of ids) {
        if (!id) continue;
        const found = entry.projects.get(id);
        if (found) {
          info = found;
          break;
        }
      }
    }
    out.set(group.key, { info, generation: entry ? entry.generation : 0 });
  }
  return out;
}
