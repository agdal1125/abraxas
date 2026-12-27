// Render the existing game score and mix the timed game effects before the two video passes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [, , out, option] = process.argv;
const web = option === "--web";
if (!out || (option && !web)) throw Error("Usage: node encode.mjs <work-dir> [--web]");
const source = path => fileURLToPath(new URL(path, import.meta.url));
const dir = join(out, web ? "mobile" : "master");
const movie = join(dir, "Abraxas-Trailer-30s.mp4");
const score = join(out, "shore.wav"), sound = join(out, "trailer.wav");
const run = (app, args) => execFileSync(app, args, {encoding:"utf8", windowsHide:true});
const ff = args => run("ffmpeg", ["-nostdin","-v","error","-xerror","-y",...args]);
for (let i = 0; i < 900; i++) {
  const frame = join(out, "film", String(i).padStart(4,"0")+".png");
  assert.ok(statSync(frame).size > 80000, "Missing picture at " + i);
}
mkdirSync(dir, {recursive:true});
run(process.execPath, [source("../first-light/score.mjs"), score, "memory"]);
ff(["-i",score,"-i",source("./foley.flac"),"-filter_complex",
  "[0:a][1:a]amix=inputs=2:normalize=0,highpass=f=33,volume=6.15dB,afade=t=out:st=29.28:d=0.72",
  "-ar","48000","-ac","2","-c:a","pcm_s24le",sound]);

const cuts = [35,89,132,183,228,285,360,426,492,558,624,720,801];
const input = ["-filter_threads","3","-framerate","30","-start_number","0","-threads","4","-i",join(out,"film","%04d.png")];
const video = [
  "-map","0:v","-t","30","-vf","scale=1920:1080:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709",
  "-c:v","libx264","-threads","5","-preset","slow","-profile:v","high","-level:v","4.1","-bf","3","-g","60",
  "-force_key_frames",cuts.map(n => (n/30).toFixed(5)).join(","),"-x264-params","aq-mode=3:aq-strength=0.82:deblock=-1,-1",
  "-pix_fmt","yuv420p","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-color_range","tv"
];
if (web) {
  video.push("-b:v","3115k","-maxrate","6100k","-bufsize","7800k","-passlogfile",join(out,"trailer-pass"));
  ff([...input,...video,"-pass","1","-an","-f","null","-"]);
  video.push("-pass","2");
} else {
  video.push("-crf","14.5","-maxrate","26M","-bufsize","42M");
}
ff([...input,"-i",sound,...video,"-map","1:a","-c:a","aac","-ar","48000","-ac","2","-b:a",web?"192k":"256k",
  "-movflags","+faststart","-metadata","title=Abraxas · 트레일러","-metadata","artist=Abraxas",
  "-metadata:s:a:0","language=kor","-metadata:s:v:0","language=kor",movie]);
const info = JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",movie]));
const [v,a] = info.streams;
assert.deepEqual([v.codec_name,v.width,v.height,+v.nb_frames,v.avg_frame_rate,+v.duration], ["h264",1920,1080,900,"30/1",30]);
assert.deepEqual([v.pix_fmt,v.color_range,v.color_space,v.color_transfer,v.color_primaries], ["yuv420p","tv","bt709","bt709","bt709"]);
assert.deepEqual([a.codec_name,a.channels,+a.sample_rate,+a.duration,+info.format.duration], ["aac",2,48000,30,30]);
const bytes = readFileSync(movie);
assert.ok(bytes.indexOf("moov") > 0 && bytes.indexOf("moov") < bytes.indexOf("mdat"));
ff(["-i",movie,"-map","0","-f","null","-"]);
console.log(movie, v.nb_frames, "frames", bytes.length, "bytes");
