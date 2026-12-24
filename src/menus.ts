// Menu item builders. These are pure: they describe entries only, the caller opens the menu.

import { FIXED_HIDE_ACTIONS, GROUP_LABEL, HIDE_ACTION_LABEL, HIDE_CHOICES, SORTS, SORT_LABEL } from "./constants";
import type { GroupByMode, HideActionMode, SortMode } from "./constants";
import { isFallbackTitle } from "./format";
import type { ProjectGroup } from "./sessions";

export interface SessionMenuState {
  pinned: boolean;
  /** Position among the pinned sessions of this project (0-based), -1 when unpinned. */
  pinnedIndex: number;
  /** Number of pinned sessions in this project. */
  pinnedCount: number;
  muted: boolean;
  hiddenCount: number;
  archived: boolean;
}

/** Builds the right-click menu for a session row (mirrors the native session menu). */
export function sessionMenuItems(session: Session, state: SessionMenuState): MenuEntry[] {
  const copyItems: MenuEntry[] = [{ id: "copy:id", title: "Session ID" }];
  if (!isFallbackTitle(session.title || "")) copyItems.push({ id: "copy:title", title: "Session title" });
  if (session.projectId) copyItems.push({ id: "copy:project", title: "Project ID" });

  const hideItems: MenuEntry[] = HIDE_CHOICES.map((option) => ({ id: option.id, title: option.title }));
  if (state.hiddenCount > 0) {
    hideItems.push(
      { kind: "separator" },
      {
        id: "unhide",
        title: "Show " + state.hiddenCount + " hidden session" + (state.hiddenCount === 1 ? "" : "s"),
      },
    );
  }

  const items: MenuEntry[] = [
    { id: "rename", title: "Rename" },
    { id: "copy", title: "Copy", children: copyItems },
    { id: "export", title: "Export…" },
    { kind: "separator" },
    { id: "pin", title: state.pinned ? "Unpin" : "Pin" },
  ];
  if (state.pinned && state.pinnedCount > 1) {
    items.push(
      { id: "pin-up", title: "Move up", enabled: state.pinnedIndex > 0 },
      { id: "pin-down", title: "Move down", enabled: state.pinnedIndex < state.pinnedCount - 1 },
    );
  }
  items.push(
    { id: "mute", title: state.muted ? "Unmute" : "Mute" },
    { id: "hide", title: "Hide", children: hideItems },
    { id: state.archived ? "restore" : "archive", title: state.archived ? "Restore from archive" : "Archive" },
    { kind: "separator" },
    { id: "delete", title: "Delete…", danger: true },
  );
  return items;
}

export interface ProjectMenuState {
  pinned: boolean;
  /** Position among pinned projects (0-based), -1 when unpinned. */
  pinnedIndex: number;
  /** Number of pinned projects. */
  pinnedCount: number;
  open: boolean;
  searching: boolean;
  revealLabel: string;
}

/** Builds the right-click menu for a project row. */
export function projectMenuItems(group: ProjectGroup, state: ProjectMenuState): MenuEntry[] {
  const hasDir = typeof group.directory === "string" && group.directory.length > 0;
  const items: MenuEntry[] = [
    { id: "new-session", title: "New session", enabled: hasDir },
    { id: "search", title: state.searching ? "Close session search" : "Search sessions", enabled: hasDir },
    { id: "open-in-editor", title: "Open in editor", icon: "code", enabled: hasDir },
    { kind: "separator" },
    { id: "pin", title: state.pinned ? "Unpin project" : "Pin project" },
  ];
  if (state.pinned && state.pinnedCount > 1) {
    items.push(
      { id: "pin-up", title: "Move up", enabled: state.pinnedIndex > 0 },
      { id: "pin-down", title: "Move down", enabled: state.pinnedIndex < state.pinnedCount - 1 },
    );
  }
  items.push(
    { id: "toggle", title: state.open ? "Collapse sessions" : "Expand sessions" },
    { kind: "separator" },
    { id: "copy-path", title: "Copy path", enabled: hasDir },
    { id: "copy-name", title: "Copy name" },
  );
  if (group.projectId) items.push({ id: "copy-id", title: "Copy project ID" });
  if (hasDir) items.push({ id: "reveal", title: state.revealLabel });
  return items;
}

export interface HeaderMenuState {
  collapsed: boolean;
  hiddenCount: number;
}

/** Builds the right-click menu for the Projects header. */
export function headerMenuItems(state: HeaderMenuState): MenuEntry[] {
  return [
    { id: "toggle", title: state.collapsed ? "Show projects" : "Hide projects" },
    { kind: "separator" },
    {
      id: "unhide",
      title: "Show " + state.hiddenCount + " hidden session" + (state.hiddenCount === 1 ? "" : "s"),
      enabled: state.hiddenCount > 0,
    },
  ];
}

export interface OptionsMenuState {
  sort: SortMode;
  groupBy: GroupByMode;
  showTime: boolean;
  rowActions: string[];
  hideAction: HideActionMode;
}

/**
 * Builds the sliders menu mirroring the app's sidebar List options: Sort, Group by, Show
 * and Actions (with its Hide setting submenu).
 */
export function optionsMenuItems(state: OptionsMenuState): MenuEntry[] {
  const sortItems: MenuEntry[] = SORTS.map((option) => ({
    id: "sort:" + option.id,
    title: option.label,
    checked: option.id === state.sort,
  }));

  const groupItems: MenuEntry[] = [
    { id: "group:none", title: GROUP_LABEL.none, checked: state.groupBy === "none" },
    { id: "group:status", title: GROUP_LABEL.status, checked: state.groupBy === "status" },
  ];

  const pinOn = state.rowActions.includes("pin");
  const hideOn = state.rowActions.includes("hide") && state.hideAction !== "off";

  const hideItems: MenuEntry[] = [
    { id: "action-hide:off", title: HIDE_ACTION_LABEL.off, checked: !hideOn },
    { kind: "separator" },
  ];
  for (const mode of FIXED_HIDE_ACTIONS) {
    hideItems.push({
      id: "action-hide:" + mode,
      title: HIDE_ACTION_LABEL[mode],
      checked: hideOn && state.hideAction === mode,
    });
  }
  hideItems.push({ kind: "separator" }, { id: "action-hide:ask", title: HIDE_ACTION_LABEL.ask, checked: hideOn && state.hideAction === "ask" });

  return [
    { id: "sort", title: "Sort", detail: SORT_LABEL[state.sort], children: sortItems },
    { id: "group-by", title: "Group by", detail: GROUP_LABEL[state.groupBy], children: groupItems },
    { id: "show-on-row", title: "Show", children: [{ id: "show:time", title: "Time", checked: state.showTime }] },
    {
      id: "actions",
      title: "Actions",
      children: [
        { id: "action:pin", title: "Pin", checked: pinOn },
        {
          id: "action-hide",
          title: "Hide",
          detail: hideOn ? HIDE_ACTION_LABEL[state.hideAction] : HIDE_ACTION_LABEL.off,
          children: hideItems,
        },
      ],
    },
  ];
}
