# AGENTS.md

## Project Identity

Repository: `project-navigator`. It contains **Project sidebar** (plugin id `project-sidebar`), an experimental OpenCode Desktop GUI plugin (contract 1.22) written in zero-build TypeScript. See `README.md` for behavior, installation, and verification details.

The installed runtime copy is `~/.config/opencode/plugins/project-sidebar/`; it is a delivery target, never the source of truth.

## Architecture

- `src/index.ts` — window entry: services/stores, session/tab signals, minute tick, actions, contributions, settings, sidebar slot.
- `src/contributions.ts` — contract check, palette commands/keybinds, native `session.row` menu items (contract 1.22+).
- `src/view.ts` — UI tree for Projects header, project/session rows, hover overlays, drag/drop zones, sections, optional OpenCode action rows.
- `src/actions.ts` — imperative actions, host command wrappers and store mutations; `src/menus.ts` — pure menu builders; `src/settings.ts` — compact tabbed settings modal (Updates + About cards) and stacked settings page; `src/update.ts` — GitHub commit check, archive download, validation, and Unix/Windows install scripts.
- `src/projects.ts`, `src/sessions.ts`, `src/progress.ts` — domain logic; `src/constants.ts`, `src/format.ts`, `src/state.ts` — constants, helpers, services/stores.
- `server.ts`, `rpc.ts`, `src/sync-state.ts`, `src/server-sync.ts`, `src/sync.ts` — hybrid OpenCode server half (JSON snapshot RPC) and GUI cross-device sync engine.
- `plugin.toml` — manifest: id `project-sidebar`, version `1.5.0`, contract `1.22`, capabilities `server-write` + `workspace-write` + `network` + `process` + `windows`, 30 stores.
- `tests/plugin-actions.test.mjs` — Bun mock-host harness; `icons/pin.svg`, `icons/sessions-stack.svg` — plugin icons.

## Commands

```sh
bun install
bun run typecheck
bun test
```

Headless checks use an OpenCode Desktop binary with `--plugin-dir "$PWD"`; see Verification in `README.md`.

## Daily update check

At the start of the first work session each day (and after any OpenCode Desktop or `@opencode/plugin` update), load `.agents/skills/plugin-update-check/SKILL.md` and run that workflow before modifying plugin code. Report `UP TO DATE` or `UPDATE NEEDED` with the evidence it specifies. The baseline lives in `.agent/plugin-update-check.json` (local, gitignored).

## Rules

- Keep plugin `version = "1.5.0"` unless the user explicitly asks to bump the version.
- Keep manifest `contract = "1.22"` unless the update check shows why it must change; preserve runtime compatibility for contract 1.21 hosts (`plugin.contract` gate and `AddCommand`/`AddMenuItem` feature checks).
- Never commit or push without explicit user approval; never use destructive git operations.
- Never commit `node_modules/`, `.DS_Store`, `.agent/plugin-update-check.json`, secrets, or personal machine paths/identifiers.
- Preserve existing behavior, store names, settings keys, and compatibility guards. Make the smallest change that satisfies the request.
- For source changes, run `bun run typecheck`, `bun test`, and headless verification when UI/host behavior is affected. Sync `src/`, `icons/`, `plugin.toml`, `package.json`, `tsconfig.json`, and `README.md` to `~/.config/opencode/plugins/project-sidebar/` and report any unverified area.
- Update `README.md` when user-facing behavior, installation, or verification changes.
