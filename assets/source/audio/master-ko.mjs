import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, statSync } from "node:fs";
import { join } from "node:path";

const cues = [
  { take: "ko3", from: 0.81, tempo: 0.81, gain: 9.5, length: 3300, fade: 130, gap: 200 },
  { take: "ko1", from: 4.86, tempo: 1, gain: 9.75, length: 4600, fade: 100, gap: 200 },
  { take: "ko1", from: 10.56, tempo: 1, gain: 7.7, length: 3400, fade: 110, gap: 80 },
];
const cwd = join(import.meta.dirname, ".takes");
const file = "narration-ko.mp3";
const filters = cues.map(({ tempo, gain, length, fade, gap }, i) => {
  const ms = length - 12 - 34;
  return `[${i}:a]aformat=channel_layouts=mono,asetrate=50200,atempo=${tempo},highpass=f=85,aresample=44100,` +
    `atrim=duration=${ms}ms,afade=t=in:d=30ms,afade=t=out:st=${ms - fade}ms:d=${fade}ms,volume=${gain}dB,` +
    `adelay=12,apad=whole_dur=${length + gap}ms[c${i}]`;
});
execFileSync("ffmpeg", ["-v", "error", "-y", ...cues.flatMap(c => ["-ss", String(c.from), "-i", c.take + ".wav"]),
  "-filter_complex", [...filters, "[c0][c1][c2]concat=n=3:v=0:a=1,asetpts=N/SR/TB"].join(";"),
  "-c:a", "libmp3lame", "-b:a", "80k", file], { cwd });

// Check decoded boundaries and MP3 overshoot before replacing the game recording.
const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-"], { cwd, maxBuffer: 3_000_000 });
const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
const frame = ms => Math.round(ms * 44.1);
let start = 0;
for (const { length, gap } of cues) {
  const end = start + length;
  assert(samples.subarray(frame(start), frame(start + 5)).every(x => Math.abs(x) < .001));
  assert(samples.subarray(frame(end - 20), frame(end + gap)).every(x => Math.abs(x) < .001));
  start = end + gap;
}
assert.equal(samples.length, frame(start));
const stats = execFileSync("ffmpeg", ["-nostats", "-i", file, "-af", "loudnorm=print_format=json:stats_file=-",
  "-f", "null", "-"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const { input_i, input_tp } = JSON.parse(stats);
const source = join(cwd, file);
console.log(file, statSync(source).size, "B", input_i, "LUFS", input_tp, "dBTP");
assert(Math.abs(Number(input_i) + 23.5) <= 1 && Number(input_tp) <= -3);
copyFileSync(source, join(import.meta.dirname, "../../../client/src/ui/audio", file));
