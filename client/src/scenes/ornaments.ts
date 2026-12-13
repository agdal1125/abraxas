import * as THREE from "three";

export const slate = "#464465", brass = "#d89b57", gold = "#ffe393", pearl = "#fff5d2";
export const face = Math.PI / 4;

// Bake the little painted shapes into one draw per moving part, with no material per colour.
export function batch() {
  const positions: number[] = [], colors: number[] = [], ends: number[] = [];
  function add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, yaw = 0) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.rotateY(yaw).translate(x, y, z);
    const p = geometry.getAttribute("position"), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      colors.push(c.r, c.g, c.b);
    }
    ends.push(positions.length / 3);
  }
  function mesh(lit = true) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    if (lit) geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, lit ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  }
  return { add, mesh, ends, count: () => positions.length / 3 };
}

export const gem = (r: number, h: number) => new THREE.OctahedronGeometry(r).scale(1, h, 1);
export const drum = (top: number, base: number, h: number) => new THREE.CylinderGeometry(top, base, h, 8);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, 24, arc);
