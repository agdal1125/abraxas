// Choose where each actor's curves are refined, then project the resulting game meshes into a hemisphere of
// orthographic depth maps offline. One byte per vertex. No runtime shadow pass, readback, lights or texture sampling.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "..");
const dir = join(root, "src/scenes/visibility");
const size = 384, views = 192;
const depth = new Float32Array(size * size);

// Draw both sides so a thin fold casts occlusion underneath and at its stitched rim.
function raster(x, y, z, index) {
  depth.fill(-Infinity);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const x0 = x[a], y0 = y[a], z0 = z[a];
    const bx = x[b] - x0, by = y[b] - y0, cx = x[c] - x0, cy = y[c] - y0;
    const det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-6) continue;
    const xmin = Math.ceil(Math.min(x0, x[b], x[c])), xmax = Math.floor(Math.max(x0, x[b], x[c]));
    const ymin = Math.ceil(Math.min(y0, y[b], y[c])), ymax = Math.floor(Math.max(y0, y[b], y[c]));
    const du = cy / det, dv = -by / det;
    for (let row = ymin; row <= ymax; row++) {
      let u = (xmin - x0) * du - (row - y0) * cx / det;
      let v = (xmin - x0) * dv + (row - y0) * bx / det;
      for (let col = xmin; col <= xmax; col++, u += du, v += dv) {
        if (u < 0 || v < 0 || u + v > 1) continue;
        const k = row * size + col;
        depth[k] = Math.max(depth[k], z0 + u * (z[b] - z0) + v * (z[c] - z0));
      }
    }
  }
}

function visibility(mesh) {
  mesh.computeBoundingSphere();
  const { center, radius } = mesh.boundingSphere;
  const scale = (size / 2 - 2) / radius;
  const p = mesh.getAttribute("position"), n = mesh.getAttribute("normal");
  const buffer = () => new Float64Array(p.count);
  const x = buffer(), y = buffer(), z = buffer(), total = buffer(), covered = buffer();
  for (let i = 0; i < views; i++) {
    // Fibonacci sphere. Local cosine weighting selects each point's outward hemisphere.
    const up = (2 * i + 1) / views - 1, horizontal = Math.sqrt(1 - up * up);
    const angle = 2.399963229728653 * i, s = Math.sin(angle), c = Math.cos(angle);
    for (let j = 0; j < p.count; j++) {
      const dx = p.getX(j) - center.x, dy = p.getY(j) - center.y, dz = p.getZ(j) - center.z;
      const axis = s * dx + c * dz;
      x[j] = size / 2 + scale * (c * dx - s * dz);
      y[j] = size / 2 + scale * (horizontal * dy - up * axis);
      z[j] = horizontal * axis + up * dy;
    }
    raster(x, y, z, mesh.index.array);
    for (let j = 0; j < p.count; j++) {
      const cosine = horizontal * (s * n.getX(j) + c * n.getZ(j)) + up * n.getY(j);
      if (cosine <= 0) continue;
      total[j] += cosine;
      const gap = depth[Math.round(y[j]) * size + Math.round(x[j])] - z[j];
      // Bias scales with the grazing angle to avoid a vertex occluding itself.
      if (gap * cosine > .96 / scale) covered[j] += cosine / (1 + (gap / (.44 * radius)) ** 2);
    }
  }
  // A shadow falling between sparse vertices must fade over the surrounding triangles.
  // Keep disconnected parts separate, so a metal rim cannot bleed across a cheek.
  let ao = total.map((weight, i) => weight ? covered[i] / weight : 0);
  const index = mesh.index.array;
  for (let pass = 0; pass < 2; pass++) {
    const sum = buffer(), weight = buffer();
    for (let i = 0; i < index.length; i++) {
      const a = index[i], b = index[i + (i % 3 === 2 ? -2 : 1)];
      const w = 1 / (1 + 900 * ((p.getX(b) - p.getX(a)) ** 2 + (p.getY(b) - p.getY(a)) ** 2 + (p.getZ(b) - p.getZ(a)) ** 2));
      sum[a] += w * ao[b]; sum[b] += w * ao[a];
      weight[a] += w; weight[b] += w;
    }
    ao = ao.map((value, i) => weight[i] ? .35 * value + .65 * sum[i] / weight[i] : value);
  }
  return Buffer.from(ao.map(value => Math.round(255 * (1 - value))));
}

const args = process.argv.slice(2), check = args.includes("--check");
const keys = args.filter(arg => arg !== "--check");
const server = await createServer({
  root, configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, appType: "custom",
});
try {
  const { sculptActor } = await server.ssrLoadModule("/src/scenes/turn-figures.ts");
  const { SPRITES } = await server.ssrLoadModule("/src/scenes/sprite-figure.ts");
  const { plan } = await server.ssrLoadModule("/src/scenes/turn-refine-plan.ts");
  const { MAX_TRIANGLES } = await server.ssrLoadModule("/src/scenes/turn-refine.ts");
  if (!check) mkdirSync(dir, { recursive: true });
  for (const key of keys.length ? keys : Object.keys(SPRITES)) {
    assert(Object.hasOwn(SPRITES, key), "Unknown actor " + key);
    const file = join(dir, key + ".bin"), old = check && readFileSync(file);
    const sculpt = sculptActor(key), sculpted = sculpt.count;
    // Check with the stored plan. Another platform may round its way to a different, equally valid one.
    const [, splits, count] = check ? new Uint16Array(old.buffer.slice(old.byteOffset, old.byteOffset + 8)) : [];
    const curves = check ? {
      halves: new Uint16Array(old.buffer.slice(old.byteOffset + 8, old.byteOffset + 8 + 2 * count)),
      counts: old.subarray(8 + 2 * count, 8 + 2 * count + splits),
    } : plan(sculpt.finish(), sculpt.spans);
    const poses = [sculpt, ...key === "demi" ? [sculptActor(key, true)] : []].map(pose => pose.finish(curves));
    const access = poses.map(mesh => {
      const data = visibility(mesh);
      assert(Math.min(...data) < 155 && Math.max(...data) > 249, "Flat access map for " + key);
      return data;
    });
    const triangles = poses[0].index.count / 3;
    assert(triangles <= MAX_TRIANGLES, key + " has " + triangles + " triangles");
    const { halves, counts } = curves;
    const head = Uint16Array.of(sculpted, counts.length, halves.length, poses.length);
    const data = Buffer.concat([Buffer.from(head.buffer), Buffer.from(halves.buffer), Buffer.from(counts), ...access]);
    if (check) {
      const shade = data.length - access.length * access[0].length;
      assert(old.length === data.length && old.every((value, i) => Math.abs(value - data[i]) <= Number(i >= shade)),
        "Rebake visibility for " + key);
    } else writeFileSync(file, data);
    console.log(key, triangles, "triangles,", access[0].length, "vertices,", data.length, "bytes");
  }
} finally {
  await server.close();
}
