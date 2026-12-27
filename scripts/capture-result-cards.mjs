#!/usr/bin/env node
// Captures the three mirror result cards in the running game at phone landscape sizes, for art review.
// Needs a running dev server (node scripts/dev-play.mjs <vitePort> <apiPort>); it uses the dev hook window.__abraxas.
// It does not play the game: it scores a fixed answer pattern with the game's own scoring code, puts that result on the
// game as a server snapshot would, and opens the result cards. Full-play evidence comes from scripts/e2e-play.mjs.
// Usage: node scripts/capture-result-cards.mjs <origin> <output-directory> [ko|en] [strong|boundary]
//   strong: every main axis far from zero (second mirror differs from the first). boundary: every axis near zero.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [origin = "http://127.0.0.1:5173", outArg = ".e2e/result-cards", lang = "ko", pattern = "strong"] = process.argv.slice(2);
const out = resolve(outArg);
const viewports = [[568, 320], [740, 360], [844, 390]];
// Moments of the entrance, in ms after the card opens: landing, emblem drawing, stars, name, settled.
const frames = [60, 260, 520, 760, 1400];

const candidates = process.platform === "win32" ? [
  join(process.env.PROGRAMFILES ?? "C:/Program Files", "Google/Chrome/Application/chrome.exe"),
  join(process.env["PROGRAMFILES(X86)"] ?? "C:/Program Files (x86)", "Microsoft/Edge/Application/msedge.exe"),
] : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
const browser = process.env.ABRAXAS_BROWSER || candidates.find(existsSync);
if (!browser) throw new Error("Browser not found; set ABRAXAS_BROWSER");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const port = 9700 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), "abraxas-result-"));
const child = spawn(browser, ["--headless=new", `--remote-debugging-port=${port}`, "--disable-extensions", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });
mkdirSync(out, { recursive: true });

const setup = `(async () => {
  for (let i = 0; i < 200 && !window.__abraxas; i++) await new Promise(done => setTimeout(done, 100));
  const { data } = await import("/src/content.ts");
  const { score } = await import("/src/core/scoring/index.ts");
  const { resonantPartner } = await import("/src/core/reflection.ts");
  const plus = item => (item.picks.a?.w[item.axis] ?? 0) > 0 ? "a" : "b", minus = item => plus(item) === "a" ? "b" : "a";
  const want = ${JSON.stringify(pattern)} === "strong" ? { A: minus, B: plus, C: minus, D: plus, E: plus } : {};
  const flips = {};
  const answers = [...data.items, ...data.tiebreakers].map(item => ({ id: item.id, pick: (want[item.axis] ?? ((flips[item.axis] = !flips[item.axis]) ? plus : minus))(item) }));
  const result = score({ playId: "p", log: answers, completedErrands: ["lumi", "moka", "echo", "or"] }, data);
  const partner = resonantPartner(result.s, result.type, data);
  const { game, village } = window.__abraxas;
  game.state.lang = ${JSON.stringify(lang)};
  village.setStoryScene("confession"); village.setDemiMode("sit");
  game.snapshot = { playId: "p", answers, festivalCompanion: "moka",
    confession: { npcId: "echo", idealAura: "shelter", idealBond: "horizon", reason: "drawn", outcome: partner.resonantNpcId === "echo" ? "aligned" : "crossed" },
    result: { type: result.type, modifier: result.modifier, resonantNpcId: partner.resonantNpcId, resonantType: partner.resonantType, npcTypes: { lumi: "OHVG", moka: "OHKC", echo: "ILVC", or: "ILKG" } } };
  return { type: result.type, resonantType: partner.resonantType, resonantNpcId: partner.resonantNpcId };
})()`;
// Long readings may scroll. The disclaimer and touch targets must always be visible.
const measure = `(() => {
  const card = document.querySelector(".mirror-card"), text = card.querySelector(".mirror-text"), actions = [...document.querySelectorAll(".mirror-actions button")];
  const r = card.getBoundingClientRect(), footer = card.querySelector(".mirror-disclaimer").getBoundingClientRect();
  const inside = b => b.top >= 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
  const disclaimerVisible = inside(footer) && footer.height > 0 && footer.bottom <= r.bottom && footer.top >= text.getBoundingClientRect().bottom;
  const recall = card.querySelector('[data-action="result-moments"]');
  if (recall) actions.push(recall);
  const actionsVisible = (card.dataset.mirror === "0") === !!recall && actions.length > 0 && actions.every(button => {
    const b = button.getBoundingClientRect();
    // The decorative halo extends past the button. Both its label and the glass must be tappable.
    const targets = button === recall ? [button.querySelector(".mirror-recall"), button.querySelector(".mirror-inlay")] : [button];
    return inside(b) && b.width >= 48 && b.height >= 48 && targets.every(target => {
      if (!target) return false;
      const box = target.getBoundingClientRect();
      return inside(box) && box.width > 0 && box.height > 0 && target.scrollWidth <= target.clientWidth + 1 &&
        button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    });
  });
  return { card: [Math.round(r.top), Math.round(r.bottom)], textOverflow: Math.max(0, text.scrollHeight - text.clientHeight), disclaimerVisible, actionsVisible, viewport: [innerWidth, innerHeight, devicePixelRatio] };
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
  const evaluate = async expression => { const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text); return result.result.value; };
  const shot = async name => { const { data } = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64")); };

  await send("Page.enable");
  const report = { origin, lang, pattern, cards: [] };
  for (const [width, height] of viewports) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: "landscapePrimary", angle: 90 } });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
    await send("Page.navigate", { url: `${origin}/` });
    await sleep(1500);
    report.result = await evaluate(setup);
    await sleep(2500);
    for (const card of [0, 1, 2]) {
      await evaluate(`window.__abraxas.game.result(${card})`);
      // The 3D scene makes each capture slow, so entrance frames are taken with the card's animations paused at a set time.
      if (width === 740 && card === 0) {
        for (const at of frames.slice(0, -1)) { await evaluate(`document.querySelector(".overlay").getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = ${at}; })`); await shot(`${lang}-${width}x${height}-card${card}-t${at}`); }
        await evaluate(`document.querySelector(".overlay").getAnimations({ subtree: true }).forEach(a => a.play())`);
      }
      await sleep(frames.at(-1));
      await shot(`${lang}-${width}x${height}-card${card}`);
      report.cards.push({ width, height, index: card, ...await evaluate(measure) });
    }
    // The same first card with reduced motion: everything is in its final place at once.
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate(`window.__abraxas.game.result(0)`);
    await sleep(60);
    await shot(`${lang}-${width}x${height}-card0-reduced-motion`);
  }
  writeFileSync(join(out, `${lang}-${pattern}-report.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  socket.close();
  if (report.cards.some(card => !card.disclaimerVisible || !card.actionsVisible)) throw new Error("A mirror disclaimer or action is obscured");
} finally {
  child.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Left in the temp directory. */ }
}
