// UI composition for the sidebar's Projects section.

import ui from "@opencode/ui";
import {
  DOT_FILL,
  GROUP_BUCKET_LABEL,
  GROUP_BUCKET_ORDER,
  HIDE_ACTION_LABEL,
  SESSION_LIMIT,
  STATUS_LABEL,
  TILE_IMAGE,
  groupByOrDefault,
  hideActionOrDefault,
  openCodeActionsOrDefault,
  parseShownLimit,
  projectScrollOrDefault,
  projectStatusStyleOrDefault,
  sortModeOrDefault,
} from "./constants";
import { initialOf, normalizeDirectory, plainObject, portableProjectKey, sessionHasStateKey, sessionKeyOf, sessionStoredKey, stringList, timeAgo } from "./format";
import { applyProject, projectInfos } from "./projects";
import { groupProjectsByServer, serverDisplay } from "./servers";
import { groupHasKey, groupSessions, groupStoredKey, hiddenCount, hiddenSpecFor, isHiddenSpec, isManagedSession, projectBucket, sortProjects, statusOf, updatedOf, visibleSessions } from "./sessions";
import type { HiddenMap, ProjectGroup } from "./sessions";
import type { Actions } from "./actions";
import type { Services, Stores } from "./state";

export interface RenderDeps {
  services: Services;
  stores: Stores;
  actions: Actions;
  changed: ScriptSignal<[]>;
  searchEditor?: Editor | null;
}

const present = (nodes: Array<UiNode | null | undefined>): UiNode[] => nodes.filter((node): node is UiNode => node != null);

const PROJECTS_FALLBACK_WINDOW_HEIGHT = 620;
const PROJECTS_VERTICAL_ALLOWANCE = 240;
const PROJECTS_MIN_HEIGHT = 200;

// The Projects section grows to its natural height like before, then scrolls as a whole (header
// included) once it reaches the window limit. Host scroll containers have no viewport size prop,
// so read the parent window bounds when the `windows` capability is available; when headless or
// unavailable, the conservative 620 pt fallback keeps the whole section inside ordinary windows.
// Windows.ParentBounds reports content height in physical pixels plus its DPI scale, so divide
// by scale to get logical points: on a 2x Retina display raw physical pixels would double maxH
// and leave an overflowing natural-height section with nothing to scroll (the whole-area bug).
// The 240 pt allowance covers the taller native sidebar chrome (header + action rows) above the
// slot in Tabs layouts, where the plugin header starts around y=191.
function projectsSectionMaxHeight(services: Services): number {
  let height = PROJECTS_FALLBACK_WINDOW_HEIGHT;
  try {
    const bounds = services.windows?.ParentBounds?.();
    if (bounds && Number.isFinite(bounds.height) && bounds.height > 0) {
      const scale = Number.isFinite(bounds.scale) && bounds.scale > 0 ? bounds.scale : 1;
      height = bounds.height / scale;
    }
  } catch {
    height = PROJECTS_FALLBACK_WINDOW_HEIGHT;
  }
  return Math.max(PROJECTS_MIN_HEIGHT, Math.floor(height - PROJECTS_VERTICAL_ALLOWANCE));
}

const dragGrip = (spec: { key: string; group: string; data: string; label: string; helpLabel: string }): UiNode =>
  ui.dragItem({ key: spec.key, group: spec.group, data: spec.data, label: spec.label }, [
    ui.row(
      {
        key: "grip",
        role: "button",
        label: spec.helpLabel,
        help: "Drag to reorder",
        w: 18,
        h: 24,
        align: "center",
        justify: "center",
        radius: 4,
        hover: "surface-press",
        hoverTransition: "instant",
      },
      [ui.icon("chevron-grabber-vertical", { key: "icon", size: 12, color: "text-faint" })],
    ),
  ]);

const NESTED_INSET = 26;

const sectionHeading = (
  view: View,
  key: string,
  title: string,
  count: number,
  collapsed: boolean,
  pl: number,
  onPress: () => void,
): UiNode =>
  ui.row(
    {
      key,
      role: "button",
      label: title + ", " + count + (collapsed ? ", collapsed" : ", expanded"),
      help: (collapsed ? "Show " : "Hide ") + title,
      w: "full",
      h: 24,
      pl,
      pr: 8,
      gap: 4,
      align: "center",
      radius: 6,
      hover: "surface-hover",
      press: "surface-press",
      hoverTransition: "instant",
      onPress: view.Handler(() => onPress()),
    },
    [
      ui.text(title, { key: "label", size: 12, weight: "medium", color: "text-muted", tracking: 0.2, grow: 1 }),
      ui.text(String(count), { key: "count", size: 11, color: "text-faint", tabular: true }),
    ],
  );

const sessionSectionHeading = (
  view: View,
  key: string,
  groupKey: string,
  title: string,
  count: number,
  collapsed: boolean,
  onPress: () => void,
): UiNode =>
  sectionHeading(view, "session-section:" + key + ":" + groupKey, title, count, collapsed, NESTED_INSET, onPress);

const projectSectionHeading = (
  view: View,
  key: string,
  title: string,
  count: number,
  collapsed: boolean,
  onPress: () => void,
): UiNode => sectionHeading(view, "project-section:" + key, title, count, collapsed, 8, onPress);

const serverSectionHeading = (
  view: View,
  serverKey: string,
  title: string,
  badge: string,
  count: number,
  collapsed: boolean,
  onPress: () => void,
): UiNode =>
  ui.row(
    {
      key: "server-section:" + serverKey,
      role: "button",
      label:
        title +
        (badge ? " " + badge : "") +
        ", " +
        count +
        " project" +
        (count === 1 ? "" : "s") +
        (collapsed ? ", collapsed" : ", expanded"),
      help: (collapsed ? "Show " : "Hide ") + title + " projects",
      w: "full",
      h: 24,
      pl: 8,
      pr: 8,
      gap: 4,
      align: "center",
      radius: 6,
      hover: "surface-hover",
      press: "surface-press",
      hoverTransition: "instant",
      onPress: view.Handler(() => onPress()),
    },
    present([
      ui.text(title, {
        key: "label",
        size: 12,
        weight: "medium",
        color: "text-muted",
        tracking: 0.2,
        grow: 1,
        minW: 0,
        noWrap: true,
        truncate: true,
      }),
      badge ? ui.text(badge, { key: "badge", size: 10, color: "text-faint", noWrap: true }) : null,
      ui.text(String(count), { key: "count", size: 11, color: "text-faint", tabular: true }),
    ]),
  );

const projectTile = (group: ProjectGroup, images: Services["images"]): UiNode => {
  const letter = (key: string): UiNode =>
    ui.box({ key, w: 18, h: 18, radius: 5, fill: group.tile, center: true, shrink: false }, [
      ui.text(initialOf(group.name), { key: "letter", size: 10, weight: "semibold", color: "avatar-text", noWrap: true }),
    ]);
  if (!group.image) return letter("tile");
  return ui.image(TILE_IMAGE, { key: "tile", image: images.Load(group.image) }, letter("letter-tile"));
};

const openCodeActionRow = (
  view: View,
  key: string,
  label: string,
  icon: IconName,
  active: boolean,
  onPress: () => void,
): UiNode =>
  ui.frame(
    {
      key,
      direction: "row",
      role: "button",
      label,
      w: "full",
      h: 28,
      pl: 8,
      pr: 8,
      gap: 8,
      align: "center",
      radius: 6,
      hover: "surface-hover",
      press: "surface-press",
      hoverTransition: "instant",
      selected: active,
      onPress: view.Handler(() => onPress()),
    },
    [
      ui.icon(icon, { key: "icon", size: 16, color: active ? "text-chrome" : "text-faint" }),
      ui.text(label, {
        key: "label",
        size: 13,
        weight: 440,
        color: active ? "text-chrome" : "text-faint",
        grow: 1,
        minW: 0,
        noWrap: true,
        truncate: true,
      }),
    ],
  );

/** Reads all sessions from every connected server, falling back to the active server. */
function listAllSessions(services: Services): Session[] {
  try {
    if (!services.sessions || typeof services.sessions.List !== "function") return [];
    const listed = services.sessions.List({ server: "*" });
    if (Array.isArray(listed)) return listed;
  } catch {
    // A server switch can briefly make the cross-server listing unreadable; retry the active server.
  }
  try {
    if (!services.sessions || typeof services.sessions.List !== "function") return [];
    const listed = services.sessions.List();
    return Array.isArray(listed) ? listed : [];
  } catch {
    return [];
  }
}

/** Reads the routed session without letting a transient host error blank the whole slot. */
function routedSession(services: Services): Session | null {
  try {
    return services.sessions && typeof services.sessions.Routed === "function" ? services.sessions.Routed() : null;
  } catch {
    return null;
  }
}

export function renderSidebar(view: View, deps: RenderDeps): UiNode | null {
  try {
    return renderSidebarInner(view, deps);
  } catch {
    // Swallow a transient render failure (e.g. while switching the active server); return no
    // tree for this frame so the next route/session/server event rebuilds the sidebar normally
    // instead of the host hiding the slot until the plugin reloads.
    return null;
  }
}

function renderSidebarInner(view: View, deps: RenderDeps): UiNode | null {
  const { services, stores, actions, changed, searchEditor } = deps;

  const archivedKeys = new Set(stringList(stores.archivedSessions.Get()));
  const listedSessions = listAllSessions(services);
  const rawSessions = listedSessions.filter((session) => session && !archivedKeys.has(sessionKeyOf(session)));
  const rawTopLevel = rawSessions.filter((session) => !session.parentId);
  if (rawTopLevel.length === 0) return null;
  let draftTabs: TabInfo[] = [];
  try {
    const listed = services.tabs && typeof services.tabs.List === "function" ? services.tabs.List() : [];
    if (Array.isArray(listed)) draftTabs = listed.filter((tab) => tab && tab.kind === "draft");
  } catch {
    draftTabs = [];
  }

  const hiddenMap = plainObject(stores.hidden.Get()) as HiddenMap;
  const showManagedSessions = stores.showManagedSessions.Get() === true;
  const mutedKeys = stringList(stores.mutedSessions.Get());
  const pinnedSessionKeys = stringList(stores.pinnedSessions.Get());
  const rowActions = stringList(stores.rowActions.Get());
  const hideAction = hideActionOrDefault(stores.hideAction.Get());
  const groupBy = groupByOrDefault(stores.groupBy.Get());
  const showTime = stores.showTime.Get() !== false;
  const projectLimit = parseShownLimit(stores.projectLimit.Get(), null);
  const showAllProjects = stores.projectListShowAll.Get() === true;
  const sessionLimit = parseShownLimit(stores.sessionLimit.Get(), SESSION_LIMIT);
  const projectDragHandles = stores.projectDragHandles.Get() !== false;
  const sessionDragHandles = stores.sessionDragHandles.Get() !== false;
  const pinnedSessionSection = stores.pinnedSessionSection.Get() === true;
  const pinnedProjectSection = stores.pinnedProjectSection.Get() === true;
  const projectStatusStyle = projectStatusStyleOrDefault(stores.projectStatusStyle.Get());
  const openCodeActions = openCodeActionsOrDefault(stores.opencodeActions.Get());
  const projectScroll = projectScrollOrDefault(stores.projectScroll.Get());
  let routeKind = "";
  try {
    routeKind = typeof services.app.Route === "function" ? services.app.Route()?.kind || "" : "";
  } catch {
    routeKind = "";
  }
  const renderNow = Date.now();
  const hiddenAmount = hiddenCount(rawSessions, hiddenMap, renderNow);
  const visibleAll = visibleSessions(rawSessions, hiddenMap, renderNow);
  const visibleForGroups = showManagedSessions ? visibleAll : visibleAll.filter((session) => !isManagedSession(session));
  if (visibleForGroups.filter((session) => session && !session.parentId).length === 0 && hiddenAmount === 0) return null;
  const all = groupSessions(visibleForGroups, mutedKeys, pinnedSessionKeys);
  actions.syncSessionProgress(rawTopLevel, routedSession(services));

  const baseVersion = [
    changed.Version(),
    stores.projectsCollapsed.Version(),
    stores.expanded.Version(),
    stores.pinned.Version(),
    stores.sortMode.Version(),
    stores.showAll.Version(),
    stores.pinnedSessions.Version(),
    stores.mutedSessions.Version(),
    stores.hidden.Version(),
    stores.groupBy.Version(),
    stores.showTime.Version(),
    stores.rowActions.Version(),
    stores.hideAction.Version(),
    stores.projectLimit.Version(),
    stores.projectListShowAll.Version(),
    stores.sessionLimit.Version(),
    stores.projectDragHandles.Version(),
    stores.sessionDragHandles.Version(),
    stores.pinnedSessionSection.Version(),
    stores.pinnedProjectSection.Version(),
    stores.projectStatusStyle.Version(),
    stores.opencodeActions.Version(),
    stores.projectScroll.Version(),
    stores.searchProject.Version(),
    stores.collapsedSections.Version(),
    stores.showManagedSessions.Version(),
    stores.archivedSessions.Version(),
  ].join(":");
  const infos = projectInfos(services.server, all, baseVersion);

  // Rebuild on every surface render: host drop zones register while the tree is built and are
  // pruned when a render skips them, so this subtree must not be wrapped in view.Memo.
  return (() => {
    const revealScroll = actions.consumeRevealScroll();
    const routed = routedSession(services);
    for (const group of all) {
      const entry = infos.get(group.key);
      applyProject(group, entry ? entry.info : null);
    }

    const expandedKeys = stringList(stores.expanded.Get());
    const pinnedKeys = stringList(stores.pinned.Get());
    const sort = sortModeOrDefault(stores.sortMode.Get());
    const showAllKeys = stringList(stores.showAll.Get());
    const collapsedSections = stringList(stores.collapsedSections.Get());
    const now = Date.now();
    const allProjects = sortProjects(all, pinnedKeys, sort);
    const projects =
      projectLimit == null || showAllProjects ? allProjects : allProjects.slice(0, projectLimit);
    const hiddenProjectAmount = allProjects.length - projects.length;

    const collapsed = stores.projectsCollapsed.Get() === true;
    const headerChildren: UiNode[] = [
      ui.frame(
        {
          key: "toggle",
          direction: "row",
          role: "button",
          label: collapsed ? "Show projects" : "Hide projects",
          grow: 1,
          minW: 0,
          h: 28,
          pl: 8,
          pr: 4,
          gap: 8,
          align: "center",
          radius: 6,
          hover: "surface-hover",
          press: "surface-press",
          hoverTransition: "instant",
          onContextMenu: view.Handler((event) => {
            void actions.openHeaderMenu(event);
          }),
          onPress: view.Handler(() => actions.toggleProjectsCollapsed()),
        },
        [
          ui.icon("folder", { key: "icon", size: 16, color: "text-faint" }),
          ui.text("Projects", { key: "label", size: 12, weight: "medium", color: "text-muted", tracking: 0.2, grow: 1 }),
        ],
      ),
    ];
    headerChildren.push(
      ui.iconButton({
        key: "project-sidebar-settings",
        icon: "settings-gear",
        variant: "ghost-muted",
        size: "small",
        label: "Project sidebar settings",
        help: "Project sidebar settings",
        onPress: view.Handler(() => {
          actions.openSettingsDialog();
        }),
      }),
    );
    if (!collapsed) {
      headerChildren.push(
        ui.iconButton({
          key: "project-sidebar-sort",
          icon: "sliders",
          variant: "ghost-muted",
          size: "small",
          label: "List options",
          help: "List options",
          onPress: view.Handler(() => {
            void actions.openOptionsMenu();
          }),
        }),
      );
    }
    const header = ui.row({ key: "header", w: "full", h: 28, pl: 0, pr: 4, gap: 2, align: "center" }, headerChildren);

    const projectEntry = (group: ProjectGroup): UiNode => {
      const isOpen = groupHasKey(group, expandedKeys);
      const isPinned = groupHasKey(group, pinnedKeys);
      const full = groupHasKey(group, showAllKeys);
      const searching = stores.searchProject.Get() === group.key;

      const finishedUnreadSessions = group.sessions.filter((session) => {
        if (sessionHasStateKey(mutedKeys, session)) return false;
        return actions.sessionProgress(session)?.finishedUnread === true;
      });
      const finishedUnreadCount = finishedUnreadSessions.length;
      const finishedErrorCount = finishedUnreadSessions.filter(
        (session) => actions.sessionProgress(session)?.finishedWithError === true,
      ).length;
      const finishedDots: UiNode[] = [];
      if (finishedUnreadCount > 0 && projectStatusStyle !== "off") {
        const finishedHelp =
          finishedUnreadCount + " finished session" + (finishedUnreadCount === 1 ? "" : "s");
        const unreadHelp =
          finishedUnreadCount + " unread finished session" + (finishedUnreadCount === 1 ? "" : "s");
        const errorHelp =
          finishedErrorCount + " finished with error" + (finishedErrorCount === 1 ? "" : "s");
        if (projectStatusStyle === "compact") {
          const failed = finishedErrorCount > 0;
          finishedDots.push(
            ui.box({
              key: failed ? "finished-error" : "finished",
              w: 6,
              h: 6,
              radius: 3,
              fill: failed ? DOT_FILL.error : DOT_FILL.finished,
              help: failed ? errorHelp : unreadHelp,
            }),
          );
        } else {
          finishedDots.push(
            ui.box({ key: "finished", w: 6, h: 6, radius: 3, fill: DOT_FILL.finished, help: finishedHelp }),
            ui.box({ key: "unread", w: 6, h: 6, radius: 3, fill: "accent", help: unreadHelp }),
          );
          if (finishedErrorCount > 0) {
            finishedDots.push(
              ui.box({ key: "finished-error", w: 6, h: 6, radius: 3, fill: DOT_FILL.error, help: errorHelp }),
            );
          }
        }
      }
      const remainingErrors = group.errors - (projectStatusStyle !== "off" ? finishedErrorCount : 0);

      const dots: UiNode[] = [];
      if (group.needs > 0) {
        dots.push(ui.box({ key: "needs", w: 6, h: 6, radius: 3, fill: DOT_FILL.needs, help: group.needs + " needing input" }));
      }
      if (group.busy > 0) {
        dots.push(ui.box({ key: "busy", w: 6, h: 6, radius: 3, fill: DOT_FILL.busy, help: group.busy + " working" }));
      }
      if (remainingErrors > 0) {
        dots.push(ui.box({ key: "error", w: 6, h: 6, radius: 3, fill: DOT_FILL.error, help: remainingErrors + " failed" }));
      }

      const statusNote =
        (group.needs > 0 ? ", needs input" : group.busy > 0 ? ", working" : "") +
        (finishedUnreadCount > 0
          ? ", " + finishedUnreadCount + " finished unread session" + (finishedUnreadCount === 1 ? "" : "s")
          : "");
      const pinProps: UiIconButtonProps = {
        key: "pin:" + group.key,
        icon: "pin",
        variant: "ghost-muted",
        size: "small",
        label: (isPinned ? "Unpin " : "Pin ") + group.name,
        help: isPinned ? "Unpin project" : "Pin project",
        pressed: isPinned,
        onPress: view.Handler(() => actions.togglePinProject(group)),
      };
      if (isPinned) pinProps.color = "accent";
      const projectHoverKey = "project:" + group.key;
      const projectHovered = actions.rowHovered(projectHoverKey);
      const projectOverlayWidth = 84 + (isPinned && projectDragHandles ? 22 : 0);

      const projectRow = ui.row(
        {
          key: "project:" + group.key,
          w: "full",
          h: 28,
          pl: 6,
          pr: 2,
          gap: 2,
          align: "center",
          radius: 6,
          hoverGroup: true,
          hover: "surface-hover",
          hoverTransition: "instant",
          onHover: view.Handler((event) => {
            actions.setRowHovered(projectHoverKey, event.entered === true);
          }),
        },
        present([
          ui.frame(
            {
              key: "main",
              direction: "row",
              role: "button",
              label: group.name + ", " + group.sessions.length + " sessions" + statusNote,
              grow: 1,
              minW: 0,
              h: 28,
              pl: 2,
              pr: 4,
              gap: 8,
              align: "center",
              radius: 6,
              press: "surface-press",
              onContextMenu: view.Handler((event) => {
                void actions.openProjectMenu(group, event);
              }),
              onPress: view.Handler(() => actions.toggleProject(group)),
            },
            present([
              projectTile(group, services.images),
              finishedDots.length > 0
                ? ui.row({ key: "finished-status", gap: 3, align: "center" }, finishedDots)
                : null,
              ui.text(group.name, {
                key: "name",
                size: 13,
                weight: "medium",
                color: "text-chrome",
                grow: 1,
                minW: 0,
                noWrap: true,
                truncate: true,
              }),
              dots.length > 0
                ? ui.row({ key: "dots", gap: 3, align: "center", opacity: projectHovered ? 0 : 1 }, dots)
                : null,
            ]),
          ),
          ui.row(
            {
              key: "pin-overlay",
              pin: { right: 2, top: 1, bottom: 1 },
              revealOnHover: true,
              align: "center",
              justify: "center",
              gap: 4,
              radius: 5,
              fill: "surface-hover",
              pl: 2,
              pr: 2,
            },
            present([
              ui.iconButton({
                key: "new-session:" + group.key,
                icon: "new-session",
                variant: "ghost-muted",
                size: "small",
                label: "New session in " + group.name,
                help: "New session",
                disabled: !group.directory,
                onPress: view.Handler(() => actions.newSessionProject(group)),
              }),
              ui.iconButton({
                key: "search-project:" + group.key,
                icon: "magnifying-glass",
                variant: "ghost-muted",
                size: "small",
                label: "Search sessions in " + group.name,
                help: "Search sessions",
                pressed: searching,
                onPress: view.Handler(() => actions.toggleProjectSearch(group)),
              }),
              isPinned && projectDragHandles
                ? dragGrip({
                    key: "drag-project:" + group.key,
                    group: "project-sidebar:pinned-projects",
                    data: groupStoredKey(group, pinnedKeys),
                    label: group.name,
                    helpLabel: "Drag " + group.name + " to reorder pinned projects",
                  })
                : null,
              ui.iconButton(pinProps),
            ]),
          ),
          projectHovered
            ? ui.box({ key: "hover-gutter", w: projectOverlayWidth, h: 28, shrink: false })
            : null,
        ]),
      );

      const projectRowNode = isPinned
        ? ui.dropZone(
            {
              key: "drop-project:" + group.key,
              group: "project-sidebar:pinned-projects",
              w: "full",
              onDrop: view.Handler((event) => {
                if (event.data) actions.reorderPinnedProject(event.data, groupStoredKey(group, pinnedKeys), event.placement || "before");
              }),
            },
            [projectRow],
          )
        : projectRow;

      const children: UiNode[] = [projectRowNode];
      const buildSessionRow = (session: Session, options?: { archived?: boolean; allowDrag?: boolean }): UiNode => {
        const archived = options?.archived === true;
        const allowDrag = options?.allowDrag !== false;
        const sessionKeyValue = sessionKeyOf(session);
        const storedSessionKey = sessionStoredKey(pinnedSessionKeys, session);
        const muted = sessionHasStateKey(mutedKeys, session);
        const pinnedSession = sessionHasStateKey(pinnedSessionKeys, session);
        const rowHovered = actions.rowHovered(sessionKeyValue);
        const progress = actions.sessionProgress(session);
        const finishedUnread = !archived && !muted && progress?.finishedUnread === true;
        const finishedWithError = finishedUnread && progress?.finishedWithError === true;
        const status = muted ? "idle" : statusOf(session);
        const dotState = archived ? "idle" : finishedUnread ? (finishedWithError ? "error" : "finished") : status;
        const isRouted = routed != null && routed.id === session.id && (routed.serverId || "local") === group.server;
        const ago = showTime ? timeAgo(updatedOf(session), now) : "";
        const title = session.title || "Untitled session";
        const rowLabel =
          title +
          ", " +
          STATUS_LABEL[dotState] +
          (archived ? ", archived" : "") +
          (pinnedSession ? ", pinned" : "") +
          (muted ? ", muted" : "") +
          (isRouted ? ", open" : "");

        const quickActions: UiNode[] = [];
        if (archived) {
          quickActions.push(
            ui.iconButton({
              key: "quick-restore:" + session.id,
              icon: "arrow-undo-down",
              variant: "ghost-muted",
              size: "small",
              label: "Restore " + title + " from archive",
              help: "Restore from archive",
              onPress: view.Handler(() => {
                actions.restoreSession(session);
              }),
            }),
          );
        }
        if (rowActions.includes("pin")) {
          const quickPin: UiIconButtonProps = {
            key: "quick-pin:" + session.id,
            icon: "pin",
            variant: "ghost-muted",
            size: "small",
            label: (pinnedSession ? "Unpin " : "Pin ") + title,
            help: pinnedSession ? "Unpin session" : "Pin session",
            pressed: pinnedSession,
            onPress: view.Handler(() => actions.togglePinSession(session)),
          };
          if (pinnedSession) quickPin.color = "accent";
          quickActions.push(ui.iconButton(quickPin));
        }
        if (rowActions.includes("hide") && hideAction !== "off") {
          quickActions.push(
            ui.iconButton({
              key: "quick-hide:" + session.id,
              icon: "outline-eye-slash",
              variant: "ghost-muted",
              size: "small",
              label: "Hide session",
              help: hideAction === "ask" ? "Hide…" : "Hide — " + HIDE_ACTION_LABEL[hideAction],
              onPress: view.Handler(() => {
                void actions.quickHide(session, "quick-hide:" + session.id);
              }),
            }),
          );
        }

        const hoverActions: UiNode[] = [];
        if (pinnedSession && sessionDragHandles && allowDrag) {
          hoverActions.push(
            dragGrip({
              key: "drag-session:" + session.id,
              group: "project-sidebar:pinned-sessions",
              data: storedSessionKey,
              label: title,
              helpLabel: "Drag " + title + " to reorder pinned sessions",
            }),
          );
        }
        hoverActions.push(...quickActions);
        const hasHoverActions = hoverActions.length > 0;

        return ui.row(
          {
            key: "session:" + session.id,
            w: "full",
            h: 28,
            pl: 0,
            pr: 0,
            gap: 4,
            align: "center",
            radius: 6,
            hoverGroup: true,
            hover: "surface-hover",
            hoverTransition: "instant",
            onHover: view.Handler((event) => {
              actions.setRowHovered(sessionKeyValue, event.entered === true);
            }),
          },
          present([
            ui.frame(
              {
                key: "main",
                direction: "row",
                role: "button",
                label: rowLabel,
                grow: 1,
                minW: 0,
                h: 28,
                pl: 8,
                pr: 8,
                gap: 6,
                align: "center",
                radius: 6,
                press: "surface-press",
                selected: isRouted,
                onContextMenu: view.Handler((event) => {
                  void actions.openSessionMenu(session, event, archived);
                }),
                onPress: view.Handler(() => actions.openSession(session)),
              },
              present([
                ui.box({ key: "guide", w: 1, h: 28, fill: "border-weak", shrink: false, ml: 8 }),
                ui.box({ key: "dot", w: 6, h: 6, radius: 3, fill: DOT_FILL[dotState], shrink: false }),
                ui.text(title, {
                  key: "title",
                  size: 13,
                  color: archived ? "text-weak" : isRouted ? "text-strong" : dotState === "idle" ? "text-base" : "text-chrome",
                  grow: 1,
                  minW: 0,
                  noWrap: true,
                  truncate: true,
                }),
                archived
                  ? ui.text("Archived", {
                      key: "archived",
                      size: 10,
                      color: "text-faint",
                      noWrap: true,
                      opacity: rowHovered && hasHoverActions ? 0 : 1,
                    })
                  : null,
                pinnedSession
                  ? ui.icon("pin", {
                      key: "pin",
                      size: 12,
                      color: "accent",
                      opacity: rowHovered && hasHoverActions ? 0 : 1,
                    })
                  : null,
                ago
                  ? ui.text(ago, {
                      key: "ago",
                      size: 11,
                      color: "text-faint",
                      tabular: true,
                      noWrap: true,
                      opacity: rowHovered && hasHoverActions ? 0 : 1,
                    })
                  : null,
              ]),
            ),
            hasHoverActions
              ? ui.row(
                  {
                    key: "quick",
                    pin: { right: 4, top: 1, bottom: 1 },
                    gap: 4,
                    align: "center",
                    justify: "center",
                    radius: 5,
                    fill: "surface-hover",
                    revealOnHover: true,
                  },
                  hoverActions,
                )
              : null,
          ]),
        );
      };

      const buildDraftRow = (tab: TabInfo): UiNode => {
        const title = String(tab.title || "").trim() || "New session";
        const selected = tab.active === true;
        return ui.row(
          {
            key: "draft:" + tab.id,
            w: "full",
            h: 28,
            pl: 0,
            pr: 0,
            gap: 4,
            align: "center",
            radius: 6,
            hoverGroup: true,
            hover: "surface-hover",
            hoverTransition: "instant",
          },
          present([
            ui.frame(
              {
                key: "main",
                direction: "row",
                role: "button",
                label: title + ", draft",
                grow: 1,
                minW: 0,
                h: 28,
                pl: 8,
                pr: 8,
                gap: 6,
                align: "center",
                radius: 6,
                press: "surface-press",
                selected,
                onPress: view.Handler(() => actions.focusDraftTab(tab.id)),
              },
              present([
                ui.box({ key: "guide", w: 1, h: 28, fill: "border-weak", shrink: false, ml: 8 }),
                ui.box({ key: "dot", w: 6, h: 6, radius: 3, fill: DOT_FILL.idle, shrink: false }),
                ui.text(title, {
                  key: "title",
                  size: 13,
                  color: selected ? "text-strong" : "text-base",
                  grow: 1,
                  minW: 0,
                  noWrap: true,
                  truncate: true,
                }),
                ui.text("Draft", { key: "draft", size: 10, color: "text-faint", noWrap: true }),
              ]),
            ),
            ui.iconButton({
              key: "draft-close:" + tab.id,
              icon: "close",
              variant: "ghost-muted",
              size: "small",
              label: "Close new session draft in " + group.name,
              help: "Close draft",
              onPress: view.Handler(() => actions.closeDraftTab(tab.id)),
            }),
          ]),
        );
      };

      if (isOpen) {
        if (searching) {
          const query = String(searchEditor && typeof searchEditor.Text === "function" ? searchEditor.Text() : "").trim();
          const lower = query.toLowerCase();
          const searchState = actions.projectSearchState(group.key);
          const searchField = searchEditor
            ? ui.field({
                key: "project-search-field:" + group.key,
                editor: searchEditor,
                icon: "magnifying-glass",
                placeholder: "Search sessions in " + group.name,
                label: "Search sessions in " + group.name,
                clearable: query.length > 0,
                keys: ["Escape"],
                size: "small",
                grow: 1,
                minW: 0,
              })
            : ui.text("Search unavailable", { key: "unavailable", size: 12, color: "text-weak", grow: 1 });
          children.push(
            ui.row({ key: "project-search:" + group.key, w: "full", h: 30, pl: NESTED_INSET, pr: 4, gap: 4, align: "center" }, [
              searchField,
              ui.iconButton({
                key: "project-search-close:" + group.key,
                icon: "close",
                variant: "ghost-muted",
                size: "small",
                label: "Close session search in " + group.name,
                help: "Close search",
                onPress: view.Handler(() => actions.closeProjectSearch()),
              }),
            ]),
          );

          const combined: Array<{ session: Session; archived: boolean }> = [];
          const seen = new Set<string>();
          for (const session of group.sessions) {
            const title = String(session.title || "Untitled session");
            if (query && !title.toLowerCase().includes(lower)) continue;
            const key = sessionKeyOf(session);
            if (seen.has(key)) continue;
            seen.add(key);
            combined.push({ session, archived: false });
          }
          if (searchState) {
            for (const session of searchState.results) {
              const key = sessionKeyOf(session);
              if (seen.has(key)) continue;
              if (!showManagedSessions && isManagedSession(session)) continue;
              if (isHiddenSpec(hiddenSpecFor(hiddenMap, session), session, now)) continue;
              seen.add(key);
              combined.push({ session, archived: searchState.archived[key] === true });
            }
          }

          let statusText = "";
          let statusColor: SemanticToken = "text-faint";
          if (searchState?.loading) {
            statusText = "Searching older sessions…";
          } else if (searchState?.error) {
            statusText = "Older sessions unavailable: " + searchState.error;
            statusColor = "status-danger";
          } else {
            statusText = combined.length + " session" + (combined.length === 1 ? "" : "s") + " found";
          }
          children.push(
            ui.row({ key: "project-search-status:" + group.key, w: "full", h: 22, pl: NESTED_INSET, pr: 8, gap: 4, align: "center" }, [
              ui.text(statusText, { key: "label", size: 11, color: statusColor, grow: 1, minW: 0, noWrap: true, truncate: true }),
            ]),
          );
          if (combined.length === 0 && !searchState?.loading && !searchState?.error) {
            children.push(
              ui.row({ key: "project-search-empty:" + group.key, w: "full", h: 26, pl: NESTED_INSET, pr: 8, align: "center" }, [
                ui.text(query ? 'No sessions match "' + query + '"' : "No sessions in this project", {
                  key: "label",
                  size: 12,
                  color: "text-weak",
                  wrap: true,
                }),
              ]),
            );
          }
          for (const item of combined) {
            children.push(buildSessionRow(item.session, { archived: item.archived, allowDrag: false }));
          }
          if (searchState?.nextCursor) {
            children.push(
              ui.row(
                {
                  key: "project-search-more:" + group.key,
                  role: "button",
                  label: "Load more matching sessions in " + group.name,
                  h: 26,
                  w: "full",
                  pl: NESTED_INSET,
                  pr: 8,
                  gap: 6,
                  align: "center",
                  radius: 6,
                  hover: "surface-hover",
                  press: "surface-press",
                  hoverTransition: "instant",
                  onPress: view.Handler(() => actions.loadMoreProjectSearch()),
                },
                [ui.text(searchState.loading ? "Loading…" : "Load more", { key: "label", size: 12, color: "text-weak" })],
              ),
            );
          }
        } else {
          const groupDirectory = normalizeDirectory(group.directory);
          for (const tab of draftTabs) {
            const tabDirectory = normalizeDirectory(tab.directory);
            if ((tab.server || "local") !== group.server || tabDirectory.length === 0 || tabDirectory !== groupDirectory) continue;
            children.push(buildDraftRow(tab));
          }
          const visible = full || sessionLimit == null ? group.sessions : group.sessions.slice(0, sessionLimit);
          const pinOf = (session: Session): boolean => sessionHasStateKey(pinnedSessionKeys, session);
          const visiblePinned = visible.filter(pinOf);
          const visibleOther = visible.filter((session) => !pinOf(session));
          const visiblePinnedCount = visiblePinned.length;
          const visibleOtherCount = visibleOther.length;
          const pushSession = (session: Session): void => {
            const sessionKeyValue = sessionStoredKey(pinnedSessionKeys, session);
            const sessionRowNode = buildSessionRow(session);
            if (sessionHasStateKey(pinnedSessionKeys, session)) {
              children.push(
                ui.dropZone(
                  {
                    key: "drop-session:" + session.id,
                    group: "project-sidebar:pinned-sessions",
                    w: "full",
                    onDrop: view.Handler((event) => {
                      if (event.data) actions.reorderPinnedSession(event.data, sessionKeyValue, event.placement || "before");
                    }),
                  },
                  [sessionRowNode],
                ),
              );
            } else {
              children.push(sessionRowNode);
            }
          };
          if (pinnedSessionSection && visiblePinnedCount > 0) {
            const pinnedSectionKey = "sessions:" + group.key + ":pinned";
            const otherSectionKey = "sessions:" + group.key + ":other";
            const pinnedPortableKey = "sessions:" + group.portableKey + ":pinned";
            const otherPortableKey = "sessions:" + group.portableKey + ":other";
            const pinnedCollapsed = collapsedSections.includes(pinnedSectionKey) || collapsedSections.includes(pinnedPortableKey);
            const otherCollapsed = collapsedSections.includes(otherSectionKey) || collapsedSections.includes(otherPortableKey);
            children.push(
              sessionSectionHeading(view, "pinned", group.key, "Pinned", visiblePinnedCount, pinnedCollapsed, () =>
                actions.toggleSectionCollapsed(pinnedSectionKey, pinnedPortableKey),
              ),
            );
            if (!pinnedCollapsed) for (const session of visiblePinned) pushSession(session);
            if (visibleOtherCount > 0) {
              children.push(
                sessionSectionHeading(view, "sessions", group.key, "Sessions", visibleOtherCount, otherCollapsed, () =>
                  actions.toggleSectionCollapsed(otherSectionKey, otherPortableKey),
                ),
              );
              if (!otherCollapsed) for (const session of visibleOther) pushSession(session);
            }
          } else {
            for (const session of visible) pushSession(session);
          }
          const remaining = group.sessions.length - visible.length;
          if (remaining > 0) {
            children.push(
              ui.row(
                {
                  key: "more:" + group.key,
                  role: "button",
                  label: "Show " + remaining + " more sessions in " + group.name,
                  h: 26,
                  w: "full",
                  pl: NESTED_INSET,
                  pr: 8,
                  gap: 6,
                  align: "center",
                  radius: 6,
                  hover: "surface-hover",
                  press: "surface-press",
                  hoverTransition: "instant",
                  onPress: view.Handler(() => actions.toggleShowAll(group)),
                },
                [ui.text("Show " + remaining + " more", { size: 12, color: "text-weak" })],
              ),
            );
          }
          if (full && sessionLimit != null && group.sessions.length > sessionLimit) {
            children.push(
              ui.row(
                {
                  key: "less:" + group.key,
                  role: "button",
                  label: "Show less sessions in " + group.name,
                  h: 26,
                  w: "full",
                  pl: NESTED_INSET,
                  pr: 8,
                  gap: 6,
                  align: "center",
                  radius: 6,
                  hover: "surface-hover",
                  press: "surface-press",
                  hoverTransition: "instant",
                  onPress: view.Handler(() => actions.toggleShowAll(group)),
                },
                [ui.text("Show less", { size: 12, color: "text-weak" })],
              ),
            );
          }
        }
      }
      return ui.col({ key: "group:" + group.key, w: "full", gap: 1 }, children);
    };

    const projectNodes: UiNode[] = [];
    const pushProject = (group: ProjectGroup): void => {
      projectNodes.push(projectEntry(group));
    };
    const renderProjects = (entries: ProjectGroup[], scope: string | null): void => {
      if (groupBy === "status") {
        for (const bucket of GROUP_BUCKET_ORDER) {
          const bucketProjects = entries.filter((group) => projectBucket(group) === bucket);
          if (bucketProjects.length === 0) continue;
          const bucketKey = scope ? "bucket:" + scope + ":" + bucket : "bucket:" + bucket;
          projectNodes.push(
            ui.row({ key: bucketKey, w: "full", h: 24, pl: 8, pr: 8, gap: 4, align: "center" }, [
              ui.text(GROUP_BUCKET_LABEL[bucket], {
                key: "label",
                size: 12,
                weight: "medium",
                color: "text-muted",
                tracking: 0.2,
                grow: 1,
              }),
              ui.text(String(bucketProjects.length), { key: "count", size: 11, color: "text-faint", tabular: true }),
            ]),
          );
          for (const group of bucketProjects) pushProject(group);
        }
      } else {
        for (const group of entries) pushProject(group);
      }
    };
    const renderScopedProjects = (entries: ProjectGroup[], scope: string | null, serverName: string | null): void => {
      const headingPrefix = scope ? scope + ":" : "";
      const collapsedPrefix = scope ? "projects:" + scope + ":" : "projects:";
      const pinnedSectionKey = collapsedPrefix + "pinned";
      const otherSectionKey = collapsedPrefix + "other";
      const portablePrefix = scope && serverName ? "projects-server:" + serverName + ":" : "";
      const pinnedPortableKey = portablePrefix ? portablePrefix + "pinned" : "";
      const otherPortableKey = portablePrefix ? portablePrefix + "other" : "";
      const visiblePinnedProjects = pinnedProjectSection
        ? entries.filter((group) => groupHasKey(group, pinnedKeys))
        : [];
      const visibleOtherProjects = pinnedProjectSection
        ? entries.filter((group) => !groupHasKey(group, pinnedKeys))
        : entries;
      if (pinnedProjectSection && visiblePinnedProjects.length > 0) {
        const pinnedCollapsed =
          collapsedSections.includes(pinnedSectionKey) || (pinnedPortableKey !== "" && collapsedSections.includes(pinnedPortableKey));
        const otherCollapsed =
          collapsedSections.includes(otherSectionKey) || (otherPortableKey !== "" && collapsedSections.includes(otherPortableKey));
        projectNodes.push(
          projectSectionHeading(view, headingPrefix + "pinned", "Pinned", visiblePinnedProjects.length, pinnedCollapsed, () =>
            actions.toggleSectionCollapsed(pinnedSectionKey, pinnedPortableKey || undefined),
          ),
        );
        if (!pinnedCollapsed) for (const group of visiblePinnedProjects) pushProject(group);
        if (visibleOtherProjects.length > 0) {
          projectNodes.push(
            projectSectionHeading(view, headingPrefix + "projects", "Projects", visibleOtherProjects.length, otherCollapsed, () =>
              actions.toggleSectionCollapsed(otherSectionKey, otherPortableKey || undefined),
            ),
          );
          if (!otherCollapsed) renderProjects(visibleOtherProjects, scope);
        }
      } else {
        renderProjects(entries, scope);
      }
    };
    const serverSections = groupProjectsByServer(projects, services.servers);
    if (serverSections.length > 1) {
      for (const section of serverSections) {
        const display = serverDisplay(services.servers, section.server);
        const sectionKey = "server:" + section.server;
        const sectionPortableKey = "server-name:" + display.name;
        const sectionCollapsed = collapsedSections.includes(sectionKey) || collapsedSections.includes(sectionPortableKey);
        projectNodes.push(
          serverSectionHeading(
            view,
            section.server,
            display.name,
            display.label,
            section.projects.length,
            sectionCollapsed,
            () => actions.toggleSectionCollapsed(sectionKey, sectionPortableKey),
          ),
        );
        if (!sectionCollapsed) renderScopedProjects(section.projects, section.server, display.name);
      }
    } else {
      renderScopedProjects(projects, null, null);
    }

    if (hiddenProjectAmount > 0) {
      projectNodes.push(
        ui.row(
          {
            key: "projects-more",
            role: "button",
            label: "Show " + hiddenProjectAmount + " more project" + (hiddenProjectAmount === 1 ? "" : "s"),
            h: 28,
            w: "full",
            pl: 8,
            pr: 8,
            gap: 6,
            align: "center",
            radius: 6,
            hover: "surface-hover",
            press: "surface-press",
            hoverTransition: "instant",
            onPress: view.Handler(() => actions.toggleProjectListShowAll()),
          },
          [
            ui.text("Show " + hiddenProjectAmount + " more", {
              key: "label",
              size: 12,
              color: "text-weak",
            }),
          ],
        ),
      );
    }

    const listChildren: UiNode[] =
      projectNodes.length > 0
        ? projectNodes
        : [
            ui.row(
              {
                key: "all-hidden",
                role: "button",
                label: "Show " + hiddenAmount + " hidden sessions",
                h: 28,
                w: "full",
                pl: 8,
                pr: 8,
                gap: 6,
                align: "center",
                radius: 6,
                hover: "surface-hover",
                press: "surface-press",
                hoverTransition: "instant",
                onPress: view.Handler(() => actions.showAllHidden()),
              },
              [
                ui.text("Show " + hiddenAmount + " hidden session" + (hiddenAmount === 1 ? "" : "s"), {
                  size: 12,
                  color: "text-weak",
                }),
              ],
            ),
          ];

    const actionRows = (): UiNode =>
      ui.col(
        {
          key: "opencode-actions",
          w: "full",
          gap: 3,
          mt: openCodeActions === "inside" ? 4 : openCodeActions === "below" ? 6 : 0,
          mb: openCodeActions === "inside" ? 4 : openCodeActions === "above" ? 6 : 0,
        },
        [
          openCodeActionRow(view, "opencode-new-session", "New session", "new-session", false, () =>
            actions.openNewSession(),
          ),
          openCodeActionRow(view, "opencode-home", "Home", "sessions-stack", routeKind === "home", () =>
            actions.openHome(),
          ),
          openCodeActionRow(view, "opencode-search", "Search sessions", "magnifying-glass", false, () =>
            actions.openSessionSearch(),
          ),
          openCodeActionRow(view, "opencode-automations", "Automations", "clock", routeKind === "automations", () =>
            actions.toggleAutomations(),
          ),
        ],
      );

    const bodyChildren: UiNode[] = [];
    if (openCodeActions === "above") bodyChildren.push(actionRows());
    bodyChildren.push(header);
    if (openCodeActions === "inside") bodyChildren.push(actionRows());
    const showAllActive = showAllKeys.length > 0 || showAllProjects;
    const pageScroll = view.Handler((event) => {
      const progress =
        typeof event.fy === "number"
          ? event.fy
          : typeof event.y === "number" && typeof event.maxY === "number" && event.maxY > 0
            ? event.y / event.maxY
            : 0;
      if (progress >= 0.9) actions.loadMoreProjectSearch();
    });
    if (!collapsed) {
      if (projectScroll === "list") {
        const listKey = showAllActive
          ? "list-show-all:" + showAllKeys.join(",") + ":" + (showAllProjects ? "projects" : "sessions")
          : "list";
        bodyChildren.push(
          ui.col(
            {
              key: listKey,
              w: "full",
              maxH: 360,
              shrink: true,
              minH: 0,
              scrollY: true,
              stickBottom: revealScroll,
              onScroll: pageScroll,
            },
            listChildren,
          ),
        );
      } else {
        bodyChildren.push(ui.col({ key: "list", w: "full" }, listChildren));
      }
    }
    if (openCodeActions === "below") bodyChildren.push(actionRows());

    if (projectScroll === "window") {
      const sectionKey = showAllActive
        ? "project-sidebar-show-all:" + showAllKeys.join(",") + ":" + (showAllProjects ? "projects" : "sessions")
        : "project-sidebar";
      return ui.col(
        {
          key: sectionKey,
          w: "full",
          maxH: projectsSectionMaxHeight(services),
          shrink: true,
          minH: 0,
          scrollY: true,
          stickBottom: revealScroll,
          onScroll: pageScroll,
          gap: 1,
          pt: 2,
          pb: 4,
        },
        bodyChildren,
      );
    }
    return ui.col({ key: "project-sidebar", w: "full", gap: 1, pt: 2, pb: 4 }, bodyChildren);
  })();
}
