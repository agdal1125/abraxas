import { describe, expect, it } from "vitest";
import { QualityGovernor, QUALITY_STEPS, WINDOW_FRAMES } from "./quality";

const feed = (governor: QualityGovernor, seconds: number, frames: number): number[] => {
  const changes: number[] = [];
  for (let i = 0; i < frames; i++) { const next = governor.sample(seconds); if (next !== null) changes.push(next); }
  return changes;
};

/** Feeds a device whose frame time depends on the current step, and returns every step change. */
const play = (governor: QualityGovernor, secondsAt: (step: number) => number, windows: number): number[] => {
  const changes: number[] = [];
  for (let i = 0; i < WINDOW_FRAMES * windows; i++) changes.push(...feed(governor, secondsAt(governor.step), 1));
  return changes;
};

const LAST = QUALITY_STEPS.length - 1;
const CAPPED = 1 / 30;
/** Windows for a full descent plus the check at the last step. */
const FULL_CYCLE = LAST * 2 + 2;

describe("quality governor", () => {
  it("never leaves step 0 on a device that holds 60 fps", () => {
    expect(feed(new QualityGovernor(), 1 / 60, WINDOW_FRAMES * 20)).toEqual([]);
  });

  it("steps down once per two slow windows and stops at the last step", () => {
    const governor = new QualityGovernor();
    const gpuBound = (step: number) => [.06, .054, .046, .04][step]!;
    expect(play(governor, gpuBound, 1)).toEqual([]);
    expect(play(governor, gpuBound, 1)).toEqual([1]);
    expect(play(governor, gpuBound, 40)).toEqual([2, 3]);
    expect(governor.step).toBe(LAST);
  });

  it("stays on the first step that makes a slow GPU fast enough", () => {
    const governor = new QualityGovernor();
    expect(play(governor, step => step < 2 ? .036 : .02, 40)).toEqual([1, 2]);
  });

  it("keeps the last step only when the frame time fell by at least 10%", () => {
    const kept = new QualityGovernor(), restored = new QualityGovernor();
    expect(play(kept, step => step < LAST ? .05 : .0449, 40)).toEqual([1, 2, 3]);
    expect(play(restored, step => step < LAST ? .05 : .0451, FULL_CYCLE)).toEqual([1, 2, 3, 0]);
  });

  it("ignores the cost of switching steps when it checks the last step", () => {
    const governor = new QualityGovernor();
    const gpuBound = (step: number) => step < LAST ? .05 : .035;
    play(governor, gpuBound, LAST * 2);
    expect(feed(governor, .06, WINDOW_FRAMES)).toEqual([]);
    expect(play(governor, gpuBound, 40)).toEqual([]);
    expect(governor.step).toBe(LAST);
  });

  it("restores the original step on a device capped at 30 fps and does not oscillate", () => {
    const governor = new QualityGovernor();
    expect(play(governor, () => CAPPED, FULL_CYCLE)).toEqual([1, 2, 3, 0]);
    expect(play(governor, () => CAPPED, 400)).toEqual([]);
    expect(play(governor, () => CAPPED * 1.14, 40)).toEqual([]);
    expect(governor.step).toBe(0);
  });

  it("steps down again on a capped device once frames get at least 15% slower", () => {
    const governor = new QualityGovernor();
    play(governor, () => CAPPED, FULL_CYCLE);
    const heavyScene = (step: number) => step === 0 ? CAPPED * 1.16 : CAPPED;
    expect(play(governor, heavyScene, 1)).toEqual([]);
    expect(play(governor, heavyScene, 40)).toEqual([1]);
  });

  it("reacts to ordinary slow frames again once the cap is gone", () => {
    const slow = (step: number) => step === 0 ? .03 : .02;
    const stillCapped = new QualityGovernor(), uncapped = new QualityGovernor();
    for (const governor of [stillCapped, uncapped]) play(governor, () => CAPPED, FULL_CYCLE);
    play(stillCapped, () => .025, 1);
    expect(play(stillCapped, slow, 10)).toEqual([]);
    play(uncapped, () => 1 / 60, 1);
    expect(play(uncapped, slow, 10)).toEqual([1]);
  });

  it("returns to the step a later descent started from", () => {
    const governor = new QualityGovernor();
    expect(play(governor, step => step === 0 ? .04 : .02, 10)).toEqual([1]);
    expect(play(governor, () => CAPPED, 40)).toEqual([2, 3, 1]);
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
    expect(governor.step).toBe(0);
  });
});
