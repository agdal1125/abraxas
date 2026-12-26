import { villageScore } from "./village-score";

// The outdoor bed stays independent of one-shot effects and measured choices.
const KEY = "abraxas-sound";
const VOLUME = .22;
const STEP_GAIN = 10 ** (7 / 20);
let context: AudioContext | null = null;
let output: GainNode | null = null;

/** A muted cue must not resume halfway through when sound is re-enabled. */
export function soundOutput(ctx: AudioContext): GainNode {
  if (!output) {
    output = ctx.createGain();
    output.connect(ctx.destination);
  }
  return output;
}

/**
 * Connects `tail`, the last node of a voice, to the output through a gain of its own. Returns a stop that fades that gain
 * out first, so a cut does not click. The voice's own envelope keeps its schedule.
 */
export function cancellable(ctx: AudioContext, source: AudioScheduledSourceNode, tail: AudioNode): () => void {
  const gate = ctx.createGain();
  tail.connect(gate); gate.connect(soundOutput(ctx));
  return () => {
    // Hiding the page suspends the context at once, so the rest of a fade would sound on return.
    if (typeof document !== "undefined" && document.hidden) { source.stop(); return; }
    const now = ctx.currentTime;
    gate.gain.setValueAtTime(1, now);
    gate.gain.linearRampToValueAtTime(0, now + .02);
    source.stop(now + .025);
  };
}

let unsavedSound: boolean | undefined;
const offListeners = new Set<() => void>();
export function onSoundOff(listener: () => void): void { offListeners.add(listener); }
export function soundOn(): boolean {
  if (unsavedSound !== undefined) return unsavedSound;
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSound(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); unsavedSound = undefined; }
  catch { unsavedSound = on; }
  if (!on) offListeners.forEach(listener => listener());
  else void preloadFoley();
  if (!on && output && context) {
    output.gain.setValueAtTime(output.gain.value, context.currentTime);
    output.gain.linearRampToValueAtTime(0, context.currentTime + .035);
    output = null;
  }
  syncBed();
}

function audio(): AudioContext | null {
  if (!unlocked || !soundOn() || typeof AudioContext === "undefined" || (typeof document !== "undefined" && document.hidden)) return null;
  try { context ??= new AudioContext(); }
  catch { unlocked = false; return null; }
  if (context.state !== "running" && context.state !== "closed") void context.resume().catch(() => {});
  return context;
}
/** The running context for long cues, or null while sound is off, not yet unlocked by a touch, or not running. */
export function readyAudio(): AudioContext | null { const ctx = audio(); return ctx?.state === "running" ? ctx : null; }
// Browsers only start audio after a gesture; ribbon playback runs on timers, so the context is opened on the first touch.
let unlocked = false;
if (typeof window !== "undefined") {
  const unlock = () => {
    if (context?.state === "running") return;
    unlocked = true; void preloadFoley(); syncBed();
  };
  window.addEventListener("pointerdown", unlock, { capture: true, once: true });
  // A touch can unlock on release. A later gesture can recover a blocked foreground resume.
  window.addEventListener("pointerup", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });
}
// Nothing plays while the page is in the background.
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stopFoley(); void context?.suspend().catch(() => {}); }
  else if (unlocked) { audio(); syncBed(); void preloadFoley(); }
});

// Both layers share a fade on entering or leaving the village.
const BED_LEVEL = .0039, BED_FADE_IN = 1.5, BED_FADE_OUT = .8;
let bedWanted = false, bed: { source: AudioBufferSourceNode; sway: OscillatorNode; amp: GainNode; score: () => void } | null = null;
export function setAmbience(active: boolean): void {
  if (active !== bedWanted) { bedWanted = active; syncBed(); }
  bed?.score();
}
function syncBed(): void {
  const on = bedWanted && unlocked && soundOn();
  if (on && !bed) {
    const ctx = audio(); if (!ctx) return;
    const size = ctx.sampleRate * 4, buffer = ctx.createBuffer(1, size, ctx.sampleRate), data = buffer.getChannelData(0);
    // Brown-ish noise, cross-faded over the last half second so the loop point is not heard.
    let last = 0; for (let i = 0; i < size; i++) { last = (last + (Math.random() * 2 - 1) * .04) * .995; data[i] = last * 6; }
    const seam = Math.floor(ctx.sampleRate * .5); for (let i = 0; i < seam; i++) { const mix = i / seam; data[size - seam + i] = data[size - seam + i]! * (1 - mix) + data[i]! * mix; }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
    source.buffer = buffer; source.loop = true; source.loopStart = seam / ctx.sampleRate;
    filter.type = "lowpass"; filter.frequency.value = 680;
    sway.frequency.value = .09; depth.gain.value = 260; sway.connect(depth).connect(filter.frequency);
    const breeze = ctx.createGain(); breeze.gain.value = BED_LEVEL;
    amp.gain.setValueAtTime(0, ctx.currentTime); amp.gain.linearRampToValueAtTime(1, ctx.currentTime + BED_FADE_IN);
    source.connect(filter).connect(breeze).connect(amp).connect(soundOutput(ctx)); source.start(); sway.start();
    bed = { source, sway, amp, score: villageScore(ctx, amp) };
  } else if (!on && bed && context) {
    const { source, sway, amp } = bed, end = context.currentTime + BED_FADE_OUT; bed = null;
    const level = amp.gain.value;
    amp.gain.cancelScheduledValues(context.currentTime); amp.gain.setValueAtTime(level, context.currentTime); amp.gain.linearRampToValueAtTime(0, end);
    source.stop(end + .05); sway.stop(end + .05);
  }
}

function tone(frequency: number, { at = 0, length = .3, gain, attack = .021 }: { at?: number; length?: number; gain: number; attack?: number }): void {
  const ctx = readyAudio(); if (!ctx) return;
  const start = ctx.currentTime + at, osc = ctx.createOscillator(), amp = ctx.createGain();
  osc.frequency.setValueAtTime(frequency, start);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(VOLUME * gain * .83, start + attack);
  amp.gain.linearRampToValueAtTime(VOLUME * gain * .42, start + length * .32);
  amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(amp); track(ctx, osc, amp);
  osc.start(start); osc.stop(start + length + .02);
}
function noise(center: number, { at = 0, length = .06, gain = 1, q = 4, rise = .004, cutoff = 0, rate }: { at?: number; length?: number; gain?: number; q?: number; rise?: number; cutoff?: number; rate?: number } = {}): void {
  const ctx = readyAudio(); if (!ctx) return;
  rate ??= ctx.sampleRate;
  const start = ctx.currentTime + at, size = Math.ceil(rate * length), buffer = ctx.createBuffer(1, size, rate), data = buffer.getChannelData(0);
  // Fade in the contact and roll off the bright edge of sand and stone.
  const attack = rate * rise;
  let sample = 0;
  const smooth = cutoff ? 1 - Math.exp(-2 * Math.PI * cutoff / rate) : 1;
  for (let i = 0; i < size; i++) {
    sample += smooth * (Math.random() * 2 - 1 - sample);
    const elapsed = i / size;
    const weight = Math.min(1, i / attack) * (1 - elapsed);
    data[i] = sample * weight * (cutoff ? 1.38 - elapsed : 1);
  }
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), amp = ctx.createGain();
  source.buffer = buffer; filter.type = "bandpass"; filter.frequency.value = center; filter.Q.value = q; amp.gain.value = VOLUME * gain;
  source.connect(filter).connect(amp); track(ctx, source, amp);
  source.start(start);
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

// Offset and duration in seconds in the decoded mono sprite.
const FOOTSTEPS = {
  moss0: [0, .24], moss1: [.33, .24], path0: [.66, .24], path1: [.99, .24],
  stone0: [1.32, .24], stone1: [1.65, .24],
} as const;
const FOLEY = {
  ...FOOTSTEPS,
  pickup: [2, .62], place: [2.7, .62], fragment: [3.4, 1.72], gateResonance: [5.2, 2.32],
  ovenThud: [7.6, .4], bookTok: [8.08, .4], bookSwap: [8.56, .4], gearClick: [9.04, .4], ribbonBrush: [9.52, .4],
} as const;
let foley: AudioBuffer | undefined, loading: Promise<void> | undefined;
async function loadFoley(ctx: AudioContext): Promise<void> {
  const file = await fetch(new URL("./audio/foley.mp3", import.meta.url));
  if (file.ok) foley = await ctx.decodeAudioData(await file.arrayBuffer());
}
export async function preloadFoley(): Promise<void> {
  const ctx = audio();
  if (!ctx?.decodeAudioData || foley) return;
  loading ??= loadFoley(ctx)
    .catch(() => { /* Keep synthesis until the next preload. */ })
    .finally(() => { loading = undefined; });
  return loading;
}

// Include synthesized tails and delayed attacks so none cross a choice boundary.
const active = new Set<() => void>();
function track(ctx: AudioContext, source: AudioScheduledSourceNode, tail: AudioNode): void {
  const cancel = cancellable(ctx, source, tail);
  active.add(cancel);
  source.onended = () => active.delete(cancel);
}
export function stopFoley(): void {
  for (const cancel of active) cancel();
  active.clear();
}
onMeasureQuiet(stopFoley);
onSoundOff(stopFoley);

export function playFoley(id: keyof typeof FOLEY): boolean {
  if (!foley || measureQuiet()) return false;
  const ctx = readyAudio(); if (!ctx) return false;
  const source = ctx.createBufferSource(), amp = ctx.createGain();
  source.buffer = foley;
  amp.gain.value = VOLUME;
  if (id in FOOTSTEPS) {
    const presence = ctx.createBiquadFilter();
    presence.type = "peaking"; presence.frequency.value = 550; presence.Q.value = .8; presence.gain.value = 4;
    amp.gain.value *= STEP_GAIN;
    source.connect(presence);
    if (id === "path0" || id === "path1") {
      // Match the fixed footsteps on phone speakers without losing the low contact.
      const sand = ctx.createBiquadFilter();
      sand.type = "lowpass"; sand.frequency.value = 700; sand.Q.value = -3;
      amp.gain.value *= 10 ** (2.2 / 20);
      presence.connect(sand).connect(amp);
    } else presence.connect(amp);
  } else source.connect(amp);
  track(ctx, source, amp);
  const [offset, duration] = FOLEY[id];
  source.start(ctx.currentTime, offset, duration);
  return true;
}

export type Ground = "moss" | "path" | "stone";
export interface StepVoice { center: number; length: number; gain: number; q: number }
const GROUND_STEPS: Record<Ground, [StepVoice, StepVoice]> = {
  moss: [{ center: 139, length: .19, gain: .49, q: 1.3 }, { center: 145, length: .20, gain: .42, q: 1.3 }],
  path: [{ center: 232, length: .17, gain: .44, q: 1.3 }, { center: 207, length: .19, gain: .39, q: 1.3 }],
  stone: [{ center: 213, length: .16, gain: .52, q: 1.82 }, { center: 198, length: .18, gain: .46, q: 1.6 }],
};
/** The footfall for a ground and foot. While measurement is quiet the ground is ignored, so the sound never changes with the scene. */
export function stepVoice(ground: Ground, side: 0 | 1, quiet: boolean): StepVoice { return GROUND_STEPS[quiet ? "moss" : ground][side]; }

let stepSide: 0 | 1 = 1;
const RIBBON_NOTES = [261.63, 293.66, 329.63, 392]; // C4 D4 E4 G4: any order sounds pleasant.
export const sfx = {
  /** One soft footfall. Alternate a cushioned footfall and a lighter brush without shifting the animation. */
  // `fixed` holds the one quiet voice while an errand phase sends the player somewhere chosen by an earlier answer,
  // so the ground under an answer-chosen route never sounds different from the other answer's route.
  step: (ground: Ground = "moss", fixed = false) => {
    stepSide = stepSide ? 0 : 1;
    const quiet = fixed || measureQuiet();
    if (!quiet && playFoley(`${ground}${stepSide}`)) return;
    const voice = stepVoice(ground, stepSide, quiet);
    // A fixed noise rate keeps the low-frequency energy independent of the device sample rate.
    const gain = voice.gain * STEP_GAIN;
    const shift = Math.random() * .012 + (stepSide ? .008 : 0);
    const contact = { rate: 8000, length: voice.length, rise: .028 + shift };
    noise(voice.center, { ...contact, gain, q: voice.q, cutoff: 210 });
    noise(voice.center * 2.86, { ...contact, at: .021 + shift, gain: gain * .065, q: 1.09, cutoff: 1220 });
  },
  mirror: () => {
    if (measureQuiet()) return;
    // A single attack with a slow beat between the upper partials.
    tone(392, { length: 1.84, attack: .082, gain: .115 });
    tone(588, { length: 1.78, attack: .14, gain: .092 });
    tone(1176, { length: 1.48, attack: .16, gain: .059 });
    tone(1179, { length: 1.25, attack: .21, gain: .05 });
  },
  // A fragment and a cleared board both use a quiet open fifth and octave.
  fragment: () => {
    if (measureQuiet()) return;
    playFoley("fragment");
    [329.63, 493.88, 659.25].forEach((note, i) => tone(note, { at: i * .21, length: 1.53, attack: .089, gain: .16 }));
  },
  gateResonance: () => {
    if (!measureQuiet() && !playFoley("gateResonance")) tone(130, { length: 2.2, attack: .18, gain: .16 });
  },
  ribbon: (index: number) => {
    playFoley("ribbonBrush");
    const note = RIBBON_NOTES[index] ?? 261.63;
    tone(note, { length: .51, gain: .32 });
    tone(note * 2, { length: .26, gain: .063 });
  },
  wrong: () => tone(220, { length: .4, gain: .19 }),
  cleared: () => [261.63, 392, 523.25].forEach((note, i) => tone(note, { at: i * .162, length: 1.17, attack: .064, gain: .2 })),
  ovenTick: () => tone(880, { length: .136, attack: .012, gain: .14 }),
  ovenDing: () => tone(659.25, { length: .91, gain: .21 }),
  ovenThud: () => { if (playFoley("ovenThud")) return; noise(177, { length: .15, gain: .64, q: 1 }); tone(130, { length: .23, gain: .26 }); },
  bookTok: () => { if (playFoley("bookTok")) return; noise(622, { length: .088, gain: .56 }); tone(247, { length: .122, gain: .21 }); },
  bookSwap: () => { if (playFoley("bookSwap")) return; sfx.bookTok(); noise(491, { at: .09, length: .12, gain: .48, q: 2, cutoff: 1620, rise: .012 }); },
  gearClick: () => { if (playFoley("gearClick")) return; noise(1090, { length: .064, gain: .43, q: 3 }); tone(164.81, { length: .09, gain: .18 }); },
  gearSet: () => { tone(440, { length: .24, gain: .18 }); tone(659.25, { at: .064, length: .33, gain: .14 }); },
  pickup: (neutral = false) => {
    if (neutral || measureQuiet()) return;
    if (!playFoley("pickup")) tone(293.66, { length: .36, gain: .17 });
    tone(440, { at: .12, length: .51, gain: .16 });
  },
  place: (neutral = false) => {
    if (neutral || measureQuiet()) return;
    if (!playFoley("place")) noise(205, { length: .15, gain: .36, q: 1.2, cutoff: 650, rise: .022 });
    tone(329.63, { at: .045, length: .83, attack: .042, gain: .158 });
    tone(659.25, { at: .051, length: .49, attack: .04, gain: .063 });
  },
  greet: () => tone(523.25, { length: .51, attack: .038, gain: .13 }),
};
