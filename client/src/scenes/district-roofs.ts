import * as THREE from "three";
import type { LanternLight } from "./lantern-light";
import { batch, gem, drum, box, ring, slate, brass, gold, pearl, face } from "./ornaments";
import { applyReveal } from "./nature-reveal";

export type MovingOrnament = { mesh: THREE.Mesh; speed: number };
type Paint = ReturnType<typeof batch>;

// Each silhouette reads from the fixed quarter view. Static pieces share the
// village batches, collision and shadow budget. Only the clock needs a pivot.
export function addRoof(asset: string, x: number, y: number, z: number,
  stone: Paint, glass: Paint, glow: LanternLight, scene: THREE.Scene, wheels: MovingOrnament[]): void {
  const yaw = asset === "festival-stage" ? Math.PI / 6 : face;
  const place = (shape: THREE.BufferGeometry, color: string, u: number, h: number, d: number, lit = true) =>
    (lit ? stone : glass).add(shape.translate(u, h, d), color, x, y, z, yaw);

  if (asset === "festival-stage") {
    // The sun rests behind the stage, with an open space underneath for the dancers.
    const r = .49, base = .968, depth = -.538;
    place(ring(r, .05, Math.PI), "#c67c43", 0, base, depth);
    place(ring(r - .047, .014, Math.PI), gold, 0, base, depth + .03, false);
    place(ring(r + .08, .018, Math.PI), brass, 0, base, depth);
    for (let i = -5; i <= 5; i++) {
      const a = i * Math.PI / 12, long = i % 2 === 0;
      place(gem(long ? .067 : .046, long ? 2.21 : 1.58).translate(0, r + .105, 0).rotateZ(a),
        long ? "#ffbf54" : "#ff9963", 0, base, depth);
      if (long) place(gem(.031, 2).translate(0, r + .09, .056).rotateZ(a), pearl, 0, base, depth, false);
    }
    for (const side of [-1, 1]) {
      place(drum(.044, .071, .81), brass, side * r, base - .405, depth);
      place(drum(.098, .063, .092), "#edac67", side * r, base, depth);
      place(box(.108, .44, .029), "#b34053", side * r, base - .17, depth + .065);
      place(gem(.068, 1.73), "#ef9460", side * r, base - .35, depth + .065);
      place(gem(.041, 1.37), gold, side * r, base - .12, depth + .09, false);
    }
    place(box(.013, .23, .014), brass, 0, base + r - .11, depth);
    place(gem(.076, 1.6), pearl, 0, base + r - .245, depth, false);
    glow.lamp(x - .27, y + base + r - .24, z - .466, .64, "#ffad45", .72);
  } else if (asset === "library" && x < 0) {
    // The page block, turned-up leaves and bookmark are pitched towards the road.
    const open = (shape: THREE.BufferGeometry, color: string, side: number, h: number, d: number, angle: number) =>
      place(shape.translate(side * .25, h, d).rotateZ(side * angle).rotateX(.32), color, 0, 1.77, .06);
    for (const side of [-1, 1]) {
      open(box(.538, .061, .66), "#594791", side, -.035, 0, .25);
      open(box(.54, .018, .669), brass, side, -.003, 0, .25);
      open(box(.483, .057, .623), "#f1c499", side, .028, 0, .25);
      open(box(.47, .024, .618), pearl, side, .048, 0, .38);
      for (let i = -1; i <= 1; i++) open(box(.28 - .034 * i, .008, .015), "#9770aa", side, .064, .074 * i, .38);
      place(gem(.05, 1.95).rotateZ(-side * .4), "#bcb8ff", side * .49, 2.12, -.11, false);
    }
    place(box(.06, .285, .021).rotateZ(-.15), "#be5189", .044, 1.54, .364);
    place(gem(.042, 1.4), gold, .021, 1.39, .363, false);
    place(ring(.222, .052, 1.37 * Math.PI).rotateZ(1.07), "#f1c783", 0, 2.25, -.13);
    place(gem(.053, 1.8), "#bff5ff", .044, 2.26, -.13, false);
    glow.lamp(x - .06, y + 2.24, z - .12, .64, "#b794ff");
  } else if (asset === "smithy") {
    const gear = batch(), centre = new THREE.Vector3(x + .4, y + 1.78, z - .083);
    gear.add(ring(.305, .048), "#a26747", 0, 0, 0);
    gear.add(ring(.305, .025), "#f3b761", 0, 0, .034);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      gear.add(box(.08, .113, .091).translate(0, .358, 0).rotateZ(a), brass, 0, 0, 0);
      if (!(i % 2)) gear.add(box(.042, .23, .048).translate(0, .18, 0).rotateZ(a), "#d59855", 0, 0, 0);
    }
    gear.add(drum(.1, .12, .145).rotateX(Math.PI / 2), brass, 0, 0, 0);
    stone.add(drum(.037, .09, .72), slate, centre.x - .034, y + 1.44, centre.z - .034);
    stone.add(drum(.07, .116, .078), brass, centre.x - .034, y + 1.437, centre.z - .034);
    glass.add(gem(.066, 1), "#a0ffe6", centre.x + .067, centre.y, centre.z + .067);
    glow.lamp(centre.x, centre.y, centre.z, .38, "#7cead6", .6);
    const mesh = gear.mesh();
    mesh.name = "watchmaker";
    mesh.position.copy(centre); mesh.rotation.y = face;
    applyReveal(mesh.material, true);
    wheels.push({ mesh, speed: .18 });
    scene.add(mesh);
  } else if (asset === "bakery" && x > 8) {
    // A pleated bell canopy, like a baked sweet.
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const panel = new THREE.CylinderGeometry(.147, .7, .6, 1, 1, true, a, Math.PI / 6);
      stone.add(panel, i % 2 ? "#c55b67" : "#f6ae7b", x, y + 1.34, z);
      const dx = Math.sin(a + Math.PI / 12), dz = Math.cos(a + Math.PI / 12);
      stone.add(drum(.18, .08, .113).scale(1, 1, .36), i % 2 ? "#b0495c" : "#ef946c",
        x + dx * .66, y + 1.003, z + dz * .66, a + Math.PI / 12);
      glass.add(gem(.028, 1.65), gold, x + dx * .66, y + .94, z + dz * .66);
    }
    stone.add(drum(.105, .187, .091), brass, x, y + 1.644, z);
    stone.add(gem(.139, 1.21), "#b94558", x, y + 1.79, z);
    glass.add(gem(.068, 1.41), "#fff39c", x, y + 1.95, z);
  } else if (asset === "entrance-house" && x < 0) {
    const tall = z < -6, lake = z > 0, h = lake ? 1.81 : tall ? 2.24 : 1.97;
    stone.add(drum(.505, .538, .084), "#cca56e", x, y + 1.365, z);
    stone.add(drum(.085, .52, h - 1.36), lake ? "#47879f" : tall ? "#594381" : "#796ab1", x, y + (h + 1.36) / 2, z);
    stone.add(drum(.39, .528, (h - 1.36) * .31), lake ? "#67bebd" : "#948bc0", x, y + 1.4 + (h - 1.36) * .12, z);
    stone.add(drum(.11, .21, .088), brass, x, y + h - .068, z);
    if (lake) {
      for (const side of [-1, 1]) place(gem(.104, 2.34).rotateZ(-side * 1.06), "#7bd4e0", side * .183, h + .087, 0);
    } else if (tall) place(ring(.252, .016), brass, 0, h + .13, 0);
    glass.add(gem(.108, 2), "#96d9fe", x, y + h + .127, z);
    glow.lamp(x, y + h + .127, z, .52, "#89beff");
  } else if (asset === "entrance-house" && z < 4 && x > 6) {
    for (const side of [-1, 1]) {
      const h = side > 0 ? .72 : .49, px = x + side * .35, top = y + .78 + h;
      stone.add(drum(.101, .146, h), "#844957", px, top - h / 2, z);
      stone.add(drum(.136, .124, .061), brass, px, top - .21, z);
      stone.add(drum(.171, .112, .13), "#c16e57", px, top - .043, z);
      stone.add(drum(.179, .172, .047), "#e2ad71", px, top + .035, z);
      stone.add(drum(.133, .139, .034), "#50374b", px, top + .045, z);
      glass.add(drum(.082, .105, .008), "#ffaa5c", px, top + .066, z);
      glow.ember(px, top + .067, z, gold);
    }
  }
}
