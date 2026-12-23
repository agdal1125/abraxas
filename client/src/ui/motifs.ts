// Guardian instrument motifs: a short synthesized phrase per guardian, so a scene can be told apart by ear.
// Call sites are limited to two cues, `arrive` and `ritualDone`. Neither takes an answer, so a motif can never differ by what was chosen,
// and each is a no-op while measurement is quiet, sound is off, or the page has not been unlocked by a touch.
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

// Same interval contours, with longer tails and no percussive attack.
function phrase(pitches: number[], spacing: number, length: number): Note[] {
  return pitches.map((hz, i) => ({ hz, at: i * spacing, length: length + (i === pitches.length - 1 ? .32 : 0) }));
}

export const MOTIFS: Record<EndingNPC, Motif> = {
  // Sola: a quiet rising fifth through the light.
  lumi: {
    voice: { wave: "sine", octave: .16, attack: .112, lowpass: 1250, level: .032 },
    arrive: phrase([196, 261.63, 329.63, 392, 523.25], .493, 1.54),
    ritualDone: phrase([261.63, 329.63, 392, 523.25, 659.25], .456, 1.55),
  },
  // Pomu: a soft reed with an inner turn.
  moka: {
    voice: { wave: "triangle", octave: .08, attack: .102, lowpass: 1030, level: .039 },
    arrive: phrase([261.63, 329.63, 293.66, 392, 329.63, 523.25], .394, 1.51),
    ritualDone: phrase([392, 329.63, 392, 523.25, 659.25, 523.25], .368, 1.53),
  },
  // Selen: a descending line and a faint reflection.
  echo: {
    voice: { wave: "sine", octave: .218, attack: .118, lowpass: 1140, echo: { delay: .41, gain: .255 }, level: .036 },
    arrive: phrase([329.63, 246.94, 196, 220, 164.81], .444, 1.42),
    ritualDone: phrase([164.81, 196, 246.94, 329.63], .551, 1.56),
  },
  // Tors: fifths on a low, bowed string.
  or: {
    voice: { wave: "triangle", octave: .205, attack: .136, lowpass: 860, level: .041 },
    arrive: phrase([146.83, 220, 293.66, 220, 196, 146.83], .39, 1.47),
    ritualDone: phrase([146.83, 220, 293.66, 440], .568, 1.72),
  },
};

let playing: GainNode | null = null, playingUntil = 0;

function cut(): void {
  if (!playing) return;
  const master = playing; playing = null; playingUntil = 0;
  try { master.gain.cancelScheduledValues(0); master.gain.setValueAtTime(master.gain.value, 0); master.gain.linearRampToValueAtTime(0, master.context.currentTime + .08); } catch { /* The motif ends on its own. */ }
}
onMeasureQuiet(cut);

function note(ctx: AudioContext, into: AudioNode, voice: Voice, { hz, at, length }: Note, start: number, gain: number): void {
  const begin = start + at, amp = ctx.createGain();
  amp.gain.setValueAtTime(0, begin); amp.gain.linearRampToValueAtTime(voice.level * gain, begin + voice.attack); amp.gain.setValueAtTime(voice.level * gain, begin + voice.attack + .06);
  amp.gain.exponentialRampToValueAtTime(.0001, begin + length);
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
