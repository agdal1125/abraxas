import { describe, expect, it } from "vitest";
import { QualityGovernor, QUALITY_STEPS, WINDOW_FRAMES, fixedDrawingBuffer, renderSurface } from "./quality";

const feed = (governor: QualityGovernor, seconds: number, frames: number): number[] => {
  const changes: number[] = [];
  for (let i = 0; i < frames; i++) { const next = governor.sample(seconds); if (next !== null) changes.push(next); }
  return changes;
};

describe("quality governor", () => {
  it("never leaves step 0 on a device that holds 60 fps", () => {
    expect(feed(new QualityGovernor(), 1 / 60, WINDOW_FRAMES * 20)).toEqual([]);
  });

  it("steps down once per two slow windows and stops at the last step", () => {
    const governor = new QualityGovernor();
    expect(feed(governor, 1 / 20, WINDOW_FRAMES)).toEqual([]);
    expect(feed(governor, 1 / 20, WINDOW_FRAMES)).toEqual([1]);
    expect(feed(governor, 1 / 20, WINDOW_FRAMES * 20)).toEqual([2, 3]);
    expect(governor.step).toBe(QUALITY_STEPS.length - 1);
  });

  it("does not react to a single slow window or to stalls", () => {
    const governor = new QualityGovernor();
    feed(governor, 1 / 20, WINDOW_FRAMES);
    feed(governor, 1 / 60, WINDOW_FRAMES);
    feed(governor, 1 / 20, WINDOW_FRAMES);
    expect(governor.step).toBe(0);
    feed(governor, 2, WINDOW_FRAMES * 4);
    feed(governor, 0, WINDOW_FRAMES * 4);
    expect(governor.step).toBe(0);
  });

  it("can be pinned below the last step", () => {
    const governor = new QualityGovernor(0);
    expect(feed(governor, 1 / 10, WINDOW_FRAMES * 10)).toEqual([]);
  });
});

describe("the village drawing buffer", () => {
  it("limits the resize workaround to WebKit on Windows", () => {
    const vendor = "Apple Computer, Inc.";
    expect(fixedDrawingBuffer({ platform: "Win32", vendor })).toBe(true);
    for (const platform of ["iPhone", "iPad", "MacIntel"]) expect(fixedDrawingBuffer({ platform, vendor })).toBe(false);
    expect(fixedDrawingBuffer({ platform: "Win32", vendor: "Google Inc." })).toBe(false);
    expect(fixedDrawingBuffer({ platform: "Win32", vendor: "" })).toBe(false);
  });

  const view = (clientWidth: number, clientHeight: number, inert = false) => ({ clientWidth, clientHeight, inert });
  it("keeps one landscape buffer before and across a phone rotation", () => {
    const first = renderSurface(view(390, 844, true), 1.5);
    expect(first).toEqual({ width: 844, height: 390, ratio: 1.5 });
    const play = renderSurface(view(844, 390), 1.5, first);
    expect(play).toBe(first);
    const hidden = renderSurface(view(380, 720, true), 1, play);
    expect(hidden).toBe(first);
    expect(renderSurface(view(844, 390), 1.5, hidden)).toBe(first);
  });

  it("honours an unblocked tablet and real quality changes", () => {
    const play = renderSurface(view(768, 1024), 1.5);
    expect(play).toEqual({ width: 768, height: 1024, ratio: 1.5 });
    expect(renderSurface(view(768, 1024), 1, play)).toEqual({ ...play, ratio: 1 });
    expect(renderSurface(view(1024, 768), 1.5, play)).toEqual({ width: 1024, height: 768, ratio: 1.5 });
  });
});
