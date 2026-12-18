# Project sidebar

An experimental OpenCode Desktop GUI plugin (`gui-experimental`, contract 1.22) that adds a
native-looking project list to the sidebar. Each project shows the same icon OpenCode Desktop
picks for it (a discovered favicon/app icon or a chosen override), falling back to the app's own
color letter tile. Clicking a project reveals its sessions underneath, projects can be sorted and
pinned, and active work bubbles up.

It is written in TypeScript and loaded directly by OpenCode Desktop (no build step), in
OpenCode Desktop 2.6.4 (stable, contract 1.22) and 0.0.0-dev-1491 (dev, contract 1.22). Plugin
version is `1.0.0`. Compatibility with contract 1.21 hosts is kept at runtime: older hosts
load a newer minor contract with one warning, commands still register, and the new `session.row`
host-menu contribution is skipped. It requests `server-write` (Rename and Delete session) and
`workspace-write` (the Save-As dialog for Export); everything else is UI and read-only.

## Contents

- [Why this plugin](#why-this-plugin)
- [Screenshots](#screenshots)
- [Features](#features)
- [Files](#files)
- [Development](#development)
- [Install](#install)
- [Where it appears, and why it does not replace the native list](#where-it-appears-and-why-it-does-not-replace-the-native-list)
- [Limitations](#limitations)
- [Verification](#verification)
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
    <td align="center"><img src="docs/screenshots/list-options.png" width="260" alt="List options menu"><br><sub><b>List options</b> — Sort, Group by, Show on row, Actions</sub></td>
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
- **Sessions:** rows show status, title, relative time, and finished/unread markers; clicking opens
  or focuses the session tab. Lists show 3 sessions by default, with **Show N more** to expand and
  **Show less** to collapse back to the configured limit.
- **Pinning and ordering:** pin projects and sessions, drag pinned rows to reorder, use **Move up** /
  **Move down** from context menus, and optionally group pinned items under **Pinned** headings.
- **List options:** sort by running first, recent activity, or name; group projects by status; toggle
  relative times; configure hover quick actions (Pin and timed Hide).
- **Settings:** a compact tabbed modal (**Projects**, **Sessions**, **About**) from the header gear
  and a matching **Project sidebar** settings page; controls cover placement, limits and custom
  numbers, drag handles, section headings, project status style, and OpenCode action rows.
- **Commands and native menus:** palette commands with keybinds plus contract-1.22 `session.row`
  Pin/Unpin and Mute/Unmute contributions; plugin rows keep full right-click menus for Rename,
  Copy, Export, Pin, Mute, Hide, and Delete.
- **OpenCode actions:** optionally render New session, Home, Search sessions, and Automations rows
  inside, below, or above Projects.

Full behavior, settings, gestures, and store details live in
[Detailed behavior](docs/REFERENCE.md#detailed-behavior).

## Files

The plugin entry is `src/index.ts` (set via `entry` in `plugin.toml`). OpenCode Desktop compiles
`.ts` modules with its embedded transformer, so the host runs the TypeScript sources directly.

| File | Purpose |
| --- | --- |
| `plugin.toml` | Manifest: id `project-sidebar`, version `1.0.0`, contract `1.22`, `entry = "src/index.ts"`, capabilities `server-write` + `workspace-write`, twenty-two stores. |
| `src/index.ts` | Entry: gets services/stores, connects session/tab/route signals and the minute tick, creates actions, registers native contributions and settings, attaches the slot at `sidebar.section` or `sidebar.footer` from the placement setting. |
| `src/contributions.ts` | Host contract check, two palette commands with keybinds, and the four contract-1.22 `session.row` Pin/Unpin and Mute/Unmute menu contributions. |
| `src/state.ts` | Typed service getters (`createServices`, including `Commands`) and the twenty-two persisted stores (`createStores`). |
| `src/settings.ts` | Compact tabbed `Project sidebar settings` modal (`AddDialog` with `ui.dialogHeader` + `ui.tabs`: Projects, Sessions, About; one card visible per tab, with a stacked-card fallback when `ui.tabs` is absent) and dedicated `Project sidebar` settings page (`AddSettingsPage`) with stacked Projects, Sessions, and About cards, sharing the controls: Sidebar position, OpenCode actions, Projects shown, Project drag handles, Pinned projects section, Project status style, Sessions per project, Pinned sessions section, Session drag handles (native `ui.select` / `ui.switch` controls; Projects shown and Sessions per project use 3 / 6 / 9 / 12 / 15 presets, All, and a separate Custom button opening a prompt), plus the About card with author and contact links. |
| `src/constants.ts` | Limits, tile colors, tile image style, OpenCode favicon/ids, sort modes, group buckets, status ranks/labels/dot fills (including finished `status-success`), project status styles, hide choices and action modes. |
| `src/format.ts` | Pure helpers: folder names, initials, relative times, fallback-title check, session keys, list/object utilities. |
| `src/sessions.ts` | Session status ranking, hidden/reply rules, grouping into projects, project sorting. |
| `src/progress.ts` | In-memory `running → finished` transition tracker: marks finished unread/unopened sessions, stores the finished-error flag, clears them when routed or opened. |
| `src/projects.ts` | Project API types, OpenCode's `ProjectIcon::source` precedence, color hashing, `GET /api/project` reads. |
| `src/menus.ts` | Pure menu builders for the List options menu, and session, project and header right-click menus. |
| `src/actions.ts` | Imperative actions: menu opening, new-session draft tabs, session progress sync/open-read clearing, Rename/Export/Delete requests, Copy/Reveal, pin/mute/hide/show-all (projects and sessions) and store toggles. |
| `src/view.ts` | UI composition of the Projects header, project and session rows, finished-unread indicators before project names, status colors, hover action overlays (New session, Pin, drag grips), pinned-session section headings, project/session Show N more and session Show less buttons, limits and list sections. |
| `icons/pin.svg`, `icons/sessions-stack.svg` | Plugin icons: the pushpin (`pin` is not built in) and the Home/sessions-stack glyph matching OpenCode's sidebar action. |
| `package.json`, `tsconfig.json` | Development setup: `@opencode/plugin` ships the GUI contract types and `gui-experimental/tsconfig.json`; `bun run typecheck` and `bun test` run the checks. |
| `tests/plugin-actions.test.mjs` | Self-contained Bun mock-host harness (213 checks) covering menus, settings tabs, About links, limits, drag/drop, progress dots, commands, native `session.row` items, OpenCode action rows, and legacy contract handling. |
| `docs/screenshots/` | README screenshots captured from the headless fixture with fake demo data (overview, hover actions, pinned sections, drag reorder, list options, OpenCode actions, and compact settings tabs: Projects, Sessions, About). |
| `docs/REFERENCE.md` | Detailed behavior, settings, gestures, and the full verification history moved out of the README. |
| `.agents/skills/plugin-update-check/SKILL.md`, `AGENTS.md` | Daily OpenCode/SDK update check procedure and repository working rules. |
| `.gitignore` | Excludes `node_modules/`, `.DS_Store`, and the local update-check baseline. |

The runtime plugin folder holds `plugin.toml`, `src/`, `icons/`, `package.json`, `tsconfig.json` and
this README; `node_modules/` is only for local type-checking and is skipped by the host.

## Development

```sh
bun install          # dev-only: typescript + @opencode/plugin (GUI contract types)
bun run typecheck    # tsc --noEmit using @opencode/plugin/gui-experimental/tsconfig.json
bun test             # Bun mock-host harness (tests/plugin-actions.test.mjs)
```

## Install

The plugin is discovered from the global plugin folder (runtime files only, no `node_modules`):

```sh
mkdir -p ~/.config/opencode/plugins/project-sidebar
cp -R src icons plugin.toml package.json tsconfig.json README.md \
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

## Where it appears, and why it does not replace the native list

With the default **Header** placement the plugin fills the `sidebar.section` slot. The host renders
that section at the top of the sidebar contents (in the Sidebar / Side-tabs layout), above the
built-in **New session / Home / Search sessions / Automations** actions and above the built-in
**Pinned / Recent / Running** sections. The project list is a 360 pt maximum-height vertical scroll
box (`maxH: 360`, `scrollY: true`), so tall expanded lists scroll in place while the native actions
and session list below stay visible and usable. Short lists keep their natural height. With
**Footer** placement it fills `sidebar.footer`, rendered below the native session list (the host
caps that footer region at 240 pt with its own scroll). The plugin cannot measure the window/sidebar
height through the plugin API, so it cannot stretch a section to fill the exact leftover sidebar
height.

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
  `Sessions.List`; icons and display names come from `GET /api/project`. If a server is not
  connected or lists no icon, the letter tile is shown instead. The plugin does not scan project
  folders itself — it relies on the server's `ProjectIcon` discovery refreshed every minute and
  on session events.
- Expanded, pinned, sort, settings and "Show more"/"Show less" state lives in this plugin's own
  stores, not in OpenCode's native pinned sessions.
- The Projects list is bounded at 360 pt height with its own vertical scroll (the slot API exposes
  no window or sidebar size, so it cannot fill the measured leftover height). Use **Projects shown**
  / **Sessions per project** in Settings to keep the list compact; Footer placement is limited by
  the host's 240 pt footer slot.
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
- Rename and Delete mutate the session through the server API (`server-write`); Export opens the
  host Save-As dialog (`workspace-write`).
- Relative times refresh every minute through a cooperative `task.delay` tick.

## Verification

- `bun run typecheck` passes.
- `bun test` passes **213/213** checks, including contract 1.21 compatibility.
- Headless checks on OpenCode 2.6.4 stable and Dev cover commands and native menus, compact
  settings tabs, OpenCode action placement, limits, session **Show more** / **Show less**, and the
  bounded Projects scroll box while the native actions and session list stay reachable below.

Full headless evidence, harness coverage, and historical matrix live in
[Verification details](docs/REFERENCE.md#verification).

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

