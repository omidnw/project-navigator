---
name: plugin-update-check
description: Daily maintenance check for Project Navigator (the `project-sidebar` OpenCode Desktop GUI plugin). Use at the start of each day's work in this repository, after installing or updating OpenCode Desktop or `@opencode/plugin`, or when the user asks whether the plugin needs an update. Compares the installed Desktop/SDK contract against the manifest, runs local verification, checks the installed runtime copy, and reports UP TO DATE or UPDATE NEEDED with evidence.
---

# Plugin Update Check — OpenCode Desktop GUI Plugin

## Purpose

Decide whether Project Navigator still matches the installed OpenCode Desktop GUI plugin SDK and host contract, without guessing or silently editing code. Produce a short status report backed by version, contract, test, and installed-copy evidence.

## When to use

- At the start of the first work session of each calendar day in this repository.
- After OpenCode Desktop stable or Dev is updated, or after `@opencode/plugin` changes.
- When the user asks whether the plugin needs an update or before a release.
- When plugin behavior breaks unexpectedly after an OpenCode update.

## Preconditions

- Run from the repository root.
- Read `AGENTS.md`, `plugin.toml`, `package.json`, and the previous local baseline `.agent/plugin-update-check.json` if it exists.
- Never read secrets or upload project files. The check is local and offline-friendly; network lookups are optional and use only package/version metadata.

## Workflow

1. **Capture the local baseline**
   - From `plugin.toml`: record `id`, `version`, `contract`, capabilities, entry, and stores count.
   - From `package.json` / `bun.lock`: record the installed `@opencode/plugin` version.
   - From `node_modules/@opencode/plugin/gui-experimental/opencode.d.ts` and `plugin.schema.json`: read the header/title contract version.
   - If `node_modules` is missing or the lockfile changed, run `bun install --frozen-lockfile` only when needed; do not modify the lockfile as part of a read-only check.

2. **Detect installed OpenCode Desktop runtimes**
   - Stable (macOS example):
     `defaults read /Applications/OpenCode.app/Contents/Info.plist CFBundleShortVersionString`
     `/Applications/OpenCode.app/Contents/MacOS/OpenCode --version`
   - Dev (if installed):
     `defaults read "/Applications/OpenCode Dev.app/Contents/Info.plist" CFBundleShortVersionString`
     `"/Applications/OpenCode Dev.app/Contents/MacOS/opencode-desktop" --version`
   - Adapt paths only for the current platform. If a binary is absent, mark it `not_installed`.
   - Optional when online: compare `npm view @opencode/plugin version` and release notes, using only generic package metadata (never send project/source contents).

3. **Check contract and SDK drift**
   - Compare the host/SDK contract with `plugin.toml` `contract` (currently `1.22`).
   - If a Desktop binary is available, run a non-destructive headless plugin-index check from the repo root:
     `"<binary>" --plugin-index --plugin-dir "$PWD" --scene new-navigation-busy --script <fixture> --tree <tmp> --size 1400x900`
     Confirm the index reports the manifest version from `plugin.toml` (currently `1.0.0`), the manifest contract, both `project-sidebar.*` commands, and no plugin load error.
   - Flag update needed if a newer host/SDK contract is present, used APIs are missing/renamed, or a new API directly improves/affects sidebar slots, menus, drag/drop, stores, or UI widgets. Do not chase unrelated browser/model-picker features.

4. **Run local verification**
   - `bun run typecheck`
   - `bun test` (expect the full harness count to pass, currently 189 checks)
   - Compare the installed runtime copy with the repo sources:
     `diff -rq src ~/.config/opencode/plugins/project-sidebar/src`
     and diff `plugin.toml`, `README.md`, `package.json`, `tsconfig.json`, `icons/`.
   - Check that `plugin.toml` still has the current manifest version (currently `1.0.0`) and that `package.json` matches; bump only when the user explicitly asks for a release bump.

5. **Decide and report**
   - **UP TO DATE** only when the manifest contract and used APIs match the installed stable/dev hosts and SDK, typecheck and tests pass, and the installed copy is in sync.
   - **UPDATE NEEDED** when any of those fail or a relevant new API/behavior needs adoption. List exact evidence (version, contract, test failure, drift) and the concrete next change. Do not modify source during the assessment unless the user asked you to apply the update.
   - If the user asks to apply an update, follow `AGENTS.md`: keep the manifest version in sync unless told to bump, keep runtime guards for contract 1.21 hosts, bump contracts only with evidence, update README, run checks, and sync the installed copy.

6. **Persist a local baseline (ignored by git)**
   - Create `.agent/` if absent and atomically write `.agent/plugin-update-check.json`:
     ```json
     {
       "checkedAt": "ISO-8601 timestamp",
       "status": "up_to_date | update_needed",
       "stable": { "version": "...", "contract": "..." },
       "dev": { "version": "...", "contract": "..." },
       "sdk": { "version": "...", "contract": "..." },
       "manifest": { "version": "1.0.0", "contract": "1.22" },
       "checks": { "typecheck": "pass | fail", "tests": "189/189 | detail", "installedCopy": "in_sync | drift" },
       "findings": []
     }
     ```
   - Keep machine paths out of tracked files; the baseline is local-only and ignored by `.gitignore`.
   - Reply with:
     ```text
     Status: UP TO DATE | UPDATE NEEDED
     Checked: <date/time>
     Stable / Dev: <versions and contracts>
     SDK / manifest: <versions and contracts>
     Typecheck / tests: <results>
     Installed copy: <in sync / drift details>
     Findings / next step: <...>
     ```

## Rules

- Default is a read-only assessment. Change code only when the user asks to update/fix something, or when a repository instruction explicitly authorizes the change.
- Preserve existing compatibility guards for contract 1.21 hosts (`plugin.contract` check and `typeof ctx.AddCommand` / `typeof ctx.AddMenuItem` feature checks). Never remove them just because the current stable host is newer.
- Keep the manifest plugin version in sync with `package.json` (currently `1.0.0`); bump only when the user explicitly asks for a version bump/release.
- Never commit, push, or create a PR without explicit user approval. Never weaken assertions or skip checks to obtain green.
- Do not put personal absolute paths, usernames, or machine-specific data into tracked repository files.
- When OpenCode changes, read the official release notes, generated SDK types, and host source/code if available; do not guess API behavior.
- Do not install packages or alter global config as part of the daily check.

## Common mistakes

- Calling the plugin current after only `tsc` while the Desktop host or SDK contract has moved.
- Treating a newer `@opencode/plugin` version as harmless without comparing contract and used APIs.
- Forgetting the installed `~/.config/opencode/plugins/project-sidebar` copy after a repo change.
- Editing plugin code or version during a read-only update check.
- Assuming the stable channel is the only runtime; check Dev too when installed.
- Recording a personal machine path in the committed baseline.

## Validation

- `.agent/plugin-update-check.json` is written with an ISO timestamp and current evidence, and is ignored by git.
- Report states one clear status plus versions, contracts, check results, installed-copy state, and any action needed.
- If UPDATE NEEDED, each finding names the exact affected file/API/check and the next step; no claim is made without command output.
