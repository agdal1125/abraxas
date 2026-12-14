// Three modes.
// Default: first load and a 10 s touch walk in a production preview. Uses local mode, skips the film, and never submits a choice.
//   npm --prefix client run build; in client/ `npx vite preview --host 127.0.0.1 --port 4173`; node client/scripts/perf-mobile.mjs 4173 [--gpu hardware] [--out first.json]
//   --read-seconds N (0)   keep the intent card open for a fixed interval before skipping the movie
// --walk: continuous dev-only movement between the four guardians. The quality governor remains enabled.
//   node client/scripts/perf-mobile.mjs 5194 --walk [--warmup 300] [--seconds 60] [--runs 3] [--throttle 1] [--out walk.json]
// --zones: frame time, draw calls and triangles at fixed village spots through the development server's __abraxas hook.
//   in client/ `npm run dev -- --port 5297 --strictPort`; node client/scripts/perf-mobile.mjs 5297 --zones [options]
//   --runs N (3)        fresh browser per run; the summary gives the median and the range across runs
//   --throttle N (4)    CPU slowdown of the page's main thread; the GPU process is not slowed
//   --seconds N (6)     measured window per zone, after a 1.5 s settle
//   --gpu swiftshader   software rendering instead of the machine's GPU
//   --breakdown         also time the main per-frame systems (adds a little overhead; do not compare with plain runs)
//   --profile           print the functions with the most self time over all zones
//   --label NAME --out FILE.json   tag and save the raw runs
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const argv = process.argv.slice(2);
const flag = name => argv.includes(name);
const option = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : fallback; };
const port = Number(argv[0] || 5173);
assert(Number.isInteger(port) && port > 0 && port < 65536, 'Invalid port');
const delay = ms => new Promise(done => setTimeout(done, ms));
const binary = process.env.ABRAXAS_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path => existsSync(path));
assert(binary, 'Browser not found; set ABRAXAS_BROWSER');

/** Starts a headless browser with a blank profile and returns a CDP page session. */
async function openBrowser(gl) {
  const profile = await mkdtemp(join(tmpdir(), 'abraxas-perf-'));
  const graphics = gl === 'swiftshader' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist'];
  const browser = spawn(binary, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${resolve(profile)}`, '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', ...graphics, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  browser.stderr.on('data', () => {});
  const close = async () => {
    try { ws?.close(); } catch { /* closing */ }
    // A plain kill leaves GPU and renderer children drawing in software (docs/memory/lessons.md, 2026-12-05).
    try { if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); else browser.kill('SIGKILL'); } catch { /* already gone */ }
    for (let i = 0; i < 20; i++) { try { await rm(profile, { recursive: true, force: true }); break; } catch { await delay(250); } }
  };
  let ws;
  try {
    let debugPort;
    for (let i = 0; i < 300 && !debugPort; i++) {
      try { debugPort = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch { await delay(100); }
    }
    assert(debugPort, 'Browser did not start');
    const target = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { ws.onopen = done; ws.onerror = fail; });
  } catch (error) { await close(); throw error; }
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onclose = event => { for (const { fail } of pending.values()) fail(new Error(`CDP closed: ${event.code} ${event.reason}`)); pending.clear(); };
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    for (const listen of listeners) listen(message);
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id); pending.delete(message.id);
      message.error ? fail(new Error(message.error.message)) : done(message.result);
    }
  };
  const call = (method, params = {}) => new Promise((done, fail) => { const n = ++id; pending.set(n, { done, fail }); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  return { call, evaluate, listen: fn => listeners.push(fn), close };
}

async function firstLoad() {
  const readSeconds = Number(option('--read-seconds', 0));
  assert(Number.isFinite(readSeconds) && readSeconds >= 0 && readSeconds * 1000 <= 0x7fffffff, 'Invalid reading interval');
  const gl = option('--gpu', 'swiftshader'), out = option('--out', '');
  const { call, evaluate, listen, close } = await openBrowser(gl);
  try {
    let bytes = 0, cinematicRequests = 0;
    const inFlight = new Set(), images = new Set(), brokenImages = new Set();
    listen(({ method, params }) => {
      if (method === 'Network.requestWillBeSent') {
        const { url } = params.request;
        if (/\/cinematics\/prelude-v\d+\.mp4(?:\?|$)/.test(url)) cinematicRequests++;
        if (/\.(glb|wasm|js|json|css|woff2|webp|png)(?:\?|$)/.test(url)) inFlight.add(params.requestId);
      }
      if (method === 'Network.responseReceived' && params.type === 'Image') {
        const { url, status, mimeType } = params.response;
        if (url.startsWith('http://127.0.0.1:')) {
          const path = new URL(url).pathname;
          if (status >= 400 || !mimeType.startsWith('image/')) brokenImages.add(path);
          else images.add(path);
        }
      }
      if (method === 'Network.loadingFinished') bytes += params.encodedDataLength;
      if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') inFlight.delete(params.requestId);
    });
    await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable'); await call('Performance.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await call('Emulation.setCPUThrottlingRate', { rate: 4 });
    await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await call('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8, connectionType: 'cellular3g' });
    const touch = (type, point) => call('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    const start = performance.now();
    const waitFor = async (label, read, timeout = 25000) => {
      const until = performance.now() + timeout;
      while (performance.now() < until) {
        const value = await read();
        if (value) return value;
        await delay(100);
      }
      throw new Error('Timed out waiting for ' + label);
    };
    // Use the standalone local journey. A production preview has no account service or development hooks.
    const tap = async (selector, timeout) => {
      const point = await waitFor(selector, () => evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.closest('[hidden],[inert]')) return;
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (el.contains(document.elementFromPoint(x, y))) return { x, y };
      })()`), timeout);
      await touch('touchStart', point);
      await touch('touchEnd');
    };
    await call('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await tap('.title-controls button[title]', 150000);
    const titleMs = performance.now() - start, titleBytes = bytes;
    await tap('.panel.continue');
    await waitFor('intent card', () => evaluate("Boolean(document.querySelector('.intent-card'))"));
    const intentMs = performance.now() - start;
    if (readSeconds) await delay(readSeconds * 1000);
    assert.equal(cinematicRequests, 0, 'Opening video requested before dismissing the intent card');
    await tap('.intent-card');
    await waitFor('opening video request', () => cinematicRequests);
    await tap('button[data-action="skip"]');
    await tap('.panel.continue');
    await waitFor('first movement', () => !inFlight.size && evaluate(
      "Boolean(document.querySelector('#app:not([inert]) .game-controls:not([hidden])') && document.querySelector('.first-step-hint'))"));
    assert.deepEqual([...brokenImages], [], 'An image request returned a fallback page or HTTP error');
    assert(images.has('/assets/abraxas/pool.webp'), 'Missing title illustration');
    assert([...images].some(path => /^\/cinematics\/prelude-v\d+\.png$/.test(path)), 'Missing prelude poster');
    const playableMs = performance.now() - start, transfer = bytes;
    const villageMs = await evaluate("performance.getEntriesByName('village:ready', 'mark')[0]?.startTime ?? null");
    const paint = await evaluate(`performance.getEntriesByType('paint').find(e => e.name === 'first-contentful-paint')?.startTime ?? null`);
    await delay(5000);

    // The floating stick starts where the finger lands. A stationary hold sets no movement.
    const pad = { x: 85, y: 222 };
    await touch('touchStart', pad);
    await touch('touchMove', { ...pad, x: pad.x + 40 });
    await waitFor('first step with stick held', () => evaluate(
      "Boolean(document.querySelector('.move-pad.is-active') && !document.querySelector('.first-step-hint'))"));
    const sampling = evaluate(`new Promise(resolve => {
      let frames = 0, first;
      function frame(t) {
        if (first === undefined) first = t;
        else frames++;
        if (t - first >= 10000) resolve({ frames, elapsed: t - first });
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    })`);
    // Turn back before leaving the small patch of grass around the shell.
    for (let i = 0; i < 19; i++) {
      await delay(500);
      await touch('touchMove', { ...pad, x: pad.x + (i % 2 ? 40 : -40) });
    }
    const { frames, elapsed } = await sampling;
    assert(await evaluate("!!document.querySelector('.move-pad.is-active')"), 'Touch input interrupted');
    await touch('touchEnd');
    const metrics = (await call('Performance.getMetrics')).metrics;
    const heap = metrics.find(metric => metric.name === 'JSHeapUsedSize').value;
    const fps = frames * 1000 / elapsed;
    if (out) await writeFile(resolve(out), JSON.stringify({ gl, paint, titleMs, titleBytes, intentMs, readSeconds, villageMs, playableMs, transfer, cinematicRequests, frames, elapsed, fps, heap }, null, 2) + '\n');
    console.log(`844×390 DPR 2, 터치, CPU 4배 감속, Fast 3G 수준, ${gl}. 기기 내 체험, 오프닝 건너뛰기. 실기기 결과와 구분한다.`);
    console.log(`시작 전 영상 요청 0건, 첫걸음까지 영상 요청 ${cinematicRequests}건. 전송량은 완료된 요청의 합계다.\n`);
    console.log(`| 항목 | 측정값 |
| --- | ---: |
| 첫 콘텐츠 표시 (FCP) | ${paint === null ? '측정 불가' : (paint / 1000).toFixed(2) + '초'} |
| 제목에서 기기 내 체험을 누를 때까지 | ${(titleMs / 1000).toFixed(2)}초 |
| 도입 문구가 열릴 때까지 | ${(intentMs / 1000).toFixed(2)}초 |
| 문구를 열어 둔 시간 | ${readSeconds}초 |
| 마을 준비 완료 | ${villageMs === null ? '측정 불가' : (villageMs / 1000).toFixed(2) + '초'} |
| 처음 걸을 수 있을 때까지 | ${(playableMs / 1000).toFixed(2)}초 |
| 해당 시점까지 전송량 | ${(transfer / 1024 / 1024).toFixed(2)} MiB (${transfer.toLocaleString('en-US')} bytes) |
| 이동 입력 중 평균 FPS (10초) | ${fps.toFixed(1)} |
| 이동 입력 후 JS 힙 사용량 | ${(heap / 1024 / 1024).toFixed(2)} MiB |`);
  } finally { await close(); }
}

/**
 * Thread CPU time per frame from a trace: the summed thread duration (tdur) of top-level tasks on the page's renderer
 * main thread and on the GPU process main thread. Unlike wall time it does not grow while another process holds the
 * cores, and the CDP throttle pauses the thread rather than burning CPU, so it is the unthrottled cost.
 */
function threadTime(events, frames) {
  const names = new Map();
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') names.set(`${e.pid}:${e.tid}`, e.args.name);
  const busy = new Map();
  const tasks = events.filter(e => e.ph === 'X' && e.tdur !== undefined && /RunTask$/.test(e.name)).sort((a, b) => a.ts - b.ts);
  const end = new Map();
  for (const e of tasks) {
    const key = `${e.pid}:${e.tid}`;
    // Nested top-level slices would be counted twice.
    if (e.ts < (end.get(key) ?? -Infinity)) continue;
    end.set(key, e.ts + e.dur); busy.set(key, (busy.get(key) ?? 0) + e.tdur);
  }
  const top = name => Math.max(0, ...[...busy].filter(([key]) => names.get(key) === name).map(([, us]) => us));
  return { mainCpu: top('CrRendererMain') / 1000 / frames, gpuCpu: top('CrGpuMain') / 1000 / frames };
}

// Standing spots: the zone itself, as in content/world/village.json.
const ZONES = ['entrance', 'plaza', 'bakery', 'library', 'lake', 'gate'];
// Per-frame systems timed by --breakdown, as `owner.method` paths on the village.
const SYSTEMS = ['nature.update', 'effects.update', 'lightFlower.update', 'sanctuary.update', 'blobs.update', 'updateCamera', 'renderer.render'];

async function zones() {
  const runs = Number(option('--runs', 3)), throttle = Number(option('--throttle', 4)), seconds = Number(option('--seconds', 6));
  const gl = option('--gpu', 'hardware'), label = option('--label', `port ${port}`), out = option('--out', '');
  const breakdown = flag('--breakdown'), profiling = flag('--profile');
  assert(runs >= 1 && throttle >= 1 && seconds > 0, 'Invalid arguments');
  const spots = JSON.parse(await readFile(new URL('../../content/world/village.json', import.meta.url), 'utf8')).zones;
  for (const zone of ZONES) assert(spots[zone], `Zone ${zone} is not in village.json`);
  const results = [];
  for (let run = 0; run < runs; run++) {
    const { call, evaluate, listen, close } = await openBrowser(gl);
    let trace = [], traced;
    listen(message => { if (message.method === 'Tracing.dataCollected') trace.push(...message.params.value); if (message.method === 'Tracing.tracingComplete') traced?.(); });
    try {
      await call('Page.enable'); await call('Runtime.enable');
      await call('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
      await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await call('Page.navigate', { url: `http://localhost:${port}/` });
      const until = async (expression, what, limit = 180) => {
        for (let i = 0; i < limit * 4; i++) { if (await evaluate(expression).catch(() => false)) return; await delay(250); }
        throw new Error(`Timed out waiting for ${what}`);
      };
      await until(`[...document.querySelectorAll('.overlay button')].some(b => /^(시작하기|Start)$/.test(b.textContent.trim()))`, 'title');
      await evaluate(`[...document.querySelectorAll('.overlay button')].find(b => /^(시작하기|Start)$/.test(b.textContent.trim())).click()`);
      for (let i = 0; i < 480 && !(await evaluate('Boolean(window.__abraxas?.village?.ready)')); i++) { await evaluate(`document.querySelector('[data-action="skip"]')?.click()`); await delay(250); }
      await until('Boolean(window.__abraxas?.village?.ready) && !document.querySelector(".cinematic")', 'village ready (is this the dev server?)');
      // Fixed quality step 0: the governor would otherwise lower resolution and shadows under load and hide the cost.
      const gpu = await evaluate(`(() => { const v = window.__abraxas.village; v.governor.sample = () => null;
        const gl = v.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`);
      await call('Emulation.setCPUThrottlingRate', { rate: throttle });
      if (profiling) { await call('Profiler.enable'); await call('Profiler.setSamplingInterval', { interval: 200 }); await call('Profiler.start'); }
      const zonesOut = {};
      for (const zone of ZONES) {
        zonesOut[zone] = await evaluate(`(async () => {
          const v = window.__abraxas.village, spot = ${JSON.stringify(spots[zone])};
          v.teleport(spot.x, spot.z);
          const systems = ${JSON.stringify(breakdown ? SYSTEMS : [])}, restore = [], spent = Object.fromEntries(systems.map(s => [s, 0]));
          for (const path of systems) {
            const [a, b] = path.split('.'), owner = b ? v[a] : v, name = b ?? a;
            if (!owner) continue;
            const original = owner[name];
            owner[name] = function (...args) { const t = performance.now(); try { return original.apply(this, args); } finally { spent[path] += performance.now() - t; } };
            restore.push(() => { owner[name] = original; });
          }
          const tick = v.tick, cpu = [];
          window.__perfZone = { cpu, spent, restore, tick };
          v.tick = function () { const t = performance.now(); tick.call(this); cpu.push(performance.now() - t); };
          await new Promise(done => setTimeout(done, 1500));
          return true;
        })()`);
        trace = [];
        await call('Tracing.start', { traceConfig: { includedCategories: ['toplevel', '__metadata'] }, transferMode: 'ReportEvents' });
        zonesOut[zone] = await evaluate(`(async () => {
          const v = window.__abraxas.village, { cpu, spent, restore, tick } = window.__perfZone;
          cpu.length = 0; for (const s in spent) spent[s] = 0;
          const frames = await new Promise(done => { const list = []; let last, start; const f = t => { if (last !== undefined) list.push(t - last); last = t; start ??= t; if (t - start >= ${seconds * 1000}) done(list); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
          v.tick = tick; for (const undo of restore) undo();
          const r = v.renderer, auto = r.shadowMap.autoUpdate, read = () => ({ calls: r.info.render.calls, triangles: r.info.render.triangles });
          r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.render(v.scene, v.camera); const main = read();
          r.shadowMap.needsUpdate = true; r.render(v.scene, v.camera); const all = read();
          r.shadowMap.autoUpdate = auto;
          const sorted = [...frames].sort((x, y) => x - y), mean = a => a.reduce((s, x) => s + x, 0) / a.length;
          return { frames: frames.length, frameMean: mean(frames), frameP95: sorted[Math.floor(sorted.length * .95)], over25: frames.filter(f => f > 25).length / frames.length,
            tickMean: mean(cpu), main, shadow: { calls: all.calls - main.calls, triangles: all.triangles - main.triangles },
            programs: r.info.programs?.length ?? 0, geometries: r.info.memory.geometries, textures: r.info.memory.textures,
            systems: Object.fromEntries(Object.entries(spent).map(([k, t]) => [k, t / Math.max(1, cpu.length)])) };
        })()`);
        const done = new Promise(finish => { traced = finish; });
        await call('Tracing.end'); await done;
        Object.assign(zonesOut[zone], threadTime(trace, zonesOut[zone].frames));
        // Every system must have run during the window, or the zone measured an idle page.
        assert(zonesOut[zone].frames > 10 && zonesOut[zone].main.calls > 0, `No frames drawn at ${zone}`);
      }
      if (profiling) {
        const { profile: p } = await call('Profiler.stop'), self = new Map(), dt = new Map();
        p.samples.forEach((node, i) => dt.set(node, (dt.get(node) ?? 0) + (p.timeDeltas[i] ?? 0)));
        for (const node of p.nodes) { const f = node.callFrame, key = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (dt.get(node.id) ?? 0)); }
        const total = [...self.values()].reduce((a, b) => a + b, 0);
        console.log(`-- run ${run + 1} self time`); for (const [key, t] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`${(t / total * 100).toFixed(1).padStart(5)}%  ${key}`);
      }
      results.push({ run: run + 1, gpu, zones: zonesOut });
      console.error(`${label} run ${run + 1}: ${ZONES.map(z => `${z} main ${zonesOut[z].mainCpu.toFixed(2)} gpu ${zonesOut[z].gpuCpu.toFixed(2)} frame ${zonesOut[z].frameMean.toFixed(1)}`).join(', ')}`);
    } finally { await close(); }
  }
  if (out) await writeFile(resolve(out), JSON.stringify({ label, throttle, gl, seconds, runs: results }, null, 2) + '\n');
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  const span = (a, digits = 1) => `${median(a).toFixed(digits)} (${Math.min(...a).toFixed(digits)}–${Math.max(...a).toFixed(digits)})`;
  console.log(`${label}: GPU ${results[0].gpu}; CPU ${throttle}x; 844x390 DPR 2 mobile; headless; ${runs} runs, median (min–max)`);
  console.log('| 장면 | 메인 스레드 CPU ms/프레임 | GPU 프로세스 CPU ms/프레임 | 프레임 평균 ms | 프레임 p95 ms | tick 벽시계 ms | 드로콜 본/그림자 | 삼각형 본/그림자 |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const zone of ZONES) {
    const rows = results.map(r => r.zones[zone]), first = rows[0];
    console.log(`| ${zone} | ${span(rows.map(r => r.mainCpu), 2)} | ${span(rows.map(r => r.gpuCpu), 2)} | ${span(rows.map(r => r.frameMean))} | ${span(rows.map(r => r.frameP95))} | ${span(rows.map(r => r.tickMean), 2)} | ${first.main.calls}/${first.shadow.calls} | ${first.main.triangles.toLocaleString('en-US')}/${first.shadow.triangles.toLocaleString('en-US')} |`);
  }
  if (breakdown) {
    console.log(`\n| 장면 | ${SYSTEMS.join(' | ')} |\n| --- |${SYSTEMS.map(() => ' ---: |').join('')}`);
    for (const zone of ZONES) console.log(`| ${zone} | ${SYSTEMS.map(s => median(results.map(r => r.zones[zone].systems[s] ?? 0)).toFixed(2)).join(' | ')} |`);
  }
  const f = results[0].zones[ZONES[0]];
  console.log(`\nprograms ${f.programs}, geometries ${f.geometries}, textures ${f.textures} (run 1, ${ZONES[0]})`);
}

// This function is serialized into an isolated development page. It never starts a play or sends an answer.
async function walkVillage(warmup, seconds, runs) {
  const { game, village: v } = window.__abraxas;
  game.local = true;
  game.token++;
  game.overlay.replaceChildren();
  game.overlay.className = 'overlay';
  game.state.segment = 'hub';
  v.setStoryScene('hub');
  v.teleport(1.46, 2.35);
  v.demi.reset({ x: 1.08, z: 2.5 });
  game.showWorld(['A', 'B', 'C', 'D']);

  const route = ['A', 'C', 'A', 'B', 'D', 'B', 'A', 'C', 'D'];
  const renderer = v.renderer, gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const round = n => +n.toFixed(2);
  let index = 0, pause = 0, target, blocked = false;
  const arrivals = [], commands = [], windows = [];
  v.onPathBlocked = () => { blocked = true; };
  v.onInteract = id => {
    if (id !== target) { blocked = true; return; }
    arrivals.push(id);
    pause = performance.now() + 1130;
    v.setVoice(id);
    v.setEnabled(false);
    game.exploring = false;
    game.updateHud();
  };

  // Keep walking across window boundaries. A new load between runs would hide changes after warm-up.
  for (let run = warmup ? 0 : 1; run <= runs; run++) {
    const span = (run ? seconds : warmup) * 1000, gaps = [], calls = [], triangles = [];
    const first = await frame(), start = arrivals.length, firstCommand = commands.length;
    const foot = v.player.position;
    let last = first, distance = 0, x = foot.x, z = foot.z;
    while (last - first < span) {
      const now = await frame();
      if (blocked) throw new Error('Could not reach ' + target);
      if (now > last) gaps.push(now - last);
      last = now;
      calls.push(renderer.info.render.calls);
      triangles.push(renderer.info.render.triangles);
      distance += Math.hypot(foot.x - x, foot.z - z);
      x = foot.x;
      z = foot.z;
      if (!v.auto && now > pause) {
        game.exploring = true;
        game.updateHud();
        v.setEnabled(true);
        target = route[index++ % route.length];
        const before = performance.now();
        v.interactTarget(target);
        commands.push({ target, ms: round(performance.now() - before) });
      }
    }
    if (blocked || !distance) throw new Error('Walk stopped at ' + target);
    const p95 = list => list.sort((a, b) => a - b)[Math.floor(list.length * .95)];
    const frameP95 = p95(gaps);
    windows.push({
      run, seconds: round((last - first) / 1000), frames: gaps.length, fps: round(1000 * gaps.length / (last - first)),
      p50: round(gaps[Math.floor(gaps.length / 2)]), p95: round(frameP95), max: round(gaps.at(-1)),
      over50: gaps.filter(n => n > 50).length, calls95: p95(calls), triangles95: p95(triangles),
      step: v.qualityStep, buffer: [renderer.domElement.width, renderer.domElement.height],
      programs: renderer.info.programs.length, ...renderer.info.memory,
      // Coarse Chromium sample at the window boundary. This excludes GPU memory.
      heapBytes: performance.memory?.usedJSHeapSize ?? null,
      distance: round(distance), stops: arrivals.slice(start), commands: commands.slice(firstCommand),
    });
  }
  if (!arrivals.length) throw new Error('No arrivals. Use a longer window.');
  return { gpu, userAgent: navigator.userAgent, windows };
}

async function walk() {
  const runs = Number(option('--runs', 3)), throttle = Number(option('--throttle', 1));
  const seconds = Number(option('--seconds', 60)), warmup = Number(option('--warmup', 300));
  const gl = option('--gpu', 'hardware'), out = option('--out', '');
  assert(Number.isSafeInteger(runs) && runs > 0 && Number.isFinite(throttle) && throttle >= 1, 'Invalid runs or throttle');
  assert(Number.isFinite(warmup) && warmup >= 0 && Number.isFinite(seconds) && seconds > 0, 'Invalid timing');
  const { call, evaluate, close } = await openBrowser(gl);
  try {
    await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await call('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    let ready = false;
    for (let i = 0; !ready && i < 480; i++) {
      await delay(250);
      ready = await evaluate('Boolean(window.__abraxas?.village?.ready)').catch(() => false);
    }
    assert(ready, 'Village not ready. Use the local development server.');
    await call('Emulation.setCPUThrottlingRate', { rate: throttle });
    console.error(`Warm-up ${warmup}s, then ${runs} × ${seconds}s at ${throttle}x CPU slowdown`);
    const result = await evaluate(`(${walkVillage})(${warmup}, ${seconds}, ${runs})`);
    if (out) await writeFile(resolve(out), JSON.stringify({ throttle, gl, ...result }, null, 2) + '\n');
    console.log(result.gpu);
    console.table(result.windows.map(({ run, fps, p95, max, over50, distance, stops, commands, step }) => ({
      run: run || 'warm-up', fps, p95, max, over50, distance, stops: stops.join(''),
      commandMax: Math.max(0, ...commands.map(row => row.ms)), step,
    })));
  } finally { await close(); }
}

assert(!flag('--walk') || !flag('--zones'), 'Choose --walk or --zones');
if (flag('--walk')) await walk();
else if (flag('--zones')) await zones();
else await firstLoad();
