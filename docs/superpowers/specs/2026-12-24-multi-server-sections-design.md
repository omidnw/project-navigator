# Multi-server project sections — design

Date: 2026-12-24
Status: approved (approach A, hierarchy Server → Projects → Sessions)

## Intent and why

When OpenCode is connected to more than one server, the sidebar lists every server's projects
together in one flat list. Sessions already carry `serverId` and projects are already keyed by
`server + project`, so the same folder on two servers is two separate rows — but nothing in the UI
says which server owns a project. The user asked for a Server A → Projects → Sessions hierarchy so
each server's projects are clearly separated and labeled.

## Goals

- When the visible projects come from two or more servers, render them under collapsible server
  section headings: server heading → its projects → each project's sessions.
- Heading title is the server's display name from the host `Servers` service (`Servers.List()`),
  with its optional badge (for example `SSH`) and the number of projects in that section.
- Heading accessible label states the name and count and whether it is collapsed or expanded.
- Server sections are collapsible; fold state persists in the existing `collapsed-sections` store
  under `server:<serverKey>`.
- Server display name fallback: `ServerInfo.name`, else `"Local"` for the `local` server key, else
  the raw server key, else `"Server"`. Badge is `ServerInfo.label` when present.
- Section order follows the host `Servers.List()` order for known servers; unknown servers follow,
  sorted by key. Project order inside a section keeps the current sort/pin order.
- Existing grouping stays intact inside each server section: optional **Pinned / Projects**
  subsections, **Group by → Status** buckets, **Show N more** projects, project limits, and
  session rows/sessions limits.
- With zero or one visible server, the list renders exactly as today (no server heading).
- Server list changes trigger a redraw through `Servers.Changed`.
- Older hosts or Web without a `Servers` service keep working through the optional-service probe.

## Non-goals

- No server switching, adding, removing, or connection management.
- No new setting or List options entry for server grouping; it is automatic when multiple servers
  are visible.
- No change to the host's native sidebar, session lists, or server-specific session actions.
- No plugin version bump.

## Constraints

- Contract 1.22 manifest; keep runtime guards for contract 1.21 hosts.
- Preserve existing store names, single-server heading keys (`project-section:pinned` /
  `project-section:projects`, `projects:pinned` / `projects:other`, `bucket:<bucket>`) and session
  behavior.
- Use the optional-service probe (`optionalService`) for `Servers` so Web/older hosts do not fail.
- Do not commit or push without explicit user approval.

## Approaches considered

- **A. Automatic server headings (chosen):** when visible projects span two or more servers, split
  the list into server sections with headings and nested Projects/Sessions. Single-server installs
  are unchanged. Fixes the out-of-the-box ambiguity without adding a setting.
- **B. Opt-in grouping:** add `Server` to **Group by**. Same headings, but the default remains
  mixed, so the reported bug still appears by default. Rejected.
- **C. Row badges only:** a server label on each project row. Identifies rows but does not provide
  the requested Server → Projects → Sessions hierarchy and cannot collapse a server. Rejected.

## Decisions

- New `src/servers.ts` holds pure server presentation helpers: `serverDisplay(servers, key)` and
  `groupProjectsByServer(projects, servers)`.
- `state.ts` exposes `servers: optionalService<ServersService>(ctx, "Servers")`; `index.ts`
  connects `services.servers?.Changed` to the existing `changed` signal when available.
- Nested pinned/other sections inside a server section use unique keys
  `project-section:<server>:pinned` / `project-section:<server>:projects` and collapse keys
  `projects:<server>:pinned` / `projects:<server>:other`. Status buckets use
  `bucket:<server>:<bucket>`. Single-server mode keeps the legacy keys.
- Project limit slices the sorted project list before server sections are derived, matching the
  current behavior; **Show N more** stays global below all sections.
- A server heading counts the visible projects in that section.

## Left to the builder

- Match the existing section-heading visual style (`sectionHeading`) and spacing.
- Add harness coverage for headings, order, collapse persistence, fallback names, status buckets,
  pinned subsections, and single-server unchanged output.
- Update README, `docs/REFERENCE.md`, and `CHANGELOG.md`, then typecheck, test, verify headless
  where available, and sync the installed runtime copy.
