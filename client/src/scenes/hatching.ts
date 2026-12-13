import * as THREE from "three";
import type { Vec2 } from "../core/world/types";

/** Thin, broken nacre petals open around the child's feet. The lower edge faces the camera. */
export function hatchlingShell(at: Vec2) {
  const xyz: number[] = [], rgb: number[] = [];
  const white = new THREE.Color("#fff0da"), gold = new THREE.Color("#f9bf6a");
  const blue = new THREE.Color("#7b68a2"), pink = new THREE.Color("#e5afba");
  const vertex = (a: number, r: number, y: number, c: THREE.Color) => {
    xyz.push(Math.sin(a) * r, y, Math.cos(a) * r);
    rgb.push(c.r, c.g, c.b);
  };
  for (let piece = 0; piece < 8; piece++) {
    const yaw = Math.PI / 4;
    const centre = piece * Math.PI / 4 + .19;
    const back = (1 - Math.cos(centre)) / 2;
    const avoidDog = piece === 1 || piece === 2 ? .65 : 1;
    const radius = (.34 + .084 * Math.sin(2.27 * piece) + .12 * back) * avoidDog;
    const raised = (.06 + .125 * back) * avoidDog;
    const arc = .302 + .033 * Math.sin(6 + piece);
    const point = (i: number, ring: number) => {
      const f = i / 8, side = Math.abs(f - .5) * 2;
      const a = yaw + centre + arc * (2 * f - 1);
      const chip = .022 * Math.sin(piece * 2.4 + i * 8.3);
      const t = [0, .31, .68, .963, 1][ring]!;
      const r = .135 * (1 - t) + (radius - side * .055 + chip) * t;
      const h = .012 + Math.pow(t, 2.7) * (raised * (1.13 - .46 * side) + chip);
      const iris = blue.clone().lerp(pink, .55 + .42 * Math.sin(4.7 * a));
      vertex(a, r, h, ring === 4 ? gold : iris.lerp(white, .14 + .77 * t));
    };
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
      point(i,j); point(i+1,j); point(i,j+1);
      point(i,j+1); point(i+1,j); point(i+1,j+1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false });
  const cradle = new THREE.Mesh(geometry, material);
  cradle.name = "broken-cradle"; cradle.visible = false;
  cradle.position.set(at.x, .006, at.z);
  return cradle;
}
