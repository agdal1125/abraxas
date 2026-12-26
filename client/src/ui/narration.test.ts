import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

async function setup() {
  vi.resetModules();
  const store = new Map<string, string>();
  const starts = vi.fn(), stops = vi.fn(), ramps = vi.fn();
  const decode = vi.fn(async () => ({}));
  const fetch = vi.fn(async () => new Response(new ArrayBuffer(1)));
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key),
    setItem: (key: string, value: string) => store.set(key, value),
  });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("AudioContext", class {
    state = "running"; currentTime = 3;
    decodeAudioData = decode;
    suspend = async () => {};
    createGain() { return { connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime: ramps } }; }
    createBufferSource() { return { connect() {}, start: starts, stop: stops }; }
  });
  const m = await import("./narration"), sound = await import("./sfx");
  window.dispatchEvent(new Event("pointerdown"));
  await sound.preloadFoley();
  fetch.mockClear(); decode.mockClear();
  return { ...m, ...sound, starts, stops, ramps, decode, store, fetch };
}

function hideAndReturn() {
  for (const hidden of [true, false]) {
    Object.assign(document, { hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  }
}
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));

it("is opt-in, honors the master switch and retains the preference when storage fails", async () => {
  const m = await setup();
  expect(m.narrationOn()).toBe(false);
  m.preloadNarration("en"); m.playNarration("awakening", "en");
  m.setNarration(true);
  expect(m.store.get("abraxas-narration")).toBe("on");
  m.setSound(false); m.playNarration("mirrors", "en");
  expect(m.fetch).not.toHaveBeenCalled();
  vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw Error("quota"); });
  m.setNarration(false);
  expect(m.narrationOn()).toBe(false);
});

it("shares one request per language and replaces the active channel even on fast skips", async () => {
  const m = await setup();
  m.setNarration(true);
  m.preloadNarration("en");
  m.playNarration("awakening", "en"); m.playNarration("threshold", "en");
  await flush();
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(String(m.fetch.mock.calls[0])).toContain("narration-en.mp3");
  expect(m.starts.mock.calls).toEqual([[3, 3.7, 4]]);
  m.playNarration("mirrors", "en");
  await flush();
  expect(m.stops).toHaveBeenCalledTimes(1);
  expect(m.starts).toHaveBeenLastCalledWith(3, 7.9, 3.2);
  m.preloadNarration("ko");
  expect(m.stops).toHaveBeenCalledTimes(2);
});

it.each(["choice", "mute", "hidden", "language", "skip", "disable"])("discards an in-flight decode after %s", async reason => {
  const m = await setup();
  m.setNarration(true);
  let finish!: () => void;
  m.decode.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({}); }));
  m.playNarration("awakening", "en");
  await flush();
  expect(m.decode).toHaveBeenCalledTimes(1);
  switch (reason) {
    case "choice": m.setMeasureQuiet(true); m.setMeasureQuiet(false, -5000); break;
    case "mute": m.setSound(false); m.setSound(true); break;
    case "hidden": hideAndReturn(); break;
    case "language": m.preloadNarration("ko"); break;
    case "skip": m.stopNarration(); break;
    case "disable": m.setNarration(false); m.setNarration(true); break;
  }
  finish(); await flush();
  expect(m.starts).not.toHaveBeenCalled();
});

it("limits the wait for a stalled decode and never starts the expired cue", async () => {
  const m = await setup();
  m.setNarration(true);
  let finish!: () => void;
  m.decode.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({}); }));
  vi.useFakeTimers();
  try {
    const started = vi.fn();
    void m.playNarration("threshold", "ko").then(started);
    await vi.advanceTimersByTimeAsync(1499);
    expect(started).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(started).toHaveBeenCalledOnce();
    finish();
    await m.playNarration("mirrors", "ko");
    expect(m.starts.mock.calls).toEqual([[3, 8.3, 3.4]]);
  } finally { vi.useRealTimers(); }
});

it("stops active voices for mute, hiding and measurement, with no replay", async () => {
  const m = await setup();
  m.setNarration(true);
  for (const cancel of [() => { m.setSound(false); m.setSound(true); }, hideAndReturn, () => m.setMeasureQuiet(true)]) {
    m.playNarration("threshold", "en"); await flush(); cancel();
  }
  m.playNarration("mirrors", "en"); await flush();
  expect(m.starts).toHaveBeenCalledTimes(3);
  expect(m.stops).toHaveBeenCalledTimes(3);
});

it("fades a cancelled voice before stopping it", async () => {
  const m = await setup();
  m.setNarration(true);
  m.playNarration("awakening", "en"); await flush();
  expect(m.ramps).not.toHaveBeenCalled();
  m.stopNarration();
  expect(m.ramps.mock.calls).toEqual([[0, 3.02]]);
  expect(m.stops.mock.calls).toEqual([[3.025]]);
  m.stopNarration();
  expect(m.stops).toHaveBeenCalledTimes(1);
});

it("stays silent on network, HTTP and decode errors without switching languages", async () => {
  const m = await setup();
  m.setNarration(true);
  m.fetch.mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce(new Response(null, { status: 404 }));
  m.decode.mockRejectedValueOnce(Error("invalid data"));
  for (let i = 0; i < 3; i++) { m.playNarration("threshold", "en"); await flush(); }
  expect(m.starts).not.toHaveBeenCalled();
  expect(m.fetch).toHaveBeenCalledTimes(3);
  expect(m.fetch.mock.calls.every(args => String(args).includes("narration-en.mp3"))).toBe(true);
  m.playNarration("threshold", "en"); await flush();
  expect(m.starts).toHaveBeenCalledTimes(1);
});

it.each([
  { lang: "ko", clips: [[0, 3.3], [3.5, 4.6], [8.3, 3.4]] },
  { lang: "en", clips: [[0, 3.5], [3.7, 4], [7.9, 3.2]] },
] as const)("bundles $lang and plays only the three mastered intervals", async ({ lang, clips }) => {
  const m = await setup();
  expect(m.narrationAvailable(lang)).toBe(true);
  m.setNarration(true);
  for (const cue of ["awakening", "threshold", "mirrors"] as const) {
    m.playNarration(cue, lang);
    await flush();
  }
  expect(m.fetch).toHaveBeenCalledTimes(1);
  expect(String(m.fetch.mock.calls[0])).toContain(`narration-${lang}.mp3`);
  expect(m.starts.mock.calls).toEqual(clips.map(([offset, duration]) => [3, offset, duration]));
});

it.each(["ko", "en"] as const)("cuts %s on measurement and blocks new speech until exactly 4000 ms after close", async lang => {
  const m = await setup();
  m.setNarration(true);
  m.playNarration("awakening", lang); await flush();
  m.setMeasureQuiet(true);
  expect(m.stops.mock.calls).toEqual([[3.025]]);
  m.playNarration("threshold", lang); await flush();
  const now = vi.spyOn(performance, "now").mockReturnValue(5000);
  try {
    m.setMeasureQuiet(false);
    now.mockReturnValue(8999);
    m.playNarration("mirrors", lang); await flush();
    expect(m.starts).toHaveBeenCalledTimes(1);
    now.mockReturnValue(9000);
    m.playNarration("mirrors", lang); await flush();
    expect(m.starts).toHaveBeenCalledTimes(2);
  } finally { now.mockRestore(); }
});
