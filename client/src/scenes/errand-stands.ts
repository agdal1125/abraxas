import * as THREE from "three";
import { batch, box, brass, drum, face, gem, gold, pearl } from "./ornaments";

// Low task models were shorter than the meadow. Put only the world copies on
// a little stand. Items carried in a hand and pieces on boards keep their scale.
const enamel = { lumi: "#a34753", moka: "#bb6838", echo: "#63559d", or: "#227376" };
type District = keyof typeof enamel;
const ink = "#373351";
const stands = new Map<string, THREE.Mesh>();

function tray(district: District) {
  const { add, mesh } = batch();
  const glaze = enamel[district], twist = Math.PI / 8;
  add(drum(.15, .19, .055), ink, 0, -.1425, 0, twist);
  add(drum(.153, .155, .018), brass, 0, -.107, 0, twist);
  add(drum(.185, .119, .063), glaze, 0, -.067, 0, twist);
  add(drum(.204, .183, .02), gold, 0, -.028, 0, twist);
  add(drum(.188, .19, .018), district === "echo" ? "#c4bfed" : ink, 0, -.009, 0, twist);
  if (district === "or") {
    for (let i = 0; i < 8; i++) {
      const theta = i * Math.PI / 4;
      add(box(.075, .032, .04), brass, .198 * Math.sin(theta), -.03, .198 * Math.cos(theta), theta);
    }
  } else if (district === "echo") {
    // A bookmark with a little brass weight.
    add(box(.042, .114, .016), "#8c77ce", 0, -.067, .177);
    add(gem(.023, 1.24), gold, 0, -.115, .184);
  } else {
    for (const sign of [-1, 1]) {
      if (district === "lumi") {
        add(gem(.023, 2.1).rotateZ(-sign * .58), gold, sign * .172, .015, .06);
        add(gem(.023, 1.4).rotateZ(-sign * 1.2), brass, sign * .19, .005, .074);
      } else {
        add(box(.058, .029, .115), brass, sign * .193, -.028, 0);
        add(gem(.021, .55), pearl, sign * .19, -.008, 0);
      }
    }
    add(gem(.025, 1.45), pearl, 0, -.06, .147);
  }
  return mesh();
}

function desk(district: District) {
  const { add, mesh } = batch();
  for (const x of [-.24, .24]) {
    for (const side of [-1, 1]) add(box(.055, .235, .045).rotateX(side * .9), brass, x, -.108, 0);
    add(box(.08, .028, .27), ink, x, -.187, 0);
  }
  add(box(.71, .046, .42), enamel[district], 0, -.042, 0);
  add(box(.74, .019, .45), gold, 0, -.01, 0);
  for (const x of [-.34, .34]) add(gem(.023, 1.2), pearl, x, .004, .198);
  return mesh();
}

/** Add once when placing an errand in the village. The underside meets the
 * ground and the tabletop coincides with the prop's local origin. */
export function raiseErrand(object: THREE.Object3D, asset: string): void {
  const district = asset.split("-")[1] as District;
  if (!asset.startsWith("prop-") || !Object.hasOwn(enamel, district)) return;
  const wide = asset.endsWith("-board") || asset === "prop-or-lantern-diagram";
  if (!wide && !/-(notice|book|ledger|bread-round|plate|mold|gear-circle|gear-square|bell)$/.test(asset)) return;
  const key = district + (wide ? "-desk" : "-tray");
  if (!stands.has(key)) {
    const model = wide ? desk(district) : tray(district);
    model.name = key;
    model.castShadow = model.receiveShadow = true;
    stands.set(key, model);
  }
  object.add(stands.get(key)!.clone());
  object.rotation.y += face + (wide ? -.14 : .16);
  if (!wide) object.scale.multiplyScalar(1.3);
  object.position.y += object.scale.y * (wide ? .201 : .17);
}
