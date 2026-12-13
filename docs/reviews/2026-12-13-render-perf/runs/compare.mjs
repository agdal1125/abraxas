// node compare.mjs <prefix> : reads runs/<prefix>-{base,work}-N.json, prints per-zone median (min-max) and paired per-run deltas
import { readFileSync, readdirSync } from 'node:fs';
const dir = process.argv[2], prefix = process.argv[3], metrics = (process.argv[4] || 'mainCpu,gpuCpu,frameMean,frameP95').split(',');
const load = side => readdirSync(dir).filter(f => f.startsWith(`${prefix}-${side}-`)).sort().map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')).runs[0]);
const base = load('base'), work = load('work'), zones = Object.keys(base[0].zones);
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const fmt = (a, d = 2) => `${med(a).toFixed(d)} (${Math.min(...a).toFixed(d)}–${Math.max(...a).toFixed(d)})`;
console.log(`runs: base ${base.length}, work ${work.length}`);
for (const m of metrics) {
  console.log(`\n## ${m}\n| 장면 | 기준 | 변경 | 짝 차이 중앙값 (범위) |\n| --- | ---: | ---: | ---: |`);
  for (const z of [...zones, 'mean']) {
    const pick = r => z === 'mean' ? zones.reduce((s, k) => s + r.zones[k][m], 0) / zones.length : r.zones[z][m];
    const b = base.map(pick), w = work.map(pick), d = w.map((x, i) => b[i] === undefined ? NaN : (x - b[i]) / b[i] * 100).filter(Number.isFinite);
    console.log(`| ${z} | ${fmt(b)} | ${fmt(w)} | ${med(d).toFixed(0)}% (${Math.min(...d).toFixed(0)}…${Math.max(...d).toFixed(0)}%) |`);
  }
}
const c = r => zones.map(z => `${z} ${r.zones[z].main.calls}/${r.zones[z].shadow.calls}`).join(', ');
console.log(`\ncalls base: ${c(base[0])}\ncalls work: ${c(work[0])}`);
