// Straight-line walking distance per episode, following quest phase order.
// Usage: node walk.mjs <repo root>
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2];
const read = p => JSON.parse(readFileSync(join(root, p), "utf8"));
const w = read("content/world/village.json");
const pos = {};
for (const z of Object.entries(w.zones)) pos[z[0]] = z[1];
for (const a of w.actors) pos[a.id] = a;
for (const p of w.props) pos[p.id] = p;
// village.ts positionResidents / setMokaView move these actors while their episode runs.
Object.assign(pos, { s1j2: pos["lumi-stagekeeper"], t1p2: pos["echo-organizer"], s2j2: pos["or-assistant"], v1j2: pos["moka-guide"] });
const d = (a, b) => Math.hypot(pos[a].x - pos[b].x, pos[a].z - pos[b].z);
const SPEED = 1.4;
const npcActor = { lumi: "A", moka: "B", echo: "C", or: "D" };

function route(npc, pick) {
  const q = read(`content/quests/${npc}-errand.json`);
  const stops = [];
  for (const [phase, v] of Object.entries(q.phases)) {
    if (phase === "locked" || phase === "completed") continue;
    let t = Array.isArray(v) ? v : (v.targets ?? []);
    if (!Array.isArray(v) && v.targetsByPick) t = [v.targetsByPick[pick]];
    t = t.filter(x => !x.endsWith("-rest"));
    if (t.length === 0) continue;
    const target = t.length === 2 ? t[pick === "a" ? 0 : 1] : t[0];
    stops.push([phase, target]);
  }
  return stops;
}

for (const start of ["plaza", "lake"]) {
  console.log(`\n# start=${start}`);
  for (const npc of ["lumi", "moka", "echo", "or"]) {
    for (const pick of ["a", "b"]) {
      const stops = route(npc, pick);
      let prev = start, total = 0, legs = [];
      for (const [phase, t] of stops) {
        if (!pos[t]) { legs.push(`${phase}:?${t}`); continue; }
        let m = 0;
        if (npc === "moka" && phase === "deliver") {
          // The delivery walk follows the chosen route's waypoints (village.ts line ~687).
          const q = read("content/quests/moka-errand.json");
          for (const wp of q.routes[pick].waypoints) { m += d(prev, wp); prev = wp; }
        }
        m += d(prev, t); total += m; legs.push(`${phase}:${m.toFixed(1)}`); prev = t;
      }
      console.log(`${npc}/${pick} total=${total.toFixed(1)}m walk=${(total / SPEED).toFixed(0)}s stops=${stops.length} | ${legs.join(" ")}`);
    }
  }
}
const pairs = [["entrance", "plaza"], ["plaza", "lake"], ["lake", "plaza"], ["plaza", "gate"], ["lake", "gate"]];
for (const [a, b] of pairs) console.log(`${a}->${b} ${d(a, b).toFixed(1)}m ${(d(a, b) / SPEED).toFixed(0)}s`);
