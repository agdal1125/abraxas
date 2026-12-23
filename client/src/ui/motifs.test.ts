import { beforeEach, expect, it, vi } from "vitest";

interface Osc { frequency: number; startAt: number }
let oscs: Osc[], ctxState: string, clock: number, store: Record<string, string>;
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
const node = (extra = {}) => { const n: Record<string, unknown> = { connect: (to: unknown) => to, ...extra }; return n; };
class FakeAudioContext {
  state = ctxState; sampleRate = 8000; destination = {}; get currentTime() { return clock; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  createGain() { return node({ gain: param(), context: this }); }
  createBiquadFilter() { return node({ frequency: param(), Q: param(), type: "" }); }
  createOscillator() { const osc: Osc = { frequency: 0, startAt: -1 }; return node({ type: "", frequency: { ...param(), setValueAtTime: (hz: number) => { osc.frequency = hz; } }, start: (t: number) => { osc.startAt = t; }, stop() {}, ...{ _osc: oscs.push(osc) } }); }
}

async function load(unlock: boolean, state = "running") {
  vi.resetModules(); oscs = []; clock = 10; ctxState = state; store = {};
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
  vi.stubGlobal("window", new EventTarget());
  const sfx = await import("./sfx"), motifs = await import("./motifs");
  if (unlock) window.dispatchEvent(new Event("pointerdown"));
  return { ...sfx, ...motifs };
}
beforeEach(() => vi.unstubAllGlobals());

it("gives each guardian a distinct motif for both cues", async () => {
  const { MOTIFS } = await load(true);
  for (const cue of ["arrive", "ritualDone"] as const) {
    const shapes = Object.values(MOTIFS).map(m => JSON.stringify(m[cue].map(n => n.hz)));
    expect(new Set(shapes).size).toBe(4);
  }
  expect(new Set(Object.values(MOTIFS).map(m => JSON.stringify(m.voice))).size).toBe(4);
  for (const motif of Object.values(MOTIFS)) for (const cue of ["arrive", "ritualDone"] as const) {
    expect(motif[cue].length).toBeGreaterThanOrEqual(4); expect(motif[cue].length).toBeLessThanOrEqual(8);
    expect(motif.voice.attack).toBeGreaterThanOrEqual(.09);
    expect(motif.voice.wave).not.toBe("square");
    expect(Math.max(...motif[cue].map(n => n.hz))).toBeLessThanOrEqual(660);
    expect(.05 + Math.max(...motif[cue].map(n => n.at + n.length)) + (motif.voice.echo?.delay ?? 0)).toBeLessThanOrEqual(4);
  }
});

it("schedules notes on the audio clock", async () => {
  const { playMotif, MOTIFS } = await load(true);
  playMotif("lumi", "arrive");
  expect(oscs.length).toBeGreaterThan(0);
  expect(oscs.every(o => o.startAt >= 10)).toBe(true);
  expect(oscs.map(o => o.frequency)).toContain(MOTIFS.lumi.arrive[0]!.hz);
});

it("lets the story continue without an audio device and retries on a new touch", async () => {
  const m = await load(false);
  vi.stubGlobal("AudioContext", class { constructor() { throw new DOMException("Unavailable", "NotSupportedError"); } });
  window.dispatchEvent(new Event("pointerdown"));
  m.sfx.greet();
  expect(m.readyAudio()).toBeNull();
  expect(oscs).toHaveLength(0);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  window.dispatchEvent(new Event("pointerup"));
  m.sfx.greet();
  expect(oscs).toHaveLength(1);
});

it("does not queue steps or ribbons during interruption, then retries on release", async () => {
  const m = await load(true);
  const ctx = m.readyAudio()!;
  window.dispatchEvent(new Event("pointerup"));
  const resume = vi.spyOn(ctx, "resume").mockRejectedValue(new Error("activation"));
  Object.assign(ctx, { state: "interrupted" });
  m.sfx.step("stone"); m.sfx.ribbon(1);
  expect(oscs).toHaveLength(0);
  resume.mockImplementationOnce(async () => { Object.assign(ctx, { state: "running" }); });
  window.dispatchEvent(new Event("pointerup"));
  expect(ctx.state).toBe("running");
  m.sfx.ovenTick();
  expect(oscs).toHaveLength(1);
});

it("keeps mute in this tab when the preference cannot be saved", async () => {
  const m = await load(true);
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  m.setSound(false);
  expect(m.soundOn()).toBe(false);
  m.sfx.ovenTick();
  expect(oscs).toHaveLength(0);
  m.setSound(true);
  expect(store["abraxas-sound"]).toBe("on");
  m.sfx.ovenTick();
  expect(oscs).toHaveLength(1);
});

it("is silent before unlock, when muted, while the context is not running, and during measurement quiet", async () => {
  let m = await load(false); m.playMotif("moka", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true); m.setSound(false); m.playMotif("moka", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true, "suspended"); m.playMotif("echo", "arrive"); expect(oscs).toHaveLength(0);
  m = await load(true); m.setMeasureQuiet(true); m.playMotif("or", "ritualDone"); expect(oscs).toHaveLength(0);
});
