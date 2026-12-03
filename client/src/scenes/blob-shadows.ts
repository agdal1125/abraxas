import * as THREE from "three";

const LOCAL = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, .012, 0);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const matrix = new THREE.Matrix4();

function texture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64; const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32); gradient.addColorStop(0, "rgba(26,20,48,.34)"); gradient.addColorStop(1, "rgba(26,20,48,0)");
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The soft dark disc under every character, drawn as one instanced mesh with one texture instead of a mesh per character.
 * Each disc follows its owner's world matrix and hides with it.
 */
export class BlobShadows {
  readonly mesh: THREE.InstancedMesh;
  private owners: THREE.Object3D[] = [];

  constructor(scene: THREE.Object3D, capacity = 16) {
    this.mesh = this.build(capacity);
    scene.add(this.mesh);
  }

  private build(capacity: number): THREE.InstancedMesh {
    const old = this.mesh as THREE.InstancedMesh | undefined;
    const mesh = new THREE.InstancedMesh(old?.geometry ?? new THREE.PlaneGeometry(.55, .55), old?.material ?? new THREE.MeshBasicMaterial({ map: texture(), transparent: true, depthWrite: false }), capacity);
    mesh.name = "blob-shadows"; mesh.count = 0;
    // The discs lie on the ground under everything else that is see-through, as they did when each was its own mesh.
    mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return mesh;
  }

  add(owner: THREE.Object3D): void {
    if (this.owners.length === this.mesh.instanceMatrix.count) {
      const parent = this.mesh.parent!, grown = this.build(this.owners.length * 2);
      parent.remove(this.mesh); this.mesh.dispose(); parent.add(grown);
      (this as { mesh: THREE.InstancedMesh }).mesh = grown;
    }
    this.owners.push(owner); this.mesh.count = this.owners.length;
  }

  /** Call after the owners' world matrices are current for this frame. */
  update(): void {
    this.owners.forEach((owner, i) => {
      let shown = true;
      for (let node: THREE.Object3D | null = owner; node && shown; node = node.parent) shown = node.visible;
      this.mesh.setMatrixAt(i, shown ? matrix.multiplyMatrices(owner.matrixWorld, LOCAL) : HIDDEN);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
