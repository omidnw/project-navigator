// Server display names, badges and section ordering for multi-server project lists.

import type { ProjectGroup } from "./sessions";

export interface ServerDisplay {
  name: string;
  label: string;
}

export interface ServerSection {
  server: string;
  projects: ProjectGroup[];
}

function listServers(servers: ServersService | null | undefined): ServerInfo[] {
  if (!servers || typeof servers.List !== "function") return [];
  try {
    const listed = servers.List();
    return Array.isArray(listed) ? listed.filter((entry) => entry && typeof entry.key === "string") : [];
  } catch {
    return [];
  }
}

/** Display name and optional badge for a session server key. */
export function serverDisplay(servers: ServersService | null | undefined, key: string): ServerDisplay {
  const normalized = typeof key === "string" ? key.trim() : "";
  const entry = listServers(servers).find((item) => item.key === normalized);
  const listedName = entry && typeof entry.name === "string" ? entry.name.trim() : "";
  const fallback = normalized === "local" ? "Local" : normalized || "Server";
  const label = entry && typeof entry.label === "string" ? entry.label.trim() : "";
  return { name: listedName || fallback, label };
}

/**
 * Groups visible projects by server in display order: hosts listed by Servers.List() first in its
 * order, then any unknown servers sorted by key. Project order inside each section is preserved.
 */
export function groupProjectsByServer(
  projects: ProjectGroup[],
  servers: ServersService | null | undefined,
): ServerSection[] {
  if (!Array.isArray(projects)) return [];
  const byServer = new Map<string, ProjectGroup[]>();
  for (const project of projects) {
    if (!project) continue;
    const server = typeof project.server === "string" && project.server.length > 0 ? project.server : "local";
    const bucket = byServer.get(server);
    if (bucket) bucket.push(project);
    else byServer.set(server, [project]);
  }
  const order = new Map<string, number>();
  for (const entry of listServers(servers)) {
    if (!order.has(entry.key)) order.set(entry.key, order.size);
  }
  const keys = Array.from(byServer.keys()).sort((a, b) => {
    const ia = order.get(a);
    const ib = order.get(b);
    if (ia != null || ib != null) {
      if (ia != null && ib != null) return ia - ib;
      return ia != null ? -1 : 1;
    }
    return a.localeCompare(b);
  });
  return keys.map((server) => ({ server, projects: byServer.get(server) || [] }));
}
