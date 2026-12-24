#!/usr/bin/env node
// Captures dialogue portraits for review: guardian, spirit, wisp, Demi, narration and a measured choice, ko/en, at
// 740x360, 844x390 and desktop, plus large text with reduced motion. Each "after" shot has a "before" twin with the
// portrait removed, and measure.json records whether the dialogue, choices and line count stay identical.
// Needs a running dev server (node scripts/dev-play.mjs <vitePort> <apiPort>); uses the dev hook window.__abraxas.
// Usage: node scripts/capture-dialogue-portraits.mjs <origin> <output-directory> [repo-root] [scene,scene,...]
//   Pass --render in place of repo-root to write model close-ups to a separate review folder.
//   With a scene list only those scenes are captured, at 740x360 and 844x390, into measure-<scenes>.json.
import { spawn, execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [origin = "http://127.0.0.1:5182", outArg = "out", repo = ".", only = ""] = process.argv.slice(2);
const picked = only ? only.split(",") : null;
const out = resolve(outArg); mkdirSync(out, { recursive: true });
const ink = (lang, file, n) => readFileSync(join(repo, `content/ink/${lang}/${file}`), "utf8").split(/\r?\n/)[n - 1].trim();
const choiceText = line => line.replace(/^\*\s*\[/, "").replace(/\s*#.*$/, "").replace(/\]$/, "").trim();
const render = repo === "--render";
if (render && realpathSync.native(out) === realpathSync.native(fileURLToPath(new URL("../client/public/assets/abraxas/portraits/", import.meta.url)))) {
  throw new Error("Choose a separate output folder. Model close-ups must not replace dialogue illustrations.");
}
const viewports = render ? [] : [[740, 360, "740x360"], [844, 390, "844x390"], [1280, 720, "desktop"]];
const candidates = process.platform === "win32" ? [
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
] : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");
const sleep = ms => new Promise(done => setTimeout(done, ms));
const port = 9700 + Math.floor(Math.random() * 200);
const child = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--user-data-dir=${mkdtempSync(join(tmpdir(), "abraxas-portrait-"))}`, "about:blank"], { stdio: "ignore", windowsHide: true });
console.log("browser pid", child.pid);

const scenes = lang => ({
  guardian: { text: ink(lang, "ep_lumi.ink", 45) },
  spirit: { text: ink(lang, "ep_echo.ink", 57) },
  wisp: { text: ink(lang, "prologue.ink", 11) },
  // Demi has no tagged line in the ink yet; this fixture line only exercises the "데미/Demi" speaker path.
  demi: { text: lang === "ko" ? "데미: 멍!" : "Demi: Woof!", demi: true },
  narration: { text: ink(lang, "interlude_1.ink", 18) },
  choice: { text: ink(lang, "ep_lumi.ink", 46), item: "lumi_06", choices: [choiceText(ink(lang, "ep_lumi.ink", 47)), choiceText(ink(lang, "ep_lumi.ink", 49))] },
  // A festival item has no npc: the asking guardian's face is hidden while its choices show (G1, 2026-12-11).
  "festival-choice": { text: ink(lang, "festival.ink", 22), item: "festival_02", choices: [choiceText(ink(lang, "festival.ink", 23)), choiceText(ink(lang, "festival.ink", 25))] },
  "tors-choice": { text: ink(lang, "ep_or.ink", 8), item: "or_01", choices: [choiceText(ink(lang, "ep_or.ink", 9)), choiceText(ink(lang, "ep_or.ink", 11))] },
  "selen-choice": { text: ink(lang, "ep_echo.ink", 8), item: "echo_01", choices: [choiceText(ink(lang, "ep_echo.ink", 9)), choiceText(ink(lang, "ep_echo.ink", 11))] },
});

const measure = `(() => {
  const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
  const panel = document.querySelector('.overlay .panel'), choices = document.querySelector('.overlay .choices'), portrait = document.querySelector('.speaker-portrait'), p = panel?.querySelector('p');
  const lines = p ? Math.round(p.scrollHeight / parseFloat(getComputedStyle(p).lineHeight)) : 0;
  const hidden = portrait ? getComputedStyle(portrait).visibility === 'hidden' || getComputedStyle(portrait).display === 'none' : true;
  const area = [panel, choices, hidden ? null : portrait].filter(Boolean).reduce((s, el) => { const b = el.getBoundingClientRect(); return s + b.width * b.height; }, 0);
  const pOverflow = p ? Math.max(0, p.scrollHeight - p.clientHeight) : 0, panelOverflow = panel ? Math.max(0, panel.scrollHeight - panel.clientHeight) : 0;
  return { panel: r(panel), choices: r(choices), portrait: portrait && !hidden ? r(portrait) : null, file: portrait?.getAttribute('data-portrait') ?? null, cramped: !!portrait?.classList.contains('is-cramped'), lines, pOverflow, panelOverflow, uiShare: +(area / (innerWidth * innerHeight) * 100).toFixed(1), anim: portrait ? getComputedStyle(portrait).animationName : null, choiceHeights: choices ? [...choices.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().height)) : [] };
})()`;

try {
  let pages;
  for (let i = 0; i < 100 && !pages; i++) { try { const res = await fetch(`http://127.0.0.1:${port}/json`); if (res.ok) pages = await res.json(); } catch { await sleep(150); } }
  const page = pages.find(entry => entry.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(done => socket.addEventListener("open", done, { once: true }));
  let id = 0; const pending = new Map();
  socket.addEventListener("message", event => { const m = JSON.parse(event.data); pending.get(m.id)?.(m); pending.delete(m.id); });
  const send = (method, params = {}) => new Promise((done, fail) => { const key = ++id; pending.set(key, m => m.error ? fail(new Error(m.error.message)) : done(m.result)); socket.send(JSON.stringify({ id: key, method, params })); });
  const evaluate = async expression => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const shot = async name => { const { data } = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64")); };
  await send("Page.enable");
  // Do not evaluate in the previous page while Chrome is replacing its execution context.
  async function navigate(url) {
    let timer, listener;
    const ready = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error("Page load timeout")), 60000);
      listener = event => { if (JSON.parse(event.data).method === "Page.loadEventFired") resolve(); };
      socket.addEventListener("message", listener);
    });
    try {
      await Promise.all([ready, send("Page.navigate", { url }).then(({ errorText }) => {
        if (errorText) throw Error(errorText);
      })]);
    } finally {
      clearTimeout(timer);
      socket.removeEventListener("message", listener);
    }
  }
  const report = [];
  for (const [width, height, label] of picked ? viewports.slice(0, 2) : viewports) for (const lang of ["ko", "en"]) for (const large of picked ? [false] : [false, true]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: label !== "desktop", screenOrientation: { type: "landscapePrimary", angle: label !== "desktop" ? 90 : 0 } });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: large ? "reduce" : "no-preference" }] });
    await navigate(`${origin}/`);
    await evaluate(`(async () => { for (let i = 0; i < 300 && !window.__abraxas; i++) await new Promise(d => setTimeout(d, 100)); })()`);
    await sleep(2500);
    await evaluate(`(() => { const { game, village } = window.__abraxas; game.state.lang = ${JSON.stringify(lang)}; document.documentElement.style.setProperty('--body-size', '${large ? 20 : 17}px'); village.setStoryScene?.('interlude'); })()`);
    await sleep(1500);
    for (const [name, scene] of Object.entries(scenes(lang))) {
      if (picked ? !picked.includes(name) : name.endsWith("-choice") || (large && !["choice", "guardian"].includes(name))) continue;
      const buttons = scene.choices ? scene.choices.map(t => `[${JSON.stringify(t)}, () => {}, ${JSON.stringify(scene.item)}]`).join(",") : `[game.ui.next, () => {}]`;
      await evaluate(`(() => { const { game } = window.__abraxas; game.demiRevealed = ${scene.demi ? "true" : "false"}; game.lastPortrait = null; game.panel(${JSON.stringify(scene.text)}, [${buttons}]); })()`);
      await sleep(900);
      const tag = `${label}-${lang}${large ? "-large-reduced" : ""}-${name}`;
      const anim = await evaluate(`document.querySelector('.speaker-portrait') ? getComputedStyle(document.querySelector('.speaker-portrait')).animationName : null`);
      if (large && anim && anim !== "none") throw new Error(`Portrait moves with reduced motion: ${tag}`);
      await shot(`after-${tag}`);
      // Headless software rendering can leave the 200 ms entrance mid-way; measure the settled layout.
      await evaluate(`(() => { const s = document.createElement('style'); s.id = 'no-anim'; s.textContent = '*{animation:none!important}'; document.head.append(s); })()`);
      await sleep(150);
      const after = { ...(await evaluate(measure)), anim };
      await evaluate(`(() => { const s = document.createElement('style'); s.id = 'no-portrait'; s.textContent = '.speaker-portrait{display:none!important}'; document.head.append(s); })()`);
      await sleep(120);
      const before = await evaluate(measure);
      await shot(`before-${tag}`);
      await evaluate(`document.getElementById('no-portrait').remove(); document.getElementById('no-anim').remove()`);
      const same = JSON.stringify([before.panel, before.choices, before.lines]) === JSON.stringify([after.panel, after.choices, after.lines]);
      report.push({ tag, sameLayout: same, after, before: { panel: before.panel, choices: before.choices, lines: before.lines, uiShare: before.uiShare } });
      console.log(tag, same ? "same layout" : "LAYOUT CHANGED", JSON.stringify(after));
    }
  }
  if (render) {
    // Start on the module itself to avoid booting a game or sharing its light uniforms.
    const url = new URL("/scripts/render-portraits.mjs", origin).href;
    await navigate(url);
    const images = await evaluate('import("/scripts/render-portraits.mjs").then(m => m.renderPortraits())');
    for (const [file, data] of Object.entries(images)) {
      if (!/^[a-z][a-z-]*$/.test(file) || !data.startsWith("data:image/webp;base64,")) throw new Error("Invalid portrait");
      const bytes = Buffer.from(data.split(",")[1], "base64");
      writeFileSync(join(out, file + ".webp"), bytes);
      console.log(file, bytes.length);
    }
  } else writeFileSync(join(out, picked ? `measure-${picked.join("-")}.json` : "measure.json"), JSON.stringify(report, null, 2));
  socket.close();
} finally {
  // Headless Chrome leaves helper processes on Windows unless the whole tree is ended.
  if (process.platform === "win32") { try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" }); } catch { child.kill(); } } else child.kill();
}
