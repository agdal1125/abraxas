#!/usr/bin/env node
// Summarises probe runs: node summarize.mjs <dir> before after
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const [dir, ...labels] = process.argv.slice(2);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function stats(frames) {
  const rows = frames.slice(1).map((f, i) => { const p = frames[i], dt = (f.t - p.t) || 1 / 60; return { f, speed: Math.hypot(f.x - p.x, f.z - p.z) / dt, dspeed: Math.hypot(f.dx - p.dx, f.dz - p.dz) / dt, cam: Math.hypot(f.cx - p.cx, f.cz - p.cz) / dt, dt, view: f.u !== p.u ? 1 : 0, aview: f.av && p.av && f.av.u !== p.av.u ? 1 : 0 }; });
  const accel = (key) => Math.max(0, ...rows.slice(1).map((r, i) => Math.abs(r[key] - rows[i][key]) / r.dt));
  const talk = frames.findIndex(f => f.talking), walkEnd = frames.findIndex(f => f.talking || (f.auto === false && frames.indexOf(f) > 3));
  const viewsSeen = new Set(); let turn = 0;
  for (let i = 1; i < frames.length; i++) { const d = Math.abs(wrap(frames[i].ry - frames[i - 1].ry)); if (d > .3) turn++; }
  return { seconds: +(walkEnd >= 0 ? frames[walkEnd].t : 0).toFixed(2), talkAt: talk >= 0 ? +frames[talk].t.toFixed(2) : null, topSpeed: +Math.max(...rows.map(r => r.speed)).toFixed(2), maxAccel: +accel("speed").toFixed(1), demiMaxAccel: +accel("dspeed").toFixed(1), camPeak: +Math.max(...rows.map(r => r.cam)).toFixed(2), camMaxAccel: +accel("cam").toFixed(1), npcViewChanges: rows.reduce((a, r) => a + r.aview, 0), playerViewChanges: rows.reduce((a, r) => a + r.view, 0), hardTurns: turn };
}
for (const name of ["tapA", "tapA2", "tapA3", "stick"]) {
  for (const label of labels) {
    const file = join(dir, `${label}-${name}.json`); if (!existsSync(file)) continue;
    console.log(name.padEnd(6), label.padEnd(7), JSON.stringify(stats(JSON.parse(readFileSync(file, "utf8")).frames)));
  }
}
