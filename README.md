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

## What it does

- Groups top-level sessions by server and project (`projectId`, falling back to `directory`);
  subagent sessions are skipped. The project name is the shortest directory's folder name.
- Draws each project as a native-style row: an 18-pt icon tile, the project name, status dots,
  and a hover-only action overlay (New session, Pin, plus a drag grip for pinned projects) with
  4-pt spacing between the icons, revealed when the row is hovered or focused. While the row is
  hovered the trailing status dots fade to opacity 0 (keeping their layout width) so they do not
  sit under the action overlay. While hovered, a flow gutter exactly matching the overlay width
  (56 pt, or 78 pt with a pinned drag grip) reserves the right side, so long project names truncate
  with the existing ellipsis before the buttons instead of showing beneath them; leaving removes
  the gutter and restores the full title width. The pinned-project drag grip can be hidden from
  Settings. Finished-unopened session indicators appear before the project name: **Detailed**
  (default) renders a green finished dot and an accent unread dot, plus a danger error dot when a
  finished session failed (two or three dots); **Compact** shows one dot; **Off** hides them. The
  existing trailing needs/busy/error dots stay at the row end, with a trailing error dot
  suppressed when the front finished-error dot already shows it.
- **Project icon.** The plugin reads `GET /api/project` (per connected server, via
  `Server.Resource`) and picks the image the same way Desktop's `ProjectIcon::source` does:
  1. `icon.override` when set (a chosen image; data URLs and http(s) URLs work through
     `Images.Load`);
  2. otherwise no image when `icon.color` is set — the chosen color tints the letter tile
     (`orange`, `yellow`, `cyan`, `green`, `red`, `pink`, `blue`, `purple`);
  3. otherwise OpenCode's own favicon for OpenCode's repository project ids;
  4. otherwise `icon.url`, the data URL the server discovered in the project folder (its
     `ProjectIcon` scan looks for app icons, `favicon.*`, logos, `.icns`, Xcode
     `.appiconset`/`.xcassets` catalogs, Icon Composer `.icon` bundles, SVG/PNG/JPG/WebP/ICO files).
     That is the same source
     OpenCode's home and sidebar use for project avatars.
  The image renders through `ui.image` with the letter tile as placeholder and fallback when
  loading fails. Without an image, the letter tile uses the eight `avatar-*` tokens with
  `avatar-text` and a deterministic color hash. The project's display `name` from the projects
  API is used when present; otherwise the directory's folder name.
- Click a project row to expand or collapse its sessions under it. Expanded projects are saved in
  the `expanded-projects` store. Every project starts collapsed on a fresh install.
- Expanded sessions are ordered: needs input (`waiting-permission`, `waiting-question`) → working
  (`busy`) → failed (`error`) → idle, then most recently updated first. Each row has a status dot,
  truncated title, relative time, and the selected/routed session uses the native selected fill
  across the full 226-pt row starting at x=11, with its 8-pt left inset aligning the status dot,
  nested Pinned/Sessions headings, and Show more row with the project icon start at x=19 while
  the session title begins at x=31; the title stays vertically centered and truncates with an end
  ellipsis. Status colors use OpenCode's semantic tokens: needs input `status-warning` (attention),
  working `accent` (blue), failed / finished error `status-danger` (red), idle `border-strong`
  (muted), and a finished unopened/unread session gets `status-success` (green), distinct from
  blue. A session transitioning working (`busy`) → finished while unopened/unread keeps the
  finished marker until it is routed or opened from the plugin.
- Shows **3 sessions** per project by default (3 / 6 / 9 / 12 / 15 presets or a custom whole
  number in Settings), then a **Show N more** button (`show-all-projects` store). When expanded,
  a **Show less** button below the last session collapses the list back to the configured limit.
  Projects behave the same way with 3 / 6 / 9 / 12 / 15 presets, a custom whole number, and a
  **Show N more** button for hidden projects.
- Click a session row to open or focus it in a tab (`Tabs.Open`).
- **List options** with the rightmost sliders button in the Projects header (the app's native
  nested menu via `Menu.OpenAsync` at anchor `project-sidebar-sort`, mirroring the sidebar List
  options and opening below the button to the right like the other plugin menus). The header shows
  only icon buttons (settings gear to the left of List options) and no
  selected-sort text label; the menu's checkmarks show the active choices:
  - **Sort ▸** (`sort-mode`): **Running first** (default — projects with sessions needing input or
    working first; each group newest activity first, then name), **Recent activity** (newest
    activity first) or **Name (A-Z)**. The submenu shows the active choice with a check.
  - **Group by ▸** (`group-by`): **Don't group** (default) or **Status** — projects are placed
    under **Needs you** (sessions needing input or failed), **Working** (busy) and **Idle** section
    headings with per-section counts, keeping the chosen sort inside each section.
  - **Show on row ▸** (`show-time`): **Time** toggles the relative time labels on session rows.
  - **Actions ▸** (`row-actions`, `hide-action`): configures hover quick-action buttons pinned to
    the end of session rows:
    - **Pin** (checked by default) shows a quick pin button that toggles `pinned-sessions`.
    - **Hide ▸** shows the native choices: **Off**, **For 1 hour**, **For 4 hours**, **For 1 day**,
      **For 1 week**, **Until reply**, **Forever**, then **Ask each time**. A fixed choice makes the
      quick Hide button hide immediately with that rule; **Ask each time** opens the six Hide choices
      when the quick button is pressed; **Off** removes the quick Hide button.
    - The quick-action overlay is invisible until the session row is hovered or focused and does not
      take layout width from the title. The row's `onHover` handler records the hovered row, and
      while the quick actions show the relative time label is faded to opacity 0 (keeping its
      layout width) so the pin/time do not overlap visually. The right-click session menu stays
      unchanged.
    - Not offered because the plugin API has no matching capability: **Mark read** (no read/unread
      state or notification control), native **Sort → Manual** drag order, and **Project/Server**
      second-line row options (sessions already sit under their project and rows are single-line).
    - `Menu.OpenAsync` closes after each pick, so checkbox toggles do not keep the menu open the way
      the host's own options popup does; reopen it to change another option. Submenu current values
      are shown by check marks rather than a value hint (the plugin menu API has no submenu detail).
- **Pin** with the hover pin button on any project row (`pinned-projects` store). Pinned projects
  sit above the rest in their own pin order, independent of the selected Sort, and their pin button
  is highlighted in the accent color. With more than one pinned project the project context menu
  adds **Move up** / **Move down**. The row's hover overlay also has a **New session** button
  (draft tab for the project folder via `Tabs.Open`) and, on pinned projects, a drag grip beside
  Pin (`project-drag-handles` store, default on, can be hidden in Settings), spaced 4 pt from Pin.
  Dragging the grip onto another pinned project (`ui.dropZone` group
  `project-sidebar:pinned-projects`) reorders the pin list: edge drops use `before` / `after`,
  and a middle (`inside`) drop moves after the target when dragging downward or before it when
  dragging upward. An edge drop on the near edge of the adjacent row moves past that row instead
  of leaving the list unchanged, so dropping anywhere on a neighboring pinned row reorders. The
  host drop indicator marks the target while dragging (an accent outline over the row for an
  inside drop, or an accent line at its top/bottom for an edge drop), and stays registered after
  rows shift from expanding, collapsing, or changing sections.
  Unpinned rows are not draggable or drop targets; drop zones remain when the grip is hidden.
  Enabling **Pinned projects section** in Settings puts pinned projects under a **Pinned** heading
  (with count) above a **Projects** heading (with count) for the rest; it can be used together
  with **Pinned sessions section**. (The host `ui.dragItem` needs pointer-down without a competing
  `onPress`, so pinned rows expose a grip drag source instead of wrapping the pressable row
  itself.)
- **Commands and native session menus** (`src/contributions.ts`, contract 1.22):
  - Command palette: **Project sidebar: Toggle Projects** (`mod+alt+shift+p`, collapses/expands the
    Projects list) and **Project sidebar: Open Settings** (`mod+alt+shift+s`, opens the Project
    sidebar settings modal). Both live in the **Project sidebar** palette group and can be rebound
    in Settings → Shortcuts.
  - Native `session.row` menu contributions: **Pin in Project sidebar** /
    **Unpin from Project sidebar** and **Mute in Project sidebar** / **Unmute in Project sidebar**.
    They update the plugin's own `pinned-sessions` / `muted-sessions` stores, so the Projects list
    reflects the change immediately. The pair shown depends on the session's current state, and
    missing sessions are hidden. These contributions require host contract 1.22 and are skipped on
    legacy 1.21 hosts.
  - The native session row menu is host-owned. In OpenCode 2.6.4 the Home session rows include
    these contributions; the new Sessions sidebar's Recent-row menu is built by a separate host
    path that does not include plugin `session.row` extras. The plugin's own session rows keep
    their full right-click menu in every case.
- **OpenCode action rows** (`opencode-actions`, default **Off**): adds a plugin-rendered copy of
  OpenCode's **New session**, **Home**, **Search sessions**, and **Automations** sidebar buttons.
  Choose **Inside Projects** (directly under the Projects header, above the project/session list),
  **Below Projects**, or **Above Projects** in Settings, or **Off** to hide them. The rows use
  the native 28-pt layout with the matching icons/labels and run the host commands
  (`session.new`, `home`, `sessions`, `automations.open`); Home and Automations show the active
  state. They stay visible when Projects is collapsed, and the existing **Sidebar position**
  setting moves the whole plugin (including these rows) between header and footer. OpenCode's own
  sidebar action rows remain host-owned and cannot be hidden by a plugin; **Off** avoids duplicate
  rows.
- **Settings** (`src/settings.ts`):
  - A **settings-gear button** sits to the left of the rightmost **List options** sliders button in
    the Projects header (and stays visible while the list is collapsed). It opens the native
    **Project sidebar settings** modal (`ctx.AddDialog` + `Dialog.Open("settings")`) with a compact
    three-tab bar (**Projects**, **Sessions**, **About**) built with `ui.tabs`; only the active
    tab's card is shown, so the modal height is 480×613 on Projects, 480×377 on Sessions, and
    480×249 on About at default sizes with no scrollbar. The active tab is remembered in a memory
    store (`settings-tab`), and hosts without `ui.tabs` fall back to the stacked cards. Changing a
    control updates its store and the sidebar live.
  - A dedicated **Project sidebar** page also exists in Settings (navigation icon `sidebar`,
    search entries for all nine settings) with the same **Projects**, **Sessions**, and **About**
    cards stacked for the full-page layout. The old rows under **Settings → Plugins** were removed
    so the settings are not buried there.
  - **Projects** card:
    - **Sidebar position** (`placement`): **Header** (default, `sidebar.section` at the top) or
      **Footer** (`sidebar.footer`, below the native session list — the host's footer slot has its
      own 240 pt scroll cap). Changing it withdraws and re-adds the slot live.
    - **Projects shown** (`project-limit`): compact **3 / 6 / 9 / 12 / 15 projects** presets and
      **All projects** (default) in the select (six options, fully visible without scrolling), plus
      a **Custom** button beside it that opens a prompt for a whole number (1-999); a custom value
      shows in the select via its placeholder. Extra projects sit behind a **Show N more** button
      that reveals the rest; changing the limit resets Show more.
    - **Project drag handles** (`project-drag-handles`, default on): show/hide the drag grip on
      pinned project rows; **Move up** / **Move down** remain in the context menu.
    - **Pinned projects section** (`pinned-project-section`, default off): when on, the project
      list shows a **Pinned** heading (with count) above pinned projects, then a **Projects**
      heading (with count) above the rest. Works alongside the pinned sessions section.
    - **Project status style** (`project-status-style`, default **Detailed (2-3 dots)**):
      **Detailed** shows finished + unread (+ error if failed) dots before the project name;
      **Compact (1 dot)** shows one dot; **Off** hides the finished-session indicators.
    - **OpenCode actions** (`opencode-actions`, default **Off**): **Off**, **Inside Projects**
      (under the Projects header, above the list), **Below Projects**, or **Above Projects** for the
      plugin-rendered New session / Home / Search sessions / Automations rows.
  - **Sessions** card:
    - **Sessions per project** (`session-limit`): compact **3 / 6 / 9 / 12 / 15 sessions** presets
      (default 3) and **All sessions** in the select, plus a **Custom** button beside it for any
      whole number (1-999), shown via the select placeholder. Extra sessions stay behind **Show N
      more**; expanding shows **Show less**, which collapses the list back to the limit; changing
      the limit resets Show more.
    - **Pinned sessions section** (`pinned-session-section`, default off): when on, expanded
      projects show a **Pinned** heading (with count) above their pinned sessions, then a
      **Sessions** heading (with count) above the rest of the sessions.
    - **Session drag handles** (`session-drag-handles`, default on): show/hide the drag grip on
      pinned session rows; **Move up** / **Move down** remain in the context menu.
  - **About** tab in the modal and **About** card at the end of the settings page: shows **Omid Reza
    Keshtkar** with clickable **LinkedIn** (`https://www.linkedin.com/in/omid-reza-keshtkar/`),
    **Website** (`https://omidrezakeshtkar.dev`), and **Feedback** email
    (`omidrezakeshtkar@outlook.com`, opens `mailto:`) links through the host's external opener.
- **Expanded list size**: the Projects list no longer has a fixed 360 pt inner scroll box. When
  expanded it takes the full sidebar width and its natural content height, showing all projects by
  default and pushing the built-in actions/native list further down (use the Projects shown setting
  to bound it). The host slot API does not expose the window/sidebar height, so the section cannot
  stretch itself to fill exactly the leftover sidebar height; it grows with its content.
- **Collapse the whole list** by clicking the **Projects** title in the header (`projects-collapsed`
  store). The header carries the app's folder icon beside the title (matching the Projects name);
  while collapsed the sliders button hides (the settings button stays visible), and reopening
  restores the projects and their expanded state.
- **Right-click a session row** for the native-style context menu (`ui.frame` `onContextMenu` +
  `Menu.OpenAsync` at the click coordinates):
  - **Rename** — prompt with the current title, then `PATCH /api/session/{id}` with `{ title }`.
  - **Copy ▸** — Session ID, Session title (unless it is a fallback title), Project ID.
  - **Export…** — fetches `GET /api/experimental/session/{id}/export` and saves the JSON through
    the native Save-As dialog (`Workspace.SaveFileAsAsync`).
  - **Pin / Unpin** — plugin-local session pin (`pinned-sessions`); pinned sessions sort first in
    their project in their own pin order (independent of status/sort) and show the accent pin icon.
    With more than one pinned session in a project the session menu adds **Move up** / **Move down**.
    Each pinned session row has a hover-only drag grip in the right hover overlay beside Pin (like
    pinned projects, spaced 4 pt from Pin; `session-drag-handles` store, default on, can be hidden
    in Settings). Dragging the grip onto another pinned session of the same project (`ui.dropZone`
    group `project-sidebar:pinned-sessions`) reorders the pinned sessions with the same
    direction-aware rule (after target when dragging down, before it when dragging up, and past
    an adjacent target when an edge drop would otherwise leave the order unchanged),
    and cross-project drops are ignored. The host drop indicator shows the same way as for
    pinned projects and stays registered after layout shifts. Enabling **Pinned sessions section** in Settings puts pinned sessions under a
    **Pinned** heading above a **Sessions** heading for the rest. While a session row is hovered and
    its overlay shows, both the relative time and the static accent pin icon fade to opacity 0 (so
    nothing sits under the hover buttons), and both return on leave. Sessions can also be pinned
    from the default hover quick Pin button.
  - **Mute / Unmute** — plugin-local (`muted-sessions`); a muted session's dot goes quiet and it
    stops counting in the project's status dots and sort rank.
  - **Hide ▸** — For 1 hour, For 4 hours, For 1 day, For 1 week, Until reply, Forever
    (`hidden-sessions`). `Until reply` ends when the session's `messagesVersion` changes; timed
    entries expire on their own. While anything is hidden the submenu also offers
    **Show N hidden sessions**.
  - **Delete…** — confirmation dialog, `DELETE /api/session/{id}`, closes matching open tabs and
    clears the session's plugin preferences.
- **Right-click a project row** for project actions: **New session** (draft tab in the project
  folder via `Tabs.Open`), **Pin / Unpin project**, **Expand / Collapse sessions**, **Copy path**,
  **Copy name**, **Copy project ID** when it has one, and **Reveal in Finder / Show in Explorer /
  Reveal in File Manager** (`System.Reveal`).
- **Right-click the Projects header** for **Hide / Show projects** and **Show N hidden sessions**.
  Server failures from Rename, Export and Delete appear as error toasts.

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
| `tests/plugin-actions.test.mjs` | Self-contained Bun mock-host harness (212 checks) covering menus, settings tabs, About links, limits, drag/drop, progress dots, commands, native `session.row` items, OpenCode action rows, and legacy contract handling. |
| `docs/screenshots/` | README screenshots captured from the headless fixture with fake demo data (overview, hover actions, pinned sections, drag reorder, list options, OpenCode actions, and compact settings tabs: Projects, Sessions, About). |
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
**Pinned / Recent / Running** sections. The list has no fixed inner height cap and grows with its
content, so all projects are shown by default while the native list moves lower. With **Footer**
placement it fills `sidebar.footer`, rendered below the native session list (the host caps that
footer region at 240 pt with its own scroll). The plugin cannot measure the window/sidebar height
through the plugin API, so it cannot stretch a section to fill the exact leftover sidebar height.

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
- The Projects section grows with its content instead of filling a measured leftover height (the
  slot API exposes no window or sidebar size). Use **Projects shown** / **Sessions per project** in
  Settings to keep the list compact; Footer placement is limited by the host's 240 pt footer slot.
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

- `bun run typecheck` (`tsc --noEmit`, strict, using `@opencode/plugin/gui-experimental/tsconfig.json`
  for 2.6.4, contract 1.22) passes with no errors; the installed runtime folder matches the
  workspace copy.
- Current 2.6.4 stable and Dev 0.0.0-dev-1491 headless checks: `--plugin-index` reports plugin
  version `1.0.0`, contract `1.22`, commands `project-sidebar.toggle-projects`
  (`mod+alt+shift+p`) and `project-sidebar.open-settings` (`mod+alt+shift+s`) in section
  Navigation; the Projects section still renders; and right-clicking a Home session row opens
  the host Session menu with **Pin in Project sidebar** and **Mute in Project sidebar**. Clicking
  **Pin in Project sidebar** then reopening the same row menu shows **Unpin from Project sidebar**,
  confirming the callback updates plugin state. Both checks were run on 2.6.4 stable and Dev
  0.0.0-dev-1491.
- Current 2.6.4 stable and Dev headless settings checks: the gear opens the tabbed modal at
  480×612.5 (Projects tab), clicking **Sessions** switches the card and shrinks it to 480×377, and
  clicking **About** shows **Omid Reza Keshtkar**, LinkedIn URL, website, and feedback email in a
  480×249 dialog; the three contacts render as `ui.rich` links routed through `System.OpenExternal`.
  All tabs fit without scrolling; `settings-tab` keeps the active tab. Without `ui.tabs` the modal
  falls back to three stacked cards.
- Current 2.6.4 stable and Dev headless checks for **OpenCode actions**: selecting **Inside Projects** places the four 28-pt rows
  directly under the Projects header (y103-228) and above the project list (starts y229), selecting
  **Below Projects** puts them after the list, and selecting **Above Projects** places them before
  the header. Clicking Home opened the host Home route, Automations opened the Automations route,
  Search sessions opened the host Search sessions dialog, and New session opened a draft tab; Off
  (default) renders no plugin action rows. The installed runtime matches the repository.
- The Bun test harness (212 checks) now also covers command registration/keybinds and run actions,
  the four `session.row` menu items, their `when` visibility, pin/unpin and mute/unmute store
  updates, `hostContractAtLeast` parsing, the settings tab bar and tab switching (Projects, Sessions,
  About) with the legacy stacked-card fallback, the OpenCode actions setting/select and rendered
  inside/below/above/off rows with host-command and active-route checks, the About card with the
  author, LinkedIn, website, and mailto feedback links plus their external-open handler, session
  Show more / Show less expansion and collapse, and a simulated contract 1.21 host (no
  `AddMenuItem`): commands register and no exception is raised.
  The installed folder matches the workspace copy.
- The source keeps compatibility with older contract 1.21 hosts via runtime checks
  (`typeof ctx.AddCommand`, `typeof ctx.AddMenuItem`, and `plugin.contract` minor-version gating);
  the manifest targets 1.22, which a 1.21 host loads with its standard newer-minor warning.
- Earlier checks below were recorded on OpenCode 2.6.3 stable before it updated to 2.6.4; the
  plugin was not regressed by those behavior-preserving features and the current-build checks
  above are the release gate for 2.6.4.
- The TypeScript entry `src/index.ts` and its relative ESM modules load and render identically on
  both OpenCode 2.6.3 stable and Dev 0.0.0-dev-1491 (same layout-node/glyph counts and menus).
- Header collapse verified with headless click scripts on the Dev build: one click on **Projects**
  removed the list (no project rows, `Show projects` label, folder icon kept, sliders control
  hidden, settings gear kept); a second click restored the list and sliders control. The header
  renders the folder icon + Projects title on Dev and 2.6.3 stable with the folder icon starting at
  the native 19-pt inset (16 pt square) and the label at x=43 (8-pt icon-to-text gap), matching the
  New session / Home / Search sessions / Automations rows. The header shows only the settings-gear
  button (left) and the rightmost List options/sliders button, with no selected-sort text label;
  both buttons open their native surfaces at the new positions.
- Headless Rune renders with `--plugin-dir` on both OpenCode 2.6.3 and Dev 0.0.0-dev-1491 show the
  Projects header, native letter tiles, status dots, hover pin overlay (opacity 0 until hovered),
  and all 6 fixture projects with no fixed height cap (section 203 pt, native actions pushed below).
- Headless hover-gutter geometry on Dev and 2.6.3 stable: hovering an unpinned project shrank its
  main frame to 160 pt ending at x=177 with a 56-pt hover gutter and overlay starting at x=179;
  hovering a pinned project shrank the main frame to 138 pt ending at x=155 with a 78-pt gutter
  and overlay at x=157, so the title (truncate enabled) ends before the buttons. Leaving removed
  the gutter and restored the full width; the New session click at the overlay still opened the
  project draft tab on both builds.
- The Settings → Extensions → Plugins scene no longer contains the plugin's buried rows (the
  removed `AddSetting` entries); the header modal and dedicated Project sidebar settings page are
  the settings surfaces. A footer-placement variant rendered the Projects list under
  `plugin-sidebar-footer` (region at y≈687, 203 pt tall) instead of `sidebar.section`.
- Headless input scripts on the Dev build verified interactions:
  - clicking a project row (harbor) revealed its session rows; clicking again collapsed it;
  - clicking a revealed session row opened "Migrate config loader to the new schema" in the
    main view;
  - hovering a project row revealed its pin button; clicking it pinned that project to the top;
    pinning a second project followed in pin order, and **Move down** from the pinned project's
    context menu swapped their order;
  - clicking the sliders button opened the native menu (Running first / Recent activity / Name
    (A-Z)) and picking one updated the project order; the header has no selected-sort text label,
    and the menu checkmarks show the active choice.
  - The pin svg and sliders icon render after switching from unknown icon names.
- Icon logic was exercised in a VM harness with mocked services and a fake `GET /api/project`
  response: `override` wins over `color` and `url`; `color` suppresses the image and tints the
  tile; OpenCode repository ids get OpenCode's favicon; the discovered `url` renders with a letter
  fallback; the projects API display name replaces the folder name; pinned and name sort orders
  hold.
- Headless renders with a forced data-URL icon showed the image inside the 18-pt tiles on both Dev
  and 2.6.3 stable (and on 1.22 dev), and an invalid data URL fell back to the letter tiles. The
  fixture scene has no connected server, so it renders the normal letter-tile fallback.
- Headless right-click scripts on Dev 0.0.0-dev-1491 and 2.6.3 stable verified the native session
  menu (Rename, Copy ▸, Export…, Pin, Mute, Hide ▸, Delete…), the project menu (New session, Pin
  project, Expand sessions, Copy path/name/project ID, Reveal in Finder) and the header menu.
  Clicked through: session Pin added the accent pin, Hide → For 1 hour removed the row, project Pin
  moved the project to the top, Expand sessions opened the project, header Hide projects collapsed
  the list, Delete opened the confirm dialog, Rename opened the prompt with the current title, and
  Export surfaced the expected "Server local is not connected" error toast in the fixture.
- The Bun test harness `tests/plugin-actions.test.mjs` importing the real TypeScript entry with mocked host modules passed 212/212
  checks: menu structure (session, project, header and List options with all submenus),
  PATCH/DELETE/export requests and options, export Save-As name and content, Copy actions,
  pin/mute/hide stores, hidden filtering and until-reply hiding, all-hidden recovery, project
  actions, List options pick handling (sort, group by, time, pin action, hide action modes), quick
  pin and quick hide buttons, tab closing on delete, the Projects header icon/text spacing
  (16-pt icon, 8-pt gap matching native rows), no selected-sort label and the settings-left /
  options-right header order (including collapsed), project hover gutter widths (56 pt unpinned,
  78 pt pinned, 56 pt with drag handles hidden, removed on leave), active session selected frame
  spanning the full row with 8-pt left / 8-pt right content padding aligned to the project icon x=19,
  the header settings dialog with separate Projects and Sessions cards and nine controls (five
  selects + four switches), including the OpenCode actions select (Off / Inside Projects / Below
  Projects / Above Projects) and its rows and host commands, the header settings-gear button opening it (also while collapsed),
  removal of the buried `AddSetting` rows, switch/select defaults and store writes including
  project-status-style validation, Projects shown / Sessions per project compact 3 / 6 / 9 / 12 /
  15 presets + All + separate Custom button, custom prompt writes and invalid-number toast
  rejection, custom value shown via select placeholder, project/session limit slicing with working
  Show N more buttons, session Show less collapse back to the limit, and Show more reset on limit
  change, live Withdraw/re-Add slot switching
  between `sidebar.section` and
  `sidebar.footer`, hover-only project
  action overlay with New session opening a draft tab, custom pinned project and session ordering,
  Move up / Move down on both, Pinned/Projects project-section headings with counts and order (and
  flat list when off), the dedicated settings page with both cards and nine indexed entries,
  hover fading the row time, static session pin and project status dots while overlays show and
  restoring them on leave, pinned project/session drop zones with right-side drag grips beside Pin
  (4-pt gap), drag-handle visibility settings keeping the drop zones, Pinned/Projects and
  Pinned/Sessions section headings with counts and order, finished-unread progress tracking
  (working → idle shows the green finished dot and two project dots; working → error shows three
  dots including danger and suppresses the duplicate trailing error dot; routing or opening the
  row clears the indicator; detailed/compact/off styles; finished/error/unread color tokens),
  direction-aware inside drop placement (downward center drop moves after the target, upward
  before it, explicit before/after preserved for projects and sessions), working drop reorder and
  cross-project rejection, and unpinned projects and sessions not being draggable.
  The static fixture scene does not change session statuses, so the transition cases are exercised
  in this harness with mocked session updates.
- Headless click scripts on Dev and 2.6.3 stable verified the List options menu root and its
  submenus, picking **Group by → Status** produced Needs you / Working / Idle headings on both
  builds, **Show on row → Time** hid the session times, **Sort → Name** reordered projects,
  **Actions → Pin** removed the hover pin buttons, **Actions → Hide → For 1 hour / Ask each time**
  added the quick hide button and **Ask each time** opened the six Hide choices, **Off** removed the
  quick hide button, quick-pin pinned a session, quick-hide hid one, and clicking a session row
  outside the quick buttons still opened the session.
- Headless hover checks on Dev and 2.6.3 stable: hovering a pinned session row set its `ago` text
  and static accent pin icon to opacity 0 while the right hover overlay (drag grip + Pin) went to
  opacity 1; moving away restored both (opacity 1) and hid the overlay (opacity 0). Hovering a
  project row changed its trailing status dots to opacity 0 (other rows stayed 1) and moving away
  restored opacity 1 on both builds. The Settings scene shows the **Project sidebar** navigation
  entry on both builds, and clicking it renders the page title, description, and separate Projects
  and Sessions cards with nine controls.
- Headless settings modal checks on Dev 0.0.0-dev-1491 and 2.6.3 stable: the Projects header shows
  the settings-gear button (x183) to the left of the rightmost List options sliders button (x209),
  with no selected-sort text label; clicking the gear opened the native
  `project-sidebar.settings` dialog's current compact tabbed layout (480×613 Projects tab,
  480×377 Sessions tab, 480×249 About tab; hosts without `ui.tabs` use the historical stacked
  cards) with the title, description, **Projects**, **Sessions**, and **About** tabs (six Project
  rows, three Session rows, About author + links), five selects and four switches,
  all visible on the active tab without scrolling. The **Project status
  style** select renders with **Detailed (2-3 dots)** (the default), **Compact (1 dot)** and
  **Off**. Clicking the sliders button at its new rightmost position still opened the List
  options menu. Choosing **Footer** in Sidebar position updated the dialog select, moved the
  Projects slot to `sidebar.footer`, and kept the modal open on both builds. Toggling **Pinned
  projects section**, **Pinned sessions section**, and **Session drag handles** produced
  Pinned/Projects and Pinned/Sessions headings with counts and removed the session grip; toggling
  **Project drag handles** off removed the project drag grip while keeping the project action
  overlay and drop zone. Collapsing the Projects list hid the sliders button but kept the
  settings-gear button (moving it to the rightmost column at x209), which still opened the modal
  on both builds.
- Headless limits checks on Dev and 2.6.3 stable: the Projects shown picker shows 3 / 6 / 9 / 12 /
  15 projects and All projects — all 6 rows fully visible inside the popup with no scrolling — and
  a visible Custom button beside the select. Clicking Custom opens the native prompt "Custom
  projects shown" with initial 3; confirming left 3 project rows (lumen, harbor, tidepool) with a
  "Show 3 more" button, and clicking it revealed all 6 projects and removed the button. The
  Sessions per project selector shows the same 6 fully visible options with default 3 sessions and
  its own Custom button; on 2.6.4 stable and Dev, expanding lumen showed its fourth session and a
  **Show less** button, and pressing **Show less** restored the three-session limit with **Show 1
  more** back in place. The Bun harness covers both transitions.
- Headless new-action checks on Dev 0.0.0-dev-1491 and 2.6.3 stable: the project row hover overlay
  renders `[New session][drag grip (pinned only)][Pin]` with 4-pt gaps; clicking New session on
  tidepool opened a draft tab showing "New session" and `/Users/demo/code/tidepool`. The pinned
  session hover overlay is the same right-side `[drag grip][Pin]` pair (the old left-indent grip is
  gone), and hovering a pinned session hides both its relative time and static accent pin icon
  (both opacity 0) so only the overlay buttons show. Pinned rows keep the same 28 pt height; the
  grip's tooltip reads "Drag to reorder".
- Headless real drag gestures on Dev 0.0.0-dev-1491 and 2.6.3 stable: pinning two projects
  (harbor, lumen) moved them to the top with the hover-only grip beside Pin; dragging lumen's grip
  up onto harbor's row and dragging harbor's grip down onto lumen's row center both reordered the
  list to lumen,harbor (previously the downward center drop was treated as before and left the
  order unchanged). Pinning two sessions in harbor and doing the same upward/downward center drops
  swapped the order from session 6,7 to 7,6 both ways (cross-project drops stay ignored). Clicking
  a pinned project's main row still expanded/collapsed its sessions, right-clicking it opened the
  project menu with **Move up** / **Move down**, and quick-pin plus the hover time/pin fade still
  worked.
- Headless active-session geometry on Dev and 2.6.3 stable: the routed session's selected main
  frame spans [11,128,226,28] (fill #ffffff1a); its 8-pt left inset puts the status dot at
  x=19, title at x=31 (width 168.56), aligned with the project tile start at x=19; title centerY
  stays 142, time stays at x=205.56, end-ellipsis truncation remains, and nested Pinned/Sessions
  headings plus Show more labels also start at x=19. Inactive rows keep the same content padding.
- Headless pinned-session section check with **Pinned sessions section** enabled (one pinned, one
  unpinned session in harbor) rendered the **Pinned** heading with count 1, the pinned row, the
  **Sessions** heading with count 1, then the unpinned row; disabling the setting returned the
  flat pinned-first order without headings.
- Headless pinned-projects section check with **Pinned projects section** enabled: one pinned
  project (harbor) and five remaining showed a **Pinned** heading with count 1, the harbor row, a
  **Projects** heading with count 5, then the other five projects. With both Pinned projects
  section and Pinned sessions section enabled, the tree showed the project Pinned(1)/Projects(5)
  sections and harbor's session Pinned(1)/Sessions(1) sections together on Dev and 2.6.3 stable;
  disabling the projects setting returned the flat pinned-first list.
- The installed copy in the global plugins folder triggers the host's first-run Enable prompt
  (now listing `server-write` and `workspace-write`); live trust approval and live click-through
  in the real window were not automated.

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

