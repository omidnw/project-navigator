# OpenCode server JSON state sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sync pinned/muted/hidden/expanded/collapsed/settings state between machines through the existing OpenCode server RPC, using a JSON snapshot file on the server and portable project/session identities.

**Architecture:** Hybrid plugin (root `server.ts` + `rpc.ts` + existing `plugin.toml` GUI). Server plugin stores a JSON snapshot file under the OpenCode config dir and exposes `getState`/`putState` RPC methods. GUI sync engine pulls, merges with a persisted baseline in `sync-meta`, applies portable keys (already recognized by lookup helpers), and pushes local changes to the user-selected connected server.

**Tech Stack:** zero-build TypeScript, `@opencode/plugin` server/RPC APIs, OpenCode GUI contract 1.22 (`Server.RpcAsync` with `server-write`), node:fs on the server, Bun mock-host harness.

**Spec:** `docs/superpowers/specs/2026-12-24-server-json-sync-design.md`

## Global Constraints

- Keep `version = "1.2.0"`, `contract = "1.22"`, contract 1.21 runtime guards, existing store names.
- Never commit/push without explicit user approval.
- No external cloud or new npm dependencies (JSON Schema RPC contract, node builtins only).
- Local store write format stays legacy; portable keys are recognized alongside legacy keys.
- Runtime/updater payload must include `server.ts` and `rpc.ts`.

## Review Focus

- Unresolvable legacy pins/folds on one machine must not be dropped when remote portable state is applied.
- Same-store concurrent edits on both machines: list diffs against baseline must not resurrect locally removed items.
- Server RPC/JSON file missing or failing must surface status without breaking normal plugin rendering.
- Settings tab list/count and existing single-machine behavior must stay unchanged unless sync is enabled.
- Sync decode writes portable keys; pin/unpin/drag/collapse must work on those portable keys.

---

### Task 1: Snapshot format, server plugin, RPC contract

**Files:** `src/sync-state.ts`, `src/server-sync.ts`, `server.ts`, `rpc.ts`, `src/server-sync.ts` tests in harness.

- [ ] Pure `normalizeSnapshot`, `applySyncEntries` (server stamps `updatedAt`, increments revision), `stableStringify`/`jsonEqual`.
- [ ] JSON file store `createSyncFileStore(path)`: tolerant read, atomic write via temp+rename, serialized writes.
- [ ] `server.ts` registers RPC `project-sidebar` (`getState`, `putState`) using store.
- [ ] `rpc.ts` JSON Schema contract; `tsconfig.json` includes root files.
- [ ] Harness checks using temp dir (import server sync + HTTP/RPC shape).

### Task 2: Portable identity lookups

**Files:** `src/format.ts`, `src/sessions.ts`, `src/view.ts`, `src/actions.ts`.

- [ ] `ProjectGroup.portableKey = dir:<normalizedDirectory>`; `groupKeys` includes it so `groupHasKey`/`groupStoredKey`/`toggleGroupKey` match portable keys.
- [ ] Session helpers: `sessionHasStateKey`, `sessionStoredKey`, `sessionStateKeys`, hidden lookup/delete for both `session.id` and `sessionKeyOf(session)`.
- [ ] Update view/actions pinned/muted/hidden/drag/reorder/move to use helpers; collapsed section lookups/toggles accept optional portable keys (sessions folds, server name folds, scoped project folds).
- [ ] Add harness checks for portable project/session/fold matching and toggling.

### Task 3: GUI sync engine and stores

**Files:** `src/sync.ts`, `src/state.ts`, `src/index.ts`, `plugin.toml`.

- [ ] Add stores `sync-enabled`, `sync-server`, `sync-device`, `sync-meta` (persisted) and `sync-status` (memory); declare persistent ones in `plugin.toml`.
- [ ] `createSync({services, stores, changed})`: portable encode/decode per store, first-sync merge, diff merge, RPC get/put, baseline meta, status, coalesced `syncNow`, debounced scheduling, applying guard.
- [ ] Wire index: setup sync, connect synced store changes + sync settings changes, minute tick, visibility, servers changes; pass sync to settings.
- [ ] Harness engine checks with fake stores + mock RPC: first push, second client pull, local diff merge, hidden map merge, scalar adoption, status/errors.

### Task 4: Settings Sync UI

**Files:** `src/settings.ts`, `src/index.ts`, `tests/plugin-actions.test.mjs`.

- [ ] Add Sync tab/controls: enable switch, server picker from `Servers.List()`, status, Sync now button.
- [ ] Update settings page card and tests for tab/list counts.

### Task 5: Docs, verification, runtime sync

**Files:** `README.md`, `docs/REFERENCE.md`, `CHANGELOG.md`, `src/update.ts`.

- [ ] Updater payload copies `server.ts` and `rpc.ts` (Unix/Windows scripts + validation).
- [ ] Document sync setup/enable order, JSON file path, merge rules, limits, store count.
- [ ] Update test counts, run `bun run typecheck`, `bun test`, headless plugin-index/smoke, sync runtime copy; report.
