// V7 bakes the game cast before rendering. All three editions use the v4 titles.
// See assets/source/cinematics/provenance.md.
//   node scripts/render-prelude.mjs frames [--t 2.2,7.1,12.6,16.3,22.0] [--draft] [--version 5|6|7] [--cpu] [--start N] [--end N] [--samples N]
//   node scripts/render-prelude.mjs encode [--version 5|6|7]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'assets/source/cinematics');
const [command, ...args] = process.argv.slice(2);
const version = args.includes('--version') ? option(args, '--version') : '7';
if (!['5', '6', '7'].includes(version)) throw Error('Expected --version 5, 6 or 7');
const film = `prelude-v${version}`;
const out = join(source, film, 'out');
const frames = join(out, 'frames');
const title = join(source, 'prelude-v4/title');
const audio = version !== '5' ? join(out, 'still-water.wav') : join(source, 'prelude-audio-v4.m4a');
const output = join(out, `${film}.mp4`);
const DURATION = '24.00';
const TITLE_AT = '20.40';
const VIDEO_BITRATE = version === '5' ? '2600k' : '2540k';
const SAMPLES = {5: '64', 6: '32', 7: '48'}[version];

const defaultBlender = {
  win32: `C:/Program Files/Blender Foundation/Blender ${version === '7' ? '5.2' : '5.3'}/blender.exe`,
  darwin: '/Applications/Blender.app/Contents/MacOS/Blender',
}[process.platform] ?? 'blender';
const blender = process.env.ABRAXAS_BLENDER || defaultBlender;
const ffmpeg = process.env.ABRAXAS_FFMPEG || 'ffmpeg';

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: root, windowsHide: true });
  if (result.error || result.status !== 0) throw result.error ?? Error(`${command} exited with ${result.status}`);
}

function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function renderFrames(args) {
  const stills = option(args, '--t');
  const draft = args.includes('--draft');
  const start = option(args, '--start');
  const end = option(args, '--end');
  const samples = option(args, '--samples') ?? SAMPLES;
  if (version === '7') run(process.execPath, [join(source, film, 'bake.mjs'), blender]);
  const script = ['-b', '--factory-startup', '--python-exit-code', '1', '-P', join(source, film, 'build_film.py'), '--'];
  if (args.includes('--cpu')) {
    if (version === '5') throw Error('--cpu requires --version 6 or 7');
    script.push('--cpu');
  }
  if (stills) {
    run(blender, [...script, '--t', stills, '--out', join(out, 'stills'), '--samples', samples, ...(draft ? ['--width', version !== '5' ? '448' : '640'] : [])]);
  } else if (draft) {
    run(blender, [...script, '--out', join(out, 'draft'), '--width', '640', '--samples', '16', '--fps', '12']);
  } else {
    if (!start) rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });
    run(blender, [...script, '--out', frames, '--samples', samples, ...(start ? ['--start', start] : []), ...(end ? ['--end', end] : [])]);
  }
}

function encode() {
  const rendered = new Set(existsSync(frames) ? readdirSync(frames) : []);
  for (let i = 0; i < 576; i++) {
    const file = String(i).padStart(4, '0') + '.png';
    if (!rendered.has(file)) throw Error(`Missing ${film} frame ${file}`);
  }
  if (!existsSync(join(title, '000000.png'))) {
    run(process.execPath, [join(source, 'prelude-v4/render_title.mjs')]);
  }
  if (version !== '5') {
    run(process.execPath, [join(source, '../marketing/first-light/score.mjs'), audio, 'prelude']);
  } else if (!existsSync(audio)) {
    run(process.execPath, [join(source, 'prelude-v4/build_audio.mjs')]);
  }
  const graph = '[1:v]format=rgba[title];[0:v][title]overlay=0:0:eof_action=repeat,format=yuv420p[v]';
  const input = [
    '-y', '-framerate', '24', '-i', join(frames, '%04d.png'),
    '-framerate', '24', '-itsoffset', TITLE_AT, '-i', join(title, '%06d.png'),
    '-i', audio,
    '-filter_complex', graph, '-map', '[v]', '-t', DURATION,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-b:v', VIDEO_BITRATE,
  ];
  // The overlay uses the BT.601 matrix. Chrome assumes BT.709 for untagged HD video.
  if (version === '7') input.push('-colorspace', 'smpte170m');
  const log = join(out, 'x264-pass');
  run(ffmpeg, [...input, '-pass', '1', '-passlogfile', log, '-an', '-f', 'mp4', join(out, 'pass1.mp4')]);
  const soundtrack = version !== '5' ? ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', 'volume=-2.5dB'] : ['-c:a', 'copy'];
  run(ffmpeg, [...input, '-pass', '2', '-passlogfile', log, '-map', '2:a', ...soundtrack, '-movflags', '+faststart', output]);
  rmSync(join(out, 'pass1.mp4'), { force: true });
  if (version !== '5') {
    // A true-colour PNG preserves the subtle sky gradient around the egg.
    const poster = version === '7'
      ? ['-vf', 'scale=800:450:flags=lanczos,format=rgb24', '-pred', 'mixed']
      : ['-vf', 'scale=800:450:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=sierra2_4a'];
    run(ffmpeg, ['-y', '-i', join(frames, version === '7' ? '0059.png' : '0053.png'), ...poster,
      '-compression_level', '9', '-frames:v', '1', '-update', '1', join(dirname(output), film + '.png')]);
    if (version === '7') {
      // First eye contact, also used by the still version of the opening.
      run(ffmpeg, ['-y', '-i', join(frames, '0388.png'), '-frames:v', '1', '-c:v', 'libwebp',
        '-quality', '94', '-compression_level', '6', join(out, film + '-meeting.webp')]);
    }
  }
}

if (command === 'frames') renderFrames(args);
else if (command === 'encode') encode();
else throw Error('Usage: node scripts/render-prelude.mjs frames [--t 2.2,7.1,12.6,16.3,22.0] [--draft] [--version 5|6|7] [--cpu] [--start N] [--end N] [--samples N] | encode');
