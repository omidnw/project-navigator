// Installed editor detection and folder launching for the session "Open in editor" menu.
// Detection combines the host's OpenInApps list (when it exposes editor apps) with one cheap
// per-platform shell probe of common editor app paths and CLI commands, cached per window.

export type EditorPlatform = "macos" | "windows" | "linux";

export interface EditorLaunchSpec {
  program: string;
  /** Arguments placed before the folder path. */
  args: string[];
}

export interface DetectedEditor {
  id: string;
  name: string;
  /** Bundled monochrome fallback icon name. */
  icon: IconName;
  /** Host app id for Workspace.OpenIn when the host's OpenInApps lists this editor. */
  hostAppId?: string;
  /** Real app icon already loaded by the host's OpenInApps, when provided. */
  hostIcon?: ImageId;
  /** Real app icon PNG bytes extracted from the installed app or executable. */
  iconPng?: Uint8Array;
  /** Direct process launch, preferred over host OpenIn when both are available. */
  launch?: EditorLaunchSpec;
}

export interface EditorCatalogEntry {
  id: string;
  name: string;
  icon: IconName;
  hostIds?: string[];
  hostNames?: string[];
  locations?: Partial<Record<EditorPlatform, string[]>>;
  commands?: Partial<Record<EditorPlatform, string[]>>;
}

const MAC_APPS = "/Applications/";
const HOME_APPS = "~/Applications/";

const mac = (name: string): string[] => [MAC_APPS + name, HOME_APPS + name];

export const EDITOR_CATALOG: readonly EditorCatalogEntry[] = [
  {
    id: "vscode",
    name: "Visual Studio Code",
    icon: "editor-vscode",
    hostIds: ["com.microsoft.VSCode"],
    hostNames: ["vs code", "visual studio code"],
    locations: {
      macos: mac("Visual Studio Code.app"),
      windows: ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe", "%ProgramFiles%\\Microsoft VS Code\\Code.exe"],
      linux: ["/usr/share/code/code"],
    },
    commands: { windows: ["code"], linux: ["code"] },
  },
  {
    id: "vscode-insiders",
    name: "Visual Studio Code Insiders",
    icon: "editor-vscode",
    hostIds: ["com.microsoft.VSCodeInsiders"],
    hostNames: ["vs code insiders", "visual studio code insiders"],
    locations: {
      macos: mac("Visual Studio Code - Insiders.app"),
      windows: ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"],
    },
    commands: { windows: ["code-insiders"], linux: ["code-insiders"] },
  },
  {
    id: "cursor",
    name: "Cursor",
    icon: "editor-cursor",
    hostIds: ["com.todesktop.230313mzl4w4u92"],
    hostNames: ["cursor"],
    locations: {
      macos: mac("Cursor.app"),
      windows: ["%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe", "%ProgramFiles%\\Cursor\\Cursor.exe"],
    },
    commands: { macos: ["cursor"], windows: ["cursor"], linux: ["cursor"] },
  },
  {
    id: "windsurf",
    name: "Windsurf",
    icon: "editor-windsurf",
    hostNames: ["windsurf"],
    locations: {
      macos: mac("Windsurf.app"),
      windows: ["%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe"],
    },
    commands: { macos: ["windsurf"], windows: ["windsurf"], linux: ["windsurf"] },
  },
  {
    id: "antigravity",
    name: "Antigravity",
    icon: "editor-antigravity",
    hostIds: ["com.google.antigravity", "com.google.antigravity-ide"],
    hostNames: ["antigravity", "antigravity ide"],
    locations: {
      macos: [
        MAC_APPS + "Antigravity.app",
        MAC_APPS + "Antigravity IDE.app",
        HOME_APPS + "Antigravity.app",
        HOME_APPS + "Antigravity IDE.app",
      ],
      windows: [
        "%LOCALAPPDATA%\\Programs\\Antigravity\\Antigravity.exe",
        "%LOCALAPPDATA%\\Programs\\Antigravity IDE\\Antigravity IDE.exe",
      ],
    },
    commands: { macos: ["antigravity"], windows: ["antigravity"], linux: ["antigravity"] },
  },
  {
    id: "kiro",
    name: "Kiro",
    icon: "editor-kiro",
    hostIds: ["dev.kiro.desktop"],
    hostNames: ["kiro"],
    locations: { macos: mac("Kiro.app"), windows: ["%LOCALAPPDATA%\\Programs\\Kiro\\Kiro.exe"] },
    commands: { macos: ["kiro"], windows: ["kiro"], linux: ["kiro"] },
  },
  {
    id: "trae",
    name: "Trae",
    icon: "editor-trae",
    hostNames: ["trae"],
    locations: { macos: mac("Trae.app"), windows: ["%LOCALAPPDATA%\\Programs\\Trae\\Trae.exe"] },
    commands: { macos: ["trae"], windows: ["trae"], linux: ["trae"] },
  },
  {
    id: "zed",
    name: "Zed",
    icon: "editor-zed",
    hostIds: ["dev.zed.Zed"],
    hostNames: ["zed"],
    locations: { macos: mac("Zed.app"), windows: ["%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe"] },
    commands: { macos: ["zed"], windows: ["zed"], linux: ["zed"] },
  },
  {
    id: "vscodium",
    name: "VSCodium",
    icon: "editor-vscodium",
    hostIds: ["com.vscodium"],
    hostNames: ["vscodium"],
    locations: {
      macos: mac("VSCodium.app"),
      windows: ["%LOCALAPPDATA%\\Programs\\VSCodium\\VSCodium.exe"],
    },
    commands: { macos: ["codium"], windows: ["codium"], linux: ["codium"] },
  },
  {
    id: "sublime",
    name: "Sublime Text",
    icon: "editor-sublime",
    hostIds: ["com.sublimetext.4", "com.sublimetext.3"],
    hostNames: ["sublime text", "sublime"],
    locations: {
      macos: mac("Sublime Text.app"),
      windows: ["%ProgramFiles%\\Sublime Text\\sublime_text.exe", "%ProgramFiles%\\Sublime Text 3\\sublime_text.exe"],
    },
    commands: { macos: ["subl"], windows: ["subl"], linux: ["subl", "sublime_text"] },
  },
  {
    id: "textmate",
    name: "TextMate",
    icon: "editor-textmate",
    hostIds: ["com.macromates.TextMate"],
    hostNames: ["textmate"],
    locations: { macos: [MAC_APPS + "TextMate.app"] },
    commands: { macos: ["mate"] },
  },
  {
    id: "nova",
    name: "Nova",
    icon: "editor-nova",
    hostIds: ["com.panic.Nova"],
    hostNames: ["nova"],
    locations: { macos: [MAC_APPS + "Nova.app"] },
    commands: { macos: ["nova"] },
  },
  {
    id: "bbedit",
    name: "BBEdit",
    icon: "editor-bbedit",
    hostIds: ["com.barebones.bbedit"],
    hostNames: ["bbedit"],
    locations: { macos: [MAC_APPS + "BBEdit.app"] },
    commands: { macos: ["bbedit"] },
  },
  {
    id: "xcode",
    name: "Xcode",
    icon: "editor-xcode",
    hostIds: ["com.apple.dt.Xcode"],
    hostNames: ["xcode"],
    locations: { macos: [MAC_APPS + "Xcode.app"] },
  },
  {
    id: "android-studio",
    name: "Android Studio",
    icon: "editor-android-studio",
    hostIds: ["com.google.android.studio"],
    hostNames: ["android studio"],
    locations: {
      macos: [MAC_APPS + "Android Studio.app"],
      windows: ["%ProgramFiles%\\Android\\Android Studio\\bin\\studio64.exe"],
      linux: ["/opt/android-studio/bin/studio.sh"],
    },
    commands: { macos: ["studio"], windows: ["studio64.exe"], linux: ["studio"] },
  },
  {
    id: "intellij-idea",
    name: "IntelliJ IDEA",
    icon: "editor-jetbrains",
    hostNames: ["intellij idea", "intellij idea ultimate", "intellij idea community"],
    locations: {
      macos: [MAC_APPS + "IntelliJ IDEA.app", MAC_APPS + "IntelliJ IDEA CE.app", MAC_APPS + "IntelliJ IDEA Ultimate.app"],
      windows: ["%ProgramFiles%\\JetBrains\\IntelliJ IDEA*\\bin\\idea64.exe"],
    },
    commands: {
      macos: ["idea", "idea.sh"],
      windows: ["idea64.exe", "idea.cmd", "idea"],
      linux: ["idea", "intellij-idea-ultimate", "intellij-idea-community"],
    },
  },
  {
    id: "pycharm",
    name: "PyCharm",
    icon: "editor-jetbrains",
    hostNames: ["pycharm", "pycharm professional", "pycharm community"],
    locations: {
      macos: [MAC_APPS + "PyCharm.app", MAC_APPS + "PyCharm CE.app", MAC_APPS + "PyCharm Professional.app"],
      windows: ["%ProgramFiles%\\JetBrains\\PyCharm*\\bin\\pycharm64.exe"],
    },
    commands: {
      macos: ["pycharm", "pycharm.sh"],
      windows: ["pycharm64.exe", "pycharm.cmd", "pycharm"],
      linux: ["pycharm", "pycharm-professional", "pycharm-community"],
    },
  },
  {
    id: "webstorm",
    name: "WebStorm",
    icon: "editor-jetbrains",
    hostNames: ["webstorm"],
    locations: {
      macos: [MAC_APPS + "WebStorm.app"],
      windows: ["%ProgramFiles%\\JetBrains\\WebStorm*\\bin\\webstorm64.exe"],
    },
    commands: {
      macos: ["webstorm", "webstorm.sh"],
      windows: ["webstorm64.exe", "webstorm.cmd", "webstorm"],
      linux: ["webstorm"],
    },
  },
  {
    id: "phpstorm",
    name: "PhpStorm",
    icon: "editor-jetbrains",
    hostNames: ["phpstorm"],
    locations: {
      macos: [MAC_APPS + "PhpStorm.app"],
      windows: ["%ProgramFiles%\\JetBrains\\PhpStorm*\\bin\\phpstorm64.exe"],
    },
    commands: {
      macos: ["phpstorm", "phpstorm.sh"],
      windows: ["phpstorm64.exe", "phpstorm.cmd", "phpstorm"],
      linux: ["phpstorm"],
    },
  },
  {
    id: "goland",
    name: "GoLand",
    icon: "editor-jetbrains",
    hostNames: ["goland"],
    locations: {
      macos: [MAC_APPS + "GoLand.app"],
      windows: ["%ProgramFiles%\\JetBrains\\GoLand*\\bin\\goland64.exe"],
    },
    commands: {
      macos: ["goland", "goland.sh"],
      windows: ["goland64.exe", "goland.cmd", "goland"],
      linux: ["goland"],
    },
  },
  {
    id: "clion",
    name: "CLion",
    icon: "editor-jetbrains",
    hostNames: ["clion"],
    locations: {
      macos: [MAC_APPS + "CLion.app"],
      windows: ["%ProgramFiles%\\JetBrains\\CLion*\\bin\\clion64.exe"],
    },
    commands: {
      macos: ["clion", "clion.sh"],
      windows: ["clion64.exe", "clion.cmd", "clion"],
      linux: ["clion"],
    },
  },
  {
    id: "rider",
    name: "Rider",
    icon: "editor-jetbrains",
    hostNames: ["rider"],
    locations: {
      macos: [MAC_APPS + "Rider.app"],
      windows: ["%ProgramFiles%\\JetBrains\\Rider*\\bin\\rider64.exe"],
    },
    commands: {
      macos: ["rider", "rider.sh"],
      windows: ["rider64.exe", "rider.cmd", "rider"],
      linux: ["rider"],
    },
  },
  {
    id: "rubymine",
    name: "RubyMine",
    icon: "editor-jetbrains",
    hostNames: ["rubymine"],
    locations: {
      macos: [MAC_APPS + "RubyMine.app"],
      windows: ["%ProgramFiles%\\JetBrains\\RubyMine*\\bin\\rubymine64.exe"],
    },
    commands: {
      macos: ["rubymine", "rubymine.sh"],
      windows: ["rubymine64.exe", "rubymine.cmd", "rubymine"],
      linux: ["rubymine"],
    },
  },
  {
    id: "datagrip",
    name: "DataGrip",
    icon: "editor-jetbrains",
    hostNames: ["datagrip"],
    locations: {
      macos: [MAC_APPS + "DataGrip.app"],
      windows: ["%ProgramFiles%\\JetBrains\\DataGrip*\\bin\\datagrip64.exe"],
    },
    commands: {
      macos: ["datagrip", "datagrip.sh"],
      windows: ["datagrip64.exe", "datagrip.cmd", "datagrip"],
      linux: ["datagrip"],
    },
  },
  {
    id: "emacs",
    name: "GNU Emacs",
    icon: "editor-emacs",
    hostNames: ["emacs", "gnu emacs"],
    locations: {
      macos: [MAC_APPS + "Emacs.app"],
      windows: ["%ProgramFiles%\\Emacs\\bin\\emacs.exe"],
    },
    commands: { macos: ["emacs"], windows: ["emacs"], linux: ["emacs"] },
  },
  {
    id: "macvim",
    name: "MacVim",
    icon: "editor-macvim",
    hostNames: ["macvim"],
    locations: { macos: [MAC_APPS + "MacVim.app"] },
    commands: { macos: ["mvim"] },
  },
];

export function normalizeEditorPlatform(raw: string): EditorPlatform | null {
  const value = String(raw || "").trim().toLowerCase();
  if (value === "macos" || value === "mac" || value === "darwin") return "macos";
  if (value === "windows" || value === "win32" || value === "win") return "windows";
  if (value === "linux") return "linux";
  return null;
}

const token = (value: unknown): string => String(value || "").trim().toLowerCase();
const shellQuote = (value: string): string => "'" + value.replace(/'/g, "'\\''") + "'";
const psQuote = (value: string): string => "'" + value.replace(/'/g, "''") + "'";
const escapeDoubleQuoted = (value: string): string => value.replace(/(["\\$`])/g, "\\$1");

/** Builds the one-shot POSIX probe script for macOS/Linux app bundles/executables and commands. */
export function buildUnixProbeScript(platform: "macos" | "linux"): string {
  const lines: string[] = [];
  for (const entry of EDITOR_CATALOG) {
    for (const location of entry.locations?.[platform] || []) {
      const homeRelative = location.startsWith("~/");
      const assignment = homeRelative
        ? 'p="$HOME/' + escapeDoubleQuoted(location.slice(2)) + '"'
        : "p=" + shellQuote(location);
      lines.push(
        assignment +
          '; if [ -e "$p" ]; then printf \'%s\\t%s\\t%s\\n\' ' +
          shellQuote(entry.id) +
          " 'location' \"$p\"; fi",
      );
    }
    for (const command of entry.commands?.[platform] || []) {
      lines.push(
        "p=$(command -v " +
          shellQuote(command) +
          ' 2>/dev/null) && [ -n "$p" ] && printf \'%s\\t%s\\t%s\\n\' ' +
          shellQuote(entry.id) +
          " 'command' \"$p\"",
      );
    }
  }
  return lines.join("\n") + "\nexit 0";
}

/** Builds the one-shot PowerShell probe script for Windows editor executables and commands. */
export function buildWindowsProbeScript(): string {
  const lines: string[] = [];
  for (const entry of EDITOR_CATALOG) {
    for (const location of entry.locations?.windows || []) {
      const template = psQuote(location);
      if (location.includes("*")) {
        lines.push(
          "$hits = @(Get-Item -Path ([Environment]::ExpandEnvironmentVariables(" +
            template +
            ")) -ErrorAction SilentlyContinue | Select-Object -First 1); if ($hits.Count -gt 0) { $p = $hits[0].FullName; Write-Output (" +
            psQuote(entry.id) +
            " + [char]9 + 'location' + [char]9 + $p) }",
        );
      } else {
        lines.push(
          "$p = [Environment]::ExpandEnvironmentVariables(" +
            template +
            "); if (Test-Path -LiteralPath $p -PathType Leaf) { $p = (Resolve-Path -LiteralPath $p).Path; Write-Output (" +
            psQuote(entry.id) +
            " + [char]9 + 'location' + [char]9 + $p) }",
        );
      }
    }
    for (const command of entry.commands?.windows || []) {
      lines.push(
        "$c = Get-Command -Name " +
          psQuote(command) +
          " -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { Write-Output (" +
          psQuote(entry.id) +
          " + [char]9 + 'command' + [char]9 + $c.Source) }",
      );
    }
  }
  return lines.join("\n");
}

function hostAppList(workspace: WorkspaceService | null | undefined): OpenInApp[] {
  if (!workspace || typeof workspace.OpenInApps !== "function") return [];
  try {
    const apps = workspace.OpenInApps();
    return Array.isArray(apps) ? apps.filter((app) => app && typeof app === "object") : [];
  } catch {
    return [];
  }
}

function matchHostApps(apps: OpenInApp[]): Map<string, OpenInApp> {
  const matches = new Map<string, OpenInApp>();
  for (const app of apps) {
    const appId = token((app as any).id);
    const appName = token((app as any).name);
    if (!appId && !appName) continue;
    const entry = EDITOR_CATALOG.find((candidate) => {
      const ids = (candidate.hostIds || []).map(token);
      if (appId && ids.includes(appId)) return true;
      const names = [candidate.name, ...(candidate.hostNames || [])].map(token);
      return !!appName && names.includes(appName);
    });
    if (entry && !matches.has(entry.id)) matches.set(entry.id, app);
  }
  return matches;
}

interface ProbeHit {
  kind: string;
  value: string;
}

function parseProbeOutput(stdout: string): Map<string, ProbeHit> {
  const hits = new Map<string, ProbeHit>();
  for (const line of String(stdout || "").split(/\r?\n/)) {
    const parts = line.split("\t");
    if (parts.length < 3) continue;
    const id = token(parts[0]);
    const kind = token(parts[1]);
    const value = parts.slice(2).join("\t").trim();
    if (!id || !value || hits.has(id)) continue;
    hits.set(id, { kind, value });
  }
  return hits;
}

function launchForProbeHit(platform: EditorPlatform, hit: ProbeHit): EditorLaunchSpec {
  if (platform === "macos" && hit.kind === "location") {
    return { program: "open", args: ["-a", hit.value] };
  }
  return { program: hit.value, args: [] };
}

export interface EditorDetectionOptions {
  platform: string;
  process?: ProcessService | null;
  workspace?: WorkspaceService | null;
}

/** Detects installed editors for the platform, preserving catalog order. */
export async function detectEditors(options: EditorDetectionOptions): Promise<DetectedEditor[]> {
  const platform = normalizeEditorPlatform(options.platform);
  if (!platform) return [];

  const hostMatches = matchHostApps(hostAppList(options.workspace));
  const hits = new Map<string, ProbeHit>();
  const process = options.process;
  if (process && typeof process.RunAsync === "function") {
    try {
      const windows = platform === "windows";
      const output = await process.RunAsync({
        program: windows ? "powershell.exe" : "/bin/sh",
        args: windows
          ? [
              "-NoProfile",
              "-NonInteractive",
              "-ExecutionPolicy",
              "Bypass",
              "-Command",
              buildWindowsProbeScript(),
            ]
          : ["-c", buildUnixProbeScript(platform)],
        timeout: 15,
      });
      if (output && typeof output.stdout === "string") {
        for (const [id, hit] of parseProbeOutput(output.stdout)) hits.set(id, hit);
      }
    } catch {
      // Fall back to host OpenInApps matches when the probe cannot run.
    }
  }

  const editors: DetectedEditor[] = [];
  for (const entry of EDITOR_CATALOG) {
    const hostApp = hostMatches.get(entry.id);
    const hit = hits.get(entry.id);
    if (!hostApp && !hit) continue;
    const detected: DetectedEditor = { id: entry.id, name: entry.name, icon: entry.icon };
    if (hostApp && typeof (hostApp as any).id === "string" && (hostApp as any).id) detected.hostAppId = String((hostApp as any).id);
    if (hostApp && hostApp.icon) detected.hostIcon = hostApp.icon;
    if (hit) detected.launch = launchForProbeHit(platform, hit);
    editors.push(detected);
  }
  return editors;
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let index = 0; index < BASE64_ALPHABET.length; index++) table[BASE64_ALPHABET.charCodeAt(index)] = index;
  return table;
})();

/** Decodes standard base64 text to raw bytes; returns null for anything else. */
export function decodeBase64(text: string): Uint8Array | null {
  const clean = String(text || "").replace(/\s+/g, "");
  if (!clean || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  let padding = 0;
  if (clean.endsWith("==")) padding = 2;
  else if (clean.endsWith("=")) padding = 1;
  const size = (clean.length * 3) / 4 - padding;
  if (size <= 0) return null;
  const bytes = new Uint8Array(size);
  let buffer = 0;
  let bits = 0;
  let offset = 0;
  for (const char of clean) {
    if (char === "=") break;
    const value = BASE64_LOOKUP[char.charCodeAt(0)];
    if (value < 0) return null;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset++] = (buffer >> bits) & 0xff;
    }
  }
  return offset > 0 ? bytes.subarray(0, offset) : null;
}

/** Builds the macOS shell script that converts an app bundle's ICNS icon to base64 PNG. */
export function buildMacIconScript(appPath: string): string {
  const app = shellQuote(appPath);
  return [
    "app=" + app,
    'plist="$app/Contents/Info.plist"',
    'name=$(plutil -extract CFBundleIconFile raw "$plist" 2>/dev/null)',
    'if [ -z "$name" ]; then',
    '  first=$(ls "$app/Contents/Resources"/*.icns 2>/dev/null | head -n 1)',
    '  if [ -n "$first" ]; then name=$(basename "$first" .icns); fi',
    "fi",
    'if [ -n "$name" ]; then',
    '  case "$name" in',
    '    *.icns) icon="$app/Contents/Resources/$name" ;;',
    '    *) icon="$app/Contents/Resources/$name.icns" ;;',
    "  esac",
    '  if [ ! -f "$icon" ]; then icon=$(ls "$app/Contents/Resources"/*.icns 2>/dev/null | head -n 1); fi',
    '  if [ -n "$icon" ] && [ -f "$icon" ]; then',
    '    tmp="${TMPDIR:-/tmp}/project-sidebar-editor-icon-$$.png"',
    '    if sips -s format png -Z 64 "$icon" --out "$tmp" >/dev/null 2>&1; then',
    '      base64 < "$tmp" 2>/dev/null',
    '      rm -f "$tmp"',
    "    fi",
    "  fi",
    "fi",
    "exit 0",
  ].join("\n");
}

/** Builds the Windows PowerShell script that extracts an executable's associated icon as base64 PNG. */
export function buildWindowsIconScript(executablePath: string): string {
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "Add-Type -AssemblyName System.Drawing",
    "$path = " + psQuote(executablePath),
    "if (Test-Path -LiteralPath $path) {",
    "  $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($path)",
    "  if ($icon) {",
    "    $bmp = $icon.ToBitmap()",
    "    $ms = New-Object System.IO.MemoryStream",
    "    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)",
    "    [Convert]::ToBase64String($ms.ToArray())",
    "    $ms.Dispose()",
    "    $bmp.Dispose()",
    "    $icon.Dispose()",
    "  }",
    "}",
  ].join("\n");
}

export interface EditorIconOptions {
  platform: string;
  process?: ProcessService | null;
}

/** Extracts a real app icon as PNG bytes from the installed app bundle or executable. */
export async function extractEditorIcon(editor: DetectedEditor, options: EditorIconOptions): Promise<Uint8Array | null> {
  const platform = normalizeEditorPlatform(options.platform);
  const process = options.process;
  if (!platform || !process || typeof process.RunAsync !== "function" || !editor.launch) return null;
  let spec: ProcessSpec | null = null;
  if (platform === "macos") {
    let appPath = "";
    if (editor.launch.program === "open" && editor.launch.args[0] === "-a" && editor.launch.args[1]) {
      appPath = editor.launch.args[1];
    } else {
      const match = /^(.*\.app)(?:\/|$)/.exec(editor.launch.program);
      if (match) appPath = match[1];
    }
    if (!appPath) return null;
    spec = { program: "/bin/sh", args: ["-c", buildMacIconScript(appPath)], timeout: 15 };
  } else if (platform === "windows") {
    if (!/\.exe$/i.test(editor.launch.program)) return null;
    spec = {
      program: "powershell.exe",
      args: ["-NoProfile", "-NonInteractive", "-Command", buildWindowsIconScript(editor.launch.program)],
      timeout: 15,
    };
  } else {
    return null;
  }
  try {
    const output = await process.RunAsync(spec);
    if (!output || typeof output.stdout !== "string") return null;
    return decodeBase64(output.stdout);
  } catch {
    return null;
  }
}

/** Returns editor copies enriched with real icon bytes (or host ImageIds) where available. */
export async function prepareEditorIcons(editors: DetectedEditor[], options: EditorIconOptions): Promise<DetectedEditor[]> {
  if (!normalizeEditorPlatform(options.platform) || !options.process) return editors.map((editor) => ({ ...editor }));
  return Promise.all(
    editors.map(async (editor) => {
      if (editor.hostIcon) return { ...editor };
      const iconPng = await extractEditorIcon(editor, options);
      return iconPng ? { ...editor, iconPng } : { ...editor };
    }),
  );
}

export interface EditorLaunchOptions {
  process?: ProcessService | null;
  workspace?: WorkspaceService | null;
  /** Called when a detached launch exits with a startup error. */
  onError?: (message: string) => void;
}

function launchFailure(output: ProcessOutput | null | undefined): string {
  if (!output) return "the editor did not start";
  const detail = output.error || output.stderr?.trim() || output.stdout?.trim();
  if (detail) return String(detail).slice(0, 300);
  return output.timedOut
    ? "the editor launch timed out"
    : "the editor exited with code " + String(output.code ?? "unknown");
}

/** Opens `directory` in a detected editor. Prefers a direct process launch, then host OpenIn. */
export async function openEditorFolder(
  editor: DetectedEditor,
  directory: string,
  options: EditorLaunchOptions,
): Promise<{ ok: boolean; error?: string }> {
  const folder = String(directory || "").trim();
  if (!folder) return { ok: false, error: "this session has no project folder" };

  const process = options.process;
  if (editor.launch && process) {
    const program = editor.launch.program;
    const spec: ProcessSpec = /\.(cmd|bat)$/i.test(program)
      ? { program: "cmd.exe", args: ["/d", "/s", "/c", '"' + program + '" "' + folder + '"'] }
      : { program, args: editor.launch.args.concat(folder) };
    try {
      if (typeof process.Spawn === "function") {
        const handle = process.Spawn({ ...spec, detached: true });
        if (handle && handle.Exited && typeof handle.Exited.Connect === "function") {
          let reported = false;
          handle.Exited.Connect((exit) => {
            if (reported || !exit || !exit.error || !options.onError) return;
            reported = true;
            options.onError(String(exit.error));
          });
        }
        return { ok: true };
      }
      if (typeof process.RunAsync === "function") {
        const output = await process.RunAsync({ ...spec, timeout: 15 });
        if (output && output.ok) return { ok: true };
        return { ok: false, error: launchFailure(output) };
      }
    } catch (err) {
      if (!editor.hostAppId) return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  const workspace = options.workspace;
  if (editor.hostAppId && workspace && typeof workspace.OpenIn === "function") {
    try {
      workspace.OpenIn(editor.hostAppId, folder);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
  return { ok: false, error: "this host cannot open folders in " + editor.name };
}
