# Multi-server project sections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Separate projects by OpenCode server when more than one server has visible projects, rendering Server → Projects → Sessions with collapsible named sections.

**Architecture:** Add an optional `Servers` host-service probe and pure helper module (`src/servers.ts`) that resolves a server's display name/badge and orders projects into server sections. `src/view.ts` renders one collapsible section per server when two or more servers are present, keeping nested Pinned/Projects/status grouping scoped to each server; single-server renders stay byte-for-byte in structure.

**Tech Stack:** zero-build TypeScript running on OpenCode Desktop GUI contract 1.22; Bun mock-host harness (`tests/plugin-actions.test.mjs`); `bun run typecheck`, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-24-multi-server-sections-design.md`

## Global Constraints

- Keep manifest `version = "1.2.0"` and `contract = "1.22"`; keep contract 1.21 runtime guards.
- Never commit or push; leave changes uncommitted for the user.
- Do not change existing store names.
- Preserve single-server tree keys: `project-section:pinned`, `project-section:projects`, `projects:pinned`, `projects:other`, `bucket:<bucket>`.
- `Servers` service must be read via `optionalService` so Web/older hosts still load.

## Review Focus

- `Servers.List()` throws or returns missing/empty names: list must still render with fallback names, never crash.
- Unknown server key present in sessions but absent from `Servers.List()`: unknown sections appear after known servers, sorted by key, with key/"Local" fallback.
- Duplicate React-style node keys when two server sections both use status buckets or Pinned headings: scoped keys must make every node key unique in one tree.
- Collapse state collision between single-server keys (`projects:pinned`) and multi-server scoped keys, and restoring legacy behavior when back to one server.
- Project limit slicing across servers: a server whose projects are all beyond the limit must not leave an empty heading.

---

### Task 1: Server service wiring and helpers

**Files:**
- Create: `src/servers.ts`
- Modify: `src/state.ts`, `src/index.ts`
- Test: `tests/plugin-actions.test.mjs` (mock `Servers` service + pure helper checks)

**Interfaces:**
- Produces:
  - `serverDisplay(servers: ServersService | null | undefined, key: string): { name: string; label: string }`
  - `groupProjectsByServer(projects: ProjectGroup[], servers: ServersService | null | undefined): Array<{ server: string; projects: ProjectGroup[] }>`
  - `services.servers: ServersService | null` in `createServices`.

- [ ] Add `Servers` mock in test ctx returning mutable `serverInfos` list and record `Changed.Connect` count; default single `local` entry so existing tests stay unchanged.
- [ ] Add pure checks: fallback names (`null` service → `Local` / raw key / empty → `Server`), named entry + badge, section ordering follows `Servers.List()` then unknown sorted, project order preserved, request generation not triggered by non-array `List()`.
- [ ] Create `src/servers.ts` with the two functions; `groupProjectsByServer` groups by `group.server`, orders sections by `Servers.List()` index then locale compare of unknown keys, and skips no server; when `projects` is empty returns `[]`.
- [ ] `state.ts`: `servers: optionalService<ServersService>(ctx, "Servers")`.
- [ ] `index.ts`: connect `services.servers?.Changed.Connect(() => changed.Fire())` inside a try/catch guard.
- [ ] Run `bun run typecheck` and `bun test`; new checks pass.

### Task 2: Server section rendering

**Files:**
- Modify: `src/view.ts`
- Test: `tests/plugin-actions.test.mjs`

**Interfaces:**
- Consumes: `serverDisplay`, `groupProjectsByServer`, `services.servers`.
- Produces: `server-section:<serverKey>` heading row nodes with `role: "button"`, label `<name>[, <badge>], <count> project(s), collapsed|expanded`, toggling `collapsed-sections` key `server:<serverKey>`; nested collapse keys `projects:<server>:pinned` / `projects:<server>:other`.

- [ ] Add failing harness checks with two servers (local named e.g. "This Computer", remote named "Server B" labeled "SSH"): headings appear in `Servers.List()` order, remote project rows follow their heading, badge visible, sections carry project counts.
- [ ] Assert single-server render has no `server-section:` node and keeps legacy keys.
- [ ] Toggle remote heading `onPress`: `server:remote` enters `collapsed-sections`, remote projects disappear, local projects remain; toggle back restores.
- [ ] Assert fallback heading name when server key is absent from `Servers.List()`.
- [ ] Add view implementation: derive `serverGroups = groupProjectsByServer(projects, services.servers)`; when `serverGroups.length > 1`, render collapsible server heading then scoped projects (scoped pinned/other headings + status bucket keys `bucket:<server>:<bucket>`); otherwise keep current legacy render path.
- [ ] Ensure `projectLimit` slicing happens before grouping so hidden servers leave no empty heading; test pinned subsection keys per server and status bucket uniqueness across two servers.
- [ ] Run `bun run typecheck` and `bun test`; all checks pass and note total count.

### Task 3: Docs and changelog

**Files:**
- Modify: `README.md`, `docs/REFERENCE.md`, `CHANGELOG.md`

- [ ] Document automatic server sections (Server → Projects → Sessions), `Servers.List()` names/badges, fallbacks, collapse persistence, single-server unchanged behavior, and new harness total in Features / Limitations / Files / Verification.
- [ ] Update `docs/REFERENCE.md` behavior, grouping options, and verification details.
- [ ] Add an Unreleased/Added CHANGELOG entry describing server sections.

### Task 4: Verification and runtime sync

- [ ] Run `bun run typecheck` (pass) and `bun test` (report total).
- [ ] Run headless plugin-index/render verification if an OpenCode Desktop binary is available.
- [ ] Sync `src/`, `icons/`, `plugin.toml`, `package.json`, `tsconfig.json`, `README.md`, `CHANGELOG.md` to `~/.config/opencode/plugins/project-sidebar/` and diff-check.
- [ ] Report changed files, checks, and any unverified area.
