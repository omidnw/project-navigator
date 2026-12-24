# Project sidebar

An experimental OpenCode Desktop GUI plugin (`gui-experimental`, contract 1.22) that adds a
native-looking project list to the sidebar. Each project shows the same icon OpenCode Desktop
picks for it (a discovered favicon/app icon or a chosen override), falling back to the app's own
color letter tile. Clicking a project reveals its sessions underneath, projects can be sorted and
pinned, and active work bubbles up.

It is written in TypeScript and loaded directly by OpenCode Desktop (no build step), in
OpenCode Desktop 2.6.7 (stable, host contract 1.23; manifest contract 1.22) and 0.0.0-dev-1491 (dev, contract 1.22), and runs
safely where optional desktop services are absent (OpenCode Web and remote servers). Plugin
version is `1.5.0`. Compatibility with contract 1.21 hosts is kept at runtime: older hosts
load a newer minor contract with one warning, commands still register, and the new `session.row`
host-menu contribution is skipped. It requests `server-write` (Rename, Archive/Restore and Delete
session), `workspace-write` (the Save-As dialog for Export), `network` + `process` (checking GitHub and
installing plugin updates), and `windows` (reading the parent window height for the Projects list).

## Contents

- [Why this plugin](#why-this-plugin)
- [Screenshots](#screenshots)
- [Features](#features)
- [Changelog](CHANGELOG.md)
- [Files](#files)
- [Development](#development)
- [Install](#install)
  - [Update from GitHub](#update-from-github)
- [Where it appears, and why it does not replace the native list](#where-it-appears-and-why-it-does-not-replace-the-native-list)
- [Limitations](#limitations)
- [Verification](#verification)
- [Contributions](#contributions)
- [Uninstall](#uninstall)
- [Built with OpenCode](#built-with-opencode)
- [Reference](docs/REFERENCE.md)
  - [Detailed behavior](docs/REFERENCE.md#detailed-behavior)
  - [Verification details](docs/REFERENCE.md#verification)

## Why this plugin

OpenCode Desktop's navigation consolidation in
[#71934](https://github.com/anomalyco/opencode/pull/71934) removed the legacy sidebar, Inbox
layout, and old tab-group/settings paths, leaving **Tabs (Top or Side)** and the new **Sidebar
list** as the only navigation.
[#71992](https://github.com/anomalyco/opencode/pull/71992) followed up by restoring **Tabs + Top**
as the default after the consolidation accidentally carried over the experimental sidebar
defaults.

The new sidebar is built around a session list, and the PR discussion pushed back on losing
project-oriented navigation and on sidebar rows showing session titles without project context.
This plugin was added to restore that project-first view inside the native sidebar: projects stay
visible as rows with their icons, status indicators, pinning and ordering, and each project
expands to its sessions while OpenCode's own tabs and session list remain in place.

## Screenshots

All screenshots use the headless fixture's fake demo project and session data.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/projects-overview.png" width="260" alt="Projects list with status dots"><br><sub><b>Projects list</b> — status dots and native placement</sub></td>
    <td align="center"><img src="docs/screenshots/project-hover.png" width="260" alt="Project row hover actions"><br><sub><b>Hover actions</b> — New session and Pin</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/pinned-sections.png" width="260" alt="Pinned sessions heading"><br><sub><b>Pinned sessions</b> — Pinned section heading and pin order</sub></td>
    <td align="center"><img src="docs/screenshots/drag-reorder.png" width="260" alt="Drag reorder drop indicator"><br><sub><b>Drag reorder</b> — drop target indicator and drag ghost</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/list-options.png" width="260" alt="List options menu"><br><sub><b>List options</b> — Sort, Group by, Show, Actions</sub></td>
    <td align="center"><img src="docs/screenshots/opencode-actions.png" width="260" alt="OpenCode action rows inside Projects"><br><sub><b>OpenCode actions</b> — Inside Projects placement</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/settings.png" width="240" alt="Settings modal Projects tab"><br><sub><b>Settings — Projects tab</b></sub></td>
    <td align="center"><img src="docs/screenshots/settings-sessions.png" width="240" alt="Settings modal Sessions tab"><br><sub><b>Settings — Sessions tab</b></sub></td>
    <td align="center"><img src="docs/screenshots/settings-about.png" width="240" alt="Settings modal About tab"><br><sub><b>Settings — About tab</b></sub></td>
  </tr>
</table>

## Features

- **Project list:** top-level sessions are grouped by server and project into native-style rows with
  the project icon (or color letter tile), status indicators, and hover actions (New session, Pin,
  drag grip for pinned projects). Each project expands to its sessions; every project starts
  collapsed on a fresh install.
- **Multi-server sections:** when visible projects come from more than one server, the list becomes
  **Server → Projects → Sessions**: each server gets a collapsible heading named from OpenCode's
  `Servers` service with its optional badge (such as `SSH`) and project count. Pinned/Projects
  subsections and status buckets stay inside their server section, fold state persists in
  `collapsed-sections`, and lists with only one server keep the flat layout unchanged.
- **Cross-device sync through an OpenCode server:** switch on **Sync plugin state** in the **Sync**
  settings tab; no server picker is needed because syncing starts on this computer's own OpenCode
  server (the source machine's state is uploaded automatically). When another Desktop connects to
  a server that already holds Project sidebar sync data, the plugin detects it and asks whether to
  enable sync with that server. The plugin stores a portable JSON snapshot on the sync server
  (`<config>/project-sidebar-sync.json`, where config is `$OPENCODE_CONFIG_DIR` or
  `~/.config/opencode`). Pins, hidden/muted sessions, expanded/collapsed state, ordering, and
  settings are encoded with portable identities (normalized project folder paths and session IDs)
  and merged through server RPC, so an MSI PC connected to the MacBook's OpenCode server (or a
  lightweight always-on OpenCode server) shows the same pins and layout without any third-party
  cloud service. The plugin ships a server half (`server.ts`, `rpc.ts`) loaded by the OpenCode
  server from the same plugin folder.
- **Sessions:** rows show status, title, relative time, and finished/unread markers; clicking opens
  or focuses the session tab. Lists show 3 sessions by default, with **Show N more** to expand and
  **Show less** to collapse back to the configured limit. Nested session rows sit over a subtle
  guide rail, and the Pinned/Projects and nested Pinned/Sessions headers are collapsible without
  inline chevrons. OpenCode-managed sessions (such as **Memory maintenance** and `flow:` automation
  rows) are hidden from projects and search by default; **Sessions → Show managed sessions** reveals
  them when needed.
- **New session drafts:** clicking **New session** on a project expands that project and opens a
  host draft tab in its folder. While the draft is unstarted, it appears as a **Draft** row under
  the same project; clicking the row focuses the draft tab and its close button closes the tab, so
  closing an unstarted draft creates no session.
- **Open in editor:** the project context menu's **Open in editor** action opens a raised
  menu-card picker popover listing the editors installed on the current OS with their real app icons: Visual Studio Code
  (and Insiders), Cursor, Windsurf, Antigravity, Kiro, Trae, Zed, VSCodium, Sublime Text, TextMate,
  Nova, BBEdit, Xcode, Android Studio, the JetBrains IDEs (IntelliJ IDEA, PyCharm, WebStorm,
  PhpStorm, GoLand, CLion, Rider, RubyMine, DataGrip), GNU Emacs, and MacVim. Detection combines
  the host's `Workspace.OpenInApps` list with one cached per-platform probe of application folders
  and PATH commands. Real icons come from `OpenInApps` ImageIds when provided, or are extracted
  from macOS app `.icns` bundles (via `sips`) and Windows executable icons (via PowerShell
  `System.Drawing`); Linux and failed extractions fall back to bundled monochrome SVG icons.
  Choosing an editor opens the project folder through a detached process (or the host's
  `Workspace.OpenIn` fallback). The item is disabled when the project has no folder, and reports
  an error toast on hosts where launching or the picker is unavailable.
- **Project search and archive recovery:** the magnifying-glass button on every project row (or
  **Search sessions** in its context menu) opens an inline, clearable search field under that
  project. Results combine the sessions already loaded by the app (with live status and the usual
  pin/hide actions) with older and archived sessions fetched from the connected server
  (`GET /api/session` filtered by the project folder, including archived sessions), with **Load
  more** pagination plus automatic loading near the bottom of the scroll area, Escape to close,
  and an **Archived** marker on archived rows. Session rows offer **Archive** in their context
  menu, which hides the row from the normal project list while keeping it available in search;
  archived search results show a hover restore button plus **Restore from archive** in their
  menu (`PATCH /api/session/{id}` with `{ archived: true | false }`), so archived sessions stay
  recoverable from search. `session.archived` / `session.unarchived` server events sync this
  filter for archives made outside the plugin too.
- **Automatic project merge:** project records that point at the same folder path are merged
  automatically into one project row, combining sessions from all matching project IDs under one
  name, icon, pin state, and search scope. Existing pin/expand/Show-more entries for a merged
  duplicate key are still recognized until toggled.
- **Pinning and ordering:** pin projects and sessions, drag pinned rows to reorder, use **Move up** /
  **Move down** from context menus, and optionally group pinned items under **Pinned** headings.
- **List options:** sort by running first, recent activity, or name; group projects by status; toggle
  relative times; configure hover quick actions (Pin and timed Hide).
- **Settings:** a compact tabbed modal (**Projects**, **Sessions**, **Sync**, **About**) from the
  header gear and a matching **Project sidebar** settings page; controls cover placement, limits
  and custom numbers, drag handles, section headings, project status style, OpenCode action rows,
  and the Sync card (enable switch, automatic server status, remote-server offer, **Sync now**).
- **Commands and native menus:** palette commands with keybinds plus contract-1.22 `session.row`
  Pin/Unpin and Mute/Unmute contributions; plugin rows keep full right-click menus for Rename,
  Copy, Export, Pin, Mute, Hide, Archive / Restore from archive, and Delete.
- **OpenCode actions:** optionally render New session, Home, Search sessions, and Automations rows
  inside, below, or above Projects.
- **Projects scroll:** choose **Whole section** (default, window-bound global scroll with no
  360 pt cap), **List only** (fixed header with a 360 pt scrollable list), or **Full height (no
  scroll)** in Settings. Full height shows an informational note that it has no scroll.
- **Updates from GitHub:** the About tab and settings page show the plugin version and repository,
  **Check for updates** compares GitHub `main` with the installed commit, and **Update from GitHub**
  downloads, validates, and installs the latest `main` archive into the runtime plugin folder.
- **Web and remote-server safety:** optional desktop services are probed defensively, per-server
  requests stay scoped to their server, and install/copy/reveal/export actions fail with a clear
  message instead of breaking the plugin when a host service is unavailable. On OpenCode Web,
  **Check for updates** still works while **Update from GitHub** is disabled with a Desktop-only note.
- **Sidebar refinements:** section headers are collapsible without inline chevrons, nested session
  rows use a subtle guide rail, and the List options group is labeled **Show** to match the host.
- **Search and scroll:** project search supports **Load more** and auto-loads the next page near the
  bottom of the scroll area, keeping older and archived sessions reachable in large projects.

Full behavior, settings, gestures, and store details live in
[Detailed behavior](docs/REFERENCE.md#detailed-behavior).

## Files

The plugin entry is `src/index.ts` (set via `entry` in `plugin.toml`). OpenCode Desktop compiles
`.ts` modules with its embedded transformer, so the host runs the TypeScript sources directly.

| File | Purpose |
| --- | --- |
| `plugin.toml` | Manifest: id `project-sidebar`, version `1.5.0`, contract `1.22`, `entry = "src/index.ts"`, capabilities `server-write` + `workspace-write` + `network` + `process` + `windows`, thirty stores. |
| `server.ts`, `rpc.ts` | Hybrid server half discovered by the OpenCode server from the same plugin folder: `Plugin.define` id `project-sidebar` registers the `project-sidebar` RPC contract (`getState`, `putState`) backed by the server JSON snapshot file. `tsconfig.server.json` and `types/` typecheck this half. |
| `src/index.ts` | Entry: gets services/stores, connects session/tab/route/server-list signals and the minute tick, creates actions, registers native contributions and settings, attaches the slot at `sidebar.section` or `sidebar.footer` from the placement setting. |
| `src/contributions.ts` | Host contract check, two palette commands with keybinds, and the four contract-1.22 `session.row` Pin/Unpin and Mute/Unmute menu contributions. |
| `src/state.ts` | Typed service getters (`createServices`, including `Commands` and optional `Servers`, with `optionalService` for host services unavailable on Web), the thirty persisted stores (`createStores`, including `project-scroll`, `update-state`, `collapsed-sections`, `show-managed-sessions`, and the local `sync-enabled` / `sync-server` / `sync-device` / `sync-meta` stores), and the ephemeral `search-project`, `archived-sessions`, and `sync-status` memory stores. |
| `src/sync-state.ts`, `src/server-sync.ts`, `src/sync.ts` | Portable JSON snapshot format and entry application (`sync-state.ts`); server JSON file store (`project-sidebar-sync.json`, atomic serialized writes) and RPC handlers (`server-sync.ts`); GUI sync engine with portable project/session/fold encoding, baseline diffs, merge rules, debounced scheduling, RPC calls, and status (`sync.ts`). |
| `src/update.ts` | GitHub updater: checks `omidnw/project-navigator` `main` commit, downloads the matching codeload archive, validates and installs it into `~/.config/opencode/plugins/project-sidebar` (or `$OPENCODE_CONFIG_DIR/plugins/project-sidebar`) with Unix and Windows scripts and backup/restore, including the server half (`server.ts`, `rpc.ts`, `types/`, `tsconfig.server.json`); reports desktop-only install when `Process` is unavailable. |
| `src/settings.ts` | Compact tabbed `Project sidebar settings` modal (`AddDialog` with `ui.dialogHeader` + `ui.tabs`: Projects, Sessions, Sync, About; the About tab carries Updates + About cards, with a stacked-card fallback when `ui.tabs` is absent) and dedicated `Project sidebar` settings page (`AddSettingsPage`) with stacked Projects, Sessions, Sync, Updates, and About cards, sharing the controls: Sidebar position, OpenCode actions, Projects scroll, Projects shown, Project drag handles, Pinned projects section, Project status style, Sessions per project, Pinned sessions section, Session drag handles, Show managed sessions, Sync plugin state, automatic sync target/status, remote-server sync offer and Sync now (native `ui.select` / `ui.switch` / button controls; Projects shown and Sessions per project use 3 / 6 / 9 / 12 / 15 presets, All, and a separate Custom button opening a prompt), plus Check for updates / Update from GitHub controls and the About card with author and contact links. |
| `src/constants.ts` | Limits, tile colors, tile image style, OpenCode favicon/ids, sort modes, group buckets, status ranks/labels/dot fills (including finished `status-success`), project status styles, hide choices and action modes. |
| `src/format.ts` | Pure helpers: folder name/path normalization, initials, relative times, fallback-title check, session keys, list/object utilities. |
| `src/sessions.ts` | Session status ranking, hidden/reply rules, grouping into projects with automatic same-path project merging and alias-key helpers, project sorting. |
| `src/progress.ts` | In-memory `running → finished` transition tracker: marks finished unread/unopened sessions, stores the finished-error flag, clears them when routed or opened. |
| `src/projects.ts` | Project API types, OpenCode's `ProjectIcon::source` precedence, color hashing, `GET /api/project` reads. |
| `src/servers.ts` | Server presentation helpers: host `Servers.List()` display name and optional badge with safe fallbacks, and stable ordering of projects into server sections. |
| `src/menus.ts` | Pure menu builders for the List options menu, and session, project and header right-click menus. |
| `src/actions.ts` | Imperative actions: menu opening, new-session draft tab expansion/focus/close, session progress sync/open-read clearing, Rename/Export/Archive/Delete requests, Copy/Reveal, pin/mute/hide/show-all (projects and sessions), project session search with server pagination, cached editor detection and project Open in editor launching, and store toggles. |
| `src/editors.ts` | Editor catalog (VS Code, Cursor, Windsurf, Antigravity, Kiro, Trae, Zed, VSCodium, Sublime Text, TextMate, Nova, BBEdit, Xcode, Android Studio, JetBrains IDEs, Emacs, MacVim), per-platform probe script builders (macOS/Linux shell, Windows PowerShell), host `OpenInApps` matching, catalog-ordered detection, real app icon extraction (macOS ICNS via `sips`, Windows executable via PowerShell `System.Drawing`, base64 PNG decoding, host `ImageId` preservation), and folder launching via detached `Process.Spawn`/`RunAsync` with `Workspace.OpenIn` fallback. |
| `src/editor-popover.ts` | Custom `AddPopover` picker (`project-sidebar-editors`) rendering detected editors with real app icons through `ui.image`/`Images.FromEncoded`/host `ImageId`, bundled SVG fallback icons, keyboard-focusable button rows, and an empty state. |
| `src/view.ts` | UI composition of the Projects header, collapsible server sections (Server → Projects → Sessions), project and session rows with nested guide rail, new-session draft rows under their project folder with close action, collapsible Pinned/Projects and Pinned/Sessions headers, inline project search field/results with archived markers, restore action and scroll loading, finished-unread indicators before project names, status colors, hover action overlays (New session, Search, Pin, restore, drag grips), project/session Show N more and session Show less buttons, limits and list sections. |
| `icons/pin.svg`, `icons/sessions-stack.svg`, `icons/editor-*.svg` | Plugin icons: the pushpin (`pin` is not built in), the Home/sessions-stack glyph matching OpenCode's sidebar action, and the bundled monochrome fallback icons for the Open in editor picker. |
| `package.json`, `tsconfig.json` | Development setup: `@opencode/plugin` ships the GUI contract types and `gui-experimental/tsconfig.json`; `bun run typecheck` and `bun test` run the checks. |
| `tests/plugin-actions.test.mjs` | Self-contained Bun mock-host harness (345 checks) covering menus, Open in editor detection/real icon extraction/picker popover/launching and fallback icons, Archive/Archive failure/Restore requests, hiding archived sessions from project rows, server archive/unarchive events, new-session draft rows (focus, close without creating a session, project scoping), settings tabs including Sync, About links, icon/link/filename security guards, GitHub update check/install/error flows, limits, drag/drop, progress dots, duplicate-path project merging and alias state, managed-session filtering and settings toggle, project session search/pagination/infinite scroll, collapsible headers and guide rail, Web-safe optional services and updater guard, commands, native `session.row` items, OpenCode action rows, scroll-mode/DPI-scale bounds, one-shot Show-more scroll, multi-server sections with named headings/fallbacks/collapse/scoped keys, server JSON snapshot/merge/file store, portable project/session/fold keys, sync engine push/pull/diff/error flows, automatic local-server sync enable, remote sync offer detection/prompt, and legacy contract handling. |
| `docs/screenshots/` | README screenshots captured from the headless fixture with fake demo data (overview, hover actions, pinned sections, drag reorder, list options, OpenCode actions, and compact settings tabs: Projects, Sessions, About). |
| `docs/REFERENCE.md` | Detailed behavior, settings, gestures, and the full verification history moved out of the README. |
| `CHANGELOG.md` | Release history and highlights, including the 1.5.0 responsive Sync status row fix, 1.4.0 automatic sync discovery, 1.3.0 sync and multi-server sections, and the 1.2.0 archive/draft and 1.1.0 search, merge, managed-session, and Web/remote changes. |
| `.agents/skills/plugin-update-check/SKILL.md`, `AGENTS.md` | Daily OpenCode/SDK update check procedure and repository working rules. |
| `.gitignore` | Excludes `node_modules/`, `.DS_Store`, and the local update-check baseline. |

The runtime plugin folder holds `plugin.toml`, `server.ts`, `rpc.ts`, `src/`, `icons/`, `types/`,
`package.json`, `tsconfig.json`, `tsconfig.server.json`, `README.md`, and `CHANGELOG.md`;
`node_modules/` is only for local type-checking and is skipped by the host.

## Development

```sh
bun install          # dev-only: typescript + @opencode/plugin (GUI contract types)
bun run typecheck    # GUI tsc --noEmit plus the server half tsconfig.server.json
bun test             # Bun mock-host harness (tests/plugin-actions.test.mjs)
```

## Install

The plugin is discovered from the global plugin folder (runtime files only, no `node_modules`):

```sh
mkdir -p ~/.config/opencode/plugins/project-sidebar
cp -R src icons types server.ts rpc.ts plugin.toml package.json tsconfig.json tsconfig.server.json README.md CHANGELOG.md \
  ~/.config/opencode/plugins/project-sidebar/
```

On the first launch after installing (or after changing any plugin file) OpenCode Desktop asks
**Enable plugin "Project sidebar"?** Review it and choose **Enable**. The answer is tied to the
plugin files' hash. In **Settings → Extensions → Plugins** the plugin can be reloaded or turned off.

To try the workspace copy for one launch without installing:

```sh
"/Applications/OpenCode Dev.app/Contents/MacOS/opencode-desktop" \
  --plugin-dir "$PWD"
```

### Update from GitHub

Open **Project sidebar settings → About** (or the **Updates** card on the Project sidebar settings
page). The card shows version `1.5.0` and links to
[omidnw/project-navigator](https://github.com/omidnw/project-navigator):

- **Check for updates** fetches the latest commit on GitHub `main` and compares it with the
  installed commit stored in `update-state`.
- **Update from GitHub** downloads the codeload archive for that exact commit, validates that it
  is `project-sidebar`, and replaces the installed plugin files in
  `~/.config/opencode/plugins/project-sidebar` (or
  `$OPENCODE_CONFIG_DIR/plugins/project-sidebar`), keeping a backup and restoring it if copying
  fails. On success it stores the new commit and shows a success toast.
- The first check before any update has no installed-commit marker yet, so it offers an update to
  sync the install; after updating, matching commits show **Up to date**.
- OpenCode may ask you to reload or approve the updated plugin files after an update. The update
  requires the `network` and `process` capabilities declared in `plugin.toml`.
- The plugin description shown on OpenCode's **Settings → Extensions → Plugins** page also says
  where the update controls are: **Project sidebar settings → About** or **Settings → Project
  sidebar → Updates**.

## Where it appears, and why it does not replace the native list

With the default **Header** placement the plugin fills the `sidebar.section` slot. The host renders
that section at the top of the sidebar contents (in the Sidebar / Side-tabs layout), above the
built-in **New session / Home / Search sessions / Automations** actions and above the built-in
**Pinned / Recent / Running** sections. **Projects scroll** defaults to **Whole section**, which
lets the Projects section (header, list and optional action rows) grow naturally up to the logical
window height minus a 240 pt allowance and scroll as one container with no 360 pt cap. The window
height comes from `Windows.ParentBounds().height / scale` (content height is physical pixels, so
Retina 2x is divided by 2), with a 620 pt window fallback / 380 pt max when unavailable. **List
only** keeps the Projects header fixed and scrolls the list in a 360 pt box; **Full height (no
scroll)** keeps natural height without a scroll container and shows an informational note to use
Whole section or List only for tall lists. Clicking **Show N more** or showing all projects/sessions
switches to the show-all key and asks for scroll-to-reveal on that expansion render only; later
renders (including selecting a session or route change) do not re-apply sticky-bottom, so the
user's current scroll position stays put. Short lists keep their natural height. With **Footer** placement it fills `sidebar.footer`,
rendered below the native session list (the host caps that footer region at 240 pt with its own
scroll).

In the Sidebar list layout the host draws the **New session / Home / Search sessions / Automations**
actions inside the native `sidebar-list` region that follows `sidebar.section`; Unread/Recent/Running
come after them. No slot, order option, or setting exists between those actions and Unread/Recent —
the only other sidebar hooks are `sidebar.header` (header row) and `sidebar.footer` (below the whole
native list, 240 pt cap). So the Projects section cannot be placed directly under Automations, and
it stays at the top; this was re-checked against upstream dev HEAD (083c1f9) and OpenCode 2.6.3.

The host API also has no way to replace or hide the built-in sidebar list from a slot:

- The only plugin hide switch is `Sessions.SetOwner(id, { hideFromList: true })`, added in contract
  1.22 only (not in stable 2.6.3). Tested headlessly on the dev build: it empties the native list
  but also removes open sessions from the titlebar tab strip (`tab_visible` checks it), which breaks
  tabs. It also leaves the native "No sessions yet" empty state and nav actions in place.
- Therefore the plugin does not hide native rows; the native list remains below the Projects
  section. A future host slot or option to replace the list would be needed for a true takeover.

## Limitations

- GUI plugin API is experimental (`gui-experimental`); 1.x keeps the APIs used here, but the
  slot's position relative to the native sidebar is owned by the host.
- Ordering uses `status` / `busy` / `updated` / `serverId` / `projectId` / `directory` from
  `Sessions.List`; icons and display names come from `GET /api/project`. Only embedded
  `data:image/...` icon sources are accepted; remote URLs, server paths, and plugin-relative paths
  are ignored. If a server is not connected or lists no usable icon, the letter tile is shown
  instead. The plugin does not scan project folders itself — it relies on the server's
  `ProjectIcon` discovery refreshed every minute and on session events.
- Project search fetches older and archived sessions with `GET /api/session?parentID=null&directory=…&search=…`
  (plus `cursor` for **Load more** and automatic loading near the bottom of the scroll area). The
  server searches session titles only; message contents are not searched. Older-session results
  need a connected server; local matches still filter when the request fails, and failures appear
  inline. Automatic project merging uses the normalized session folder path plus server; the merged
  row keeps the smallest project key as its stable representative while recognizing duplicate
  project keys as aliases for existing pin/expand/Show-more state. OpenCode-managed sessions are
  identified by the canonical **Memory maintenance** title and `flow:` automation prefix because the
  plugin Session API does not expose session metadata; enabling **Show managed sessions** shows
  them in both project rows and search.
- Expanded, pinned, sort, settings and "Show more"/"Show less" state lives in this plugin's own
  stores, not in OpenCode's native pinned sessions.
- **Projects scroll** defaults to **Whole section** (window-bound global scroll, no 360 pt cap;
  allowance 240 pt, logical height = physical `ParentBounds().height / scale`, fallback 620 pt
  window). **List only** keeps a fixed header with a 360 pt scrollable list (Show more requests
  one-shot reveal scroll); **Full height (no scroll)** has no scroll container and shows an
  informational note. Use **Projects shown** / **Sessions per project** in Settings to keep the
  list compact; Footer placement is limited by the host's 240 pt footer slot.
- **Multiple servers:** server headings and badges come from the host `Servers` service
  (`Servers.List()`); when that service is unavailable or omits a server, the heading falls back to
  **Local** for `local`, otherwise the raw server key (or **Server** when empty). Section order
  follows the host server list, then unknown servers sorted by key. Server sections appear only
  when the visible projects span more than one server, and a server's fold state is stored as
  `server:<key>` in `collapsed-sections`.
- **State sync:** sync is off by default and requires the server half (`server.ts`, `rpc.ts`) to be
  loaded by the OpenCode server. Turning **Sync plugin state** on uses this computer's local
  OpenCode server automatically; no server picker is needed. While another connected server
  (detected with `Servers.List()` and a `getState` RPC probe) has sync data, the plugin offers
  **Enable sync** in the Sync tab and asks a confirmation prompt to enable or switch sync to that
  server. The snapshot JSON file lives on the server machine at
  `<config>/project-sidebar-sync.json` and stores per-store entries with server timestamps and
  revision numbers. Sync runs on startup, settings changes, debounced synced-state changes, the
  minute tick, visibility regain, server-list changes, and **Sync now**; failures appear in the
  Sync status line without changing local state. Local legacy server-scoped keys stay honored,
  decoded remote state may use portable keys (`dir:<normalized folder>`, session IDs), and
  unresolved local-only legacy keys are preserved locally while skipped from upload.
  `update-state`, memory stores (search, archived-sessions, sync-status, sync-offer), and the local
  `sync-*` configuration stores are never synced. Conflicts merge per store: lists remove locally
  deleted entries and append locally added ones, hidden maps apply local additions/changes over
  remote, and scalar settings take the locally changed value; a brand-new machine adopts server
  scalars and unions lists/rules so no pins are lost.
- Finished/unread tracking is in-memory for the plugin's lifetime: it observes working (`busy`) →
  finished (`idle`/`error`) transitions and clears a session's marker when it becomes the routed
  session or is opened from the plugin; the plugin API does not expose host read/unread marks, so
  this does not read or alter OpenCode's native unread state. A session that was already idle
  before the plugin first saw it running is not marked as newly finished.
- Pinned order (projects and sessions) is changed by hovering a pinned row and dragging its grip
  handle beside Pin onto another pinned row, or with the **Move up** / **Move down** menu entries
  (drag handles can be hidden separately for projects and sessions in Settings); unpinned rows are
  not draggable, and pinned sessions only reorder within their own project. Hover-only action
  buttons remain in the accessibility tree and reveal on hover or focus; project status dots,
  session relative times, and the static session pin icon fade while the hover action overlay is
  shown so nothing shows under it.
- **Add to section ▸** from OpenCode's native session menu is not available to plugins: sidebar
  sections are host state with no plugin API. The plugin's session Pin, Mute and Hide keep their own
  stores and affect this Projects list, not OpenCode's native sidebar or notification system. The
  `session.row` contributions appear only in native menus that consume plugin menu items (for
  example Home session rows on 2.6.4); menus built by other host paths do not show them.
- OpenCode's built-in sidebar buttons (New session / Home / Search sessions / Automations) are
  host-owned and cannot be hidden through the plugin API. The **OpenCode actions** setting adds
  plugin-rendered rows using the host commands; leave it **Off** if the host rows are enough, and
  expect matching host rows to remain wherever OpenCode itself renders them.
- Rename, Archive/Restore and Delete mutate the session through the server API (`server-write`);
  Export opens the host Save-As dialog (`workspace-write`). On hosts without the optional desktop
  services, Copy, Reveal, Export and Open in editor report an error toast instead of throwing.
  Open in editor detects only the cataloged GUI editors: it prefers installed application bundles
  or executables and falls back to PATH commands, caching the probe result for 60 seconds. Native
  menu entries only accept host/plugin icon names, so the real app icons are shown in a custom
  picker popover opened by the **Open in editor** menu item: macOS icons come from the app bundle's
  `.icns` converted with `sips`, Windows icons from `System.Drawing.Icon.ExtractAssociatedIcon`,
  and host `OpenInApps` ImageIds are used when present; Linux and extraction failures show the
  bundled monochrome `icons/editor-*.svg` fallback. On Web the picker shows **No editors detected**.
  New-session draft
  rows read open draft tabs from the window's `Tabs.List()` and match them to a project by server
  and normalized folder path; closing a draft calls `Tabs.Close` and creates no session.
- GitHub updates use `network` to read the public repository/archive and `process` to extract and
  replace the installed plugin files. They update the installed config folder, not a
  `--plugin-dir` workspace copy, need a writable plugin folder and `tar` (PowerShell on Windows),
  and target GitHub `main` because the repository has no GitHub releases/tags. There is no
  background auto-update; both actions run when pressed in Settings. OpenCode Web has no `Process`
  service, so checking works there while installing is disabled with a Desktop-only note.
- Relative times refresh every minute through a cooperative `task.delay` tick.

## Verification

- `bun run typecheck` passes.
- `bun test` passes **345/345** checks, including Open in editor platform probes, host
  `OpenInApps` matching, real app icon extraction and picker popover rendering, launch fallbacks,
  bundled fallback icons, contract 1.21 compatibility, security guards,
  scroll-mode defaults and DPI-scaled window bounds, one-shot Show-more reveal scroll, mocked
  GitHub check/update/error flows, duplicate-path project merging and alias-key state, managed
  session filtering and the Sessions settings toggle, collapsible section headers and nested guide
  rail, Web-safe optional services/updater guard, project session search (server query,
  archived rows, pagination, infinite scroll, errors, close/Escape), Archive/Archive failure/
  Restore requests, hiding archived sessions from project rows plus server archive/unarchive
  events, multi-server sections (named headings, SSH badge, fallbacks, collapse persistence,
  scoped pinned/status keys, project-limit slicing, unchanged single-server layout), server JSON
  sync snapshot/file-store/merge/portable-key/sync-engine checks including automatic local-server
  enable, remote sync offer detection/prompt, the responsive Sync settings row, and the Sync
  settings tab, and new-session draft rows (project scoping, focus, close without creating a
  session).
- Headless checks on OpenCode 2.6.4 stable and Dev cover commands and native menus, compact
  settings tabs, OpenCode action placement, limits, session **Show more** / **Show less**, the
  window-bound Projects section with global scrolling, **Show all** without selection jumps, and
  the GitHub update card with a real check/install into a temporary config folder.
- Scroll regression control: with `Windows.ParentBounds()` simulated at
  `{ height: 1200, scale: 2 }` (600 logical pt window) at 1400×600, the old raw-height code used
  maxH 960, left the 605 pt section overflowing the window and wheel did not move it (header stayed
  y=70); after dividing by `scale`, maxH is 360 and wheel scrolls the same section (header y=70 →
  -175, lumen y=104.88 → -140.13). Stable 2.6.4 fallback/headless and Dev verification pass.
- Selection scroll regression control: with **Show N more** active on lumen and the section scrolled
  to header y=-30, selecting the second session moved the header to y=-184 in the old code
  (sticky-bottom re-applied on rerender); with one-shot reveal scroll the header stays y=-30 and
  the selected session changes s1 → s3 on both stable 2.6.4 and Dev. Selecting a session at the
  top after Show more also keeps y=70 instead of jumping.

Full headless evidence, harness coverage, and historical matrix live in
[Verification details](docs/REFERENCE.md#verification).

## Contributions

Pull requests are not accepted for this project. The plugin runs inside OpenCode Desktop with
write capabilities, and I am responsible for every line that ships, so every code change must be
reviewed carefully to keep malicious code out. If you want a change, please open an issue
describing the problem or idea instead; I will decide whether and how to implement it.

## Uninstall

```sh
rm -rf ~/.config/opencode/plugins/project-sidebar
```

Then turn the plugin off in Settings → Extensions → Plugins if the app is still open.

## Built with OpenCode

This project — from the first sidebar prototype to the packaged plugin, tests, documentation, and release path — was built in OpenCode Desktop together with OpenCode's coding agent. I want to be clear: this is not an endorsement or a promotion. It is simply my experience, shared as it happened.

The work happened in tight, practical loops: inspect the real desktop app and its plugin host, reproduce a bug in a headless fixture, change the TypeScript plugin, grow the automated harness, and verify the result in the actual app. Much of the implementation was done with OpenCode's agent running DeepSeek V4.1 Flash. What made the difference was having the agent work directly against the runtime — reading files, editing code, running shell commands, inspecting screenshots and accessibility trees, and checking every behavior change instead of guessing. That loop made it possible to debug stateful, host-driven UI details such as hover overlays, drag-and-drop hit testing, native menus, and cache invalidation while keeping the plugin small and native-looking.

What surprised me most was the level of trust the tooling earned. The tool calls, skills, headless runtime, and MCP integrations were clean enough that I felt confident taking an experimental plugin from a rough idea to something I could polish, test, document, and publish on GitHub.

Thank you to the OpenCode team and the open-source community around it for building an environment where one developer and an AI agent can ship a real desktop extension together. If you're curious about how Project Navigator was made, that's the honest version — no pitch, just the experience.

