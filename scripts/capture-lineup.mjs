#!/usr/bin/env node
// Saves a contact sheet of the actors for before/after art reviews (G2), drawn with the game's meshes and shader.
// Needs a dev server already running, e.g. `node scripts/dev-play.mjs 5174 8082`.
// Usage: node scripts/capture-lineup.mjs <origin> <out.webp> [options as JSON, see client/scripts/render-lineup.mjs]
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const [origin, out, options = "{}"] = process.argv.slice(2);
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin ?? "") || !out) throw new Error("Usage: capture-lineup.mjs <local origin> <out.webp> [json]");
const browser = process.env.ABRAXAS_BROWSER || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");
const profile = mkdtempSync(join(tmpdir(), "abraxas-lineup-"));
const chrome = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const delay = ms => new Promise(done => setTimeout(done, ms));
let socket;
try {
  let port;
  for (let i = 0; i < 200 && !port; i++) { try { port = Number(readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); } catch { await delay(100); } }
  if (!port) throw new Error("Browser did not start");
  // The module URL itself is a blank page on the right origin: no game boots and no light uniforms are shared.
  const page = `${origin}/scripts/render-lineup.mjs`;
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${page}`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  await delay(800);
  const reply = new Promise(done => { socket.onmessage = ({ data }) => done(JSON.parse(data)); });
  const expression = `import("/scripts/render-lineup.mjs").then(m => m.renderLineup(${JSON.stringify(JSON.parse(options))}))`;
  socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } }));
  const { result, error } = await reply;
  if (error || result.exceptionDetails) throw new Error(error?.message ?? result.exceptionDetails.exception?.description);
  const { image, triangles } = result.result.value;
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), Buffer.from(image.split(",")[1], "base64"));
  console.log(out, JSON.stringify(triangles));
} finally {
  socket?.close();
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* already gone */ } } else chrome.kill("SIGKILL");
}
