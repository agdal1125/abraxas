import { beforeEach, expect, it, vi } from "vitest";

interface Osc { frequency: number; startAt: number }
let oscs: Osc[], ctxState: string, clock: number, hook: { pointer?: () => void } = {}, store: Record<string, string>;
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
const node = (extra = {}) => { const n: Record<string, unknown> = { connect: (to: unknown) => to, ...extra }; return n; };
class FakeAudioContext {
  state = ctxState; sampleRate = 8000; destination = {}; get currentTime() { return clock; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  createGain() { return node({ gain: param(), context: this }); }
  createBuffer(_channels: number, size: number) { return { getChannelData: () => new Float32Array(size) }; }
  createBufferSource() { return node({ start() {}, stop() {} }); }
  createBiquadFilter() { return node({ frequency: param(), Q: param(), type: "" }); }
  createOscillator() { const osc: Osc = { frequency: 0, startAt: -1 }; return node({ type: "", frequency: { ...param(), setValueAtTime: (hz: number) => { osc.frequency = hz; } }, start: (t: number) => { osc.startAt = t; }, stop() {}, ...{ _osc: oscs.push(osc) } }); }
}

async function load(unlock: boolean, state = "running") {
  vi.resetModules(); oscs = []; clock = 10; ctxState = state; hook.pointer = () => {}; store = {};
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
  vi.stubGlobal("window", { addEventListener: (_: string, fn: () => void) => { hook.pointer = fn; } });
  const sfx = await import("./sfx"), motifs = await import("./motifs");
  if (unlock) (hook.pointer as () => void)();
  return { ...sfx, ...motifs };
}
beforeEach(() => vi.unstubAllGlobals());

it("retires the old mix even when a private window rejects the sound preference", async () => {
  const m = await load(true);
  vi.stubGlobal("localStorage", { getItem: () => "on", setItem: () => { throw Error("storage blocked"); } });
  const ctx = m.readyAudio()!, original = m.soundOutput(ctx);
  const fade = vi.spyOn(original.gain, "linearRampToValueAtTime");
  m.playFirstBell();
  m.setSound(false);
  expect(m.soundOn()).toBe(false);
  expect(fade).toHaveBeenCalledWith(0, expect.closeTo(clock + .018, 4));
  expect(m.readyAudio()).toBeNull();
  m.setSound(true);
  expect(m.soundOutput(ctx)).not.toBe(original);
});

it.each([[0, 0], [.75, .0075], [2, .015]])("fades from the current breeze level after %ss", async (age, level) => {
  const m = await load(true), ctx = m.readyAudio()!;
  const gains = vi.spyOn(ctx, "createGain");
  m.setAmbience(true);
  const breeze = gains.mock.results[0]!.value.gain;
  const hold = vi.spyOn(breeze, "setValueAtTime");
  clock += age;
  m.setAmbience(false);
  expect(hold).toHaveBeenCalledWith(expect.closeTo(level, 5), clock);
});

it("gives each guardian a distinct motif for both cues", async () => {
  const { MOTIFS } = await load(true);
  for (const cue of ["arrive", "ritualDone"] as const) {
    const shapes = Object.values(MOTIFS).map(m => JSON.stringify(m[cue].map(n => n.hz)));
    expect(new Set(shapes).size).toBe(4);
  }
  expect(new Set(Object.values(MOTIFS).map(m => JSON.stringify(m.voice))).size).toBe(4);
  for (const motif of Object.values(MOTIFS)) for (const cue of ["arrive", "ritualDone"] as const) {
    expect(motif[cue].length).toBeGreaterThanOrEqual(4); expect(motif[cue].length).toBeLessThanOrEqual(8);
    expect(Math.max(...motif[cue].map(n => n.at + n.length))).toBeLessThanOrEqual(4);
  }
});

it("schedules notes on the audio clock", async () => {
  const { playMotif, MOTIFS } = await load(true);
  playMotif("lumi", "arrive");
  expect(oscs.length).toBeGreaterThan(0);
  expect(oscs.every(o => o.startAt >= 10)).toBe(true);
  expect(oscs.map(o => o.frequency)).toContain(MOTIFS.lumi.arrive[0]!.hz);
});

it("rings the old bell one semitone flat with two partials, only when audible", async () => {
  const muted = await load(false);
  muted.playFirstBell(); expect(oscs).toHaveLength(0);
  const m = await load(true);
  m.setSound(false); m.playFirstBell(); expect(oscs).toHaveLength(0);
  m.setSound(true); m.playFirstBell();
  expect(oscs).toHaveLength(3);
  expect(oscs[0]?.frequency).toBeCloseTo(415.305);
  m.setMeasureQuiet(true); m.playFirstBell();
  expect(oscs).toHaveLength(3);
});

it("is silent before unlock, when muted, while the context is not running, and during measurement quiet", async () => {
  let m = await load(false); m.playMotif("moka", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true); m.setSound(false); m.playMotif("moka", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true, "suspended"); m.playMotif("echo", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true); m.setMeasureQuiet(true); m.playMotif("or", "ritualDone"); expect(oscs).toHaveLength(0);
});
