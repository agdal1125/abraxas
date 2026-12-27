#!/usr/bin/env node
// Run against a local development server with a fresh browser profile.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const [, , url, out, mode] = process.argv;
const memory = mode === "--memory";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url) || !out || (mode && !memory && mode !== "--starlit"))
  throw new Error("Usage: node render.mjs http://127.0.0.1:5292 .staging/frames [--memory|--starlit]");
mkdirSync(resolve(out), {recursive:true});

const browser = process.env.ABRAXAS_BROWSER || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");
const profile = mkdtempSync(join(tmpdir(), "abraxas-capture-"));
const chrome = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", ...(process.platform==="win32"?["--use-angle=d3d11"]:[]), "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore", windowsHide:true });
const delay = ms => new Promise(done => setTimeout(done, ms));

function stopBrowser() {
  // A plain kill leaves GPU and renderer children drawing in software; take down the whole tree.
  try { if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); else chrome.kill("SIGKILL"); } catch { /* already gone */ }
}

let socket;
async function render() {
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
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.bringToFront");

  async function title(width, height, deviceScaleFactor) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor, mobile:true });
    await send("Page.navigate", { url: url + '/?quality=0' });
    // The title already loads the full village. Never start a playthrough for a capture.
    await until("window.__abraxas?.village?.ready && document.querySelector('.title .is-primary') && !document.querySelector('.loading-screen')", "village ready");
    await evaluate("document.fonts.ready.then(() => true)");
    await evaluate('cancelAnimationFrame(window.__abraxas.village.frame)');
  }
  if (mode === "--starlit") {
    const {capture} = await import("../starlit/capture.mjs");
    await title(800, 450, 1);
    return capture({evaluate, out});
  }
  if (memory) {
    const {capture} = await import("../first-memory/capture.mjs");
    await title(768, 432, 2.5);
    await capture({evaluate, send, out});
    await send("Page.navigate", {url:"about:blank"});
    await until("location.href === 'about:blank'", "village closed");
  }
  await title(960, 540, 2);
  const frames = memory ? join(out, "title") : out;
  mkdirSync(frames, {recursive:true});
  const film = readFileSync(new URL("./film.js", import.meta.url),"utf8");
  const dimensions = await evaluate("("+film+")({width:1920,outroOnly:" + memory + "})");
  if (dimensions.width !== 1920 || dimensions.height !== 1080) throw new Error("Wrong canvas size");
  for (let i = memory ? 798 : 0; i < 900; i++) {
    const file = join(frames, String(i).padStart(4, "0") + ".jpg");
    for (let attempt = 0; ; attempt++) {
      const img = await evaluate("draw(" + i + ")");
      if (!img.startsWith("data:image/jpeg;base64,")) throw new Error("Invalid frame " + i);
      const bytes = Buffer.from(img.split(",")[1], "base64");
      // shortcut: a blank 1080p readback is 13 KB and these scenes exceed 390 KB. Revisit for fades to black.
      if (bytes.length >= 32768 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9) {
        writeFileSync(file, bytes);
        break;
      }
      if (attempt === 2) throw new Error("Empty or truncated capture at frame " + i);
      console.warn("Retrying frame", i);
      await delay(100);
    }
    if ((i+1)%90===0) console.log("Frames",i+1,"/ 900");
  }
}

try {
  await render();
} finally {
  try { socket?.close(); } catch { /* closing */ }
  stopBrowser();
  const owned = resolve(profile);
  if (dirname(owned) === resolve(tmpdir()) && /^abraxas-capture-[a-zA-Z0-9]{6}$/.test(basename(owned))) {
    try { rmSync(owned,{recursive:true,force:true,maxRetries:4}); } catch { console.warn('Browser profile still open:', owned); }
  }
}
