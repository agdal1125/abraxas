// Still Water. A six-second bar at 40 bpm. The score has no access to story state.
// Each line holds one bar. Empty phrases leave just the wind and sustained voices.
const BARS: readonly (readonly [number, number, number])[] = [
  [45,52,59], [41,48,55], [48,55,62], [43,50,59],
  [45,52,60], [48,55,64], [41,48,57], [43,50,60],
  [40,47,55], [45,52,59], [41,48,60], [48,55,62],
  [43,50,57], [41,48,55], [45,52,60], [43,50,59],
];
const LINES: readonly (readonly [number, number][])[] = [
  [[.48,64], [2.65,59], [4.55,55]], [[.72,57], [4.18,60]],
  [], [[1.35,62], [4.26,59]], [[.68,60], [2.31,64], [5.16,67]],
  [[3.55,64]], [], [[.36,62], [2.41,57], [3.94,55]],
  [[2.78,59]], [[.45,64], [2.25,60]], [[1.28,57], [4.72,55]],
  [], [[.89,62], [4.56,59]], [[1.82,60], [3.01,57], [4.54,55]],
  [[2.71,52]], [],
];

let notes: Promise<AudioBuffer> | undefined;
async function instruments(ctx: AudioContext): Promise<AudioBuffer> {
  const file = await fetch(new URL("./still-water.mp3", import.meta.url));
  if (!file.ok) throw Error("Village instruments unavailable");
  return ctx.decodeAudioData(await file.arrayBuffer());
}

/** Schedule from the audio clock. No intervals, input listeners or per-note network requests. */
export function villageScore(ctx: AudioContext, target: AudioNode): () => void {
  let buffer: AudioBuffer | undefined, bar = 0, next = 0;
  notes ??= instruments(ctx);
  // On a failed download keep the existing breeze. A later unmute can try again.
  void notes.then(value => { buffer = value; }, () => { notes = undefined; });

  function play(key: number, start: number, level: number, lead: boolean): void {
    const voice = ctx.createBufferSource(), volume = ctx.createGain();
    voice.buffer = buffer!;
    voice.playbackRate.value = 2 ** ((key - (lead ? 64 : 55)) / 12);
    volume.gain.setValueAtTime(level, start);
    volume.gain.setValueAtTime(level, start + (lead ? 4.2 : 5));
    volume.gain.linearRampToValueAtTime(0, start + (lead ? 6.5 : 8.7));
    voice.connect(volume).connect(target);
    // Offsets include silence around each instrument in score.mjs.
    voice.start(start, lead ? .18 : 8.18);
    voice.stop(start + Math.min(lead ? 6.55 : 8.75, (lead ? 7.65 : 9.72) / voice.playbackRate.value));
  }

  return () => {
    if (!buffer || ctx.state !== "running" || ctx.currentTime + 1 < next) return;
    // Never replay a backlog after a browser interruption.
    next = Math.max(next, ctx.currentTime + .08);
    const i = bar % BARS.length, pass = Math.floor(bar / BARS.length) % 3;
    BARS[i]!.forEach((key, n) => play(key, next + .14 * n, [.052, .041, .029][n]!, false));
    // Vary the rests and register on later passes without changing the harmonic pace.
    if (pass !== 1 || i % 3 !== 0) {
      for (const [at, key] of LINES[i]!) {
        const down = pass === 2 && key >= 62;
        play(down ? key - 12 : key, next + at, down ? .103 : .131, true);
      }
    }
    next += 6;
    bar++;
  };
}
