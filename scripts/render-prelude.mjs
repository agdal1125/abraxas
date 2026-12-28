// V7 onward bake the game cast before rendering. All editions use the v4 titles.
// V8 changes only the shots with Demi: `carry` lifts frames 0000-0359 from the v7 film, `frames --start 360` renders the rest.
// See assets/source/cinematics/provenance.md.
//   node scripts/render-prelude.mjs frames [--t 2.2,7.1,12.6,16.3,22.0] [--draft] [--version 5|6|7|8|9] [--cpu] [--start N] [--end N] [--samples N]
//   node scripts/render-prelude.mjs carry
//   node scripts/render-prelude.mjs encode [--version 5|6|7|8|9]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.ABRAXAS_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'assets/source/cinematics');
const [command, ...args] = process.argv.slice(2);
const version = args.includes('--version') ? option(args, '--version') : command === 'carry' ? '8' : '9';
if (!['5', '6', '7', '8', '9'].includes(version)) throw Error('Expected --version 5, 6, 7, 8 or 9');
const cast = Number(version) >= 7;
const film = `prelude-v${version}`;
const folder = process.env.ABRAXAS_FILM || join(source, film);
const out = process.env.ABRAXAS_FILM_OUT || join(folder, 'out');
const frames = join(out, 'frames');
const title = join(source, 'prelude-v4/title');
const audio = version !== '5' ? join(out, 'still-water.wav') : join(source, 'prelude-audio-v4.m4a');
const output = join(out, `${film}.mp4`);
const DURATION = '24.00';
const VIDEO_BITRATE = version === '9' ? '2700k' : version === '5' || version === '8' ? '2600k' : '2540k';
const CARRIED = 360;
const SAMPLES = {5: '64', 6: '32', 7: '48', 8: '32', 9: '40'}[version];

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
  if (cast) run(process.execPath, [join(version === '9' ? join(source, 'prelude-v8') : folder, 'bake.mjs'), blender]);
  const script = ['-b', '--factory-startup', '--python-exit-code', '1', '-P', join(folder, 'build_film.py'), '--'];
  if (args.includes('--cpu')) {
    if (version === '5') throw Error('--cpu requires --version 6, 7, 8 or 9');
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

// Demi first appears on the hard cut at 15 s. Decode through the film's own colour matrix.
// After v7 is retired from public/, pull the archived v7 film from git so v8 remains reproducible.
const V7_COMMIT = '656c2c61';
function carry() {
  if (version !== '8') throw Error('Only v8 can carry frames from v7');
  mkdirSync(frames, { recursive: true });
  let sourceFilm = join(root, 'client/public/cinematics/prelude-v7.mp4');
  let tempFilm = '';
  if (!existsSync(sourceFilm)) {
    tempFilm = join(out, 'prelude-v7-archive.mp4');
    const blob = spawnSync('git', ['show', `${V7_COMMIT}:client/public/cinematics/prelude-v7.mp4`],
      { cwd: root, maxBuffer: 25 * 1024 * 1024, windowsHide: true });
    if (blob.error || blob.status !== 0) throw blob.error ?? Error(`Failed to extract archived v7 film: ${blob.stderr}`);
    writeFileSync(tempFilm, blob.stdout);
    sourceFilm = tempFilm;
  }
  try {
    run(ffmpeg, ['-y', '-i', sourceFilm, '-frames:v', String(CARRIED),
      '-vf', 'scale=in_color_matrix=smpte170m:flags=accurate_rnd+full_chroma_int+lanczos,format=rgb24',
      '-start_number', '0', join(frames, '%04d.png')]);
  } finally {
    if (tempFilm) rmSync(tempFilm, { force: true });
  }
}

function encode() {
  const rendered = new Set(existsSync(frames) ? readdirSync(frames) : []);
  for (let i = 0; i < 576; i++) {
    const file = String(i).padStart(4, '0') + '.png';
    if (!rendered.has(file)) throw Error(`Missing ${film} frame ${file}`);
  }
  if (!existsSync(join(title, '000031.png'))) {
    run(process.execPath, [join(source, 'prelude-v4/render_title.mjs')]);
  }
  if (version !== '5') {
    run(process.execPath, [join(source, '../marketing/first-light/score.mjs'), audio, 'prelude']);
  } else if (!existsSync(audio)) {
    run(process.execPath, [join(source, 'prelude-v4/build_audio.mjs')]);
  }
  // V9 reveals the whole word after the camera has cleared the village.
  const logo = version === '9'
    ? ['-loop', '1', '-framerate', '24', '-i', join(title, '000031.png')]
    : ['-framerate', '24', '-itsoffset', '20.40', '-i', join(title, '%06d.png')];
  const effect = version === '9' ? ',fade=t=in:st=21:d=0.85:alpha=1' : '';
  const graph = `[1:v]format=rgba${effect}[title];[0:v][title]overlay=0:0:eof_action=repeat,format=yuv420p[v]`;
  const input = [
    '-y', '-framerate', '24', '-i', join(frames, '%04d.png'),
    ...logo, '-i', audio,
    '-filter_complex', graph, '-map', '[v]', '-t', DURATION,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-b:v', VIDEO_BITRATE,
  ];
  // The overlay uses the BT.601 matrix. Chrome assumes BT.709 for untagged HD video.
  if (cast) input.push('-colorspace', 'smpte170m');
  const log = join(out, 'x264-pass');
  run(ffmpeg, [...input, '-pass', '1', '-passlogfile', log, '-an', '-f', 'mp4', join(out, 'pass1.mp4')]);
  const soundtrack = version !== '5' ? ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', 'volume=-2.5dB'] : ['-c:a', 'copy'];
  run(ffmpeg, [...input, '-pass', '2', '-passlogfile', log, '-map', '2:a', ...soundtrack, '-movflags', '+faststart', output]);
  rmSync(join(out, 'pass1.mp4'), { force: true });
  if (version !== '5') {
    const existingPoster = join(root, 'client/public/cinematics', film + '.png');
    if (version === '8' && existsSync(existingPoster)) {
      // The egg before Demi arrives is unchanged. Keep the poster cut from the uncompressed v7 frame.
      copyFileSync(existingPoster, join(out, film + '.png'));
    } else {
      // A true-colour PNG preserves the subtle sky gradient around the egg.
      const poster = cast
        ? ['-vf', 'scale=800:450:flags=lanczos,format=rgb24', '-pred', 'mixed']
        : ['-vf', 'scale=800:450:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=sierra2_4a'];
      run(ffmpeg, ['-y', '-i', join(frames, version === '9' ? '0000.png' : cast ? '0059.png' : '0053.png'), ...poster,
        '-compression_level', '9', '-frames:v', '1', '-update', '1', join(dirname(output), film + '.png')]);
    }
    if (cast) {
      // First eye contact, also used by the still version of the opening.
      // Blender writes the WebP because Homebrew's FFmpeg ships without libwebp.
      const paths = [join(frames, version === '9' ? '0392.png' : '0388.png'), join(out, film + '-meeting.webp')].map(path => JSON.stringify(path));
      run(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python-expr',
        `import bpy; i = bpy.data.images.load(${paths[0]}); i.pixels[0]; i.file_format = 'WEBP'; i.save(filepath=${paths[1]}, quality=94)`]);
    }
  }
}

if (command === 'frames') renderFrames(args);
else if (command === 'carry') carry();
else if (command === 'encode') encode();
else throw Error('Usage: node scripts/render-prelude.mjs frames [--t 2.2,7.1,12.6,16.3,22.0] [--draft] [--version 5|6|7|8|9] [--cpu] [--start N] [--end N] [--samples N] | carry | encode');
