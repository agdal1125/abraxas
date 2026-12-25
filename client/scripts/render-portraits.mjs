// Imported by scripts/capture-dialogue-portraits.mjs --render through the dev server only.
import { MathUtils, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { FIGURE_LIGHT } from "../src/scenes/figure-light.ts";
import { LightRig } from "../src/scenes/light-rig.ts";
import { SPRITES } from "../src/scenes/sprite-figure.ts";
import { TurnFigure } from "../src/scenes/turn-figure.ts";
import { PORTRAIT_FILES } from "../src/ui/speaker-portrait.ts";

// Width and projected vertical centre in model units, downward camera angle in degrees, then the centre sideways.
// Frame for the eyes and the identifying outline (antlers, ears, leaf or hood) at 64 CSS pixels.
const framing = {
  "player": [0.47, 0.452, 13, 0.004],
  "demi": [0.35, 0.306, 17, -0.004],
  "wisp": [0.5, 0.35, 20, 0],
  "sola": [0.625, 0.6, 15, 0.022],
  "pomu": [0.64, 0.425, 15, 0.019],
  "selen": [0.468, 0.545, 15, 0.012],
  "tors": [0.47, 0.448, 18, 0.004],
  "garland": [0.625, 0.4, 14, 0.026],
  "hearth": [0.47, 0.448, 15, 0.008],
  "archive": [0.495, 0.493, 15, 0.012],
  "anvil": [0.458, 0.429, 17, 0.004],
  "shore": [0.625, 0.352, 29, 0.006],
  "little-a": [0.53, 0.388, 7, 0.016],
  "little-b": [0.515, 0.396, 13, 0.004],
};
// Everyone turns the same way, towards the dialogue beside the portrait, under the same light: neither may favour a speaker.
const YAW = MathUtils.degToRad(17), RIM = 1.7;

export function renderPortraits() {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
  // Initialise the shared village light without the cloud plane in the transparent frame.
  new LightRig(new Scene()).setMood("sanctum");
  // A stronger edge light keeps dark coats clear of the night slate behind them.
  const village = FIGURE_LIGHT.rimStrength.value;
  FIGURE_LIGHT.rimStrength.value = village * RIM;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  const canvas = document.createElement("canvas"), size = 192;
  canvas.width = canvas.height = size;
  renderer.setSize(size * 5, size * 5);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  const images = {};
  try {
    for (const file of PORTRAIT_FILES) {
      const key = Object.keys(SPRITES).find(key => SPRITES[key].file === file);
      if (!key || !framing[file]) throw new Error(`Missing model or framing for ${file}`);
      const figure = new TurnFigure(key);
      if (key === "demi") figure.setSeat(1);
      figure.holdForChoice();
      figure.object.rotation.y = YAW;
      scene.add(figure.object);
      const [width, centre, pitch, aside] = framing[file];
      const angle = MathUtils.degToRad(pitch), scale = figure.object.scale.y;
      camera.position.set(0, 5 * Math.sin(angle), 5 * Math.cos(angle));
      camera.lookAt(0, 0, 0);
      const half = width * scale / 2;
      camera.left = aside * scale - half;
      camera.right = aside * scale + half;
      camera.top = centre * scale + half;
      camera.bottom = centre * scale - half;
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
    FIGURE_LIGHT.rimStrength.value = village;
    renderer.dispose();
  }
}
