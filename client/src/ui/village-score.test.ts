import { afterEach, expect, it, vi } from "vitest";

function clock() {
  const notes: { start: number; offset: number; end: number; rate: number }[] = [];
  const connect = (target: AudioNode) => target;
  const ctx = {
    currentTime: 0, state: "running",
    decodeAudioData: vi.fn(async () => ({})),
    createGain: () => ({ connect, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }),
    createBufferSource() {
      const playbackRate = { value: 1 };
      return {
        playbackRate, connect,
        start(start: number, offset: number) { notes.push({ start, offset, end: 0, rate: playbackRate.value }); },
        stop(end: number) { notes.at(-1)!.end = end; },
      };
    },
  };
  return { ctx, notes, audio: ctx as unknown as AudioContext };
}

const file = { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it("shares one download and schedules each bar once without replaying a backlog", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => file));
  const { villageScore } = await import("./village-score");
  const { ctx, notes, audio } = clock();
  const tick = villageScore(audio, {} as AudioNode);
  tick();
  expect(notes).toHaveLength(0);
  await vi.waitFor(() => { tick(); expect(notes).toHaveLength(6); });
  tick();
  ctx.currentTime = 50;
  ctx.state = "suspended";
  tick();
  expect(notes).toHaveLength(6);
  ctx.state = "running";
  tick();
  expect(notes).toHaveLength(11);
  expect(notes.slice(6).every(n => n.start > 50 && n.start < 56)).toBe(true);
  for (let i = 1; i < 48; i++) { ctx.currentTime = 50 + 6 * i; tick(); }
  for (const { start, end, offset, rate } of notes) {
    expect(end).toBeGreaterThan(start);
    expect(offset + (end - start) * rate).toBeLessThan(offset < 1 ? 8 : 18);
  }
  const resume = villageScore(audio, {} as AudioNode);
  const count = notes.length;
  await vi.waitFor(() => { resume(); expect(notes).toHaveLength(count + 6); });
  expect(fetch).toHaveBeenCalledOnce();
  expect(ctx.decodeAudioData).toHaveBeenCalledOnce();
});

it("leaves a failed score quiet until the next entry retries it", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue(file));
  const { villageScore } = await import("./village-score");
  const { ctx, notes, audio } = clock();
  const tick = villageScore(audio, {} as AudioNode);
  await new Promise(resolve => setTimeout(resolve, 0));
  tick();
  expect(notes).toHaveLength(0);
  expect(ctx.decodeAudioData).not.toHaveBeenCalled();
  const retry = villageScore(audio, {} as AudioNode);
  await vi.waitFor(() => { retry(); expect(notes).toHaveLength(6); });
  expect(fetch).toHaveBeenCalledTimes(2);
});
