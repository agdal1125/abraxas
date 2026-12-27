#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(client, "..");
const json = file => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const manifest = json("content/assets/manifest.json").assets;
const map = json("content/world/village.json");
const metadata = json("assets/source/environment/asset-metadata.json").assets;
// The original file counts set fixed totals, including alternate versions of carried objects.
const triangleLimits = {
  "moka-errand": 6300, "residents-errands/lumi": 5600, "residents-errands/echo": 1400, "residents-errands/or": 6300
};
for (const [set, limit] of Object.entries(triangleLimits)) {
  const { assets } = json(`assets/source/${set}/asset-metadata.json`);
  const pieces = Object.values(assets);
  // Curved hand props can borrow from flat puzzle pieces in the same errand.
  const triangles = pieces.reduce((total, p) => total + p.triangles, 0);
  assert(triangles <= limit, `${set}: errand triangle budget exceeded`);
  console.log(`${set}: ${triangles}/${limit} triangles`);
  Object.assign(metadata, assets);
}

function parseGlb(data, clips = []) {
  assert(data.length >= 20 && data.readUInt32LE(0) === 0x46546c67 && data.readUInt32LE(4) === 2 && data.readUInt32LE(8) === data.length, "invalid GLB header");
  const jsonLength = data.readUInt32LE(12);
  assert(data.readUInt32LE(16) === 0x4e4f534a && jsonLength % 4 === 0 && 20 + jsonLength + 8 <= data.length, "invalid JSON chunk");
  const gltf = JSON.parse(data.subarray(20, 20 + jsonLength).toString("utf8"));
  const binOffset = 20 + jsonLength, binLength = data.readUInt32LE(binOffset);
  assert(data.readUInt32LE(binOffset + 4) === 0x004e4942 && binOffset + 8 + binLength === data.length, "invalid binary chunk");
  assert(gltf.asset?.version === "2.0" && gltf.buffers?.length === 1 && gltf.buffers[0].byteLength <= binLength, "invalid glTF buffer");
  for (const clip of clips) assert(gltf.animations?.some(animation => animation.name === clip), `missing clip ${clip}`);
  return { gltf, bin: data.subarray(binOffset + 8) };
}

assert.throws(() => parseGlb(Buffer.alloc(20)), /invalid GLB header/);
const sample = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, buffers: [{ byteLength: 0 }] }).padEnd(64));
const fixture = Buffer.alloc(20 + sample.length + 8);
fixture.writeUInt32LE(0x46546c67, 0); fixture.writeUInt32LE(2, 4); fixture.writeUInt32LE(fixture.length, 8);
fixture.writeUInt32LE(sample.length, 12); fixture.writeUInt32LE(0x4e4f534a, 16); sample.copy(fixture, 20);
fixture.writeUInt32LE(0x004e4942, 24 + sample.length);
assert.throws(() => parseGlb(fixture, ["walk"]), /missing clip walk/);

const context = { module: { exports: {} }, exports: {}, console, WebAssembly, TextDecoder, TextEncoder };
// The deployed decoder, so a bad copy in public/ fails here instead of in the browser.
const decoderDir = path.join(client, "public", "assets", "abraxas", "decoders");
vm.runInNewContext(fs.readFileSync(path.join(decoderDir, "draco_wasm_wrapper.js"), "utf8"), context);
const draco = await context.module.exports({ wasmBinary: fs.readFileSync(path.join(decoderDir, "draco_decoder.wasm")) });
const decoder = new draco.Decoder();
// Decodes every primitive, so a truncated or mismatched stream fails here instead of in the browser.
function countTriangles(gltf, bin) {
  let triangles = 0;
  for (const mesh of gltf.meshes ?? []) for (const primitive of mesh.primitives) {
    assert((primitive.mode ?? 4) === 4, "unsupported primitive");
    const ext = primitive.extensions?.KHR_draco_mesh_compression;
    assert(ext, "missing Draco compression");
    const view = gltf.bufferViews[ext.bufferView];
    assert(view && view.buffer === 0 && (view.byteOffset ?? 0) + view.byteLength <= bin.length, "invalid Draco buffer view");
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const input = new draco.DecoderBuffer(); input.Init(new Int8Array(bytes), bytes.length);
    const geometry = new draco.Mesh();
    try {
      const status = decoder.DecodeBufferToMesh(input, geometry);
      assert(status.ok(), `Draco decode failed: ${status.error_msg()}`);
      assert(geometry.num_faces() * 3 === gltf.accessors[primitive.indices].count, "index count mismatch");
      triangles += geometry.num_faces();
    } finally { draco.destroy(geometry); draco.destroy(input); }
  }
  return triangles;
}
let total = 0, failures = 0;
for (const entry of [map.terrain, ...map.actors, ...map.props]) if (!manifest[entry.asset]) throw new Error(`unknown manifest asset: ${entry.asset}`);
// The manifest retains collision data and legacy atlases. TurnFigure draws the actors in 3D.
const spriteDir = path.join(client, "public", "assets", "abraxas", "sprites");
const SPRITE_BUDGET = 1_600_000;
for (const [id, asset] of Object.entries(manifest)) {
  const filename = path.resolve(client, "public", asset.path);
  try {
    assert(filename.startsWith(path.join(client, "public", "assets", "abraxas") + path.sep), "invalid asset path");
    if (asset.path.endsWith(".webp")) {
      assert(path.dirname(filename) === spriteDir && !asset.clips, "sprite entries live in sprites/ and carry no clips");
      assert(fs.statSync(filename).size > 0, "empty sprite atlas");
      console.log(`${id}: sprite ${path.basename(filename)}`);
      continue;
    }
    if (id === "terrain" && !fs.existsSync(filename)) { console.warn("terrain: missing; temporary ground required"); continue; }
    const data = fs.readFileSync(filename), { gltf, bin } = parseGlb(data, asset.clips);
    const triangles = countTriangles(gltf, bin);
    assert(triangles > 0, "empty mesh");
    const info = metadata[id]; assert(info && info.path === asset.path, "missing or mismatched metadata");
    assert(data.length === (info.measured?.bytes ?? info.bytes), "metadata byte count mismatch");
    assert(triangles === (info.measured?.triangles ?? info.triangles), "metadata triangle count mismatch");
    assert(triangles <= (info.budget?.maxTriangles ?? info.maxTriangles), "triangle budget exceeded");
    assert(data.length <= (info.budget ? info.budget.maxKiB * 1024 : info.maxBytes), "byte budget exceeded");
    total += data.length;
    console.log(`${id}: ${triangles} triangles, ${data.length} bytes${asset.clips ? `, clips ${asset.clips.join(", ")}` : ""}`);
  } catch (error) { failures++; console.error(`${id}: ${error.message}`); }
}
// The textured cast. 별의 아이 (player) stays sculpted in code and must not gain a file here.
const actorDir = path.join(client, "public", "assets", "abraxas", "actors");
const ACTORS_BUDGET = 1_300_000, ACTOR_BYTES = 150 * 1024, ACTOR_TRIANGLES = 10_000;
const spriteTable = fs.readFileSync(path.join(client, "src", "scenes", "sprite-figure.ts"), "utf8").match(/export const SPRITES[^=]*= \{([\s\S]*?)\n\};/)?.[1] ?? "";
const cast = [...spriteTable.matchAll(/^ {2}"?([\w-]+)"?: \{ file: "([\w-]+)"/gm)].filter(match => match[1] !== "player").map(match => `${match[2]}.glb`);
if (cast.length !== 14) { failures++; console.error(`actors: expected 14 non-player SPRITES, found ${cast.length}`); }
const actorFiles = fs.existsSync(actorDir) ? fs.readdirSync(actorDir) : [];
for (const name of actorFiles) if (!cast.includes(name)) { failures++; console.error(`actors: ${name} is not in SPRITES`); }
let actorBytes = 0;
for (const name of cast) {
  try {
    assert(actorFiles.includes(name), "missing file");
    const data = fs.readFileSync(path.join(actorDir, name)), { gltf, bin } = parseGlb(data), triangles = countTriangles(gltf, bin);
    actorBytes += data.length;
    assert(triangles > 0 && triangles <= ACTOR_TRIANGLES, `${triangles} triangles exceed ${ACTOR_TRIANGLES}`);
    assert(data.length <= ACTOR_BYTES, `${data.length} bytes exceed ${ACTOR_BYTES}`);
    assert(gltf.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture, "missing base colour texture");
    console.log(`actor ${name}: ${triangles} triangles, ${data.length} bytes`);
  } catch (error) { failures++; console.error(`actor ${name}: ${error.message}`); }
}
console.log(`actors: ${actorBytes} / ${ACTORS_BUDGET} bytes`);
if (actorBytes > ACTORS_BUDGET) { failures++; console.error(`actors: ${actorBytes} bytes exceed ${ACTORS_BUDGET}`); }
draco.destroy(decoder);
const sprites = fs.readdirSync(spriteDir).filter(name => name.endsWith(".webp")).reduce((sum, name) => sum + fs.statSync(path.join(spriteDir, name)).size, 0);
console.log(`sprites: ${sprites} / ${SPRITE_BUDGET} bytes`);
if (sprites > SPRITE_BUDGET) { failures++; console.error(`sprites: ${sprites} bytes exceed ${SPRITE_BUDGET}`); }
// One shipped portrait per speaker state. Model close-ups are for art review only.
const portraitDir = path.join(client, "public", "assets", "abraxas", "portraits");
const PORTRAIT_BUDGET = 200_000;
const portraitList = fs.readFileSync(path.join(client, "src", "ui", "speaker-portrait.ts"), "utf8").match(/PORTRAIT_FILES = \[([^\]]*)\]/)?.[1];
const wanted = [...(portraitList ?? "").matchAll(/"([\w-]+)"/g)].map(match => `${match[1]}.webp`);
const present = fs.existsSync(portraitDir) ? fs.readdirSync(portraitDir) : [];
if (!wanted.length) { failures++; console.error("portraits: PORTRAIT_FILES not found in speaker-portrait.ts"); }
for (const name of wanted) if (!present.includes(name) || fs.statSync(path.join(portraitDir, name)).size === 0) { failures++; console.error(`portraits: missing ${name}`); }
for (const name of present) if (!wanted.includes(name)) { failures++; console.error(`portraits: ${name} is not in PORTRAIT_FILES`); }
const portraits = present.reduce((sum, name) => sum + fs.statSync(path.join(portraitDir, name)).size, 0);
console.log(`portraits: ${present.length} files, ${portraits} / ${PORTRAIT_BUDGET} bytes`);
if (portraits > PORTRAIT_BUDGET) { failures++; console.error(`portraits: ${portraits} bytes exceed ${PORTRAIT_BUDGET}`); }
console.log(`total: ${total} bytes; errors: ${failures}`);
if (failures) process.exitCode = 1;
