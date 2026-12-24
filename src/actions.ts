// Imperative plugin actions: menus, session server operations, copy/reveal and store toggles.

import { EDITOR_POPOVER_ID, groupByOrDefault, hideActionOrDefault, HIDE_CHOICES, sortModeOrDefault } from "./constants";
import { detectEditors, openEditorFolder, prepareEditorIcons } from "./editors";
import type { DetectedEditor } from "./editors";
import { SETTINGS_DIALOG_ID } from "./settings";
import { plainObject, removeSessionStateKeys, sanitizeFileName, sessionHasStateKey, sessionKey, sessionKeyOf, sessionStoredKey, stringList, toggled } from "./format";
import { headerMenuItems, optionsMenuItems, projectMenuItems, sessionMenuItems } from "./menus";
import { clearSessionProgress, updateSessionProgress } from "./progress";
import type { SessionProgress, SessionProgressMap } from "./progress";
import { groupHasKey, groupStoredKey, hiddenCount, toggleGroupKey } from "./sessions";
import type { HiddenMap, ProjectGroup } from "./sessions";
import type { Services, Stores } from "./state";

export interface ProjectSearchState {
  query: string;
  loading: boolean;
  error: string;
  results: Session[];
  archived: Record<string, boolean>;
  nextCursor: string | null;
}

export interface ActionsDeps {
  services: Services;
  stores: Stores;
  /** Our own redraw signal, fired after mutations the stores do not track. */
  changed: ScriptSignal<[]>;
  /** "Reveal in Finder" / "Show in Explorer" / "Reveal in File Manager". */
  revealLabel: string;
  /** Host platform name (`macos`, `windows`, `linux`, or `web`). */
  platform: string;
  /** Shared search field editor created once per window. */
  searchEditor?: Editor | null;
}

export interface Actions {
  openSession(session: Session): void;
  restoreSession(session: Session): void;
  focusDraftTab(tabId: string): void;
  closeDraftTab(tabId: string): void;
  toggleProject(group: ProjectGroup): void;
  togglePinProject(group: ProjectGroup): void;
  toggleShowAll(group: ProjectGroup): void;
  toggleProjectListShowAll(): void;
  consumeRevealScroll(): boolean;
  toggleProjectsCollapsed(): void;
  toggleSectionCollapsed(sectionKey: string, portableKey?: string): void;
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
  openSessionMenu(session: Session, event: UiEvent, archived?: boolean): Promise<void>;
  openProjectMenu(group: ProjectGroup, event: UiEvent): Promise<void>;
  openHeaderMenu(event: UiEvent): Promise<void>;
  editorsForPicker(): DetectedEditor[];
  chooseEditor(editorId: string, directory: string): Promise<void>;
  toggleProjectSearch(group: ProjectGroup): void;
  closeProjectSearch(): void;
  searchQueryChanged(): void;
  projectSearchState(groupKey: string): ProjectSearchState | null;
  loadMoreProjectSearch(): void;
}

export function createActions(deps: ActionsDeps): Actions {
  const { services, stores, changed } = deps;
  const searchEditor = deps.searchEditor || null;
  const EDITOR_DETECTION_TTL_MS = 60_000;
  let editorCache: { at: number; promise: Promise<DetectedEditor[]> } | null = null;
  const loadEditors = (): Promise<DetectedEditor[]> => {
    const now = Date.now();
    if (editorCache && now - editorCache.at < EDITOR_DETECTION_TTL_MS) return editorCache.promise;
    const promise = detectEditors({
      platform: deps.platform,
      process: services.process,
      workspace: services.workspace,
    }).catch(() => [] as DetectedEditor[]);
    editorCache = { at: now, promise };
    return promise;
  };
  task.delay(1, () => {
    void loadEditors();
  });
  let preparedEditors: DetectedEditor[] = [];
  let preparedSource: DetectedEditor[] | null = null;
  const ensurePreparedEditors = async (): Promise<DetectedEditor[]> => {
    const detected = await loadEditors();
    if (preparedSource === detected) return preparedEditors;
    const prepared = await prepareEditorIcons(detected, { platform: deps.platform, process: services.process });
    preparedSource = detected;
    preparedEditors = prepared;
    return preparedEditors;
  };
  let progressMap: SessionProgressMap = {};
  let searchContext: { key: string; server: string; directory: string } | null = null;
  let searchRequestSeq = 0;
  let lastSearchFetchKey = "";
  let searchState: ProjectSearchState = {
    query: "",
    loading: false,
    error: "",
    results: [],
    archived: {},
    nextCursor: null,
  };

  const emptySearchState = (query: string): ProjectSearchState => ({
    query,
    loading: false,
    error: "",
    results: [],
    archived: {},
    nextCursor: null,
  });

  const remoteSession = (raw: any, server: string, fallbackDirectory: string): Session => {
    const time = raw && typeof raw.time === "object" && raw.time ? raw.time : {};
    const location = raw && typeof raw.location === "object" && raw.location ? raw.location : {};
    const updated = typeof time.updated === "number" ? time.updated : typeof time.created === "number" ? time.created : 0;
    const created = typeof time.created === "number" ? time.created : updated;
    return {
      id: String(raw.id),
      serverId: server,
      directory: typeof location.directory === "string" ? location.directory : fallbackDirectory,
      title: typeof raw.title === "string" && raw.title ? raw.title : "Untitled session",
      parentId: undefined,
      projectId: typeof raw.projectID === "string" ? raw.projectID : undefined,
      busy: false,
      version: 0,
      messagesVersion: 0,
      cost: 0,
      created,
      updated,
      status: "idle",
    } as Session;
  };

  const SEARCH_PAGE_SIZE = 100;
  const runProjectSearch = async (
    context: { key: string; server: string; directory: string },
    query: string,
    append: boolean,
    cursor?: string | null,
  ): Promise<void> => {
    if (append && (searchState.loading || !searchState.nextCursor)) return;
    const seq = ++searchRequestSeq;
    if (!context.directory) {
      if (!append) {
        searchState = emptySearchState(query);
        changed.Fire();
      }
      return;
    }
    const previousResults = append ? searchState.results : [];
    const previousArchived = append ? searchState.archived : {};
    searchState = append
      ? { ...searchState, loading: true, error: "" }
      : { query, loading: true, error: "", results: [], archived: {}, nextCursor: null };
    changed.Fire();

    const params = [
      "parentID=null",
      "order=desc",
      "limit=" + SEARCH_PAGE_SIZE,
      "directory=" + services.server.EncodeUri(context.directory),
    ];
    if (query) params.push("search=" + services.server.EncodeUri(query));
    if (cursor) params.push("cursor=" + services.server.EncodeUri(cursor));
    let res: ServerResponse<any> | null = null;
    try {
      res = await services.server.RequestAsync("GET", "/api/session?" + params.join("&"), undefined, { server: context.server });
    } catch {
      res = null;
    }
    if (seq !== searchRequestSeq) return;
    if (!res || !res.ok) {
      searchState = {
        ...searchState,
        loading: false,
        error: res && res.error ? res.error : "The server could not list sessions",
      };
      changed.Fire();
      return;
    }
    const body: any = res.json;
    const rows = body && Array.isArray(body.data) ? body.data : Array.isArray(body) ? body : [];
    const archived: Record<string, boolean> = Object.assign({}, previousArchived);
    const seen = new Set(previousResults.map((item) => item.id));
    const added: Session[] = [];
    for (const raw of rows) {
      if (!raw || typeof raw.id !== "string" || raw.id.length === 0 || raw.parentID) continue;
      if (seen.has(raw.id)) continue;
      seen.add(raw.id);
      const session = remoteSession(raw, context.server, context.directory);
      archived[sessionKeyOf(session)] = !!(raw.time && typeof raw.time.archived === "number");
      added.push(session);
    }
    searchState = {
      query,
      loading: false,
      error: "",
      results: append ? previousResults.concat(added) : added,
      archived,
      // The server always returns a next cursor for a non-empty page, so only offer Load more
      // when the page was full and a cursor is present.
      nextCursor:
        rows.length >= SEARCH_PAGE_SIZE && body && body.cursor && typeof body.cursor.next === "string"
          ? body.cursor.next
          : null,
    };
    changed.Fire();
  };

  const closeProjectSearch = (): void => {
    searchContext = null;
    lastSearchFetchKey = "";
    searchRequestSeq++;
    if (stores.searchProject.Get() !== "") stores.searchProject.Set("");
    if (searchEditor) {
      try {
        searchEditor.Blur();
        searchEditor.SetText("");
      } catch {
        // Editor may already be gone during teardown.
      }
    }
    searchState = emptySearchState("");
    changed.Fire();
  };

  const searchQueryChanged = (): void => {
    if (!searchContext) return;
    const query = String(searchEditor && typeof searchEditor.Text === "function" ? searchEditor.Text() : "").trim();
    const fetchKey = searchContext.key + "\u0000" + query;
    if (lastSearchFetchKey === fetchKey) return;
    lastSearchFetchKey = fetchKey;
    void runProjectSearch(searchContext, query, false);
  };

  const toggleProjectSearch = (group: ProjectGroup): void => {
    if (stores.searchProject.Get() === group.key) {
      closeProjectSearch();
      return;
    }
    searchContext = { key: group.key, server: group.server, directory: group.directory };
    lastSearchFetchKey = group.key + "\u0000";
    searchState = { query: "", loading: true, error: "", results: [], archived: {}, nextCursor: null };
    if (searchEditor) {
      try {
        searchEditor.SetText("");
      } catch {
        // The editor may be unavailable during teardown.
      }
    }
    stores.searchProject.Set(group.key);
    const expanded = stringList(stores.expanded.Get());
    if (!expanded.includes(group.key)) stores.expanded.Set(expanded.concat(group.key));
    if (searchEditor) {
      try {
        searchEditor.Focus();
      } catch {
        // Focus is optional when the field is not mounted yet.
      }
    }
    void runProjectSearch(searchContext, "", false);
  };

  const projectSearchState = (groupKey: string): ProjectSearchState | null => {
    if (!searchContext || searchContext.key !== groupKey) return null;
    if (stores.searchProject.Get() !== groupKey) return null;
    return searchState;
  };

  const loadMoreProjectSearch = (): void => {
    if (!searchContext || searchState.loading || !searchState.nextCursor) return;
    void runProjectSearch(searchContext, searchState.query, true, searchState.nextCursor);
  };

  const hiddenNow = (): number =>
    hiddenCount(services.sessions.List({ server: "*" }), plainObject(stores.hidden.Get()) as HiddenMap, Date.now());

  const copyText = (text: string): void => {
    try {
      if (services.system && typeof services.system.CopyText === "function") {
        services.system.CopyText(text);
        return;
      }
    } catch {
      // Fall through to the error toast.
    }
    services.toast.Error("Copy failed", "The clipboard is unavailable on this host");
  };

  const revealPath = (path: string): void => {
    try {
      if (services.system && typeof services.system.Reveal === "function") {
        services.system.Reveal(path);
        return;
      }
    } catch {
      // Fall through to the error toast.
    }
    services.toast.Error("Reveal failed", "This host cannot reveal files");
  };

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

  const focusDraftTab = (tabId: string): void => {
    if (typeof services.tabs?.Focus === "function") services.tabs.Focus(tabId);
  };

  const closeDraftTab = (tabId: string): void => {
    if (typeof services.tabs?.Close === "function") services.tabs.Close(tabId);
  };

  const forgetSession = (session: Session): void => {
    const key = sessionKeyOf(session);
    const pinnedList = stringList(stores.pinnedSessions.Get());
    const nextPinned = removeSessionStateKeys(pinnedList, session);
    if (nextPinned.length !== pinnedList.length) stores.pinnedSessions.Set(nextPinned);
    const mutedList = stringList(stores.mutedSessions.Get());
    const nextMuted = removeSessionStateKeys(mutedList, session);
    if (nextMuted.length !== mutedList.length) stores.mutedSessions.Set(nextMuted);
    const hiddenMap = Object.assign({}, plainObject(stores.hidden.Get())) as HiddenMap;
    let hiddenChanged = false;
    for (const hiddenKey of [session.id, key]) {
      if (Object.prototype.hasOwnProperty.call(hiddenMap, hiddenKey)) {
        delete hiddenMap[hiddenKey];
        hiddenChanged = true;
      }
    }
    if (hiddenChanged) stores.hidden.Set(hiddenMap);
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
    if (searchState.results.some((item) => item.id === session.id)) {
      searchState = {
        ...searchState,
        results: searchState.results.map((item) => (item.id === session.id ? { ...item, title } : item)),
      };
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
    if (!services.workspace || typeof services.workspace.SaveFileAsAsync !== "function") {
      services.toast.Error("Export failed", "This host cannot save files");
      return;
    }
    let saved = false;
    try {
      saved = await services.workspace.SaveFileAsAsync(name + ".json", JSON.stringify(payload, null, 2));
    } catch {
      saved = false;
    }
    if (saved) services.toast.Success("Session exported", name + ".json");
    else services.toast.Error("Export failed", "The file was not saved");
  };

  const setArchivedSessionKey = (key: string, archived: boolean): boolean => {
    const list = stringList(stores.archivedSessions.Get());
    const has = list.includes(key);
    if (archived === has) return false;
    stores.archivedSessions.Set(archived ? list.concat(key) : list.filter((item) => item !== key));
    return true;
  };

  const setSessionArchived = async (session: Session, archived: boolean): Promise<void> => {
    const res = await services.server.RequestAsync(
      "PATCH",
      "/api/session/" + services.server.EncodeUri(session.id),
      { archived },
      { server: session.serverId || "local" },
    );
    if (!res || !res.ok) {
      services.toast.Error(
        archived ? "Archive failed" : "Restore failed",
        res && res.error ? res.error : archived ? "The server rejected the archive" : "The server rejected the restore",
      );
      return;
    }
    const key = sessionKeyOf(session);
    setArchivedSessionKey(key, archived);
    if (searchState.results.some((item) => item.id === session.id)) {
      const nextArchived = Object.assign({}, searchState.archived);
      if (archived) nextArchived[key] = true;
      else delete nextArchived[key];
      searchState = { ...searchState, archived: nextArchived };
    }
    services.toast.Success(archived ? "Session archived" : "Session restored", session.title || "");
    changed.Fire();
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
    if (searchState.results.some((item) => item.id === session.id)) {
      const archived = Object.assign({}, searchState.archived);
      delete archived[sessionKeyOf(session)];
      searchState = {
        ...searchState,
        results: searchState.results.filter((item) => item.id !== session.id),
        archived,
      };
    }
    changed.Fire();
  };

  const hideSession = (session: Session, choice: string): void => {
    const key = sessionKeyOf(session);
    const map = Object.assign({}, plainObject(stores.hidden.Get())) as HiddenMap;
    delete map[session.id];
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
    sessionHasStateKey(stringList(stores.pinnedSessions.Get()), session);

  const setSessionPinned = (session: Session, pinned: boolean): void => {
    const key = sessionKeyOf(session);
    const list = stringList(stores.pinnedSessions.Get());
    const has = sessionHasStateKey(list, session);
    if (has === pinned) return;
    stores.pinnedSessions.Set(pinned ? list.concat(key) : removeSessionStateKeys(list, session));
  };

  const sessionMuted = (session: Session): boolean =>
    sessionHasStateKey(stringList(stores.mutedSessions.Get()), session);

  const setSessionMuted = (session: Session, muted: boolean): void => {
    const key = sessionKeyOf(session);
    const list = stringList(stores.mutedSessions.Get());
    const has = sessionHasStateKey(list, session);
    if (has === muted) return;
    stores.mutedSessions.Set(muted ? list.concat(key) : removeSessionStateKeys(list, session));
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
    const next = swapMoved(list, groupStoredKey(group, list), delta);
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
      valid.add(item.id);
      valid.add(sessionKeyOf(item));
    }
    return pinnedList.filter((key) => valid.has(key));
  };

  const movePinnedSession = (session: Session, delta: number): void => {
    const global = stringList(stores.pinnedSessions.Get());
    const key = sessionStoredKey(global, session);
    const inProject = pinnedSessionsInProject(session);
    const index = inProject.indexOf(key);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= inProject.length) return;
    const neighbor = inProject[target];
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
      if (item.id === key || sessionKeyOf(item) === key) return item;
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
      copyText(session.id);
      return;
    }
    if (picked === "copy:title") {
      copyText(session.title || "");
      return;
    }
    if (picked === "copy:project") {
      copyText(session.projectId || "");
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
    if (picked === "archive") return setSessionArchived(session, true);
    if (picked === "restore") return setSessionArchived(session, false);
    if (picked === "delete") return deleteSession(session);
  };

  // --- Project and header operations ---------------------------------------------------------

  const toggleProject = (group: ProjectGroup): void => {
    stores.expanded.Set(toggleGroupKey(stringList(stores.expanded.Get()), group));
  };

  const togglePinProject = (group: ProjectGroup): void => {
    stores.pinned.Set(toggleGroupKey(stringList(stores.pinned.Get()), group));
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
    const next = toggleGroupKey(stringList(stores.showAll.Get()), group);
    if (groupHasKey(group, next)) revealScrollPending = true;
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

  const toggleSectionCollapsed = (sectionKey: string, portableKey?: string): void => {
    const keys = stringList(stores.collapsedSections.Get());
    const aliases = portableKey && portableKey !== sectionKey ? [sectionKey, portableKey] : [sectionKey];
    const present = aliases.some((key) => keys.includes(key));
    stores.collapsedSections.Set(present ? keys.filter((item) => !aliases.includes(item)) : keys.concat(sectionKey));
  };

  const newSessionProject = (group: ProjectGroup): void => {
    if (!group.directory) return;
    const expanded = stringList(stores.expanded.Get());
    if (!groupHasKey(group, expanded)) stores.expanded.Set(expanded.concat(group.key));
    services.tabs.Open({ server: group.server || undefined, directory: group.directory, focus: true });
  };

  const showAllHidden = (): void => {
    stores.hidden.Set({});
  };

  const closeEditorPopover = (): void => {
    try {
      if (services.popover && typeof services.popover.Close === "function") services.popover.Close();
    } catch {
      // Popover may already be closed during teardown.
    }
  };

  const chooseEditor = async (editorId: string, directory: string): Promise<void> => {
    const editors = await ensurePreparedEditors();
    const editor = editors.find((item) => item.id === editorId);
    if (!editor) {
      services.toast.Error("Open in editor failed", "The editor is no longer available");
      return;
    }
    closeEditorPopover();
    const result = await openEditorFolder(editor, directory, {
      process: services.process,
      workspace: services.workspace,
      onError: (message) => services.toast.Error("Open in editor failed", message),
    });
    if (!result.ok) services.toast.Error("Open in editor failed", result.error || "Could not open " + editor.name);
  };

  const openEditorPicker = async (group: ProjectGroup, event: UiEvent): Promise<void> => {
    if (!group.directory) return;
    await ensurePreparedEditors();
    if (!services.popover || typeof services.popover.Open !== "function") {
      services.toast.Error("Open in editor", "This host cannot show the editor picker");
      return;
    }
    try {
      services.popover.Open({
        id: EDITOR_POPOVER_ID,
        x: event.x,
        y: event.y,
        data: { directory: group.directory },
      });
    } catch (err) {
      services.toast.Error("Open in editor", err instanceof Error ? err.message : String(err));
    }
  };

  const runProjectAction = async (picked: string, group: ProjectGroup, event: UiEvent): Promise<void> => {
    if (picked === "new-session") {
      newSessionProject(group);
      return;
    }
    if (picked === "search") {
      toggleProjectSearch(group);
      return;
    }
    if (picked === "open-in-editor") {
      return openEditorPicker(group, event);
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
      if (group.directory) copyText(group.directory);
      return;
    }
    if (picked === "copy-name") {
      copyText(group.name);
      return;
    }
    if (picked === "copy-id") {
      if (group.projectId) copyText(group.projectId);
      return;
    }
    if (picked === "reveal") {
      if (group.directory) revealPath(group.directory);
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

  const openSessionMenu = (session: Session, event: UiEvent, archived = false): Promise<void> => {
    const key = sessionKeyOf(session);
    const pinnedList = pinnedSessionsInProject(session);
    const storedPinKey = sessionStoredKey(pinnedList, session);
    const items = sessionMenuItems(session, {
      pinned: sessionHasStateKey(pinnedList, session),
      pinnedIndex: pinnedList.indexOf(storedPinKey),
      pinnedCount: pinnedList.length,
      muted: sessionHasStateKey(stringList(stores.mutedSessions.Get()), session),
      hiddenCount: hiddenNow(),
      archived: archived === true,
    });
    return openMenuAt(event, "Session actions", items, (picked) => runSessionAction(picked, session));
  };

  const openProjectMenu = (group: ProjectGroup, event: UiEvent): Promise<void> => {
    const pinnedList = stringList(stores.pinned.Get());
    const storedPinKey = groupStoredKey(group, pinnedList);
    const pinned = pinnedList.includes(storedPinKey);
    const items = projectMenuItems(group, {
      pinned,
      pinnedIndex: pinned ? pinnedList.indexOf(storedPinKey) : -1,
      pinnedCount: pinnedList.length,
      open: groupHasKey(group, stringList(stores.expanded.Get())),
      searching: stores.searchProject.Get() === group.key,
      revealLabel: deps.revealLabel,
    });
    return openMenuAt(event, "Project actions", items, (picked) => runProjectAction(picked, group, event));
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

  const trackArchiveEvent = (archived: boolean, event: ServerEvent): void => {
    const sessionId = event && event.data && typeof event.data.sessionID === "string" ? event.data.sessionID : "";
    if (!sessionId) return;
    const key = sessionKey(event.serverId || event.server || "local", sessionId);
    if (setArchivedSessionKey(key, archived)) changed.Fire();
  };
  if (typeof services.server?.OnEvent === "function") {
    try {
      services.server.OnEvent("session.archived", { server: "*" }).Connect((event) => trackArchiveEvent(true, event));
      services.server.OnEvent("session.unarchived", { server: "*" }).Connect((event) => trackArchiveEvent(false, event));
    } catch {
      // Event streams are optional on some hosts; PATCH results still update the local archive map.
    }
  }

  return {
    openSession,
    restoreSession: (session) => {
      void setSessionArchived(session, false);
    },
    focusDraftTab,
    closeDraftTab,
    toggleProject,
    togglePinProject,
    toggleShowAll,
    toggleProjectListShowAll,
    consumeRevealScroll,
    toggleProjectsCollapsed,
    toggleSectionCollapsed,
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
    editorsForPicker: () => preparedEditors,
    chooseEditor,
    toggleProjectSearch,
    closeProjectSearch,
    searchQueryChanged,
    projectSearchState,
    loadMoreProjectSearch,
  };
}

