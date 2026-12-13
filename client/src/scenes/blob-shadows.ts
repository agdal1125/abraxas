import * as THREE from "three";
import { CARD_NARROW, type SpriteFigure } from "./sprite-figure";
import { SOLES, type Soles } from "./sole-points";
import { FIGURE_LIGHT } from "./figure-light";

const LOCAL = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, .012, 0);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const matrix = new THREE.Matrix4(), stamp = new THREE.Matrix4();
// Above the brass inlay at the centre of the court.
const GROUND = .026;
const PITCH = Math.tan(Math.acos(CARD_NARROW));
const sole = new THREE.Vector3(), row = new THREE.Vector3(), corner = new THREE.Vector3(), scale = new THREE.Vector3();

/** Draws the dark contact pool and, around it, a faint halo of the chapter's ground bounce light. */
function paint(canvas: HTMLCanvasElement, bounce: THREE.Color): void {
  canvas.width = canvas.height = 64; const ctx = canvas.getContext("2d")!;
  const halo = ctx.createRadialGradient(32, 32, 10, 32, 32, 32), hex = bounce.getHexString(), rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(",");
  halo.addColorStop(0, `rgba(${rgb},0)`); halo.addColorStop(.62, `rgba(${rgb},.033)`); halo.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = halo; ctx.fillRect(0, 0, 64, 64);
  // Radius 28 of 32 anchors the dark contact pool under feet across both pale star-sand paths and dark moss.
  const pool = ctx.createRadialGradient(32, 32, 1, 32, 32, 28);
  pool.addColorStop(0, "rgba(38,25,61,.71)"); pool.addColorStop(.42, "rgba(38,25,61,.395)");
  pool.addColorStop(.74, "rgba(38,25,61,.11)"); pool.addColorStop(1, "rgba(38,25,61,0)");
  ctx.fillStyle = pool; ctx.fillRect(0, 0, 64, 64);
}

/**
 * The soft dark disc under every character, drawn as one instanced mesh with one texture instead of a mesh per character.
 * Each disc follows its owner's world matrix and hides with it.
 */
export class BlobShadows {
  private batch: THREE.InstancedMesh;
  get mesh(): THREE.InstancedMesh { return this.batch; }
  private owners: { owner: THREE.Object3D; local: THREE.Matrix4; figure?: SpriteFigure; sheet?: Soles }[] = [];
  private reserved = 0;
  private canvas = document.createElement("canvas");
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private painted = "";

  constructor(scene: THREE.Object3D, capacity = 40, bounce = FIGURE_LIGHT.bounce.value) {
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.setBounce(bounce);
    this.batch = this.build(capacity);
    scene.add(this.mesh);
  }

  private build(capacity: number, old?: THREE.InstancedMesh): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(old?.geometry ?? new THREE.PlaneGeometry(.7, .7), old?.material ?? new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }), capacity);
    mesh.name = "blob-shadows"; mesh.count = 0;
    // The discs lie on the ground under everything else that is see-through, as they did when each was its own mesh.
    mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  /** Retints the halo for a new chapter by redrawing the one shared 64 px texture. The draw count does not change. */
  setBounce(bounce: THREE.Color): void {
    const key = bounce.getHexString(); if (key === this.painted) return;
    this.painted = key; paint(this.canvas, bounce);
    this.texture.needsUpdate = true;
  }

  add(owner: THREE.Object3D, size = 1, figure?: SpriteFigure): void {
    const sheet = figure && SOLES[figure.key];
    const extra = sheet ? Math.max(...sheet.rows.flat().map(points => points.length / 2)) : 0;
    this.reserved += 1 + extra;
    const capacity = this.mesh.instanceMatrix.count;
    if (this.reserved > capacity) {
      const parent = this.mesh.parent!, grown = this.build(Math.max(this.reserved, capacity * 2), this.batch);
      parent.remove(this.mesh); this.mesh.dispose(); parent.add(grown);
      this.batch = grown;
    }
    const local = size === 1 ? LOCAL : LOCAL.clone().scale(new THREE.Vector3(size, size, 1));
    this.owners.push({ owner, local, figure, sheet }); this.mesh.count = this.owners.length;
  }

  /** Project a painted sole onto the ground. Follow the leg in x/z, but
   * leave the shadow on the ground when the leg, or the whole body, lifts. */
  private contacts(figure: SpriteFigure, sheet: Soles, index: number): number {
    const points = sheet.rows[figure.atlasRow]![figure.atlasColumn]!;
    const { object, mesh } = figure, { geometry } = mesh;
    const { widthSegments: n, height } = geometry.parameters, p = geometry.getAttribute("position");
    object.updateWorldMatrix(false, false);
    const sin = Math.sin(mesh.rotation.z), cos = Math.cos(mesh.rotation.z);
    for (let i = 0; i < points.length; i += 2) {
      const u = points[i]! / sheet.width, v = points[i + 1]! / sheet.height;
      const x = (figure.flipped ? 1 - u : u) * n, y = (1 - v) * n;
      // Sample the same posed grid as the shadow caster, including a hoof
      // reaching forward. The lower edge of all six cards has zero relief.
      const ix = Math.floor(x), iy = Math.floor(y), k = iy * (n + 1) + ix;
      sole.fromBufferAttribute(p, k).lerp(corner.fromBufferAttribute(p, k + 1), x - ix);
      row.fromBufferAttribute(p, k + n + 1).lerp(corner.fromBufferAttribute(p, k + n + 2), x - ix);
      sole.lerp(row, y - iy);
      const rest = figure.standingHeight - height * (1 - v);
      const lift = mesh.position.y + sole.y - rest;
      const size = sheet.size * (1 - THREE.MathUtils.smoothstep(lift, .008, .057));
      if (size < .01) continue;
      const across = sole.x * mesh.scale.x, up = rest * mesh.scale.y;
      const depth = sole.z + (GROUND + .002 - (across * sin + up * cos)) / PITCH;
      stamp.copy(LOCAL).scale(scale.set(size, .78 * size, 1)).setPosition(across * cos - up * sin, GROUND, depth);
      this.mesh.setMatrixAt(index++, matrix.multiplyMatrices(object.matrixWorld, stamp));
    }
    return index;
  }

  /** Movement is applied before the renderer refreshes world matrices. */
  update(): void {
    let next = this.owners.length;
    this.owners.forEach(({ owner, local, figure, sheet }, i) => {
      let shown = true;
      for (let node: THREE.Object3D | null = owner; node && shown; node = node.parent) shown = node.visible;
      if (shown) owner.updateWorldMatrix(true, false);
      this.mesh.setMatrixAt(i, shown ? matrix.multiplyMatrices(owner.matrixWorld, local) : HIDDEN);
      if (shown && sheet && figure?.object.visible && figure.mesh.visible) next = this.contacts(figure, sheet, next);
    });
    this.mesh.count = next;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
