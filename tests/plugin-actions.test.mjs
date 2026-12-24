import { test, mock } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

const calls = { requests: [], copies: [], reveals: [], toasts: [], saves: [], tabOpens: [], tabCloses: [], tabFocus: [], dialogs: [], commandsRun: [], external: [], http: [], processes: [], dataWrites: [], popovers: [], rpc: [], popoverClosed: 0 };
let nextPick = null, nextPrompt = null, nextConfirm = false;
let nextRequestJson = null;
let nextRpc = null;
let nextHttp = async () => ({ ok: false, status: 0, text: "", error: "offline" });
const DETECTED_EDITORS_OUTPUT = "vscode\tlocation\t/Applications/Visual Studio Code.app\ncursor\tlocation\t/Applications/Cursor.app\n";
let nextProcess = async () => ({ ok: true, code: 0, stdout: DETECTED_EDITORS_OUTPUT, stderr: "" });
let routeKind = "session";
let parentBounds = null;
let menuSpec = null;
let serverInfos = [{ key: "local", name: "This Computer", state: "ready", isLocal: true, current: true }];
let serverChangedConnects = 0;
const serverEventHandlers = {};
const state = {};

const ui = {
  box: (props, children) => ({ kind: "box", props, children: children || [] }),
  row: (props, children) => ({ kind: "row", props, children: children || [] }),
  col: (props, children) => ({ kind: "col", props, children: children || [] }),
  frame: (props, children) => ({ kind: "frame", props, children: children || [] }),
  text: (content, props) => ({ kind: "text", content, props: props || {} }),
  icon: (name, props) => ({ kind: "icon", name, props: props || {} }),
  iconButton: (props) => ({ kind: "iconButton", props }),
  button: (props) => ({ kind: "button", props }),
  image: (style, props, fallback) => ({ kind: "image", props: { ...style, ...props }, fallback }),
  select: (props) => ({ kind: "select", props }),
  switch: (props) => ({ kind: "switch", props }),
  field: (props) => ({ kind: "field", props }),
  dragItem: (props, children) => ({ kind: "dragItem", props, children: children || [] }),
  dropZone: (props, children) => ({ kind: "dropZone", props, children: children || [] }),
  settingsRow: (props, control) => ({ kind: "settingsRow", props, control }),
  settingsList: (props, rows) => ({ kind: "settingsList", props, rows: rows || [] }),
  dialogHeader: (props) => ({ kind: "dialogHeader", props }),
  rich: (items, props) => ({ kind: "rich", items, props: props || {} }),
  tabs: (props) => ({ kind: "tabs", props }),
};
mock.module("@opencode/plugin", () => ({ default: { contract: "1.22", defineWindow: (setup) => ({ setup }) } }));
mock.module("@opencode/ui", () => ({ default: ui }));

const sessions = [
  { id: "s1", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "Fix bug", status: "idle", updated: 1000, messagesVersion: 3 },
  { id: "s2", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "Second", status: "busy", updated: 2000, messagesVersion: 1 },
  { id: "s3", serverId: "local", projectId: "p2", directory: "/w/beta", title: "Beta task", status: "idle", updated: 500, messagesVersion: 0 },
];
const draftTabs = [];
globalThis.task = { delay() {} };

let slot = null;
let routedSession = null;
let editorText = "";
const editorChanged = [];
const editorKeys = [];
const searchEditor = {
  Text: () => editorText,
  SetText: (text) => {
    editorText = String(text ?? "");
    for (const cb of editorChanged.slice()) cb(editorText);
  },
  Version: () => 0,
  Focus: () => {},
  Blur: () => {},
  Focused: () => false,
  Changed: { Connect: (cb) => { editorChanged.push(cb); return { Disconnect() {} }; } },
  KeyPressed: { Connect: (cb) => { editorKeys.push(cb); return { Disconnect() {} }; } },
};
const setSearchText = (text) => {
  editorText = String(text ?? "");
  for (const cb of editorChanged.slice()) cb(editorText);
};
const slots = [];
const settings = [];
const settingsPages = [];
const dialogs = [];
const commands = [];
const pluginMenus = [];
const popovers = [];
const storeListeners = new Map();
const ctx = {
  GetService(name) {
    if (name === "Sessions") return { List: () => sessions, Routed: () => routedSession, Changed: { Connect() {} }, RoutedChanged: { Connect() {} } };
    if (name === "Tabs") return {
      Changed: { Connect() {} },
      Open: (spec) => { calls.tabOpens.push(spec); return "tab-new"; },
      List: () => [{ id: "tab1", sessionId: "s1", server: "local" }, { id: "tab2", sessionId: "s3", server: "local" }, ...draftTabs],
      Focus: (id) => { calls.tabFocus.push(id); },
      Close: (id) => {
        calls.tabCloses.push(id);
        const index = draftTabs.findIndex((tab) => tab.id === id);
        if (index >= 0) draftTabs.splice(index, 1);
      },
    };
    if (name === "Store") {
      const makeStore = (k, d) => {
        if (!storeListeners.has(k)) storeListeners.set(k, []);
        return {
          Get: () => (k in state ? state[k] : d),
          Set: (v) => {
            const prev = k in state ? state[k] : d;
            state[k] = v;
            if (JSON.stringify(prev) !== JSON.stringify(v)) for (const cb of storeListeners.get(k).slice()) cb(v);
          },
          Version: () => 0,
          Changed: { Connect: (cb) => { storeListeners.get(k).push(cb); return { Disconnect() {} }; } },
        };
      };
      return { Value: makeStore, Memory: makeStore };
    }
    if (name === "Menu") return { OpenAsync: async (spec) => { menuSpec = spec; return nextPick; } };
    if (name === "Server") return {
      EncodeUri: (t) => encodeURIComponent(t),
      Resource: () => ({ generation: 1, json: [] }),
      OnEvent: (prefix) => ({ Connect: (cb) => { (serverEventHandlers[prefix] ||= []).push(cb); return { Disconnect() {} }; } }),
      RequestAsync: async (method, path, body, options) => {
        calls.requests.push({ method, path, body, options });
        return nextRequestJson || { ok: true, status: 200, json: { data: { info: { title: "Fix bug" }, messages: [] } } };
      },
      RpcAsync: async (rpcId, method, input, options) => {
        calls.rpc.push({ rpcId, method, input, options });
        if (typeof nextRpc === "function") return await nextRpc(rpcId, method, input, options);
        return { ok: true, status: 200, json: { version: 1, revision: 0, stores: {} } };
      },
    };
    if (name === "Servers") return {
      List: () => serverInfos,
      Current: () => "local",
      Health: () => null,
      Connect: () => {},
      Changed: { Connect: () => { serverChangedConnects += 1; return { Disconnect() {} }; } },
    };
    if (name === "Images") return {
      Load: (s) => "img:" + s,
      FromEncoded: (bytes) => "img:encoded:" + (bytes && bytes.length ? bytes.length : 0),
    };
    if (name === "Popover") return {
      Open: (spec) => { calls.popovers.push(spec); },
      Close: () => { calls.popoverClosed++; },
      IsOpen: () => false,
    };
    if (name === "App") return {
      Platform: "macos",
      Route: () => ({ kind: routeKind }),
      RouteChanged: { Connect() {} },
      TempDir: () => "/tmp/project-sidebar-test",
      Arg: () => null,
      WriteDataFileAsync: async (rel, content, options) => {
        calls.dataWrites.push({ rel, content, options, bytes: content && (content.byteLength ?? content.length) });
        return { ok: true };
      },
    };
    if (name === "Http") return {
      FetchAsync: async (request) => {
        calls.http.push(request);
        return await nextHttp(request);
      },
    };
    if (name === "Process") return {
      RunAsync: async (spec) => {
        calls.processes.push(spec);
        return await nextProcess(spec);
      },
    };
    if (name === "Commands") return {
      Run: (id) => { calls.commandsRun.push(id); return true; },
    };
    if (name === "Windows") return {
      ParentBounds: () => parentBounds,
    };
    if (name === "Dialog") return {
      Open: (id) => { calls.dialogs.push(id); },
      Close: () => {},
      IsOpen: (id) => calls.dialogs[calls.dialogs.length - 1] === id,
      AnyOpen: () => calls.dialogs.length > 0,
      PromptAsync: async (opts) => { calls.prompt = opts; return nextPrompt; },
      ConfirmAsync: async (opts) => { calls.confirm = opts; return nextConfirm; },
    };
    if (name === "Toast") return {
      Error: (t, d) => { calls.toasts.push(["error", t, d]); },
      Success: (t, d) => { calls.toasts.push(["success", t, d]); },
    };
    if (name === "System") return {
      CopyText: (t) => { calls.copies.push(t); },
      Reveal: (p) => { calls.reveals.push(p); },
      OpenExternal: (url) => { calls.external.push(url); },
    };
    if (name === "Workspace") return { SaveFileAsAsync: async (name, content) => { calls.saves.push({ name, content }); return true; } };
    throw new Error("service " + name);
  },
  CreateSignal: () => ({ Fire() {}, Version: () => 0 }),
  CreateEditor: () => searchEditor,
  Disposing: { Connect() {} },
  AddSlot(spec) {
    const contribution = { spec, withdrawn: false, Withdraw() { this.withdrawn = true; } };
    slots.push(contribution);
    if (!contribution.withdrawn) slot = spec;
    return contribution;
  },
  AddSetting(spec) { settings.push(spec); return { Withdraw() {}, Refresh() {} }; },
  AddSettingsPage(spec) { settingsPages.push(spec); return { Withdraw() {}, Refresh() {} }; },
  AddDialog(spec) { dialogs.push(spec); return { Withdraw() {}, Refresh() {} }; },
  AddCommand(spec) { commands.push(spec); return { Withdraw() {}, Refresh() {} }; },
  AddMenuItem(spec) { pluginMenus.push(spec); return { Withdraw() {}, Refresh() {} }; },
  AddPopover(spec) { popovers.push(spec); return { Withdraw() {}, Refresh() {} }; },
};

const mod = await import("../src/index.ts");
mod.default.setup(ctx);
const view = { dark: true, reducedMotion: true, Memo: (k, v, b) => b(), Handler: (f) => f };
const render = () => slot.render(view, { server: "local" });
const walk = (node, out = []) => { if (!node) return out; out.push(node); for (const c of node.children || []) walk(c, out); if (node.fallback) walk(node.fallback, out); return out; };
const findFrame = (tree, keyPrefix) => walk(tree).find((n) => n.kind === "frame" && n.props && typeof n.props.key === "string" && n.props.key.startsWith(keyPrefix));
const sessionRow = (tree, id) => walk(tree).find((n) => n.kind === "row" && n.props && n.props.key === "session:" + id);
const sessionFrame = (tree, id) => { const row = sessionRow(tree, id); return row ? walk(row).find((n) => n.kind === "frame" && n.props && n.props.key === "main") : undefined; };
const iconButton = (tree, key) => walk(tree).find((n) => n.kind === "iconButton" && n.props && n.props.key === key);
const selectIn = (control) => control && (control.kind === "select" ? control : walk(control).find((n) => n.kind === "select"));
const customIn = (control) => walk(control).find((n) => n.kind === "button" && /-custom$/.test(n.props?.key || ""));
const nodesIn = (controls) => controls.flatMap((control) => walk(control));


const results = [];
const check = (name, cond, extra) => { results.push((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " :: " + JSON.stringify(extra))); };

{
  const { projectIcon, tileColor } = await import("../src/projects.ts");
  const { sanitizeFileName } = await import("../src/format.ts");
  check("project icon accepts data image sources", projectIcon({ id: "x", icon: { url: "data:image/png;base64,AAAA" } }).image === "data:image/png;base64,AAAA");
  check(
    "project icon rejects remote, server-path and plugin-relative sources",
    projectIcon({ id: "x", icon: { url: "https://tracker.example/pixel.png" } }).image === "" &&
      projectIcon({ id: "x", icon: { override: "/api/session/secret" } }).image === "" &&
      projectIcon({ id: "x", icon: { override: "icons/pin.svg" } }).image === "",
  );
  check("project icon keeps the OpenCode favicon", projectIcon({ id: "012780c4098d08caa4ea8c479ed0a4690489f38d" }).image.startsWith("data:image/svg+xml"));
  check(
    "tile color ignores inherited object keys",
    tileColor("alpha", "constructor") === tileColor("alpha") &&
      tileColor("alpha", "__proto__") === tileColor("alpha") &&
      tileColor("alpha", "toString") === tileColor("alpha") &&
      tileColor("alpha", "red") === "avatar-red",
  );
  check(
    "export filename sanitizer strips path and control characters",
    sanitizeFileName("../\\evil\u0000name") === "evil name" &&
      sanitizeFileName("..") === "" &&
      sanitizeFileName(".hidden") === "hidden" &&
      sanitizeFileName("name...") === "name",
    { path: sanitizeFileName("../\\evil\u0000name"), dots: sanitizeFileName(".."), hidden: sanitizeFileName(".hidden"), trailing: sanitizeFileName("name...") },
  );
  const { groupSessions, groupHasKey, groupStoredKey, toggleGroupKey, sortProjects, isManagedSession } = await import("../src/sessions.ts");
  check(
    "managed session predicate matches Memory maintenance and flow automations",
    isManagedSession({ title: "Memory maintenance" }) === true &&
      isManagedSession({ title: "flow: nightly" }) === true &&
      isManagedSession({ title: "Fix bug" }) === false &&
      isManagedSession({ title: "" }) === false,
  );
  const merged = groupSessions(
    [
      { id: "m1", serverId: "local", projectId: "pa", directory: "/w/same/", title: "One", status: "idle", updated: 10 },
      { id: "m2", serverId: "local", projectId: "pb", directory: "/w/same", title: "Two", status: "busy", updated: 20 },
      { id: "m3", serverId: "other", projectId: "pc", directory: "/w/same", title: "Other server", status: "idle", updated: 30 },
    ],
    [],
    [],
  );
  check(
    "duplicate project records with the same path merge per server",
    merged.length === 2 &&
      merged.some((g) => g.key === "local::pa" && g.sessions.length === 2 && g.projectIds.includes("pa") && g.projectIds.includes("pb") && g.directory === "/w/same" && g.busy === 1) &&
      merged.some((g) => g.key === "other::pc" && g.sessions.length === 1),
    merged.map((g) => ({ key: g.key, sessions: g.sessions.length, ids: g.projectIds, directory: g.directory })),
  );
  const mergedGroup = merged.find((g) => g.key === "local::pa");
  check(
    "merged groups preserve alias pin and expand keys",
    !!mergedGroup &&
      mergedGroup.keys.includes("local::pa") &&
      mergedGroup.keys.includes("local::pb") &&
      groupHasKey(mergedGroup, ["local::pb"]) &&
      groupStoredKey(mergedGroup, ["local::pb"]) === "local::pb" &&
      groupStoredKey(mergedGroup, []) === "local::pa" &&
      JSON.stringify(toggleGroupKey(["local::pb"], mergedGroup)) === "[]" &&
      JSON.stringify(toggleGroupKey([], mergedGroup)) === '["local::pa"]',
    mergedGroup && { keys: mergedGroup.keys },
  );
  const otherGroup = { ...mergedGroup, key: "local::pc", keys: ["local::pc"], name: "zed" };
  const sortedByAlias = sortProjects([otherGroup, mergedGroup], ["local::pb"], "name");
  check("pinned merged group sorts first through an alias key", sortedByAlias[0]?.key === "local::pa", sortedByAlias.map((g) => g.key));

  const { serverDisplay, groupProjectsByServer } = await import("../src/servers.ts");
  const listedServers = {
    List: () => [
      { key: "local", name: "This Computer", state: "ready", isLocal: true, current: true },
      { key: "remote", name: "Server B", label: "SSH", state: "ready", isLocal: false, current: false },
    ],
  };
  const displayRemote = serverDisplay(listedServers, "remote");
  check(
    "server display resolves host names, badges and safe fallbacks",
    displayRemote.name === "Server B" &&
      displayRemote.label === "SSH" &&
      serverDisplay(null, "local").name === "Local" &&
      serverDisplay(null, "https://example.test:4096").name === "https://example.test:4096" &&
      serverDisplay(null, "").name === "Server" &&
      serverDisplay({ List: () => { throw new Error("offline"); } }, "remote").name === "remote" &&
      serverDisplay({ List: () => [{ key: "x", name: "  " }] }, "x").name === "x" &&
      serverDisplay({ List: () => "bad" }, "local").name === "Local" &&
      displayRemote.label === "SSH" &&
      serverDisplay(listedServers, "local").label === "",
    { displayRemote, local: serverDisplay(listedServers, "local") },
  );
  const sectionProjects = [
    { key: "local::p1", server: "local" },
    { key: "remote::p1", server: "remote" },
    { key: "local::p2", server: "local" },
    { key: "zeta::p1", server: "zeta" },
    { key: "alpha::p1", server: "alpha" },
  ];
  const sections = groupProjectsByServer(sectionProjects, listedServers);
  check(
    "projects group into ordered server sections preserving project order",
    JSON.stringify(sections.map((s) => s.server)) === JSON.stringify(["local", "remote", "alpha", "zeta"]) &&
      JSON.stringify(sections[0].projects.map((p) => p.key)) === JSON.stringify(["local::p1", "local::p2"]) &&
      JSON.stringify(groupProjectsByServer([], listedServers)) === "[]" &&
      groupProjectsByServer(sectionProjects, null).map((s) => s.server).join(",") === "alpha,local,remote,zeta" &&
      serverChangedConnects >= 1,
    { sections: sections.map((s) => [s.server, s.projects.map((p) => p.key)]), serverChangedConnects },
  );
}

{
  const { EDITOR_CATALOG, buildMacIconScript, buildUnixProbeScript, buildWindowsIconScript, buildWindowsProbeScript, decodeBase64, detectEditors, extractEditorIcon, normalizeEditorPlatform, openEditorFolder, prepareEditorIcons } = await import("../src/editors.ts");
  const { projectMenuItems } = await import("../src/menus.ts");
  check(
    "editor platform normalization covers macOS, Windows, Linux and Web",
    normalizeEditorPlatform("macos") === "macos" &&
      normalizeEditorPlatform("darwin") === "macos" &&
      normalizeEditorPlatform("windows") === "windows" &&
      normalizeEditorPlatform("win32") === "windows" &&
      normalizeEditorPlatform("linux") === "linux" &&
      normalizeEditorPlatform("web") === null &&
      normalizeEditorPlatform("") === null,
  );
  const unixScript = buildUnixProbeScript("macos");
  const windowsScript = buildWindowsProbeScript();
  check(
    "editor probe scripts target installed editor locations and commands",
    unixScript.includes("/Applications/Visual Studio Code.app") &&
      unixScript.includes("$HOME/Applications/Cursor.app") &&
      unixScript.includes("command -v 'subl'") &&
      unixScript.includes("command -v 'idea'") &&
      windowsScript.includes("%LOCALAPPDATA%\\Programs\\cursor\\Cursor.exe") &&
      windowsScript.includes("Get-Command -Name 'code'") &&
      windowsScript.includes("%ProgramFiles%\\JetBrains\\WebStorm*\\bin\\webstorm64.exe"),
    { unix: unixScript.slice(0, 300), windows: windowsScript.slice(0, 300) },
  );
  const catalogIcons = [...new Set(EDITOR_CATALOG.map((entry) => entry.icon))];
  const missingIcons = catalogIcons.filter((icon) => !existsSync("icons/" + icon + ".svg"));
  const invalidIcons = catalogIcons.filter((icon) => {
    if (missingIcons.includes(icon)) return false;
    const svg = readFileSync("icons/" + icon + ".svg", "utf8");
    return !svg.includes("currentColor") || /<script|<foreignObject|href\s*=|\son\w+\s*=/i.test(svg);
  });
  check("every catalog editor icon is a bundled currentColor SVG", missingIcons.length === 0 && invalidIcons.length === 0, { missingIcons, invalidIcons });

  let macProbe = null;
  const macEditors = await detectEditors({
    platform: "macos",
    process: {
      RunAsync: async (spec) => {
        macProbe = spec;
        return { ok: true, stdout: "zed\tlocation\t/Applications/Zed.app\nvscode\tcommand\t/usr/local/bin/code\nsublime\tcommand\t/opt/homebrew/bin/subl\n", stderr: "" };
      },
    },
    workspace: { OpenInApps: () => [{ id: "com.todesktop.230313mzl4w4u92", name: "Cursor" }], OpenIn: () => {} },
  });
  check(
    "macOS detection merges host OpenInApps and process probe results in catalog order",
    macProbe && macProbe.program === "/bin/sh" && macProbe.args[0] === "-c" &&
      JSON.stringify(macEditors.map((e) => e.id)) === JSON.stringify(["vscode", "cursor", "zed", "sublime"]) &&
      macEditors[0].launch?.program === "/usr/local/bin/code" &&
      macEditors[1].hostAppId === "com.todesktop.230313mzl4w4u92" &&
      macEditors[2].launch?.program === "open" &&
      JSON.stringify(macEditors[2].launch?.args) === JSON.stringify(["-a", "/Applications/Zed.app"]) &&
      macEditors.every((e) => e.icon.startsWith("editor-")),
    macEditors,
  );

  let winProbe = null;
  const winEditors = await detectEditors({
    platform: "windows",
    process: {
      RunAsync: async (spec) => {
        winProbe = spec;
        return { ok: true, stdout: "vscode\tlocation\tC:\\Apps\\Code.exe\ncursor\tcommand\tC:\\Tools\\cursor.cmd\n", stderr: "" };
      },
    },
  });
  check(
    "Windows detection runs a PowerShell probe and builds direct launch specs",
    winProbe && winProbe.program === "powershell.exe" && winProbe.args.includes("-NoProfile") && winProbe.args.includes("-Command") &&
      JSON.stringify(winEditors.map((e) => e.id)) === JSON.stringify(["vscode", "cursor"]) &&
      winEditors[0].launch?.program === "C:\\Apps\\Code.exe" &&
      winEditors[1].launch?.program === "C:\\Tools\\cursor.cmd",
    { winProbe: winProbe && { program: winProbe.program, args: winProbe.args.slice(0, 4) }, winEditors },
  );

  let linuxProbe = null;
  const linuxEditors = await detectEditors({
    platform: "linux",
    process: {
      RunAsync: async (spec) => {
        linuxProbe = spec;
        return { ok: true, stdout: "cursor\tcommand\t/usr/bin/cursor\n", stderr: "" };
      },
    },
  });
  check(
    "Linux detection runs the Unix probe and resolves command paths",
    linuxProbe && linuxProbe.program === "/bin/sh" && linuxProbe.args[1].includes("command -v 'cursor'") &&
      JSON.stringify(linuxEditors.map((e) => e.id)) === JSON.stringify(["cursor"]) &&
      linuxEditors[0].launch?.program === "/usr/bin/cursor",
    linuxEditors,
  );

  let webProbed = false;
  const webEditors = await detectEditors({
    platform: "web",
    process: { RunAsync: async () => { webProbed = true; return { ok: true, stdout: "", stderr: "" }; } },
  });
  check("web platform detects no editors without probing", webEditors.length === 0 && webProbed === false, webEditors);

  const hostOnly = await detectEditors({
    platform: "macos",
    process: null,
    workspace: {
      OpenInApps: () => [
        { id: "some.vendor.bundle", name: "VS Code" },
        { id: "com.google.android.studio", name: "Android Studio" },
      ],
      OpenIn: () => {},
    },
  });
  check(
    "host OpenInApps names and bundle ids map to editor catalog entries",
    JSON.stringify(hostOnly.map((e) => e.id)) === JSON.stringify(["vscode", "android-studio"]) &&
      hostOnly[0].hostAppId === "some.vendor.bundle" &&
      hostOnly[1].hostAppId === "com.google.android.studio" &&
      hostOnly.every((e) => !e.launch),
    hostOnly,
  );

  const spawns = [];
  const spawnResult = await openEditorFolder(
    { id: "vscode", name: "Visual Studio Code", icon: "editor-vscode", launch: { program: "/usr/local/bin/code", args: [] } },
    "/w/alpha",
    { process: { Spawn: (spec) => spawns.push(spec) } },
  );
  check(
    "openEditorFolder prefers detached Spawn for direct launches",
    spawnResult.ok && spawns.length === 1 && spawns[0].program === "/usr/local/bin/code" &&
      JSON.stringify(spawns[0].args) === JSON.stringify(["/w/alpha"]) && spawns[0].detached === true,
    spawns,
  );
  const cmdSpawns = [];
  await openEditorFolder(
    { id: "cursor", name: "Cursor", icon: "editor-cursor", launch: { program: "C:\\Tools\\cursor.cmd", args: [] } },
    "C:\\work\\app",
    { process: { Spawn: (spec) => cmdSpawns.push(spec) } },
  );
  check(
    "Windows .cmd editor launchers run through cmd.exe",
    cmdSpawns.length === 1 && cmdSpawns[0].program === "cmd.exe" && cmdSpawns[0].args.includes("/c") &&
      String(cmdSpawns[0].args[cmdSpawns[0].args.length - 1]).includes("C:\\work\\app"),
    cmdSpawns,
  );
  const hostOpened = [];
  const hostResult = await openEditorFolder(
    { id: "zed", name: "Zed", icon: "editor-zed", hostAppId: "dev.zed.Zed" },
    "/w/alpha",
    { process: null, workspace: { OpenIn: (id, path) => hostOpened.push([id, path]) } },
  );
  check(
    "openEditorFolder falls back to host OpenIn without a process launch",
    hostResult.ok && JSON.stringify(hostOpened) === JSON.stringify([["dev.zed.Zed", "/w/alpha"]]),
    hostOpened,
  );
  const missingFolder = await openEditorFolder(
    { id: "vscode", name: "Visual Studio Code", icon: "editor-vscode", launch: { program: "open", args: ["-a", "X"] } },
    "",
    { process: null },
  );
  check("openEditorFolder rejects an empty folder", missingFolder.ok === false && /no project folder/.test(missingFolder.error || ""), missingFolder);

  const baseProjectMenuState = { pinned: false, pinnedIndex: -1, pinnedCount: 0, open: false, searching: false, revealLabel: "Reveal in Finder" };
  const noDirMenu = projectMenuItems({ directory: "" }, baseProjectMenuState);
  const dirMenu = projectMenuItems({ directory: "/w/x" }, baseProjectMenuState);
  const noDirItem = noDirMenu.find((i) => i.id === "open-in-editor");
  const dirItem = dirMenu.find((i) => i.id === "open-in-editor");
  check(
    "project menu disables open in editor without a project folder",
    noDirItem?.enabled === false && dirItem?.enabled === true && dirItem?.children === undefined && dirItem?.icon === "code",
    { noDirItem, dirItem },
  );

  check(
    "base64 icon decoding accepts valid PNG text and rejects invalid text",
    JSON.stringify(Array.from(decodeBase64("aGVsbG8=") || [])) === JSON.stringify([104, 101, 108, 108, 111]) &&
      decodeBase64("not base64!!") === null &&
      decodeBase64("") === null,
  );
  const macIconScript = buildMacIconScript("/Applications/Cursor.app");
  const winIconScript = buildWindowsIconScript("C:\\Apps\\Code.exe");
  check(
    "icon extraction scripts read macOS app ICNS and Windows executable icons as base64 PNG",
    macIconScript.includes("app='/Applications/Cursor.app'") &&
      macIconScript.includes("CFBundleIconFile") &&
      macIconScript.includes("sips -s format png -Z 64") &&
      macIconScript.includes("base64 < \"$tmp\"") &&
      winIconScript.includes("System.Drawing.Icon") &&
      winIconScript.includes("ExtractAssociatedIcon") &&
      winIconScript.includes("$path = 'C:\\Apps\\Code.exe'") &&
      winIconScript.includes("ToBase64String"),
    { mac: macIconScript.slice(0, 300), win: winIconScript.slice(0, 300) },
  );
  const iconProcesses = [];
  const extracted = await extractEditorIcon(
    { id: "vscode", name: "Visual Studio Code", icon: "editor-vscode", launch: { program: "open", args: ["-a", "/Applications/Visual Studio Code.app"] } },
    {
      platform: "macos",
      process: {
        RunAsync: async (spec) => {
          iconProcesses.push(spec);
          return { ok: true, stdout: "aGVsbG8=\n", stderr: "" };
        },
      },
    },
  );
  check(
    "extractEditorIcon runs the macOS icon script and decodes PNG bytes",
    !!extracted && extracted.length === 5 && iconProcesses.length === 1 && iconProcesses[0].program === "/bin/sh" &&
      String(iconProcesses[0].args[1]).includes("sips -s format png"),
    { extracted: extracted && Array.from(extracted), specs: iconProcesses.map((s) => ({ program: s.program, arg1: String(s.args?.[1] || "").slice(0, 60) })) },
  );
  const prepared = await prepareEditorIcons(
    [
      { id: "vscode", name: "Visual Studio Code", icon: "editor-vscode", launch: { program: "open", args: ["-a", "/Applications/Visual Studio Code.app"] } },
      { id: "cursor", name: "Cursor", icon: "editor-cursor", hostIcon: "host-icon" },
    ],
    {
      platform: "macos",
      process: {
        RunAsync: async () => ({ ok: true, stdout: "aGVsbG8=", stderr: "" }),
      },
    },
  );
  check(
    "prepareEditorIcons enriches extracted icons and keeps host ImageIds",
    prepared[0].iconPng?.length === 5 && prepared[1].iconPng === undefined && prepared[1].hostIcon === "host-icon",
    prepared.map((e) => ({ id: e.id, png: e.iconPng?.length, hostIcon: e.hostIcon })),
  );
}

state["expanded-projects"] = ["local::p1"];
let tree = render();
check("session row context frame", !!sessionFrame(tree, "s1")?.props.onContextMenu);
{
  const main = sessionFrame(tree, "s1");
  const guide = main.children.find((n) => n.kind === "box" && n.props && n.props.key === "guide");
  check("nested session rows draw a subtle guide rail", !!guide && guide.props.w === 1 && guide.props.h === 28 && guide.props.fill === "border-weak" && guide.props.ml === 8, guide && guide.props);
}
check("project main context frame", !!findFrame(tree, "main")?.props.onContextMenu);
check("header toggle context frame", !!findFrame(tree, "toggle")?.props.onContextMenu);
{
  const toggle = findFrame(tree, "toggle");
  const icon = walk(toggle).find((n) => n.kind === "icon" && n.props && n.props.key === "icon");
  const label = walk(toggle).find((n) => n.kind === "text" && n.props && n.props.key === "label");
  check("Projects header icon/text spacing matches native rows", toggle.props.gap === 8 && !!icon && icon.props.size === 16 && !!label && label.props.grow === 1, { gap: toggle.props.gap, icon: icon && icon.props, label: label && label.props });
}
{
  const headerRow = walk(tree).find((n) => n.kind === "row" && n.props && n.props.key === "header");
  const headerKeys = headerRow ? headerRow.children.map((n) => n.props && n.props.key) : [];
  check("header hides selected sort label", !walk(tree).some((n) => n.kind === "text" && n.props && n.props.key === "sort-label"));
  check("header puts settings left of rightmost options", JSON.stringify(headerKeys) === JSON.stringify(["toggle", "project-sidebar-settings", "project-sidebar-sort"]), headerKeys);
}
const sessionHandler = sessionFrame(tree, "s1").props.onContextMenu;
const projectHandler = findFrame(tree, "main").props.onContextMenu;
const headerHandler = findFrame(tree, "toggle").props.onContextMenu;

const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
const fire = async (handler, event) => { const result = handler(event); if (result && typeof result.then === "function") await result; await wait(); await wait(); };
const openSessionMenu = async () => { nextPick = null; await fire(sessionHandler, { x: 100, y: 150 }); return menuSpec; };
let m = await openSessionMenu();
check("session menu titles", JSON.stringify(m.items.map((i) => i.title || i.kind)) === JSON.stringify(["Rename", "Copy", "Export…", "separator", "Pin", "Mute", "Hide", "Archive", "separator", "Delete…"]), m.items.map((i) => i.title || i.kind));
check("session menu coords", m.x === 100 && m.y === 150, m);
check("copy submenu", JSON.stringify(m.items[1].children.map((i) => i.title)) === JSON.stringify(["Session ID", "Session title", "Project ID"]), m.items[1]);
check("hide submenu", JSON.stringify(m.items[6].children.map((i) => i.title)) === JSON.stringify(["For 1 hour", "For 4 hours", "For 1 day", "For 1 week", "Until reply", "Forever"]), m.items[6]);
check("delete danger", m.items[9].danger === true, m.items[9]);

nextPrompt = "Renamed title"; nextPick = "rename"; await fire(sessionHandler, { x: 100, y: 150 });
const patch = calls.requests[0];
check("rename prompt", calls.prompt.initial === "Fix bug" && calls.prompt.title === "Rename session", calls.prompt);
check("rename PATCH", patch && patch.method === "PATCH" && patch.path === "/api/session/s1" && JSON.stringify(patch.body) === JSON.stringify({ title: "Renamed title" }) && patch.options.server === "local", patch);
for (const pick of ["copy:id", "copy:title", "copy:project"]) { nextPick = pick; await fire(sessionHandler, { x: 100, y: 150 }); }
check("copy actions", JSON.stringify(calls.copies) === JSON.stringify(["s1", "Fix bug", "p1"]), calls.copies);

nextPick = "archive"; await fire(sessionHandler, { x: 100, y: 150 });
const archiveReq = calls.requests[calls.requests.length - 1];
check("archive PATCH", archiveReq.method === "PATCH" && archiveReq.path === "/api/session/s1" && JSON.stringify(archiveReq.body) === JSON.stringify({ archived: true }) && archiveReq.options.server === "local", archiveReq);
check("archive success toast", calls.toasts.some((t) => t[0] === "success" && t[1] === "Session archived"), calls.toasts);
nextRequestJson = { ok: false, status: 500, error: "archive denied" };
nextPick = "archive"; await fire(sessionHandler, { x: 100, y: 150 });
check("archive failure toast", calls.toasts.some((t) => t[0] === "error" && t[1] === "Archive failed" && t[2] === "archive denied"), calls.toasts.slice(-2));
nextRequestJson = null;
tree = render();
check("archived session hides from the project list", !sessionFrame(tree, "s1") && !!sessionFrame(tree, "s2"));
for (const cb of serverEventHandlers["session.archived"] || []) cb({ type: "session.archived", serverId: "local", data: { sessionID: "s2" } });
tree = render();
check(
  "server archive events hide sessions archived outside the plugin menu",
  JSON.stringify(state["archived-sessions"]) === JSON.stringify(["local::s1", "local::s2"]) && !sessionFrame(tree, "s1") && !sessionFrame(tree, "s2"),
  state["archived-sessions"],
);
for (const cb of serverEventHandlers["session.unarchived"] || []) cb({ type: "session.unarchived", serverId: "local", data: { sessionID: "s2" } });
tree = render();
check(
  "server unarchive events show restored sessions again",
  JSON.stringify(state["archived-sessions"]) === JSON.stringify(["local::s1"]) && !!sessionFrame(tree, "s2") && !sessionFrame(tree, "s1"),
  state["archived-sessions"],
);
state["archived-sessions"] = [];
render();

nextPick = "export"; await fire(sessionHandler, { x: 100, y: 150 });
const expReq = calls.requests[calls.requests.length - 1];
check("export GET", expReq.method === "GET" && expReq.path === "/api/experimental/session/s1/export", expReq);
check("export save", calls.saves.length === 1 && calls.saves[0].name === "Fix bug.json" && calls.saves[0].content.includes("messages"), calls.saves);
check("export toast", calls.toasts.some((t) => t[0] === "success" && t[1] === "Session exported"), calls.toasts);

nextRequestJson = { ok: true, status: 200, json: { data: { info: { title: "../\\escape\u0000name" }, messages: [] } } };
nextPick = "export"; await fire(sessionHandler, { x: 100, y: 150 });
const sanitizedSave = calls.saves[calls.saves.length - 1];
check("export sanitizes unsafe title characters", sanitizedSave && sanitizedSave.name === "escape name.json", sanitizedSave);
const originalSessionId = sessions[0].id;
sessions[0].id = "../evil\\id";
nextRequestJson = { ok: true, status: 200, json: { data: { info: { title: "///" }, messages: [] } } };
nextPick = "export"; await fire(sessionHandler, { x: 100, y: 150 });
const fallbackSave = calls.saves[calls.saves.length - 1];
sessions[0].id = originalSessionId;
nextRequestJson = null;
check("export sanitizes fallback filename", fallbackSave && fallbackSave.name === "session- evil id.json", fallbackSave);

nextPick = "pin"; await fire(sessionHandler, { x: 100, y: 150 });
check("pin store", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s1"]), state["pinned-sessions"]);
tree = render();
check("pinned session icon", walk(tree).some((n) => n.kind === "icon" && n.props.key === "pin"));
nextPick = "mute"; await fire(sessionHandler, { x: 100, y: 150 });
check("mute store", JSON.stringify(state["muted-sessions"]) === JSON.stringify(["local::s1"]), state["muted-sessions"]);
tree = render();
{
  const s1 = sessionFrame(tree, "s1");
  const dot = walk(s1).find((n) => n.kind === "box" && n.props.key === "dot");
  check("muted dot quiet", dot && dot.props.fill === "border-strong", dot && dot.props);
  const order = walk(tree).filter((n) => n.kind === "row" && n.props && typeof n.props.key === "string" && n.props.key.startsWith("session:")).map((n) => n.props.key);
  check("pinned sorts first", order[0] === "session:s1", order);
}
nextPick = "mute"; await fire(sessionHandler, { x: 100, y: 150 });
nextPick = "hide:1h"; await fire(sessionHandler, { x: 100, y: 150 });
const hidden = state["hidden-sessions"] || {};
check("hidden store", typeof hidden["local::s1"]?.until === "number" && hidden["local::s1"].until > Date.now(), hidden);
tree = render();
check("hidden session removed", !sessionFrame(tree, "s1") && !!sessionFrame(tree, "s2"));

nextPick = "hide:reply"; await fire(sessionHandler, { x: 100, y: 150 });
check("hide until reply recorded", state["hidden-sessions"]["local::s1"].replyVersion === 3, state["hidden-sessions"]);
tree = render();
check("until reply still hidden", !sessionFrame(tree, "s1"));

state["hidden-sessions"] = { "local::s1": { forever: true }, "local::s2": { forever: true }, "local::s3": { forever: true } };
tree = render();
check("all hidden keeps header + recovery row", !!findFrame(tree, "toggle") && walk(tree).some((n) => n.kind === "row" && n.props.key === "all-hidden"));
walk(tree).find((n) => n.kind === "row" && n.props.key === "all-hidden").props.onPress({});
check("show hidden clears store", Object.keys(state["hidden-sessions"]).length === 0, state["hidden-sessions"]);

state["expanded-projects"] = [];
nextPick = null; await fire(projectHandler, { x: 120, y: 160 });
const ptitles = menuSpec.items.map((i) => i.title || i.kind);
check("project menu titles", JSON.stringify(ptitles) === JSON.stringify(["New session", "Search sessions", "Open in editor", "separator", "Pin project", "Expand sessions", "separator", "Copy path", "Copy name", "Copy project ID", "Reveal in Finder"]), ptitles);
check(
  "project menu open in editor is a picker action with the code icon",
  menuSpec.items[2].id === "open-in-editor" && menuSpec.items[2].icon === "code" && menuSpec.items[2].enabled === true && menuSpec.items[2].children === undefined,
  menuSpec.items[2],
);
{
  const editorPopoverSpec = popovers.find((p) => p.id === "project-sidebar-editors");
  check("editor picker popover is registered", !!editorPopoverSpec && editorPopoverSpec.title === "Open in editor", editorPopoverSpec && editorPopoverSpec.id);
  let iconExtractions = 0;
  nextProcess = async (spec) => {
    const script = Array.isArray(spec.args) ? String(spec.args[spec.args.length - 1] || "") : "";
    if (spec.program === "/bin/sh" && script.includes("sips -s format png")) {
      iconExtractions++;
      return { ok: true, code: 0, stdout: "aGVsbG8=\n", stderr: "" };
    }
    return { ok: true, code: 0, stdout: DETECTED_EDITORS_OUTPUT, stderr: "" };
  };
  const popoverCount = calls.popovers.length;
  nextPick = "open-in-editor";
  await fire(projectHandler, { x: 120, y: 160 });
  const opened = calls.popovers[calls.popovers.length - 1];
  check(
    "project menu Open in editor opens the picker popover at the click point",
    calls.popovers.length === popoverCount + 1 && opened.id === "project-sidebar-editors" && opened.x === 120 && opened.y === 160 && opened.data?.directory === "/w/alpha" && iconExtractions === 2,
    { opened, iconExtractions },
  );
  const pickerNode = editorPopoverSpec.render(view, { data: { directory: "/w/alpha" } });
  const pickerPanel = walk(pickerNode).find((n) => n.kind === "col" && n.props?.key === "editor-panel");
  const rows = walk(pickerNode).filter((n) => n.kind === "row" && String(n.props?.key || "").startsWith("editor-row:"));
  const vscodeRow = rows.find((n) => n.props?.key === "editor-row:vscode");
  const vscodeImage = vscodeRow && walk(vscodeRow).find((n) => n.kind === "image");
  check(
    "editor picker renders a raised menu surface with extracted real app icons and bundled fallback",
    !!pickerPanel &&
      pickerPanel.props.fill === "surface-1" &&
      pickerPanel.props.border === "border-weak" &&
      pickerPanel.props.shadow === "floating" &&
      pickerPanel.props.radius === 10 &&
      rows.length === 2 &&
      rows[0].props.label === "Open in Visual Studio Code" &&
      rows[1].props.label === "Open in Cursor" &&
      !!vscodeImage &&
      String(vscodeImage.props.image || "").startsWith("img:encoded:") &&
      !!vscodeImage.fallback &&
      vscodeImage.fallback.kind === "icon" &&
      vscodeImage.fallback.name === "editor-vscode",
    { panel: pickerPanel && pickerPanel.props, rows: rows.map((r) => r.props.label), image: vscodeImage && vscodeImage.props },
  );
  const beforeClosed = calls.popoverClosed;
  const beforeSelect = calls.processes.length;
  await fire(vscodeRow.props.onPress, {});
  await wait();
  await wait();
  const launch = calls.processes[calls.processes.length - 1];
  check(
    "choosing a picker editor closes the popover and opens the project folder",
    calls.popoverClosed === beforeClosed + 1 &&
      calls.processes.length === beforeSelect + 1 &&
      launch.program === "open" &&
      JSON.stringify(launch.args) === JSON.stringify(["-a", "/Applications/Visual Studio Code.app", "/w/alpha"]) &&
      !calls.toasts.some((t) => t[1] === "Open in editor failed"),
    { launch, closed: calls.popoverClosed - beforeClosed },
  );
  const toastCount = calls.toasts.length;
  nextProcess = async (spec) => {
    if (spec.program === "open") return { ok: false, code: 1, stdout: "", stderr: "launch boom" };
    return { ok: true, code: 0, stdout: DETECTED_EDITORS_OUTPUT, stderr: "" };
  };
  await fire(vscodeRow.props.onPress, {});
  await wait();
  await wait();
  nextProcess = async () => ({ ok: true, code: 0, stdout: DETECTED_EDITORS_OUTPUT, stderr: "" });
  check(
    "editor picker launch failure shows an error toast",
    calls.toasts.length === toastCount + 1 &&
      calls.toasts[calls.toasts.length - 1][0] === "error" &&
      calls.toasts[calls.toasts.length - 1][1] === "Open in editor failed" &&
      String(calls.toasts[calls.toasts.length - 1][2]).includes("launch boom"),
    calls.toasts.slice(-1),
  );
}
for (const pick of ["copy-path", "copy-name", "copy-id", "reveal", "new-session", "pin"]) { nextPick = pick; await fire(projectHandler, { x: 120, y: 160 }); }
check("project new session expands the project", (state["expanded-projects"] || []).includes("local::p1"), state["expanded-projects"]);
state["expanded-projects"] = ["local::p1"];
nextPick = "toggle"; await fire(projectHandler, { x: 120, y: 160 });
check("project copy actions", calls.copies.slice(-3).join(",") === "/w/alpha,alpha,p1", calls.copies);
check("project reveal", calls.reveals[0] === "/w/alpha", calls.reveals);
check("project new session", calls.tabOpens.some((t) => t.directory === "/w/alpha" && t.server === "local"), calls.tabOpens);
check("project pin toggle", (state["pinned-projects"] || []).includes("local::p1"), state["pinned-projects"]);
check("project expand toggle", !(state["expanded-projects"] || []).includes("local::p1"), state["expanded-projects"]);

nextPick = null; await fire(headerHandler, { x: 60, y: 84 });
check("header menu titles", JSON.stringify(menuSpec.items.map((i) => i.title || i.kind)) === JSON.stringify(["Hide projects", "separator", "Show 0 hidden sessions"]), menuSpec.items);


// --- Native-style List options menu ---------------------------------------------------------
state["expanded-projects"] = ["local::p1"];
tree = render();
const sliders = iconButton(tree, "project-sidebar-sort");
check("sliders button exists", !!sliders && !!sliders.props.onPress);
nextPick = null;
sliders.props.onPress();
await wait();
check("options menu opens anchored", menuSpec && menuSpec.anchorKey === "project-sidebar-sort" && menuSpec.label === "List options", menuSpec);
check("options menu uses default below-right anchor like other menus", menuSpec && menuSpec.align == null && menuSpec.side == null, menuSpec);
const optLabels = menuSpec.items.map((i) => i.title || i.kind);
check("options menu titles", JSON.stringify(optLabels) === JSON.stringify(["Sort", "Group by", "Show", "Actions"]), optLabels);
check("sort submenu", JSON.stringify(menuSpec.items[0].children.map((i) => [i.title, i.checked])) === JSON.stringify([["Running first", true], ["Recent activity", false], ["Name (A-Z)", false]]), menuSpec.items[0]);
check("group submenu", JSON.stringify(menuSpec.items[1].children.map((i) => [i.title, i.checked])) === JSON.stringify([["Don't group", true], ["Status", false]]), menuSpec.items[1]);
check("show submenu", JSON.stringify(menuSpec.items[2].children.map((i) => [i.title, i.checked])) === JSON.stringify([["Time", true]]), menuSpec.items[2]);
check("actions submenu", JSON.stringify(menuSpec.items[3].children.map((i) => i.title)) === JSON.stringify(["Pin", "Hide"]), menuSpec.items[3]);
check("pin action checked by default", menuSpec.items[3].children[0].checked === true, menuSpec.items[3].children[0]);
check("hide action submenu", JSON.stringify(menuSpec.items[3].children[1].children.map((i) => i.title || i.kind)) === JSON.stringify(["Off", "separator", "For 1 hour", "For 4 hours", "For 1 day", "For 1 week", "Until reply", "Forever", "separator", "Ask each time"]), menuSpec.items[3].children[1]);

const pickOption = async (pick) => { nextPick = pick; iconButton(render(), "project-sidebar-sort").props.onPress(); await wait(); await wait(); };

// sort name
await pickOption("sort:name");
check("sort name store", state["sort-mode"] === "name", state["sort-mode"]);
// group by status
await pickOption("group:status");
sessions[2].status = "waiting-question";
sessions.push({ id: "s4", serverId: "local", projectId: "p3", directory: "/w/gamma", title: "Gamma", status: "idle", updated: 100, messagesVersion: 0 });
tree = render();
check("group by status headings", ["Needs you", "Working", "Idle"].every((label) => walk(tree).some((n) => n.kind === "text" && n.content === label)), walk(tree).filter((n) => n.kind === "text").map((n) => n.content));
check("bucket row for needs", walk(tree).some((n) => n.props && n.props.key === "bucket:needs"));
await pickOption("group:none");
sessions[2].status = "idle";
sessions.pop();
check("group by none restored", state["group-by"] === "none" && !walk(render()).some((n) => n.props && typeof n.props.key === "string" && n.props.key.startsWith("bucket:")), state["group-by"]);
// show on row: time off then on
await pickOption("show:time");
tree = render();
check("time hidden off", state["show-time"] === false && !walk(tree).some((n) => n.props && n.props.key === "ago"));
await pickOption("show:time");
tree = render();
check("time shown back", state["show-time"] === true && walk(tree).some((n) => n.props && n.props.key === "ago"));
// actions pin toggle
await pickOption("action:pin");
tree = render();
check("pin quick action off", state["row-actions"].join(",") === "" && !iconButton(tree, "quick-pin:s1"), state["row-actions"]);
await pickOption("action:pin");
tree = render();
check("pin quick action on", state["row-actions"].join(",") === "pin" && !!iconButton(tree, "quick-pin:s1"), state["row-actions"]);
// quick pin click
state["pinned-sessions"] = [];
tree = render();
iconButton(tree, "quick-pin:s1").props.onPress();
check("quick pin toggles session", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s1"]), state["pinned-sessions"]);
// hide action fixed duration
await pickOption("action-hide:1h");
tree = render();
check("hide action 1h enabled", state["row-actions"].includes("hide") && state["hide-action"] === "1h" && !!iconButton(tree, "quick-hide:s1"), { a: state["row-actions"], h: state["hide-action"] });
iconButton(tree, "quick-hide:s1").props.onPress({});
await wait();
tree = render();
check("quick hide fixed hides session", !sessionFrame(tree, "s1") && !!sessionFrame(tree, "s2"), "s1 hidden");
// reset hidden, test ask each time
state["hidden-sessions"] = {};
tree = render();
await pickOption("action-hide:ask");
tree = render();
check("hide action ask enabled", state["hide-action"] === "ask" && !!iconButton(tree, "quick-hide:s1"), state["hide-action"]);
nextPick = "hide:4h";
iconButton(tree, "quick-hide:s1").props.onPress({});
await wait(); await wait();
check("quick hide ask opens choices", menuSpec && menuSpec.anchorKey === "quick-hide:s1" && menuSpec.items.length === 6 && menuSpec.items[0].title === "For 1 hour", menuSpec);
check("quick hide ask hides chosen", typeof (state["hidden-sessions"]["local::s1"] || {}).until === "number", state["hidden-sessions"]);
state["hidden-sessions"] = {};
tree = render();
// hide off
await pickOption("action-hide:off");
tree = render();
check("hide action off", state["hide-action"] === "off" && !state["row-actions"].includes("hide") && !iconButton(tree, "quick-hide:s1"), { a: state["row-actions"], h: state["hide-action"] });
state["pinned-sessions"] = [];


// --- Settings: placement, shown limits -------------------------------------------------------
const projectNames = (tree) => walk(tree).filter((n) => n.kind === "row" && n.props && typeof n.props.key === "string" && n.props.key.startsWith("project:")).map((row) => walk(row).find((n) => n.kind === "text" && n.props && n.props.key === "name")?.content);
const projectRowFor = (tree, key) => walk(tree).find((n) => n.kind === "row" && n.props && n.props.key === "project:" + key);
const projectFrame = (tree, key) => { const row = projectRowFor(tree, key); return row ? walk(row).find((n) => n.kind === "frame" && n.props && n.props.key === "main") : undefined; };
const sessionOrder = (tree) => walk(tree).filter((n) => n.kind === "row" && n.props && typeof n.props.key === "string" && n.props.key.startsWith("session:")).map((n) => n.props.key);

// initial slot
check("initial slot at sidebar.section", slots.length === 1 && slots[0].spec.at === "sidebar.section" && slots[0].spec.id === "projects", slots.map((s) => [s.spec.id, s.spec.at]));
check("no buried AddSetting rows", settings.length === 0, settings.map((s) => s.id));
const dialogSpec = dialogs.find((d) => d.id === "settings");
check("settings dialog registered", !!dialogSpec && dialogSpec.title === "Project sidebar settings" && dialogSpec.size === "normal", dialogs.map((d) => d.id));
const renderDialogTab = (tab) => {
  const prev = state["settings-tab"];
  state["settings-tab"] = tab;
  const node = dialogSpec.render(view, {});
  if (prev === undefined) delete state["settings-tab"];
  else state["settings-tab"] = prev;
  return node;
};
const dialogControls = () =>
  ["projects", "sessions", "about", "sync"]
    .map((tab) => renderDialogTab(tab))
    .flatMap((node) => walk(node).filter((n) => n.kind === "settingsList").flatMap((list) => list.rows.map((row) => row.control)))
    .filter(Boolean);
let settingsDialogNode = dialogSpec.render(view, {});
const dialogTabNode = walk(settingsDialogNode).find((n) => n.kind === "tabs");
const dialogLists = walk(settingsDialogNode).filter((n) => n.kind === "settingsList");
check("settings dialog has Projects, Sessions, Sync and About tabs", walk(settingsDialogNode).some((n) => n.kind === "dialogHeader") && !!dialogTabNode && JSON.stringify(dialogTabNode.props.items.map((i) => [i.id, i.label, i.icon])) === JSON.stringify([["projects", "Projects", "folder"], ["sessions", "Sessions", "speech-bubble"], ["sync", "Sync", "sliders"], ["about", "About", "info"]]) && dialogTabNode.props.value === "projects" && dialogTabNode.props.variant === "pill" && dialogTabNode.props.size === "small" && dialogLists.length === 1 && dialogLists[0].props.key === "project-sidebar-settings-projects" && dialogLists[0].rows.length === 7, { tabs: dialogTabNode && dialogTabNode.props, lists: dialogLists.map((l) => [l.props.key, l.props.title, l.rows.length]) });
dialogTabNode.props.onChange({ value: "sessions" });
const sessionsTabNode = dialogSpec.render(view, {});
const sessionsTabTabs = walk(sessionsTabNode).find((n) => n.kind === "tabs");
const sessionsTabLists = walk(sessionsTabNode).filter((n) => n.kind === "settingsList");
check("settings dialog tabs switch to Sessions", state["settings-tab"] === "sessions" && sessionsTabTabs.props.value === "sessions" && sessionsTabLists.length === 1 && sessionsTabLists[0].props.key === "project-sidebar-settings-sessions" && sessionsTabLists[0].rows.length === 4, { state: state["settings-tab"], tabs: sessionsTabTabs.props.value, lists: sessionsTabLists.map((l) => [l.props.key, l.rows.length]) });
sessionsTabTabs.props.onChange({ value: "sync" });
const syncTabNode = dialogSpec.render(view, {});
const syncTabTabs = walk(syncTabNode).find((n) => n.kind === "tabs");
const syncTabLists = walk(syncTabNode).filter((n) => n.kind === "settingsList");
const syncTabControls = syncTabLists[0].rows.map((row) => row.control).filter(Boolean);
const syncTabNodes = nodesIn(syncTabControls);
check(
  "settings Sync tab enables sync without a server picker",
  state["settings-tab"] === "sync" &&
    syncTabTabs.props.value === "sync" &&
    syncTabLists.length === 1 &&
    syncTabLists[0].props.key === "project-sidebar-settings-sync" &&
    syncTabLists[0].rows.length === 2 &&
    !syncTabNodes.some((n) => n.kind === "select") &&
    syncTabNodes.some((n) => n.kind === "switch" && n.props?.key === "project-sidebar-dialog-sync-enabled-control") &&
    syncTabNodes.some((n) => n.kind === "button" && n.props?.key === "project-sidebar-dialog-sync-now" && n.props.disabled === true),
  { state: state["settings-tab"], rows: syncTabLists[0] && syncTabLists[0].rows.length, kinds: syncTabNodes.map((n) => n.kind) },
);
state["sync-enabled"] = true;
const syncNowNode = dialogSpec.render(view, {});
const syncNowList = walk(syncNowNode).find((n) => n.kind === "settingsList");
const syncNowControls = syncNowList ? syncNowList.rows.map((row) => row.control).filter(Boolean) : [];
const syncNowButton = nodesIn(syncNowControls).find((n) => n.kind === "button" && n.props?.key === "project-sidebar-dialog-sync-now");
check("settings Sync now enables as soon as sync is on", !!syncNowButton && syncNowButton.props.disabled === false, syncNowButton && syncNowButton.props);
state["sync-status"] = { phase: "ok", message: "Synced with Omids-MBP.lan · revision 21" };
const statusNode = dialogSpec.render(view, {});
const statusList = walk(statusNode).find((n) => n.kind === "settingsList");
const statusRow = statusList ? statusList.rows[1] : null;
check(
  "settings Sync status is responsive with status in description and a compact button control",
  !!statusRow &&
    statusRow.props?.description === "Synced with Omids-MBP.lan · revision 21" &&
    statusRow.control?.kind === "button" &&
    statusRow.control?.props?.key === "project-sidebar-dialog-sync-now" &&
    !nodesIn([statusRow.control]).some((n) => n.kind === "text" || n.kind === "row"),
  { description: statusRow && statusRow.props?.description, control: statusRow && statusRow.control && statusRow.control.kind },
);
state["sync-enabled"] = false;
state["sync-server"] = "";
state["sync-offer"] = { serverKey: "remote", serverName: "Server B", revision: 2 };
const offerNode = dialogSpec.render(view, {});
const offerList = walk(offerNode).find((n) => n.kind === "settingsList");
const offerControls = offerList ? offerList.rows.map((row) => row.control).filter(Boolean) : [];
const offerButton = nodesIn(offerControls).find((n) => n.kind === "button" && n.props?.key === "project-sidebar-dialog-sync-offer");
const offerDescription = offerList ? offerList.rows[1]?.props?.description || "" : "";
check(
  "settings Sync tab offers sync from a server that has sync data",
  !!offerButton &&
    offerButton.props.text === "Enable sync" &&
    /Server B has sync data \(revision 2\)\./.test(offerDescription),
  { button: offerButton && offerButton.props, description: offerDescription },
);
state["sync-offer"] = null;
delete state["sync-status"];
sessionsTabTabs.props.onChange({ value: "about" });
const aboutTabNode = dialogSpec.render(view, {});
const aboutTabTabs = walk(aboutTabNode).find((n) => n.kind === "tabs");
const aboutTabLists = walk(aboutTabNode).filter((n) => n.kind === "settingsList");
const aboutTabUpdates = aboutTabLists.find((l) => l.props?.key === "project-sidebar-settings-updates");
const aboutTabAbout = aboutTabLists.find((l) => l.props?.key === "project-sidebar-settings-about");
check("settings dialog tabs switch to About with Updates and About cards", state["settings-tab"] === "about" && aboutTabTabs.props.value === "about" && aboutTabLists.length === 2 && !!aboutTabUpdates && !!aboutTabAbout, { state: state["settings-tab"], tabs: aboutTabTabs.props.value, lists: aboutTabLists.map((l) => l.props.key) });
{
  const about = aboutTabAbout;
  const aboutNodes = nodesIn(about.rows);
  const aboutTexts = aboutNodes.filter((n) => n.kind === "text").map((n) => n.content);
  const richNodes = aboutNodes.filter((n) => n.kind === "rich");
  const links = richNodes.map((n) => n.items.find((item) => item && typeof item === "object"));
  check("settings dialog About shows author and contact links", aboutTexts.includes("Omid Reza Keshtkar") && JSON.stringify(links.map((l) => l && l.href)) === JSON.stringify(["https://www.linkedin.com/in/omid-reza-keshtkar/", "https://omidrezakeshtkar.dev", "mailto:omidrezakeshtkar@outlook.com"]), { aboutTexts, links });
  calls.external.length = 0;
  richNodes[0].props.onLink({ href: links[0].href });
  richNodes[2].props.onLink({ href: links[2].href });
  check("About links open through the host", JSON.stringify(calls.external) === JSON.stringify(["https://www.linkedin.com/in/omid-reza-keshtkar/", "mailto:omidrezakeshtkar@outlook.com"]), calls.external);
  calls.external.length = 0;
  for (const href of ["javascript:alert(1)", "file:///etc/passwd", "http://example.com/a", "data:text/html,hi", "mailto:not-an-email", ""]) {
    richNodes[0].props.onLink({ href });
  }
  check("unsafe external link schemes are rejected", calls.external.length === 0, calls.external);
}
{
  let updatesList = aboutTabUpdates;
  const updatesNodes = nodesIn(updatesList.rows);
  const versionText = updatesNodes.find((n) => n.kind === "text" && n.props?.key === "project-sidebar-settings-updates-version")?.content;
  const repoLink = updatesNodes.find((n) => n.kind === "rich" && n.items.some((i) => i && i.href === "https://github.com/omidnw/project-navigator"));
  check("updates card shows plugin version and repository link", versionText === "Version 1.5.0" && !!repoLink, { versionText, repoLink: repoLink && repoLink.props });
  const checkButton = updatesNodes.find((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-check");
  const installButton = updatesNodes.find((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-install");
  check("updates card has check and install buttons", !!checkButton && !!installButton && checkButton.props.text === "Check for updates" && installButton.props.text === "Update from GitHub", { check: checkButton && checkButton.props, install: installButton && installButton.props });
  const latestSha = "b".repeat(40);
  nextHttp = async (req) => {
    if (req.url === "https://api.github.com/repos/omidnw/project-navigator/commits/main") return { ok: true, status: 200, json: { sha: latestSha, commit: { message: "feat: latest change\n\nbody", committer: { date: "2026-12-19T00:00:00Z" } } } };
    if (req.url === "https://codeload.github.com/omidnw/project-navigator/tar.gz/" + latestSha) return { ok: true, status: 200, bytes: new Uint8Array([31, 139, 8, 0]) };
    return { ok: false, status: 404, error: "not found" };
  };
  await checkButton.props.onPress();
  check("update check fetches GitHub main commit", state["update-state"].latestCommit === latestSha && state["update-state"].latestSubject === "feat: latest change" && state["update-state"].latestDate === "2026-12-19T00:00:00Z" && typeof state["update-state"].checkedAt === "string" && calls.http.some((r) => r.url.endsWith("/commits/main")), state["update-state"]);
  let node = dialogSpec.render(view, {});
  updatesList = walk(node).filter((n) => n.kind === "settingsList").find((l) => l.props.key === "project-sidebar-settings-updates");
  check("update check shows update available status", nodesIn(updatesList.rows).some((n) => n.kind === "text" && n.props?.key === "project-sidebar-settings-updates-status" && /Update available/.test(n.content || "") && /bbbbbbb/.test(n.content || "")) && nodesIn(updatesList.rows).some((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-check" && n.props.disabled === false), nodesIn(updatesList.rows).filter((n) => n.kind === "text").map((n) => [n.props?.key, n.content]));
  calls.dataWrites.length = 0; calls.processes.length = 0; calls.toasts.length = 0;
  nextProcess = async () => ({ ok: true, code: 0, stdout: "/tmp/plugins/project-sidebar\n", stderr: "" });
  await nodesIn(updatesList.rows).find((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-install").props.onPress();
  const proc = calls.processes[0];
  check("update downloads archive and runs installer", calls.dataWrites.length === 1 && calls.dataWrites[0].rel === "project-sidebar-update.tar.gz" && calls.dataWrites[0].bytes === 4 && calls.dataWrites[0].options?.temp === true && calls.http.some((r) => r.url === "https://codeload.github.com/omidnw/project-navigator/tar.gz/" + latestSha && r.responseType === "bytes") && !!proc && proc.program === "/bin/sh" && proc.cwd === "/tmp/project-sidebar-test" && proc.args[0] === "-c" && proc.args[1].includes("project-sidebar") && proc.args[1].includes("tar -xzf project-sidebar-update.tar.gz") && proc.args[1].includes("OPENCODE_CONFIG_DIR"), { writes: calls.dataWrites, proc: proc && { program: proc.program, cwd: proc.cwd, arg1: proc.args && proc.args[1] && proc.args[1].slice(0, 80) } });
  check("update stores installed commit and reports success", state["update-state"].installedCommit === latestSha && state["update-state"].installedCommit === state["update-state"].latestCommit && calls.toasts.some((t) => t[0] === "success" && t[1] === "Project sidebar updated"), { state: state["update-state"], toasts: calls.toasts });
  node = dialogSpec.render(view, {});
  updatesList = walk(node).filter((n) => n.kind === "settingsList").find((l) => l.props.key === "project-sidebar-settings-updates");
  check("update success status shows updated commit", nodesIn(updatesList.rows).some((n) => n.kind === "text" && n.props?.key === "project-sidebar-settings-updates-status" && /Updated to bbbbbbb/.test(n.content || "")) && nodesIn(updatesList.rows).some((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-install" && n.props.disabled === false), nodesIn(updatesList.rows).filter((n) => n.kind === "text").map((n) => n.content));
  await nodesIn(updatesList.rows).find((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-check").props.onPress();
  node = dialogSpec.render(view, {});
  updatesList = walk(node).filter((n) => n.kind === "settingsList").find((l) => l.props.key === "project-sidebar-settings-updates");
  check("update check reports up to date when installed matches main", nodesIn(updatesList.rows).some((n) => n.kind === "text" && n.props?.key === "project-sidebar-settings-updates-status" && /Up to date with GitHub main \(bbbbbbb\)/.test(n.content || "")), nodesIn(updatesList.rows).filter((n) => n.kind === "text").map((n) => n.content));
  nextHttp = async () => ({ ok: false, status: 0, text: "", error: "offline" });
  await nodesIn(updatesList.rows).find((n) => n.kind === "button" && n.props?.key === "project-sidebar-settings-updates-check").props.onPress();
  node = dialogSpec.render(view, {});
  updatesList = walk(node).filter((n) => n.kind === "settingsList").find((l) => l.props.key === "project-sidebar-settings-updates");
  check("update check reports GitHub failures inline", nodesIn(updatesList.rows).some((n) => n.kind === "text" && n.props?.key === "project-sidebar-settings-updates-status" && /Could not check GitHub: offline/.test(n.content || "")), nodesIn(updatesList.rows).filter((n) => n.kind === "text").map((n) => n.content));
  state["update-activity"] = { phase: "idle" };
}
aboutTabTabs.props.onChange({ value: "projects" });
check("settings dialog tabs return to Projects", state["settings-tab"] === "projects", state["settings-tab"]);
{
  const savedTabs = ui.tabs;
  delete ui.tabs;
  const legacyNode = dialogSpec.render(view, {});
  ui.tabs = savedTabs;
  const legacyLists = walk(legacyNode).filter((n) => n.kind === "settingsList");
  check("settings modal falls back to stacked cards without ui.tabs", legacyLists.length === 5 && legacyLists.map((l) => l.props.title).join(",") === "Projects,Sessions,Sync,Updates,About", legacyLists.map((l) => [l.props.title, l.rows.length]));
}
const dialogControlNodes = nodesIn(dialogControls());
const dialogScrollSelect = dialogControlNodes.find((c) => c.kind === "select" && c.props?.key === "project-sidebar-dialog-project-scroll-control");
check("settings dialog controls are selects, switches and custom buttons", dialogControlNodes.filter((c) => c.kind === "select").length === 6 && dialogControlNodes.filter((c) => c.kind === "switch").length === 6 && dialogControlNodes.filter((c) => c.kind === "button" && /-custom$/.test(c.props?.key || "")).length === 2 && dialogScrollSelect?.props?.value === "window" && JSON.stringify(dialogScrollSelect.props.options.map((o) => o.value)) === JSON.stringify(["window", "list", "full"]), { controls: dialogControlNodes.map((c) => c.kind), scroll: dialogScrollSelect && dialogScrollSelect.props });
dialogScrollSelect.props.onChange({ value: "full" });
const dialogScrollFullControl = dialogControls()[6];
check("full-height scroll mode explains it has no scroll", state["project-scroll"] === "full" && walk(dialogScrollFullControl).some((n) => n.kind === "text" && /Full height has no scroll/.test(n.content || "")), { state: state["project-scroll"], control: walk(dialogScrollFullControl).map((n) => n.content || n.props?.value) });
selectIn(dialogControls()[6]).props.onChange({ value: "window" });
const dialogScrollWindowControl = dialogControls()[6];
check("whole-section scroll mode shows no bug warning", state["project-scroll"] === "window" && !walk(dialogScrollWindowControl).some((n) => n.kind === "text" && /buggy|cannot scroll/i.test(n.content || "")), { state: state["project-scroll"], control: walk(dialogScrollWindowControl).map((n) => n.content || n.props?.value) });
delete state["project-scroll"];
const headerSettingsButton = iconButton(render(), "project-sidebar-settings");
check("header settings button exists", !!headerSettingsButton && headerSettingsButton.props.icon === "settings-gear" && headerSettingsButton.props.label === "Project sidebar settings", headerSettingsButton && headerSettingsButton.props);
headerSettingsButton.props.onPress();
check("header settings button opens dialog", calls.dialogs[calls.dialogs.length - 1] === "settings", calls.dialogs);
state["projects-collapsed"] = true;
const collapsedSettingsButton = iconButton(render(), "project-sidebar-settings");
const collapsedHeaderRow = walk(render()).find((n) => n.kind === "row" && n.props && n.props.key === "header");
const collapsedHeaderKeys = collapsedHeaderRow ? collapsedHeaderRow.children.map((n) => n.props && n.props.key) : [];
check("settings button stays visible when collapsed", !!collapsedSettingsButton && !iconButton(render(), "project-sidebar-sort") && JSON.stringify(collapsedHeaderKeys) === JSON.stringify(["toggle", "project-sidebar-settings"]), { settings: !!collapsedSettingsButton, sort: !!iconButton(render(), "project-sidebar-sort"), keys: collapsedHeaderKeys });
collapsedSettingsButton.props.onPress();
state["projects-collapsed"] = false;
let placementNode = dialogControls()[0];
check("placement setting default header", placementNode.kind === "select" && placementNode.props.value === "header" && placementNode.props.options.some((o) => o.value === "footer"), placementNode.props);
placementNode.props.onChange({ value: "footer" });
check("placement footer attaches sidebar.footer", slots.length === 2 && slots[0].withdrawn === true && slots[1].spec.at === "sidebar.footer" && state.placement === "footer", slots.map((s) => [s.spec.at, s.withdrawn]));
placementNode = dialogControls()[0];
check("placement setting reads footer", placementNode.props.value === "footer");
placementNode.props.onChange({ value: "header" });
check("placement header restores sidebar.section", slots.length === 3 && slots[1].withdrawn === true && slots[2].spec.at === "sidebar.section", slots.map((s) => [s.spec.at, s.withdrawn]));

let projLimitNode = dialogControls()[1];
let projLimitSelect = selectIn(projLimitNode);
const projLimitOptions = projLimitSelect.props.options || [];
check("projects shown default all with compact 3-15 presets", projLimitSelect.props.value === "all" && projLimitOptions.length === 6 && JSON.stringify(projLimitOptions.map((o) => o.value)) === JSON.stringify(["3", "6", "9", "12", "15", "all"]), projLimitSelect.props);
await projLimitSelect.props.onChange({ value: "bogus" });
check("projects shown rejects invalid value", state["project-limit"] === "all", state["project-limit"]);
projLimitSelect = selectIn(dialogControls()[1]);
await projLimitSelect.props.onChange({ value: "6" });
check("projects shown validates option", state["project-limit"] === "6", state["project-limit"]);
nextPrompt = "20";
await customIn(dialogControls()[1]).props.onPress();
const customProjSelect = selectIn(dialogControls()[1]);
check("projects custom prompt writes value shown via placeholder", state["project-limit"] === "20" && customProjSelect.props.value === "20" && customProjSelect.props.placeholder === "20 projects" && customProjSelect.props.options.length === 6 && calls.prompt.title === "Custom projects shown", { value: state["project-limit"], control: customProjSelect.props, prompt: calls.prompt });
const toastCountBefore = calls.toasts.length;
nextPrompt = "abc";
await customIn(dialogControls()[1]).props.onPress();
check("projects custom invalid value is rejected with toast", state["project-limit"] === "20" && calls.toasts.length === toastCountBefore + 1 && calls.toasts[calls.toasts.length - 1][0] === "error", calls.toasts.slice(-2));
state["project-limit"] = "1";
state["project-list-show-all"] = false;
tree = render();
const projectsMore = walk(tree).find((n) => n.kind === "row" && n.props && n.props.key === "projects-more");
check("projects limit caps project rows and shows Show more button", projectNames(tree).length === 1 && !!projectsMore && walk(projectsMore).some((n) => n.kind === "text" && n.content === "Show 1 more"), { projects: projectNames(tree), more: projectsMore && projectsMore.props });
projectsMore.props.onPress();
tree = render();
check("projects Show more reveals remaining projects", state["project-list-show-all"] === true && projectNames(tree).length === 2 && !walk(tree).some((n) => n.kind === "row" && n.props?.key === "projects-more"), projectNames(tree));
const projectShowAllRoot = walk(tree).find((n) => n.kind === "col" && /^project-sidebar-show-all:/.test(n.props?.key || ""));
check("projects Show more requests a one-shot scroll-to-reveal", projectShowAllRoot?.props?.scrollY === true && projectShowAllRoot.props.stickBottom === true, projectShowAllRoot && projectShowAllRoot.props);
tree = render();
const projectShowAllRerender = walk(tree).find((n) => n.kind === "col" && n.props?.key === projectShowAllRoot?.props?.key);
check("projects Show more stops sticking on later renders", projectShowAllRerender?.props?.scrollY === true && projectShowAllRerender.props.stickBottom === false, projectShowAllRerender && projectShowAllRerender.props);
await selectIn(dialogControls()[1]).props.onChange({ value: "6" });
check("changing project limit resets Show more", state["project-limit"] === "6" && state["project-list-show-all"] === false, { limit: state["project-limit"], showAll: state["project-list-show-all"] });
state["project-limit"] = "all";
state["project-list-show-all"] = false;

let sessLimitNode = dialogControls()[7];
let sessLimitSelect = selectIn(sessLimitNode);
const sessLimitOptions = sessLimitSelect.props.options || [];
check("sessions per project default 3 with compact 3-15 presets", sessLimitSelect.props.value === "3" && sessLimitOptions.length === 6 && JSON.stringify(sessLimitOptions.map((o) => o.value)) === JSON.stringify(["3", "6", "9", "12", "15", "all"]), sessLimitSelect.props);
await sessLimitSelect.props.onChange({ value: "bogus" });
check("sessions per project rejects invalid", state["session-limit"] === "3", state["session-limit"]);
sessLimitSelect = selectIn(dialogControls()[7]);
await sessLimitSelect.props.onChange({ value: "9" });
check("sessions per project validates option", state["session-limit"] === "9", state["session-limit"]);
nextPrompt = "20";
await customIn(dialogControls()[7]).props.onPress();
const customSessSelect = selectIn(dialogControls()[7]);
check("sessions custom prompt writes value shown via placeholder", state["session-limit"] === "20" && customSessSelect.props.value === "20" && customSessSelect.props.placeholder === "20 sessions" && customSessSelect.props.options.length === 6 && calls.prompt.title === "Custom sessions shown", { value: state["session-limit"], prompt: calls.prompt });
state["session-limit"] = "1";
state["expanded-projects"] = ["local::p1"];
state["show-all-projects"] = [];
state["pinned-sessions"] = [];
tree = render();
const sessionMore = walk(tree).find((n) => n.kind === "row" && /^more:/.test(n.props?.key || ""));
check("session limit caps rows + Show more button", sessionOrder(tree).length === 1 && !!sessionMore && walk(sessionMore).some((n) => n.kind === "text" && /Show 1 more/.test(n.content || "")), { order: sessionOrder(tree), more: sessionMore && sessionMore.props });
sessionMore.props.onPress();
tree = render();
check("session Show more reveals remaining sessions", (state["show-all-projects"] || []).includes("local::p1") && sessionOrder(tree).length === 2, sessionOrder(tree));
const sessionShowAllRoot = walk(tree).find((n) => n.kind === "col" && /^project-sidebar-show-all:/.test(n.props?.key || ""));
check("session Show more requests a one-shot scroll-to-reveal", sessionShowAllRoot?.props?.scrollY === true && sessionShowAllRoot.props.stickBottom === true, sessionShowAllRoot && sessionShowAllRoot.props);
routedSession = sessions[0];
tree = render();
routedSession = null;
const sessionShowAllRerender = walk(tree).find((n) => n.kind === "col" && n.props?.key === sessionShowAllRoot?.props?.key);
check("selecting a session after Show more keeps the scroll position (not sticky)", sessionShowAllRerender?.props?.scrollY === true && sessionShowAllRerender.props.stickBottom === false && sessionOrder(tree).length === 2, { root: sessionShowAllRerender && sessionShowAllRerender.props, order: sessionOrder(tree) });
const sessionLess = walk(tree).find((n) => n.kind === "row" && n.props?.key === "less:local::p1");
check("session Show less button appears when expanded", !!sessionLess && sessionLess.props.role === "button" && walk(sessionLess).some((n) => n.kind === "text" && n.content === "Show less"), sessionLess && sessionLess.props);
sessionLess.props.onPress();
tree = render();
const sessionMoreAgain = walk(tree).find((n) => n.kind === "row" && /^more:/.test(n.props?.key || ""));
check("session Show less collapses back to limit", JSON.stringify(state["show-all-projects"]) === JSON.stringify([]) && sessionOrder(tree).length === 1 && !!sessionMoreAgain, { showAll: state["show-all-projects"], order: sessionOrder(tree) });
state["show-all-projects"] = ["local::p1"];
await selectIn(dialogControls()[7]).props.onChange({ value: "6" });
check("changing session limit resets session Show more", state["session-limit"] === "6" && JSON.stringify(state["show-all-projects"]) === JSON.stringify([]), { limit: state["session-limit"], showAll: state["show-all-projects"] });
state["session-limit"] = "3";
state["expanded-projects"] = ["local::p1"];

let projectDragNode = dialogControls()[2];
check("project drag handles default on", projectDragNode.kind === "switch" && projectDragNode.props.checked === true, projectDragNode && projectDragNode.props);
projectDragNode.props.onChange({ checked: false });
check("project drag handles switch writes store", state["project-drag-handles"] === false && dialogControls()[2].props.checked === false, state["project-drag-handles"]);
state["project-drag-handles"] = true;
let pinnedProjectSectionNode = dialogControls()[3];
check("pinned projects section default off", pinnedProjectSectionNode.kind === "switch" && pinnedProjectSectionNode.props.checked === false, pinnedProjectSectionNode && pinnedProjectSectionNode.props);
pinnedProjectSectionNode.props.onChange({ checked: true });
check("pinned projects section switch writes store", state["pinned-project-section"] === true && dialogControls()[3].props.checked === true, state["pinned-project-section"]);
state["pinned-project-section"] = false;
let projectStatusNode = dialogControls()[4];
check("project status style default detailed", projectStatusNode.kind === "select" && projectStatusNode.props.value === "detailed" && JSON.stringify(projectStatusNode.props.options.map((o) => o.value)) === JSON.stringify(["detailed", "compact", "off"]), projectStatusNode && projectStatusNode.props);
projectStatusNode.props.onChange({ value: "bogus" });
check("project status style rejects invalid value", state["project-status-style"] === undefined || state["project-status-style"] === "detailed", state["project-status-style"]);
projectStatusNode = dialogControls()[4];
projectStatusNode.props.onChange({ value: "compact" });
check("project status style selects option", state["project-status-style"] === "compact" && dialogControls()[4].props.value === "compact", state["project-status-style"]);
state["project-status-style"] = "detailed";
const opencodeActionsNode = dialogControls()[5];
check("opencode actions default off with placement options", opencodeActionsNode.kind === "select" && opencodeActionsNode.props.value === "off" && JSON.stringify(opencodeActionsNode.props.options.map((o) => o.value)) === JSON.stringify(["off", "inside", "below", "above"]), opencodeActionsNode.props);
opencodeActionsNode.props.onChange({ value: "inside" });
check("opencode actions selects inside Projects", state["opencode-actions"] === "inside" && dialogControls()[5].props.value === "inside", state["opencode-actions"]);
opencodeActionsNode.props.onChange({ value: "below" });
check("opencode actions selects below Projects", state["opencode-actions"] === "below" && dialogControls()[5].props.value === "below", state["opencode-actions"]);
opencodeActionsNode.props.onChange({ value: "above" });
check("opencode actions selects above Projects", state["opencode-actions"] === "above" && dialogControls()[5].props.value === "above", state["opencode-actions"]);
opencodeActionsNode.props.onChange({ value: "bogus" });
check("opencode actions rejects invalid value", state["opencode-actions"] === "off", state["opencode-actions"]);
let pinnedSectionNode = dialogControls()[8];
check("pinned sessions section default off", pinnedSectionNode.kind === "switch" && pinnedSectionNode.props.checked === false, pinnedSectionNode && pinnedSectionNode.props);
pinnedSectionNode.props.onChange({ checked: true });
check("pinned sessions section switch writes store", state["pinned-session-section"] === true && dialogControls()[8].props.checked === true, state["pinned-session-section"]);
state["pinned-session-section"] = false;
let sessionDragNode = dialogControls()[9];
check("session drag handles default on", sessionDragNode.kind === "switch" && sessionDragNode.props.checked === true, sessionDragNode && sessionDragNode.props);
sessionDragNode.props.onChange({ checked: false });
check("session drag handles switch writes store", state["session-drag-handles"] === false && dialogControls()[9].props.checked === false, state["session-drag-handles"]);
state["session-drag-handles"] = true;
let showManagedNode = dialogControls()[10];
check("show managed sessions default off", showManagedNode.kind === "switch" && showManagedNode.props.checked === false, showManagedNode && showManagedNode.props);
showManagedNode.props.onChange({ checked: true });
check("show managed sessions switch writes store", state["show-managed-sessions"] === true && dialogControls()[10].props.checked === true, state["show-managed-sessions"]);
showManagedNode.props.onChange({ checked: false });
state["show-managed-sessions"] = false;

// --- OpenCode action rows inside the plugin -------------------------------------------------
state["projects-collapsed"] = false;
state["expanded-projects"] = [];
state["opencode-actions"] = "off";
tree = render();
check("opencode actions hidden when off", !walk(tree).some((n) => n.kind === "col" && n.props?.key === "opencode-actions"));
state["opencode-actions"] = "below";
tree = render();
let rootColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
let actionColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "opencode-actions");
check("opencode actions below Projects renders after list", !!rootColumn && !!actionColumn && rootColumn.children.map((n) => n.props?.key).join(",") === "header,list,opencode-actions", rootColumn && rootColumn.children.map((n) => n.props?.key));
const actionRows = actionColumn ? actionColumn.children : [];
check(
  "opencode action rows match native labels and icons",
  JSON.stringify(actionRows.map((n) => [n.props?.key, n.props?.label, n.children?.[0]?.name, n.children?.[1]?.content])) ===
    JSON.stringify([
      ["opencode-new-session", "New session", "new-session", "New session"],
      ["opencode-home", "Home", "sessions-stack", "Home"],
      ["opencode-search", "Search sessions", "magnifying-glass", "Search sessions"],
      ["opencode-automations", "Automations", "clock", "Automations"],
    ]),
  actionRows.map((n) => [n.props?.key, n.props?.label, n.children?.[0]?.name, n.children?.[1]?.content]),
);
calls.commandsRun.length = 0;
for (const row of actionRows) row.props.onPress();
check("opencode action rows run host commands", JSON.stringify(calls.commandsRun) === JSON.stringify(["session.new", "home", "sessions", "automations.open"]), calls.commandsRun);
routeKind = "home";
tree = render();
const activeHome = walk(tree).find((n) => n.props?.key === "opencode-home");
const inactiveSearch = walk(tree).find((n) => n.props?.key === "opencode-search");
check("Home action reflects active route", activeHome?.props?.selected === true && inactiveSearch?.props?.selected === false, { home: activeHome?.props?.selected, search: inactiveSearch?.props?.selected });
routeKind = "automations";
tree = render();
check("Automations action reflects active route", walk(tree).find((n) => n.props?.key === "opencode-automations")?.props?.selected === true);
routeKind = "session";
state["opencode-actions"] = "inside";
tree = render();
rootColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
check("opencode actions inside Projects renders between header and list", rootColumn && rootColumn.children.map((n) => n.props?.key).join(",") === "header,opencode-actions,list", rootColumn && rootColumn.children.map((n) => n.props?.key));
state["opencode-actions"] = "above";
tree = render();
rootColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
check("opencode actions above Projects renders before header", rootColumn && rootColumn.children.map((n) => n.props?.key).join(",") === "opencode-actions,header,list", rootColumn && rootColumn.children.map((n) => n.props?.key));
state["projects-collapsed"] = true;
state["opencode-actions"] = "inside";
tree = render();
rootColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
check("opencode actions inside Projects stay under header when collapsed", rootColumn && rootColumn.children.map((n) => n.props?.key).join(",") === "header,opencode-actions", rootColumn && rootColumn.children.map((n) => n.props?.key));
state["opencode-actions"] = "below";
tree = render();
rootColumn = walk(tree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
check("opencode actions stay visible when Projects collapsed", rootColumn && rootColumn.children.map((n) => n.props?.key).join(",") === "header,opencode-actions", rootColumn && rootColumn.children.map((n) => n.props?.key));
state["projects-collapsed"] = false;
state["opencode-actions"] = "off";
render();

// --- Hover-only project pin + custom pinned order --------------------------------------------
tree = render();
{
  const row = projectRowFor(tree, "local::p1");
  const overlay = walk(row).find((n) => n.kind === "row" && n.props && n.props.key === "pin-overlay");
  const pinBtn = overlay && walk(overlay).find((n) => n.kind === "iconButton" && /^pin:/.test(n.props?.key || ""));
  check("project pin overlay hidden until hover", overlay && overlay.props.revealOnHover === true && !!pinBtn, overlay && overlay.props);
}

state["pinned-projects"] = [];
state["sort-mode"] = "name";
state["expanded-projects"] = [];
const p1Context = projectFrame(render(), "local::p1").props.onContextMenu;
const p2Context = projectFrame(render(), "local::p2").props.onContextMenu;
nextPick = "pin"; await fire(p2Context, { x: 120, y: 160 });
nextPick = "pin"; await fire(p1Context, { x: 120, y: 160 });
check("pinned projects keep pin order", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]), state["pinned-projects"]);
tree = render();
check("pinned project order wins over sort", projectNames(tree).join(",") === "beta,alpha", projectNames(tree));
nextPick = null;
await fire(projectFrame(tree, "local::p1").props.onContextMenu, { x: 120, y: 160 });
const pinnedMenu = menuSpec.items.map((i) => [i.title || i.kind, i.enabled]);
check("pinned project menu move entries", JSON.stringify(pinnedMenu.slice(4, 7)) === JSON.stringify([["Unpin project", null], ["Move up", true], ["Move down", false]]), pinnedMenu);
nextPick = "pin-up"; await fire(projectFrame(tree, "local::p1").props.onContextMenu, { x: 120, y: 160 });
check("move pinned project up", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p1", "local::p2"]) && projectNames(render(tree)).join(",") === "alpha,beta", state["pinned-projects"]);
state["pinned-projects"] = [];

// --- Session pin order + move entries ---------------------------------------------------------
state["pinned-sessions"] = ["local::s1", "local::s2"];
state["expanded-projects"] = ["local::p1"];
tree = render();
check("pinned session order wins over status", sessionOrder(tree).join(",") === "session:s1,session:s2", sessionOrder(tree));
// session s2 context menu should include Move up / Move down
const s2Frame = sessionFrame(tree, "s2");
nextPick = null;
await fire(s2Frame.props.onContextMenu, { x: 100, y: 172 });
const s2Titles = menuSpec.items.map((i) => [i.title || i.kind, i.enabled]);
check("pinned session menu move entries", JSON.stringify(s2Titles.slice(4, 8)) === JSON.stringify([["Unpin", null], ["Move up", true], ["Move down", false], ["Mute", null]]), s2Titles);
nextPick = "pin-up"; await fire(s2Frame.props.onContextMenu, { x: 100, y: 172 });
check("move pinned session up", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s2", "local::s1"]) && sessionOrder(render(tree)).join(",") === "session:s2,session:s1", state["pinned-sessions"]);
state["pinned-sessions"] = [];
state["sort-mode"] = "running";


// --- Dedicated Settings page ------------------------------------------------------------------
check("settings page registered", settingsPages.length === 1 && settingsPages[0].id === "project-sidebar" && settingsPages[0].title === "Project sidebar" && settingsPages[0].icon === "sidebar", settingsPages.map((p) => p.id));
const pageNode = settingsPages[0].render(view, {});
const pageLists = walk(pageNode).filter((n) => n.kind === "settingsList");
check("settings page renders Projects, Sessions, Sync, Updates and About lists", pageLists.length === 5 && pageLists[0].props.title === "Projects" && pageLists[1].props.title === "Sessions" && pageLists[2].props.title === "Sync" && pageLists[3].props.title === "Updates" && pageLists[4].props.title === "About" && pageLists[0].rows.length === 7 && pageLists[1].rows.length === 4 && pageLists[2].rows.length === 2 && pageLists.slice(0, 3).every((list) => list.rows.every((row) => row.kind === "settingsRow")) && nodesIn(pageLists[4].rows).some((n) => n.kind === "rich" && n.items.some((i) => i && i.href === "mailto:omidrezakeshtkar@outlook.com")) && nodesIn(pageLists[3].rows).some((n) => n.kind === "text" && n.props?.key === "project-sidebar-page-updates-version" && n.content === "Version 1.5.0"), pageLists.map((list) => [list.props.title, list.rows.length]));
const pageControls = pageLists.flatMap((list) => list.rows.map((row) => row.control)).filter(Boolean);
const pageControlNodes = nodesIn(pageControls);
check("settings page controls mix selects and switches", pageControlNodes.filter((c) => c.kind === "select").length === 6 && pageControlNodes.filter((c) => c.kind === "switch").length === 6 && pageControlNodes.filter((c) => c.kind === "button" && /-custom$/.test(c.props?.key || "")).length === 2, pageControlNodes.map((c) => c.kind));
const pagePlacementSelect = selectIn(pageControls[0]);
check("settings page controls read stores", pagePlacementSelect.props.value === state.placement || pagePlacementSelect.props.value === "header", pagePlacementSelect.props.value);
check("settings page entries indexed", Array.isArray(settingsPages[0].entries) && settingsPages[0].entries.length === 13, settingsPages[0].entries);
await selectIn(pageControls[1]).props.onChange({ value: "12" });
check("settings page control writes store", state["project-limit"] === "12", state["project-limit"]);
state["project-limit"] = "all";

// --- Hover hides the row time while quick actions show ----------------------------------------
state["row-actions"] = ["pin"];
state["hide-action"] = "off";
state["show-time"] = true;
state["expanded-projects"] = ["local::p1"];
state["pinned-sessions"] = ["local::s1"];
tree = render();
{
  const row = sessionRow(tree, "s1");
  const agoText = () => walk(sessionRow(render(), "s1")).find((n) => n.kind === "text" && n.props && n.props.key === "ago");
  const pinIcon = () => walk(sessionRow(render(), "s1")).find((n) => n.kind === "icon" && n.props && n.props.key === "pin");
  check("session row hover handler exists", !!(row && row.props && row.props.onHover), row && row.props);
  check("time visible before hover", agoText() && agoText().props.opacity === 1, agoText() && agoText().props);
  check("static session pin visible before hover", pinIcon() && pinIcon().props.opacity === 1, pinIcon() && pinIcon().props);
  row.props.onHover({ entered: true });
  check("hover hides row time", agoText() && agoText().props.opacity === 0, agoText() && agoText().props);
  check("hover hides static session pin under overlay", pinIcon() && pinIcon().props.opacity === 0, pinIcon() && pinIcon().props);
  sessionRow(render(), "s1").props.onHover({ entered: false });
  check("leaving restores row time", agoText() && agoText().props.opacity === 1, agoText() && agoText().props);
  check("leaving restores static session pin", pinIcon() && pinIcon().props.opacity === 1, pinIcon() && pinIcon().props);
}
state["pinned-sessions"] = [];

// --- Project status dots fade under the hover pin overlay -------------------------------------
{
  const projectRow = () => walk(render()).find((n) => n.kind === "row" && n.props && n.props.key === "project:local::p1");
  const projectDots = () => {
    const row = projectRow();
    return row && walk(row).find((n) => n.kind === "row" && n.props && n.props.key === "dots");
  };
  check("project row hover handler exists", !!(projectRow() && projectRow().props && projectRow().props.onHover), projectRow() && projectRow().props);
  check("project status dots visible before hover", projectDots() && projectDots().props.opacity === 1, projectDots() && projectDots().props);
  projectRow().props.onHover({ entered: true });
  check("project hover hides status dots", projectDots() && projectDots().props.opacity === 0, projectDots() && projectDots().props);
  projectRow().props.onHover({ entered: false });
  check("leaving project restores status dots", projectDots() && projectDots().props.opacity === 1, projectDots() && projectDots().props);
}

// --- Project hover gutter reserves overlay width so long titles truncate ----------------------
{
  state["expanded-projects"] = ["local::p1"];
  state["pinned-projects"] = [];
  state["project-drag-handles"] = true;
  let t = render();
  const p1Row = (treeNow) => walk(treeNow).find((n) => n.kind === "row" && n.props && n.props.key === "project:local::p1");
  const gutter = (treeNow) => walk(treeNow).find((n) => n.kind === "box" && n.props && n.props.key === "hover-gutter");
  check("unhovered project has no hover gutter", !gutter(t), gutter(t) && gutter(t).props);
  p1Row(t).props.onHover({ entered: true });
  t = render();
  check("hovered unpinned project reserves 84pt overlay gutter", !!gutter(t) && gutter(t).props.w === 84 && gutter(t).props.shrink === false, gutter(t) && gutter(t).props);
  state["pinned-projects"] = ["local::p1"];
  t = render();
  check("hovered pinned project reserves 106pt overlay gutter", !!gutter(t) && gutter(t).props.w === 106, gutter(t) && gutter(t).props);
  state["project-drag-handles"] = false;
  t = render();
  check("hover gutter shrinks to 84 when project drag handles hidden", !!gutter(t) && gutter(t).props.w === 84, gutter(t) && gutter(t).props);
  state["project-drag-handles"] = true;
  state["pinned-projects"] = [];
  p1Row(t).props.onHover({ entered: false });
  t = render();
  check("leaving project removes hover gutter", !gutter(t), gutter(t) && gutter(t).props);
}

// --- Active session fill spans full row from before the status dot ----------------------------
{
  routedSession = sessions[0];
  state["expanded-projects"] = ["local::p1"];
  state["pinned-sessions"] = [];
  const t = render();
  const row = sessionRow(t, "s1");
  const main = sessionFrame(t, "s1");
  check("active session fill frame spans full row", row.props.pl === 0 && row.props.pr === 0 && main.props.pl === 8 && main.props.pr === 8 && main.props.grow === 1 && main.props.selected === true, { row: { pl: row.props.pl, pr: row.props.pr }, main: { pl: main.props.pl, pr: main.props.pr, selected: main.props.selected } });
  routedSession = null;
  const plain = sessionFrame(render(), "s1");
  check("inactive session main frame keeps project-icon alignment", plain.props.pl === 8 && plain.props.pr === 8 && plain.props.selected === false, { pl: plain.props.pl, pr: plain.props.pr, selected: plain.props.selected });
}

// --- Drag reorder among pinned projects and sessions ------------------------------------------
{
  const originalMemo = view.Memo;
  let memoCalls = 0;
  view.Memo = (...args) => {
    memoCalls++;
    return originalMemo(...args);
  };
  render();
  view.Memo = originalMemo;
  check("sidebar rebuilds without view.Memo so host drop zones register on every render", memoCalls === 0, memoCalls);
}
state["pinned-projects"] = ["local::p1", "local::p2"];
state["pinned-sessions"] = ["local::s1", "local::s2"];
state["expanded-projects"] = ["local::p1"];
tree = render();
{
  const dropP1 = walk(tree).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p1");
  const dragP1 = walk(tree).find((n) => n.kind === "dragItem" && n.props && n.props.key === "drag-project:local::p1");
  check("pinned project wrapped in drop/drag", !!dropP1 && !!dragP1 && dragP1.props.data === "local::p1" && dragP1.props.group === dropP1.props.group && typeof dropP1.props.onDrop === "function", { drop: !!dropP1, drag: !!dragP1 });
  const projectOverlay = dropP1.children[0].children.find((n) => n.props && n.props.key === "pin-overlay");
  const projectGrip = projectOverlay && projectOverlay.children.find((n) => n.kind === "dragItem" && n.props.key === "drag-project:local::p1");
  const projectNewSession = projectOverlay && projectOverlay.children.find((n) => n.kind === "iconButton" && n.props.key === "new-session:local::p1");
  check("pinned project grip sits in hover pin overlay with spacing", !!projectGrip && projectGrip.children[0].props.key === "grip" && projectGrip.children[0].props.help === "Drag to reorder" && projectOverlay.props.gap === 4 && !!projectNewSession && projectNewSession.props.icon === "new-session", projectOverlay && projectOverlay.props);
  const tabCount = calls.tabOpens.length;
  projectNewSession.props.onPress();
  const openDraft = calls.tabOpens[calls.tabOpens.length - 1];
  check("project new session button opens draft tab", calls.tabOpens.length === tabCount + 1 && openDraft.server === "local" && openDraft.directory === "/w/alpha" && openDraft.focus === true, openDraft);
  // p2 is pinned too, so wrap exists; remove it and confirm only pinned wraps remain
  state["pinned-projects"] = ["local::p1"];
  tree = render();
  check("unpinned project not draggable", !walk(tree).some((n) => n.props && n.props.key === "drag-project:local::p2"), "p2 should have no drag wrapper");
  state["pinned-projects"] = ["local::p1", "local::p2"];
  tree = render();
  const dropOnP1 = walk(tree).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p1");
  dropOnP1.props.onDrop({ data: "local::p2", placement: "before" });
  check("drop reorders pinned projects before", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]) && projectNames(render()).join(",") === "beta,alpha", state["pinned-projects"]);
  const dropOnP2 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p2");
  dropOnP2.props.onDrop({ data: "local::p1", placement: "before" });
  check("drop reorders pinned projects again", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p1", "local::p2"]), state["pinned-projects"]);
  const dropInsideP2 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p2");
  dropInsideP2.props.onDrop({ data: "local::p1", placement: "inside" });
  check("drop inside downward moves pinned project after target", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]) && projectNames(render()).join(",") === "beta,alpha", state["pinned-projects"]);
  dropInsideP2.props.onDrop({ data: "local::p1", placement: "inside" });
  check("drop inside upward moves pinned project before target", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p1", "local::p2"]), state["pinned-projects"]);
  const dropInsideP1 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p1");
  dropInsideP1.props.onDrop({ data: "local::p2", placement: "before" });
  check("explicit before still places source before target", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]), state["pinned-projects"]);
  const dropEdgeP1 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p1");
  dropEdgeP1.props.onDrop({ data: "local::p2", placement: "before" });
  check("near-edge downward project drop passes adjacent target", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p1", "local::p2"]), state["pinned-projects"]);
  const dropEdgeP2 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p2");
  dropEdgeP2.props.onDrop({ data: "local::p1", placement: "before" });
  check("near-edge downward project drop swaps again", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]), state["pinned-projects"]);
  const dropSelfP1 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p2");
  dropSelfP1.props.onDrop({ data: "local::p2", placement: "inside" });
  check("project drop onto itself keeps order", JSON.stringify(state["pinned-projects"]) === JSON.stringify(["local::p2", "local::p1"]), state["pinned-projects"]);

  const dropS2 = walk(tree).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s2");
  const dragS2 = walk(tree).find((n) => n.kind === "dragItem" && n.props && n.props.key === "drag-session:s2");
  check("pinned session wrapped in drop/drag", !!dropS2 && !!dragS2 && dragS2.props.data === "local::s2" && dragS2.props.label === "Second", { drop: !!dropS2, drag: !!dragS2 });
  const sessionRightOverlay = dropS2.children[0].children.find((n) => n.props && n.props.key === "quick");
  const sessionGrip = sessionRightOverlay && sessionRightOverlay.children.find((n) => n.kind === "dragItem" && n.props.key === "drag-session:s2");
  const sessionPin = sessionRightOverlay && sessionRightOverlay.children.find((n) => n.kind === "iconButton" && n.props.key === "quick-pin:s2");
  check("pinned session grip sits beside Pin in right hover overlay", !!sessionGrip && sessionGrip.children[0].props.key === "grip" && sessionGrip.children[0].props.help === "Drag to reorder" && !!sessionPin && sessionRightOverlay.props.gap === 4 && !dropS2.children[0].children.some((n) => n.props && n.props.key === "grip-overlay"), sessionRightOverlay && sessionRightOverlay.props);
  dropS2.props.onDrop({ data: "local::s1", placement: "after" });
  check("drop reorders pinned sessions after", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s2", "local::s1"]) && sessionOrder(render()).join(",") === "session:s2,session:s1", state["pinned-sessions"]);
  state["pinned-sessions"] = ["local::s1", "local::s2"];
  tree = render();
  const dropInsideS2 = walk(tree).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s2");
  dropInsideS2.props.onDrop({ data: "local::s1", placement: "inside" });
  check("drop inside downward moves pinned session after target", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s2", "local::s1"]) && sessionOrder(render()).join(",") === "session:s2,session:s1", state["pinned-sessions"]);
  dropInsideS2.props.onDrop({ data: "local::s1", placement: "inside" });
  check("drop inside upward moves pinned session before target", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s1", "local::s2"]), state["pinned-sessions"]);
  const dropEdgeS2 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s2");
  dropEdgeS2.props.onDrop({ data: "local::s1", placement: "before" });
  check("near-edge downward session drop passes adjacent target", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s2", "local::s1"]), state["pinned-sessions"]);
  state["pinned-sessions"] = ["local::s1", "local::s2"];
  const dropEdgeS1 = walk(render()).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s1");
  dropEdgeS1.props.onDrop({ data: "local::s2", placement: "after" });
  check("near-edge upward session drop passes adjacent target", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s2", "local::s1"]), state["pinned-sessions"]);
  state["pinned-sessions"] = ["local::s1", "local::s2"];
  state["pinned-sessions"] = ["local::s1"];
  tree = render();
  check("unpinned session not draggable", !walk(tree).some((n) => n.props && (n.props.key === "drag-session:s2" || n.props.key === "drop-session:s2")), "s2 should have no drag or drop wrapper");
  state["pinned-sessions"] = ["local::s1", "local::s2"];
  tree = render();
  // cross-project drop ignored
  state["pinned-sessions"] = ["local::s1", "local::s3"];
  tree = render();
  const dropS1 = walk(tree).find((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s1");
  dropS1.props.onDrop({ data: "local::s3", placement: "before" });
  check("cross-project pinned session drop ignored", JSON.stringify(state["pinned-sessions"]) === JSON.stringify(["local::s1", "local::s3"]), state["pinned-sessions"]);
}
state["pinned-projects"] = [];
state["pinned-sessions"] = [];

// --- New-session draft rows under projects ---------------------------------------------------
{
  state["expanded-projects"] = ["local::p1", "local::p2"];
  state["search-project"] = "";
  state["pinned-sessions"] = [];
  state["pinned-projects"] = [];
  draftTabs.length = 0;
  draftTabs.push(
    { id: "draft-1", kind: "draft", title: "New session", server: "local", directory: "/w/alpha/", active: true },
    { id: "draft-other", kind: "draft", title: "Beta draft", server: "local", directory: "/w/beta", active: false },
  );
  let t = render();
  const p1Group = walk(t).find((n) => n.kind === "col" && n.props?.key === "group:local::p1");
  const p2Group = walk(t).find((n) => n.kind === "col" && n.props?.key === "group:local::p2");
  const p1Keys = p1Group ? p1Group.children.map((n) => n.props?.key) : [];
  const p2Keys = p2Group ? p2Group.children.map((n) => n.props?.key) : [];
  const draftRow = walk(t).find((n) => n.kind === "row" && n.props?.key === "draft:draft-1");
  const draftMain = draftRow && walk(draftRow).find((n) => n.kind === "frame" && n.props?.key === "main");
  const draftClose = iconButton(t, "draft-close:draft-1");
  check(
    "draft rows render under their matching project folder",
    p1Keys[0] === "project:local::p1" && p1Keys[1] === "draft:draft-1" && p2Keys[0] === "project:local::p2" && p2Keys[1] === "draft:draft-other",
    { p1Keys, p2Keys },
  );
  check(
    "draft row shows title, Draft marker, focus state and close action",
    !!draftRow &&
      !!draftMain &&
      draftMain.props.label === "New session, draft" &&
      draftMain.props.selected === true &&
      walk(draftRow).some((n) => n.kind === "text" && n.props?.key === "draft" && n.content === "Draft") &&
      !!draftClose &&
      draftClose.props.icon === "close" &&
      draftClose.props.label === "Close new session draft in alpha",
    { main: draftMain && draftMain.props, close: draftClose && draftClose.props },
  );
  draftMain.props.onPress();
  check("clicking a draft row focuses its tab", calls.tabFocus.includes("draft-1"), calls.tabFocus);
  const sessionsBeforeClose = sessions.length;
  draftClose.props.onPress();
  t = render();
  check(
    "closing a draft tab removes the row without creating a session",
    calls.tabCloses.includes("draft-1") &&
      sessions.length === sessionsBeforeClose &&
      !walk(t).some((n) => n.props?.key === "draft:draft-1") &&
      !!walk(t).find((n) => n.props?.key === "draft:draft-other"),
    { closes: calls.tabCloses, order: sessionOrder(t) },
  );
  draftTabs.length = 0;
  calls.tabCloses.length = 0;
  state["expanded-projects"] = ["local::p1"];
  render();
}

// --- Hide drag handles and pinned session section settings ------------------------------------
state["expanded-projects"] = ["local::p1"];
state["pinned-projects"] = ["local::p1"];
state["pinned-sessions"] = ["local::s2"];
state["row-actions"] = ["pin"];
state["hide-action"] = "off";
state["session-limit"] = "4";
state["project-drag-handles"] = false;
state["session-drag-handles"] = false;
tree = render();
check("project drag handle hidden by setting", !walk(tree).some((n) => n.kind === "dragItem" && n.props && n.props.key === "drag-project:local::p1"));
check("session drag handle hidden by setting", !walk(tree).some((n) => n.kind === "dragItem" && n.props && n.props.key === "drag-session:s2"));
check("drop zones stay when drag handles hidden", walk(tree).some((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-project:local::p1") && walk(tree).some((n) => n.kind === "dropZone" && n.props && n.props.key === "drop-session:s2"));
state["project-drag-handles"] = true;
state["session-drag-handles"] = true;
state["pinned-session-section"] = true;
tree = render();
{
  const groupNode = walk(tree).find((n) => n.kind === "col" && n.props && n.props.key === "group:local::p1");
  const sequence = groupNode
    ? groupNode.children
        .map((n) => {
          if (n.kind === "row" && n.props && String(n.props.key || "").startsWith("session-section:")) {
            return walk(n).find((x) => x.kind === "text" && x.props && x.props.key === "label")?.content;
          }
          if (n.kind === "row" && n.props && n.props.key === "session:s1") return "row:s1";
          if (n.kind === "dropZone" && n.props && n.props.key === "drop-session:s2") return "row:s2";
          return null;
        })
        .filter(Boolean)
    : [];
  check("pinned session section headings and order", JSON.stringify(sequence) === JSON.stringify(["Pinned", "row:s2", "Sessions", "row:s1"]), sequence);
  const headingTexts = walk(tree)
    .filter((n) => n.kind === "row" && String(n.props?.key || "").startsWith("session-section:"))
    .map((n) => [walk(n).find((x) => x.kind === "text" && x.props?.key === "label")?.content, walk(n).find((x) => x.kind === "text" && x.props?.key === "count")?.content]);
  check("pinned session section counts", JSON.stringify(headingTexts) === JSON.stringify([["Pinned", "1"], ["Sessions", "1"]]), headingTexts);
  const pinnedHeading = walk(tree).find((n) => n.kind === "row" && n.props?.key === "session-section:pinned:local::p1");
  check(
    "pinned session heading is collapsible without a chevron",
    !!pinnedHeading && pinnedHeading.props.role === "button" && typeof pinnedHeading.props.onPress === "function" && pinnedHeading.props.label === "Pinned, 1, expanded" && !walk(pinnedHeading).some((n) => n.kind === "icon"),
    pinnedHeading && pinnedHeading.props,
  );
  pinnedHeading.props.onPress();
  tree = render();
  const collapsedPinned = walk(tree).find((n) => n.kind === "row" && n.props?.key === "session-section:pinned:local::p1");
  check(
    "collapsing the pinned session heading hides only pinned rows",
    (state["collapsed-sections"] || []).includes("sessions:local::p1:pinned") && collapsedPinned?.props?.label === "Pinned, 1, collapsed" && !sessionRow(tree, "s2") && !!sessionRow(tree, "s1"),
    { collapsed: state["collapsed-sections"], label: collapsedPinned?.props?.label, order: sessionOrder(tree) },
  );
  collapsedPinned.props.onPress();
  tree = render();
  check("expanding the pinned session heading restores rows", !(state["collapsed-sections"] || []).includes("sessions:local::p1:pinned") && !!sessionRow(tree, "s2") && !!sessionRow(tree, "s1"), state["collapsed-sections"]);
}
state["pinned-session-section"] = false;
tree = render();
check("pinned sessions flat when section setting off", !walk(tree).some((n) => n.kind === "row" && String(n.props?.key || "").startsWith("session-section:")) && sessionOrder(tree).join(",") === "session:s2,session:s1", sessionOrder(tree));
state["project-drag-handles"] = true;
state["session-drag-handles"] = true;
state["pinned-session-section"] = false;
state["pinned-projects"] = [];
state["pinned-sessions"] = [];

// --- Finished-unread tracking, status colors, project indicators, and style setting --------
state["expanded-projects"] = ["local::p1"];
state["pinned-projects"] = [];
state["pinned-sessions"] = [];
state["muted-sessions"] = [];
state["sort-mode"] = "running";
state["group-by"] = "none";
state["project-limit"] = "all";
state["session-limit"] = "4";
state["row-actions"] = ["pin"];
state["hide-action"] = "off";
state["show-time"] = true;
state["pinned-session-section"] = false;
state["pinned-project-section"] = false;
state["project-status-style"] = "detailed";
routedSession = null;
tree = render();
{
  const projectMain = projectFrame(tree, "local::p1");
  check("no finished status before transition", !walk(projectMain).some((n) => n.kind === "row" && n.props?.key === "finished-status") && sessionFrame(tree, "s2") !== undefined);
  sessions[1].status = "idle";
  tree = render();
  const main = projectFrame(tree, "local::p1");
  const finishedGroup = walk(main).find((n) => n.kind === "row" && n.props?.key === "finished-status");
  const children = main.children || [];
  const statusIndex = children.findIndex((n) => n.props?.key === "finished-status");
  const nameIndex = children.findIndex((n) => n.kind === "text" && n.props?.key === "name");
  check("finished status group appears before project name", statusIndex >= 0 && nameIndex >= 0 && statusIndex < nameIndex, { statusIndex, nameIndex, keys: children.map((n) => n.props?.key) });
  check("normal finish shows finished and unread dots", !!finishedGroup && JSON.stringify(finishedGroup.children.map((n) => [n.props.key, n.props.fill])) === JSON.stringify([["finished", "status-success"], ["unread", "accent"]]), finishedGroup && finishedGroup.children.map((n) => [n.props.key, n.props.fill]));
  const s2Main = sessionFrame(tree, "s2");
  const s2Dot = s2Main && walk(s2Main).find((n) => n.kind === "box" && n.props?.key === "dot");
  check("finished session uses distinct success dot", !!s2Dot && s2Dot.props.fill === "status-success", s2Dot && s2Dot.props);
  check("finished session label says finished", /finished/.test(s2Main.props.label || ""), s2Main.props.label);

  routedSession = sessions[1];
  tree = render();
  check("routed finished session clears project indicator", !walk(projectFrame(tree, "local::p1")).some((n) => n.kind === "row" && n.props?.key === "finished-status"));
  check("routed finished session returns idle dot", walk(sessionFrame(tree, "s2")).find((n) => n.kind === "box" && n.props?.key === "dot").props.fill === "border-strong", walk(sessionFrame(tree, "s2")).find((n) => n.kind === "box" && n.props?.key === "dot").props);
  routedSession = null;
  tree = render();

  sessions[1].status = "busy";
  tree = render();
  sessions[1].status = "error";
  tree = render();
  const errorGroup = walk(projectFrame(tree, "local::p1")).find((n) => n.kind === "row" && n.props?.key === "finished-status");
  check("finished error shows three dots including danger error", !!errorGroup && JSON.stringify(errorGroup.children.map((n) => [n.props.key, n.props.fill])) === JSON.stringify([["finished", "status-success"], ["unread", "accent"], ["finished-error", "status-danger"]]), errorGroup && errorGroup.children.map((n) => [n.props.key, n.props.fill]));
  check("finished error suppresses duplicate trailing error dot", !walk(projectFrame(tree, "local::p1")).some((n) => n.kind === "row" && n.props?.key === "dots"));
  check("finished error session dot uses danger", walk(sessionFrame(tree, "s2")).find((n) => n.kind === "box" && n.props?.key === "dot").props.fill === "status-danger", walk(sessionFrame(tree, "s2")).find((n) => n.kind === "box" && n.props?.key === "dot").props);

  state["project-status-style"] = "compact";
  tree = render();
  const compactGroup = walk(projectFrame(tree, "local::p1")).find((n) => n.kind === "row" && n.props?.key === "finished-status");
  check("compact project status style shows one dot", !!compactGroup && JSON.stringify(compactGroup.children.map((n) => [n.props.key, n.props.fill])) === JSON.stringify([["finished-error", "status-danger"]]), compactGroup && compactGroup.children.map((n) => [n.props.key, n.props.fill]));
  state["project-status-style"] = "off";
  tree = render();
  check("off project status style hides finished indicators", !walk(projectFrame(tree, "local::p1")).some((n) => n.kind === "row" && n.props?.key === "finished-status"));
  const offDots = walk(projectFrame(tree, "local::p1")).find((n) => n.kind === "row" && n.props?.key === "dots");
  check("off project status style keeps trailing error dot", !!offDots && offDots.children.some((n) => n.props?.key === "error" && n.props?.fill === "status-danger"), offDots && offDots.children.map((n) => [n.props?.key, n.props?.fill]));
  state["project-status-style"] = "detailed";

  sessions[1].status = "busy";
  tree = render();
  sessions[1].status = "idle";
  tree = render();
  check("normal finish returns before open click", walk(projectFrame(tree, "local::p1")).some((n) => n.kind === "row" && n.props?.key === "finished-status"));
  sessionFrame(tree, "s2").props.onPress();
  tree = render();
  check("opening finished session clears project indicator", !walk(projectFrame(tree, "local::p1")).some((n) => n.kind === "row" && n.props?.key === "finished-status"));
}
sessions[1].status = "busy";
routedSession = null;
state["expanded-projects"] = [];
state["project-status-style"] = "detailed";
render();

// --- Pinned projects section ------------------------------------------------------------------
state["pinned-projects"] = ["local::p2"];
state["sort-mode"] = "name";
state["group-by"] = "none";
state["project-limit"] = "all";
state["pinned-project-section"] = true;
state["expanded-projects"] = [];
tree = render();
{
  const projectList = walk(tree).find((n) => n.kind === "col" && n.props && n.props.key === "list");
  const rootSection = walk(tree).find((n) => n.kind === "col" && n.props && n.props.key === "project-sidebar");
  check("projects section scrolls globally by default", !!projectList && rootSection?.props?.scrollY === true && rootSection.props.maxH === 380 && rootSection.props.shrink === true && rootSection.props.minH === 0 && rootSection.props.stickBottom === false && projectList.props.scrollY === undefined && projectList.props.maxH === undefined, { root: rootSection && rootSection.props, list: projectList && projectList.props });
  parentBounds = { x: 0, y: 0, width: 2800, height: 1800, scale: 2 };
  const scaledRoot = walk(render()).find((n) => n.kind === "col" && n.props && n.props.key === "project-sidebar");
  check("projects scroll converts physical ParentBounds by DPI scale", scaledRoot?.props?.scrollY === true && scaledRoot.props.maxH === 660, scaledRoot && scaledRoot.props);
  parentBounds = { x: 0, y: 0, width: 1400, height: 900, scale: 1 };
  const scaleOneRoot = walk(render()).find((n) => n.kind === "col" && n.props && n.props.key === "project-sidebar");
  check("projects scroll handles a 1x window bounds", scaleOneRoot?.props?.maxH === 660, scaleOneRoot && scaleOneRoot.props);
  parentBounds = null;
  state["project-scroll"] = "list";
  const listModeTree = render();
  const listModeRoot = walk(listModeTree).find((n) => n.kind === "col" && n.props && n.props.key === "project-sidebar");
  const listModeBox = walk(listModeTree).find((n) => n.kind === "col" && n.props && n.props.key === "list");
  check("list-only mode keeps the fixed header scroll box", listModeRoot?.props?.scrollY === undefined && listModeRoot?.props?.maxH === undefined && listModeBox?.props?.scrollY === true && listModeBox?.props?.maxH === 360, { root: listModeRoot && listModeRoot.props, list: listModeBox && listModeBox.props });
  state["project-scroll"] = "full";
  const fullModeTree = render();
  const fullModeRoot = walk(fullModeTree).find((n) => n.kind === "col" && n.props && n.props.key === "project-sidebar");
  const fullModeBox = walk(fullModeTree).find((n) => n.kind === "col" && n.props && n.props.key === "list");
  check("full-height mode renders without a scroll container", fullModeRoot?.props?.scrollY === undefined && fullModeRoot?.props?.maxH === undefined && fullModeBox?.props?.scrollY === undefined && fullModeBox?.props?.maxH === undefined, { root: fullModeRoot && fullModeRoot.props, list: fullModeBox && fullModeBox.props });
  delete state["project-scroll"];
  const sequence = projectList
    ? projectList.children
        .map((n) => {
          if (n.kind === "row" && n.props && String(n.props.key || "").startsWith("project-section:")) {
            return walk(n).find((x) => x.kind === "text" && x.props && x.props.key === "label")?.content;
          }
          if (n.kind === "col" && n.props && String(n.props.key || "").startsWith("group:")) {
            return "row:" + (walk(n).find((x) => x.kind === "text" && x.props && x.props.key === "name")?.content || "");
          }
          return null;
        })
        .filter(Boolean)
    : [];
  check("pinned projects section headings and order", JSON.stringify(sequence) === JSON.stringify(["Pinned", "row:beta", "Projects", "row:alpha"]), sequence);
  const headingTexts = walk(tree)
    .filter((n) => n.kind === "row" && String(n.props?.key || "").startsWith("project-section:"))
    .map((n) => [walk(n).find((x) => x.kind === "text" && x.props?.key === "label")?.content, walk(n).find((x) => x.kind === "text" && x.props?.key === "count")?.content]);
  check("pinned projects section counts", JSON.stringify(headingTexts) === JSON.stringify([["Pinned", "1"], ["Projects", "1"]]), headingTexts);
  const pinnedProjectsHeading = walk(tree).find((n) => n.kind === "row" && n.props?.key === "project-section:pinned");
  check(
    "pinned projects heading is collapsible without a chevron",
    !!pinnedProjectsHeading && pinnedProjectsHeading.props.role === "button" && pinnedProjectsHeading.props.label === "Pinned, 1, expanded" && !walk(pinnedProjectsHeading).some((n) => n.kind === "icon"),
    pinnedProjectsHeading && pinnedProjectsHeading.props,
  );
  pinnedProjectsHeading.props.onPress();
  tree = render();
  check(
    "collapsing the pinned projects heading hides pinned rows",
    (state["collapsed-sections"] || []).includes("projects:pinned") && projectNames(tree).join(",") === "alpha" && walk(tree).some((n) => n.props?.key === "project-section:pinned" && n.props?.label === "Pinned, 1, collapsed"),
    { collapsed: state["collapsed-sections"], projects: projectNames(tree) },
  );
  const otherProjectsHeading = walk(tree).find((n) => n.kind === "row" && n.props?.key === "project-section:projects");
  otherProjectsHeading.props.onPress();
  tree = render();
  check(
    "collapsing the projects heading hides the remaining rows but keeps both headers",
    (state["collapsed-sections"] || []).includes("projects:other") && projectNames(tree).length === 0 && walk(tree).some((n) => n.props?.key === "project-section:pinned") && walk(tree).some((n) => n.props?.key === "project-section:projects" && n.props?.label === "Projects, 1, collapsed"),
    { collapsed: state["collapsed-sections"], projects: projectNames(tree) },
  );
  walk(tree).find((n) => n.props?.key === "project-section:pinned").props.onPress();
  walk(tree).find((n) => n.props?.key === "project-section:projects").props.onPress();
  state["collapsed-sections"] = [];
  tree = render();
  check("expanding project section headings restores rows", projectNames(tree).join(",") === "beta,alpha", projectNames(tree));
}
state["pinned-project-section"] = false;
tree = render();
check("pinned projects flat when section setting off", !walk(tree).some((n) => n.kind === "row" && String(n.props?.key || "").startsWith("project-section:")) && projectNames(tree).join(",") === "beta,alpha", projectNames(tree));
state["pinned-projects"] = [];
state["pinned-project-section"] = false;
state["sort-mode"] = "running";

state["expanded-projects"] = ["local::p1"];
state["pinned-sessions"] = ["local::s1"]; state["muted-sessions"] = ["local::s1"];
nextConfirm = true; nextPick = "delete"; await fire(sessionHandler, { x: 100, y: 150 });
const delReq = calls.requests[calls.requests.length - 1];
check("delete confirm dialog", calls.confirm && calls.confirm.title === "Delete session" && calls.confirm.destructive === true, calls.confirm);
check("delete DELETE", delReq.method === "DELETE" && delReq.path === "/api/session/s1", delReq);
check("delete closes tab", JSON.stringify(calls.tabCloses) === JSON.stringify(["tab1"]), calls.tabCloses);
check("delete clears prefs", !(state["pinned-sessions"] || []).includes("local::s1") && !(state["muted-sessions"] || []).includes("local::s1"), { p: state["pinned-sessions"], m: state["muted-sessions"] });

// --- Per-project session search including older and archived sessions -------------------------
{
  state["expanded-projects"] = [];
  state["pinned-projects"] = [];
  state["pinned-sessions"] = [];
  state["muted-sessions"] = [];
  state["hidden-sessions"] = {};
  state["row-actions"] = ["pin"];
  state["hide-action"] = "off";
  setSearchText("");
  let searchTree = render();
  const searchBtn = iconButton(searchTree, "search-project:local::p1");
  check(
    "project hover overlay has a session search button",
    !!searchBtn && searchBtn.props.icon === "magnifying-glass" && searchBtn.props.label === "Search sessions in alpha",
    searchBtn && searchBtn.props,
  );
  nextRequestJson = {
    ok: true,
    status: 200,
    json: {
      data: [
        { id: "old1", projectID: "p1", title: "Old archived task", time: { created: 10, updated: 20, archived: 30 }, location: { directory: "/w/alpha" } },
        { id: "mem-old", projectID: "p1", title: "Memory maintenance", time: { created: 5, updated: 6, archived: 7 }, location: { directory: "/w/alpha" }, metadata: { homeMemoryMaintenance: true } },
      ],
      cursor: { next: "next-page" },
    },
  };
  searchBtn.props.onPress();
  await wait();
  await wait();
  const searchReq = calls.requests[calls.requests.length - 1];
  check(
    "project search requests all root sessions for the project folder",
    searchReq.method === "GET" &&
      searchReq.path === "/api/session?parentID=null&order=desc&limit=100&directory=%2Fw%2Falpha" &&
      searchReq.options.server === "local",
    searchReq,
  );
  searchTree = render();
  const searchField = walk(searchTree).find((n) => n.kind === "field" && n.props?.key === "project-search-field:local::p1");
  check(
    "project search mode expands the project and renders its search field",
    !!searchField && searchField.props.editor === searchEditor && searchField.props.icon === "magnifying-glass" && state["search-project"] === "local::p1" && (state["expanded-projects"] || []).includes("local::p1"),
    { field: searchField && searchField.props, store: state["search-project"], expanded: state["expanded-projects"] },
  );
  const oldRow = sessionRow(searchTree, "old1");
  const oldMain = sessionFrame(searchTree, "old1");
  check(
    "project search lists older archived sessions with an Archived marker",
    !!oldRow && !!oldMain && walk(oldMain).some((n) => n.kind === "text" && n.props?.key === "archived" && n.content === "Archived") && typeof oldMain.props.onPress === "function",
    oldMain && oldMain.props,
  );
  check(
    "project search combines local and older sessions without duplicates",
    !!sessionRow(searchTree, "s1") && !!sessionRow(searchTree, "s2") && !!sessionRow(searchTree, "old1") && !sessionRow(searchTree, "mem-old"),
    sessionOrder(searchTree),
  );
  const statusRow = walk(searchTree).find((n) => n.kind === "row" && n.props?.key === "project-search-status:local::p1");
  check(
    "project search shows a result count and hides managed sessions by default",
    !!statusRow && walk(statusRow).some((n) => n.kind === "text" && n.content === "3 sessions found"),
    statusRow && walk(statusRow).map((n) => n.content),
  );
  state["show-managed-sessions"] = true;
  searchTree = render();
  check(
    "project search reveals managed sessions when the setting is enabled",
    !!sessionRow(searchTree, "mem-old") && !!sessionRow(searchTree, "old1"),
    sessionOrder(searchTree),
  );
  state["show-managed-sessions"] = false;
  searchTree = render();
  oldMain.props.onPress();
  const oldOpen = calls.tabOpens[calls.tabOpens.length - 1];
  check(
    "older session result opens in a tab",
    oldOpen && oldOpen.sessionId === "old1" && oldOpen.server === "local" && oldOpen.focus === true,
    oldOpen,
  );

  const oldPage = [
    { id: "old1", projectID: "p1", title: "Old archived task", time: { created: 10, updated: 20, archived: 30 }, location: { directory: "/w/alpha" } },
  ];
  for (let i = 1; i < 100; i++) {
    oldPage.push({ id: "old-filler-" + i, projectID: "p1", title: "Old filler " + i, time: { created: i, updated: i }, location: { directory: "/w/alpha" } });
  }
  nextRequestJson = {
    ok: true,
    status: 200,
    json: { data: oldPage, cursor: { next: "next-page" } },
  };
  setSearchText("old");
  await wait();
  await wait();
  const queryReq = calls.requests[calls.requests.length - 1];
  check(
    "project search sends the title query to the server",
    queryReq.path === "/api/session?parentID=null&order=desc&limit=100&directory=%2Fw%2Falpha&search=old",
    queryReq,
  );
  searchTree = render();
  check(
    "project search filters local rows and shows matching older sessions",
    !sessionRow(searchTree, "s1") && !sessionRow(searchTree, "s2") && !!sessionRow(searchTree, "old1"),
    sessionOrder(searchTree),
  );
  const loadMore = walk(searchTree).find((n) => n.kind === "row" && n.props?.key === "project-search-more:local::p1");
  check("project search shows load more when the server has more pages", !!loadMore && loadMore.props.role === "button", loadMore && loadMore.props);
  const oldPage2 = [
    { id: "old2", projectID: "p1", title: "Even older task", time: { created: 1, updated: 5 }, location: { directory: "/w/alpha" } },
  ];
  for (let i = 1; i < 100; i++) {
    oldPage2.push({ id: "old2-filler-" + i, projectID: "p1", title: "Filler two " + i, time: { created: i, updated: i }, location: { directory: "/w/alpha" } });
  }
  nextRequestJson = {
    ok: true,
    status: 200,
    json: { data: oldPage2, cursor: { next: "next-page-2" } },
  };
  loadMore.props.onPress();
  await wait();
  await wait();
  const moreReq = calls.requests[calls.requests.length - 1];
  check(
    "project search load more passes the pagination cursor",
    moreReq.path.includes("cursor=next-page") && moreReq.path.includes("search=old"),
    moreReq,
  );
  searchTree = render();
  check(
    "project search appends the next page of older sessions",
    !!sessionRow(searchTree, "old1") && !!sessionRow(searchTree, "old2") && !!walk(searchTree).some((n) => n.props?.key === "project-search-more:local::p1"),
    sessionOrder(searchTree),
  );
  const scrollRoot = walk(searchTree).find((n) => n.kind === "col" && n.props?.key === "project-sidebar");
  const beforeScrollRequests = calls.requests.length;
  scrollRoot.props.onScroll({ fy: 0.2 });
  await wait();
  await wait();
  check("project search ignores scroll away from the bottom", calls.requests.length === beforeScrollRequests, calls.requests.length);
  nextRequestJson = {
    ok: true,
    status: 200,
    json: {
      data: [{ id: "old3", projectID: "p1", title: "Oldest task", time: { created: 1, updated: 2 }, location: { directory: "/w/alpha" } }],
      cursor: {},
    },
  };
  scrollRoot.props.onScroll({ fy: 0.95 });
  await wait();
  await wait();
  const scrollReq = calls.requests[calls.requests.length - 1];
  check(
    "project search infinite-scrolls the next page near the bottom",
    typeof scrollRoot.props.onScroll === "function" && scrollReq.path.includes("cursor=next-page-2") && scrollReq.path.includes("search=old"),
    scrollReq,
  );
  searchTree = render();
  check(
    "project search scroll load appends older rows and hides load more",
    !!sessionRow(searchTree, "old3") && !walk(searchTree).some((n) => n.props?.key === "project-search-more:local::p1"),
    sessionOrder(searchTree),
  );

  const archivedMain = sessionFrame(searchTree, "old1");
  const quickRestore = iconButton(searchTree, "quick-restore:old1");
  check(
    "archived search row has a hover restore action",
    !!quickRestore && quickRestore.props.icon === "arrow-undo-down" && quickRestore.props.help === "Restore from archive" && quickRestore.props.label === "Restore Old archived task from archive",
    quickRestore && quickRestore.props,
  );
  nextPick = null; await fire(archivedMain.props.onContextMenu, { x: 100, y: 150 });
  check(
    "archived search row menu offers restore from archive",
    menuSpec.items.some((i) => i.id === "restore" && i.title === "Restore from archive") && !menuSpec.items.some((i) => i.id === "archive"),
    menuSpec.items,
  );
  nextPick = "restore"; await fire(archivedMain.props.onContextMenu, { x: 100, y: 150 });
  const restoreReq = calls.requests[calls.requests.length - 1];
  check(
    "restore PATCH clears archived flag",
    restoreReq.method === "PATCH" && restoreReq.path === "/api/session/old1" && JSON.stringify(restoreReq.body) === JSON.stringify({ archived: false }) && restoreReq.options.server === "local",
    restoreReq,
  );
  searchTree = render();
  check(
    "restored search row clears the archived marker and restore action",
    !!sessionRow(searchTree, "old1") &&
      !walk(sessionFrame(searchTree, "old1")).some((n) => n.kind === "text" && n.props?.key === "archived") &&
      !iconButton(searchTree, "quick-restore:old1"),
    sessionOrder(searchTree),
  );
  nextRequestJson = { ok: false, status: 500, error: "boom" };
  setSearchText("zzz");
  await wait();
  await wait();
  searchTree = render();
  const errorRow = walk(searchTree).find((n) => n.kind === "row" && n.props?.key === "project-search-status:local::p1");
  check(
    "project search reports older-session server failures",
    !!errorRow && walk(errorRow).some((n) => n.kind === "text" && String(n.content).includes("Older sessions unavailable: boom")),
    errorRow && walk(errorRow).map((n) => n.content),
  );

  const closeSearch = iconButton(searchTree, "project-search-close:local::p1");
  closeSearch.props.onPress();
  searchTree = render();
  check(
    "closing project search restores the normal session list",
    state["search-project"] === "" && !walk(searchTree).some((n) => n.props?.key === "project-search-field:local::p1") && !!sessionRow(searchTree, "s1"),
    { store: state["search-project"], order: sessionOrder(searchTree) },
  );

  nextRequestJson = { ok: true, status: 200, json: { data: [], cursor: {} } };
  nextPick = "search";
  await fire(projectFrame(render(), "local::p1").props.onContextMenu, { x: 120, y: 160 });
  await wait();
  check(
    "project context menu opens session search",
    state["search-project"] === "local::p1" && (state["expanded-projects"] || []).includes("local::p1"),
    { store: state["search-project"], expanded: state["expanded-projects"] },
  );
  for (const cb of editorKeys.slice()) cb("Escape");
  check("Escape closes project search", state["search-project"] === "", state["search-project"]);
  nextRequestJson = null;
  await wait();
  render();
}

// --- Managed OpenCode sessions are hidden by default and toggleable ---------------------------
{
  sessions.push(
    { id: "mem1", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "Memory maintenance", status: "idle", updated: 900, messagesVersion: 0 },
    { id: "flow1", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "flow: nightly build", status: "idle", updated: 901, messagesVersion: 0 },
    { id: "managed-only", serverId: "local", projectId: "p9", directory: "/w/managed", title: "Memory maintenance", status: "idle", updated: 902, messagesVersion: 0 },
  );
  state["search-project"] = "";
  state["expanded-projects"] = ["local::p1"];
  state["pinned-projects"] = [];
  state["show-managed-sessions"] = false;
  let t = render();
  check(
    "managed sessions and managed-only projects are hidden by default",
    !sessionRow(t, "mem1") && !sessionRow(t, "flow1") && !!sessionRow(t, "s1") && !projectNames(t).includes("managed"),
    { order: sessionOrder(t), projects: projectNames(t) },
  );
  state["show-managed-sessions"] = true;
  t = render();
  check(
    "show managed sessions setting reveals Memory maintenance, flow sessions, and their project",
    !!sessionRow(t, "mem1") && !!sessionRow(t, "flow1") && projectNames(t).includes("managed"),
    { order: sessionOrder(t), projects: projectNames(t) },
  );
  sessions.pop();
  sessions.pop();
  sessions.pop();
  state["show-managed-sessions"] = false;
  state["expanded-projects"] = [];
  render();
}

// --- Merged project alias state, Web-safe optional services, and updater guard ----------------
{
  sessions.push({ id: "dup1", serverId: "local", projectId: "p1b", directory: "/w/alpha", title: "Duplicate project session", status: "idle", updated: 5, messagesVersion: 0 });
  state["search-project"] = "";
  state["expanded-projects"] = ["local::p1b"];
  state["pinned-projects"] = ["local::p1b"];
  state["show-all-projects"] = [];
  const t = render();
  const alphaCount = projectNames(t).filter((name) => name === "alpha").length;
  const dupRow = sessionRow(t, "dup1");
  const mergedPin = iconButton(t, "pin:local::p1");
  check(
    "merged duplicate projects render once and honor alias expand/pin state",
    alphaCount === 1 && !!dupRow && mergedPin?.props?.pressed === true,
    { names: projectNames(t), dup: !!dupRow, pin: mergedPin && mergedPin.props },
  );
  mergedPin.props.onPress();
  check(
    "toggling a merged project pin clears the legacy alias",
    !(state["pinned-projects"] || []).includes("local::p1b") && !(state["pinned-projects"] || []).includes("local::p1"),
    state["pinned-projects"],
  );
  sessions.pop();
  state["expanded-projects"] = [];
  state["pinned-projects"] = [];
  state["show-all-projects"] = [];
  render();

  const { optionalService } = await import("../src/state.ts");
  const { createUpdater } = await import("../src/update.ts");
  const webCtx = {
    GetService(name) {
      if (name === "Process") throw new Error("there is no service Process");
      return { name };
    },
  };
  check(
    "optional service lookup tolerates missing desktop-only services",
    optionalService(webCtx, "Process") === null && optionalService(webCtx, "Http")?.name === "Http",
    optionalService(webCtx, "Process"),
  );
  let updateState = {};
  let updateActivity = { phase: "idle" };
  const updateToasts = [];
  const webUpdater = createUpdater({
    http: {
      FetchAsync: async (request) =>
        request.responseType === "bytes"
          ? { ok: true, status: 200, bytes: new Uint8Array([1, 2, 3]) }
          : { ok: true, status: 200, json: { sha: "a".repeat(40), commit: { message: "msg", committer: { date: "now" } } } },
    },
    process: null,
    app: { TempDir: () => "/tmp", WriteDataFileAsync: async () => ({ ok: true }) },
    toast: { Success: () => {}, Error: (...args) => updateToasts.push(args) },
    state: { Get: () => updateState, Set: (next) => { updateState = next; } },
    activity: { Get: () => updateActivity, Set: (next) => { updateActivity = next; } },
    platform: "web",
  });
  const webUpdated = await webUpdater.update();
  check(
    "updater disables desktop-only install when Process is unavailable",
    webUpdater.canInstall() === false &&
      webUpdated === false &&
      String(updateActivity.message || "").includes("OpenCode Desktop") &&
      updateToasts.length === 1,
    { canInstall: webUpdater.canInstall(), webUpdated, activity: updateActivity, updateToasts },
  );
}

// --- Native commands, session.row menu contributions, and 1.21 compatibility -------------------
{
  const toggleCmd = commands.find((c) => c.id === "toggle-projects");
  const settingsCmd = commands.find((c) => c.id === "open-settings");
  check(
    "registers Project sidebar palette commands with keybinds",
    commands.length === 2 &&
      !!toggleCmd &&
      toggleCmd.group === "Project sidebar" &&
      toggleCmd.section === "navigation" &&
      toggleCmd.bind === "mod+alt+shift+p" &&
      !!settingsCmd &&
      settingsCmd.bind === "mod+alt+shift+s",
    commands,
  );
  state["projects-collapsed"] = false;
  toggleCmd.run();
  const collapsedByCommand = state["projects-collapsed"] === true;
  toggleCmd.run();
  check("toggle command collapses and expands Projects", collapsedByCommand && state["projects-collapsed"] === false, state["projects-collapsed"]);
  const dialogCount = calls.dialogs.length;
  settingsCmd.run();
  check("settings command opens the Project sidebar settings dialog", calls.dialogs.length === dialogCount + 1 && calls.dialogs[calls.dialogs.length - 1] === "settings", calls.dialogs);

  const menuById = (id) => pluginMenus.find((m) => m.id === id);
  const pinItem = menuById("native-pin-session");
  const unpinItem = menuById("native-unpin-session");
  const muteItem = menuById("native-mute-session");
  const unmuteItem = menuById("native-unmute-session");
  check(
    "registers four session.row menu items on contract 1.22",
    pluginMenus.length === 4 && pluginMenus.every((m) => m.menu === "session.row") && !!pinItem && !!unpinItem && !!muteItem && !!unmuteItem,
    pluginMenus.map((m) => [m.id, m.menu]),
  );
  state["pinned-sessions"] = [];
  state["muted-sessions"] = [];
  check(
    "native pin item is shown only for unpinned existing sessions",
    pinItem.when("s1") === true && unpinItem.when("s1") === false && pinItem.when("missing") === false && pinItem.when("s1") === true,
    { pin: pinItem.when("s1"), unpin: unpinItem.when("s1"), missing: pinItem.when("missing") },
  );
  pinItem.run("s1");
  const pinnedByMenu = (state["pinned-sessions"] || []).includes("local::s1");
  const afterPin = { pin: pinItem.when("s1"), unpin: unpinItem.when("s1") };
  unpinItem.run("s1");
  check(
    "native pin/unpin menu items update pinned-sessions",
    pinnedByMenu && afterPin.pin === false && afterPin.unpin === true && !(state["pinned-sessions"] || []).includes("local::s1"),
    { pinnedByMenu, afterPin, pinned: state["pinned-sessions"] },
  );
  muteItem.run("s1");
  const mutedByMenu = (state["muted-sessions"] || []).includes("local::s1");
  const afterMute = { mute: muteItem.when("s1"), unmute: unmuteItem.when("s1") };
  unmuteItem.run("s1");
  check(
    "native mute/unmute menu items update muted-sessions",
    mutedByMenu && afterMute.mute === false && afterMute.unmute === true && !(state["muted-sessions"] || []).includes("local::s1"),
    { mutedByMenu, afterMute, muted: state["muted-sessions"] },
  );

  const legacy = await import("../src/contributions.ts");
  check(
    "host contract helper compares major/minor contracts",
    legacy.hostContractAtLeast("1.22", 1, 22) === true &&
      legacy.hostContractAtLeast("1.21", 1, 22) === false &&
      legacy.hostContractAtLeast("1.23", 1, 22) === true &&
      legacy.hostContractAtLeast("2.0", 1, 22) === true &&
      legacy.hostContractAtLeast("", 1, 22) === false,
  );
  const legacyCommands = [];
  let toggledLegacy = 0;
  const legacyActions = {
    toggleProjectsCollapsed() { toggledLegacy++; },
    openSettingsDialog() {},
  };
  const legacyCtx = {
    AddCommand(spec) { legacyCommands.push(spec); return { Withdraw() {}, Refresh() {} }; },
  };
  let legacyThrew = false;
  try {
    legacy.registerContributions(legacyCtx, "1.21", legacyActions);
  } catch (error) {
    legacyThrew = true;
  }
  legacyCommands.find((c) => c.id === "toggle-projects").run();
  check(
    "contract 1.21 host registers commands and skips session.row menu safely",
    !legacyThrew && legacyCommands.length === 2 && toggledLegacy === 1,
    { legacyThrew, count: legacyCommands.length, toggledLegacy },
  );
}

// --- Multi-server projects render under collapsible server sections ---------------------------
{
  const resetListState = () => {
    state["sort-mode"] = "running";
    state["group-by"] = "none";
    state["project-limit"] = "all";
    state["project-list-show-all"] = false;
    state["pinned-project-section"] = false;
    state["expanded-projects"] = [];
    state["pinned-projects"] = [];
    state["pinned-sessions"] = [];
    state["muted-sessions"] = [];
    state["hidden-sessions"] = {};
    state["archived-sessions"] = [];
    state["collapsed-sections"] = [];
    state["show-managed-sessions"] = false;
    state["show-all-projects"] = [];
    state["row-actions"] = ["pin"];
    state["session-limit"] = "3";
    state["show-time"] = true;
  };
  resetListState();
  const localInfo = { key: "local", name: "This Computer", state: "ready", isLocal: true, current: true };
  const remoteInfo = { key: "remote", name: "Server B", label: "SSH", state: "ready", isLocal: false, current: false };
  serverInfos = [localInfo, remoteInfo];
  sessions.push({ id: "rs1", serverId: "remote", projectId: "rp1", directory: "/w/remote-app", title: "Remote task", status: "idle", updated: 800, messagesVersion: 0 });
  let t = render();
  const serverHeadingKeys = (tree) =>
    walk(tree)
      .filter((n) => typeof n.props?.key === "string" && n.props.key.startsWith("server-section:"))
      .map((n) => n.props.key);
  const localHeading = walk(t).find((n) => n.props?.key === "server-section:local");
  const remoteHeading = walk(t).find((n) => n.props?.key === "server-section:remote");
  check(
    "multi-server projects render under named server headings in host order",
    JSON.stringify(serverHeadingKeys(t)) === JSON.stringify(["server-section:local", "server-section:remote"]) &&
      localHeading?.props?.label === "This Computer, 2 projects, expanded" &&
      remoteHeading?.props?.label === "Server B SSH, 1 project, expanded" &&
      walk(remoteHeading).some((n) => n.kind === "text" && n.props?.key === "badge" && n.content === "SSH") &&
      projectNames(t).join(",") === "alpha,beta,remote-app",
    { keys: serverHeadingKeys(t), local: localHeading?.props?.label, remote: remoteHeading?.props?.label, projects: projectNames(t) },
  );

  serverInfos = [localInfo];
  t = render();
  const unknownHeading = walk(t).find((n) => n.props?.key === "server-section:remote");
  check(
    "server heading falls back to the server key when the host list omits it",
    unknownHeading?.props?.label === "remote, 1 project, expanded" &&
      JSON.stringify(serverHeadingKeys(t)) === JSON.stringify(["server-section:local", "server-section:remote"]),
    { label: unknownHeading?.props?.label, keys: serverHeadingKeys(t) },
  );

  serverInfos = [localInfo, remoteInfo];
  state["collapsed-sections"] = [];
  t = render();
  walk(t).find((n) => n.props?.key === "server-section:remote").props.onPress();
  t = render();
  const collapsedRemoteHeading = walk(t).find((n) => n.props?.key === "server-section:remote");
  check(
    "collapsing a server heading hides only that server's projects and persists the fold state",
    JSON.stringify(state["collapsed-sections"]) === JSON.stringify(["server:remote"]) &&
      collapsedRemoteHeading?.props?.label === "Server B SSH, 1 project, collapsed" &&
      projectNames(t).join(",") === "alpha,beta" &&
      walk(t).some((n) => n.props?.key === "server-section:local" && n.props?.label === "This Computer, 2 projects, expanded"),
    { collapsed: state["collapsed-sections"], label: collapsedRemoteHeading?.props?.label, projects: projectNames(t) },
  );
  collapsedRemoteHeading.props.onPress();
  t = render();
  check(
    "expanding the server heading restores its projects",
    (state["collapsed-sections"] || []).length === 0 && projectNames(t).join(",") === "alpha,beta,remote-app",
    { collapsed: state["collapsed-sections"], projects: projectNames(t) },
  );

  state["pinned-projects"] = ["local::p1"];
  state["pinned-project-section"] = true;
  state["group-by"] = "status";
  t = render();
  check(
    "pinned and status subsections are scoped per server with unique keys",
    !!walk(t).find((n) => n.props?.key === "project-section:local:pinned") &&
      !!walk(t).find((n) => n.props?.key === "project-section:local:projects") &&
      walk(t).some((n) => n.props?.key === "bucket:local:idle") &&
      walk(t).some((n) => n.props?.key === "bucket:remote:idle") &&
      !walk(t).some((n) => n.props?.key === "bucket:idle") &&
      !walk(t).some((n) => n.props?.key === "project-section:pinned"),
    { keys: walk(t).map((n) => n.props?.key).filter((k) => typeof k === "string" && (k.startsWith("project-section:") || k.startsWith("bucket:"))) },
  );
  walk(t).find((n) => n.props?.key === "project-section:local:pinned").props.onPress();
  t = render();
  check(
    "collapsing a scoped pinned heading keeps other servers untouched",
    (state["collapsed-sections"] || []).includes("projects:local:pinned") &&
      projectNames(t).join(",") === "beta,remote-app",
    { collapsed: state["collapsed-sections"], projects: projectNames(t) },
  );

  resetListState();
  state["project-limit"] = "1";
  t = render();
  check(
    "project limit slices before server sections so no empty server heading appears",
    serverHeadingKeys(t).length === 0 &&
      projectNames(t).join(",") === "alpha" &&
      !!walk(t).find((n) => n.props?.key === "projects-more"),
    { keys: serverHeadingKeys(t), projects: projectNames(t) },
  );

  const remoteIndex = sessions.findIndex((s) => s.id === "rs1");
  if (remoteIndex >= 0) sessions.splice(remoteIndex, 1);
  serverInfos = [localInfo];
  resetListState();
  state["pinned-projects"] = ["local::p1"];
  state["pinned-project-section"] = true;
  state["group-by"] = "status";
  t = render();
  check(
    "single-server renders keep legacy flat headings without server sections",
    serverHeadingKeys(t).length === 0 &&
      !!walk(t).find((n) => n.props?.key === "project-section:pinned") &&
      !!walk(t).find((n) => n.props?.key === "project-section:projects") &&
      walk(t).some((n) => n.props?.key === "bucket:idle") &&
      !walk(t).some((n) => n.props?.key === "bucket:local:idle"),
    { keys: serverHeadingKeys(t), projects: projectNames(t) },
  );
  resetListState();
  render();
}

// --- Server JSON sync snapshot, portable identities, and sync engine -------------------------
{
  const { jsonEqual, normalizeSnapshot, applySyncEntries, normalizeSyncMeta } = await import("../src/sync-state.ts");
  const { createSyncFileStore, createSyncRpcHandlers, syncFilePath } = await import("../src/server-sync.ts");
  const { createSync } = await import("../src/sync.ts");
  const { mkdtempSync, rmSync, readFileSync, writeFileSync } = await import("node:fs");
  const osMod = await import("node:os");
  const pathMod = await import("node:path");

  const snap0 = normalizeSnapshot(null);
  const snapA = applySyncEntries(snap0, "devA", { "pinned-projects": ["dir:/w/alpha"], "hidden-sessions": { s1: { forever: true } } }, 1234);
  const snapB = applySyncEntries(snapA, "devB", { "sort-mode": "name" }, 2345);
  check(
    "sync snapshot normalization and entry application are deterministic",
    snap0.revision === 0 &&
      snapA.revision === 1 &&
      snapA.stores["pinned-projects"].updatedAt === 1234 &&
      snapA.stores["pinned-projects"].device === "devA" &&
      snapB.revision === 2 &&
      snapB.stores["sort-mode"].value === "name" &&
      snapB.stores["pinned-projects"].value[0] === "dir:/w/alpha" &&
      normalizeSnapshot(snapB).revision === 2 &&
      normalizeSnapshot({ data: { version: 1, revision: 3, stores: {} } }).revision === 3 &&
      normalizeSnapshot({ output: { version: 1, revision: 5, stores: {} } }).revision === 5 &&
      normalizeSyncMeta({ revision: 4, entries: snapA.stores }).revision === 4 &&
      jsonEqual({ b: 1, a: [2, 3] }, { a: [2, 3], b: 1 }) === true &&
      jsonEqual({ a: 1 }, { a: 2 }) === false,
    { snapA, snapB },
  );

  const tmpRoot = mkdtempSync(pathMod.join(osMod.tmpdir(), "project-sidebar-sync-"));
  const file = pathMod.join(tmpRoot, "project-sidebar-sync.json");
  const fileStore = createSyncFileStore(file);
  const rpcHandlers = createSyncRpcHandlers(fileStore);
  const emptyRead = await rpcHandlers.getState({});
  await rpcHandlers.putState({ device: "devA", entries: { "pinned-projects": ["dir:/w/alpha"] } });
  const fileJson = JSON.parse(readFileSync(file, "utf8"));
  const readBack = await rpcHandlers.getState({});
  const putB = await rpcHandlers.putState({ device: "devB", entries: { "sort-mode": "recent" } });
  writeFileSync(file, "{ not json");
  const recovered = await fileStore.read();
  rmSync(tmpRoot, { recursive: true, force: true });
  check(
    "server JSON snapshot file stores, reads, and recovers from bad JSON",
    emptyRead.revision === 0 &&
      fileJson.version === 1 &&
      fileJson.revision === 1 &&
      fileJson.stores["pinned-projects"].value[0] === "dir:/w/alpha" &&
      readBack.stores["pinned-projects"].value[0] === "dir:/w/alpha" &&
      putB.revision === 2 &&
      putB.stores["sort-mode"].value === "recent" &&
      recovered.revision === 0 &&
      syncFilePath({ OPENCODE_CONFIG_DIR: tmpRoot }, "/home/x") === pathMod.join(tmpRoot, "project-sidebar-sync.json") &&
      syncFilePath({}, "/home/x") === pathMod.join("/home/x", ".config", "opencode", "project-sidebar-sync.json"),
    { fileJson, putB, recovered },
  );

  const makeSyncStore = (initial) => {
    let current = initial;
    const listeners = [];
    return {
      Get: () => current,
      Set: (value) => {
        current = value;
        for (const cb of listeners.slice()) cb(value);
      },
      Version: () => 0,
      Changed: {
        Connect: (cb) => {
          listeners.push(cb);
          return { Disconnect() {} };
        },
      },
    };
  };
  const syncDefaults = {
    pinned: [],
    expanded: [],
    showAll: [],
    pinnedSessions: [],
    mutedSessions: [],
    hidden: {},
    collapsedSections: [],
    projectsCollapsed: false,
    sortMode: "running",
    groupBy: "none",
    showTime: true,
    rowActions: ["pin"],
    hideAction: "off",
    placement: "header",
    opencodeActions: "off",
    projectLimit: "all",
    sessionLimit: "3",
    projectDragHandles: true,
    sessionDragHandles: true,
    pinnedSessionSection: false,
    pinnedProjectSection: false,
    projectStatusStyle: "detailed",
    projectListShowAll: false,
    projectScroll: "window",
    showManagedSessions: false,
    syncEnabled: false,
    syncServer: "",
    syncDevice: "",
    syncMeta: { revision: 0, entries: {} },
    syncStatus: { phase: "off", message: "Off" },
    syncOffer: null,
  };
  const makeSyncStores = (overrides = {}) => {
    const out = {};
    for (const [key, def] of Object.entries({ ...syncDefaults, ...overrides })) out[key] = makeSyncStore(def);
    return out;
  };
  const syncSessions = [
    { id: "s1", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "Fix bug", status: "idle", updated: 1000, messagesVersion: 3 },
    { id: "s2", serverId: "local", projectId: "p1", directory: "/w/alpha", title: "Second", status: "busy", updated: 2000, messagesVersion: 1 },
    { id: "s3", serverId: "local", projectId: "p2", directory: "/w/beta", title: "Beta task", status: "idle", updated: 500, messagesVersion: 0 },
  ];
  const syncServers = [
    { key: "local", name: "This Computer", state: "ready", isLocal: true, current: true },
    { key: "remote", name: "Server B", label: "SSH", state: "ready", isLocal: false, current: false },
  ];
  let serverSnapshot = { version: 1, revision: 0, stores: {} };
  const rpcCalls = [];
  const rpc = async (rpcId, method, input, options) => {
    rpcCalls.push({ rpcId, method, input, options });
    if (method === "getState") return { ok: true, status: 200, json: { output: normalizeSnapshot(serverSnapshot) } };
    if (method === "putState") {
      serverSnapshot = applySyncEntries(serverSnapshot, input.device, input.entries, 5000 + serverSnapshot.revision);
      return { ok: true, status: 200, json: { output: normalizeSnapshot(serverSnapshot) } };
    }
    return { ok: false, status: 404, error: "unknown method" };
  };
  const makeSyncServices = (rpcHandler) => ({
    sessions: { List: () => syncSessions, Routed: () => null },
    servers: { List: () => syncServers },
    server: { RpcAsync: rpcHandler },
  });
  const waitForSync = async (stores) => {
    for (let i = 0; i < 30; i++) {
      const status = stores.syncStatus.Get();
      if (status.phase === "ok" || status.phase === "error") {
        await wait();
        return status;
      }
      await wait();
    }
    return stores.syncStatus.Get();
  };

  const storesA = makeSyncStores({
    pinned: ["local::p1"],
    pinnedSessions: ["local::s1"],
    mutedSessions: ["s1"],
    hidden: { "local::s3": { forever: true } },
    sortMode: "name",
    syncEnabled: true,
    syncServer: "local",
    syncDevice: "devA",
  });
  const syncA = createSync({ services: makeSyncServices(rpc), stores: storesA, changed: { Fire() {} } });
  const statusA = await waitForSync(storesA);
  check(
    "sync engine pushes a portable first snapshot to the selected server",
    statusA.phase === "ok" &&
      serverSnapshot.revision === 1 &&
      JSON.stringify(serverSnapshot.stores["pinned-projects"].value) === JSON.stringify(["dir:/w/alpha"]) &&
      JSON.stringify(serverSnapshot.stores["pinned-sessions"].value) === JSON.stringify(["s1"]) &&
      JSON.stringify(serverSnapshot.stores["muted-sessions"].value) === JSON.stringify(["s1"]) &&
      serverSnapshot.stores["hidden-sessions"].value.s3?.forever === true &&
      serverSnapshot.stores["sort-mode"].value === "name" &&
      rpcCalls.filter((call) => call.method === "putState").every((call) => call.rpcId === "project-sidebar" && call.options.server === "local"),
    { statusA, revision: serverSnapshot.revision, pinned: serverSnapshot.stores["pinned-projects"], hidden: serverSnapshot.stores["hidden-sessions"] },
  );

  const storesB = makeSyncStores({ syncEnabled: true, syncServer: "local", syncDevice: "devB" });
  const syncB = createSync({ services: makeSyncServices(rpc), stores: storesB, changed: { Fire() {} } });
  const statusB = await waitForSync(storesB);
  check(
    "sync engine pulls the snapshot into a new device with portable keys",
    statusB.phase === "ok" &&
      JSON.stringify(storesB.pinned.Get()) === JSON.stringify(["dir:/w/alpha"]) &&
      JSON.stringify(storesB.pinnedSessions.Get()) === JSON.stringify(["s1"]) &&
      storesB.hidden.Get().s3?.forever === true &&
      storesB.sortMode.Get() === "name",
    { statusB, pinned: storesB.pinned.Get(), hidden: storesB.hidden.Get(), sort: storesB.sortMode.Get() },
  );

  storesB.pinned.Set(["dir:/w/alpha", "local::p2"]);
  await syncB.syncNow();
  const afterBPush = serverSnapshot.stores["pinned-projects"].value;
  await syncA.syncNow();
  const afterAPull = storesA.pinned.Get();
  storesA.pinned.Set(["dir:/w/beta"]);
  await syncA.syncNow();
  await syncB.syncNow();
  check(
    "sync engine merges local list changes against the baseline and propagates removals",
    serverSnapshot.revision === 3 &&
      JSON.stringify(afterBPush) === JSON.stringify(["dir:/w/alpha", "dir:/w/beta"]) &&
      JSON.stringify(afterAPull) === JSON.stringify(["dir:/w/alpha", "dir:/w/beta"]) &&
      JSON.stringify(storesB.pinned.Get()) === JSON.stringify(["dir:/w/beta"]),
    { revision: serverSnapshot.revision, afterBPush, afterAPull, bPinned: storesB.pinned.Get() },
  );

  storesB.hidden.Set({ s3: { forever: true }, s1: { replyVersion: 2 } });
  await syncB.syncNow();
  await syncA.syncNow();
  check(
    "sync engine merges hidden-session map additions without dropping remote rules",
    serverSnapshot.stores["hidden-sessions"].value.s3?.forever === true &&
      serverSnapshot.stores["hidden-sessions"].value.s1?.replyVersion === 2 &&
      storesA.hidden.Get().s3?.forever === true &&
      storesA.hidden.Get().s1?.replyVersion === 2,
    { server: serverSnapshot.stores["hidden-sessions"].value, a: storesA.hidden.Get() },
  );

  const errorStores = makeSyncStores({ syncServer: "ghost", syncDevice: "devE" });
  const errorSync = createSync({
    services: makeSyncServices(async () => ({ ok: false, status: 0, error: "server offline" })),
    stores: errorStores,
    changed: { Fire() {} },
  });
  errorStores.syncEnabled.Set(true);
  await wait();
  await wait();
  await wait();
  check(
    "sync engine reports RPC failures in status without clearing local state",
    errorStores.syncStatus.Get().phase === "error" &&
      /server offline/.test(errorStores.syncStatus.Get().message) &&
      errorStores.pinned.Get().length === 0,
    errorStores.syncStatus.Get(),
  );
  const autoStores = makeSyncStores({ syncEnabled: false, syncServer: "", syncDevice: "devAuto" });
  const autoSync = createSync({ services: makeSyncServices(rpc), stores: autoStores, changed: { Fire() {} } });
  autoStores.syncEnabled.Set(true);
  const autoStatus = await waitForSync(autoStores);
  check(
    "turning sync on auto-selects the local server without a picker",
    autoStores.syncServer.Get() === "local" &&
      autoStatus.phase === "ok" &&
      rpcCalls.some((call) => call.method === "getState" && call.options.server === "local"),
    { server: autoStores.syncServer.Get(), status: autoStatus },
  );
  autoSync.dispose();

  let offerSnapshot = {
    version: 1,
    revision: 2,
    stores: { "pinned-projects": { updatedAt: 9000, device: "mac", value: ["dir:/w/alpha"] } },
  };
  const offerLocal = { version: 1, revision: 0, stores: {} };
  const offerCalls = [];
  const offerRpc = async (rpcId, method, input, options) => {
    offerCalls.push({ method, server: options?.server });
    const snap = options?.server === "remote" ? offerSnapshot : offerLocal;
    if (method === "getState") return { ok: true, status: 200, json: { output: normalizeSnapshot(snap) } };
    if (method === "putState") {
      offerSnapshot = applySyncEntries(offerSnapshot, input.device, input.entries, 9100);
      return { ok: true, status: 200, json: { output: normalizeSnapshot(offerSnapshot) } };
    }
    return { ok: false, status: 404, error: "unknown" };
  };
  const dialogCalls = [];
  const offerStores = makeSyncStores({ syncEnabled: false, syncServer: "", syncDevice: "devOffer" });
  const offerServices = {
    ...makeSyncServices(offerRpc),
    dialog: {
      AnyOpen: () => false,
      ConfirmAsync: async (opts) => {
        dialogCalls.push(opts);
        return true;
      },
    },
  };
  const offerSync = createSync({ services: offerServices, stores: offerStores, changed: { Fire() {} } });
  let offerStatus = offerStores.syncStatus.Get();
  for (let i = 0; i < 40; i++) {
    offerStatus = offerStores.syncStatus.Get();
    if (offerStores.syncServer.Get() === "remote" && offerStores.syncEnabled.Get() === true && (offerStatus.phase === "ok" || offerStatus.phase === "error")) break;
    await wait();
  }
  await wait();
  offerStatus = offerStores.syncStatus.Get();
  check(
    "connecting to a server with sync data prompts and enables sync from it",
    dialogCalls.length === 1 &&
      dialogCalls[0].title === "Enable Project sidebar sync?" &&
      /Server B/.test(dialogCalls[0].body || "") &&
      /revision 2/.test(dialogCalls[0].body || "") &&
      offerStores.syncServer.Get() === "remote" &&
      offerStores.syncEnabled.Get() === true &&
      JSON.stringify(offerStores.pinned.Get()) === JSON.stringify(["dir:/w/alpha"]) &&
      offerStatus.phase === "ok" &&
      offerStores.syncOffer.Get() === null &&
      offerCalls.some((call) => call.method === "getState" && call.server === "remote"),
    {
      dialogCalls,
      server: offerStores.syncServer.Get(),
      enabled: offerStores.syncEnabled.Get(),
      pinned: offerStores.pinned.Get(),
      offer: offerStores.syncOffer.Get(),
      status: offerStatus,
    },
  );
  offerSync.dispose();

  syncA.dispose();
  syncB.dispose();
  errorSync.dispose();

  // Portable keys in the live sidebar render.
  state["expanded-projects"] = ["dir:/w/alpha"];
  state["pinned-projects"] = ["dir:/w/alpha"];
  state["pinned-sessions"] = ["s1"];
  state["muted-sessions"] = ["s2"];
  state["hidden-sessions"] = { s3: { forever: true } };
  state["pinned-session-section"] = false;
  state["collapsed-sections"] = [];
  state["search-project"] = "";
  state["show-all-projects"] = [];
  state["pinned-project-section"] = false;
  state["project-limit"] = "all";
  state["group-by"] = "none";
  state["projects-collapsed"] = false;
  state["row-actions"] = ["pin"];
  state["hide-action"] = "off";
  state["show-managed-sessions"] = false;
  state["session-limit"] = "3";
  state["sort-mode"] = "running";
  let portTree = render();
  const portPin = iconButton(portTree, "pin:local::p1");
  const portQuickPin = iconButton(portTree, "quick-pin:s1");
  check(
    "portable project and session keys drive pin, expand, mute, and hide state",
    portPin?.props?.pressed === true &&
      portQuickPin?.props?.pressed === true &&
      !!sessionRow(portTree, "s1") &&
      !!sessionRow(portTree, "s2") &&
      !sessionRow(portTree, "s3") &&
      /muted/.test(sessionFrame(portTree, "s2")?.props?.label || ""),
    { pin: portPin?.props?.pressed, quick: portQuickPin?.props?.pressed, order: sessionOrder(portTree) },
  );
  portPin.props.onPress();
  check(
    "toggling a portable pinned project removes the portable key",
    JSON.stringify(state["pinned-projects"]) === JSON.stringify([]),
    state["pinned-projects"],
  );
  state["pinned-sessions"] = ["s1"];
  state["pinned-session-section"] = true;
  state["collapsed-sections"] = ["sessions:dir:/w/alpha:pinned"];
  portTree = render();
  const portableFold = walk(portTree).find((n) => n.props?.key === "project-section:pinned");
  const portableHeading = walk(portTree).find((n) => n.props?.key === "session-section:pinned:local::p1");
  check(
    "portable section fold keys collapse the matching session section",
    !!portableHeading && portableHeading.props?.label === "Pinned, 1, collapsed" && !sessionRow(portTree, "s1") && !!sessionRow(portTree, "s2"),
    { heading: portableHeading && portableHeading.props?.label, order: sessionOrder(portTree) },
  );
  portableHeading.props.onPress();
  portTree = render();
  check(
    "toggling a portable section fold clears the portable key",
    JSON.stringify(state["collapsed-sections"]) === JSON.stringify([]) && !!sessionRow(portTree, "s1"),
    { collapsed: state["collapsed-sections"], order: sessionOrder(portTree) },
  );

  // Reset live harness state.
  state["expanded-projects"] = [];
  state["pinned-projects"] = [];
  state["pinned-sessions"] = [];
  state["muted-sessions"] = [];
  state["hidden-sessions"] = {};
  state["pinned-session-section"] = false;
  state["collapsed-sections"] = [];
  render();
}

test("plugin behavior parity", () => {
  console.log(results.join("\n"));
  const failed = results.filter((r) => r.startsWith("FAIL"));
  if (failed.length) throw new Error(failed.join("\n"));
});
