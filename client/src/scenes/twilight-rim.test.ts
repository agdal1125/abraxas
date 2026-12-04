import { expect, it } from "vitest";
import * as THREE from "three";
import { twilightRim } from "./twilight-rim";

it("patches a shared character material once and keys its program apart", () => {
  const material = new THREE.MeshStandardMaterial();
  twilightRim(material); const hook = material.onBeforeCompile; twilightRim(material);
  expect(material.onBeforeCompile).toBe(hook);
  expect(material.customProgramCacheKey()).toContain("twilight-rim");
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <common>\n#include <emissivemap_fragment>" } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  expect(shader.fragmentShader).toContain("totalEmissiveRadiance += uRim");
  expect(Object.keys(shader.uniforms)).toEqual(["uRim"]);
});

it("leaves non-standard materials alone", () => {
  const material = new THREE.MeshBasicMaterial(), before = material.onBeforeCompile;
  twilightRim(material);
  expect(material.onBeforeCompile).toBe(before);
});
