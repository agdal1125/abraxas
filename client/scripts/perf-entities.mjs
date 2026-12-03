// Measures frame time with N times the animated characters on screen, through the development server's __abraxas hook.
// Usage: start `npm run dev -- --port 5199` in client/, then `node client/scripts/perf-entities.mjs 5199 [factors] [cpu-throttle]`.
// Example: node client/scripts/perf-entities.mjs 5199 1,10 4
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const port = Number(process.argv[2] || 5199);
const factors = (process.argv[3] || '1,10').split(',').map(Number);
const throttle = Number(process.argv[4] || 4);
// --profile prints the functions with the most self time during the measured window.
const profiling = process.argv.includes('--profile');
assert(Number.isInteger(port) && factors.every(f => Number.isInteger(f) && f > 0) && throttle >= 1, 'Invalid arguments');
const browsers = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const binary = process.env.ABRAXAS_BROWSER || browsers.find(path => existsSync(path)) || browsers[0];
const village = JSON.parse(await readFile(new URL('../../content/world/village.json', import.meta.url), 'utf8'));
const assetOf = Object.fromEntries(village.actors.map(actor => [actor.id, actor.asset]));
const delay = ms => new Promise(done => setTimeout(done, ms));

async function measure(factor) {
  const profile = await mkdtemp(join(tmpdir(), 'abraxas-perf-'));
  const browser = spawn(binary, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${resolve(profile)}`, '--no-first-run', '--no-default-browser-check', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let debugPort;
    for (let i = 0; i < 100 && !debugPort; i++) {
      try { debugPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch { await delay(100); }
    }
    assert(debugPort, 'Browser did not start');
    const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { ws.onopen = done; ws.onerror = fail; });
    let id = 0; const pending = new Map();
    ws.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id && pending.has(message.id)) { const { done, fail } = pending.get(message.id); pending.delete(message.id); message.error ? fail(new Error(message.error.message)) : done(message.result); }
    };
    const call = (method, params = {}) => new Promise((done, fail) => { const n = ++id; pending.set(n, { done, fail }); ws.send(JSON.stringify({ id: n, method, params })); });
    const evaluate = async expression => {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await call('Page.enable'); await call('Runtime.enable');
    // A landscape phone: the game asks portrait players to rotate.
    await call('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await call('Page.navigate', { url: `http://localhost:${port}/` });
    let hooked = false;
    for (let i = 0; i < 600 && !hooked; i++) { hooked = await evaluate('Boolean(window.__abraxas?.village)').catch(() => false); if (!hooked) await delay(200); }
    assert(hooked, 'Development hook did not appear (is this the dev server?)');
    const setup = await evaluate(`(async () => {
      const v = window.__abraxas.village;
      await v.whenReady;
      // Fixed quality: the governor would otherwise lower the pixel ratio and shadows under load and hide the cost.
      v.governor.sample = () => null;
      const base = [...v.actors.values()].filter(a => a.character);
      const keys = [...v.actors.entries()].filter(([, a]) => a.character).map(([id]) => id);
      const assetOf = ${JSON.stringify(assetOf)};
      const around = v.player.position, Group = v.player.constructor;
      let made = 0;
      for (let copy = 1; copy < ${factor}; copy++) for (const id of keys) {
        const group = new Group(), angle = (made * 2.399) % (Math.PI * 2), radius = .9 + (made % 7) * .35;
        group.position.set(around.x + Math.cos(angle) * radius, 0, around.z + Math.sin(angle) * radius); group.rotation.y = angle;
        v.scene.add(group); await v.character(assetOf[id], group); made++;
      }
      // Every character, the copies included, stands near the player so all of them are posed and drawn.
      for (const a of base) { a.object.position.set(around.x + (Math.random() - .5) * 3, 0, around.z + (Math.random() - .5) * 3); }
      return { characters: v.characters.length, copies: made };
    })()`);
    await call('Emulation.setCPUThrottlingRate', { rate: throttle });
    if (profiling) { await call('Profiler.enable'); await call('Profiler.setSamplingInterval', { interval: 200 }); await call('Profiler.start'); }
    const result = await evaluate(`(async () => {
      const v = window.__abraxas.village, tick = v.tick, cpu = [];
      v.tick = function () { const t = performance.now(); tick.call(this); cpu.push(performance.now() - t); };
      await new Promise(done => setTimeout(done, 2000));
      cpu.length = 0;
      const frames = await new Promise(done => { const out = []; let last, start; const f = t => { if (last !== undefined) out.push(t - last); last = t; start ??= t; if (t - start >= 8000) done(out); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      v.tick = tick;
      const info = v.renderer.info.render;
      const sorted = a => [...a].sort((x, y) => x - y), pct = (a, p) => sorted(a)[Math.floor(a.length * p)];
      const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
      return { fps: 1000 / mean(frames), frameP95: pct(frames, .95), longFrames: frames.filter(f => f > 1000 / 60 * 1.5).length / frames.length, missed: frames.filter(f => f > 1000 / 60 + 1).length / frames.length, cpuMean: mean(cpu), cpuP95: pct(cpu, .95), calls: info.calls, triangles: info.triangles, gpu: (() => { const gl = v.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'; })() };
    })()`);
    if (profiling) {
      const { profile: p } = await call('Profiler.stop'), self = new Map(), dt = new Map();
      p.samples.forEach((node, i) => dt.set(node, (dt.get(node) ?? 0) + (p.timeDeltas[i] ?? 0)));
      for (const node of p.nodes) { const f = node.callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (dt.get(node.id) ?? 0)); }
      const total = [...self.values()].reduce((a, b) => a + b, 0);
      console.log(`-- ${factor}x self time`); for (const [key, t] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${(t / total * 100).toFixed(1).padStart(5)}%  ${key}`);
    }
    return { factor, ...setup, ...result };
  } finally {
    ws?.close(); browser.kill(); await delay(300); await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

const rows = [];
for (const factor of factors) rows.push(await measure(factor));
console.log(`GPU: ${rows[0].gpu}; CPU throttle ${throttle}x; 844x390 DPR 2`);
console.log('| 배수 | 캐릭터 | 평균 FPS | 프레임 p95 (ms) | 17.7 ms 넘는 프레임 | 25 ms 넘는 프레임 | tick CPU 평균 (ms) | tick CPU p95 (ms) | 드로콜 | 삼각형 |');
console.log('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of rows) console.log(`| ${r.factor}x | ${r.characters} | ${r.fps.toFixed(1)} | ${r.frameP95.toFixed(1)} | ${(r.missed * 100).toFixed(1)}% | ${(r.longFrames * 100).toFixed(1)}% | ${r.cpuMean.toFixed(2)} | ${r.cpuP95.toFixed(2)} | ${r.calls} | ${r.triangles.toLocaleString('en-US')} |`);
