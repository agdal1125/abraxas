// Sound effects, synthesized with Web Audio: no files to load or license.
// Minigames, footsteps and one outdoor bed use these. Measured choices stay silent and the bed never changes with an answer, so sound never nudges one.
const KEY = "abraxas-sound";
const VOLUME = .22;
let context: AudioContext | null = null;

let localSetting: boolean | undefined;
let output: GainNode | undefined;

export function soundOn(): boolean {
  if (localSetting !== undefined) return localSetting;
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSound(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); localSetting = undefined; }
  catch { localSetting = on; }
  if (!on && output) {
    // Retire the whole mix. Turning sound back on must not bring back the
    // tail of a bell or any of the notes scheduled before the mute.
    const now = output.context.currentTime;
    output.gain.setValueAtTime(1, now);
    output.gain.linearRampToValueAtTime(0, now + .018);
    output = undefined;
  }
  syncBed();
}

export function soundOutput(ctx: AudioContext): GainNode {
  if (!output) { output = ctx.createGain(); output.connect(ctx.destination); }
  return output;
}

function audio(): AudioContext | null {
  if (!soundOn() || typeof AudioContext === "undefined") return null;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume().catch(() => {});
  return context;
}
/** The running context for long cues, or null while sound is off, not yet unlocked by a user gesture, or not running. */
export function readyAudio(): AudioContext | null { const ctx = unlocked ? audio() : null; return ctx?.state === "running" ? ctx : null; }
// The ribbon also plays on a timer. Unlock on the first pointer or keyboard gesture.
let unlocked = false;
function unlock(): void { unlocked = true; audio(); syncBed(); }
if (typeof window !== "undefined") {
  window.addEventListener("keydown", unlock, { capture: true, once: true });
  window.addEventListener("pointerdown", unlock, { capture: true, once: true });
}
// Nothing plays while the page is in the background.
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (!context) return; if (document.hidden) void context.suspend().catch(() => {}); else if (soundOn()) void context.resume().catch(() => {}); });

// Outdoor bed: one looped breeze, quiet enough to sit under footsteps. The world asks for it; the sound setting and the first touch decide whether it plays.
const BED_LEVEL = .015, BED_FADE_IN = 1.5, BED_FADE_OUT = .8;
let bedWanted = false, bed: { source: AudioBufferSourceNode; sway: OscillatorNode; amp: GainNode; started: number } | null = null;
export function setAmbience(active: boolean): void { if (active !== bedWanted) { bedWanted = active; syncBed(); } }
function syncBed(): void {
  const on = bedWanted && unlocked && soundOn();
  if (on && !bed) {
    const ctx = audio(); if (!ctx) return;
    const size = ctx.sampleRate * 4, buffer = ctx.createBuffer(1, size, ctx.sampleRate), data = buffer.getChannelData(0);
    // Brown-ish noise, cross-faded over the last half second so the loop point is not heard.
    let last = 0; for (let i = 0; i < size; i++) { last = (last + (Math.random() * 2 - 1) * .04) * .995; data[i] = last * 6; }
    const seam = Math.floor(ctx.sampleRate * .5); for (let i = 0; i < seam; i++) { const mix = i / seam; data[size - seam + i] = data[size - seam + i]! * (1 - mix) + data[i]! * mix; }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
    source.buffer = buffer; source.loop = true; filter.type = "lowpass"; filter.frequency.value = 900;
    sway.frequency.value = .09; depth.gain.value = 260; sway.connect(depth).connect(filter.frequency);
    // A fade can be cancelled before the device renders its first sample.
    // Never revert to Web Audio's default gain of one on that frame.
    const started = ctx.currentTime;
    amp.gain.value = 0;
    amp.gain.setValueAtTime(0, started); amp.gain.linearRampToValueAtTime(BED_LEVEL, started + BED_FADE_IN);
    source.connect(filter).connect(amp).connect(soundOutput(ctx)); source.start(); sway.start();
    bed = { source, sway, amp, started };
  } else if (!on && bed && context) {
    const { source, sway, amp, started } = bed, now = context.currentTime, end = now + BED_FADE_OUT; bed = null;
    const level = BED_LEVEL * Math.min(1, (now - started) / BED_FADE_IN);
    amp.gain.cancelScheduledValues(now); amp.gain.setValueAtTime(level, now); amp.gain.linearRampToValueAtTime(0, end);
    source.stop(end + .05); sway.stop(end + .05);
  }
}

function tone(frequency: number, { at = 0, length = .3, type = "triangle" as OscillatorType, gain = 1, slideTo }: { at?: number; length?: number; type?: OscillatorType; gain?: number; slideTo?: number } = {}): void {
  const ctx = audio(); if (!ctx) return;
  const start = ctx.currentTime + at, osc = ctx.createOscillator(), amp = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(frequency, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  amp.gain.setValueAtTime(0, start); amp.gain.linearRampToValueAtTime(VOLUME * gain, start + .008); amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(amp).connect(soundOutput(ctx)); osc.start(start); osc.stop(start + length + .02);
}
function noise(center: number, { at = 0, length = .06, gain = 1, q = 4 }: { at?: number; length?: number; gain?: number; q?: number } = {}): void {
  const ctx = audio(); if (!ctx) return;
  const start = ctx.currentTime + at, size = Math.ceil(ctx.sampleRate * length), buffer = ctx.createBuffer(1, size, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  source.buffer = buffer; filter.type = "bandpass"; filter.frequency.value = center; filter.Q.value = q; amp.gain.value = VOLUME * gain;
  source.connect(filter).connect(amp).connect(soundOutput(ctx)); source.start(start);
}

// Measurement quiet: while a measured choice is open, and for a few seconds after one is answered, nothing may depend on where the player stands,
// who is talking or what was picked. Footsteps fall back to one fixed voice then. The world calls this; sound itself never reads a choice.
const QUIET_GRACE_MS = 4000;
let quietOpen = false, quietUntil = 0;
const quietListeners = new Set<() => void>();
/** Runs when a measured choice opens, so a cue already playing can be cut off. */
export function onMeasureQuiet(listener: () => void): void { quietListeners.add(listener); }
export function setMeasureQuiet(open: boolean, now = performance.now()): void { if (quietOpen && !open) quietUntil = now + QUIET_GRACE_MS; const opening = open && !quietOpen; quietOpen = open; if (opening) quietListeners.forEach(listener => listener()); }
export function measureQuiet(now = performance.now()): boolean { return quietOpen || now < quietUntil; }

export type Ground = "moss" | "path" | "stone";
export interface StepVoice { center: number; length: number; gain: number; q: number; tick?: { frequency: number; gain: number } }
/** Fixed voice for quiet times, and the moss voice outside them. */
const MOSS_STEP: [StepVoice, StepVoice] = [{ center: 310, length: .08, gain: .5, q: 1.1 }, { center: 360, length: .08, gain: .5, q: 1.1 }];
const GROUND_STEPS: Record<Ground, [StepVoice, StepVoice]> = {
  moss: MOSS_STEP,
  // Star-sand: a drier, higher grain.
  path: [{ center: 1500, length: .06, gain: .32, q: 1.4 }, { center: 1750, length: .06, gain: .32, q: 1.4 }],
  // Slab: a short hard tap with a faint low body.
  stone: [{ center: 640, length: .045, gain: .6, q: 2.2, tick: { frequency: 170, gain: .14 } }, { center: 720, length: .045, gain: .6, q: 2.2, tick: { frequency: 190, gain: .14 } }],
};
/** The footfall for a ground and foot. While measurement is quiet the ground is ignored, so the sound never changes with the scene. */
export function stepVoice(ground: Ground, side: 0 | 1, quiet: boolean): StepVoice { return (quiet ? MOSS_STEP : GROUND_STEPS[ground])[side]; }

let stepSide: 0 | 1 = 0;
const RIBBON_NOTES = [523.25, 587.33, 659.25, 783.99]; // C5 D5 E5 G5: any order sounds pleasant.
export const sfx = {
  /** One soft footfall. The two feet differ slightly so a walk does not sound like a metronome. */
  // `fixed` holds the one quiet voice while an errand phase sends the player somewhere chosen by an earlier answer,
  // so the ground under an answer-chosen route never sounds different from the other answer's route.
  step: (ground: Ground = "moss", fixed = false) => {
    stepSide = stepSide ? 0 : 1;
    const voice = stepVoice(ground, stepSide, fixed || measureQuiet());
    noise(voice.center, { length: voice.length, gain: voice.gain, q: voice.q });
    if (voice.tick) tone(voice.tick.frequency, { length: .05, type: "sine", gain: voice.tick.gain });
  },
  /** One memory fragment gathered: a soft rising three-note shimmer. The same whichever answers came before. */
  fragment: () => [659.25, 987.77, 1318.5].forEach((note, i) => { tone(note, { at: i * .09, length: .5, type: "sine", gain: .55 }); tone(note * 2, { at: i * .09, length: .22, type: "sine", gain: .12 }); }),
  // A round tone with a quiet octave above: warmer than a bare triangle.
  ribbon: (index: number) => { const note = RIBBON_NOTES[index] ?? 523.25; tone(note, { length: .38 }); tone(note * 2, { length: .16, type: "sine", gain: .14 }); },
  // Soft and short: a missed beat is never punished.
  wrong: () => tone(247, { length: .22, type: "sine", gain: .45, slideTo: 175 }),
  cleared: () => [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => tone(note, { at: i * .08, length: .4, type: "sine", gain: .8 })),
  ovenTick: () => tone(1760, { length: .05, type: "sine", gain: .25 }),
  ovenDing: () => { tone(1318.5, { length: .9, type: "sine" }); tone(1975.5, { length: .6, type: "sine", gain: .35 }); },
  ovenThud: () => { noise(180, { length: .14, gain: 1.4, q: 1 }); tone(110, { length: .16, type: "sine", gain: .6 }); },
  bookTok: () => { noise(950, { length: .05, gain: 1.2 }); tone(330, { length: .07, type: "sine", gain: .4 }); },
  bookSwap: () => { sfx.bookTok(); noise(780, { at: .09, length: .05, gain: 1.1 }); },
  gearClick: () => { noise(2600, { length: .035, gain: .9, q: 8 }); tone(150, { length: .04, type: "sine", gain: .16 }); },
  // World actions: the same sound whatever was answered before, so they never hint at a preferred choice.
  /** Lifting something: a short rising pair. */
  pickup: () => { tone(587.33, { length: .12, type: "sine", gain: .45 }); tone(880, { at: .06, length: .2, type: "sine", gain: .4 }); },
  /** Setting something down: a soft knock with a falling chime. */
  place: () => { noise(240, { length: .09, gain: .9, q: 1.2 }); tone(783.99, { at: .03, length: .28, type: "sine", gain: .35, slideTo: 659.25 }); },
  /** Turning to someone or something to talk or look. */
  greet: () => tone(1046.5, { length: .22, type: "sine", gain: .22 }),
  gearSet: () => { tone(880, { length: .14, type: "square", gain: .25 }); tone(1320, { at: .04, length: .2, type: "sine", gain: .4 }); },
};
