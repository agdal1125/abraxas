import * as THREE from "three";

/** Placed props that cast no shadow: flower clusters, grass, pebbles, and mushrooms. */
export const GROUND_COVER = /^(flower-cluster-|grass-|mushroom$|pebbles$)/;

type Part = { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[]; spheres: THREE.Sphere[]; drawn: Int32Array; mesh?: THREE.InstancedMesh };

/**
 * Hundreds of small placed props drawn as one instanced mesh per model part instead of one draw call each.
 * Each frame keeps only the instances whose bounds meet the view, the same test three runs per object, so the same
 * pieces are drawn with the same matrices. The placed objects stay out of the scene; callers keep them for hit boxes.
 */
export class GroundCover {
  private readonly parts = new Map<string, Part>();
  private readonly frustum = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();

  constructor(private readonly scene: THREE.Scene) {}

  /** `object` must already hold its final world matrices; it is not added to the scene. */
  add(object: THREE.Object3D): void {
    object.traverse(child => {
      if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) return;
      const geometry = child.geometry as THREE.BufferGeometry, material = child.material as THREE.Material;
      const key = `${geometry.uuid}/${material.uuid}`;
      const part = this.parts.get(key) ?? { geometry, material, matrices: [], spheres: [], drawn: new Int32Array(0) };
      this.parts.set(key, part);
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      part.matrices.push(child.matrixWorld.clone());
      part.spheres.push(geometry.boundingSphere!.clone().applyMatrix4(child.matrixWorld));
    });
  }

  /** Creates the instanced meshes with every instance drawn, so a first compile sees them all. */
  build(): void {
    for (const part of this.parts.values()) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, part.matrices.length);
      mesh.name = "ground-cover"; mesh.castShadow = false; mesh.receiveShadow = false;
      // update() culls each instance against the view; the mesh-wide sphere would span the whole village.
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
      part.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      part.drawn = Int32Array.from(part.matrices, (_, i) => i);
      part.mesh = mesh;
      this.scene.add(mesh);
    }
  }

  update(camera: THREE.Camera): void {
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, matrices, spheres, drawn } of this.parts.values()) {
      if (!mesh) continue;
      const array = mesh.instanceMatrix.array as Float32Array, before = mesh.count;
      let n = 0;
      for (let i = 0; i < spheres.length; i++) {
        if (!this.frustum.intersectsSphere(spheres[i]!)) continue;
        if (n >= before || drawn[n] !== i) { drawn[n] = i; matrices[i]!.toArray(array, n * 16); mesh.instanceMatrix.needsUpdate = true; }
        n++;
      }
      mesh.count = n; mesh.visible = n > 0;
    }
  }

  /** Development hook: instances drawn and held, summed over parts. */
  get debug(): { parts: number; drawn: number; total: number } {
    const parts = [...this.parts.values()];
    return { parts: parts.length, drawn: parts.reduce((sum, part) => sum + (part.mesh?.count ?? 0), 0), total: parts.reduce((sum, part) => sum + part.matrices.length, 0) };
  }
}
