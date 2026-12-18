// Imperative plugin actions: menus, session server operations, copy/reveal and store toggles.

import { groupByOrDefault, hideActionOrDefault, HIDE_CHOICES, sortModeOrDefault } from "./constants";
import { SETTINGS_DIALOG_ID } from "./settings";
import { plainObject, sanitizeFileName, sessionKeyOf, stringList, toggled } from "./format";
import { headerMenuItems, optionsMenuItems, projectMenuItems, sessionMenuItems } from "./menus";
import { clearSessionProgress, updateSessionProgress } from "./progress";
import type { SessionProgress, SessionProgressMap } from "./progress";
import { hiddenCount } from "./sessions";
import type { HiddenMap, ProjectGroup } from "./sessions";
import type { Services, Stores } from "./state";

export interface ActionsDeps {
  services: Services;
  stores: Stores;
  /** Our own redraw signal, fired after mutations the stores do not track. */
  changed: ScriptSignal<[]>;
  /** "Reveal in Finder" / "Show in Explorer" / "Reveal in File Manager". */
  revealLabel: string;
}

export interface Actions {
  openSession(session: Session): void;
  toggleProject(group: ProjectGroup): void;
  togglePinProject(group: ProjectGroup): void;
  toggleShowAll(group: ProjectGroup): void;
  toggleProjectListShowAll(): void;
  consumeRevealScroll(): boolean;
  toggleProjectsCollapsed(): void;
  newSessionProject(group: ProjectGroup): void;
  showAllHidden(): void;
  togglePinSession(session: Session): void;
  findSessionById(id: string): Session | null;
  sessionPinned(session: Session): boolean;
  setSessionPinned(session: Session, pinned: boolean): void;
  sessionMuted(session: Session): boolean;
  setSessionMuted(session: Session, muted: boolean): void;
  movePinnedProject(group: ProjectGroup, delta: number): void;
  movePinnedSession(session: Session, delta: number): void;
  reorderPinnedProject(sourceKey: string, targetKey: string, placement: string): void;
  reorderPinnedSession(sourceKey: string, targetKey: string, placement: string): void;
  rowHovered(key: string): boolean;
  setRowHovered(key: string, hovered: boolean): void;
  syncSessionProgress(sessions: Session[], routed: Session | null): void;
  sessionProgress(session: Session): SessionProgress | null;
  quickHide(session: Session, anchorKey: string): Promise<void>;
  openSettingsDialog(): void;
  openNewSession(): void;
  openHome(): void;
  openSessionSearch(): void;
  toggleAutomations(): void;
  openOptionsMenu(): Promise<void>;
  openSessionMenu(session: Session, event: UiEvent): Promise<void>;
  openProjectMenu(group: ProjectGroup, event: UiEvent): Promise<void>;
  openHeaderMenu(event: UiEvent): Promise<void>;
}

export function createActions(deps: ActionsDeps): Actions {
  const { services, stores, changed } = deps;
  let progressMap: SessionProgressMap = {};

  const hiddenNow = (): number =>
    hiddenCount(services.sessions.List({ server: "*" }), plainObject(stores.hidden.Get()) as HiddenMap, Date.now());

  const toggleList = (value: unknown, key: string): string[] => toggled(stringList(value), key);

  // --- Session operations --------------------------------------------------------------------

  const openSession = (session: Session): void => {
    const next = clearSessionProgress(progressMap, sessionKeyOf(session));
    if (next !== progressMap) {
      progressMap = next;
      changed.Fire();
    }
    services.tabs.Open({ server: session.serverId || undefined, sessionId: session.id, focus: true });
  };

  const forgetSession = (session: Session): void => {
    const key = sessionKeyOf(session);
    const pinnedList = stringList(stores.pinnedSessions.Get());
    if (pinnedList.includes(key)) stores.pinnedSessions.Set(pinnedList.filter((item) => item !== key));
    const mutedList = stringList(stores.mutedSessions.Get());
    if (mutedList.includes(key)) stores.mutedSessions.Set(mutedList.filter((item) => item !== key));
    const hiddenMap = Object.assign({}, plainObject(stores.hidden.Get())) as HiddenMap;
    if (Object.prototype.hasOwnProperty.call(hiddenMap, key)) {
      delete hiddenMap[key];
      stores.hidden.Set(hiddenMap);
    }
  };

  const renameSession = async (session: Session): Promise<void> => {
    const next = await services.dialog.PromptAsync({
      title: "Rename session",
      initial: session.title || "",
      placeholder: "Session title",
      confirmLabel: "Rename",
      cancelLabel: "Cancel",
    });
    if (next == null) return;
    const title = String(next).trim();
    if (!title || title === session.title) return;
    const res = await services.server.RequestAsync("PATCH", "/api/session/" + services.server.EncodeUri(session.id), { title }, { server: session.serverId || "local" });
    if (!res || !res.ok) {
      services.toast.Error("Rename failed", res && res.error ? res.error : "The server rejected the rename");
      return;
    }
    changed.Fire();
  };

  const exportSession = async (session: Session): Promise<void> => {
    const res = await services.server.RequestAsync("GET", "/api/experimental/session/" + services.server.EncodeUri(session.id) + "/export", undefined, { server: session.serverId || "local" });
    if (!res || !res.ok) {
      services.toast.Error("Export failed", res && res.error ? res.error : "The server could not export the session");
      return;
    }
    const json: any = res.json;
    const payload = json && typeof json === "object" && "data" in json ? json.data : json;
    const rawTitle = String((payload && payload.info && payload.info.title) || session.title || "session");
    const name = sanitizeFileName(rawTitle) || sanitizeFileName("session-" + session.id) || "session";
    const saved = await services.workspace.SaveFileAsAsync(name + ".json", JSON.stringify(payload, null, 2));
    if (saved) services.toast.Success("Session exported", name + ".json");
  };

  const deleteSession = async (session: Session): Promise<void> => {
    const title = session.title || "this session";
    const confirmed = await services.dialog.ConfirmAsync({
      title: "Delete session",
      body: 'Delete "' + title + '"? This cannot be undone.',
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      destructive: true,
    });
    if (!confirmed) return;
    const res = await services.server.RequestAsync("DELETE", "/api/session/" + services.server.EncodeUri(session.id), undefined, { server: session.serverId || "local" });
    if (!res || !res.ok) {
      services.toast.Error("Delete failed", res && res.error ? res.error : "The server rejected the delete");
      return;
    }
    const server = session.serverId || "local";
    for (const tab of services.tabs.List()) {
      if (tab && tab.sessionId === session.id && (tab.server || "local") === server) {
        services.tabs.Close(tab.id);
      }
    }
    forgetSession(session);
    changed.Fire();
  };

  const hideSession = (session: Session, choice: string): void => {
    const key = sessionKeyOf(session);
    const map = Object.assign({}, plainObject(stores.hidden.Get())) as HiddenMap;
    if (choice === "forever") {
      map[key] = { forever: true };
    } else if (choice === "reply") {
      map[key] = { replyVersion: typeof session.messagesVersion === "number" ? session.messagesVersion : 0 };
    } else {
      const option = HIDE_CHOICES.find((item) => item.id === "hide:" + choice);
      if (!option || typeof option.ms !== "number") return;
      map[key] = { until: Date.now() + option.ms };
    }
    stores.hidden.Set(map);
  };

  const sessionPinned = (session: Session): boolean =>
    stringList(stores.pinnedSessions.Get()).includes(sessionKeyOf(session));

  const setSessionPinned = (session: Session, pinned: boolean): void => {
    const key = sessionKeyOf(session);
    const list = stringList(stores.pinnedSessions.Get());
    const has = list.includes(key);
    if (has === pinned) return;
    stores.pinnedSessions.Set(pinned ? list.concat(key) : list.filter((item) => item !== key));
  };

  const sessionMuted = (session: Session): boolean =>
    stringList(stores.mutedSessions.Get()).includes(sessionKeyOf(session));

  const setSessionMuted = (session: Session, muted: boolean): void => {
    const key = sessionKeyOf(session);
    const list = stringList(stores.mutedSessions.Get());
    const has = list.includes(key);
    if (has === muted) return;
    stores.mutedSessions.Set(muted ? list.concat(key) : list.filter((item) => item !== key));
  };

  const togglePinSession = (session: Session): void => {
    setSessionPinned(session, !sessionPinned(session));
  };

  const swapMoved = (list: string[], key: string, delta: number): string[] => {
    const index = list.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return list;
    const next = list.slice();
    next[index] = list[target];
    next[target] = list[index];
    return next;
  };

  const movePinnedProject = (group: ProjectGroup, delta: number): void => {
    const list = stringList(stores.pinned.Get());
    const next = swapMoved(list, group.key, delta);
    if (next !== list) stores.pinned.Set(next);
  };

  const pinnedSessionsInProject = (session: Session): string[] => {
    const pinnedList = stringList(stores.pinnedSessions.Get());
    if (pinnedList.length === 0) return [];
    const server = session.serverId || "local";
    const scope = session.projectId || session.directory || "unknown";
    const valid = new Set<string>();
    for (const item of services.sessions.List({ server: "*" })) {
      if (!item || item.parentId) continue;
      if ((item.serverId || "local") !== server) continue;
      if ((item.projectId || item.directory || "unknown") !== scope) continue;
      valid.add(sessionKeyOf(item));
    }
    return pinnedList.filter((key) => valid.has(key));
  };

  const movePinnedSession = (session: Session, delta: number): void => {
    const key = sessionKeyOf(session);
    const inProject = pinnedSessionsInProject(session);
    const index = inProject.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= inProject.length) return;
    const neighbor = inProject[target];
    const global = stringList(stores.pinnedSessions.Get());
    const at = global.indexOf(key);
    const other = global.indexOf(neighbor);
    if (at < 0 || other < 0) return;
    global[at] = neighbor;
    global[other] = key;
    stores.pinnedSessions.Set(global);
  };

  const reorderKeys = (list: string[], sourceKey: string, targetKey: string, placement: string): string[] => {
    const from = list.indexOf(sourceKey);
    const targetAt = list.indexOf(targetKey);
    const next = list.slice();
    next.splice(from, 1);
    const targetIndex = next.indexOf(targetKey);
    let insertAfter = placement === "after" || (placement === "inside" && from < targetAt);
    next.splice(insertAfter ? targetIndex + 1 : targetIndex, 0, sourceKey);
    // Dropping on the near edge of the adjacent pinned row points at the slot the item already
    // occupies. Treat that release as passing the target so dragging onto a neighbor always moves it.
    if (next.every((key, index) => key === list[index])) {
      const moved = next.slice();
      moved.splice(moved.indexOf(sourceKey), 1);
      const at = moved.indexOf(targetKey);
      moved.splice(insertAfter ? at : at + 1, 0, sourceKey);
      return moved;
    }
    return next;
  };

  const reorderPinnedProject = (sourceKey: string, targetKey: string, placement: string): void => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const list = stringList(stores.pinned.Get());
    if (!list.includes(sourceKey) || !list.includes(targetKey)) return;
    stores.pinned.Set(reorderKeys(list, sourceKey, targetKey, placement));
  };

  const sessionGroupKey = (session: Session): string =>
    (session.serverId || "local") + "::" + (session.projectId || session.directory || "unknown");

  const findSession = (key: string): Session | null => {
    for (const item of services.sessions.List({ server: "*" })) {
      if (!item || item.parentId) continue;
      if (sessionKeyOf(item) === key) return item;
    }
    return null;
  };

  const findSessionById = (id: string): Session | null => {
    if (!id) return null;
    for (const item of services.sessions.List({ server: "*" })) {
      if (!item || item.parentId) continue;
      if (item.id === id) return item;
    }
    return null;
  };

  const reorderPinnedSession = (sourceKey: string, targetKey: string, placement: string): void => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const list = stringList(stores.pinnedSessions.Get());
    if (!list.includes(sourceKey) || !list.includes(targetKey)) return;
    const source = findSession(sourceKey);
    const target = findSession(targetKey);
    if (source && target && sessionGroupKey(source) !== sessionGroupKey(target)) return;
    stores.pinnedSessions.Set(reorderKeys(list, sourceKey, targetKey, placement));
  };

  let hoveredRowKey: string | null = null;
  const rowHovered = (key: string): boolean => hoveredRowKey === key;
  const setRowHovered = (key: string, hovered: boolean): void => {
    const next = hovered ? key : hoveredRowKey === key ? null : hoveredRowKey;
    if (next === hoveredRowKey) return;
    hoveredRowKey = next;
    changed.Fire();
  };

  const syncSessionProgress = (sessions: Session[], routed: Session | null): void => {
    progressMap = updateSessionProgress(progressMap, sessions, routed);
  };

  const sessionProgress = (session: Session): SessionProgress | null => progressMap[sessionKeyOf(session)] || null;

  const openSettingsDialog = (): void => {
    services.dialog.Open(SETTINGS_DIALOG_ID);
  };

  const runHostCommand = (commandId: string): boolean => {
    if (typeof services.commands?.Run !== "function") return false;
    return services.commands.Run(commandId) === true;
  };

  const openNewSession = (): void => {
    runHostCommand("session.new");
  };

  const openHome = (): void => {
    runHostCommand("home");
  };

  const openSessionSearch = (): void => {
    runHostCommand("sessions");
  };

  const toggleAutomations = (): void => {
    runHostCommand("automations.open");
  };

  const quickHide = async (session: Session, anchorKey: string): Promise<void> => {
    const mode = hideActionOrDefault(stores.hideAction.Get());
    if (mode === "off") return;
    if (mode !== "ask") {
      hideSession(session, mode);
      return;
    }
    const picked = await services.menu.OpenAsync({
      anchorKey,
      label: "Hide session",
      items: HIDE_CHOICES.map((option) => ({ id: option.id, title: option.title })),
    });
    if (picked && picked.indexOf("hide:") === 0) hideSession(session, picked.slice(5));
  };

  const runSessionAction = async (picked: string, session: Session): Promise<void> => {
    if (picked === "rename") return renameSession(session);
    if (picked === "copy:id") {
      services.system.CopyText(session.id);
      return;
    }
    if (picked === "copy:title") {
      services.system.CopyText(session.title || "");
      return;
    }
    if (picked === "copy:project") {
      services.system.CopyText(session.projectId || "");
      return;
    }
    if (picked === "export") return exportSession(session);
    if (picked === "pin") {
      togglePinSession(session);
      return;
    }
    if (picked === "pin-up") {
      movePinnedSession(session, -1);
      return;
    }
    if (picked === "pin-down") {
      movePinnedSession(session, 1);
      return;
    }
    if (picked === "mute") {
      setSessionMuted(session, !sessionMuted(session));
      return;
    }
    if (picked === "unhide") {
      stores.hidden.Set({});
      return;
    }
    if (picked.indexOf("hide:") === 0) {
      hideSession(session, picked.slice(5));
      return;
    }
    if (picked === "delete") return deleteSession(session);
  };

  // --- Project and header operations ---------------------------------------------------------

  const toggleProject = (group: ProjectGroup): void => {
    stores.expanded.Set(toggleList(stores.expanded.Get(), group.key));
  };

  const togglePinProject = (group: ProjectGroup): void => {
    stores.pinned.Set(toggleList(stores.pinned.Get(), group.key));
  };

  // One-shot scroll-to-revealed-bottom request set only when Show more / Show all expands. It is
  // consumed by the next render so later re-renders (session selection, route changes) keep the
  // user's scroll position instead of re-applying sticky-bottom and jumping the list.
  let revealScrollPending = false;
  const consumeRevealScroll = (): boolean => {
    const pending = revealScrollPending;
    revealScrollPending = false;
    return pending;
  };

  const toggleShowAll = (group: ProjectGroup): void => {
    const next = toggleList(stores.showAll.Get(), group.key);
    if (next.includes(group.key)) revealScrollPending = true;
    stores.showAll.Set(next);
  };

  const toggleProjectListShowAll = (): void => {
    const next = stores.projectListShowAll.Get() !== true;
    if (next) revealScrollPending = true;
    stores.projectListShowAll.Set(next);
  };

  const toggleProjectsCollapsed = (): void => {
    stores.projectsCollapsed.Set(stores.projectsCollapsed.Get() !== true);
  };

  const newSessionProject = (group: ProjectGroup): void => {
    if (group.directory) services.tabs.Open({ server: group.server || undefined, directory: group.directory, focus: true });
  };

  const showAllHidden = (): void => {
    stores.hidden.Set({});
  };

  const runProjectAction = (picked: string, group: ProjectGroup): void => {
    if (picked === "new-session") {
      newSessionProject(group);
      return;
    }
    if (picked === "pin") {
      togglePinProject(group);
      return;
    }
    if (picked === "pin-up") {
      movePinnedProject(group, -1);
      return;
    }
    if (picked === "pin-down") {
      movePinnedProject(group, 1);
      return;
    }
    if (picked === "toggle") {
      toggleProject(group);
      return;
    }
    if (picked === "copy-path") {
      if (group.directory) services.system.CopyText(group.directory);
      return;
    }
    if (picked === "copy-name") {
      services.system.CopyText(group.name);
      return;
    }
    if (picked === "copy-id") {
      if (group.projectId) services.system.CopyText(group.projectId);
      return;
    }
    if (picked === "reveal") {
      if (group.directory) services.system.Reveal(group.directory);
      return;
    }
  };

  const runHeaderAction = (picked: string): void => {
    if (picked === "toggle") {
      toggleProjectsCollapsed();
      return;
    }
    if (picked === "unhide") showAllHidden();
  };

  const openMenuAt = async (event: UiEvent, label: string, items: MenuEntry[], run: (picked: string) => unknown): Promise<void> => {
    if (typeof event.x !== "number" || typeof event.y !== "number") return;
    const picked = await services.menu.OpenAsync({ x: event.x, y: event.y, label, items });
    if (picked) await Promise.resolve(run(picked));
  };

  const openSessionMenu = (session: Session, event: UiEvent): Promise<void> => {
    const key = sessionKeyOf(session);
    const pinnedList = pinnedSessionsInProject(session);
    const items = sessionMenuItems(session, {
      pinned: pinnedList.includes(key),
      pinnedIndex: pinnedList.indexOf(key),
      pinnedCount: pinnedList.length,
      muted: stringList(stores.mutedSessions.Get()).includes(key),
      hiddenCount: hiddenNow(),
    });
    return openMenuAt(event, "Session actions", items, (picked) => runSessionAction(picked, session));
  };

  const openProjectMenu = (group: ProjectGroup, event: UiEvent): Promise<void> => {
    const pinnedList = stringList(stores.pinned.Get());
    const items = projectMenuItems(group, {
      pinned: pinnedList.includes(group.key),
      pinnedIndex: pinnedList.indexOf(group.key),
      pinnedCount: pinnedList.length,
      open: stringList(stores.expanded.Get()).includes(group.key),
      revealLabel: deps.revealLabel,
    });
    return openMenuAt(event, "Project actions", items, (picked) => runProjectAction(picked, group));
  };

  const openHeaderMenu = (event: UiEvent): Promise<void> =>
    openMenuAt(
      event,
      "Project list actions",
      headerMenuItems({ collapsed: stores.projectsCollapsed.Get() === true, hiddenCount: hiddenNow() }),
      runHeaderAction,
    );

  const runOptionsAction = (picked: string): void => {
    if (picked.indexOf("sort:") === 0) {
      stores.sortMode.Set(sortModeOrDefault(picked.slice(5)));
      return;
    }
    if (picked.indexOf("group:") === 0) {
      stores.groupBy.Set(groupByOrDefault(picked.slice(6)));
      return;
    }
    if (picked === "show:time") {
      stores.showTime.Set(stores.showTime.Get() !== true);
      return;
    }
    if (picked === "action:pin") {
      stores.rowActions.Set(toggleList(stores.rowActions.Get(), "pin"));
      return;
    }
    if (picked.indexOf("action-hide:") === 0) {
      const mode = hideActionOrDefault(picked.slice("action-hide:".length));
      let rowActions = stringList(stores.rowActions.Get());
      if (mode === "off") {
        rowActions = rowActions.filter((action) => action !== "hide");
        stores.rowActions.Set(rowActions);
        stores.hideAction.Set("off");
        return;
      }
      if (!rowActions.includes("hide")) stores.rowActions.Set(rowActions.concat("hide"));
      stores.hideAction.Set(mode);
      return;
    }
  };

  const openOptionsMenu = async (): Promise<void> => {
    const picked = await services.menu.OpenAsync({
      anchorKey: "project-sidebar-sort",
      label: "List options",
      items: optionsMenuItems({
        sort: sortModeOrDefault(stores.sortMode.Get()),
        groupBy: groupByOrDefault(stores.groupBy.Get()),
        showTime: stores.showTime.Get() !== false,
        rowActions: stringList(stores.rowActions.Get()),
        hideAction: hideActionOrDefault(stores.hideAction.Get()),
      }),
    });
    if (picked) runOptionsAction(picked);
  };

  return {
    openSession,
    toggleProject,
    togglePinProject,
    toggleShowAll,
    toggleProjectListShowAll,
    consumeRevealScroll,
    toggleProjectsCollapsed,
    newSessionProject,
    showAllHidden,
    togglePinSession,
    findSessionById,
    sessionPinned,
    setSessionPinned,
    sessionMuted,
    setSessionMuted,
    movePinnedProject,
    movePinnedSession,
    reorderPinnedProject,
    reorderPinnedSession,
    rowHovered,
    setRowHovered,
    syncSessionProgress,
    sessionProgress,
    quickHide,
    openSettingsDialog,
    openNewSession,
    openHome,
    openSessionSearch,
    toggleAutomations,
    openOptionsMenu,
    openSessionMenu,
    openProjectMenu,
    openHeaderMenu,
  };
}

