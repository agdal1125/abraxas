// Imported by scripts/capture-lineup.mjs through the dev server only.
import { Color, MathUtils, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { LightRig } from "../src/scenes/light-rig.ts";
import { SPRITES } from "../src/scenes/sprite-figure.ts";
import { TurnFigure } from "../src/scenes/turn-figure.ts";

// One row per actor, one column per yaw. Every actor is framed by its own bounding box, or by `frames[key] = [centre, half]`
// in model units to look at one part, such as the face.
export function renderLineup({ keys = Object.keys(SPRITES), yaws = [0, 45, 90, 180], pitch = 20, cell = 480, pose = "idle", zoom = 1, frames = {}, blink = 0, stride = .08 } = {}) {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20);
  scene.background = new Color("#3a3563");
  new LightRig(new Scene()).setMood("sanctum");
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(cell, cell);
  const canvas = document.createElement("canvas");
  canvas.width = cell * yaws.length;
  canvas.height = cell * keys.length;
  const ctx = canvas.getContext("2d"), triangles = {};
  const angle = MathUtils.degToRad(pitch);
  camera.position.set(0, 5 * Math.sin(angle), 5 * Math.cos(angle));
  camera.lookAt(0, 0, 0);
  try {
    keys.forEach((key, row) => {
      const figure = new TurnFigure(key);
      if (pose === "sit") figure.setSeat(1);
      figure.holdForChoice();
      figure.blink = blink;
      if (pose === "walk") {
        // The widest point of the stride, where limbs reach furthest from the body.
        figure.play("walk");
        figure.advanceStride(stride);
        figure.update(1 / 30);
      }
      const { geometry } = figure.mesh;
      triangles[key] = geometry.index.count / 3;
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox, scale = figure.object.scale.y;
      const reach = Math.max(max.x, -min.x, max.z, -min.z);
      const top = max.y * Math.cos(angle) + reach * .3, bottom = min.y * Math.cos(angle) - reach * Math.sin(angle);
      const [centre = (top + bottom) / 2, extent = Math.max(reach * 1.06, (top - bottom) / 2) / zoom] = frames[key] ?? [];
      const half = extent * scale, middle = centre * scale;
      Object.assign(camera, { left: -half, right: half, top: middle + half, bottom: middle - half });
      camera.updateProjectionMatrix();
      scene.add(figure.object);
      yaws.forEach((yaw, column) => {
        figure.object.rotation.y = MathUtils.degToRad(yaw);
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, column * cell, row * cell);
      });
      scene.remove(figure.object);
      geometry.dispose();
    });
    return { image: canvas.toDataURL("image/webp", .92), triangles };
  } finally {
    renderer.dispose();
  }
}
