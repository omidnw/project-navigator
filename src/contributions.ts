// Native commands and host-menu contributions. Kept behind runtime feature checks so older
// contract 1.21 hosts keep loading the plugin after its manifest targets contract 1.22.

import type { Actions } from "./actions";

/** True when the host's implemented contract is at least `major.minor`. */
export function hostContractAtLeast(hostContract: string, major: number, minor: number): boolean {
  const match = /^(\d+)\.(\d+)/.exec(String(hostContract || "").trim());
  if (!match) return false;
  const hostMajor = Number(match[1]);
  const hostMinor = Number(match[2]);
  return hostMajor > major || (hostMajor === major && hostMinor >= minor);
}

export function registerContributions(
  ctx: WindowContext,
  hostContract: string,
  actions: Actions,
): void {
  if (typeof ctx.AddCommand === "function") {
    ctx.AddCommand({
      id: "toggle-projects",
      title: "Project sidebar: Toggle Projects",
      description: "Collapse or expand the Projects list in the sidebar.",
      keywords: "project sidebar projects collapse expand hide show",
      group: "Project sidebar",
      section: "navigation",
      order: 20,
      bind: "mod+alt+shift+p",
      run: () => {
        actions.toggleProjectsCollapsed();
      },
    });
    ctx.AddCommand({
      id: "open-settings",
      title: "Project sidebar: Open Settings",
      description: "Open the Project sidebar settings.",
      keywords: "project sidebar settings preferences options",
      group: "Project sidebar",
      section: "navigation",
      order: 21,
      bind: "mod+alt+shift+s",
      run: () => {
        actions.openSettingsDialog();
      },
    });
  }

  // `session.row` host-menu contributions are new in contract 1.22. On older hosts the menu
  // variant does not exist, so skip registration rather than risking an unsupported entry.
  if (!hostContractAtLeast(hostContract, 1, 22) || typeof ctx.AddMenuItem !== "function") return;

  ctx.AddMenuItem({
    id: "native-pin-session",
    menu: "session.row",
    title: "Pin in Project sidebar",
    icon: "pin",
    order: 10,
    when: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      return !!session && !actions.sessionPinned(session);
    },
    run: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      if (session) actions.setSessionPinned(session, true);
    },
  });
  ctx.AddMenuItem({
    id: "native-unpin-session",
    menu: "session.row",
    title: "Unpin from Project sidebar",
    icon: "pin",
    order: 11,
    when: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      return !!session && actions.sessionPinned(session);
    },
    run: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      if (session) actions.setSessionPinned(session, false);
    },
  });
  ctx.AddMenuItem({
    id: "native-mute-session",
    menu: "session.row",
    title: "Mute in Project sidebar",
    order: 20,
    when: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      return !!session && !actions.sessionMuted(session);
    },
    run: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      if (session) actions.setSessionMuted(session, true);
    },
  });
  ctx.AddMenuItem({
    id: "native-unmute-session",
    menu: "session.row",
    title: "Unmute in Project sidebar",
    order: 21,
    when: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      return !!session && actions.sessionMuted(session);
    },
    run: (sessionId) => {
      const session = actions.findSessionById(sessionId);
      if (session) actions.setSessionMuted(session, false);
    },
  });
}
