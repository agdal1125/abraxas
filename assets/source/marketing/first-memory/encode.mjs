#!/usr/bin/env node
// Assemble a 30 fps trailer from the sea, the village and the moving title.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , sea, frames, option] = process.argv;
const web = option === "--web";
if (!sea || !frames || (option && !web))
  throw new Error("Usage: node encode.mjs <sea> <frames> [--web]");

const wav = join(frames, "memory.wav"), steps = join(frames, "moss.f32le");
const output = join(frames, web ? "first-memory-web.mp4" : "first-memory.mp4");
const run = (program, args) => execFileSync(program, args, {windowsHide:true, encoding:"utf8", maxBuffer:4*1024*1024});
const ffmpeg = args => run("ffmpeg", ["-nostdin", "-hide_banner", "-v", "error", "-xerror", "-y", ...args]);

// Keep each face whole on the cut. The first foot lands 40 ms into the village.
const shots = [
  [sea, "png", 0, 270],
  [join(frames, "village"), "png", 270, 798],
  [join(frames, "title"), "jpg", 798, 900],
];
const inputs = [], filters = [];
for (const [i, [dir, extension, first, end]] of shots.entries()) {
  for (let n = first; n < end; n++) {
    const file = join(dir, String(n).padStart(4, "0") + "." + extension);
    assert.ok(statSync(file).size > 32768, "Empty or truncated frame " + n);
  }
  inputs.push("-framerate", "30", "-start_number", String(first), "-i", join(dir, "%04d." + extension));
  filters.push(`[${i}:v]trim=end_frame=${end-first},setpts=PTS-STARTPTS,scale=1920:1080:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1[s${i}]`);
}
filters.push("[s0][s1][s2]concat=n=3:v=1:a=0,fps=30,setparams=range=tv:colorspace=bt709:color_trc=bt709:color_primaries=bt709[v]");
const video = [
  "-c:v", "libx264", "-preset", "slow", "-threads", "4", "-profile:v", "high", "-level:v", "4.1", "-refs", "4",
  "-g", "90", "-force_key_frames", "1.1,6,9,12,14.5,17,19.5,22,26.6", "-pix_fmt", "yuv420p",
  "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709",
];
if (web) {
  video.push("-b:v", "3100k", "-maxrate", "8M", "-bufsize", "16M", "-passlogfile", join(frames, "memory-pass"));
  ffmpeg([...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", ...video, "-pass", "1", "-an", "-f", "null", "-"]);
  video.push("-pass", "2");
} else {
  video.push("-crf", "14", "-maxrate", "28M", "-bufsize", "48M");
}
run(process.execPath, [fileURLToPath(new URL("../first-light/score.mjs", import.meta.url)), wav, "memory"]);
assert.equal(statSync(wav).size, 44 + 48000 * 4 * 30);
assert.equal(statSync(steps).size, 48000 * 4 * 4);
// Match the game-to-trailer level difference while keeping the step slightly right of centre.
filters.push("[3:a]volume=1.5dB[bed]", "[4:a]volume=12dB,pan=stereo|c0=0.83*c0|c1=c0,adelay=9000:all=1[feet]",
  "[bed][feet]amix=inputs=2:duration=first:normalize=0[a]");
ffmpeg([...inputs, "-i", wav, "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", steps,
  "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", ...video,
  "-c:a", "aac", "-b:a", web ? "192k" : "256k", "-ar", "48000", "-movflags", "+faststart",
  "-metadata", "title=Abraxas · 마을에 온 별의 아이", output]);

const [picture, audio] = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-of", "json", output])).streams;
assert.deepEqual([picture.width, picture.height, picture.r_frame_rate, +picture.nb_frames, +picture.duration], [1920,1080,"30/1",900,30]);
assert.deepEqual([picture.color_range, picture.color_space, picture.color_transfer, picture.color_primaries], ["tv","bt709","bt709","bt709"]);
assert.deepEqual([audio.codec_name, +audio.sample_rate, audio.channels, +audio.duration], ["aac",48000,2,30]);
const file = readFileSync(output);
assert.ok(file.indexOf("moov") > 0 && file.indexOf("moov") < file.indexOf("mdat"));
ffmpeg(["-i", output, "-map", "0", "-f", "null", "-"]);
console.log(output, picture.nb_frames, "frames", file.length, "bytes");
