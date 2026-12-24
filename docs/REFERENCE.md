# Project sidebar reference

Detailed behavior, settings, gestures, and verification notes for Project sidebar.

## Contents

- [Detailed behavior](#detailed-behavior)
- [Verification](#verification)

## Detailed behavior

- Groups top-level sessions by server and project (`projectId`, falling back to `directory`);
  subagent sessions are skipped. OpenCode-managed sessions are hidden by default when their title
  is **Memory maintenance** or starts with `flow:` (the Session API exposes titles, not metadata);
  **Sessions → Show managed sessions** (`show-managed-sessions`) reveals them in project rows and
  project search. Duplicate project records that share the same normalized folder
  path on a server are merged automatically into one project row (sessions and project IDs
  combined, smallest key kept as the stable representative; all constituent keys remain aliases
  for existing pin/expand/Show-more state and pin sorting). The project name is the shortest
  directory's folder name. When the visible projects span more than one server, they render under
  collapsible server headings (**Server → Projects → Sessions**) titled by `Servers.List()`
  display name with its optional badge (such as `SSH`) and project count; fold state is stored as
  `server:<key>` in `collapsed-sections`. Section order follows `Servers.List()`, then unknown
  servers sorted by key; names fall back to **Local** for `local`, the raw server key, or
  **Server** when empty. With zero or one visible server the flat layout and legacy heading/bucket
  keys are preserved, and server-list changes from `Servers.Changed` redraw the list.
- **Cross-device server sync:** the hybrid plugin's server half (`server.ts`, `rpc.ts`) registers
  RPC id `project-sidebar` with `getState` and `putState` and stores one JSON snapshot at
  `<config>/project-sidebar-sync.json` on the server machine (`OPENCODE_CONFIG_DIR` or
  `~/.config/opencode`; atomic temp+rename writes, serialized). The GUI's **Sync** tab enables sync
  (`sync-enabled`, default off) without a server picker: turning it on targets the local server
  (`sync-server` defaults to `local`). Discovery probes connected servers from `Servers.List()`
  with `getState`; when a server other than the current target holds sync data, `sync-offer`
  (memory) shows an **Enable sync** / **Switch sync** action in the Sync tab and a confirmation
  prompt asks to enable or switch sync to that server (dismissed server keys are not prompted again
  for the session). The tab shows the automatic target/status (`sync-status` memory) and
  **Sync now**; discovery runs at startup, on server-list changes, on the minute tick, and on
  visibility regain. The local baseline lives in
  `sync-meta`; `sync-device` identifies this machine. Portable state uses normalized project folder
  keys (`dir:<normalized>`) and session IDs; legacy `server::scope` / `server::session` keys remain
  recognized by view/action lookups, toggles, drag/reorder, and fold headings
  (`sessions:<portable>:pinned|other`, `server-name:<name>`,
  `projects-server:<name>:pinned|other`). Synced stores are pins/expanded/show-all projects,
  pinned/muted sessions, hidden sessions, collapsed sections, and preference stores; `update-state`,
  memory stores, and `sync-*` local stores are excluded. Sync passes merge list diffs against the
  baseline (remove locally deleted items, append locally added items, preserve local order on
  reorder-only changes), apply hidden-map additions/changes over remote, take local scalar changes,
  adopt server scalars and union lists/rules on a brand-new machine, preserve unresolved local
  legacy keys, and stamp server time/revision on `putState`. Failures update the status line without
  mutating local state.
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
  (`busy`) → failed (`error`) → idle, then most recently updated first. Each nested row has a status dot,
  truncated title, relative time, a subtle 1-pt guide rail under the project tile, and the
  selected/routed session uses the native selected fill across the full row. The guide and status
  dot are indented with the session content, and nested Pinned/Sessions headings, search rows,
  and Show more row use the same nested inset; the title stays vertically centered and truncates
  with an end ellipsis. Status colors use OpenCode's semantic tokens: needs input `status-warning` (attention),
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
- **New-session drafts:** **New session** on a project (hover button or context menu) expands the
  project and opens a draft tab in its folder (`Tabs.Open`). Open draft tabs from `Tabs.List()` are
  matched to their project by server and normalized directory and rendered as **Draft** rows with
  the project title, guide rail, selected state, and a close button. Clicking the row focuses the
  tab (`Tabs.Focus`); closing calls `Tabs.Close` and creates no session, so the row disappears
  without leaving an orphan session behind.
- **Open in editor:** the project context menu has an **Open in editor** item (after **Search
  sessions**, with the built-in `code` icon) that opens the `project-sidebar-editors` picker
  popover at the right-click point as a raised 256-pt menu card (`surface-1` fill, `border-weak`
  border, 10-pt radius, `floating` shadow) because the host positions popover content but does not
  draw a surface around it; a missing project folder disables the item. Editors are
  detected for `App.Platform`: **macos** probes `/Applications` and `~/Applications` app bundles
  plus PATH commands, **windows** probes PowerShell `Get-Command` applications and
  `%LOCALAPPDATA%`/`%ProgramFiles%` executable paths (including `JetBrains\\*` wildcards), and
  **linux** probes PATH commands and common `/usr/share`, `/opt`, and `/snap` executable
  locations. Detection also merges matching `Workspace.OpenInApps()` entries by bundle id or
  localized name, runs at window setup, caches for 60 seconds, and preserves catalog order. The
  catalog covers Visual Studio Code (and Insiders), Cursor, Windsurf, Antigravity, Kiro, Trae,
  Zed, VSCodium, Sublime Text, TextMate, Nova, BBEdit, Xcode, Android Studio, IntelliJ IDEA,
  PyCharm, WebStorm, PhpStorm, GoLand, CLion, Rider, RubyMine, DataGrip, GNU Emacs, and MacVim.
  Native `MenuEntry.icon` only accepts host/plugin icon names (monochrome SVGs), so the picker
  popover shows **real app icons**: host `OpenInApps` `ImageId`s when provided, otherwise PNG
  bytes extracted from the macOS app bundle's `CFBundleIconFile`/ICNS via `sips -s format png -Z
  64` or from the Windows executable via PowerShell `System.Drawing.Icon.ExtractAssociatedIcon`.
  Extracted PNGs are decoded from base64 and handed to `Images.FromEncoded`/`ui.image`; Linux and
  failed extractions fall back to the bundled `icons/editor-<name>.svg` monochrome icons. Choosing
  an editor closes the popover and opens the project's `directory` via a detached `Process.Spawn`
  (or `RunAsync` when `Spawn` is unavailable), preferring macOS `open -a` for app bundles and
  direct executables/PATH commands elsewhere; Windows `.cmd`/`.bat` launchers run through
  `cmd.exe`, and `Workspace.OpenIn(appId, directory)` is the fallback when a host-only editor has
  no process launch. With no detected editors the picker shows **No editors detected**; launch
  failures, empty folders, and picker-less hosts report an **Open in editor failed** / **Open in
  editor** error toast. On Web (no `Process` service) the probe does not run and no editors are
  detected.
- **Project search:** the hover overlay on every project row includes a magnifying-glass button
  (and the project context menu has **Search sessions**). It expands the project and shows an
  inline clearable `ui.field` under the row with a close button; Escape also closes it. Results
  combine matching local sessions (live status, pin/hide quick actions) with older and archived
  sessions fetched from `GET /api/session?parentID=null&order=desc&limit=100&directory=…` (with
  `search=…` for the title query and `cursor=…` for **Load more**). Scroll containers also auto-load
  the next page when scrolled near the bottom (`event.fy >= 0.9`, guarded against duplicate loads).
  Archived rows show an **Archived** marker, a hover restore button, and **Restore from archive**
  in their context menu; older rows open through `Tabs.Open` like local rows. Managed sessions
  from the server are filtered from results unless **Show managed sessions** is on.
  Server failures show an inline message while local matches remain searchable.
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
    headings with per-section counts, keeping the chosen sort inside each section. In a multi-server
    list these buckets are scoped inside each server section with keys `bucket:<server>:<bucket>`,
    and scoped Pinned/Projects subsections use `project-section:<server>:pinned|projects` with
    collapse keys `projects:<server>:pinned` / `projects:<server>:other`.
  - **Show ▸** (`show-time`): **Time** toggles the relative time labels on session rows.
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
  (with count) above a **Projects** heading (with count) for the rest; both headings are
  collapsible buttons without inline chevrons, persist folded state in `collapsed-sections`, and
  can be used together with **Pinned sessions section** (whose nested Pinned/Sessions headings are
  collapsible the same way). (The host `ui.dragItem` needs pointer-down without a competing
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
    tab's cards are shown, so the modal height is 480×709 on Projects, 480×377 on Sessions, and
    480×382 on About (Updates + About cards) at default sizes with no scrollbar. The active tab is
    remembered in a memory store (`settings-tab`), and hosts without `ui.tabs` fall back to the
    stacked cards. Changing a control updates its store and the sidebar live.
  - A dedicated **Project sidebar** page also exists in Settings (navigation icon `sidebar`,
    search entries for all ten settings) with the same **Projects**, **Sessions**, **Updates**, and
    **About** cards stacked for the full-page layout. The old rows under **Settings → Plugins**
    were removed so the settings are not buried there.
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
      list shows a collapsible **Pinned** heading (with count) above pinned projects, then a
      collapsible **Projects** heading (with count) above the rest. Works alongside the pinned
      sessions section.
    - **Project status style** (`project-status-style`, default **Detailed (2-3 dots)**):
      **Detailed** shows finished + unread (+ error if failed) dots before the project name;
      **Compact (1 dot)** shows one dot; **Off** hides the finished-session indicators.
    - **OpenCode actions** (`opencode-actions`, default **Off**): **Off**, **Inside Projects**
      (under the Projects header, above the list), **Below Projects**, or **Above Projects** for the
      plugin-rendered New session / Home / Search sessions / Automations rows.
    - **Projects scroll** (`project-scroll`, default **Whole section**): **Whole section**
      (global window-bound section scroll, no 360 pt cap), **List only** (fixed header, 360 pt
      scrollable list), or **Full height (no scroll)**. Full height shows an informational note that
      it has no scroll and suggests Whole section or List only for tall lists.
  - **Sessions** card:
    - **Sessions per project** (`session-limit`): compact **3 / 6 / 9 / 12 / 15 sessions** presets
      (default 3) and **All sessions** in the select, plus a **Custom** button beside it for any
      whole number (1-999), shown via the select placeholder. Extra sessions stay behind **Show N
      more**; expanding shows **Show less**, which collapses the list back to the limit; changing
      the limit resets Show more.
    - **Pinned sessions section** (`pinned-session-section`, default off): when on, expanded
      projects show a collapsible **Pinned** heading (with count) above their pinned sessions,
      then a collapsible **Sessions** heading (with count) above the rest of the sessions.
    - **Session drag handles** (`session-drag-handles`, default on): show/hide the drag grip on
      pinned session rows; **Move up** / **Move down** remain in the context menu.
    - **Show managed sessions** (`show-managed-sessions`, default off): show OpenCode-managed
      sessions such as **Memory maintenance** and `flow:` automation rows in project rows and search.
  - **About** tab in the modal (Updates + About cards) and **About** card at the end of the
    settings page: shows **Omid Reza Keshtkar** with clickable **LinkedIn**
    (`https://www.linkedin.com/in/omid-reza-keshtkar/`), **Website** (`https://omidrezakeshtkar.dev`),
    and **Feedback** email (`omidrezakeshtkar@outlook.com`, opens `mailto:`) links through the
    host's external opener.
  - **Updates from GitHub** (`src/update.ts`, in the modal's About tab and the **Updates** card on
    the settings page): shows version `1.5.0` and a link to
    `https://github.com/omidnw/project-navigator`, with **Check for updates** and **Update from
    GitHub** buttons. Check fetches `https://api.github.com/repos/omidnw/project-navigator/commits/main`
    and stores `latestCommit`, `latestSubject`, `latestDate`, and `checkedAt` in `update-state`
    (`Store.Memory` holds the transient `update-activity` phase). Status shows checking, updating,
    error, updated, up to date (`installedCommit === latestCommit`), or update available (including
    the first check with no installed-commit marker). Update fetches the commit again, downloads
    `https://codeload.github.com/omidnw/project-navigator/tar.gz/<sha>` as bytes, saves it to
    `App.TempDir()` via `WriteDataFileAsync("project-sidebar-update.tar.gz", bytes, { temp: true })`,
    and runs `/bin/sh` with `tar -xzf` + staging/copy on macOS/Linux, or PowerShell with `tar.exe`
    on Windows. The script verifies `plugin.toml` has `id = "project-sidebar"` and `src/index.ts`
    exists, backs up and replaces the installed files in
    `${OPENCODE_CONFIG_DIR:-$HOME/.config/opencode}/plugins/project-sidebar`, and restores the
    backup on copy failure. Success stores `installedCommit` and shows a toast; failures show inline
    error text and an error toast. Requires manifest capabilities `network` and `process`. When the
    optional `Process` service is missing (OpenCode Web), checking still works but the install button
    is disabled with a Desktop-only note and `update()` reports that installing is available in
    OpenCode Desktop.
- **Projects scrolling modes**: **Whole section** (`project-scroll = "window"`, default) makes
  the Projects section root (header, list, and optional OpenCode actions) grow to its natural height
  up to `maxH = max(200, windowHeight - 240)`, then scroll vertically as one container
  (`scrollY: true`) with no 360 pt cap. `windowHeight` is `Windows.ParentBounds().height /
  bounds.scale` because `ParentBounds` reports content size in physical pixels plus the DPI scale
  (on a 2x Retina display raw physical pixels would double maxH and leave an overflowing section
  with nothing to scroll), with a 620 pt window fallback (380 pt max height) when headless or
  unavailable; the 240 pt allowance covers Tabs layouts where native sidebar actions above the slot
  put the plugin header at y≈191. **List only** (`"list"`) keeps the header fixed and scrolls the
  list in a 360 pt box with its own show-all key and `stickBottom`. **Full height** (`"full"`)
  renders both with no scroll container and shows an informational note under the select: "Full
  height has no scroll; use Whole section or List only when the list exceeds the window." When
  **Show N more** / Show all projects or sessions expands, the scrolling container switches to a
  show-all key and requests a one-shot `stickBottom: true` only for that expansion render (consumed
  by the next render), so later renders such as selecting a session, route changes or timer ticks
  keep the user's current scroll offset instead of jumping to the bottom. Collapsing Show all
  returns to the top-anchored key. Requires the `windows` manifest capability for the actual
  window height when **Whole section** is selected.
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
  - **Archive / Restore from archive** — `PATCH /api/session/{id}` with `{ archived: true }` for
    active rows, or `{ archived: false }` for archived search rows. An archived session is hidden
    from normal project rows immediately, remains searchable with its **Archived** marker, and
    updates its hover restore action and marker on restore. The `archived-sessions` memory store
    also follows `session.archived` / `session.unarchived` server events so archives made outside
    the plugin hide/show the same way. Failures appear as error toasts.
  - **Delete…** — confirmation dialog, `DELETE /api/session/{id}`, closes matching open tabs and
    clears the session's plugin preferences.
- **Right-click a project row** for project actions: **New session** (expands the project and opens
  a draft tab in the project folder via `Tabs.Open`; unstarted drafts show as closable **Draft**
  rows under the project), **Search sessions** / **Close session search**, **Pin / Unpin project**,
  **Expand / Collapse sessions**, **Copy path**, **Copy name**, **Copy project ID** when it has one,
  and **Reveal in Finder / Show in Explorer / Reveal in File Manager** (`System.Reveal`).
- **Right-click the Projects header** for **Hide / Show projects** and **Show N hidden sessions**.
  Server failures from Rename, Export, Archive/Restore and Delete appear as error toasts.

## Verification

- `bun run typecheck` (`tsc --noEmit`, strict, using `@opencode/plugin/gui-experimental/tsconfig.json`
  for 2.6.4, contract 1.22) passes with no errors; the installed runtime folder matches the
  workspace copy.
- Headless scroll check on 2.6.4 stable (`new-navigation-busy`, all six projects expanded):
  the default **Whole section** mode scrolls the header with the list inside the window-bound
  container (fallback maxH 380: header y=70 → -155, lumen y=104.88 → -120.13, native actions stay
  fixed). **List only** keeps the header fixed and scrolls the list inside its 360 pt box (header
  y=70, native actions y=588 while project rows scroll). **Whole section** in Tabs layout
  (`sidebar-manual`, plugin header y=191) also scrolls (header y=191 → -34, lumen y=225.88 →
  0.88) while native actions stay fixed. Showing all sessions switches the scrollable container to
  a show-all key with one-shot `stickBottom: true` for the reveal render only.
- Selection scroll regression control (2.6.4 stable and Dev, `new-navigation-busy`, 1400×900, all
  six projects expanded, lumen **Show 1 more** active): after scrolling to header y=-30 and clicking
  the second lumen session, the old code re-applied sticky-bottom and jumped the header to y=-184
  (selected row y=-97); the one-shot fix keeps header y=-30, lumen y=4.88 and selected row
  y=57 (selected session changes s1 → s3). Clicking a session at the top after **Show 1 more**
  keeps header y=70 instead of jumping to y=-184.
- Retina/DPI scroll regression control (stable 2.6.4, 1400×600): with `Windows.ParentBounds()`
  simulated at `{ height: 1200, scale: 2 }` (600 logical pt window), the old code used maxH 960 and
  left the 605 pt section overflowing with no scroll (root [11,68,226,605], header stayed y=70);
  dividing by scale gives maxH 360 and wheel scrolls the section (root [11,68,226,360], header
  y=70 → -175, lumen y=104.88 → -140.13). A 1x/900 pt window gives the same 660 pt maxH as a
  2x/1800 pt physical bounds.
- Current 2.6.4 stable and Dev 0.0.0-dev-1491 headless checks: `--plugin-index` reports plugin
  version `1.5.0`, contract `1.22`, commands `project-sidebar.toggle-projects`
  (`mod+alt+shift+p`) and `project-sidebar.open-settings` (`mod+alt+shift+s`) in section
  Navigation; the Projects section still renders; and right-clicking a Home session row opens
  the host Session menu with **Pin in Project sidebar** and **Mute in Project sidebar**. Clicking
  **Pin in Project sidebar** then reopening the same row menu shows **Unpin from Project sidebar**,
  confirming the callback updates plugin state. Both checks were run on 2.6.4 stable and Dev
  0.0.0-dev-1491.
- Current 2.6.4 stable and Dev headless settings checks: the gear opens the tabbed modal at
  480×612.5 (Projects tab), clicking **Sessions** switches the card and shrinks it to 480×377, and
  clicking **About** shows the Updates and About cards in a 480×382 dialog with **Omid Reza
  Keshtkar**, LinkedIn URL, website, and feedback email; the three contacts render as `ui.rich`
  links routed through `System.OpenExternal`. All tabs fit without scrolling; `settings-tab` keeps
  the active tab. Without `ui.tabs` the modal falls back to four stacked cards
  (Projects, Sessions, Updates, About).
- Current 2.6.4 stable and Dev headless checks for **OpenCode actions**: selecting **Inside Projects** places the four 28-pt rows
  directly under the Projects header (y103-228) and above the project list (starts y229), selecting
  **Below Projects** puts them after the list, and selecting **Above Projects** places them before
  the header. Clicking Home opened the host Home route, Automations opened the Automations route,
  Search sessions opened the host Search sessions dialog, and New session opened a draft tab; Off
  (default) renders no plugin action rows. The installed runtime matches the repository.
- The Bun test harness (345 checks) now also covers Open in editor platform normalization, macOS
  Unix probe and Windows PowerShell probe scripts, catalog-ordered host `OpenInApps` + probe
  merging, base64 PNG decoding, macOS ICNS and Windows executable icon extraction scripts,
  `prepareEditorIcons` host-icon preservation, editor picker popover registration/rendering with
  real extracted icons and bundled fallbacks, picker selection/failure toasts, Windows `.cmd`
  launching through `cmd.exe`, detached `Spawn` preference, host `Workspace.OpenIn` fallback,
  empty-folder/error handling, disabled menu states, bundled `editor-*.svg` icon validation,
  command registration/keybinds and run actions,
  the four `session.row` menu items, their `when` visibility, pin/unpin and mute/unmute store
  updates, Archive/Archive failure/Restore requests, hiding archived rows from project rows,
  server archive/unarchive events and archived-row restore actions, new-session
  draft rows under matching projects with focus and close-without-session behavior,
  `hostContractAtLeast` parsing, duplicate-path project merging and alias pin/expand
  state, multi-server sections (named headings in host order, SSH badge, fallback names, collapse
  persistence, scoped pinned/status keys, project-limit slicing, unchanged single-server layout),
  server JSON sync snapshot normalization/entry application, atomic JSON file store and bad-JSON
  recovery, portable project/session/fold lookup and toggling, sync engine first push/pull, baseline
  list diff merges and removal propagation, hidden-map merges, RPC failure status, automatic
  local-server sync target on enable, remote sync offer detection/prompt acceptance, the
  responsive Sync status row (status text in the row description, compact button-only control, no
  duplicated server label), and the Sync settings tab controls,
  project search requests (directory/title query/cursor pagination), infinite-scroll
  loading, archived markers, server-error handling, search close and Escape, collapsible
  Pinned/Projects and Pinned/Sessions headings, nested guide rail, managed-session filtering and
  the Show managed sessions setting, Web-safe optional services and updater install guard, the
  settings tab bar and tab switching (Projects, Sessions, Sync, About) with the legacy
  stacked-card fallback, the OpenCode actions setting/select and rendered
  inside/below/above/off rows with host-command and active-route checks, scroll-mode defaults and
  DPI-scaled `ParentBounds` max-height checks, one-shot Show-more reveal sticky behavior across
  rerenders, the About card with the
  author, LinkedIn, website, and mailto feedback links plus their external-open handler, the
  Updates card (version/repo, mocked GitHub check, codeload archive download, temp archive write,
  installer process, installed-commit store, success/up-to-date/error states), session Show more /
  Show less expansion and collapse, and a simulated contract 1.21 host (no `AddMenuItem`): commands
  register and no exception is raised.
  The installed folder matches the workspace copy.
- Server JSON sync was verified end-to-end against an isolated OpenCode 2.6.7 `serve` instance
  loading the plugin as a local project plugin: `plugin list` reported server plugin id
  `project-sidebar` from `server.ts`, and authenticated `POST /api/rpc/project-sidebar/getState`
  and `putState` returned `{ output: snapshot }` payloads and wrote the
  `project-sidebar-sync.json` snapshot file with revision/timestamp/device entries.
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
- The Bun test harness `tests/plugin-actions.test.mjs` importing the real TypeScript entry with mocked host modules passed 280/280
  checks: security guards (data-only project icons, own-property tile colors, sanitized export filenames, https/mailto external links), menu structure (session, project, header and List options with all submenus),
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
  Show N more buttons with one-shot reveal sticky behavior that clears on later renders/selection,
  session Show less collapse back to the limit, and Show more reset on limit change, live
  Withdraw/re-Add slot switching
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
  builds, **Show → Time** hid the session times, **Sort → Name** reordered projects,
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
  480×377 Sessions tab, 480×382 About tab with Updates + About; hosts without `ui.tabs` use the
  historical stacked cards) with the title, description, **Projects**, **Sessions**, and **About**
  tabs (six Project rows, three Session rows, Updates controls + About author + links), five selects
  and four switches, all visible on the active tab without scrolling. The **Project status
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
  (now listing `server-write`, `workspace-write`, `network`, `process`, and `windows`); live trust approval
  and live click-through in the real window were not automated.
- Headless GitHub update check/install on 2.6.4 stable with `OPENCODE_CONFIG_DIR` pointing at a
  temporary config folder: the About tab showed **Version 1.1.0**, **Check for updates**, **Update
  from GitHub**, and the repository link in a 480×382 dialog. Clicking Check fetched GitHub `main`
  and displayed **Update available: GitHub main 2d4e3b2 — fix: restore bounded scrolling for
  projects list. Update to sync this install.** Clicking Update downloaded the codeload archive for
  that commit, ran the installer, showed **Updated to 2d4e3b2. Reload the plugin if it does not
  reload automatically.** plus the success toast, and created
  `plugins/project-sidebar/{src,icons,plugin.toml,package.json,tsconfig.json,README.md}` in the
  temporary config folder. (2d4e3b2 was GitHub `main` at test time, before this update feature was
  committed.)
