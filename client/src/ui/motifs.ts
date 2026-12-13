// Guardian instrument motifs: a short synthesized phrase per guardian, so a scene can be told apart by ear.
// Arrival, ritual and story cues never take an answer. They are silent during
// measurement, with sound off or before the first touch.
import type { EndingNPC } from "../core/play";
import { measureQuiet, onMeasureQuiet, readyAudio, soundOutput } from "./sfx";

export type MotifCue = "arrive" | "ritualDone";
interface Note { hz: number; at: number; length: number }
interface Voice {
  wave: OscillatorType;
  /** Gain of a sine one octave above each note; 0 for none. */
  octave: number;
  attack: number;
  /** Lowpass cutoff in Hz; 0 for none. */
  lowpass: number;
  /** A quieter repeat of every note, like a moon-lit echo. */
  echo?: { delay: number; gain: number };
  level: number;
}
interface Motif { voice: Voice; arrive: Note[]; ritualDone: Note[] }

// Hz values are listed with their pitch names so the interval shape stays readable.
export const MOTIFS: Record<EndingNPC, Motif> = {
  // Sola, dawn flame: bell-like sine, bright rising leaps (G4 C5 E5 G5 C6).
  lumi: {
    voice: { wave: "sine", octave: .35, attack: .01, lowpass: 0, level: .055 },
    arrive: [{ hz: 392, at: 0, length: .9 }, { hz: 523.25, at: .22, length: .9 }, { hz: 659.25, at: .44, length: .9 }, { hz: 783.99, at: .66, length: .9 }, { hz: 1046.5, at: .95, length: 1.4 }],
    ritualDone: [{ hz: 523.25, at: 0, length: .8 }, { hz: 659.25, at: .12, length: .8 }, { hz: 783.99, at: .24, length: .8 }, { hz: 1046.5, at: .36, length: .9 }, { hz: 1318.5, at: .6, length: 1.6 }],
  },
  // Pomu, bakery: round triangle, short marimba-like hops that zig-zag (C4 E4 D4 G4 E4 C5).
  moka: {
    voice: { wave: "triangle", octave: .15, attack: .005, lowpass: 0, level: .075 },
    arrive: [{ hz: 261.63, at: 0, length: .3 }, { hz: 329.63, at: .18, length: .3 }, { hz: 293.66, at: .36, length: .3 }, { hz: 392, at: .54, length: .3 }, { hz: 329.63, at: .72, length: .3 }, { hz: 523.25, at: .95, length: .7 }],
    ritualDone: [{ hz: 392, at: 0, length: .3 }, { hz: 329.63, at: .16, length: .3 }, { hz: 392, at: .32, length: .3 }, { hz: 523.25, at: .5, length: .35 }, { hz: 659.25, at: .7, length: .35 }, { hz: 523.25, at: .95, length: .9 }],
  },
  // Selene, lake moon: soft slow sine through a lowpass, falling minor steps, each repeated as an echo (E5 B4 G4 A4 E4).
  echo: {
    voice: { wave: "sine", octave: 0, attack: .06, lowpass: 1800, echo: { delay: .45, gain: .35 }, level: .07 },
    arrive: [{ hz: 659.25, at: 0, length: 1.1 }, { hz: 493.88, at: .5, length: 1.1 }, { hz: 392, at: 1, length: 1.1 }, { hz: 440, at: 1.5, length: 1.1 }, { hz: 329.63, at: 2, length: 1.2 }],
    ritualDone: [{ hz: 329.63, at: 0, length: 1 }, { hz: 392, at: .5, length: 1 }, { hz: 493.88, at: 1, length: 1 }, { hz: 659.25, at: 1.5, length: 1.3 }],
  },
  // Thors, fishing stone: hollow lowpassed square, low fourths and fifths (D3 A3 D4 A3 G3 D3).
  or: {
    voice: { wave: "square", octave: 0, attack: .02, lowpass: 700, level: .06 },
    arrive: [{ hz: 146.83, at: 0, length: .6 }, { hz: 220, at: .45, length: .6 }, { hz: 293.66, at: .9, length: .6 }, { hz: 220, at: 1.35, length: .6 }, { hz: 196, at: 1.8, length: .6 }, { hz: 146.83, at: 2.25, length: .9 }],
    ritualDone: [{ hz: 146.83, at: 0, length: .6 }, { hz: 220, at: .35, length: .6 }, { hz: 293.66, at: .7, length: .6 }, { hz: 440, at: 1.05, length: 1.4 }],
  },
};

let playing: GainNode | null = null, playingUntil = 0;

function cut(): void {
  if (!playing) return;
  const master = playing; playing = null;
  try { master.gain.cancelScheduledValues(0); master.gain.setValueAtTime(master.gain.value, 0); master.gain.linearRampToValueAtTime(0, master.context.currentTime + .08); } catch { /* The motif ends on its own. */ }
}
onMeasureQuiet(cut);

function note(ctx: AudioContext, into: AudioNode, voice: Voice, { hz, at, length }: Note, start: number, gain: number): void {
  const begin = start + at, amp = ctx.createGain();
  amp.gain.setValueAtTime(0, begin); amp.gain.linearRampToValueAtTime(voice.level * gain, begin + voice.attack); amp.gain.exponentialRampToValueAtTime(.0001, begin + length);
  amp.connect(into);
  for (const [frequency, wave, partial] of [[hz, voice.wave, 1], [hz * 2, "sine" as OscillatorType, voice.octave]] as const) {
    if (!partial) continue;
    const osc = ctx.createOscillator(), part = ctx.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(frequency, begin); part.gain.value = partial;
    osc.connect(part).connect(amp); osc.start(begin); osc.stop(begin + length + .02);
  }
}

/** Plays the guardian's motif. Only for a guardian arriving or a ritual finishing, never for an answer. */
export function playMotif(npcId: EndingNPC, cue: MotifCue): void {
  if (measureQuiet()) return;
  const ctx = readyAudio(); if (!ctx) return;
  const { voice, ...cues } = MOTIFS[npcId], notes = cues[cue], now = ctx.currentTime;
  if (playing && now < playingUntil) return;
  const master = ctx.createGain(); master.gain.value = 1;
  let out: AudioNode = master;
  if (voice.lowpass) { const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = voice.lowpass; filter.connect(master); out = filter; }
  master.connect(soundOutput(ctx));
  const start = now + .05;
  for (const entry of notes) { note(ctx, out, voice, entry, start, 1); if (voice.echo) note(ctx, out, voice, { ...entry, at: entry.at + voice.echo.delay }, start, voice.echo.gain); }
  playing = master; playingUntil = start + Math.max(...notes.map(entry => entry.at + entry.length)) + (voice.echo?.delay ?? 0);
}

/** The old bell in or_completed rings a semitone below the last note of Tors's phrase. */
export function playFirstBell(): void {
  if (measureQuiet()) return;
  const ctx = readyAudio(); if (!ctx) return;
  cut();
  const master = ctx.createGain(), start = ctx.currentTime + .075;
  master.connect(soundOutput(ctx));
  const voice: Voice = { wave: "sine", octave: 0, attack: .007, lowpass: 0, level: .091 };
  const pitch = MOTIFS.or.ritualDone.at(-1)!.hz / 2 ** (1 / 12);
  for (const [ratio, length, gain] of [[1, 1.9, 1], [2.03, 1.23, .36], [3.08, .62, .17]] as const)
    note(ctx, master, voice, { hz: pitch * ratio, at: 0, length }, start, gain);
  playing = master; playingUntil = start + 1.9;
}
