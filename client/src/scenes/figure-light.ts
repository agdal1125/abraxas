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
 * Four diagonal alpha taps pick out the lit and shaded contours, even in mirrored frames.
 */
export function lightFigureMaterial(material: THREE.MeshBasicMaterial, columns: number, rows: number, shell: THREE.IUniform<number>): void {
  if (patched.has(material)) return;
  patched.add(material);
  const previous = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${previous()}|figure-light`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce, uRimDir: FIGURE_LIGHT.rimDirection });
    shader.uniforms.uAtlasGrid = { value: new THREE.Vector2(columns, rows) };
    shader.uniforms.uShell = shell;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uTint; uniform vec3 uRim; uniform float uRimStrength; uniform vec3 uBounce; uniform vec2 uRimDir; uniform vec2 uAtlasGrid; uniform float uShell;")
      .replace("#include <map_pars_fragment>", `#include <map_pars_fragment>
        #ifdef USE_MAP
        float cardEdge(vec2 cell, vec2 offset) {
          vec2 inset = abs( cell - .5 + offset * uAtlasGrid );
          float alpha = texture2D( map, vMapUv + offset ).a;
          return max( step( .5, max( inset.x, inset.y ) ), 1. - smoothstep( .1, .93, alpha ) );
        }
        #endif`)
      // An atlas cell is about four times the card's height on screen, and default mip selection then blurs the painting
      // well below the crisp mesh edges around it; sampling one level finer keeps the face and markings as sharp as the set.
      .replace("#include <map_fragment>", "#ifdef USE_MAP\n  diffuseColor *= texture2D( map, vMapUv, -.75 );\n#endif")
      .replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
        #ifdef USE_MAP
        {
          vec2 cell = fract( vMapUv * uAtlasGrid );
          vec2 right = 2.25 * uRimDir.x * dFdx( vMapUv ), up = 2.25 * uRimDir.y * dFdy( vMapUv );
          float litEdge = max( cardEdge( cell, right + up ), cardEdge( cell, up - right ) );
          float darkEdge = max( cardEdge( cell, -right - up ), cardEdge( cell, right - up ) );
          float foot = 1. - smoothstep( 0., .24, cell.y );
          float pale = smoothstep( .14, .44, dot( diffuseColor.rgb, vec3(.21, .72, .07) ) );
          // Pick out the painted gold thread on the back of the hood. The hem catches a cool shadow.
          if ( uShell >= 0. ) {
            vec3 paint = diffuseColor.rgb;
            float gold = smoothstep(.0, .055, paint.r * .78 - paint.g) * smoothstep(.0, .04, paint.g * .78 - paint.b);
            float glint = max(0., cos(uShell - cell.x * 4. - cell.y * 3.));
            // Indigo lining and a four-point clasp follow the cloak through the five atlas rows.
            float cloak = smoothstep(.11, .2, cell.y) * (1. - smoothstep(.34, .46, cell.y));
            diffuseColor.rgb *= mix(vec3(.46, .46, .84), vec3(1.15, 1.1, 1.), smoothstep(.36, .78, cell.y));
            diffuseColor.rgb *= mix(vec3(1.), vec3(.29, .19, .69), cloak);
            vec2 pin = abs(cell - vec2(vMapUv.x > .8 ? .5 : .63, .295)) * vec2(7.8, 10.);
            float star = pin.x + pin.y + 5. * pin.x * pin.y;
            diffuseColor.rgb += vec3(1., .68, .23) * (1. - smoothstep(.62, 1.2, star));
            diffuseColor.rgb += vec3(1., .52, .12) * gold * (.35 + .85 * glint * glint);
          }
          diffuseColor.rgb *= uTint * (1. + .22 * (1. - pale));
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .72 + uBounce * .12, foot * .7 );
          // Cool ink on pale shells, reflected light on dark fur and bronze.
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3(.046, .029, .10), pale * max( .84 * darkEdge, .50 * litEdge ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, uRim, (1. - pale) * max(litEdge, .42 * darkEdge) * uRimStrength );
        }
        #endif`);
  };
  material.needsUpdate = true;
}
