// Synthesizes the cosmic awakening soundscape (mirror sea drone, inner cracks, lotus bloom, starlight ripples,
// Demi's celestial chime) and crossfades into the instrumental swell of prelude-audio-v1.m4a (HoneyTune CC BY 3.0).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cinematicsDir = resolve(here, "..");
const outDir = join(here, "out");
mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 48000;
const DURATION = 24.0;
const TOTAL = Math.floor(SAMPLE_RATE * DURATION);
const left = new Float32Array(TOTAL);
const right = new Float32Array(TOTAL);

function addTone(startSec, durSec, freq, amp, pan = 0, attack = 0.02, decayPow = 2.2) {
  const s0 = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const s1 = Math.min(TOTAL, Math.floor((startSec + durSec) * SAMPLE_RATE));
  const gainL = amp * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = amp * Math.sin(((pan + 1) * Math.PI) / 4);
  let phase = 0;
  for (let i = s0; i < s1; i++) {
    const dt = (i - s0) / SAMPLE_RATE;
    const u = dt / durSec;
    const env = Math.min(1, dt / Math.max(0.001, attack)) * Math.pow(1 - u, decayPow);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const val = Math.sin(phase) * env;
    left[i] += val * gainL;
    right[i] += val * gainR;
  }
}

// 1. Cosmic Mirror Sea deep warm drone (0.0s ~ 16.0s, gently fading as HoneyTune rises)
for (let i = 0; i < TOTAL; i++) {
  const t = i / SAMPLE_RATE;
  const fadeIn = Math.min(1, t / 1.8);
  const fadeOut = t < 11 ? 1 : Math.max(0, 1 - (t - 11) / 8.0);
  const env = fadeIn * fadeOut * 0.095;
  if (env <= 0) continue;
  const lfo = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.22 * t);
  // Warm Dmaj9 cosmic pad (D2, A2, F#3, E4)
  const d2 = Math.sin(2 * Math.PI * 73.42 * t);
  const a2 = Math.sin(2 * Math.PI * 110.0 * t + 0.4) * 0.7;
  const fs3 = Math.sin(2 * Math.PI * 185.0 * t + 0.9) * 0.35;
  const e4 = Math.sin(2 * Math.PI * 329.63 * t + Math.sin(t * 1.4) * 0.3) * 0.18;
  left[i] += (d2 + a2 + fs3 * 1.08 + e4 * 0.85) * env * lfo;
  right[i] += (d2 + a2 + fs3 * 0.88 + e4 * 1.12) * env * lfo;
}

// 2. Soft inner egg heartbeat pulse at t = 2.2s and 4.0s
for (const [at, gain] of [[2.2, 0.22], [2.52, 0.12], [4.0, 0.18], [4.32, 0.1]]) {
  addTone(at, 0.45, 55.0, gain, 0, 0.015, 3.0);
  addTone(at, 0.6, 110.0, gain * 0.4, 0, 0.02, 2.5);
}

// 3. Three crystalline porcelain/nebula cracks (5.8s, 7.1s, 8.4s)
const crackEvents = [
  [5.8, [587.33, 880.0, 1318.5], -0.2],
  [7.1, [659.25, 987.77, 1479.98], 0.22],
  [8.4, [739.99, 1108.73, 1760.0], 0.0],
];
for (const [at, freqs, pan] of crackEvents) {
  // Crisp glass/porcelain transient click + shimmering harmonic partials
  const clickStart = Math.floor(at * SAMPLE_RATE);
  let seed = Math.floor(at * 1000);
  for (let k = 0; k < Math.floor(0.065 * SAMPLE_RATE); k++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const env = Math.pow(1 - k / (0.065 * SAMPLE_RATE), 4.0) * 0.16;
    left[clickStart + k] += noise * env;
    right[clickStart + k] += noise * env;
  }
  freqs.forEach((f, idx) => addTone(at + idx * 0.018, 1.35, f, 0.085 / (idx + 1), pan, 0.004, 2.6));
}

// 4. Lotus Egg Blossom chord bloom at t = 9.4s
for (const [f, pan, delay] of [
  [293.66, -0.35, 0.0],
  [369.99, 0.35, 0.04],
  [440.0, -0.15, 0.08],
  [554.37, 0.2, 0.12],
  [659.25, -0.25, 0.16],
  [880.0, 0.15, 0.22],
]) {
  addTone(9.4 + delay, 3.2, f, 0.065, pan, 0.08, 1.8);
}

// 5. Starlight water ripples on first footsteps (11.4s, 12.6s, 13.8s)
for (const [at, baseF, pan] of [[11.4, 587.33, -0.25], [12.6, 659.25, 0.25], [13.8, 739.99, -0.1]]) {
  addTone(at, 1.1, baseF, 0.045, pan, 0.01, 2.4);
  addTone(at + 0.09, 1.2, baseF * 1.5, 0.032, -pan, 0.015, 2.6);
}

// 6. Demi Twin-Light Foxlet celestial bell greeting at t = 16.2s
for (const [offset, f, pan] of [[0.0, 880.0, 0.15], [0.14, 1108.73, -0.15], [0.28, 1318.51, 0.1]]) {
  addTone(16.2 + offset, 1.5, f, 0.042, pan, 0.008, 2.5);
}

// Write 16-bit PCM WAV
const wavPath = join(outDir, "synth-layer.wav");
const dataBytes = TOTAL * 4;
const buf = Buffer.alloc(44 + dataBytes);
buf.write("RIFF", 0);
buf.writeUInt32LE(36 + dataBytes, 4);
buf.write("WAVEfmt ", 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SAMPLE_RATE, 24);
buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write("data", 36);
buf.writeUInt32LE(dataBytes, 40);

for (let i = 0; i < TOTAL; i++) {
  const l = Math.max(-0.98, Math.min(0.98, left[i]));
  const r = Math.max(-0.98, Math.min(0.98, right[i]));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
writeFileSync(wavPath, buf);

const ffmpeg = process.env.ABRAXAS_FFMPEG || "ffmpeg";
const v1Audio = join(cinematicsDir, "prelude-audio-v1.m4a");
const outAudio = join(cinematicsDir, "prelude-audio-v4.m4a");

// Mix synth cosmic layer with the pure instrumental tail (37.41s..51.41s -> placed at 10.0s..24.0s) of HoneyTune
const filter = [
  "[1:a]atrim=start=37.41:end=51.41,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=3.6,afade=t=out:st=12.6:d=1.4,adelay=10000|10000,volume=0.88[music]",
  "[0:a]afade=t=out:st=22.6:d=1.4[synth]",
  "[synth][music]amix=inputs=2:duration=first:dropout_transition=0,alimiter=limit=0.95[out]",
].join(";");

const res = spawnSync(ffmpeg, [
  "-y",
  "-i", wavPath,
  "-i", v1Audio,
  "-filter_complex", filter,
  "-map", "[out]",
  "-t", "24.00",
  "-c:a", "aac",
  "-b:a", "128k",
  outAudio,
], { stdio: "inherit" });

rmSync(wavPath, { force: true });
if (res.status !== 0) throw new Error(`ffmpeg audio mix failed with ${res.status}`);
console.log(`Wrote ${outAudio}`);
