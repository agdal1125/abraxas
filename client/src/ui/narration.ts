import { measureQuiet, onMeasureQuiet, onSoundOff, readyAudio, soundOn, soundOutput } from "./sfx";

const KEY = "abraxas-narration";
// A language without a recording has no entry here, so it stays silent without requesting a missing file.
const files = import.meta.glob<string>("./audio/narration-*.mp3", { eager: true, query: "?url", import: "default" });
const cues = {
  ko: { awakening: [0, 3], threshold: [3.2, 4], mirrors: [7.4, 3] },
  en: { awakening: [0, 3.5], threshold: [3.7, 4], mirrors: [7.9, 3.2] },
} as const;
type Lang = keyof typeof cues;
export type NarrationCue = keyof typeof cues.ko;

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
let voice: AudioBufferSourceNode | undefined;
export function stopNarration(): void {
  generation++;
  voice?.stop();
  voice = undefined;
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
  const url = files[`./audio/narration-${lang}.mp3`];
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

export function playNarration(cue: NarrationCue, lang: Lang): void {
  stopNarration();
  if (!allowed() || !readyAudio()) return;
  preloadNarration(lang);
  const ticket = generation;
  void recording?.then(buffer => {
    if (!buffer || ticket !== generation || !allowed()) return;
    const ctx = readyAudio(); if (!ctx) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(soundOutput(ctx));
    source.onended = () => { if (voice === source) voice = undefined; };
    const [offset, duration] = cues[lang][cue];
    source.start(ctx.currentTime, offset, duration);
    voice = source;
  });
}
