import { cancellable, measureQuiet, onMeasureQuiet, onSoundOff, readyAudio, soundOn } from "./sfx";

const KEY = "abraxas-narration";
// A language without a recording has no entry here, so it stays silent without requesting a missing file.
const files = import.meta.glob<string>("./audio/narration-*.mp3", { eager: true, query: "?url", import: "default" });
const cues = {
  ko: { awakening: [0, 3.3], threshold: [3.5, 4.6], mirrors: [8.3, 3.4] },
  en: { awakening: [0, 3.5], threshold: [3.7, 4], mirrors: [7.9, 3.2] },
} as const;
type Lang = keyof typeof cues;
export type NarrationCue = keyof typeof cues.ko;
const recordingUrl = (lang: Lang): string | undefined => files[`./audio/narration-${lang}.mp3`];
/** Whether this language has a recording. The saved preference stays as it is either way. */
export function narrationAvailable(lang: Lang): boolean { return recordingUrl(lang) !== undefined; }

let unsaved: boolean | undefined;
export function narrationOn(): boolean {
  if (unsaved !== undefined) return unsaved;
  try { return localStorage.getItem(KEY) === "on"; } catch { return false; }
}
export function setNarration(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); unsaved = undefined; }
  catch { unsaved = on; }
  if (!on) stopNarration();
}

let generation = 0;
let cancelVoice: (() => void) | undefined;
export function stopNarration(): void {
  generation++;
  cancelVoice?.();
  cancelVoice = undefined;
}
onMeasureQuiet(stopNarration);
onSoundOff(stopNarration);
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopNarration();
});

function allowed(): boolean {
  return narrationOn() && soundOn() && !measureQuiet() && !(typeof document !== "undefined" && document.hidden);
}

let language: Lang | undefined;
let recording: Promise<AudioBuffer | undefined> | undefined;
async function load(ctx: AudioContext, lang: Lang): Promise<AudioBuffer | undefined> {
  const url = recordingUrl(lang);
  if (!url) return;
  try {
    const file = await fetch(url);
    if (file.ok) return await ctx.decodeAudioData(await file.arrayBuffer());
  } catch { /* The card remains readable without audio. */ }
}

export function preloadNarration(lang: Lang): void {
  if (language !== lang) {
    stopNarration();
    language = lang;
    recording = undefined;
  }
  if (recording || !allowed()) return;
  const ctx = readyAudio();
  if (!ctx?.decodeAudioData) return;
  const request = recording = load(ctx, lang);
  void request.then(buffer => {
    if (!buffer && recording === request) recording = undefined;
  });
}

export async function playNarration(cue: NarrationCue, lang: Lang): Promise<void> {
  stopNarration();
  if (!allowed() || !readyAudio()) return;
  preloadNarration(lang);
  const ticket = generation;
  // Leave the shared download available for the next cue, but never start this one late.
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>(resolve => { timeout = setTimeout(() => resolve(undefined), 1500); });
  const buffer = await Promise.race([recording, limit]);
  clearTimeout(timeout);
  if (!buffer || ticket !== generation || !allowed()) return;
  const ctx = readyAudio(); if (!ctx) return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const cancel = cancellable(ctx, source, source);
  source.onended = () => { if (cancelVoice === cancel) cancelVoice = undefined; };
  const [offset, duration] = cues[lang][cue];
  source.start(ctx.currentTime, offset, duration);
  cancelVoice = cancel;
}
