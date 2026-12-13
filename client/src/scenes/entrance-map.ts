import * as THREE from "three";
import village from "../../../content/world/village.json";
import type { Vec2 } from "../core/world/types";
import { batch, box, brass, drum, face, gem, gold, pearl, slate } from "./ornaments";

/** Inlaid stone beside the entrance. Project the actual coast, lake and
 * paths with the same north as the village camera. All parts share the two
 * scenery batches already drawn for the stonework and its jewels. */
export function addMapTablet(stone: ReturnType<typeof batch>, glass: ReturnType<typeof batch>, x: number, y: number, z: number) {
  const inset = (geo: THREE.BufferGeometry, tone: string, depth: number, u = 0, v = 0, lit = false) => {
    const local = geo.translate(u, v, depth).rotateX(-.38);
    (lit ? stone : glass).add(local, tone, x, y + .51, z, face);
  };
  stone.add(box(.42, .075, .31), slate, x, y + .045, z, face);
  stone.add(drum(.21, .16, .23).scale(1, 1, .65), "#736c90", x, y + .18, z, face);
  inset(box(.92, .68, .14), "#61587d", 0, 0, 0, true);
  inset(box(.88, .64, .034), brass, .072, 0, 0, true);
  inset(box(.85, .61, .027), "#332d57", .087);
  const project = ({ x, z }: Vec2) => new THREE.Vector2((x - z) * .013, -(x + z) * .0092);
  const contour = (points: Vec2[]) => new THREE.Shape(points.filter((_, i) => i % 4 === 0).map(project));
  const island = contour(village.bounds.outer);
  inset(new THREE.ShapeGeometry(island).scale(1.05, 1.06, 1), "#dfa569", .103);
  inset(new THREE.ShapeGeometry(island), "#517486", .105);
  inset(new THREE.ShapeGeometry(contour(village.bounds.holes[0]!)), "#83d3e1", .107);
  for (const road of village.paths) {
    const line = road.points.map(project);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!, b = line[i]!;
      const strip = new THREE.PlaneGeometry(a.distanceTo(b) + .003, .006);
      inset(strip.rotateZ(Math.atan2(b.y - a.y, b.x - a.x)), "#f5dfad", .11, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  }
  const { plaza, gate, library, bakery, smithy, entrance, lake } = village.zones;
  for (const place of [plaza, gate, library, bakery, smithy, entrance, lake]) {
    const p = project(place), radius = place === plaza ? .037 : .024;
    inset(gem(radius, 1.35), "#483559", .12, p.x, p.y);
    inset(gem(radius * .71, 1.35), pearl, .137, p.x, p.y);
  }
  for (const side of [-1, 1]) {
    inset(box(.034, .65, .05), "#b68b5d", .11, side * .435, 0, true);
    for (const end of [-1, 1]) inset(gem(.026, 1.6), gold, .14, side * .43, end * .29);
  }
  inset(gem(.048, 1.8), gold, .1, 0, .315);
  inset(gem(.075, .35), pearl, .109, 0, .315);
}
