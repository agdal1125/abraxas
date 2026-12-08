import * as THREE from "three";

/**
 * Chapter light for the painted character cards. The cards are unlit (the painting is final), so the scene's sun cannot
 * reach them; instead each chapter mood writes a small look here and every card material reads it:
 * a colour-temperature cast, a thin rim on the edge facing away from the sun, and a bounce tint on the card's foot.
 * The look belongs to the chapter only. It never reads a choice, an answer, or the speaker, and it is the same for
 * every card, so no creature is lit more kindly than another.
 */
export type FigureLook = {
  /** Multiplier on the painted colours: a cast within about a quarter of white, never a repaint. */
  tint: string;
  rim: string;
  /** 0..1 mix of the rim colour into edge pixels. */
  rimStrength: number;
  /** Ground bounce: tints the foot of the card and the halo of the contact disc. */
  bounce: string;
};

export const FIGURE_LIGHT = {
  tint: { value: new THREE.Color(1, 1, 1) },
  rim: { value: new THREE.Color(1, 1, 1) },
  rimStrength: { value: 0 },
  bounce: { value: new THREE.Color(1, 1, 1) },
  /** Screen-space direction the rim comes from (unit, y up): the key sun is screen-left, so the back light is right and up. */
  rimDirection: { value: new THREE.Vector2(.75, .66).normalize() },
};

export function applyFigureLook(look: FigureLook): void {
  FIGURE_LIGHT.tint.value.set(look.tint); FIGURE_LIGHT.rim.value.set(look.rim);
  FIGURE_LIGHT.rimStrength.value = look.rimStrength; FIGURE_LIGHT.bounce.value.set(look.bounce);
}

const patched = new WeakSet<THREE.Material>();

/**
 * Adds the chapter tint, rim and foot bounce to a card's MeshBasicMaterial inside its own fragment shader:
 * one extra texture tap per pixel, no extra draw call, texture or render target.
 * The rim is found by asking whether the pixel a few screen pixels toward the back light is empty; derivatives of the
 * map coordinate turn that screen offset into texture space, so mirrored frames need no special case.
 */
export function lightFigureMaterial(material: THREE.MeshBasicMaterial): void {
  if (patched.has(material)) return;
  patched.add(material);
  const previous = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${previous()}|figure-light`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce, uRimDir: FIGURE_LIGHT.rimDirection });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uTint; uniform vec3 uRim; uniform float uRimStrength; uniform vec3 uBounce; uniform vec2 uRimDir;")
      // An atlas cell is about four times the card's height on screen, and default mip selection then blurs the painting
      // well below the crisp mesh edges around it; sampling one level finer keeps the face and markings as sharp as the set.
      .replace("#include <map_fragment>", "#ifdef USE_MAP\n  diffuseColor *= texture2D( map, vMapUv, -.75 );\n#endif")
      .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
        #ifdef USE_MAP
        {
          vec2 toLight = uRimDir.x * dFdx( vMapUv ) + uRimDir.y * dFdy( vMapUv );
          float beyond = texture2D( map, vMapUv + toLight * 1.4 ).a;
          float edge = 1. - smoothstep( .25, .6, beyond );
          // vMapUv.y runs 0 at the card's foot to 1 at its top, because the frames only split the width.
          float foot = 1. - smoothstep( 0., .24, vMapUv.y );
          diffuseColor.rgb *= uTint;
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .74 + uBounce * .2, foot * .7 );
          diffuseColor.rgb = mix( diffuseColor.rgb, uRim, edge * uRimStrength );
        }
        #endif`);
  };
  material.needsUpdate = true;
}
