import * as THREE from "three";
import type { MakeProp } from "./errand-prop";
import { paintedBatch } from "./sanctuary";
import { slab } from "./sanctuary-kit";

const gold = "#ffbd53", cream = "#fff2be", ink = "#36264f", teal = "#167581";
type Point = [number, number, number];

// Raised, bevel-cut paper and inlays, painted in one draw per loose object.
function paper(kind: "aurora" | "lantern" | "postcard") {
  const art = paintedBatch();
  const layer = (w: number, h: number, y: number, thickness: number, color: string) => {
    const a = w / 2, b = h / 2, c = .024;
    const outline = new THREE.Shape([[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c],
      [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([x, z]) => new THREE.Vector2(x, z)));
    const edge = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false });
    art.add(edge.rotateX(-Math.PI / 2), color, 0, y, 0);
  };
  const line = (x: number, z: number, width: number, color: string, angle = 0) =>
    art.add(new THREE.BoxGeometry(width, .008, .017), color, x, .039, z, angle);
  layer(.42, .28, 0, .015, ink);
  layer(.414, .274, .015, .011, gold);
  layer(.386, .246, .026, .009, kind === "aurora" ? "#313268" : kind === "lantern" ? "#70294d" : cream);
  if (kind === "postcard") {
    for (const side of [-1, 1]) line(.086 * side, -.044, .206, "#a36651", .56 * side);
    art.add(new THREE.CylinderGeometry(.071, .075, .014, 10), teal, 0, .042, .016);
    art.add(new THREE.OctahedronGeometry(.055).scale(1, .24, 1.13), cream, 0, .051, .016);
  } else if (kind === "aurora") {
    const arc = new THREE.TorusGeometry(.063, .017, 5, 17, 4.4).rotateZ(.96).rotateX(-Math.PI / 2);
    art.add(arc, cream, -.093, .046, -.012);
    for (let i = 0; i < 3; i++) {
      const curve = new THREE.CatmullRomCurve3([[-.041, .09], [.03, .06], [.083, -.045], [.155, -.081]]
        .map(([x, z]) => new THREE.Vector3(x! + .028 * (i - 1), .049, z! + .017 * (i - 1))));
      art.add(new THREE.TubeGeometry(curve, 9, .014, 4), ["#987afb", "#35dbbc", "#c5ffde"][i]!, 0, 0, 0);
    }
  } else {
    art.add(new THREE.OctahedronGeometry(.106).scale(.97, .25, 1.06), gold, 0, .05, 0);
    art.add(new THREE.OctahedronGeometry(.063).scale(.81, .24, 1.2), cream, 0, .068, 0);
    for (const side of [-1, 1]) {
      line(0, side * .084, .116, "#ff9354");
      art.add(new THREE.OctahedronGeometry(.03).scale(.75, .52, 1.7), cream, .135 * side, .046, 0);
    }
  }
  const card = art.mesh();
  if (kind === "postcard" && card.material instanceof THREE.MeshLambertMaterial) card.material.emissive.set("#503d2b");
  card.castShadow = card.receiveShadow = true;
  return card;
}

function ribbon(flowers: boolean) {
  const art = paintedBatch();
  const cord = (points: Point[], width: number, shade: string) => {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    art.add(new THREE.TubeGeometry(path, 16, width, 6), shade, 0, 0, 0);
  };
  if (flowers) {
    const bloom = (x: number): Point => [x, .015, .07 * Math.cos(11 * x)];
    cord([-.34, -.19, 0, .19, .34].map(bloom), .015, teal);
    for (const x of [-.26, -.13, 0, .13, .26]) {
      const [, y, z] = bloom(x);
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4 + x;
        const petal = new THREE.OctahedronGeometry(.044).scale(.68, .46, 1).rotateX(.23);
        art.add(petal, i % 2 ? cream : "#ffa456", x + .038 * Math.sin(a), y + .008, z + .038 * Math.cos(a), a);
      }
      art.add(new THREE.DodecahedronGeometry(.032), "#cd5269", x, y + .03, z);
    }
  } else {
    for (const side of [-1, 1]) {
      const x = .185 * side;
      cord([[0, .04, 0], [x, .125, -.044], [1.24 * x, .065, -.016], [x, .029, .019], [0, .044, 0]], .026, "#48c5c3");
      cord([[0, .032, 0], [x * .5, .018, .086], [x, .018, .124], [x * 1.5, .018, .061]], .017, "#ad5c87");
    }
    art.add(new THREE.OctahedronGeometry(.071).scale(1, .8, 1.15), gold, 0, .062, 0);
  }
  const knot = art.mesh();
  knot.castShadow = knot.receiveShadow = true;
  return knot;
}

export function lumiDisplay(id: string, make: MakeProp): THREE.Group | undefined {
  const table = id.startsWith("lumi-table-");
  if (!table && !id.startsWith("lumi-card-") && id !== "lumi-welcome-postcard") return;
  const display = new THREE.Group(), stone = make("prop-moka-dropoff");
  const piece = table ? ribbon(id === "lumi-table-together")
    : paper(id === "lumi-card-new" ? "aurora" : id === "lumi-card-traditional" ? "lantern" : "postcard");
  // Preserve the bench footprint for the tables. The smaller offering stones stay low.
  if (table) {
    stone.scale.set(.8 / .54, .8, .9);
    const thread = make("prop-lumi-material");
    thread.name = "thread";
    thread.position.y = .51 * stone.scale.y;
    thread.scale.setScalar(1.18);
    display.add(thread);
  } else {
    stone.scale.set(.97, .36, .86);
    stone.rotation.y = piece.rotation.y = .55;
    if (id.startsWith("lumi-card-")) {
      // A gilt lip frames the empty altar and stays clear of the card.
      const edge = paintedBatch();
      for (const side of [-1, 1]) {
        edge.add(slab(.417, .018, .02), gold, 0, .181, side * .158 - .006);
        edge.add(slab(.02, .018, .227), gold, side * .254, .181, -.006);
        for (const end of [-1, 1]) {
          edge.add(slab(.081, .018, .02), cream, side * .231, .181, end * .134 - .006, .79 * side * end);
        }
      }
      const frame = edge.mesh();
      if (frame.material instanceof THREE.MeshLambertMaterial) frame.material.emissive.set("#4a2f10");
      frame.castShadow = frame.receiveShadow = true;
      frame.rotation.y = stone.rotation.y;
      display.add(frame);
    }
  }
  piece.visible = id === "lumi-welcome-postcard";
  piece.name = piece.visible ? "postcard" : "finished";
  piece.position.y = .51 * stone.scale.y;
  display.add(stone, piece);
  return display;
}
