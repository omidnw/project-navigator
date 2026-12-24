// Host services and persisted stores used by the plugin.

import type { HiddenMap } from "./sessions";
import type { SyncMeta, SyncOffer, SyncStatus } from "./sync-state";

/** Reads an optional host service; desktop-only services are absent on Web builds. */
export function optionalService<T = any>(ctx: WindowContext, name: string): T | null {
  try {
    return (ctx.GetService as (service: string) => T)(name);
  } catch {
    return null;
  }
}

/** Resolves the typed host services once for the window half. */
export function createServices(ctx: WindowContext) {
  const windows = optionalService<WindowsService>(ctx, "Windows");
  return {
    sessions: ctx.GetService("Sessions"),
    tabs: ctx.GetService("Tabs"),
    server: ctx.GetService("Server"),
    servers: optionalService<ServersService>(ctx, "Servers"),
    menu: ctx.GetService("Menu"),
    commands: ctx.GetService("Commands"),
    app: ctx.GetService("App"),
    dialog: ctx.GetService("Dialog"),
    toast: ctx.GetService("Toast"),
    system: ctx.GetService("System"),
    workspace: ctx.GetService("Workspace"),
    images: ctx.GetService("Images"),
    process: optionalService<ProcessService>(ctx, "Process"),
    popover: optionalService<PopoverService>(ctx, "Popover"),
    windows,
  };
}

export type Services = ReturnType<typeof createServices>;

/** Opens the plugin's persisted values (names are declared under [[stores]] in plugin.toml). */
export function createStores(ctx: WindowContext) {
  const Store = ctx.GetService("Store");
  return {
    projectsCollapsed: Store.Value<boolean>("projects-collapsed", false),
    expanded: Store.Value<string[]>("expanded-projects", []),
    pinned: Store.Value<string[]>("pinned-projects", []),
    sortMode: Store.Value<string>("sort-mode", "running"),
    showAll: Store.Value<string[]>("show-all-projects", []),
    pinnedSessions: Store.Value<string[]>("pinned-sessions", []),
    mutedSessions: Store.Value<string[]>("muted-sessions", []),
    hidden: Store.Value<HiddenMap>("hidden-sessions", {}),
    groupBy: Store.Value<string>("group-by", "none"),
    showTime: Store.Value<boolean>("show-time", true),
    rowActions: Store.Value<string[]>("row-actions", ["pin"]),
    hideAction: Store.Value<string>("hide-action", "off"),
    placement: Store.Value<string>("placement", "header"),
    opencodeActions: Store.Value<string>("opencode-actions", "off"),
    projectLimit: Store.Value<string>("project-limit", "all"),
    sessionLimit: Store.Value<string>("session-limit", "3"),
    projectDragHandles: Store.Value<boolean>("project-drag-handles", true),
    sessionDragHandles: Store.Value<boolean>("session-drag-handles", true),
    pinnedSessionSection: Store.Value<boolean>("pinned-session-section", false),
    pinnedProjectSection: Store.Value<boolean>("pinned-project-section", false),
    projectStatusStyle: Store.Value<string>("project-status-style", "detailed"),
    projectListShowAll: Store.Value<boolean>("project-list-show-all", false),
    projectScroll: Store.Value<string>("project-scroll", "window"),
    updateState: Store.Value<import("./update").UpdateState>("update-state", {}),
    collapsedSections: Store.Value<string[]>("collapsed-sections", []),
    showManagedSessions: Store.Value<boolean>("show-managed-sessions", false),
    syncEnabled: Store.Value<boolean>("sync-enabled", false),
    syncServer: Store.Value<string>("sync-server", ""),
    syncDevice: Store.Value<string>("sync-device", ""),
    syncMeta: Store.Value<SyncMeta>("sync-meta", { revision: 0, entries: {} }),
    searchProject: Store.Memory<string>("search-project", ""),
    archivedSessions: Store.Memory<string[]>("archived-sessions", []),
    syncStatus: Store.Memory<SyncStatus>("sync-status", { phase: "off", message: "Off" }),
    syncOffer: Store.Memory<SyncOffer | null>("sync-offer", null),
  };
}

export type Stores = ReturnType<typeof createStores>;
