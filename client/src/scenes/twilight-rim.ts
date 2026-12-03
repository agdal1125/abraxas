import * as THREE from "three";

const patched = new WeakSet<THREE.Material>();
// Nebula-core lilac from the canon palette: the dusk sky lights the edges of every figure facing away from the camera.
const RIM = new THREE.Color("#C9B8F5");

/**
 * Adds a soft lilac rim to a character material, so figures separate from the dark moss without an outline pass.
 * It is a few instructions in the material's own fragment shader: no extra draw, texture or render target.
 * Clones of one model share materials, so each material is patched once.
 */
export function twilightRim(material: THREE.Material): void {
  if (patched.has(material) || !(material instanceof THREE.MeshStandardMaterial)) return;
  patched.add(material);
  const previous = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${previous()}|twilight-rim`;
  material.onBeforeCompile = shader => {
    shader.uniforms.uRim = { value: RIM };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec3 toCamera = isOrthographic ? vec3( 0., 0., 1. ) : normalize( vViewPosition );
          float edge = 1. - saturate( dot( normal, toCamera ) );
          totalEmissiveRadiance += uRim * edge * edge * edge * .32;
        }`);
  };
  material.needsUpdate = true;
}
