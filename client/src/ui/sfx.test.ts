import { afterEach, expect, it, vi } from "vitest";
import { measureQuiet, setMeasureQuiet, stepVoice, type Ground } from "./sfx";

const grounds: Ground[] = ["moss", "path", "stone"];

it("gives each ground its own footfall outside measurement quiet", () => {
  const voices = grounds.map(ground => JSON.stringify(stepVoice(ground, 0, false)));
  expect(new Set(voices).size).toBe(3);
});

it("keeps both feet low and soft on every surface", () => {
  for (const ground of grounds) for (const foot of [0, 1] as const) {
    const { center, gain, length } = stepVoice(ground, foot, false);
    expect(center).toBeLessThan(300);
    expect(gain).toBeLessThan(.55);
    expect(length).toBeGreaterThan(.09);
  }
});

it("plays one fixed footfall whatever the ground while measurement is quiet", () => {
  for (const side of [0, 1] as const) {
    const voices = grounds.map(ground => JSON.stringify(stepVoice(ground, side, true)));
    expect(new Set(voices).size).toBe(1);
  }
});

it("stays quiet while choices are open and for a few seconds after they close", () => {
  setMeasureQuiet(false, 0);
  expect(measureQuiet(1)).toBe(false);
  setMeasureQuiet(true, 10);
  expect(measureQuiet(5000)).toBe(true);
  setMeasureQuiet(false, 6000);
  expect(measureQuiet(6000 + 3999)).toBe(true);
  expect(measureQuiet(6000 + 4000)).toBe(false);
});

afterEach(() => vi.unstubAllGlobals());

async function unlock(decode = vi.fn(async () => ({}))) {
  vi.resetModules();
  const starts = vi.fn(), stops = vi.fn(), ramps = vi.fn(), pitches = vi.fn();
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime: ramps, exponentialRampToValueAtTime() {} });
  const gains: ReturnType<typeof param>[] = [];
  const filters: { type: string; frequency: { value: number }; gain: { value: number } }[] = [];
  const createBuffer = vi.fn((_channels: number, size: number, _rate: number) => ({ getChannelData: () => new Float32Array(size) }));
  const connect = (to: unknown) => to;
  const fetch = vi.fn(async () => new Response(new ArrayBuffer(1)));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("AudioContext", class {
    state = "running"; sampleRate = 48000; currentTime = 1;
    decodeAudioData = decode;
    suspend = async () => {};
    createBuffer = createBuffer;
    createGain() { const gain = param(); gains.push(gain); return { connect, gain }; }
    createBiquadFilter() {
      const filter = { connect, type: "", frequency: param(), Q: param(), gain: param() };
      filters.push(filter);
      return filter;
    }
    createBufferSource() { return { connect, start: starts, stop: stops }; }
    createOscillator() { return { connect, start: starts, stop: stops, frequency: { setValueAtTime: pitches } }; }
  });
  const m = await import("./sfx");
  window.dispatchEvent(new Event("pointerdown"));
  return { ...m, starts, stops, ramps, filters, gains, pitches, createBuffer, fetch };
}

it("uses synthesis immediately while loading, never plays a backlog and decodes once", async () => {
  let resolve!: () => void;
  const pending = new Promise<object>(done => { resolve = () => done({}); });
  const m = await unlock(vi.fn(() => pending));
  m.sfx.step("path");
  expect(m.filters[0]?.frequency.value).toBe(stepVoice("path", 0, false).center);
  resolve();
  await m.preloadFoley();
  expect(m.starts).toHaveBeenCalledTimes(2);
  m.sfx.step("path");
  expect(m.starts).toHaveBeenLastCalledWith(1, .99, .24);
  expect(m.fetch).toHaveBeenCalledTimes(1);
});

it("keeps a fixed step and omits all carry sounds on branched routes even with samples ready", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.sfx.pickup(true); m.sfx.place(true);
  expect(m.starts).not.toHaveBeenCalled();
  m.sfx.step("stone", true);
  expect(m.filters[0]?.frequency.value).toBe(stepVoice("moss", 0, true).center);
});

it("cuts samples and scheduled tails when a choice opens and gates both playback paths", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.sfx.pickup(); m.sfx.gateResonance();
  m.stops.mockClear();
  m.setMeasureQuiet(true);
  expect(m.stops).toHaveBeenCalledTimes(3);
  m.starts.mockClear();
  m.sfx.pickup(); m.sfx.place(); m.sfx.fragment(); m.sfx.gateResonance();
  expect(m.playFoley("bookTok")).toBe(false);
  expect(m.starts).not.toHaveBeenCalled();
  m.sfx.step("path");
  expect(m.filters[0]?.frequency.value).toBe(stepVoice("moss", 0, true).center);
});

it("softens only the two sand recordings and leaves the fixed heels and other foley alone", async () => {
  const m = await unlock();
  await m.preloadFoley();
  const level = .22 * 10 ** (7 / 20);
  for (const ground of grounds) { m.sfx.step(ground); m.sfx.step(ground); }
  m.playFoley("bookTok");
  const sand = level * 10 ** (2.2 / 20);
  expect(m.gains.filter(g => g.value).map(g => g.value)).toEqual([level, level, sand, sand, level, level, .22]);
  expect(m.filters.filter(f => f.type === "lowpass").map(f => f.frequency.value)).toEqual([700, 700]);
  expect(m.filters).toHaveLength(8);
  for (const filter of m.filters.filter(f => f.type !== "lowpass")) {
    expect(filter).toMatchObject({ type: "peaking", frequency: { value: 550 }, gain: { value: 4 } });
  }
  m.setMeasureQuiet(true);
  for (const side of [0, 1] as const) {
    m.gains.length = 0;
    m.sfx.step("stone");
    expect(m.gains[0]?.value).toBeCloseTo(level * stepVoice("moss", side, true).gain, 6);
  }
  expect(m.createBuffer.mock.calls.map(call => call[2])).toEqual([8000, 8000, 8000, 8000]);
});

it("cuts a guardian's arrival chime if the first choice opens immediately", async () => {
  const m = await unlock();
  m.sfx.greet();
  m.stops.mockClear();
  m.setMeasureQuiet(true);
  expect(m.stops).toHaveBeenCalledExactlyOnceWith(1.025);
});

it("plays one invariant mirror chime, cuts its tails and respects the full quiet window", async () => {
  const m = await unlock();
  expect(m.sfx.mirror).toHaveLength(0);
  m.sfx.mirror();
  const pitches = [[392, 1], [588, 1], [1176, 1], [1179, 1]];
  expect(m.pitches.mock.calls).toEqual(pitches);
  const envelope = [...m.ramps.mock.calls];
  m.stops.mockClear();
  m.setMeasureQuiet(true);
  expect(m.stops.mock.calls).toEqual(Array(4).fill([1.025]));
  m.pitches.mockClear(); m.ramps.mockClear();
  m.sfx.mirror();
  m.setMeasureQuiet(false, 1);
  const now = vi.spyOn(performance, "now").mockReturnValue(4000);
  try {
    m.sfx.mirror();
    expect(m.pitches).not.toHaveBeenCalled();
    now.mockReturnValue(4001);
    m.sfx.mirror();
    expect(m.pitches.mock.calls).toEqual(pitches);
    expect(m.ramps.mock.calls).toEqual(envelope);
  } finally { now.mockRestore(); }
});

it("plays separate contacts for each minigame and the same brush for every ribbon", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.sfx.ovenThud(); m.sfx.bookTok(); m.sfx.bookSwap(); m.sfx.gearClick();
  m.sfx.ribbon(0); m.sfx.ribbon(3);
  expect(m.starts.mock.calls.filter(c => c.length === 3).map(c => c[1])).toEqual([7.6, 8.08, 8.56, 9.04, 9.52, 9.52]);
});

it("stops live samples on mute and tab hide, without replay on return", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.sfx.gateResonance(); m.setSound(false); m.sfx.gateResonance(); m.setSound(true);
  m.sfx.bookSwap();
  for (const hidden of [true, false]) {
    Object.assign(document, { hidden }); document.dispatchEvent(new Event("visibilitychange"));
  }
  expect(m.starts).toHaveBeenCalledTimes(2);
  expect(m.stops).toHaveBeenCalledTimes(2);
});

it("fades cancelled voices, but cuts at once on tab hide so no tail sounds on return", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.sfx.bookSwap(); m.stopFoley();
  expect(m.ramps.mock.calls).toEqual([[0, 1.02]]);
  expect(m.stops.mock.calls).toEqual([[1.025]]);
  m.sfx.bookSwap();
  Object.assign(document, { hidden: true }); document.dispatchEvent(new Event("visibilitychange"));
  expect(m.ramps).toHaveBeenCalledTimes(1);
  expect(m.stops.mock.calls).toEqual([[1.025], []]);
});

it("retains synthesized contacts on decode failure and allows a later preload", async () => {
  const m = await unlock(vi.fn(async () => ({})).mockRejectedValueOnce(Error("decode")));
  await m.preloadFoley();
  m.sfx.bookSwap();
  expect(m.starts).toHaveBeenCalledTimes(3);
  await m.preloadFoley();
  expect(m.playFoley("bookSwap")).toBe(true);
});

it("falls back offline without repeated requests and works without a decoder", async () => {
  const m = await unlock(vi.fn(async () => ({})).mockRejectedValueOnce(Error("decode")));
  await m.preloadFoley();
  m.fetch.mockRejectedValueOnce(Error("offline"));
  await m.preloadFoley();
  m.sfx.step("moss"); m.sfx.step("stone");
  expect(m.fetch).toHaveBeenCalledTimes(2);
  Object.assign(m.readyAudio()!, { decodeAudioData: undefined });
  await m.preloadFoley();
  m.sfx.gateResonance();
  expect(m.starts).toHaveBeenCalledTimes(5);
  expect(m.fetch).toHaveBeenCalledTimes(2);
});

it("blocks decoded audio at 3999ms and releases it at 4000ms", async () => {
  const m = await unlock();
  await m.preloadFoley();
  m.setMeasureQuiet(true, 0); m.setMeasureQuiet(false, 1);
  const now = vi.spyOn(performance, "now").mockReturnValue(4000);
  try {
    expect(m.playFoley("fragment")).toBe(false);
    now.mockReturnValue(4001);
    expect(m.playFoley("fragment")).toBe(true);
  } finally { now.mockRestore(); }
});
