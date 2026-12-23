// Imported by scripts/capture-dialogue-portraits.mjs --render through the dev server only.
import { MathUtils, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { LightRig } from "../src/scenes/light-rig.ts";
import { SPRITES } from "../src/scenes/sprite-figure.ts";
import { TurnFigure } from "../src/scenes/turn-figure.ts";
import { PORTRAIT_FILES } from "../src/ui/speaker-portrait.ts";

// Width and projected vertical centre in model units, then downward camera angle in degrees.
// Frame for the eyes and the identifying outline (antlers, ears, leaf or hood) at 64 CSS pixels.
const framing = {
  "player": [0.5, 0.434, 15],
  "demi": [0.411, 0.28, 21],
  "wisp": [0.442, 0.363, 21],
  "sola": [0.638, 0.567, 20],
  "pomu": [0.59, 0.413, 17],
  "selen": [0.501, 0.522, 17],
  "tors": [0.549, 0.423, 17],
  "garland": [0.592, 0.411, 19],
  "hearth": [0.522, 0.429, 14],
  "archive": [0.495, 0.488, 19],
  "anvil": [0.414, 0.425, 17],
  "shore": [0.423, 0.412, 17],
  "little-a": [0.529, 0.351, 8],
  "little-b": [0.511, 0.383, 17],
};

// A scaled drawImage from WebGL can sample just the middle texel of each block.
// Resolve premultiplied coverage before converting the bottom-up buffer to straight RGBA.
const samples = 5;
function resolvePortrait(gl, source, image, file) {
  const side = image.width, stride = side * samples, pixels = image.data;
  gl.readPixels(0, 0, stride, stride, gl.RGBA, gl.UNSIGNED_BYTE, source);
  const coverage = new Set();
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      const start = ((side - 1 - y) * stride + x) * samples;
      for (let v = 0; v < samples; v++) {
        for (let u = 0; u < samples; u++) {
          const i = (start + v * stride + u) * 4;
          r += source[i]; g += source[i + 1]; b += source[i + 2]; a += source[i + 3];
        }
      }
      const dst = (y * side + x) * 4;
      const scale = a ? 255 / a : 0;
      pixels[dst] = r * scale;
      pixels[dst + 1] = g * scale;
      pixels[dst + 2] = b * scale;
      pixels[dst + 3] = a / (samples * samples);
      coverage.add(pixels[dst + 3]);
    }
  }
  if (!coverage.has(0) || !coverage.has(255) || coverage.size < 18) throw new Error(`Missing portrait or edge coverage: ${file}`);
}

export function renderPortraits() {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
  // Initialise the shared village light without the cloud plane in the transparent frame.
  new LightRig(new Scene()).setMood("sanctum");
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = document.createElement("canvas"), size = 192;
  canvas.width = canvas.height = size;
  renderer.setSize(size * samples, size * samples);
  const gl = renderer.getContext();
  const source = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  const images = {};
  try {
    for (const file of PORTRAIT_FILES) {
      const model = file === "pomu-tucked" ? "pomu" : file;
      const key = Object.keys(SPRITES).find(key => SPRITES[key].file === model);
      if (!key || !framing[model]) throw new Error(`Missing model or framing for ${file}`);
      const figure = new TurnFigure(key);
      if (key === "demi") figure.setSeat(1);
      if (file === "pomu-tucked") figure.seedPose = "hidden";
      figure.holdForChoice();
      scene.add(figure.object);
      const [width, centre, pitch] = framing[model];
      const angle = MathUtils.degToRad(pitch), scale = figure.object.scale.y;
      camera.position.set(0, 5 * Math.sin(angle), 5 * Math.cos(angle));
      camera.lookAt(0, 0, 0);
      camera.right = width * scale / 2;
      camera.left = -camera.right;
      camera.top = centre * scale + camera.right;
      camera.bottom = centre * scale - camera.right;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      resolvePortrait(gl, source, image, file);
      ctx.putImageData(image, 0, 0);
      images[file] = canvas.toDataURL("image/webp", .956);
      scene.remove(figure.object);
      figure.mesh.geometry.dispose();
    }
    return images;
  } finally {
    renderer.dispose();
  }
}
