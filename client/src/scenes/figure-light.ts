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

// Coordinates are in the original cell, so they follow mirrored UVs automatically.
// Each entry is two eyes and a pair of radii. Never paint a blink on a hidden eye.
type Eyes = readonly [number, number, number, number, number, number];
const EYES: Record<string, (Eyes | undefined)[]> = {
  player: [[.324,.574,.682,.574,.077,.052], [.143,.651,.388,.572,.059,.043], [.286,.633,-1,-1,.042,.042]],
  demi: [[.417,.41,.577,.411,.032,.034], [.24,.567,.336,.473,.025,.032], [.335,.514,-1,-1,.025,.031]],
  "demi-seated": [[.427,.541,.585,.541,.031,.034], [.294,.622,.398,.543,.026,.033], [.287,.564,-1,-1,.019,.031]],
  "char-a": [[.403,.543,.591,.543,.060,.039], [.184,.572,.316,.523,.053,.035], [.164,.542,-1,-1,.041,.035], undefined, undefined, [.251,.613,.376,.563,.051,.034]],
  "char-b": [[.403,.589,.599,.589,.035,.035], [.321,.660,.460,.595,.035,.032], [.323,.623,-1,-1,.026,.032], undefined, undefined, [.316,.678,.458,.606,.035,.035]],
  "char-c": [[.430,.605,.582,.605,.039,.028], [.375,.606,.500,.591,.034,.026], [.395,.585,-1,-1,.029,.026], undefined, undefined, [.376,.605,.502,.586,.038,.026]],
  "char-d": [[.388,.734,.612,.734,.051,.037], [.299,.755,.483,.726,.055,.036], [.281,.738,-1,-1,.039,.033], undefined, undefined, [.279,.785,.453,.738,.049,.034]],
  "resident-stage": [[.406,.636,.622,.637,.055,.047], [.300,.650,.453,.630,.047,.044], [.375,.637,-1,-1,.034,.045], undefined, undefined, [.348,.683,.507,.658,.045,.043]],
  "resident-tasting": [[.401,.605,.641,.605,.054,.041], [.285,.640,.469,.609,.046,.041], [.335,.616,-1,-1,.035,.041], undefined, undefined, [.295,.685,.465,.646,.052,.042]],
  "resident-books": [[.382,.572,.601,.575,.043,.035],[.256,.566,.407,.512,.04,.031],[.348,.582,-1,-1,.042,.032]],
  "resident-workshop": [[.401,.622,.606,.623,.034,.032],[.381,.655,-1,-1,.039,.029],[.354,.739,-1,-1,.031,.033]],
  "resident-merchant": [[.429,.478,.563,.48,.028,.026],[.385,.531,-1,-1,.029,.025],[.396,.515,-1,-1,.024,.021]],
  "resident-villager-a": [[.374,.271,.637,.272,.03,.024],[.257,.342,-1,-1,.026,.025],[.204,.376,-1,-1,.017,.029]],
  "resident-villager-b": [[.365,.431,.644,.431,.04,.026],[.198,.46,-1,-1,.035,.027],[.176,.485,-1,-1,.032,.03]],
  "resident-postman": [[.401,.636,.608,.636,.065,.068], [.253,.646,.446,.586,.057,.058], [.342,.573,-1,-1,.06,.06]],
};

// Fixed to something the illustration owns: a diadem, sprout, lens, or brass fitting.
// The last column belongs to its speaking pose. No gameplay state drives the light.
const JEWELS: Record<string, ([number, number] | undefined)[]> = {
  "char-a": [[.494,.649], [.240,.633], [.141,.656], [.440,.646], [.495,.637], [.319,.689]],
  "char-b": [[.502,.330], [.342,.361], [.271,.417], [.367,.524], [.402,.544], [.330,.472]],
  "char-c": [[.351,.639], [.334,.646], [.330,.626], [.634,.216], [.586,.208], [.354,.648]],
  "char-d": [[.107,.326], [.838,.254], [.804,.486], [.394,.378], [.526,.428], [.834,.563]],
  "resident-postman": [[.50,.34], [.40,.34], [.30,.33]],
  "resident-stage": [[.516,.341], [.38,.386], [.363,.413], undefined, undefined, [.403,.379]],
  "resident-tasting": [[.526,.404], [.310,.424], [.230,.426], undefined, undefined, [.266,.501]],
  "resident-books": [[.513,.346],[.323,.356],[.254,.398]],
  "resident-workshop": [[.616,.347],[.692,.628],[.773,.692]],
  "resident-fisher": [[.288,.088],[.174,.306],[.232,.257]],
  "resident-merchant": [[.783,.484],[.792,.343],[.749,.361]],
};

export class FaceLight {
  readonly jewel = { value: new THREE.Vector4() };
  readonly eyes = { value: new THREE.Vector4() };
  readonly lid = { value: new THREE.Vector4() };
  readonly core = { value: new THREE.Vector4() };

  /** A quiet pulse in the painted nebula. The glint warms only during the offering. */
  heart(view: number, pose: string | null, t: number, still: boolean): void {
    const pulse = still ? .55 : .5 + .5 * Math.sin(2.54 * t - .45);
    const core = this.core.value;
    if (pose === "offer") core.set(.5, .351, .67 + .55 * pulse, 1);
    else if (view === 0 || view === 1) core.set(view === 1 ? .248 : .5, pose === "sleep" || pose === "awake" ? .216 : .278, .09 + .32 * pulse, 0);
    else core.z = 0;
  }

  update(key: string, view: number, t: number, still: boolean, walking: boolean, closeEyes = 0): void {
    const point = JEWELS[key]?.[view];
    if (point) {
      const steady = key === "resident-tasting" || key === "char-b" || key === "resident-postman" || key === "resident-books" || key === "resident-fisher";
      const pulse = still ? .34 : Math.pow(.5 + .5 * Math.sin(t * (steady ? 2.38 : 1.7) + .63), steady ? 1 : 10);
      this.jewel.value.set(point[0], point[1], (steady ? .24 : .065) + pulse * .72, key === "char-c" || key === "resident-books" || key === "resident-fisher" ? 1 : 0);
    } else this.jewel.value.z = 0;
    const anchors = EYES[key]?.[view];
    if (!anchors || still || walking) { this.lid.value.set(0, 0, 0, 0); return; }
    const [ax, ay, bx, by, w, h] = anchors;
    this.eyes.value.set(ax, ay, bx, by);
    // Two short closures at uneven intervals. No timing information comes from dialogue choices.
    const phase = t % 9.7;
    const blink = 1 - THREE.MathUtils.smoothstep(Math.min(Math.abs(phase - 2.47), Math.abs(phase - 6.84)), .019, .115);
    this.lid.value.set(w, h, Math.max(blink, closeEyes), .10 + .34 * Math.pow(.5 + .5 * Math.cos(t * 2.54), 5));
  }
}

const patched = new WeakSet<THREE.Material>();

/**
 * Adds the chapter tint, rim and foot bounce to a card's MeshBasicMaterial inside its own fragment shader:
 * Four diagonal alpha taps pick out the lit and shaded contours, even in mirrored frames.
 */
export function lightFigureMaterial(material: THREE.MeshBasicMaterial, columns: number, rows: number, shell: THREE.IUniform<number>, face: FaceLight): void {
  if (patched.has(material)) return;
  patched.add(material);
  const previous = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${previous()}|figure-light`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTint: FIGURE_LIGHT.tint, uRim: FIGURE_LIGHT.rim, uRimStrength: FIGURE_LIGHT.rimStrength, uBounce: FIGURE_LIGHT.bounce, uRimDir: FIGURE_LIGHT.rimDirection });
    shader.uniforms.uAtlasGrid = { value: new THREE.Vector2(columns, rows) };
    shader.uniforms.uShell = shell;
    shader.uniforms.uEyes = face.eyes;
    shader.uniforms.uLid = face.lid;
    shader.uniforms.uCore = face.core;
    shader.uniforms.uJewel = face.jewel;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uTint; uniform vec3 uRim; uniform float uRimStrength; uniform vec3 uBounce; uniform vec2 uRimDir; uniform vec2 uAtlasGrid; uniform float uShell; uniform vec4 uEyes; uniform vec4 uLid; uniform vec4 uCore; uniform vec4 uJewel;")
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
          if (uLid.x > .0) {
            vec2 a = (cell - uEyes.xy) / uLid.xy, b = (cell - uEyes.zw) / uLid.xy;
            vec2 eye = dot(a,a) < dot(b,b) ? a : b;
            vec2 spark = eye - vec2(-.21,.23);
            diffuseColor.rgb += vec3(1.,.86,.67) * uLid.w * (1. - smoothstep(.04,.38,dot(spark,spark)));
            if (uLid.z > 0. && dot(eye,eye) < 1.7) {
              float curve = eye.y - .28 * eye.x * eye.x + .12;
              float edge = 1. - smoothstep(.94,1.27,length(eye));
              float closed = smoothstep(.95,1.18,abs(curve) + uLid.z * 1.18);
              vec2 over = vMapUv + vec2(0., (.0 - eye.y + 1.28) * uLid.y / uAtlasGrid.y);
              vec3 lid = textureLod( map, over, 1. ).rgb;
              lid = mix(vec3(.025,.012,.065), lid, smoothstep(.09,.36,abs(curve)));
              diffuseColor.rgb = mix(diffuseColor.rgb, lid, closed * edge * smoothstep(0., .36, uLid.z));
            }
          }
          if (uJewel.z > 0.) {
            vec2 p = abs(cell - uJewel.xy) * vec2(12.,15.);
            float star = 1. - smoothstep(.30, 1., p.x + p.y + 9. * p.x * p.y);
            float glow = exp(-1.4 * dot(p,p));
            vec3 ray = mix(vec3(1.,.61,.21),vec3(.45,.68,1.),uJewel.w);
            diffuseColor.rgb += ray * (star * 1.25 + glow * .40) * uJewel.z;
          }
          if (uCore.z > 0.) {
            vec2 heart = (cell-uCore.xy)*vec2(.73,1.);
            float glow = exp(-143.*dot(heart,heart));
            diffuseColor.rgb += mix(vec3(.55,.27,1.),vec3(1.,.56,.12),uCore.w)*glow*uCore.z;
          }
          // Pick out the painted gold thread on the back of the hood. The hem catches a cool shadow.
          if ( uShell >= 0. ) {
            vec3 paint = diffuseColor.rgb;
            float gold = smoothstep(.0, .055, paint.r * .78 - paint.g) * smoothstep(.0, .04, paint.g * .78 - paint.b);
            float glint = max(0., cos(uShell - cell.x * 4. - cell.y * 3.));
            // Scalloped silk, a stitched gold border and a small light at the cape pin.
            bool back = floor(vMapUv.x * uAtlasGrid.x) == 4.;
            float centre = back ? .50 : .61;
            float x = cell.x - centre;
            float hem = .154 + .51*x*x + .012*cos(x*41.);
            float collar = .453 + .26*x*x;
            float cloak = smoothstep(hem-.014,hem+.02,cell.y) * (1.-smoothstep(collar-.04,collar+.02,cell.y));
            float seam = 1. - smoothstep(.002,.013,abs(cell.y - hem));
            vec3 silk = vec3(.32,.22,.75) * (.51 + .45*smoothstep(hem,collar,cell.y) + .09*cos(x*22.));
            diffuseColor.rgb *= mix(vec3(.53,.49,.76), vec3(1.12,1.09,1.), smoothstep(.38,.74,cell.y));
            diffuseColor.rgb *= mix(vec3(1.), silk, cloak);
            vec2 pin = abs(cell - vec2(centre,.301)) * vec2(7.5,10.);
            float star = pin.x + pin.y + 5. * pin.x * pin.y;
            diffuseColor.rgb += vec3(1., .68, .23) * (1. - smoothstep(.55, 1.14, star));
            diffuseColor.rgb += vec3(1., .54, .15) * (gold * (.45 + .9 * glint * glint) + .53 * seam * pale);
          }
          // Soft sky fill preserves the painted highlights even under a passing cloud.
          diffuseColor.rgb *= mix(uTint, vec3(1.), .43) * (1.17 + .28 * (1. - pale));
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * .72 + uBounce * .12, foot * .7 );
          // Cool ink on pale shells, reflected light on dark fur and bronze.
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3(.046, .029, .10), pale * max( .72 * darkEdge, .36 * litEdge ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, uRim, (1. - pale) * max(litEdge, .42 * darkEdge) * uRimStrength );
        }
        #endif`);
  };
  material.needsUpdate = true;
}
