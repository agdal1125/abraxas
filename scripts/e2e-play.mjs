import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { contentVersion } from "./content-version.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const outputDirectory = lang => join(root, ".e2e", lang);
export const e2eSucceeded = (reached, errors, abnormal) => reached && errors.length === 0 && abnormal === 0;
export function loadHarnessContent(lang) {
  const quests = Object.fromEntries(["lumi", "moka", "echo", "or"].map(id => [id, JSON.parse(readFileSync(join(root, "content", "quests", `${id}-errand.json`), "utf8"))]));
  const scoring = JSON.parse(readFileSync(join(root, "content", "scoring", "items.json"), "utf8"));
  const path = join(root, "content", "i18n", lang, "items.json");
  const translations = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  const itemText = Object.fromEntries([...scoring.items, ...scoring.tiebreakers].map(item => [item.id, { picks: Object.fromEntries(Object.entries(item.picks).map(([pick, value]) => [pick, translations[item.id]?.picks[pick] ?? value.text])) }]));
  return { quests, itemText };
}
export function parseArgs(argv) {
  const emulators = argv.includes("--emulators"), args = argv.filter(arg => arg !== "--emulators");
  const [lang = "ko", directory, scenario = "a-auto"] = args;
  if (args.length > 3 || argv.filter(arg => arg === "--emulators").length > 1 || args.some(arg => arg.startsWith("--")) || !["ko", "en"].includes(lang) || !["a-auto", "b-manual", "resume"].includes(scenario)) throw new Error("Usage: node scripts/e2e-play.mjs [--emulators] [ko|en] [output-directory] [a-auto|b-manual|resume]");
  return { emulators, lang, output: resolve(directory ?? outputDirectory(lang)), scenario };
}
export const choiceIndex = scenario => scenario === "b-manual" ? 1 : 0;
export const pointerInput = scenario => scenario === "b-manual" ? "touch" : "mouse";
export function viewportFailures(measured, width, height, font) {
  const failures = [], { viewport, fontSize, board, horizontalOverflow, buttonHeights, closeVisible } = measured;
  if (Math.abs(viewport.width - width) > 1 || Math.abs(viewport.height - height) > 1) failures.push("viewport size");
  if (Math.abs(fontSize - font) > .05) failures.push("font size");
  if (board.left < -0.5 || board.top < -0.5 || board.right > viewport.width + 0.5 || board.bottom > viewport.height + 0.5 || board.right <= board.left || board.bottom <= board.top) failures.push("board outside viewport");
  if (horizontalOverflow > 1) failures.push("horizontal overflow");
  if (!buttonHeights.length || buttonHeights.some(height => height < 47.95)) failures.push("button height below 48px");
  if (!closeVisible) failures.push("close button unreachable");
  return failures;
}
export function boardPair(pieces, slots, placements) {
  const slot = Object.keys(slots).find(id => !placements[id]);
  const piece = Object.keys(pieces).find(id => slot && pieces[id] === slots[slot] && !Object.values(placements).includes(id));
  return slot && piece ? [Object.keys(pieces).indexOf(piece), Object.keys(slots).indexOf(slot)] : null;
}
export function finalErrors(snapshot) {
  const errors = [], residents = ["lumi", "moka", "echo", "or"];
  if (snapshot?.segment !== "result") errors.push("Final segment is not result");
  if (!Array.isArray(snapshot?.answers) || snapshot.answers.length !== 42 || new Set(snapshot.answers.map(a => a.id)).size !== 42) errors.push("Final snapshot must contain 42 distinct answers");
  if (!Array.isArray(snapshot?.completedEpisodes) || snapshot.completedEpisodes.length !== 4 || residents.some(id => !snapshot.completedEpisodes.includes(id))) errors.push("Final snapshot must contain four completed residents");
  for (const id of residents) if (snapshot?.[id]?.phase !== "completed") errors.push(`${id} phase is not completed`);
  return errors;
}
function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.origin === "http://127.0.0.1:5173" && url.pathname.startsWith("/v1/plays")) return url.origin + url.pathname.replace(/^\/v1\/plays\/[^/]+(?=\/|$)/, match => match === "/v1/plays/current" ? match : "/v1/plays/{play}");
    return url.origin;
  } catch { return "invalid-url"; }
}
export function responseClassifier() {
  let checked = false;
  return (method, url, status) => {
    const current = method === "GET" && url === "http://127.0.0.1:5173/v1/plays/current";
    const expected = status === 404 && current && !checked;
    if (current || (method === "POST" && url === "http://127.0.0.1:5173/v1/plays")) checked = true;
    return expected ? "expected" : status >= 400 ? "abnormal" : "ok";
  };
}
export function consoleClassifier(type, message) {
  if (type === "warning" && message === "THREE.WebGLRenderer: KHR_parallel_shader_compile extension not supported.") return "warning";
  return type === "warning" || type === "error" || type === "assert" ? "error" : "ignore";
}
export function stderrClassifier(source, line) {
  const clean = line.replace(/\x1b\[[0-9;]*m/g, "");
  if (source === "vite" && /^(?:(?:(?:오전|오후) )?\d{1,2}:\d{2}:\d{2}(?: [AP]M)? \[vite\] (?:\(client\) )?)?\[console\.warn\] THREE\.WebGLRenderer: KHR_parallel_shader_compile extension not supported\.$/.test(clean)) return "warning";
  if (source === "browser") {
    // GoogleUpdater probes optional sibling installations on macOS before starting Crashpad.
    if (/^\[\d+:\d+:\d{4}\/\d{6}\.\d{6}:ERROR:third_party\/crashpad\/crashpad\/util\/file\/file_io_posix\.cc:146\] open \/Users\/[^/\r\n]+\/Library\/Application Support\/Google\/(?:RLZ|ChromeForTesting|Chrome-headless)\/Crashpad\/settings\.dat: No such file or directory \(2\)$/.test(clean)) return "warning";
    // Headless Chrome on macOS also reports this missing display clock on about:blank.
    if (/^\[\d+:\d+:[\d/.]+:ERROR:ui\/display\/mac\/cv_display_link_mac\.mm:\d+\] CVDisplayLinkCreateWithCGDisplay failed\. CVReturn: -6670$/.test(clean)) return "warning";
    if (/^\[[^\]]*:ERROR:[^\]]*[\\/]fallback_task_provider\.cc(?::\d+|\(\d+\))\] Every renderer should have at least one task provided by a primary task provider(?:\..*)?$/.test(clean)) return "warning";
    if (/^\[[^\]]*:ERROR:[^\]]*[\\/]on_device_model[\\/]public[\\/]cpp[\\/]service_client\.cc(?::\d+|\(\d+\))\] Unexpected on_device_model service disconnect;.*$/.test(clean)) return "warning";
    return /\b(?:ERROR|FATAL):/.test(clean) ? "error" : "warning";
  }
  return "error";
}
export function canInteract(game, village) {
  return game.exploring && game.settingsMenu.hidden && village.enabled && village.ready && !village.portrait && !village.talking;
}
// A covered marker has no canvas hit area. Probe the control a player can actually tap.
export function worldPointer(village, id, page = document) {
  const pos = village.targetScreenPos(id);
  if (!pos?.onScreen) return { id, pos, hit: null };
  if (village.guideTarget === id) {
    const button = page.querySelector(".hud-direction:not([hidden])");
    if (button?.dataset.target !== id) return { id, pos, hit: null };
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    return { id, pos: { x, y, onScreen: true }, hit: page.elementFromPoint(x, y) === button ? id : null };
  }
  const canvas = page.elementFromPoint(pos.x, pos.y)?.tagName === "CANVAS";
  return { id, pos, hit: canvas ? village.hitTargetAt(pos.x, pos.y) : null };
}
// After a dialogue the camera zooms out for about a second. A point read during that zoom is stale when the tap lands.
export async function settledPointer(probe, wait, tries = 40) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    const next = await probe();
    if (!next?.pos?.onScreen || (last?.id === next.id && Math.hypot(next.pos.x - last.pos.x, next.pos.y - last.pos.y) < 4)) return next;
    last = next;
    await wait();
  }
  throw new Error(`Target did not settle on screen: ${last?.id}`);
}
export function demoEnv(source = process.env) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !/^(GOOGLE_|GCLOUD_|GCP_|CLOUDSDK_|FIREBASE_|FIRESTORE_|VITE_|ABRAXAS_)/i.test(key)));
}
export function javaEnv(source = process.env) {
  const java = source.JAVA_HOME || (process.platform === "win32" && existsSync("C:/Program Files/Eclipse Adoptium/jdk-21.0.13.9-hotspot") ? "C:/Program Files/Eclipse Adoptium/jdk-21.0.13.9-hotspot" : undefined);
  if (!java) return {};
  // demoEnv returns a plain object, so Windows' case-insensitive Path lookup no longer applies.
  const path = Object.keys(source).find(key => key.toUpperCase() === "PATH") ?? "PATH";
  return { JAVA_HOME: java, [path]: [join(java, "bin"), source[path]].filter(Boolean).join(process.platform === "win32" ? ";" : ":") };
}
// In the isolated game tab only, discard a real, committed response before the client reads it.
export function dropReportResponse(page) {
  const fetch = page.fetch;
  page.fetch = async (input, init) => {
    const response = await fetch.call(page, input, init);
    if (!response.ok || init?.method !== "POST" || !response.url.endsWith("/commands")) return response;
    const { command } = JSON.parse(init.body);
    if (command?.kind !== "complete" || command.targetId !== "A") return response;
    page.fetch = fetch;
    page.__e2eLostReport = await response.json();
    throw new TypeError("Report response lost after commit");
  };
}

async function main() {
const { emulators, lang, output, scenario } = parseArgs(process.argv.slice(2));
const { quests, itemText } = loadHarnessContent(lang);
const candidates = process.platform === "win32" ? [
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env.LOCALAPPDATA ?? "", "Google/Chrome/Application/chrome.exe")
] : process.platform === "darwin" ? ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser || !existsSync(browser)) throw new Error("Browser not found; set ABRAXAS_BROWSER to the Edge or Chrome executable");
const temp = mkdtempSync(join(tmpdir(), "abraxas-e2e-"));
const children = [], errors = [], warnings = [], segments = [], abnormalDetails = [];
let reportArmed = false, reportResponseLossInjected = false;
let abnormal = 0, socket, steps = 0, reached = false, stopping = false, browserLog = "";
const residents = ["lumi", "echo", "or"], allResidents = ["lumi", "moka", "echo", "or"];
const recovery = Object.fromEntries(residents.map(id => [id, { choice: false, rest: false, puzzle: false, report: false }]));
const pointerEvidence = Object.fromEntries(allResidents.map(id => [id, 0]));
const touchEvidence = Object.fromEntries(allResidents.map(id => [id, 0]));
const interactionEvidence = { direct: 0, pointer: 0, touch: 0, mouse: 0, walked: 0 };
const captures = new Set();
const viewportEvidence = { language: lang, count: 0, results: [], keyboard: {} };
const renderStats = {};
const pointerMismatches = [];
let lastSnapshot = null;
const abnormalStatuses = {};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const start = (command, args, options = {}) => {
  const child = spawn(command, args, { ...options, detached: process.platform !== "win32", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  child.output = "";
  child.stdout.on("data", data => { child.output = (child.output + String(data)).slice(-4000); });
  child.on("error", error => errors.push(`${command}: ${error.message}`));
  child.on("exit", (code, signal) => { if (!stopping) errors.push(`${command} exited unexpectedly: ${code ?? signal}`); });
  if (options.reportStderr) createInterface({ input: child.stderr }).on("line", line => {
    if (!line.trim()) return;
    const output = `${options.stderrSource ?? "Process"} stderr: ${line.slice(0, 500)}`;
    (stderrClassifier(options.stderrSource, line) === "warning" ? warnings : errors).push(output);
  });
  children.push(child); return child;
};
function stopChildren() {
  for (const child of [...children].reverse()) {
    if (child.exitCode === null && child.pid) {
      if (process.platform === "win32") { spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" }); child.kill("SIGTERM"); }
      else { try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); } }
    }
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
  stopping = true; socket?.close(); stopChildren();
  try { rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.error(`Temporary cleanup: ${error.message}`); }
  process.exit(1);
});
async function ready(url, child, marker) {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error(`Process exited before ready: ${child.exitCode}`);
    if (!marker || child.output.includes(marker)) {
      try { const response = await fetch(url); if (response.ok) return response; } catch {}
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${url}`);
}
async function requireFreePort(port) {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(port, "127.0.0.1", resolve); });
  await new Promise(resolve => probe.close(resolve));
}
try {
  if ([".env", ".env.local", ".env.development", ".env.development.local"].some(name => existsSync(join(root, "client", name)))) throw new Error("Vite environment files must be absent for demo E2E");
  const env = { ...demoEnv(), XDG_CONFIG_HOME: join(root, ".staging", "xdg") };
  mkdirSync(output, { recursive: true });
  await requireFreePort(8080); await requireFreePort(5173);
  if (emulators) {
    await requireFreePort(9099); await requireFreePort(8081);
    const firebase = start(process.execPath, [join(root, "node_modules/firebase-tools/lib/bin/firebase.js"), "emulators:start", "--only", "auth,firestore", "--project", "demo-abraxas"], { cwd: root, env: { ...env, ...javaEnv(env) }, reportStderr: true });
    await ready("http://127.0.0.1:9099/emulator/v1/projects/demo-abraxas/config", firebase);
    await ready("http://127.0.0.1:8081/", firebase);
  }
  const ink = spawnSync(process.execPath, ["scripts/compile-ink.mjs"], { cwd: join(root, "client"), encoding: "utf8", env });
  if (ink.status !== 0) throw new Error(`Ink compilation failed: ${ink.stderr || ink.stdout}`);
  const exe = join(temp, process.platform === "win32" ? "server.exe" : "server");
  const build = spawnSync("go", ["build", "-o", exe, "./cmd/api"], { cwd: join(root, "server"), encoding: "utf8", env: { ...env, GOCACHE: process.env.GOCACHE || join(temp, "go-cache"), GOPROXY: "off" } });
  if (build.status !== 0) throw new Error(`Go build failed: ${build.stderr || build.error?.message}`);
  const server = start(exe, [], { cwd: join(root, "server"), env: { ...env, ABRAXAS_BIND_ADDR: "127.0.0.1:8080", ABRAXAS_DEV_FAKE_AUTH: emulators ? "0" : "1", ABRAXAS_DEV_SKIP_APP_CHECK: "1", ABRAXAS_CONTENT_VERSION: contentVersion(root), ...(emulators ? { ABRAXAS_STORE: "firestore", GOOGLE_CLOUD_PROJECT: "demo-abraxas", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8081", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" } : {}) }, reportStderr: true });
  await ready("http://127.0.0.1:8080/healthz", server);
  const vite = start(process.execPath, [join(root, "client/node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", "5173", "--strictPort"], { cwd: join(root, "client"), env: { ...env, VITE_ABRAXAS_DEV_FAKE_AUTH: emulators ? "0" : "1", ...(emulators ? { VITE_FIREBASE_API_KEY: "demo-api-key", VITE_FIREBASE_AUTH_DOMAIN: "demo-abraxas.firebaseapp.com", VITE_FIREBASE_PROJECT_ID: "demo-abraxas", VITE_FIREBASE_APP_ID: "demo-app", VITE_FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" } : {}) }, reportStderr: true, stderrSource: "vite" });
  await ready("http://127.0.0.1:5173/", vite, "ready in");
  if (server.exitCode !== null || errors.length) throw new Error("Demo processes failed before browser startup");
  const debugPort = 9400 + Math.floor(Math.random() * 500);
  // Hardware runs are opt-in. Keep the same software renderer in CI.
  const graphics = process.platform === "darwin" && process.env.ABRAXAS_BROWSER_METAL === "1"
    ? ["--use-angle=metal"] : process.platform === "win32" && process.env.ABRAXAS_BROWSER_D3D11 === "1"
      ? ["--use-angle=d3d11"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  const chrome = start(browser, ["--headless=new", `--remote-debugging-port=${debugPort}`, "--disable-extensions", ...graphics, ...(process.env.ABRAXAS_BROWSER_NO_SANDBOX === "1" ? ["--no-sandbox", "--disable-gpu-sandbox"] : []), `--user-data-dir=${join(temp, "browser")}`, "about:blank"], { env });
  chrome.stderr.on("data", data => { browserLog = (browserLog + String(data)).slice(-4000); });
  createInterface({ input: chrome.stderr }).on("line", line => {
    // Killing the process group also terminates the network and GPU services.
    if (!stopping && line.trim()) (stderrClassifier("browser", line) === "error" ? errors : warnings).push(`Browser stderr: ${line}`);
  });
  const pages = await (await ready(`http://127.0.0.1:${debugPort}/json`, chrome)).json();
  const page = pages.find(item => item.type === "page");
  if (!page) throw new Error("Browser debugging page not found");
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
  socket.addEventListener("close", () => { if (!stopping) errors.push("Browser debugging connection closed"); });
  let id = 0, createdPlays = 0; const pending = new Map(), requests = new Map();
  const classifyResponse = responseClassifier();
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    if (message.method === "Runtime.exceptionThrown") { const d = message.params.exceptionDetails; errors.push(`${d.exception?.description ?? d.exception?.value ?? d.text} @ ${d.url ?? ""}:${d.lineNumber ?? ""}:${d.columnNumber ?? ""}`.slice(0, 400)); }
    if (message.method === "Runtime.consoleAPICalled") {
      const value = message.params.args.map(arg => arg.value ?? arg.description ?? "").join(" ");
      const classification = consoleClassifier(message.params.type, value);
      if (classification === "warning") warnings.push(value);
      if (classification === "error") errors.push(value);
    }
    if (message.method === "Network.requestWillBeSent") { requests.set(message.params.requestId, { method: message.params.request.method, url: message.params.request.url }); if (message.params.request.method === "POST" && message.params.request.url === "http://127.0.0.1:5173/v1/plays") createdPlays++; }
    if (message.method === "Network.loadingFailed" && !message.params.canceled) {
      const request = requests.get(message.params.requestId);
      errors.push(`Network failure: ${request?.method ?? "UNKNOWN"} ${request ? safeUrl(request.url) : "UNKNOWN"} ${message.params.errorText}`);
    }
    if (message.method === "Network.responseReceived") {
      const { url, status } = message.params.response, method = requests.get(message.params.requestId)?.method ?? "UNKNOWN";
      const classification = classifyResponse(method, url, status);
      if (classification === "expected") warnings.push(`${method} ${safeUrl(url)}: ${status} (no current play)`);
      if (classification === "abnormal") { abnormal++; abnormalStatuses[status] = (abnormalStatuses[status] || 0) + 1; abnormalDetails.push({ method, url: safeUrl(url), status }); }
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id, timeout = setTimeout(() => { pending.delete(key); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(key, value => { clearTimeout(timeout); if (value.error) reject(new Error(value.error.message)); else resolve(value.result); });
    socket.send(JSON.stringify({ id: key, method, params }));
  });
  const tap = async ({ x, y }) => {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const shot = async name => writeFileSync(join(output, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  const frames = () => evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  // Wait for the entrance, never for looping glints or twinkling stars.
  const settle = selector => evaluate(`(async () => {
    const root = document.querySelector(${JSON.stringify(selector)});
    await Promise.allSettled(root.getAnimations({ subtree: true })
      .filter(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))
      .map(a => a.finished));
  })()`);
  const capturePanel = async name => {
    if (captures.has(name)) return;
    await settle(".overlay");
    await shot(name);
    captures.add(name);
  };
  await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  if (pointerInput(scenario) === "touch") await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await send("Page.navigate", { url: "http://127.0.0.1:5173/" });
  async function startPage(resuming = false) {
    for (let i = 0; i < 150 && !await evaluate("!!window.__abraxas?.game"); i++) await sleep(200);
    if (!await evaluate("!!window.__abraxas?.game")) throw new Error("Game did not load");
    if (!resuming && await evaluate("window.__abraxas.game.state.lang") !== lang) {
      await evaluate("[...document.querySelectorAll('.title-controls button')].find(b => /^(English|한국어)$/.test(b.textContent.trim()))?.click()");
    }
    if (await evaluate("window.__abraxas.game.state.lang") !== lang) throw new Error(`Could not select language: ${lang}`);
    if (!resuming) {
      await settle("#app");
      await evaluate("document.fonts.ready.then(() => true)");
      await shot("00-title");
      if (!await evaluate(`["server-detail", "local-detail"].every(id => {
        const detail = document.getElementById(id);
        return detail?.textContent && detail.getBoundingClientRect().bottom <= innerHeight &&
          document.querySelector('.title button[aria-describedby="' + id + '"]');
      })`)) throw new Error("Missing start mode description");
    }
    // A person's first touch is on the title screen, where it enters fullscreen and resizes the view. The harness clicks
    // buttons without touch, so it spends one touch here. In the village the same corner can hold a prop to walk to.
    if (pointerInput(scenario) === "touch") {
      await tap({ x: 4, y: 4 });
      await sleep(600);
    }
    const clicked = await evaluate("(() => { const b = [...document.querySelectorAll('.overlay button')].find(b => /^(시작하기|Start)$/.test(b.textContent.trim())); if (!b) return false; b.click(); return true; })()");
    if (!clicked) throw new Error("Start button not found");
    for (let i = 0; i < 150 && !await evaluate("!!window.__abraxas?.game.snapshot && !localStorage.getItem('abraxas:pending-command')"); i++) await sleep(200);
    if (!await evaluate("!!window.__abraxas?.game.snapshot && !localStorage.getItem('abraxas:pending-command')")) throw new Error("Current play did not load");
    await evaluate("(() => { const v = window.__abraxas.village, original = v.onInteract; window.__e2eArrivals = []; v.onInteract = id => { window.__e2eArrivals.push(id); original(id); }; const blocked = v.onPathBlocked; window.__e2eBlocked = []; v.onPathBlocked = () => { window.__e2eBlocked.push({ at: [v.player.position.x, v.player.position.z], t: Math.round(performance.now()) }); blocked(); }; })()");
  }
  await startPage();
  let pendingWalk = null;
  async function checkBoardViewport(npc) {
    await evaluate("(() => { const board = document.querySelector('.resident-board, .moka-board'), style = document.documentElement.style; window.__e2eBoardRestore = { board, focus: document.activeElement, font: style.getPropertyValue('--body-size'), priority: style.getPropertyPriority('--body-size'), scrollTop: board.scrollTop }; })()");
    try {
      await evaluate("document.querySelector(':is(.resident-board, .moka-board) button:not(:disabled)')?.focus({ preventScroll: true })");
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
      const keyboard = await evaluate("(() => { const board = document.querySelector('.resident-board, .moka-board'), first = board?.querySelector('button:not(:disabled)'); return board?.contains(document.activeElement) && document.activeElement !== first && document.activeElement?.matches('button:not(:disabled)'); })()");
      viewportEvidence.keyboard[npc] = !!keyboard;
      if (!keyboard) errors.push(`Board keyboard Tab failed: ${npc}`);
      for (const [width, height] of [[844, 390], [740, 360], [960, 540], [1280, 720]]) for (const font of [17, 20]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
        await evaluate(`document.documentElement.style.setProperty('--body-size', '${font}px')`);
        await frames();
        await settle(".resident-board, .moka-board");
        await evaluate("(() => { const board = document.querySelector('.resident-board, .moka-board'); board.scrollTop = board.scrollHeight; })()");
        await frames();
        const measured = await evaluate(`(() => { const board = document.querySelector('.resident-board, .moka-board'), rect = board.getBoundingClientRect(), close = board.querySelector('.minigame-footer > button:last-child, :scope > button:last-child'), end = close.getBoundingClientRect(), vv = window.visualViewport; const x = (end.left + end.right) / 2, y = (end.top + end.bottom) / 2, hit = document.elementFromPoint(x, y); return { viewport: { width: vv.width, height: vv.height }, fontSize: parseFloat(getComputedStyle(document.body).fontSize), board: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }, horizontalOverflow: Math.max(board.scrollWidth - board.clientWidth, document.documentElement.scrollWidth - document.documentElement.clientWidth), buttonHeights: [...board.querySelectorAll('button')].map(b => b.getBoundingClientRect().height), closeVisible: !close.disabled && end.top >= rect.top + board.clientTop - .5 && end.bottom <= rect.top + board.clientTop + board.clientHeight + .5 && end.left >= 0 && end.right <= vv.width && end.top >= 0 && end.bottom <= vv.height && (hit === close || close.contains(hit)) }; })()`);
        const failures = viewportFailures(measured, width, height, font);
        viewportEvidence.results.push({ npc, width, height, font, fontSize: measured.fontSize, board: measured.board, minButtonHeight: Math.min(...measured.buttonHeights), horizontalOverflow: measured.horizontalOverflow, closeVisible: measured.closeVisible, failures });
        viewportEvidence.count++;
        await shot(`viewport-${npc}-${width}x${height}-${font}`);
        if (failures.length) errors.push(`Board viewport ${npc} ${width}x${height} ${font}px: ${failures.join(', ')}`);
      }
    } finally {
      await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
      await evaluate("(() => { const saved = window.__e2eBoardRestore, style = document.documentElement.style; if (saved.font) style.setProperty('--body-size', saved.font, saved.priority); else style.removeProperty('--body-size'); })()");
      await frames();
      await evaluate("(() => { const saved = window.__e2eBoardRestore; saved.focus?.focus?.({ preventScroll: true }); saved.board.scrollTop = saved.scrollTop; delete window.__e2eBoardRestore; })()");
    }
  }
  async function reloadAt(npc, checkpoint, before) {
    await shot(`resume-${npc}-${checkpoint}`);
    const createsBefore = createdPlays;
    const loaded = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { socket.removeEventListener("message", listener); reject(new Error("Reload timed out")); }, 30000);
      function listener(event) { if (JSON.parse(event.data).method === "Page.loadEventFired") { clearTimeout(timeout); socket.removeEventListener("message", listener); resolve(); } }
      socket.addEventListener("message", listener);
    });
    await send("Page.reload");
    await loaded;
    await startPage(true);
    if (createdPlays !== createsBefore) throw new Error(`New play created during resume: ${npc}/${checkpoint}`);
    for (let i = 0; i < 150 && !await evaluate("window.__abraxas.game.exploring"); i++) await sleep(200);
    if (!await evaluate("window.__abraxas.game.exploring && !document.querySelector('.overlay .panel')")) throw new Error(`Resume did not return to exploration: ${npc}/${checkpoint}`);
    const after = await evaluate("window.__abraxas.game.snapshot");
    if (after.playId !== before.playId || after.revision !== before.revision || JSON.stringify(after.answers) !== JSON.stringify(before.answers) || JSON.stringify(after[npc]) !== JSON.stringify(before[npc]) || JSON.stringify(after.completedEpisodes) !== JSON.stringify(before.completedEpisodes)) throw new Error(`Resume state mismatch: ${npc}/${checkpoint}`);
    if (await evaluate("localStorage.getItem('abraxas:pending-command') !== null")) throw new Error(`Pending command remains after resume: ${npc}/${checkpoint}`);
    recovery[npc][checkpoint] = true;
    pendingWalk = null;
  }
  let stuck = 0;
  while (steps++ < 6000) {
    const info = await evaluate(`(() => { const { game, village: v } = window.__abraxas, snapshot = game.snapshot, npc = snapshot?.segment?.slice(3); const view = npc === 'moka' ? v.mokaView : ['lumi', 'echo', 'or'].includes(npc) ? game.residentView(npc) : null; return { snapshot, view, exploring: game.exploring, walking: !!v.auto, arrivals: window.__e2eArrivals.splice(0), pending: !!localStorage.getItem('abraxas:pending-command'), lostReport: window.__e2eLostReport }; })()`);
    const snapshot = info.snapshot, segment = snapshot?.segment ?? "unknown", npc = segment.startsWith("ep_") ? segment.slice(3) : null, key = segment + (info.view ? `:${info.view.phase}` : "");
    lastSnapshot = snapshot;
    if (pendingWalk && info.walking) pendingWalk.walked = true;
    if (pendingWalk && info.arrivals.includes(pendingWalk.id)) { if (pendingWalk.pointer && pendingWalk.npc) { pointerEvidence[pendingWalk.npc]++; if (pendingWalk.input === "touch") touchEvidence[pendingWalk.npc]++; } interactionEvidence[pendingWalk.pointer ? "pointer" : "direct"]++; if (pendingWalk.pointer) interactionEvidence[pendingWalk.input]++; if (pendingWalk.walked) interactionEvidence.walked++; pendingWalk = null; }
    if (pendingWalk && !info.walking && !info.arrivals.includes(pendingWalk.id)) { const diag = await evaluate(`(() => { const v = window.__abraxas.village, id = ${JSON.stringify(pendingWalk.id)}, a = v.actors.get(id), t = v.target(id); return JSON.stringify({ now: Math.round(performance.now()), walked: ${JSON.stringify(!!pendingWalk.walked)}, blocked: window.__e2eBlocked.slice(-3), player: [v.player.position.x, v.player.position.z], target: t && [t.x, t.z], actorVisible: a?.object.visible, actorPos: a && [a.object.position.x, a.object.position.z], available: v.available.has(id), enabled: v.enabled, ready: v.ready, portrait: v.portrait, talking: v.talking, nearby: v.nearby, activeIds: v.echoView?.activeTargetIds, phase: v.echoView?.phase, far: a?.character?.far }); })()`); errors.push(`Interaction did not arrive: ${pendingWalk.id} ${diag}`); break; }
    if (segments.at(-1) !== key) { segments.push(key); await shot(`${String(segments.length).padStart(2, "0")}-${key.replace(/[^a-z0-9_]/gi, "-")}`); }
    if (scenario === "resume" && info.lostReport) {
      const { snapshot: committed, receipt } = info.lostReport;
      const pending = await evaluate("JSON.parse(localStorage.getItem('abraxas:pending-command'))?.pending");
      if (!pending || pending.key !== receipt.key || committed.playId !== snapshot.playId ||
          committed.revision !== snapshot.revision + 1 || committed.lumi.phase !== "completed") {
        throw new Error("Lost report does not match the pending command");
      }
      reportResponseLossInjected = true;
      await reloadAt("lumi", "report", committed);
      stuck = 0;
      continue;
    }
    if (scenario === "resume" && snapshot && !info.pending) {
      let checkpoint;
      for (const id of residents) {
        if (!recovery[id].report && snapshot[id].phase === "completed") checkpoint = [id, "report"];
        else if (id === npc && !recovery[id].choice && snapshot.answers.some(a => a.id.startsWith(`${id}_`))) checkpoint = [id, "choice"];
        else if (id === npc && !recovery[id].rest && Object.values(snapshot[id].objects).includes(`${id}-rest`)) checkpoint = [id, "rest"];
        else if (id === npc && !recovery[id].puzzle && Object.keys(snapshot[id].placements).length > 0 && ["arrange", "gears"].includes(snapshot[id].phase)) checkpoint = [id, "puzzle"];
        if (checkpoint) break;
      }
      if (checkpoint) { await reloadAt(...checkpoint, snapshot); stuck = 0; continue; }
      if (!reportArmed && snapshot.lumi.phase === "report") {
        await evaluate(`(${dropReportResponse})(window)`);
        reportArmed = true;
      }
    }
    if (await evaluate(`Boolean(document.querySelector('[data-scene="ending-done"]'))`)) { errors.push(...finalErrors(snapshot)); if (scenario === "resume") for (const id of residents) for (const [checkpoint, done] of Object.entries(recovery[id])) if (!done) errors.push(`Missing resume verification: ${id}/${checkpoint}`); for (const id of allResidents) { if (!pointerEvidence[id]) errors.push(`Missing pointer interaction: ${id}`); for (const kind of ["board", "choice", "report"]) if (!captures.has(`${kind}-${id}`)) errors.push(`Missing UI capture: ${kind}-${id}`); } if (snapshot.answers.some(a => a.pick !== (choiceIndex(scenario) ? "b" : "a"))) errors.push("Unexpected scenario choice"); for (const id of residents) if (snapshot.answers.filter(a => a.id.startsWith(`${id}_`)).length !== 6) errors.push(`Unexpected answer count: ${id}`); await shot("99-ending-done"); reached = true; break; }
    if (info.walking || info.pending) { if (++stuck > 240) throw new Error(`Walking or command timed out at ${key}`); await sleep(250); continue; }
    const board = await evaluate("(() => { const board = document.querySelector('.resident-board, .moka-board'); return board ? { type: board.classList.contains('moka-board') ? 'moka' : 'resident' } : null; })()");
    let action;
    if (board) {
      const boardNpc = board.type === "moka" ? "moka" : npc;
      await capturePanel(`board-${boardNpc}`);
      if (scenario === "resume" && !Object.hasOwn(viewportEvidence.keyboard, boardNpc)) await checkBoardViewport(boardNpc);
      const manual = scenario === "b-manual" || (scenario === "resume" && residents.includes(boardNpc) && !recovery[boardNpc].puzzle);
      if (manual) {
        // The minigame marks the element a player should tap next with data-solve (the oven only while the needle is in the band).
        action = await evaluate("(() => { const target = document.querySelector(':is(.resident-board, .moka-board) [data-solve]:not(:disabled)'); if (!target) return 'waiting'; target.click(); return 'acted'; })()");
      } else action = await evaluate("(() => { const b = [...document.querySelectorAll('.resident-board button, .moka-board button')].find(x => /자동|automat/i.test(x.textContent)); if (!b || b.disabled) return 'waiting'; b.click(); return 'acted'; })()");
    } else {
      if (allResidents.includes(npc) && (!captures.has(`choice-${npc}`) || !captures.has(`report-${npc}`))) {
        const visibleUI = await evaluate(`(() => { const { game } = window.__abraxas, overlay = document.querySelector('.overlay'); if (game.exploring || !game.settingsMenu.hidden || overlay.inert) return {}; const buttons = [...overlay.querySelectorAll('.choices button')].filter(b => !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility === 'visible'); const texts = buttons.map(b => b.textContent.trim()); const items = ${JSON.stringify(itemText)}; const story = game.story?.currentChoices; const choice = texts.length === 2 && (Object.values(items).some(item => texts[0] === item.picks?.a && texts[1] === item.picks?.b) || (story?.length === 2 && story.every((c, i) => c.text.trim() === texts[i] && c.tags?.some(tag => tag.startsWith('item:'))))); return { choice, report: ${JSON.stringify(info.view?.phase)} === 'report' && texts.length === 1 && texts[0] === game.ui.finishErrand }; })()`);
        for (const kind of ["choice", "report"]) if (visibleUI[kind]) await capturePanel(`${kind}-${npc}`);
        if (visibleUI.choice && npc === "moka" && ["reservation", "choose_display", "share"].includes(info.view?.phase))
          await capturePanel(`choice-moka-${info.view.phase}`);
      }
      if (!renderStats[segment] && info.exploring) {
        await frames();
        renderStats[segment] = await evaluate(`(() => { const info = window.__abraxas.village.renderer?.info; return info ? { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures } : null; })()`);
      }
      const resultCard = await evaluate("document.querySelector('.overlay.result .mirror-card')?.dataset.mirror ?? null");
      if (resultCard !== null && !captures.has(`result-card-${resultCard}`)) {
        await settle(".overlay.result");
        if (!await evaluate(`(async () => {
          const portrait = document.querySelector(".mirror-card .speaker-portrait img");
          const sharing = document.querySelector('[data-action="result-options"]');
          if (${resultCard === "0"}) return !portrait && !!sharing;
          if (!portrait || sharing) return false;
          await portrait.decode();
          return portrait.getBoundingClientRect().width > 0;
        })()`)) errors.push(`Unexpected portrait or sharing control on mirror ${resultCard}`);
        await shot(`result-card-${resultCard}`);
        captures.add(`result-card-${resultCard}`);
        if (resultCard === "0") {
          // Verify the real tab's captures, including plays that went through a reload.
          const matched = await evaluate(`(async () => {
            document.querySelector(".trait-link")?.click();
            const entries = [...document.querySelectorAll(".moment-list li")];
            const { game } = window.__abraxas;
            const { data, translations } = await import("/src/content.ts");
            const { reflection } = await import("/src/core/reflection.ts");
            const { momentPhoto } = await import("/src/ui/moment-photo.ts");
            const { result, playId } = game.snapshot;
            const { moments } = reflection(game.confirmedInput(), result.type, data);
            const { items, ui } = translations(game.state.lang);
            await Promise.allSettled(entries.map(entry => entry.querySelector("img")?.decode()));
            const sample = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
            return entries.length === 4 && moments.every(({ itemId, pick }, i) => {
              const image = entries[i].querySelector("img");
              if (!image?.naturalWidth || image.naturalWidth > 520 || image.naturalHeight > 288) return false;
              // A cleared WebGL buffer still produces a valid, decodable JPEG.
              sample.drawImage(image, 0, 0, 16, 8);
              const pixels = new Uint32Array(sample.getImageData(0, 0, 16, 8).data.buffer);
              if (pixels.every(pixel => pixel === pixels[0])) return false;
              const quote = items[itemId]?.picks[pick] ?? [...data.items, ...data.tiebreakers].find(item => item.id === itemId).picks[pick].text;
              return image.src === momentPhoto(playId, itemId, pick)
                && entries[i].querySelector(".moment-quote")?.textContent.includes(quote)
                && entries[i].querySelector(".moment-reason")?.textContent === ui.result.evidence[itemId][pick];
            });
          })()`);
          if (!matched) errors.push("Missing or mismatched private choice, explanation or scene");
          await capturePanel("result-choices");
          if (matched) {
            await evaluate("document.querySelector('.moment-photo').click()");
            await capturePanel("result-zoom");
            if (!await evaluate(`(() => {
              const row = document.querySelector(".moment-list li.is-selected");
              const zoom = document.querySelector(".moment-zoom[open]");
              return !!zoom && zoom.querySelector("img").src === row.querySelector("img").src
                && zoom.querySelector(".moment-quote").textContent === row.querySelector(".moment-quote").textContent;
            })()`)) errors.push("Zoomed scene and chosen answer do not match");
            await evaluate("document.querySelector('.moment-zoom button').click()");
            await frames();
          }
          await evaluate("document.querySelector('[data-action=result-moments-back]')?.click()");
          await frames();
        }
      }
      // The gate opens with a fragment tally that a player taps away (it also closes itself on a timer that a long headless run can throttle).
      if (await evaluate("(() => { const reveal = document.querySelector('.fragment-reveal'); if (!reveal) return false; reveal.click(); return true; })()")) { stuck = 0; await sleep(250); continue; }
      action = await evaluate(`(() => { const { game, village: v } = window.__abraxas, overlay = document.querySelector('.overlay'); if (!game.settingsMenu.hidden || overlay.inert) return 'waiting'; if ((overlay.querySelector('.mirror-card')?.dataset.mirror ?? null) !== ${JSON.stringify(resultCard)}) return 'waiting'; if (!game.exploring) { const visible = b => !b.disabled && !b.closest('[inert], [hidden]') && b.getClientRects().length && getComputedStyle(b).visibility === 'visible'; const input = [...overlay.querySelectorAll('input')].find(visible); if (input && !input.value) { input.value = 'Abraxas'; input.dispatchEvent(new Event('input', { bubbles: true })); } const buttons = [...overlay.querySelectorAll('.choices button, button[data-action]')].filter(visible); if (${JSON.stringify(allResidents.includes(npc) && !captures.has(`report-${npc}`))} && buttons.length === 1 && buttons[0].textContent.trim() === game.ui.finishErrand) return 'report'; if (buttons.length) { if (/^(다시 연결|Reconnect)$/.test(buttons[0].textContent.trim())) return 'retry'; const measured = buttons.filter(b => b.dataset.itemId); const selected = measured.length ? measured[${choiceIndex(scenario)}] : buttons.find(b => b.dataset.action === 'skip') ?? buttons.find(b => /^result-(experiment-close|next|continue)$/.test(b.dataset.action)) ?? buttons[0]; if (!selected) return 'waiting'; selected.click(); return 'acted'; } const p = overlay.querySelector('.panel.continue'); if (p && visible(p)) { p.click(); return 'acted'; } return 'waiting'; } if (!(${canInteract.toString()})(game, v) || v.auto) return 'waiting'; return 'world'; })()`);
      // The report line opens after an ink fetch, so it can appear between the capture check and this click; shoot it here.
      if (action === "report") { await capturePanel(`report-${npc}`); continue; }
      if (action === "world") {
        if (segment === "hub" && !await evaluate(`(() => {
          const { targets } = window.__abraxas.game;
          const routes = [...document.querySelectorAll('.hud-routes button')];
          return routes.length === (targets.length > 1 ? targets.length : 0) &&
            routes.every((b, i) => b.dataset.target === targets[i] && b.textContent && b.offsetHeight >= 48);
        })()`)) throw new Error("Missing or stale guardian directions");
        const forceRest = scenario === "resume" && residents.includes(npc) && !recovery[npc].rest && Object.values(snapshot[npc].objects).includes("player");
        // A step with no dialogue sends its command without a click, so the game can move on between two browser calls. A pass that read an older revision waits and reads again.
        const probe = () => evaluate(`(() => { const { game, village: v } = window.__abraxas, ids = ${JSON.stringify(info.view?.activeTargetIds ?? null)}; if ((game.snapshot?.revision ?? null) !== ${JSON.stringify(snapshot?.revision ?? null)}) return null; const list = (ids ?? [...v.available]).filter(id => v.target(id)); const id = ${forceRest ? JSON.stringify(`${npc}-rest`) : "list.find(id => !id.endsWith('-rest')) ?? list[0]"}; if (!id || !list.includes(id)) return null; return (${worldPointer.toString()})(v, id); })()`);
        let targetInfo = await probe();
        const pointerNpc = !targetInfo ? null : allResidents.includes(npc) ? npc : segment === "hub" ? ({ A: "lumi", B: "moka", C: "echo", D: "or" })[targetInfo.id] : null;
        const wantsPointer = pointerNpc && !pointerEvidence[pointerNpc] && targetInfo.pos?.onScreen;
        if (wantsPointer) {
          // Two probes inside one slow frame would look settled, so each wait also spans rendered frames.
          targetInfo = await settledPointer(probe, async () => { await sleep(200); await frames(); });
        }
        if (!targetInfo) action = "waiting";
        else {
          const usePointer = wantsPointer && targetInfo.pos?.onScreen && targetInfo.hit === targetInfo.id;
          if (wantsPointer && !usePointer) { const mismatch = `${targetInfo.id} -> ${targetInfo.hit ?? "none"}`; if (!pointerMismatches.includes(mismatch)) pointerMismatches.push(mismatch); }
          pendingWalk = { id: targetInfo.id, pointer: !!usePointer, npc: pointerNpc, input: pointerInput(scenario) };
          if (usePointer && pendingWalk.input === "touch") await tap(targetInfo.pos);
          else if (usePointer) { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: targetInfo.pos.x, y: targetInfo.pos.y, button: "left", clickCount: 1 }); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: targetInfo.pos.x, y: targetInfo.pos.y, button: "left", clickCount: 1 }); }
          else await evaluate(`window.__abraxas.village.interactTarget(${JSON.stringify(targetInfo.id)})`);
          action = "acted";
        }
      }
    }
    if (action === "retry") throw new Error(`Reconnect required at ${key}`);
    if (action === "waiting") { if (++stuck > 120) { await shot("zz-stuck"); writeFileSync(join(output, "zz-stuck.json"), JSON.stringify(await evaluate(`(() => { const { game } = window.__abraxas, overlay = document.querySelector('.overlay'); return { segment: game.state?.segment, exploring: game.exploring, menuHidden: game.settingsMenu.hidden, inert: overlay?.inert, reveals: document.querySelectorAll('.fragment-reveal').length, visibility: document.visibilityState, overlay: overlay?.outerHTML.slice(0, 3000) }; })()`), null, 2)); errors.push(`No action available at ${key}`); break; } }
    else stuck = 0;
    await sleep(250);
  }
  if (scenario === "resume" && !reportResponseLossInjected) errors.push("Missing lost report verification");
  if (reached) {
    // Open the first mirror's options without handing anything to the operating system.
    await evaluate(`document.querySelector('[data-action="result-share-first"]')?.click()`);
    await frames();
    if (!await evaluate(`document.querySelector('.mirror-card')?.dataset.mirror === "0" && !!document.querySelector('dialog.mirror-tools[open]')`))
      errors.push("The ending did not open first-mirror sharing");
    else await capturePanel("100-first-mirror-options");
  }
  if (reached) for (const card of [0, 1, 2]) if (!captures.has(`result-card-${card}`)) errors.push(`Missing result card: ${card}`);
  if (!reached && steps > 6000) errors.push("Step limit reached");
} catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
finally {
  stopping = true;
  socket?.close();
  stopChildren();
  await sleep(500);
  try { rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { errors.push(`Temporary cleanup: ${error.message}`); }
  if (!reached && browserLog) errors.push(`Browser stderr: ${browserLog}`);
  const summary = { language: lang, scenario, reached, answersCount: lastSnapshot?.answers?.length ?? null, completed: lastSnapshot?.completedEpisodes ?? [], phases: Object.fromEntries(allResidents.map(id => [id, lastSnapshot?.[id]?.phase ?? null])), recovery, reportResponseLossInjected, pointerEvidence, touchEvidence, interactionEvidence, viewportEvidence, renderStats, pointerMismatches, steps, segments, errors, warnings, abnormalResponses: abnormal, abnormalStatuses, abnormalDetails, captures: output };
  const serialize = () => JSON.stringify(summary, (_key, value) => typeof value === "string" ? value.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted]").replace(/\bdev-[A-Za-z0-9_-]+\b/g, "[redacted]").replace(/(bearer\s+)[^\s]+/ig, "$1[redacted]") : value, 2);
  try { mkdirSync(output, { recursive: true }); writeFileSync(join(output, "run-summary.json"), serialize()); } catch (error) { errors.push(`Summary write: ${error.message}`); }
  console.log(serialize());
}
process.exit(e2eSucceeded(reached, errors, abnormal) ? 0 : 1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
