// GitHub update check and installer for Project sidebar.
// Checks the latest commit on the public repository and installs that commit's archive into
// the installed plugin folder (`~/.config/opencode/plugins/project-sidebar` or
// `$OPENCODE_CONFIG_DIR/plugins/project-sidebar`).

export const PLUGIN_VERSION = "1.4.0";
export const PLUGIN_REPO_URL = "https://github.com/omidnw/project-navigator";

const REPO_OWNER = "omidnw";
const REPO_NAME = "project-navigator";
const REPO_BRANCH = "main";
const COMMIT_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/commits/" + REPO_BRANCH;
const ARCHIVE_BASE = "https://codeload.github.com/" + REPO_OWNER + "/" + REPO_NAME + "/tar.gz/";

export interface UpdateState {
  installedCommit?: string;
  latestCommit?: string;
  latestSubject?: string;
  latestDate?: string;
  checkedAt?: string;
}

export interface UpdateActivity {
  phase: "idle" | "checking" | "updating" | "done" | "error";
  message?: string;
}

export interface UpdateStatus {
  text: string;
  color: SemanticToken;
}

export interface Updater {
  check(): Promise<boolean>;
  update(): Promise<boolean>;
  status(): UpdateStatus;
  activity(): UpdateActivity;
  busy(): boolean;
  canInstall(): boolean;
}

interface LatestCommit {
  sha: string;
  subject: string;
  date: string;
}

export interface UpdaterDeps {
  http: HttpService;
  process?: ProcessService | null;
  app: AppService;
  toast: ToastService;
  state: StoreValue<UpdateState>;
  activity: StoreValue<UpdateActivity>;
  platform: string;
  now?: () => Date;
}

const shortCommit = (sha: string | undefined, fallback = "unknown"): string =>
  sha && sha.length > 7 ? sha.slice(0, 7) : sha || fallback;

const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function processFailure(output: ProcessOutput | null | undefined): string {
  if (!output) return "the installer did not run";
  const detail = output.error || output.stderr?.trim() || output.stdout?.trim();
  if (detail) return detail.slice(0, 300);
  return output.timedOut ? "the installer timed out" : "the installer exited with code " + String(output.code ?? "unknown");
}

const UNIX_INSTALL_SCRIPT = `set -eu
rm -rf extract staging backup
mkdir -p extract
tar -xzf project-sidebar-update.tar.gz -C extract --strip-components=1
test -f extract/plugin.toml || { echo "update archive is missing plugin.toml" >&2; exit 1; }
test -f extract/src/index.ts || { echo "update archive is missing src/index.ts" >&2; exit 1; }
test -f extract/server.ts || { echo "update archive is missing server.ts" >&2; exit 1; }
test -f extract/rpc.ts || { echo "update archive is missing rpc.ts" >&2; exit 1; }
grep -q '^id = "project-sidebar"' extract/plugin.toml || { echo "update archive has the wrong plugin id" >&2; exit 1; }
mkdir -p staging
cp -R extract/src staging/src
if [ -d extract/icons ]; then cp -R extract/icons staging/icons; fi
if [ -d extract/types ]; then cp -R extract/types staging/types; fi
for file in plugin.toml package.json tsconfig.json tsconfig.server.json server.ts rpc.ts README.md CHANGELOG.md; do
  if [ -f "extract/$file" ]; then cp "extract/$file" "staging/$file"; fi
done
target="\${OPENCODE_CONFIG_DIR:-\$HOME/.config/opencode}/plugins/project-sidebar"
mkdir -p "$(dirname "$target")"
rm -rf backup
if [ -d "$target" ]; then cp -R "$target" backup; fi
if ! rm -rf "$target" || ! cp -R staging "$target"; then
  rm -rf "$target"
  if [ -d backup ]; then cp -R backup "$target"; fi
  echo "could not replace $target" >&2
  exit 1
fi
printf '%s\\n' "$target"`;

const WINDOWS_INSTALL_SCRIPT = `$ErrorActionPreference = 'Stop'
Remove-Item -Recurse -Force extract, staging, backup -ErrorAction SilentlyContinue
New-Item -ItemType Directory extract | Out-Null
& tar.exe -xzf project-sidebar-update.tar.gz -C extract --strip-components=1
if ($LASTEXITCODE -ne 0) { throw 'could not extract update archive' }
if (-not (Test-Path 'extract\\plugin.toml') -or -not (Test-Path 'extract\\src\\index.ts') -or -not (Test-Path 'extract\\server.ts') -or -not (Test-Path 'extract\\rpc.ts')) { throw 'update archive is missing plugin files' }
if (-not (Select-String -Path 'extract\\plugin.toml' -Pattern '^id = "project-sidebar"' -Quiet)) { throw 'update archive has the wrong plugin id' }
New-Item -ItemType Directory staging | Out-Null
Copy-Item -Recurse 'extract\\src' 'staging\\src'
if (Test-Path 'extract\\icons') { Copy-Item -Recurse 'extract\\icons' 'staging\\icons' }
if (Test-Path 'extract\\types') { Copy-Item -Recurse 'extract\\types' 'staging\\types' }
foreach ($file in 'plugin.toml', 'package.json', 'tsconfig.json', 'tsconfig.server.json', 'server.ts', 'rpc.ts', 'README.md', 'CHANGELOG.md') {
  if (Test-Path "extract\\$file") { Copy-Item "extract\\$file" "staging\\$file" }
}
$base = if ($env:OPENCODE_CONFIG_DIR) { $env:OPENCODE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.config\\opencode' }
$target = Join-Path $base 'plugins\\project-sidebar'
New-Item -ItemType Directory -Force (Split-Path $target -Parent) | Out-Null
if (Test-Path $target) { Copy-Item -Recurse $target backup }
try {
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Copy-Item -Recurse staging $target
} catch {
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  if (Test-Path backup) { Copy-Item -Recurse backup $target }
  throw
}
Write-Output $target`;

export function createUpdater(deps: UpdaterDeps): Updater {
  const { http, app, toast, state, activity, platform } = deps;
  const process = deps.process || null;
  const now = deps.now || (() => new Date());

  const canInstall = (): boolean => !!process && typeof process.RunAsync === "function";

  const busy = (): boolean => {
    const phase = activity.Get()?.phase || "idle";
    return phase === "checking" || phase === "updating";
  };

  const fetchLatestCommit = async (): Promise<LatestCommit> => {
    const res = await http.FetchAsync<any>({
      url: COMMIT_URL,
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "project-sidebar",
      },
      timeout: 60,
    });
    if (!res || !res.ok) {
      throw new Error((res && (res.error || ("HTTP " + res.status))) || "GitHub did not answer");
    }
    const data = res.json || {};
    const sha = typeof data.sha === "string" ? data.sha : "";
    if (!/^[0-9a-f]{40}$/i.test(sha)) throw new Error("GitHub returned no commit SHA");
    const commit = data.commit || {};
    const message = String(commit.message || "").split("\n")[0].trim();
    const date = String((commit.committer && commit.committer.date) || (commit.author && commit.author.date) || "");
    return { sha: sha.toLowerCase(), subject: message, date };
  };

  const check = async (): Promise<boolean> => {
    if (busy()) return false;
    activity.Set({ phase: "checking" });
    try {
      const latest = await fetchLatestCommit();
      const previous = state.Get() || {};
      state.Set({
        ...previous,
        latestCommit: latest.sha,
        latestSubject: latest.subject,
        latestDate: latest.date,
        checkedAt: now().toISOString(),
      });
      activity.Set({ phase: "idle" });
      return true;
    } catch (err) {
      activity.Set({ phase: "error", message: "Could not check GitHub: " + errorMessage(err) });
      return false;
    }
  };

  const update = async (): Promise<boolean> => {
    if (busy()) return false;
    activity.Set({ phase: "updating" });
    try {
      const latest = await fetchLatestCommit();
      const archive = await http.FetchAsync<Uint8Array>({
        url: ARCHIVE_BASE + latest.sha,
        headers: { "User-Agent": "project-sidebar" },
        responseType: "bytes",
        timeout: 120,
      });
      if (!archive || !archive.ok || !archive.bytes || archive.bytes.length === 0) {
        throw new Error((archive && (archive.error || ("HTTP " + archive.status))) || "GitHub sent an empty archive");
      }
      if (typeof app.WriteDataFileAsync !== "function") {
        throw new Error("this host cannot write update files");
      }
      const saved = await app.WriteDataFileAsync("project-sidebar-update.tar.gz", archive.bytes, { temp: true });
      if (!saved || !saved.ok) throw new Error((saved && saved.error) || "could not save the update archive");
      if (!canInstall() || !process) {
        throw new Error("Update from GitHub is available in OpenCode Desktop.");
      }
      const windows = platform === "windows";
      const run = await process.RunAsync({
        program: windows ? "powershell.exe" : "/bin/sh",
        args: windows
          ? ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", WINDOWS_INSTALL_SCRIPT]
          : ["-c", UNIX_INSTALL_SCRIPT, "project-sidebar-update"],
        cwd: app.TempDir(),
        timeout: 120,
      });
      if (!run || !run.ok) throw new Error(processFailure(run));
      const previous = state.Get() || {};
      state.Set({
        ...previous,
        installedCommit: latest.sha,
        latestCommit: latest.sha,
        latestSubject: latest.subject,
        latestDate: latest.date,
        checkedAt: now().toISOString(),
      });
      const short = shortCommit(latest.sha);
      activity.Set({
        phase: "done",
        message: "Updated to " + short + ". Reload the plugin if it does not reload automatically.",
      });
      toast.Success("Project sidebar updated", "Installed GitHub main " + short + ".");
      return true;
    } catch (err) {
      const message = errorMessage(err);
      activity.Set({ phase: "error", message: "Update failed: " + message });
      toast.Error("Project sidebar update failed", message);
      return false;
    }
  };

  const status = (): UpdateStatus => {
    const current = activity.Get() || { phase: "idle" };
    const saved = state.Get() || {};
    if (current.phase === "checking") return { text: "Checking GitHub…", color: "text-muted" };
    if (current.phase === "updating") return { text: "Downloading and installing from GitHub…", color: "text-muted" };
    if (current.phase === "error") return { text: current.message || "Update check failed.", color: "status-danger" };
    if (current.phase === "done") {
      return { text: current.message || "Updated.", color: "status-success" };
    }
    if (!saved.latestCommit) {
      return { text: "Check GitHub for the latest plugin files, or update directly from main.", color: "text-muted" };
    }
    if (saved.installedCommit && saved.installedCommit === saved.latestCommit) {
      return { text: "Up to date with GitHub main (" + shortCommit(saved.latestCommit) + ").", color: "status-success" };
    }
    const label = shortCommit(saved.latestCommit) + (saved.latestSubject ? " — " + saved.latestSubject : "");
    if (!saved.installedCommit) {
      return { text: "Update available: GitHub main " + label + ". Update to sync this install.", color: "status-warning" };
    }
    return {
      text: "Update available: " + label + " (installed " + shortCommit(saved.installedCommit) + ").",
      color: "status-warning",
    };
  };

  return {
    check,
    update,
    status,
    activity: () => activity.Get() || { phase: "idle" },
    busy,
    canInstall,
  };
}
