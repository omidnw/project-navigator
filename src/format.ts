// Pure value helpers: labels, times, keys and small list/object utilities.

/** Narrows a stored value to a plain object (never an array). */
export function plainObject(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, any>) : {};
}

/** Filters a stored value to its string entries. */
export function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** Adds a key to a list, or removes it when already present. */
export function toggled(list: string[], key: string): string[] {
  return list.includes(key) ? list.filter((item) => item !== key) : list.concat(key);
}

/** The folder name of a path, with trailing slashes ignored. */
export function baseName(path: string): string {
  if (typeof path !== "string" || path.length === 0) return "Unknown project";
  const parts = path.replace(/\\/g, "/").replace(/\/+$/, "").split("/");
  return parts[parts.length - 1] || path;
}

/** Normalizes a folder path so equivalent project directories compare equal. */
export function normalizeDirectory(path: string | undefined): string {
  if (typeof path !== "string") return "";
  let value = path.trim().replace(/\\/g, "/");
  value = value.replace(/\/+/g, "/");
  if (value.length > 1 && value.endsWith("/")) value = value.slice(0, -1);
  return value;
}

/** The first character of a name, uppercased, for letter tiles. */
export function initialOf(name: string): string {
  const trimmed = String(name || "").trim();
  return (trimmed.charAt(0) || "?").toUpperCase();
}

/** A safe filename stem: no path separators, control characters, or leading/trailing dots. */
export function sanitizeFileName(value: string, maxLength = 60): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+/, "")
    .trim()
    .slice(0, maxLength)
    .replace(/[\s.]+$/, "");
}

/** A short relative time label ("now", "5m", "3h", "2d", ...). */
export function timeAgo(updated: number | undefined, now: number): string {
  if (typeof updated !== "number" || !isFinite(updated) || updated <= 0) return "";
  const seconds = Math.max(0, Math.floor((now - updated) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h";
  const days = Math.floor(hours / 24);
  if (days < 30) return days + "d";
  const months = Math.floor(days / 30);
  if (months < 12) return months + "mo";
  return Math.floor(months / 12) + "y";
}

/**
 * Native fallback titles ("New session - <ISO timestamp>", "Child session - ...") are not
 * offered as "Copy title", as in the app's own Copy submenu.
 */
export function isFallbackTitle(title: string | undefined): boolean {
  if (!title) return true;
  return /^(?:New session|Child session) - \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(title);
}

/** Key of a session across servers, as used in the plugin's persistent stores. */
export function sessionKey(server: string | undefined, id: string): string {
  return (server || "local") + "::" + id;
}

export function sessionKeyOf(session: Pick<Session, "serverId" | "id">): string {
  return sessionKey(session.serverId, session.id);
}

/** Portable project identity for cross-server state: the normalized folder path. */
export function portableProjectKey(directory: string | undefined): string {
  const normalized = normalizeDirectory(directory);
  return normalized ? "dir:" + normalized : "";
}

/** Whether a stored key list matches a session by portable id or legacy server-scoped key. */
export function sessionHasStateKey(keys: string[], session: Pick<Session, "serverId" | "id">): boolean {
  return keys.includes(session.id) || keys.includes(sessionKeyOf(session));
}

/** The stored key representing a session in a state list, falling back to the portable id. */
export function sessionStoredKey(keys: string[], session: Pick<Session, "serverId" | "id">): string {
  if (keys.includes(session.id)) return session.id;
  const legacy = sessionKeyOf(session);
  if (keys.includes(legacy)) return legacy;
  return session.id;
}

/** Removes both the portable and legacy keys for a session from a stored list. */
export function removeSessionStateKeys(keys: string[], session: Pick<Session, "serverId" | "id">): string[] {
  const legacy = sessionKeyOf(session);
  return keys.filter((item) => item !== session.id && item !== legacy);
}
