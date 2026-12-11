#!/usr/bin/env node
// Motion probe for the motion-polish review: drives the live game on a fixed 60 Hz fake clock and records, per rendered frame,
// positions, headings, painted view and camera, plus cropped frames for a contact strip.
// Needs a dev server, e.g. `node scripts/dev-play.mjs 5183 8183`.
// Usage: node docs/reviews/2026-12-10-motion-polish/probe.mjs --url http://127.0.0.1:5183 --out <dir> --label before
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((all, value, i, list) => (i % 2 ? all : [...all, [value.replace(/^--/, ""), list[i + 1]]]), []));
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(args.url ?? "")) throw new Error("--url must be a local dev server origin");
const out = resolve(args.out ?? "."), label = args.label ?? "run";
mkdirSync(out, { recursive: true });
const browser = process.env.ABRAXAS_BROWSER || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");
const profile = mkdtempSync(join(tmpdir(), "abraxas-probe-"));
const attach = args.attach ? Number(args.attach) : 0;
const chrome = attach ? { pid: 0 } : spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const delay = ms => new Promise(done => setTimeout(done, ms));
const stop = () => { if (!chrome.pid) return; try { if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); else chrome.kill("SIGKILL"); } catch { /* gone */ } };

// Runs inside the page. The recorder samples every rendered frame on a fake clock that advances 1/60 s per frame.
const RECORDER = `(() => {
  const v = window.__abraxas.village;
  if (window.__rec) return true;
  let fake = performance.now();
  performance.now = () => fake;
  v.lastTime = 0;
  const rec = window.__rec = { frames: [], crops: [], every: 3, n: 0, on: false, t0: 0 };
  const draw = v.renderer.render.bind(v.renderer);
  const pc = v.playerCharacter, demiFig = v.demi.figure;
  const view = f => { const uv = f.mesh.geometry.getAttribute('uv'); return { u: +uv.getX(0).toFixed(2), u1: +uv.getX(1).toFixed(2), row: Math.round((1 - uv.getY(0)) / (uv.getY(0) - uv.getY(2))) }; };
  v.renderer.render = (scene, camera) => {
    draw(scene, camera);
    if (rec.on) {
      const A = v.actors.get('A'), af = A?.character?.figure;
      const f = { t: +((fake - rec.t0) / 1000).toFixed(4), x: v.player.position.x, z: v.player.position.z, ry: v.player.rotation.y, ...view(pc.figure), my: pc.figure.mesh.position.y, rz: pc.figure.mesh.rotation.z, cx: v.cameraTarget.x, cz: v.cameraTarget.z, dx: v.demi.object.position.x, dz: v.demi.object.position.z, dry: v.demi.object.rotation.y, dv: view(demiFig), ax: A?.object.rotation.y, av: af ? view(af) : null, auto: !!v.auto, talking: v.talking ?? null };
      rec.frames.push(f);
      if (rec.n++ % rec.every === 0) {
        const p = v.player.position.clone(); p.y = .35; p.project(camera);
        const el = v.renderer.domElement, s = el.width / el.clientWidth, cx = (p.x + 1) / 2 * el.width, cy = (1 - p.y) / 2 * el.height, w = Math.round(110 * s), h = Math.round(110 * s);
        const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.drawImage(el, Math.round(cx - w / 2), Math.round(cy - h * .62), w, h, 0, 0, w, h); rec.crops.push(c);
      }
    }
    fake += 1000 / 60;
  };
  return true;
})()`;

let socket, id = 0; const pending = new Map();
try {
  let port = attach;
  for (let i = 0; i < 200 && !port; i++) { try { port = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch { await delay(100); } }
  if (!port) throw new Error("Browser did not start");
  const target = attach ? (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === "page") : await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id && pending.has(m.id)) { const { done, fail } = pending.get(m.id); pending.delete(m.id); m.error ? fail(new Error(m.error.message)) : done(m.result); } };
  const send = (method, params = {}) => new Promise((done, fail) => { const n = ++id; pending.set(n, { done, fail }); socket.send(JSON.stringify({ id: n, method, params })); });
  const ev = async expression => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const until = async (expression, what, seconds = 120) => { for (let i = 0; i < seconds * 4; i++) { if (await ev(expression).catch(() => false)) return; await delay(250); } throw new Error(`Timed out: ${what}`); };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  if (!attach) {
    await send("Page.navigate", { url: `${args.url}/?quality=0` });
    await until(`[...document.querySelectorAll('.overlay button')].some(b => /^(시작하기|Start)$/.test(b.textContent.trim()))`, "title");
    await ev(`[...document.querySelectorAll('.overlay button')].find(b => /^(시작하기|Start)$/.test(b.textContent.trim())).click()`);
    for (let i = 0; i < 240; i++) { if (await ev(`Boolean(window.__abraxas?.village?.ready)`)) break; await ev(`document.querySelector('[data-action="skip"]')?.click()`); await delay(250); }
    await until(`Boolean(window.__abraxas?.village?.ready)`, "village ready");
  }
  // Clicks through story panels the way the E2E harness does, until the player can walk.
  const advance = `(() => { const { game } = window.__abraxas, overlay = document.querySelector('.overlay'); if (game.exploring) return 'exploring'; const visible = b => !b.disabled && !b.closest('[inert], [hidden]') && b.getClientRects().length && getComputedStyle(b).visibility === 'visible'; const input = [...overlay.querySelectorAll('input')].find(visible); if (input && !input.value) { input.value = 'Abraxas'; input.dispatchEvent(new Event('input', { bubbles: true })); } const buttons = [...overlay.querySelectorAll('.choices button, button[data-action]')].filter(visible); if (buttons.length) { const m = buttons.filter(b => b.dataset.itemId); (m[0] ?? buttons.find(b => b.dataset.action === 'skip') ?? buttons[0]).click(); return 'btn'; } const p = overlay.querySelector('.panel.continue'); if (p && visible(p)) { p.click(); return 'panel'; } return 'wait'; })()`;
  const toExploring = async () => { for (let i = 0; i < 200; i++) { if (await ev(advance) === "exploring") return; await delay(500); } throw new Error("never reached exploration"); };
  await toExploring();
  await ev(`(() => { const s = document.createElement('style'); s.textContent = 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }'; document.head.append(s); return true; })()`);
  await ev(RECORDER);

  // Each scenario: place things, then record until enough 60 Hz frames exist (the page paces itself).
  const run = async (name, setup, done) => {
    await ev(`(() => { const v = window.__abraxas.village, r = window.__rec; r.on = false; r.frames = []; r.crops = []; r.n = 0; ${setup}; r.t0 = performance.now(); r.on = true; return true; })()`);
    await until(`(() => { const r = window.__rec, f = r.frames; return ${done}; })()`, `${name} frames`, 300);
    const data = await ev(`(async () => { const r = window.__rec; r.on = false; const crops = r.crops; const w = crops[0].width, h = crops[0].height; const cols = Math.min(crops.length, 12), rows = Math.ceil(crops.length / cols);
      const strip = new OffscreenCanvas(w * cols, h * rows), g = strip.getContext('2d'); crops.forEach((c, i) => g.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h));
      const blob = await strip.convertToBlob({ type: 'image/webp', quality: .8 }); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
      return { frames: r.frames, strip: btoa(s), every: r.every, cell: [w, h], cols }; })()`);
    writeFileSync(join(out, `${label}-${name}.json`), JSON.stringify({ frames: data.frames, every: data.every, cell: data.cell, cols: data.cols }));
    writeFileSync(join(out, `${label}-${name}.webp`), Buffer.from(data.strip, "base64"));
    console.log(name, data.frames.length, "frames");
  };
  // Back to a known spot with Demi at the player's heels and the player standing.
  const reset = (x, z) => `v.setMoveInput(0, 0); v.teleport(${x}, ${z}); v.demi.reset(v.player.position); v.player.rotation.y = 0;`;
  // Tap a resident from several places: auto-walk, arrival, the resident turning to face the player. Ends 1.5 s after talking begins.
  const afterTalk = "f.length > 1500 || f.length > 0 && f.findIndex(x => x.talking) >= 0 && f.length - f.findIndex(x => x.talking) >= 90";
  for (const [name, from, id] of [["tapA", [-3, 5], "A"], ["tapA2", [5, 8], "A"], ["tapA3", [-8, -5], "A"]]) {
    await run(name, `${reset(...from)}; v.interactTarget('${id}')`, afterTalk);
    await toExploring();
  }
  // Joystick east, then north, then release (start, a turn, a stop). Demi follows.
  await run("stick", `${reset(-3, 5)}; const t0 = performance.now(); const plan = [[0.5, [1, 0]], [1.4, [0, -1]], [2.3, [0, 0]]]; const tick = () => { const s = (performance.now() - t0) / 1000; let cur = [0, 0]; for (const [at, d] of plan) if (s >= at) cur = d; v.setMoveInput(...cur); if (s < 6) requestAnimationFrame(tick); }; requestAnimationFrame(tick)`, "f.length >= 330");
  console.log("done");
} finally { try { socket?.close(); } catch { /* closing */ } stop(); }
