# OpenCode server JSON state sync — design

Date: 2026-12-24
Status: approved direction (server connection as transport, JSON snapshot, no external service)

## Intent and why

Pins, mutes, hidden sessions, expanded/collapsed state, ordering, and settings are stored per
machine in the plugin stores of the OpenCode app database. When the same plugin runs on a MacBook
and an MSI PC, both look different and nothing carries over. The user wants the MSI to show the
same pinned projects/sessions and layout as the MacBook, using the existing OpenCode server
connection rather than a third-party sync service.

## Goals

- Ship the plugin as a hybrid OpenCode plugin: existing GUI half plus a server half and RPC contract
  discovered from the same plugin folder (`server.ts`, `rpc.ts`, `plugin.toml`).
- On the server, persist one portable JSON snapshot in a JSON file under the OpenCode config
  directory (`<config>/project-sidebar-sync.json`, where config is `$OPENCODE_CONFIG_DIR` or
  `~/.config/opencode`), written atomically.
- Expose RPC methods on RPC id `project-sidebar`: `getState` and `putState`; server assigns
  `updatedAt` and bumps `revision`, storing per-store entries `{ updatedAt, device, value }`.
- GUI sync engine uses `Server.RpcAsync("project-sidebar", ...)` targeting a user-selected connected
  server (`sync-server`), with local stores `sync-enabled` (default off), `sync-server`,
  `sync-device`, and `sync-meta` (last synced portable baseline).
- Portable identities so state matches across machines even though server keys differ:
  - projects: normalized directory identity `dir:<normalized>` as the portable project key;
  - sessions: session id as the portable session key.
- Legacy server-scoped keys remain honored everywhere; local writes keep their existing format,
  while sync decoding may write portable keys. Matching, toggling, drag/reorder, and section
  lookups accept both forms.
- Synced state: `pinned-projects`, `expanded-projects`, `show-all-projects`, `pinned-sessions`,
  `muted-sessions`, `hidden-sessions`, `collapsed-sections`, and preference stores
  (`sort-mode`, `group-by`, `show-time`, `row-actions`, `hide-action`, `placement`,
  `opencode-actions`, `project-limit`, `session-limit`, `project-drag-handles`,
  `session-drag-handles`, `pinned-session-section`, `pinned-project-section`,
  `project-status-style`, `project-list-show-all`, `project-scroll`, `show-managed-sessions`,
  `projects-collapsed`). Machine-local excluded: `update-state`, `search-project`,
  `archived-sessions`, and the four `sync-*` stores.
- Sync settings UI: a **Sync** tab in the settings modal and a **Sync** card on the settings page
  with **Sync plugin state** switch, **Sync server** picker from `Servers.List()`, status line,
  and **Sync now** button.
- Sync pass triggers: startup, settings changes, synced store changes (debounced), minute tick,
  window visibility regained, and manual Sync now.

## Non-goals

- No external cloud, account, token, or peer-to-peer transport.
- No syncing of open tabs, drafts, search text, archives memory, or update state.
- No changes to OpenCode's own server storage; the plugin owns only its JSON file.
- No version bump.

## Approaches considered

- **Server JSON snapshot + RPC (chosen):** no external dependency; uses the existing OpenCode server
  connection; works with either the MacBook's server or a lightweight always-on OpenCode server;
  users can inspect/back up the JSON file.
- **Shared cloud folder file:** needs iCloud/OneDrive/Syncthing setup on both machines.
- **Cloud API (private Gist/repo):** needs a token and additional security surface.

## Merge rules

- Server `putState` accepts the client's resolved entries, stamps server time, bumps `revision`,
  and returns the full snapshot.
- Client baseline lives in `sync-meta` (portable snapshot entries last seen). For each store:
  - local unchanged and remote changed → apply remote (decoded into local keys);
  - local changed and remote unchanged → push resolved local value;
  - both changed → merge by store kind:
    - string lists: remove items deleted locally relative to baseline, append locally added items,
      preserve local order when only order changed;
    - hidden map: remove locally deleted keys, apply locally added/changed rules over remote;
    - scalars: local wins;
  - first sync with no baseline and empty server → push local; with existing server entries →
    scalars adopt server (so a newly added machine looks like the source), lists/hidden union
    with server entries first so no pins are lost.
- Local unresolved legacy keys are preserved locally when decoding remote values (offline servers
  keep their pins) and are skipped from upload until resolvable.

## Files

- Root: `server.ts` (server plugin entry), `rpc.ts` (typed RPC contract).
- `src/sync-state.ts` (shared snapshot normalization/merge types), `src/server-sync.ts` (JSON file
  store + RPC handlers), `src/sync.ts` (GUI engine + portable encode/decode/merge), plus updates to
  `format.ts`, `sessions.ts`, `view.ts`, `actions.ts`, `state.ts`, `index.ts`, `settings.ts`,
  `update.ts`, `plugin.toml`, tests, and docs.

## Left to the builder

- Keep contract 1.21 guards and existing store names; keep local write format untouched for
  backwards compatibility.
- Add pure + engine harness checks, verify typecheck/tests/headless, sync runtime copy.
