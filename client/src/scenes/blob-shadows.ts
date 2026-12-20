import * as THREE from "three";
import { FIGURE_LIGHT } from "./figure-light";

const LOCAL = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, .012, 0);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const matrix = new THREE.Matrix4();

/** Draws the dark contact pool and, around it, a faint halo of the chapter's ground bounce light. */
function paint(canvas: HTMLCanvasElement, bounce: THREE.Color): void {
  canvas.width = canvas.height = 64; const ctx = canvas.getContext("2d")!;
  const halo = ctx.createRadialGradient(32, 32, 10, 32, 32, 32), hex = bounce.getHexString(), rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(",");
  halo.addColorStop(0, `rgba(${rgb},0)`); halo.addColorStop(.62, `rgba(${rgb},.10)`); halo.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = halo; ctx.fillRect(0, 0, 64, 64);
  // Radius 27 of 32 anchors the dark contact pool under feet across both pale star-sand paths and dark moss.
  const pool = ctx.createRadialGradient(32, 32, 3, 32, 32, 27);
  pool.addColorStop(0, "rgba(13,8,32,.82)");
  pool.addColorStop(.31, "rgba(17,11,38,.54)");
  pool.addColorStop(.66, "rgba(22,16,42,.14)");
  pool.addColorStop(1, "rgba(22,16,42,0)");
  ctx.fillStyle = pool; ctx.fillRect(0, 0, 64, 64);
}

/**
 * The soft dark disc under every character, drawn as one instanced mesh with one texture instead of a mesh per character.
 * Each disc follows its owner's world matrix and hides with it.
 */
export class BlobShadows {
  readonly mesh: THREE.InstancedMesh;
  private owners: { owner: THREE.Object3D; local: THREE.Matrix4 }[] = [];
  private readonly texture = new THREE.CanvasTexture(document.createElement("canvas"));
  private painted = "";

  constructor(scene: THREE.Object3D, capacity = 16, bounce = FIGURE_LIGHT.bounce.value) {
    // The canvas uses CSS colours. Reading them as linear RGB brightens the moss beneath the feet.
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.setBounce(bounce);
    this.mesh = this.build(capacity);
    scene.add(this.mesh);
  }

  private build(capacity: number): THREE.InstancedMesh {
    const old = this.mesh as THREE.InstancedMesh | undefined;
    const material = old?.material ?? new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.InstancedMesh(old?.geometry ?? new THREE.PlaneGeometry(.7, .7), material, capacity);
    mesh.name = "blob-shadows"; mesh.count = 0;
    // The discs lie on the ground under everything else that is see-through, as they did when each was its own mesh.
    mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  /** Retints the halo for a new chapter by redrawing the one shared 64 px texture. The draw count does not change. */
  setBounce(bounce: THREE.Color): void {
    const key = bounce.getHexString(); if (key === this.painted) return;
    this.painted = key; paint(this.texture.image, bounce);
    this.texture.needsUpdate = true;
  }

  add(owner: THREE.Object3D, width = 1, length = width): void {
    if (this.owners.length === this.mesh.instanceMatrix.count) {
      const parent = this.mesh.parent!, grown = this.build(this.owners.length * 2);
      parent.remove(this.mesh); this.mesh.dispose(); parent.add(grown);
      (this as { mesh: THREE.InstancedMesh }).mesh = grown;
    }
    const local = width === 1 && length === 1 ? LOCAL : LOCAL.clone().scale(new THREE.Vector3(width, length, 1));
    this.owners.push({ owner, local }); this.mesh.count = this.owners.length;
  }

  /** Movement is applied before the renderer refreshes world matrices. */
  update(): void {
    this.owners.forEach(({ owner, local }, i) => {
      let shown = true;
      for (let node: THREE.Object3D | null = owner; node && shown; node = node.parent) shown = node.visible;
      if (shown) owner.updateWorldMatrix(true, false);
      this.mesh.setMatrixAt(i, shown ? matrix.multiplyMatrices(owner.matrixWorld, local) : HIDDEN);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
