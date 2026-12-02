// Captures assets/source/cinematics/prelude-v4/title/%06d.png from title.html using headless Chrome/Edge CDP.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "title");
const htmlUrl = pathToFileURL(join(here, "title.html")).href;
const DEBUG_PORT = 9389;

const candidates = process.platform === "win32" ? [
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
  join(process.env.LOCALAPPDATA ?? "", "Google/Chrome/Application/chrome.exe"),
] : process.platform === "darwin" ? [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];

const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser || !existsSync(browser)) throw new Error("Browser not found for title capture");

const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "abraxas-title-v4-"));
mkdirSync(outDir, { recursive: true });

const child = spawn(browser, [
  "--headless=new",
  `--remote-debugging-port=${DEBUG_PORT}`,
  "--disable-extensions",
  "--allow-file-access-from-files",
  `--user-data-dir=${profile}`,
  "about:blank",
], { stdio: "ignore", windowsHide: true });

try {
  let pages;
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`);
      if (res.ok) { pages = await res.json(); break; }
    } catch {}
    await sleep(150);
  }
  const page = pages?.find(p => p.type === "page");
  if (!page) throw new Error("CDP page not found");

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.addEventListener("open", done, { once: true });
    socket.addEventListener("error", fail, { once: true });
  });

  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const send = (method, params = {}) => new Promise((done, fail) => {
    const key = ++id;
    pending.set(key, msg => msg.error ? fail(new Error(msg.error.message)) : done(msg.result));
    socket.send(JSON.stringify({ id: key, method, params }));
  });
  const evaluate = async expr => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: htmlUrl });
  await sleep(600);
  const meta = await evaluate("window.READY");
  const frames = meta?.frames ?? 32;
  for (let f = 0; f < frames; f++) {
    const dataUrl = await evaluate(`window.captureFrame(${f})`);
    const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    const filename = join(outDir, `${String(f).padStart(6, "0")}.png`);
    writeFileSync(filename, Buffer.from(base64, "base64"));
  }
  console.log(`Captured ${frames} title frames to ${outDir}`);
  socket.close();
} finally {
  child.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
