# Changelog

All notable changes to **Project sidebar** are documented in this file.

## [1.5.0] - 2026-12-25

### Fixed

- **Responsive Sync settings row:** the **Sync status** row now keeps its status text in the
  description column and renders only a compact **Sync now** / **Enable sync** / **Switch sync**
  button as its control, so the title and status wrap naturally instead of squeezing into a
  narrow column in the settings modal. Removed the duplicated server name from the status line.

## [1.4.0] - 2026-12-25

### Changed

- **Simpler sync setup:** turning on **Sync plugin state** now uses this computer's own OpenCode
  server automatically, with no sync server picker. Connected servers that already hold Project
  sidebar sync data are detected through the `getState` RPC and offered in the Sync tab (with a
  confirmation prompt) so another Desktop can enable or switch sync with one click.

## [1.3.0] - 2026-12-25

### Added

- **Cross-device sync through OpenCode server RPC:** the plugin is now a hybrid package with a
  server half (`server.ts`, `rpc.ts`) that stores a portable JSON snapshot in
  `<config>/project-sidebar-sync.json` on the selected OpenCode server and exposes `getState` /
  `putState` RPC methods. The new **Sync** settings tab (enable switch, server picker, status,
  **Sync now**) syncs pins, hidden/muted sessions, expanded/collapsed state, ordering, and settings
  using portable project folder paths and session IDs, with baseline diff merges and no external
  cloud service. Single-machine behavior is unchanged while sync is off.
- **Multi-server project sections:** when projects come from more than one connected server, the
  Projects list renders a collapsible **Server → Projects → Sessions** hierarchy. Server headings
  use the host `Servers` service display name and optional badge with safe fallbacks, show their
  project count, persist fold state in `collapsed-sections` (`server:<key>`), and keep nested
  Pinned/Projects subsections and **Group by → Status** buckets scoped to each server. Single-server
  lists stay unchanged.

## [1.2.0] - 2026-12-24

### Added

- **Open in editor:** the project context menu's **Open in editor** action opens an icon picker
  popover for installed editors detected for macOS, Windows, or Linux (VS Code, Cursor, Windsurf,
  Antigravity, Kiro, Trae, Zed, VSCodium, Sublime Text, TextMate, Nova, BBEdit, Xcode, Android
  Studio, JetBrains IDEs, Emacs, and MacVim). The picker shows real installed app icons (extracted
  from macOS app bundles and Windows executables, or host `OpenInApps` image handles) with bundled
  monochrome SVG fallbacks on Linux or failed extraction. Choosing one opens the project folder
  through a detached process, falling back to the host's `Workspace.OpenIn`.
- **Archive and restore:** session context menus offer **Archive** (`PATCH /api/session/{id}` with
  `{ archived: true }`), which hides the row from normal project rows while keeping it searchable.
  Archived search results keep their **Archived** marker, add a hover restore button, and offer
  **Restore from archive** (`{ archived: false }`) so archived sessions remain recoverable from
  project search. Server `session.archived` / `session.unarchived` events sync the same filter.
- **New-session draft rows:** clicking **New session** on a project expands the project and shows
  its unstarted host draft tab as a **Draft** row under that project. Clicking the row focuses the
  draft, and closing it calls `Tabs.Close` without creating a session.

## [1.1.0] - 2026-12-22

### Added

- **Project session search:** a search button on every project row and **Search sessions** in the
  project menu open an inline clearable field. Results combine loaded sessions with older and
  archived sessions from the connected server, show an **Archived** marker, support **Load more**
  and automatic loading near the bottom of the scroll area, and close with the close button or
  Escape. Server failures appear inline while local matches remain usable.
- **Automatic project merge:** duplicate project records that share the same normalized folder path
  on a server collapse into one project row with combined sessions, project IDs, name, icon, and
  search scope. Existing pin, expand, and Show-more state for duplicate keys is preserved as aliases.
- **Managed-session filtering:** OpenCode-managed sessions such as **Memory maintenance** and
  `flow:` automation sessions are hidden from project rows and search by default. The new
  **Settings → Project sidebar → Sessions → Show managed sessions** switch reveals them when wanted.
- **Refined sidebar UI:** collapsible **Pinned / Projects** and nested **Pinned / Sessions**
  headers with persisted fold state and no inline chevrons, plus a subtle guide rail and nested
  indentation for session rows and search controls.
- **Web and remote-server hardening:** optional desktop services are probed defensively; missing
  `Process` or `Windows` services no longer break setup on OpenCode Web. GitHub update checking
  still works on Web while desktop-only installing is disabled with a clear note. Copy, Reveal,
  and Export report errors instead of throwing when a host service is unavailable.
- New persisted stores: `collapsed-sections` and `show-managed-sessions` (26 stores total).
- `CHANGELOG.md` is included in the repository, runtime copy, and GitHub updater payload.

### Changed

- List options label **Show on row** shortened to **Show** to match the host sidebar.
- Nested session rows and headings aligned with the new guide-rail indentation.
- README and reference documentation updated for the new search, merge, managed-session, and
  Web/remote behavior.

### Fixed

- Duplicate project rows such as repeated records for the same folder no longer appear separately.
- Project search pagination now hides **Load more** when the returned page is not full and filters
  managed sessions from older server results too.
- Missing optional host services no longer prevent settings or plugin startup from loading.

## [1.0.0] - 2026-12-18

- Initial release: project-first sidebar list with project icons, expandable sessions, pinning,
  sorting, limits, context menus, compact settings modal/page, scroll modes, OpenCode action rows,
  and GitHub update checks.

[1.5.0]: https://github.com/omidnw/project-navigator/commits/main
[1.4.0]: https://github.com/omidnw/project-navigator/commits/main
[1.3.0]: https://github.com/omidnw/project-navigator/commits/main
[1.2.0]: https://github.com/omidnw/project-navigator/commits/main
[1.1.0]: https://github.com/omidnw/project-navigator/commits/main
