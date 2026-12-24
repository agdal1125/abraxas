/**
 * Automatic render quality steps for slow phones.
 *
 * Quality goes down one step at a time, and only after the average frame time stays high for two windows in a
 * row. Devices that keep up never leave step 0, so their picture is unchanged.
 *
 * Some devices hold requestAnimationFrame at a fixed rate (30 fps in iPhone Low Power Mode), where drawing less
 * saves no frame time. So the last step is checked once: if the descent did not pay off, quality returns to the
 * step it started from and the frame time measured there becomes the device's normal.
 */
export type QualityStep = {
  /** Upper bound for the renderer pixel ratio. */
  pixelRatio: number;
  /** The shadow map is redrawn every Nth frame. */
  shadowEvery: number;
  /** Share of the fine ground cover (grass, clover, wildflowers) that is drawn. Trees and bushes always stay. */
  flora: number;
};

export const QUALITY_STEPS: readonly QualityStep[] = [
  { pixelRatio: Infinity, shadowEvery: 1, flora: 1 },
  { pixelRatio: Infinity, shadowEvery: 2, flora: 1 },
  { pixelRatio: 1.25, shadowEvery: 2, flora: .8 },
  { pixelRatio: 1, shadowEvery: 2, flora: .65 },
];

/** Mean frame time above this (about 36 fps) counts as too slow. */
export const SLOW_FRAME_SECONDS = 0.028;
export const WINDOW_FRAMES = 120;
/** A descent has to cut the frame time by at least this share to be kept. */
export const MIN_IMPROVEMENT = 0.1;
/** On a capped device, frames count as slow only from this share above the capped frame time. */
export const CAPPED_SLOWDOWN = 0.15;

/** A window this fast shows that the frame rate cap is gone, for example after leaving Low Power Mode. */
export const UNCAPPED_FRAME_SECONDS = 0.022;

export class QualityGovernor {
  private sum = 0;
  private count = 0;
  /** Windows in a row that support the next move. */
  private windows = 0;
  private current = 0;
  /** Where the ongoing descent began and its mean frame time there. Null while no descent is under way. */
  private descent: { step: number; seconds: number } | null = null;
  /** Mean frame time that lower quality failed to improve. Null until that happens and again once the cap is gone. */
  private cappedSeconds: number | null = null;

  constructor(private readonly maxStep = QUALITY_STEPS.length - 1) {}

  get step(): number { return this.current; }

  /** Feed the seconds since the previous frame. Returns the new step when it changes, otherwise null. */
  sample(elapsed: number): number | null {
    // Stalls (tab switches, a long garbage collection, the first frame) say nothing about steady rendering.
    if (!(elapsed > 0) || elapsed > 0.25) return null;
    const atLastStep = this.current >= this.maxStep;
    if (atLastStep && !this.descent) return null;
    this.sum += elapsed; this.count++;
    if (this.count < WINDOW_FRAMES) return null;
    const mean = this.sum / this.count;
    this.sum = 0; this.count = 0;
    return atLastStep ? this.judgeDescent(mean) : this.stepDownWhenSlow(mean);
  }

  /** Drop the partial window, for example when the page comes back from the background. */
  resetWindow(): void { this.sum = 0; this.count = 0; this.windows = 0; }

  private stepDownWhenSlow(mean: number): number | null {
    if (mean <= UNCAPPED_FRAME_SECONDS) this.cappedSeconds = null;
    const slow = this.cappedSeconds === null ? mean > SLOW_FRAME_SECONDS : mean >= this.cappedSeconds * (1 + CAPPED_SLOWDOWN);
    if (!slow) { this.windows = 0; this.descent = null; return null; }
    if (++this.windows < 2) return null;
    this.windows = 0;
    this.descent ??= { step: this.current, seconds: mean };
    return ++this.current;
  }

  /** Keeps the last step if it paid off, otherwise restores the step the descent started from. */
  private judgeDescent(mean: number): number | null {
    // The first window still contains the cost of switching steps, so the second one decides.
    if (!this.descent || ++this.windows < 2) return null;
    const { step, seconds } = this.descent;
    this.windows = 0; this.descent = null;
    if (mean <= seconds * (1 - MIN_IMPROVEMENT)) return null;
    this.cappedSeconds = seconds;
    return this.current = step;
  }
}
