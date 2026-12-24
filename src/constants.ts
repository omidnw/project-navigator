// Shared constants for the Project sidebar plugin.

/** Default sessions shown under an open project before "Show N more". */
export const SESSION_LIMIT = 3;

/** Popover id for the project Open in editor picker. */
export const EDITOR_POPOVER_ID = "project-sidebar-editors";

export type Placement = "header" | "footer";

export function placementOrDefault(raw: string | undefined): Placement {
  return raw === "footer" ? "footer" : "header";
}

/** Where the plugin shows OpenCode's New session / Home / Search / Automations action rows. */
export type OpenCodeActionsPlacement = "off" | "inside" | "above" | "below";

export function openCodeActionsOrDefault(raw: string | undefined): OpenCodeActionsPlacement {
  return raw === "inside" || raw === "above" || raw === "below" ? raw : "off";
}

/** How the Projects section scrolls when its content exceeds the available space. */
export type ProjectScrollMode = "window" | "list" | "full";

export function projectScrollOrDefault(raw: string | undefined): ProjectScrollMode {
  return raw === "list" || raw === "full" ? raw : "window";
}

/** Parses a "shown" setting ("all" or a positive count); fallback applies for invalid values. */
export function parseShownLimit(raw: string | undefined, fallback: number | null): number | null {
  if (raw === "all") return null;
  const value = typeof raw === "string" ? parseInt(raw, 10) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** The app's eight avatar tile colors, matching the semantic tokens. */
export const TILE_COLORS: readonly SemanticToken[] = [
  "avatar-orange",
  "avatar-yellow",
  "avatar-cyan",
  "avatar-green",
  "avatar-red",
  "avatar-pink",
  "avatar-blue",
  "avatar-purple",
];

/** A chosen project avatar color name to the matching semantic tile token. */
export const COLOR_TILES: Readonly<Record<string, SemanticToken>> = {
  orange: "avatar-orange",
  yellow: "avatar-yellow",
  cyan: "avatar-cyan",
  green: "avatar-green",
  red: "avatar-red",
  pink: "avatar-pink",
  blue: "avatar-blue",
  purple: "avatar-purple",
};

/** How a project's icon image sits in the 18-pt tile, next to its letter fallback. */
export const TILE_IMAGE: Readonly<UiImageProps> = Object.freeze({
  w: 18,
  h: 18,
  radius: 5,
  fit: "cover",
  placeholder: "surface-2",
  border: "avatar-ring",
  borderWidth: 0.5,
});

/** OpenCode's own repositories: Desktop shows OpenCode's favicon for them (ProjectIcon::source). */
export const OPENCODE_PROJECT_IDS: readonly string[] = [
  "012780c4098d08caa4ea8c479ed0a4690489f38d",
  "476fbfe6befa9e63ddd7f9ae71655999a0104256",
  "4b0ea68d7af9a6031a7ffda7ad66e0cb83315750",
];

export const OPENCODE_FAVICON =
  "data:image/svg+xml;utf8,<svg width=\"512\" height=\"512\" viewBox=\"0 0 512 512\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"512\" height=\"512\" fill=\"#131010\"/><path d=\"M320 224V352H192V224H320Z\" fill=\"#5A5858\"/><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M384 416H128V96H384V416ZM320 160H192V352H320V160Z\" fill=\"white\"/></svg>";

export type SortMode = "running" | "recent" | "name";

export interface SortOption {
  readonly id: SortMode;
  readonly label: string;
}

export const SORTS: readonly SortOption[] = [
  { id: "running", label: "Running first" },
  { id: "recent", label: "Recent activity" },
  { id: "name", label: "Name (A-Z)" },
];

export const SORT_LABEL: Readonly<Record<SortMode, string>> = {
  running: "Running",
  recent: "Recent",
  name: "Name",
};

export function sortModeOrDefault(raw: string | undefined): SortMode {
  return raw === "running" || raw === "recent" || raw === "name" ? raw : "running";
}

export const RANK_NEEDS = 0;
export const RANK_BUSY = 1;
export const RANK_ERROR = 2;
export const RANK_IDLE = 3;
export type StatusRank = typeof RANK_NEEDS | typeof RANK_BUSY | typeof RANK_ERROR | typeof RANK_IDLE;

export type SessionState = "needs" | "busy" | "error" | "finished" | "idle";

export const STATUS_LABEL: Readonly<Record<SessionState, string>> = {
  needs: "needs input",
  busy: "working",
  error: "failed",
  finished: "finished",
  idle: "idle",
};

export const DOT_FILL: Readonly<Record<SessionState, SemanticToken>> = {
  needs: "status-warning",
  busy: "accent",
  error: "status-danger",
  finished: "status-success",
  idle: "border-strong",
};

export type ProjectStatusStyle = "detailed" | "compact" | "off";

export function projectStatusStyleOrDefault(raw: string | undefined): ProjectStatusStyle {
  return raw === "compact" || raw === "off" || raw === "detailed" ? raw : "detailed";
}

export const HOUR_MS = 60 * 60 * 1000;

export interface HideChoice {
  readonly id: string;
  readonly title: string;
  readonly ms?: number;
}

/** Hide submenu choices, matching the app's own session row menu. */
export const HIDE_CHOICES: readonly HideChoice[] = [
  { id: "hide:1h", title: "For 1 hour", ms: HOUR_MS },
  { id: "hide:4h", title: "For 4 hours", ms: HOUR_MS * 4 },
  { id: "hide:1d", title: "For 1 day", ms: HOUR_MS * 24 },
  { id: "hide:1w", title: "For 1 week", ms: HOUR_MS * 24 * 7 },
  { id: "hide:reply", title: "Until reply" },
  { id: "hide:forever", title: "Forever" },
];

export type GroupByMode = "none" | "status";

export const GROUP_LABEL: Readonly<Record<GroupByMode, string>> = {
  none: "Don't group",
  status: "Status",
};

export function groupByOrDefault(raw: string | undefined): GroupByMode {
  return raw === "status" ? "status" : "none";
}

export type GroupBucket = "needs" | "working" | "idle";

export const GROUP_BUCKET_ORDER: readonly GroupBucket[] = ["needs", "working", "idle"];

export const GROUP_BUCKET_LABEL: Readonly<Record<GroupBucket, string>> = {
  needs: "Needs you",
  working: "Working",
  idle: "Idle",
};

export type HideActionMode = "off" | "1h" | "4h" | "1d" | "1w" | "reply" | "forever" | "ask";

export const HIDE_ACTION_LABEL: Readonly<Record<HideActionMode, string>> = {
  off: "Off",
  "1h": "For 1 hour",
  "4h": "For 4 hours",
  "1d": "For 1 day",
  "1w": "For 1 week",
  reply: "Until reply",
  forever: "Forever",
  ask: "Ask each time",
};

export function hideActionOrDefault(raw: string | undefined): HideActionMode {
  return raw === "1h" || raw === "4h" || raw === "1d" || raw === "1w" || raw === "reply" || raw === "forever" || raw === "ask"
    ? raw
    : "off";
}

/** The Hide submenu's fixed durations/selections (the Actions menu adds Off and Ask each time). */
export const FIXED_HIDE_ACTIONS: readonly HideActionMode[] = ["1h", "4h", "1d", "1w", "reply", "forever"];
