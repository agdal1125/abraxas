import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { SURFACE_GRAIN } from "./surface-grain";

type Load = (key: string) => Promise<GLTF>;
export type MakeProp = (key: string) => THREE.Object3D;
const finish = new Map([
  ["prop-lumi-horn", 0], ["prop-or-bell", 1], ["prop-echo-book", 2], ["prop-moka-basket", 3],
  ["prop-lumi-score", 4], ["prop-lumi-notice", 4], ["prop-lumi-material", 5],
  ["prop-or-bucket-empty", 6], ["prop-or-bucket-sand", 7], ["prop-lumi-field", 8]
]);

// Share a single program. Fine grain fades with distance, leaving broad bands of light at walking scale.
const inlay = /* glsl */ `
  vec3 p = vCraftPoint.xyz, ink = diffuseColor.rgb;
  vec2 q = p.xy + vec2(.51, -.79) * p.z;
  float fine = 1. - smoothstep(.001, .007, length(fwidth(p)));
  float fleck = fibres(q * 184.) * fine;
  float cloud = fibres(q * 27.) + .41 * fleck;
  vec3 viewDir = normalize(vViewPosition);
  float edge = 1. - max(0., dot(normal, viewDir));
  vec3 sheen = reflect(-viewDir, normal);
  float light = pow(max(0., dot(sheen, vec3(-.42, .73, .538))), 19.);
  float strip = smoothstep(.12, .95, dot(sheen, vec3(-.67, .31, .67)));
  float gilding = smoothstep(.25, .39, ink.r - ink.b) * smoothstep(.083, .23, ink.g - ink.b);
  vec3 finishLight = ink * (.44 + .36 * edge * edge);
  if (uCraft == 1) {
    // Repeated cuts in a quartz skirt. A second reflected facet sits behind the outer face.
    float slice = atan(p.z, p.x + 1.e-6) * 1.909859;
    float cut = abs(fract(slice + .5) - .5);
    float veil = .5 + .5 * cos(31. * q.x - 48. * p.y + 3. * sheen.x + cloud);
    float etch = (1. - smoothstep(.012, .071, cut)) * fine;
    float quartz = smoothstep(.036, .053, p.y) * (1. - smoothstep(.173, .199, p.y));
    quartz *= 1. - max(gilding, smoothstep(.59, .67, min(ink.r, ink.g)));
    outgoingLight *= 1. - quartz * (.37 + .23 * veil) - .29 * smoothstep(.158, .212, p.y);
    finishLight += quartz * (vec3(.055, .19, .25) * (1. - veil) + vec3(.37, .76, .86) * (.38 * strip + .52 * etch + .25 * edge));
  } else if (uCraft == 2) {
    // A cloudy stone grain, crossed by fine mineral veins under the constellation.
    light *= .24;
    float vein = abs(sin(33. * q.x + 69. * q.y + 1.96 * cloud));
    finishLight += (1. - gilding) * vec3(.079, .091, .16) *
      (.32 + .59 * cloud + .47 * (1. - smoothstep(.014, .087, vein)) * fine + .86 * smoothstep(.36, .49, fleck));
  } else if (uCraft == 3) {
    // The seed glow ends inside the arch and above the dark inset floor.
    float amber = 1. - step(0., p.x);
    vec2 section = vec2(p.x, (p.y - .202) * .945);
    float seed = smoothstep(.2103, .213, p.y) * (1. - smoothstep(.148, .155, length(section)));
    seed *= (1. - smoothstep(.072, .078, abs(p.z))) * (1. - smoothstep(.293 + .022 * amber, .301 + .022 * amber, p.y));
    gilding *= 1. - seed;
    vec3 glow = mix(vec3(1.38, .15, .002), vec3(.38, .16, .91), step(0., p.x));
    float ribs = .5 + .5 * cos(235. * p.x + 24. * p.y + 1.6 * cloud);
    float wicker = smoothstep(.038, .052, p.y) * (1. - smoothstep(.158, .178, p.y));
    vec2 weave = cos(vec2(188. * (p.x + p.z), 220. * p.y));
    float strand = cos(440. * p.y + 1.7 * weave.x * weave.y);
    finishLight += wicker * fine * vec3(.044, .028, .055) * (.57 + .69 * strand + .35 * weave.x);
    outgoingLight *= 1. + .19 * strand * wicker * fine;
    finishLight += vec3(.26, .19, .32) * (strip * .17 + light + .19 * cloud);
    // A warm core survives blue sky fill under the cape.
    outgoingLight.gb *= 1. - amber * seed * vec2(.61, .85);
    float foot = smoothstep(.21, .254, p.y);
    float contact = length(vec2(abs(p.x) - .078, p.z * 1.13));
    float shade = (1. - smoothstep(.051, .084, contact)) * (1. - smoothstep(.212, .224, p.y)) * smoothstep(.188, .206, p.y);
    outgoingLight *= 1. - .7 * shade - .15 * seed * (1. - foot);
    finishLight *= 1. - .8 * shade;
    finishLight = mix(finishLight, glow * (.58 + .22 * ribs * fine + .38 * edge) * (.6 + .4 * foot), seed);
  } else if (uCraft >= 4) {
    // Mineral paper, thread and celadon keep their own surface scale.
    float textureLight = .19 * cloud + .16 * fleck;
    if (uCraft == 4) finishLight += vec3(.32, .24, .18) * smoothstep(.73, .86, ink.r);
    if (uCraft == 5) {
      float wraps = .5 + .5 * cos(298. * p.x + 28. * p.y + cloud);
      textureLight += .27 * fine * (wraps - .5);
      finishLight += vec3(.16, .26, .28) * smoothstep(.17, .39, ink.g - ink.r) * (.61 + edge);
    }
    if (uCraft == 8) {
      gilding = 0.;
      light *= .24;
      float scale = smoothstep(.1, .26, ink.r - ink.g);
      finishLight += vec3(.39, .105, .014) * scale * (.42 + .53 * strip + .32 * cloud);
    }
    if (uCraft == 6 || uCraft == 7) {
      float flutes = cos(atan(p.z, p.x + 1.e-6) * 18.);
      textureLight += .064 * flutes * (1. - smoothstep(.088, .15, p.y));
      if (uCraft == 6) {
        // Occlude the inner wall beneath the rim of the empty jar.
        float inner = smoothstep(.26, .277, p.y) * (1. - smoothstep(.056, .064, length(p.xz)));
        light *= 1. - inner;
        textureLight = mix(textureLight, -.94, inner);
        finishLight = mix(finishLight, vec3(.011, .008, .033), inner);
      } else {
        float sand = smoothstep(.281, .29, p.y) * (1. - smoothstep(.061, .07, length(p.xz)));
        float height = smoothstep(.292, .33, p.y);
        vec3 glint = mix(vec3(.31, .048, .73), vec3(.14, 1.37, 1.71), height);
        float grains = fibres((p.xz + .41 * p.y) * 210.) * fine;
        finishLight += glint * sand * (.82 + 1.05 * grains + .22 * edge);
        finishLight += vec3(1.48, .79, .27) * smoothstep(.24, .39, grains) * sand;
        light *= 1. - .86 * sand;
      }
    }
    outgoingLight *= 1. + textureLight;
    finishLight += vec3(.12, .19, .2) * (.16 * strip + .28 * edge + .55 * textureLight);
  } else {
    float rib = cos(257. * p.x - 87. * p.y + 14. * p.z + 2.4 * cloud);
    float crest = smoothstep(.112, .205, p.y);
    outgoingLight *= 1. - .37 * crest;
    finishLight *= (1. - .41 * crest) * (1. + .24 * rib * fine);
    finishLight += vec3(.16, .084, .072) * (.31 * strip + light);
    // Depth in the slanted aperture plane. No reflection from the deepest whorl.
    vec2 mouth = p.zy - vec2(.022, .073);
    float throat = p.x + .096 - dot(mouth, vec2(.51, .17));
    float depth = clamp(throat, 0., .09);
    float radius = length(mouth + vec2(.27, .13) * depth);
    float recess = smoothstep(-.004, .018, throat) * (1. - smoothstep(.066, .078, radius + .48 * depth))
                 * (1. - smoothstep(-.011, -.004, p.x));
    // Reject the outer shell, which overlaps the mouth in this projection.
    recess *= 1. - smoothstep(.001, .022, vCraftPoint.w);
    float inkDepth = smoothstep(.003, .064, throat);
    light *= 1. - recess;
    gilding *= 1. - recess;
    finishLight *= 1. - recess;
    vec3 interior = mix(vec3(.53, .096, .037), vec3(.054, .01, .027), inkDepth);
    interior += vec3(.24, .043, .012) * max(0., ink.r - ink.g) * (1. - .63 * inkDepth);
    outgoingLight = mix(outgoingLight, interior * (.76 + .32 * rib + .18 * cloud), recess);
  }
  float sky = smoothstep(.12, .97, dot(sheen, vec3(-.62, .58, .53)));
  float bounce = smoothstep(.36, .95, dot(sheen, vec3(.81, -.16, .56)));
  vec3 metal = vec3(.46, .19, .034) * (.73 + .17 * fleck + .76 * edge) +
    vec3(.87, .62, .26) * (.79 * sky + .43 * bounce + .11 * strip);
  if (uCraft == 2) metal *= 1.25;
  if (uCraft == 4) metal *= 1.41;
  outgoingLight *= 1. - .61 * gilding;
  outgoingLight += mix(finishLight, metal, gilding) + vec3(.8, .74, .63) * light;
`;

export async function loadErrandProps(keys: Iterable<string>, load: Load): Promise<MakeProp> {
  const models = new Map(await Promise.all(Array.from(keys, async key => {
    const model = clone((await load(key)).scene);
    model.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true; child.receiveShadow = true;
      const kind = finish.get(key);
      if (kind === undefined || !(child.material instanceof THREE.MeshStandardMaterial)) return;
      // Keep vertex-colour gilding visible in sleeve shadow without changing the village's cached material.
      // Both GLBs are normalised to 35 cm. Match their rims after the fill raises the bounding box.
      if (key === "prop-or-bucket-empty") child.scale.y *= .3175 / .385;
      if (key === "prop-or-bucket-sand") child.scale.y *= .36 / .385;
      const material = child.material.clone();
      material.roughness = .46;
      material.onBeforeCompile = shader => {
        shader.uniforms.uCraft = { value: kind };
        shader.vertexShader = "varying vec4 vCraftPoint;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>", "#include <begin_vertex>\nvCraftPoint = vec4(position, dot(normal.zy, position.zy - vec2(.022, .073)));"
        );
        shader.fragmentShader = "uniform int uCraft; varying vec4 vCraftPoint;\n" + shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${SURFACE_GRAIN}`)
          .replace("#include <opaque_fragment>", `${inlay}\n#include <opaque_fragment>`);
      };
      child.material = material;
    });
    return [key, model] as const;
  })));
  return key => {
    const model = models.get(key);
    if (!model) throw new Error(`Missing resident model: ${key}`);
    return clone(model);
  };
}
