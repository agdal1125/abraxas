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
  "demi": [0.376, 0.299, 21],
  "wisp": [0.484, 0.337, 23],
  "sola": [0.66, 0.562, 20],
  "pomu": [0.653, 0.396, 17],
  "selen": [0.512, 0.517, 17],
  "tors": [0.533, 0.431, 17],
  "garland": [0.618, 0.379, 19],
  "hearth": [0.594, 0.407, 14],
  "archive": [0.524, 0.474, 19],
  "anvil": [0.552, 0.368, 15],
  "shore": [0.465, 0.406, 15],
  "little-a": [0.56, 0.367, 6],
  "little-b": [0.539, 0.375, 16],
};

export function renderPortraits() {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
  // Initialise the shared village light without the cloud plane in the transparent frame.
  new LightRig(new Scene()).setMood("sanctum");
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = document.createElement("canvas"), size = 192;
  canvas.width = canvas.height = size;
  renderer.setSize(size * 5, size * 5);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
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
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(renderer.domElement, 0, 0, size, size);
      const pixels = ctx.getImageData(0, 0, size, size).data;
      if (!pixels.some((v, i) => i % 4 === 3 && v === 255)) throw new Error(`Empty portrait: ${file}`);
      images[file] = canvas.toDataURL("image/webp", .956);
      scene.remove(figure.object);
      figure.mesh.geometry.dispose();
    }
    return images;
  } finally {
    renderer.dispose();
  }
}
