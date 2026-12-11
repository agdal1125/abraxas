#!/usr/bin/env node
// Captures the village at fixed spots and phone-landscape sizes for before/after art reviews (G2).
// Needs a dev server already running, e.g. `node scripts/dev-play.mjs 5174 8082`.
// Usage: node scripts/capture-village.mjs --url http://127.0.0.1:5174 --out <dir> [--sizes 740x360,844x390]
//        [--shots <file.json>] [--only name,name] [--show-ui] [--wait 2500] [--format webp|png] [--title] [--stats <file.json>] [--quality 0-3]
// --title also saves the title screen (UI shown) before starting. --stats renders each shot once more with and without the
// shadow pass and writes the draw calls and triangles of each (renderer.info) to a JSON file.
// A shots file is an array of { "name", "x", "z", "mood"?: "waking"|"sanctum"|"festival"|"gate" }.
// Without one, the player stands beside the first placement of each landmark in content/world/village.json.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const LANDMARKS = ["entrance-house", "plaza-hall", "bakery", "library", "smithy", "lake-pavilion", "festival-stage", "memory-gate", "bridge", "tree-round", "tree-layered", "tree-slender", "tree-young", "flower-bed", "rock-large", "bush", "water-reed"];

function parse(argv) {
  const options = { url: "", out: "", sizes: "740x360,844x390", shots: "", only: "", showUi: false, wait: 2500, format: "webp", title: false, stats: "", quality: "0" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--show-ui") { options.showUi = true; continue; }
    if (arg === "--title") { options.title = true; continue; }
    const key = { "--url": "url", "--out": "out", "--sizes": "sizes", "--shots": "shots", "--only": "only", "--wait": "wait", "--format": "format", "--stats": "stats", "--quality": "quality" }[arg];
    if (!key || i + 1 >= argv.length) throw new Error(`Unknown or incomplete option: ${arg}`);
    options[key] = key === "wait" ? Number(argv[++i]) : argv[++i];
  }
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(options.url)) throw new Error("--url must be a local dev server origin, e.g. http://127.0.0.1:5174");
  if (!options.out) throw new Error("--out is required");
  const sizes = options.sizes.split(",").map(size => { const m = /^(\d+)x(\d+)$/.exec(size); if (!m) throw new Error(`Bad size: ${size}`); return { width: Number(m[1]), height: Number(m[2]) }; });
  if (!Number.isFinite(options.wait) || options.wait < 0) throw new Error("--wait must be milliseconds");
  if (!["webp", "png"].includes(options.format)) throw new Error("--format must be webp or png");
  if (!/^[0-3]$/.test(options.quality)) throw new Error("--quality must be a step from 0 to 3");
  return { ...options, sizes };
}

function defaultShots() {
  const map = JSON.parse(readFileSync(join(root, "content/world/village.json"), "utf8"));
  const shots = [{ name: "spawn", x: map.spawn.x, z: map.spawn.z }];
  // The camera looks from the +x+z diagonal, so standing a little toward it keeps the landmark behind the player.
  for (const asset of LANDMARKS) {
    const prop = map.props.find(p => p.asset === asset);
    if (prop) shots.push({ name: asset, x: prop.x + 1.1, z: prop.z + 1.1 });
  }
  return shots;
}

const options = parse(process.argv.slice(2));
let shots = options.shots ? JSON.parse(readFileSync(resolve(options.shots), "utf8")) : defaultShots();
if (options.only) { const keep = new Set(options.only.split(",")); shots = shots.filter(shot => keep.has(shot.name)); }
for (const shot of shots) if (typeof shot.name !== "string" || !/^[\w-]+$/.test(shot.name) || !Number.isFinite(shot.x) || !Number.isFinite(shot.z)) throw new Error(`Bad shot: ${JSON.stringify(shot)}`);
mkdirSync(resolve(options.out), { recursive: true });

const browser = process.env.ABRAXAS_BROWSER || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");
const profile = mkdtempSync(join(tmpdir(), "abraxas-capture-"));
const chrome = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const delay = ms => new Promise(done => setTimeout(done, ms));

function stopBrowser() {
  // A plain kill leaves GPU and renderer children drawing in software; take down the whole tree.
  try { if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); else chrome.kill("SIGKILL"); } catch { /* already gone */ }
}

let socket;
const stats = {};
try {
  let port;
  for (let i = 0; i < 200 && !port; i++) { try { port = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch { await delay(100); } }
  if (!port) throw new Error("Browser did not start");
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0; const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id && pending.has(message.id)) { const { done, fail } = pending.get(message.id); pending.delete(message.id); message.error ? fail(new Error(message.error.message)) : done(message.result); }
  };
  const send = (method, params = {}) => new Promise((done, fail) => { const n = ++id; pending.set(n, { done, fail }); socket.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const until = async (expression, label, seconds = 120) => {
    for (let i = 0; i < seconds * 4; i++) { if (await evaluate(expression).catch(() => false)) return; await delay(250); }
    throw new Error(`Timed out waiting for ${label}`);
  };
  await send("Page.enable"); await send("Runtime.enable");
  for (const size of options.sizes) {
    await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 2, mobile: true });
    // Quality step 0 (the default) keeps full resolution and per-frame shadows even though the software renderer is slow.
    await send("Page.navigate", { url: `${options.url}/?quality=${options.quality}` });
    await until(`[...document.querySelectorAll('.overlay button')].some(b => /^(시작하기|Start)$/.test(b.textContent.trim()))`, "title");
    const save = async name => {
      // WebP keeps review folders small enough to commit; PNG stays available for pixel comparisons.
      const { data } = await send("Page.captureScreenshot", options.format === "webp" ? { format: "webp", quality: 85 } : { format: "png" });
      const file = join(resolve(options.out), `${name}-${size.width}x${size.height}.${options.format}`);
      writeFileSync(file, Buffer.from(data, "base64"));
      console.log(file);
    };
    if (options.title) { await delay(options.wait * 2); await save("title"); }
    await evaluate(`[...document.querySelectorAll('.overlay button')].find(b => /^(시작하기|Start)$/.test(b.textContent.trim())).click()`);
    for (let i = 0; i < 240; i++) {
      if (await evaluate(`Boolean(window.__abraxas?.village?.ready)`)) break;
      await evaluate(`document.querySelector('[data-action="skip"]')?.click()`);
      await delay(250);
    }
    await until(`Boolean(window.__abraxas?.village?.ready)`, "village ready");
    if (!options.showUi) await evaluate(`(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; } .overlay, .game-controls, .hud, [class*="hud"], [class*="toast"] { visibility: hidden !important; }'; document.head.append(s); return true; })()`);
    for (const shot of shots) {
      await evaluate(`(() => { const v = window.__abraxas.village; v.teleport(${shot.x}, ${shot.z}); ${shot.mood ? `v.lights.setMood(${JSON.stringify(shot.mood)});` : ""} return true; })()`);
      await delay(options.wait);
      await save(shot.name);
      if (options.stats) stats[`${shot.name}-${size.width}x${size.height}`] = await evaluate(`(() => {
        const v = window.__abraxas.village, r = v.renderer, auto = r.shadowMap.autoUpdate, read = () => ({ calls: r.info.render.calls, triangles: r.info.render.triangles });
        r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.render(v.scene, v.camera); const main = read();
        r.shadowMap.needsUpdate = true; r.render(v.scene, v.camera); const all = read();
        r.shadowMap.autoUpdate = auto;
        const d = v.nature?.debug;
        return { main, shadow: { calls: all.calls - main.calls, triangles: all.triangles - main.triangles }, layers: d ? { grass: { drawn: d.grass, total: d.grassTotal }, ...d.layers } : undefined };
      })()`);
    }
  }
  if (options.stats) writeFileSync(resolve(options.stats), JSON.stringify(stats, null, 2) + "\n");
} finally {
  try { socket?.close(); } catch { /* closing */ }
  stopBrowser();
}
