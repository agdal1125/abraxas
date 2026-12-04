#!/usr/bin/env node
// Renders the 1080×1350 share card for every archetype with the game's own drawing code, for art review.
// Needs a running dev server (node scripts/dev-play.mjs <vitePort> <apiPort>), which serves the TypeScript modules.
// Usage: node scripts/render-share-cards.mjs <origin> <output-directory> [ko|en] [code ...]
// Sample lines are the archetype's own pole lines; values and mirror lines are fixed samples, not a real play.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [origin = "http://127.0.0.1:5173", outArg = join(root, ".e2e", "share-cards"), lang = "ko", ...only] = process.argv.slice(2);
const out = resolve(outArg);
const ui = JSON.parse(readFileSync(join(root, "content", "i18n", lang, "ui.json"), "utf8"));
const codes = only.length ? only : Object.keys(ui.result.archetypes);
const modifiers = ["today", "between", "tomorrow"];
const cards = codes.map((code, i) => ({
  name: code,
  card: {
    emblem: code,
    title: ui.result.archetypes[code],
    first: `${ui.result.title} · ${ui.result.first}`,
    modifier: ui.result.modifier[modifiers[i % 3]],
    lines: ["A", "B", "C", "D"].map((axis, at) => ui.result.poles[axis][code[at] === "OHVG"[at] ? "plus" : "minus"]),
    valuesLabel: ui.result.values,
    values: ["조화", "성취", "안전"].map(value => ui.result.valueNames[value]).join(" · "),
    mirrorSummary: [`${ui.result.resonance.guardianLabel}: ${ui.npc.lumi} · ${ui.result.archetypes.IHVC}`, `${ui.result.ideal.chosenLabel}: ${ui.npc.echo} · ${ui.confession.aura.shelter}`],
    disclaimer: ui.result.disclaimer,
  },
}));

const candidates = process.platform === "win32" ? [
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
  join(process.env.LOCALAPPDATA ?? "", "Google/Chrome/Application/chrome.exe"),
] : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const port = 9300 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), "abraxas-share-"));
const child = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, "--disable-extensions", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });
mkdirSync(out, { recursive: true });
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
  const evaluate = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text); return result.result.value; };

  await send("Page.enable");
  // Any same-origin page will do: the dev server resolves the module imports below.
  await send("Page.navigate", { url: `${origin}/fonts/pretendard/LICENSE.txt` });
  await sleep(800);
  await evaluate(`new Promise(done => { const link = document.createElement("link"); link.rel = "stylesheet"; link.href = "/fonts/pretendard/pretendardvariable-dynamic-subset.css"; link.onload = done; document.head.append(link); })`);
  const pngs = [];
  for (const { name, card } of cards) {
    const url = await evaluate(`(async () => {
      const { drawShareCard } = await import("/src/ui/share-card.ts");
      const card = ${JSON.stringify(card)};
      const text = Object.values(card).flat().join("") + "Abraxas";
      await Promise.all([500, 600, 700, 800].map(weight => document.fonts.load(weight + " 40px 'Pretendard Variable'", text)));
      const canvas = document.createElement("canvas"); canvas.width = 1080; canvas.height = 1350;
      drawShareCard(canvas.getContext("2d"), card);
      return canvas.toDataURL("image/png");
    })()`);
    writeFileSync(join(out, `share-${name}.png`), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    pngs.push(url);
  }
  // Contact sheet: every card at quarter size, four to a row, to compare them side by side.
  const sheet = await evaluate(`(async () => {
    const urls = ${JSON.stringify(pngs)}, cols = 4, w = 270, h = 337, gap = 10;
    const rows = Math.ceil(urls.length / cols), canvas = document.createElement("canvas");
    canvas.width = cols * w + (cols + 1) * gap; canvas.height = rows * h + (rows + 1) * gap;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#0d0b18"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const [i, url] of urls.entries()) { const image = new Image(); image.src = url; await image.decode(); ctx.drawImage(image, gap + (i % cols) * (w + gap), gap + Math.floor(i / cols) * (h + gap), w, h); }
    return canvas.toDataURL("image/png");
  })()`);
  writeFileSync(join(out, "share-sheet.png"), Buffer.from(sheet.slice(sheet.indexOf(",") + 1), "base64"));
  console.log(`Rendered ${cards.length} share cards to ${out}`);
  socket.close();
} finally {
  child.kill();
  await sleep(300);
  // Chrome on Windows can hold the profile for a moment after it exits; a leftover temp folder is harmless.
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Left in the temp directory. */ }
}
