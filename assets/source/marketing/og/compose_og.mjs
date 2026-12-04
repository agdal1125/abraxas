#!/usr/bin/env node
// Lays the wordmark and the title screen subtitle over the Blender backdrop and writes the link preview image.
// Usage: node compose_og.mjs <backdrop.png> [out.jpg]   (default out: client/public/og.jpg; needs Chrome or Edge)
// Text is drawn in a headless browser so it uses the game's own Pretendard font; no npm package is needed.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const [backdropArg, outArg = join(root, "client/public/og.jpg")] = process.argv.slice(2);
if (!backdropArg) throw new Error("Usage: node compose_og.mjs <backdrop.png> [out.jpg]");
const backdrop = `data:image/png;base64,${readFileSync(resolve(backdropArg)).toString("base64")}`;
// The preview says no more than the title screen does.
const subtitle = JSON.parse(readFileSync(join(root, "content/i18n/ko/ui.json"), "utf8")).title.subtitle;
const fontPage = pathToFileURL(join(root, "client/public/fonts/pretendard/LICENSE.txt")).href;

const candidates = process.platform === "win32" ? [
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
] : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const port = 9100 + Math.floor(Math.random() * 150);
const profile = mkdtempSync(join(tmpdir(), "abraxas-og-"));
const child = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, "--disable-extensions", "--allow-file-access-from-files", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });

// Runs in the page: backdrop, a soft night vignette behind the text, then the wordmark and the subtitle in two lines.
const draw = `(async () => {
  await new Promise(done => { const link = document.createElement("link"); link.rel = "stylesheet"; link.href = "pretendardvariable-dynamic-subset.css"; link.onload = done; document.head.append(link); });
  const subtitle = ${JSON.stringify(subtitle)};
  await Promise.all([700, 500].map(weight => document.fonts.load(weight + " 40px 'Pretendard Variable'", "Abraxas" + subtitle)));
  const image = new Image(); image.src = ${JSON.stringify(backdrop)}; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 630;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, 1200, 630);
  const shade = ctx.createRadialGradient(170, 110, 20, 170, 110, 420);
  shade.addColorStop(0, "rgba(13,11,32,0.62)"); shade.addColorStop(1, "rgba(13,11,32,0)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, 1200, 630);
  const edge = ctx.createLinearGradient(0, 630, 0, 470);
  edge.addColorStop(0, "rgba(9,8,22,0.45)"); edge.addColorStop(1, "rgba(9,8,22,0)");
  ctx.fillStyle = edge; ctx.fillRect(0, 470, 1200, 160);

  const x = 58;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.shadowColor = "rgba(8,6,20,0.7)"; ctx.shadowBlur = 18;
  ctx.font = "700 66px 'Pretendard Variable'"; ctx.fillStyle = "#F6F3FC";
  ctx.fillText("Abraxas", x, 96);
  // A thin gold rule and star under the wordmark, the same gold as the share card.
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#E7C46A"; ctx.fillRect(x + 2, 116, 132, 2);
  ctx.beginPath(); const sx = x + 150, sy = 117, r = 8;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, d = i % 2 ? r * 0.32 : r; ctx.lineTo(sx + Math.cos(a) * d, sy + Math.sin(a) * d); }
  ctx.closePath(); ctx.fill();
  ctx.shadowColor = "rgba(8,6,20,0.8)"; ctx.shadowBlur = 12;
  ctx.font = "500 23px 'Pretendard Variable'"; ctx.fillStyle = "#E4DEF2";
  const words = subtitle.split(" "), cut = 3; // "...깨어나" / "나의 우주가 ... 여정"
  ctx.fillText(words.slice(0, cut).join(" "), x + 2, 154);
  ctx.fillText(words.slice(cut).join(" "), x + 2, 184);
  return canvas.toDataURL("image/jpeg", 0.88);
})()`;

try {
  let pages;
  for (let i = 0; i < 100 && !pages; i++) { try { const res = await fetch(`http://127.0.0.1:${port}/json`); if (res.ok) pages = await res.json(); } catch { await sleep(150); } }
  const page = pages?.find(entry => entry.type === "page");
  if (!page) throw new Error("CDP page not found");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.addEventListener("open", done, { once: true }); socket.addEventListener("error", fail, { once: true }); });
  let id = 0; const pending = new Map();
  socket.addEventListener("message", event => { const message = JSON.parse(event.data); pending.get(message.id)?.(message); pending.delete(message.id); });
  const send = (method, params = {}) => new Promise((done, fail) => { const key = ++id; pending.set(key, message => message.error ? fail(new Error(message.error.message)) : done(message.result)); socket.send(JSON.stringify({ id: key, method, params })); });
  await send("Page.enable");
  // The font stylesheet loads its files relative to this page, so the page sits in the font folder.
  await send("Page.navigate", { url: fontPage });
  await sleep(600);
  const result = await send("Runtime.evaluate", { expression: draw, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  const url = result.result.value;
  writeFileSync(resolve(outArg), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  console.log(`wrote ${resolve(outArg)}`);
  socket.close();
} finally {
  child.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Left in the temp directory. */ }
}
