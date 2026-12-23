// Produce a local, fully offline before/after viewer. Neither copy of the cast goes into the game build.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { build } from "vite";

const [previous, target] = process.argv.slice(2);
assert.ok(previous && target, "node client/scripts/cast-review/build.mjs <previous worktree> <new viewer.html>");
const root = resolve(import.meta.dirname, "../.."), before = resolve(previous, "client");
assert.notEqual(root, before);
for (const part of ["quadrupeds", "figures", "tors", "birds", "residents", "anvil", "drifter", "little"]) {
  const source = dir => readFileSync(join(dir, "src/scenes/turn-" + part + ".ts"), "utf8").replaceAll("\r\n", "\n");
  assert.ok(source(root) !== source(before), "Expected the previous cast for turn-" + part + ".ts");
}
const file = resolve(target);
assert.match(file, /\.html$/i);
const art = join(root, "../docs/reviews/2026-12-24-cast/portraits-1216");
const data = f => "data:image/webp;base64," + readFileSync(f).toString("base64");
const actors = [
  ["demi","데미"], ["sola","솔라"], ["pomu","포무"], ["selen","셀렌"], ["tors","토르스"],
  ["wisp","문지기령"], ["hearth","온기 정령"], ["garland","빛줄 정령"], ["archive","서고 정령"],
  ["shore","물가 정령"], ["anvil","모루 정령"], ["drifter","유랑 정령"],
  ["little-a","씨앗 정령"], ["little-b","물방울 정령"],
].map(([id, name]) => ({
  id, name, reference: id === "drifter" ? null : data(join(art, id + ".webp")),
  portrait: id === "drifter" ? null : data(join(root, "public/assets/abraxas/portraits", id + ".webp")),
  tucked: id === "pomu" ? data(join(root, "public/assets/abraxas/portraits/pomu-tucked.webp")) : null,
}));
const result = await build({
  root, logLevel: "error", configFile: false, publicDir: false,
  resolve: { dedupe: ["three"], alias: { "previous-cast": join(before, "src/scenes") } },
  define: { CAST_DATA: JSON.stringify(actors) },
  build: {
    write: false, target: "es2022",
    lib: { entry: join(import.meta.dirname, "viewer.js"), formats: ["iife"], name: "CastReview" },
  },
});
const chunks = [result].flat().flatMap(bundle => bundle.output);
assert.equal(chunks.length, 1);
assert.equal(chunks[0].type, "chunk");
const read = f => readFileSync(f, "utf8");
const markup = read(join(import.meta.dirname, "viewer.html"));
const license = read(join(root, "node_modules/three/LICENSE"));
const html = markup.replace("<!-- source -->", () => "<!--\n" + license + "\n-->\n<script>" +
  chunks[0].code.replaceAll(/<\/script/gi, "<\\/script") + "</script>");
assert.ok(!html.includes("<!-- source -->") && !html.includes(root.replaceAll("\\", "/")));
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, html, { flag: "wx" });
console.log(file, actors.length, Buffer.byteLength(html));
