// Plugin settings: the dedicated Project sidebar page in Settings and the header settings modal.

import ui from "@opencode/ui";
import {
  openCodeActionsOrDefault,
  placementOrDefault,
  projectScrollOrDefault,
  projectStatusStyleOrDefault,
} from "./constants";
import { optionalService } from "./state";
import type { Services, Stores } from "./state";
import type { SyncController } from "./sync";
import { createUpdater, PLUGIN_REPO_URL, PLUGIN_VERSION } from "./update";
import type { UpdateActivity, Updater } from "./update";

export const SETTINGS_DIALOG_ID = "settings";

const PLACEMENT_OPTIONS: UiSelectOption[] = [
  { value: "header", label: "Header (top of sidebar)" },
  { value: "footer", label: "Footer (below native session list)" },
];

const PRESET_LIMITS: readonly number[] = [3, 6, 9, 12, 15];

interface LimitTools {
  prompt(options: {
    title: string;
    initial: string;
    placeholder: string;
    confirmLabel: string;
    cancelLabel: string;
  }): Promise<string | null>;
  error(title: string, description: string): void;
}

function limitValue(raw: unknown, fallback: string): string {
  if (raw === "all") return "all";
  const text = String(raw ?? "").trim();
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    if (Number.isInteger(n) && n > 0) return String(n);
  }
  return fallback;
}

function limitOptions(noun: string): UiSelectOption[] {
  return [
    ...PRESET_LIMITS.map((n) => ({ value: String(n), label: n + " " + noun })),
    { value: "all", label: "All " + noun },
  ];
}

async function customLimit(tools: LimitTools, current: string, noun: string): Promise<string | null> {
  const entered = await tools.prompt({
    title: "Custom " + noun + " shown",
    initial: /^\d+$/.test(current) ? current : "3",
    placeholder: "Whole number",
    confirmLabel: "Use value",
    cancelLabel: "Cancel",
  });
  if (entered == null) return null;
  const text = String(entered).trim();
  const n = /^\d+$/.test(text) ? Number(text) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 999) {
    tools.error("Invalid number", "Enter a whole number between 1 and 999.");
    return null;
  }
  return String(n);
}

const PROJECT_STATUS_OPTIONS: UiSelectOption[] = [
  { value: "detailed", label: "Detailed (2-3 dots)" },
  { value: "compact", label: "Compact (1 dot)" },
  { value: "off", label: "Off" },
];

const OPENCODE_ACTIONS_OPTIONS: UiSelectOption[] = [
  { value: "off", label: "Off" },
  { value: "inside", label: "Inside Projects" },
  { value: "below", label: "Below Projects" },
  { value: "above", label: "Above Projects" },
];

const PROJECT_SCROLL_OPTIONS: UiSelectOption[] = [
  { value: "window", label: "Whole section" },
  { value: "list", label: "List only" },
  { value: "full", label: "Full height (no scroll)" },
];

const ABOUT_AUTHOR = "Omid Reza Keshtkar";
const ABOUT_LINKEDIN = "https://www.linkedin.com/in/omid-reza-keshtkar/";
const ABOUT_WEBSITE = "https://omidrezakeshtkar.dev";
const ABOUT_EMAIL = "omidrezakeshtkar@outlook.com";

const TEXTS = {
  placement: {
    title: "Sidebar position",
    description: "Header or footer placement.",
  },
  opencodeActions: {
    title: "OpenCode actions",
    description: "New session, Home, Search, Automations in the plugin.",
  },
  projectScroll: {
    title: "Projects scroll",
    description: "Scroll the whole section, only the list, or keep full height.",
  },
  projectLimit: {
    title: "Projects shown",
    description: "How many projects the list shows.",
  },
  projectDragHandles: {
    title: "Project drag handles",
    description: "Show grip on pinned project rows.",
  },
  pinnedProjectSection: {
    title: "Pinned projects section",
    description: "Pinned and Projects headings.",
  },
  projectStatus: {
    title: "Project status style",
    description: "Finished session marker style.",
  },
  sessionLimit: {
    title: "Sessions per project",
    description: "Sessions shown before Show more.",
  },
  pinnedSessionSection: {
    title: "Pinned sessions section",
    description: "Pinned and Sessions headings.",
  },
  sessionDragHandles: {
    title: "Session drag handles",
    description: "Show grip on pinned session rows.",
  },
  managedSessions: {
    title: "Show managed sessions",
    description: "Show OpenCode-managed sessions such as Memory maintenance.",
  },
  syncEnabled: {
    title: "Sync plugin state",
    description: "Share pins, hidden sessions, and settings through OpenCode's server connection.",
  },
  syncStatus: {
    title: "Sync status",
    description: "Synced with this computer's server unless a connected server offers sync.",
  },
};

const optionValue = (raw: unknown, options: UiSelectOption[], fallback: string): string =>
  options.some((option) => option.value === raw) ? (raw as string) : fallback;

function placementControl(view: View, key: string, stores: Stores): UiNode {
  const value = optionValue(stores.placement.Get(), PLACEMENT_OPTIONS, "header");
  return ui.select({
    key,
    value: placementOrDefault(value),
    options: PLACEMENT_OPTIONS,
    onChange: view.Handler((event) => {
      stores.placement.Set(optionValue(event.value, PLACEMENT_OPTIONS, "header"));
    }),
  });
}

function limitControl(
  view: View,
  key: string,
  stores: Stores,
  kind: "project" | "session",
  tools: LimitTools,
): UiNode {
  const fallback = kind === "project" ? "all" : "3";
  const raw = kind === "project" ? stores.projectLimit.Get() : stores.sessionLimit.Get();
  const current = limitValue(raw, fallback);
  const noun = kind === "project" ? "projects" : "sessions";
  const options = limitOptions(noun);
  const apply = (next: string): void => {
    if (kind === "project") {
      stores.projectLimit.Set(next);
      stores.projectListShowAll.Set(false);
    } else {
      stores.sessionLimit.Set(next);
      stores.showAll.Set([]);
    }
  };
  return ui.row({ key: key + "-row", gap: 4, align: "center" }, [
    ui.select({
      key,
      value: current,
      placeholder: current + " " + noun,
      options,
      onChange: view.Handler(async (event) => {
        const picked = String(event.value ?? "");
        if (picked === "all" || options.some((option) => option.value === picked)) {
          apply(picked);
        } else {
          apply(fallback);
        }
      }),
    }),
    ui.button({
      key: key + "-custom",
      text: "Custom",
      variant: "ghost",
      size: "small",
      label: "Custom " + noun + " shown",
      help: "Custom " + noun + " shown",
      onPress: view.Handler(async () => {
        const custom = await customLimit(tools, current, noun);
        if (custom != null) apply(custom);
      }),
    }),
  ]);
}

function projectStatusStyleControl(view: View, key: string, stores: Stores): UiNode {
  const value = projectStatusStyleOrDefault(stores.projectStatusStyle.Get());
  return ui.select({
    key,
    value,
    options: PROJECT_STATUS_OPTIONS,
    onChange: view.Handler((event) => {
      stores.projectStatusStyle.Set(optionValue(event.value, PROJECT_STATUS_OPTIONS, "detailed"));
    }),
  });
}

function openCodeActionsControl(view: View, key: string, stores: Stores): UiNode {
  const value = openCodeActionsOrDefault(stores.opencodeActions.Get());
  return ui.select({
    key,
    value,
    options: OPENCODE_ACTIONS_OPTIONS,
    onChange: view.Handler((event) => {
      stores.opencodeActions.Set(optionValue(event.value, OPENCODE_ACTIONS_OPTIONS, "off"));
    }),
  });
}

function projectScrollControl(view: View, key: string, stores: Stores): UiNode {
  const value = projectScrollOrDefault(stores.projectScroll.Get());
  const select = ui.select({
    key,
    value,
    options: PROJECT_SCROLL_OPTIONS,
    onChange: view.Handler((event) => {
      stores.projectScroll.Set(optionValue(event.value, PROJECT_SCROLL_OPTIONS, "window"));
    }),
  });
  if (value !== "full") return select;
  return ui.col({ key: key + "-wrap", w: 180, gap: 4, align: "end" }, [
    select,
    ui.text("Full height has no scroll; use Whole section or List only when the list exceeds the window.", {
      key: key + "-tip",
      w: "full",
      size: 11,
      color: "text-weak",
      wrap: true,
    }),
  ]);
}



function booleanControl(view: View, key: string, label: string, checked: boolean, onChange: (checked: boolean) => void): UiNode {
  return ui.switch({
    key,
    label,
    checked,
    onChange: view.Handler((event) => {
      onChange(event.checked === true);
    }),
  });
}

function projectSettingsRows(view: View, stores: Stores, prefix: string, tools: LimitTools): UiNode[] {
  return [
    ui.settingsRow(
      { id: prefix + "-placement", ...TEXTS.placement },
      placementControl(view, prefix + "-placement-control", stores),
    ),
    ui.settingsRow(
      { id: prefix + "-project-limit", ...TEXTS.projectLimit },
      limitControl(view, prefix + "-project-limit-control", stores, "project", tools),
    ),
    ui.settingsRow(
      { id: prefix + "-project-drag-handles", ...TEXTS.projectDragHandles },
      booleanControl(
        view,
        prefix + "-project-drag-handles-control",
        TEXTS.projectDragHandles.title,
        stores.projectDragHandles.Get() !== false,
        (checked) => stores.projectDragHandles.Set(checked),
      ),
    ),
    ui.settingsRow(
      { id: prefix + "-pinned-project-section", ...TEXTS.pinnedProjectSection },
      booleanControl(
        view,
        prefix + "-pinned-project-section-control",
        TEXTS.pinnedProjectSection.title,
        stores.pinnedProjectSection.Get() === true,
        (checked) => stores.pinnedProjectSection.Set(checked),
      ),
    ),
    ui.settingsRow(
      { id: prefix + "-project-status-style", ...TEXTS.projectStatus },
      projectStatusStyleControl(view, prefix + "-project-status-style-control", stores),
    ),
    ui.settingsRow(
      { id: prefix + "-opencode-actions", ...TEXTS.opencodeActions },
      openCodeActionsControl(view, prefix + "-opencode-actions-control", stores),
    ),
    ui.settingsRow(
      { id: prefix + "-project-scroll", ...TEXTS.projectScroll },
      projectScrollControl(view, prefix + "-project-scroll-control", stores),
    ),
  ];
}

function sessionSettingsRows(view: View, stores: Stores, prefix: string, tools: LimitTools): UiNode[] {
  return [
    ui.settingsRow(
      { id: prefix + "-session-limit", ...TEXTS.sessionLimit },
      limitControl(view, prefix + "-session-limit-control", stores, "session", tools),
    ),
    ui.settingsRow(
      { id: prefix + "-pinned-session-section", ...TEXTS.pinnedSessionSection },
      booleanControl(
        view,
        prefix + "-pinned-session-section-control",
        TEXTS.pinnedSessionSection.title,
        stores.pinnedSessionSection.Get() === true,
        (checked) => stores.pinnedSessionSection.Set(checked),
      ),
    ),
    ui.settingsRow(
      { id: prefix + "-session-drag-handles", ...TEXTS.sessionDragHandles },
      booleanControl(
        view,
        prefix + "-session-drag-handles-control",
        TEXTS.sessionDragHandles.title,
        stores.sessionDragHandles.Get() !== false,
        (checked) => stores.sessionDragHandles.Set(checked),
      ),
    ),
    ui.settingsRow(
      { id: prefix + "-show-managed-sessions", ...TEXTS.managedSessions },
      booleanControl(
        view,
        prefix + "-show-managed-sessions-control",
        TEXTS.managedSessions.title,
        stores.showManagedSessions.Get() === true,
        (checked) => stores.showManagedSessions.Set(checked),
      ),
    ),
  ];
}

function syncTargetName(services: Services | undefined, key: string): string {
  const normalized = String(key || "local").trim() || "local";
  try {
    const listed = services?.servers && typeof services.servers.List === "function" ? services.servers.List() : [];
    if (Array.isArray(listed)) {
      const info = listed.find((item) => item && item.key === normalized);
      if (info) {
        const name = String(info.name || "").trim();
        if (name) return name;
      }
    }
  } catch {
    // Server list is optional on older hosts.
  }
  return normalized === "local" ? "This Computer" : normalized;
}

function syncSettingsRows(
  view: View,
  stores: Stores,
  prefix: string,
  services: Services | undefined,
  sync: SyncController | undefined,
): UiNode[] {
  const status = (sync && sync.status ? sync.status() : stores.syncStatus.Get()) || { phase: "off", message: "Off" };
  const enabled = stores.syncEnabled.Get() === true;
  const targetKey = String(stores.syncServer.Get() || "local").trim() || "local";
  const targetName = syncTargetName(services, targetKey);
  const offerStore = (stores as any).syncOffer;
  const offer = (offerStore && typeof offerStore.Get === "function" ? offerStore.Get() : null) as
    | { serverKey?: string; serverName?: string; revision?: number }
    | null;
  const offerAvailable = !!offer && typeof offer.serverKey === "string" && (!enabled || offer.serverKey !== targetKey);
  const color: SemanticToken = status.phase === "error" ? "status-danger" : "text-weak";
  const statusText = enabled ? targetName + " · " + (status.message || "Off") : status.message || "Off";
  const statusControls: UiNode[] = [
    ui.text(statusText, {
      key: prefix + "-sync-status-text",
      size: 12,
      color,
      wrap: true,
      grow: 1,
    }),
  ];
  if (offerAvailable && offer) {
    statusControls.push(
      ui.button({
        key: prefix + "-sync-offer",
        text: enabled ? "Switch sync" : "Enable sync",
        variant: "primary",
        size: "small",
        label: (enabled ? "Switch sync to " : "Enable sync from ") + String(offer.serverName || offer.serverKey || ""),
        onPress: view.Handler(() => {
          if (sync) sync.acceptOffer();
        }),
      }),
    );
  } else {
    statusControls.push(
      ui.button({
        key: prefix + "-sync-now",
        text: "Sync now",
        variant: "outline",
        size: "small",
        label: "Sync now",
        disabled: !sync || !enabled,
        onPress: view.Handler(async () => {
          if (sync) await sync.syncNow();
        }),
      }),
    );
  }
  return [
    ui.settingsRow(
      { id: prefix + "-sync-enabled", ...TEXTS.syncEnabled },
      booleanControl(
        view,
        prefix + "-sync-enabled-control",
        TEXTS.syncEnabled.title,
        enabled,
        (checked) => stores.syncEnabled.Set(checked),
      ),
    ),
    ui.settingsRow(
      {
        id: prefix + "-sync-status",
        title: TEXTS.syncStatus.title,
        description:
          offerAvailable && offer
            ? "Server " + String(offer.serverName || offer.serverKey || "") + " has Project sidebar sync (revision " + String(offer.revision || 0) + ")."
            : TEXTS.syncStatus.description,
      },
      ui.row({ key: prefix + "-sync-status-row", gap: 6, align: "center" }, statusControls),
    ),
  ];
}

function aboutList(view: View, key: string, openLink: (event: UiEvent) => void, titled = true): UiNode {
  const line = (k: string, label: string, value: string, href: string): UiNode =>
    ui.rich(
      [
        label + ": ",
        { text: value, href, underline: true, color: "text-interactive" },
      ],
      { key: k, size: 12, color: "text-weak", wrap: true, selectable: true, onLink: view.Handler(openLink) },
    );
  return ui.settingsList(titled ? { key, title: "About" } : { key }, [
    ui.col({ key: key + "-content", w: "full", py: 14, gap: 6 }, [
      ui.text(ABOUT_AUTHOR, { key: key + "-name", size: 13, weight: "semibold", color: "text-strong" }),
      line(key + "-linkedin", "LinkedIn", ABOUT_LINKEDIN, ABOUT_LINKEDIN),
      line(key + "-website", "Website", ABOUT_WEBSITE, ABOUT_WEBSITE),
      line(key + "-email", "Feedback", ABOUT_EMAIL, "mailto:" + ABOUT_EMAIL),
    ]),
  ]);
}

function updateCard(view: View, key: string, updater: Updater, openLink: (event: UiEvent) => void, titled = true): UiNode {
  const status = updater.status();
  const activity = updater.activity();
  const busy = updater.busy();
  const canInstall = typeof updater.canInstall === "function" ? updater.canInstall() : true;
  return ui.settingsList(titled ? { key, title: "Updates" } : { key }, [
    ui.col({ key: key + "-content", w: "full", py: 14, gap: 8 }, [
      ui.text("Version " + PLUGIN_VERSION, { key: key + "-version", size: 12, color: "text-weak" }),
      ui.text(status.text, { key: key + "-status", size: 12, color: status.color, wrap: true }),
      ui.row({ key: key + "-actions", gap: 8, align: "center" }, [
        ui.button({
          key: key + "-check",
          text: "Check for updates",
          variant: "outline",
          size: "small",
          label: "Check for updates",
          loading: activity.phase === "checking",
          disabled: busy,
          onPress: view.Handler(async () => {
            await updater.check();
          }),
        }),
        ui.button({
          key: key + "-install",
          text: "Update from GitHub",
          variant: "primary",
          size: "small",
          label: "Update from GitHub",
          loading: activity.phase === "updating",
          disabled: busy || !canInstall,
          onPress: view.Handler(async () => {
            await updater.update();
          }),
        }),
      ]),
      ...(canInstall
        ? []
        : [
            ui.text("Installing updates is available in OpenCode Desktop; checking for updates still works here.", {
              key: key + "-desktop-only",
              size: 12,
              color: "text-weak",
              wrap: true,
            }),
          ]),
      ui.rich(
        [
          "Repository: ",
          { text: "github.com/omidnw/project-navigator", href: PLUGIN_REPO_URL, underline: true, color: "text-interactive" },
        ],
        { key: key + "-repo", size: 12, color: "text-weak", wrap: true, selectable: true, onLink: view.Handler(openLink) },
      ),
    ]),
  ]);
}

type SettingsTab = "projects" | "sessions" | "sync" | "about";

function settingsTabValue(raw: unknown): SettingsTab {
  return raw === "sessions" || raw === "sync" || raw === "about" ? raw : "projects";
}

const SETTINGS_TABS: UiTabItem[] = [
  { id: "projects", label: "Projects", icon: "folder" },
  { id: "sessions", label: "Sessions", icon: "speech-bubble" },
  { id: "sync", label: "Sync", icon: "sliders" },
  { id: "about", label: "About", icon: "info" },
];

/** Registers the header settings modal and the dedicated Settings page. */
export function registerSettings(
  ctx: WindowContext,
  stores: Stores,
  sync?: SyncController,
  services?: Services,
): void {
  const Dialog = ctx.GetService("Dialog");
  const Toast = ctx.GetService("Toast");
  const System = ctx.GetService("System");
  const Store = ctx.GetService("Store");
  const Http = ctx.GetService("Http");
  const Process = optionalService<ProcessService>(ctx, "Process");
  const App = ctx.GetService("App");
  const settingsTab = Store.Memory<string>("settings-tab", "projects");
  const updateActivity = Store.Memory<UpdateActivity>("update-activity", { phase: "idle" });
  const updater = createUpdater({
    http: Http,
    process: Process,
    app: App,
    toast: Toast,
    state: stores.updateState,
    activity: updateActivity,
    platform: String(App.Platform || ""),
  });
  const openLink = (event: UiEvent): void => {
    const href = String(event.href || "").trim();
    const safe = /^https:\/\/[^\s]+$/i.test(href) || /^mailto:[^\s]+@[^\s]+$/i.test(href);
    if (safe && typeof System.OpenExternal === "function") System.OpenExternal(href);
  };
  const limitTools: LimitTools = {
    prompt: (options) => Dialog.PromptAsync(options),
    error: (title, description) => Toast.Error(title, description),
  };
  ctx.AddDialog({
    id: SETTINGS_DIALOG_ID,
    title: "Project sidebar settings",
    size: "normal",
    render: (view) => {
      const tabbed = typeof ui.tabs === "function";
      const activeTab = tabbed ? settingsTabValue(settingsTab.Get()) : "projects";
      const version = [
        stores.placement.Version(),
        stores.projectLimit.Version(),
        stores.projectDragHandles.Version(),
        stores.pinnedProjectSection.Version(),
        stores.projectStatusStyle.Version(),
        stores.opencodeActions.Version(),
        stores.projectScroll.Version(),
        stores.sessionLimit.Version(),
        stores.pinnedSessionSection.Version(),
        stores.sessionDragHandles.Version(),
        stores.showManagedSessions.Version(),
        stores.syncEnabled.Version(),
        stores.syncServer.Version(),
        stores.syncStatus.Version(),
        stores.syncOffer.Version(),
        settingsTab.Version(),
        stores.updateState.Version(),
        updateActivity.Version(),
      ].join(":");
      return view.Memo("project-sidebar-settings-dialog", version, () => {
        const projectsCard = (titled: boolean): UiNode =>
          ui.settingsList(
            titled ? { key: "project-sidebar-settings-projects", title: "Projects" } : { key: "project-sidebar-settings-projects" },
            projectSettingsRows(view, stores, "project-sidebar-dialog", limitTools),
          );
        const sessionsCard = (titled: boolean): UiNode =>
          ui.settingsList(
            titled ? { key: "project-sidebar-settings-sessions", title: "Sessions" } : { key: "project-sidebar-settings-sessions" },
            sessionSettingsRows(view, stores, "project-sidebar-dialog", limitTools),
          );
        const syncCard = (titled: boolean): UiNode =>
          ui.settingsList(
            titled ? { key: "project-sidebar-settings-sync", title: "Sync" } : { key: "project-sidebar-settings-sync" },
            syncSettingsRows(view, stores, "project-sidebar-dialog", services, sync),
          );
        const aboutCard = (titled: boolean): UiNode =>
          aboutList(view, "project-sidebar-settings-about", openLink, titled);
        const updatesCard = (): UiNode =>
          updateCard(view, "project-sidebar-settings-updates", updater, openLink, false);

        const content: UiNode[] = [];
        if (tabbed) {
          content.push(
            ui.tabs({
              key: "project-sidebar-settings-tabs",
              items: SETTINGS_TABS,
              value: activeTab,
              variant: "pill",
              size: "small",
              onChange: view.Handler((event) => {
                settingsTab.Set(settingsTabValue(event.value));
              }),
            }),
            activeTab === "projects"
              ? projectsCard(false)
              : activeTab === "sessions"
                ? sessionsCard(false)
                : activeTab === "sync"
                  ? syncCard(false)
                  : ui.col({ key: "project-sidebar-settings-about-tab", w: "full", gap: 12 }, [updatesCard(), aboutCard(false)]),
          );
        } else {
          content.push(
            projectsCard(true),
            sessionsCard(true),
            syncCard(true),
            updateCard(view, "project-sidebar-settings-updates", updater, openLink, true),
            aboutCard(true),
          );
        }

        return ui.col({ key: "project-sidebar-settings-dialog", w: "full", shrink: true, minH: 0, pb: 16 }, [
          ui.dialogHeader({
            key: "project-sidebar-settings-header",
            title: "Project sidebar settings",
            description: "Projects list, hover actions, and how project sessions are shown.",
            wrapTitle: false,
          }),
          ui.col({ key: "project-sidebar-settings-body", w: "full", px: 16, pt: tabbed ? 8 : 4, gap: tabbed ? 12 : 16 }, content),
        ]);
      });
    },
  });

  ctx.AddSettingsPage({
    id: "project-sidebar",
    title: "Project sidebar",
    description: "Projects list, hover actions, and how project sessions are shown",
    icon: "sidebar",
    entries: [
      { id: "project-sidebar-page-placement", ...TEXTS.placement, keywords: "sidebar position header footer placement" },
      { id: "project-sidebar-page-project-limit", ...TEXTS.projectLimit, keywords: "projects count limit shown rows" },
      {
        id: "project-sidebar-page-project-drag-handles",
        ...TEXTS.projectDragHandles,
        keywords: "drag grip handle hide show project pinned reorder",
      },
      {
        id: "project-sidebar-page-pinned-project-section",
        ...TEXTS.pinnedProjectSection,
        keywords: "pinned section heading separate projects top",
      },
      {
        id: "project-sidebar-page-project-status-style",
        ...TEXTS.projectStatus,
        keywords: "finished completed unread status dots project name color mode compact off",
      },
      {
        id: "project-sidebar-page-opencode-actions",
        ...TEXTS.opencodeActions,
        keywords: "opencode actions new session home search automations sidebar buttons above below off",
      },
      {
        id: "project-sidebar-page-project-scroll",
        ...TEXTS.projectScroll,
        keywords: "projects scroll scrollbar list window section full height cap",
      },
      { id: "project-sidebar-page-session-limit", ...TEXTS.sessionLimit, keywords: "sessions count limit shown rows" },
      {
        id: "project-sidebar-page-pinned-session-section",
        ...TEXTS.pinnedSessionSection,
        keywords: "pinned section heading separate sessions top",
      },
      {
        id: "project-sidebar-page-session-drag-handles",
        ...TEXTS.sessionDragHandles,
        keywords: "drag grip handle hide show session pinned reorder",
      },
      {
        id: "project-sidebar-page-show-managed-sessions",
        ...TEXTS.managedSessions,
        keywords: "managed memory maintenance flow automation system internal sessions show hide",
      },
      {
        id: "project-sidebar-page-sync-enabled",
        ...TEXTS.syncEnabled,
        keywords: "sync server pins settings devices json",
      },
      {
        id: "project-sidebar-page-sync-status",
        ...TEXTS.syncStatus,
        keywords: "sync status server offer devices json",
      },
    ],
    render: (view) => {
      const updates = view.Memo(
        "project-sidebar-page-updates",
        [stores.updateState.Version(), updateActivity.Version()].join(":"),
        () => updateCard(view, "project-sidebar-page-updates", updater, openLink),
      );
      return ui.col({ key: "project-sidebar-settings-page", w: "full", gap: 16 }, [
        ui.settingsList(
          { key: "project-sidebar-page-projects", title: "Projects" },
          projectSettingsRows(view, stores, "project-sidebar-page", limitTools),
        ),
        ui.settingsList(
          { key: "project-sidebar-page-sessions", title: "Sessions" },
          sessionSettingsRows(view, stores, "project-sidebar-page", limitTools),
        ),
        ui.settingsList(
          { key: "project-sidebar-page-sync", title: "Sync" },
          syncSettingsRows(view, stores, "project-sidebar-page", services, sync),
        ),
        updates,
        aboutList(view, "project-sidebar-page-about", openLink),
      ]);
    },
  });
}
