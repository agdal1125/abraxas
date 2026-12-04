#!/usr/bin/env node
// Renders a title-screen link preview (1200x630) from the real game. Superseded on 2026-12-05: client/public/og.jpg now comes from
// assets/source/marketing/og (build_og.py + compose_og.mjs); this writes the same path, so run it only to go back to the title-screen preview.
// Usage: node scripts/capture-og.mjs   (run from client/; needs Edge or Chrome, or ABRAXAS_BROWSER)
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const client = resolve(import.meta.dirname, "..");
const WIDTH = 1200, HEIGHT = 630, PORT = 5183, DEBUG_PORT = 9383;
const candidates = process.platform === "win32" ? [
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env.LOCALAPPDATA ?? "", "Google/Chrome/Application/chrome.exe"),
] : process.platform === "darwin" ? ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/chromium"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser || !existsSync(browser)) throw new Error("Browser not found; set ABRAXAS_BROWSER to the Edge or Chrome executable");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const children = [];
const start = (command, args) => { const child = spawn(command, args, { cwd: client, stdio: "ignore", windowsHide: true }); children.push(child); return child; };
async function ready(url) {
  for (let i = 0; i < 150; i++) { try { const response = await fetch(url); if (response.ok) return response; } catch { /* Not listening yet. */ } await sleep(200); }
  throw new Error(`${url} did not start`);
}

try {
  start(process.execPath, [join(client, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"]);
  await ready(`http://127.0.0.1:${PORT}/`);
  start(browser, ["--headless=new", `--remote-debugging-port=${DEBUG_PORT}`, "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--user-data-dir=${mkdtempSync(join(tmpdir(), "abraxas-og-"))}`, "about:blank"]);
  const page = (await (await ready(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).find(item => item.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.addEventListener("open", done, { once: true }); socket.addEventListener("error", fail, { once: true }); });
  let id = 0; const pending = new Map();
  socket.addEventListener("message", event => { const message = JSON.parse(event.data); pending.get(message.id)?.(message); pending.delete(message.id); });
  const send = (method, params = {}) => new Promise((done, fail) => { const key = ++id; pending.set(key, message => message.error ? fail(new Error(message.error.message)) : done(message.result)); socket.send(JSON.stringify({ id: key, method, params })); });
  const evaluate = async expression => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

  await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });
  for (let i = 0; i < 300 && !await evaluate("!!window.__abraxas?.game && !!document.querySelector('.overlay.title .panel h1') && !document.querySelector('.is-ready')"); i++) await sleep(200);
  if (!await evaluate("!!document.querySelector('.overlay.title .panel h1')")) throw new Error("Title screen did not load");
  // Keep only the title sign: the start and language buttons mean nothing in a link preview.
  await evaluate("document.querySelectorAll('.overlay.title .panel > :not(h1):not(p), .overlay.title > :not(.panel), .overlay.title button').forEach(node => { node.style.display = 'none'; }); document.fonts.ready.then(() => true)");
  await sleep(3000);
  const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 86, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 1 } });
  const out = join(client, "public/og.jpg");
  writeFileSync(out, Buffer.from(shot.data, "base64"));
  console.log(`wrote ${out}`);
  socket.close();
} finally {
  for (const child of children) child.kill();
}
