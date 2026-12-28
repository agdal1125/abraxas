// Run from the repository root. Generate only local intermediates for Cycles.
// The player comes from the game source. Demi is the game's own GLB: ABRAXAS_DEMI overrides its path.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const folder = dirname(fileURLToPath(import.meta.url));
const out = join(folder, "out", "cast");
const root = resolve("client");
const demi = resolve(process.env.ABRAXAS_DEMI || "client/public/assets/abraxas/actors/demi.glb");
assert.ok(existsSync(demi), "Missing " + demi);
const vite = createRequire(join(root, "package.json")).resolve("vite");
const { createServer } = await import(pathToFileURL(vite).href);
const chrome = process.env.ABRAXAS_BROWSER || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
].find(existsSync);
assert.ok(chrome, "Set ABRAXAS_BROWSER to Chromium");
const blender = process.argv[2] || process.env.ABRAXAS_BLENDER || "blender";
mkdirSync(out, { recursive: true });
const server = await createServer({
  root, configFile: false, cacheDir: join(out, "vite"), server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, appType: "custom",
});
let shader;
try {
  const { sculptActor } = await server.ssrLoadModule("/src/scenes/turn-figures.ts");
  const { turnMaterial } = await server.ssrLoadModule("/src/scenes/turn-rig.ts");
  shader = turnMaterial.fragmentShader;
  const actor = sculptActor("player"), mesh = actor.finish();
  const data = { position: [...mesh.attributes.position.array], index: [...mesh.index.array],
    pigment: [...mesh.attributes.pigment.array], limbs: actor.limbs };
  assert.ok(data.position.every(Number.isFinite));
  writeFileSync(join(out, "player.json"), JSON.stringify(data));
} finally { await server.close(); }
execFileSync(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", join(folder, "unwrap.py"), "--", out, demi],
  { stdio: "inherit", windowsHide: true });
const script = readFileSync(join(folder, "paint.js"), "utf8");
const data = readFileSync(join(out, "player.json"), "utf8");
const page = join(out, "atlas.html");
const body = '<!doctype html><body><script>try{const result=('+script+')('+data+','+JSON.stringify(shader)+');document.body.textContent=JSON.stringify(result)}catch(e){document.body.textContent=e.stack}</script>';
writeFileSync(page, body);
const html = execFileSync(chrome, ["--headless=new", "--disable-extensions", "--no-first-run", "--disable-background-networking",
  "--disable-component-update", "--disable-gpu-shader-disk-cache", "--disable-default-apps", "--disk-cache-size=8388608",
  "--user-data-dir="+join(out, "profile"), "--dump-dom", pathToFileURL(page).href],
  { windowsHide: true, timeout: 180000, maxBuffer: 100*1024*1024, encoding: "utf8" });
const content = html.match(/<body>([\s\S]*)<\/body>/)?.[1] || "";
if (!content.startsWith("{")) throw Error(content.slice(0, 450));
const files = JSON.parse(content);
assert.deepEqual(Object.keys(files), 
  ["rest", "mask", "sleep", "drowsy", "opening", "smile", "gaze", "fond", "gleam"]);
for (const [name, image] of Object.entries(files)) {
  const bytes = Buffer.from(image.split(",")[1], "base64");
  assert.ok(bytes.length > 60000 && bytes.readUInt32BE(0) === 0x89504e47);
  writeFileSync(join(out, "player-" + name + ".png"), bytes);
  console.log("player", name, bytes.length);
}
