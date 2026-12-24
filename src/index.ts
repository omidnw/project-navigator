// Project sidebar: a project list for the OpenCode Desktop sidebar that matches the app's own
// sidebar rows. Each project shows the icon OpenCode picks for it, clicking reveals its sessions,
// the header sorts or collapses the list, projects and sessions can be pinned, and right-click
// menus mirror the app's session and project actions.

import plugin from "@opencode/plugin";
import { createActions } from "./actions";
import { placementOrDefault } from "./constants";
import { registerContributions } from "./contributions";
import { registerEditorPopover } from "./editor-popover";
import { registerSettings } from "./settings";
import { createServices, createStores } from "./state";
import { createSync } from "./sync";
import { renderSidebar } from "./view";

export default plugin.defineWindow((ctx) => {
  const services = createServices(ctx);
  const stores = createStores(ctx);
  const searchEditor = typeof ctx.CreateEditor === "function" ? ctx.CreateEditor("") : null;

  const platform = String(services.app.Platform || "");
  const revealLabel =
    platform === "macos" ? "Reveal in Finder" : platform === "windows" ? "Show in Explorer" : "Reveal in File Manager";

  const changed = ctx.CreateSignal<[]>();
  let disposed = false;
  ctx.Disposing.Connect(() => {
    disposed = true;
  });

  services.sessions.Changed.Connect(() => changed.Fire());
  services.sessions.RoutedChanged.Connect(() => changed.Fire());
  services.tabs.Changed.Connect(() => changed.Fire());
  if (services.servers && typeof services.servers.Changed?.Connect === "function") {
    try {
      services.servers.Changed.Connect(() => changed.Fire());
    } catch {
      // Server list events are optional on older hosts.
    }
  }
  if (typeof services.app.RouteChanged?.Connect === "function") {
    services.app.RouteChanged.Connect(() => changed.Fire());
  }

  // Keep relative times fresh and re-read /api/project once a minute without a session event.
  const minuteTick = () => {
    if (disposed) return;
    changed.Fire();
    void sync.syncNow();
    void sync.discover();
    task.delay(60, minuteTick);
  };
  task.delay(60, minuteTick);

  const actions = createActions({ services, stores, changed, revealLabel, platform, searchEditor });
  const sync = createSync({ services, stores, changed });
  if (services.servers && typeof services.servers.Changed?.Connect === "function") {
    try {
      services.servers.Changed.Connect(() => {
        void sync.discover();
      });
    } catch {
      // Server list events are optional on older hosts.
    }
  }
  if (typeof services.app.VisibilityChanged?.Connect === "function") {
    try {
      services.app.VisibilityChanged.Connect((visible) => {
        if (visible) {
          void sync.syncNow();
          void sync.discover();
        }
      });
    } catch {
      // Optional host signal.
    }
  }
  if (searchEditor) {
    searchEditor.Changed.Connect(() => {
      actions.searchQueryChanged();
      changed.Fire();
    });
    searchEditor.KeyPressed.Connect((key) => {
      if (key === "Escape") actions.closeProjectSearch();
    });
  }
  registerContributions(ctx, String(plugin.contract || ""), actions);
  registerEditorPopover(ctx, services, {
    editors: () => actions.editorsForPicker(),
    onPick: (editorId, directory) => {
      void actions.chooseEditor(editorId, directory);
    },
  });
  registerSettings(ctx, stores, sync, services);

  let projectsSlot: Contribution | null = null;
  let attachedPlacement: string | null = null;
  const attachSlot = () => {
    const placement = placementOrDefault(stores.placement.Get());
    if (projectsSlot && attachedPlacement === placement) return;
    if (projectsSlot) projectsSlot.Withdraw();
    attachedPlacement = placement;
    projectsSlot = ctx.AddSlot({
      id: "projects",
      at: placement === "footer" ? "sidebar.footer" : "sidebar.section",
      render: (view) => renderSidebar(view, { services, stores, actions, changed, searchEditor }),
    });
  };
  stores.placement.Changed.Connect(() => attachSlot());
  attachSlot();
});
