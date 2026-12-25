import * as THREE from "three";
import { batch, gem, lathe, slab } from "./sanctuary-kit";

// Errand fixtures built at runtime on top of a shared stand. Each keeps the size and origin its errand was laid out for.
const LILAC = "#9E8FC7", LILAC_DEEP = "#6F6199", DUSK = "#5B567D", DUSK_DEEP = "#47426A", INK = "#2B2546", BRASS = "#D89B57", GOLD = "#FFE393", PEARL = "#F3E9DC";

/** Half of a drum lying along x, flat side down. */
const vault = (radius: number, length: number, rise: number) => new THREE.CylinderGeometry(radius, radius, length, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, rise, 1);

function finish(mesh: THREE.Mesh, name: string): THREE.Mesh {
  mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A letter box with a vaulted lid, .3 wide and .23 tall around its middle. */
export function mailbox(): THREE.Mesh {
  const { add, mesh } = batch();
  for (const x of [-.115, .115]) for (const z of [-.068, .068]) add(slab(.036, .02, .036), BRASS, x, -.105, z);
  add(slab(.29, .125, .19, .012), LILAC, 0, -.035, 0);
  add(vault(.1, .3, .84), LILAC_DEEP, 0, .032, 0);
  add(slab(.312, .014, .212, .004), BRASS, 0, .03, 0);
  for (const x of [-.1, .1]) add(vault(.104, .016, .84), BRASS, x, .032, 0);
  for (const side of [-1, 1]) {
    add(slab(.16, .04, .01, .003), BRASS, 0, -.006, side * .097);
    add(slab(.132, .016, .008, .002), INK, 0, -.006, side * .1);
    add(slab(.07, .048, .008, .002), PEARL, 0, -.058, side * .097);
    add(gem(.012, 1.3), GOLD, 0, -.058, side * .102);
  }
  // The little flag that says a letter is waiting.
  add(slab(.01, .09, .012, .002), BRASS, .158, .03, .04);
  add(slab(.01, .036, .05, .002), GOLD, .158, .062, .062);
  return finish(mesh(), "mailbox");
}

/** A planked attic door, .48 wide and .8 tall around its middle; both faces are finished. */
export function atticDoor(): THREE.Mesh {
  const { add, mesh } = batch();
  add(slab(.46, .78, .03, .003), INK, 0, 0, 0);
  for (let i = 0; i < 4; i++) add(slab(.093, .7, .046, .006), i % 2 ? DUSK : "#625D86", (i - 1.5) * .097, 0, 0);
  for (const x of [-.22, .22]) add(slab(.04, .8, .06, .006), DUSK_DEEP, x, 0, 0);
  for (const y of [-.375, .375]) add(slab(.4, .05, .06, .006), DUSK_DEEP, 0, y, 0);
  for (const y of [-.23, .22]) {
    add(slab(.3, .026, .058, .004), BRASS, -.075, y, 0);
    for (const x of [-.19, -.1, -.01]) for (const side of [-1, 1]) add(new THREE.SphereGeometry(.008, 8, 5), GOLD, x, y, side * .029);
  }
  for (const side of [-1, 1]) {
    add(new THREE.TorusGeometry(.055, .009, 7, 24), BRASS, 0, .02, side * .026);
    add(gem(.034, 1.25), GOLD, 0, .02, side * .012);
    add(lathe([[0, .03], [.013, .027], [.018, .016], [.012, .006], [.02, 0]], 14).rotateX(side * Math.PI / 2), BRASS, .155, -.03, side * .024);
  }
  return finish(mesh(), "attic-door");
}

/** The brass cage of a display case, .42 by .3 by .32 around its middle, and the panes it holds. */
export function displayCase(): THREE.Group {
  const { add, mesh } = batch(), group = new THREE.Group(), [w, h, d] = [.42, .3, .32], bar = .014;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    add(slab(bar, h, bar, .003), BRASS, x * (w - bar) / 2, 0, z * (d - bar) / 2);
    add(new THREE.SphereGeometry(.012, 10, 7), GOLD, x * (w - bar) / 2, h / 2 + .008, z * (d - bar) / 2);
  }
  for (const [y, tall] of [[-1, .022], [1, bar]] as const) {
    for (const z of [-1, 1]) add(slab(w, tall, bar, .003), BRASS, 0, y * (h - tall) / 2, z * (d - bar) / 2);
    for (const x of [-1, 1]) add(slab(bar, tall, d, .003), BRASS, x * (w - bar) / 2, y * (h - tall) / 2, 0);
  }
  const panes = new THREE.Mesh(new THREE.BoxGeometry(w - bar, h - bar, d - bar), new THREE.MeshStandardMaterial({ color: "#BDEBF5", transparent: true, opacity: .26, depthWrite: false }));
  panes.name = "panes";
  group.add(finish(mesh(), "cage"), panes); group.name = "display-case";
  return group;
}
