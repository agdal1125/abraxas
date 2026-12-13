import * as THREE from "three";
import type { Sky } from "../core/constellation";

export type JourneyLight = {
  clockTime: THREE.IUniform<number>;
  view: THREE.IUniform<THREE.Vector2>;
  travellers: THREE.IUniform<THREE.Vector2>;
  path: THREE.IUniform<number>;
  reunion: THREE.IUniform<number>;
  horizon: THREE.IUniform<THREE.Texture | null>;
};

const layer = { transparent: true, depthWrite: false, toneMapped: false };
const dust = /* glsl */`
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float grains(vec2 p, float t) {
  vec2 cell=floor(p);
  float h=hash(cell);
  vec2 a=fract(p)-vec2(.15+.7*h,.15+.7*hash(cell-.57));
  return step(.76,h)*(.64+.35*sin(t*2.+163.*h))*(1.-smoothstep(0.,.14,length(a)));
}`;

/** A still distant island. The water, glints and reflection have their own geometry. */
export function afterglow(light: JourneyLight) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: light, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 image; void main(){ image=uv; gl_Position=vec4(position.xy,.999,1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 image;
      uniform sampler2D horizon;
      uniform vec2 view;
      uniform float clockTime;
      ${dust}
      void main(){
        float aspect=view.x/view.y;
        vec2 uv=(image-vec2(.42,.521))*vec2(clamp(aspect/2.196,.83,1.),min(1.,2.196/aspect))+vec2(.42,.45);
        vec3 col=texture2D(horizon,uv).rgb;
        if(textureSize(horizon,0).x<=1) {
          col=mix(vec3(.073,.064,.205),vec3(.65,.315,.43),exp(-8.*abs(uv.y-.45)));
        }
        float line=smoothstep(.45,.61,uv.y);
        vec2 p=vec2(image.x*aspect,image.y);
        col+=vec3(1.,.94,.91)*line*(.58*grains(p*28.,clockTime)+.39*grains(p*56.,clockTime*.6));
        float shine=length((uv-vec2(.173,.642))*vec2(2.196,1.));
        col+=vec3(.96,.56,.28)*(.75+.2*sin(2.*clockTime))*(.39*exp(-23.*shine)+.68*exp(-136.*shine));
        col*=1.-.35*smoothstep(.33,.68,length(image-.5));
        gl_FragColor=vec4(col,1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return mesh;
}

export function wake(light: JourneyLight) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.3), new THREE.ShaderMaterial({
    ...layer, uniforms: light,
    vertexShader: `varying vec2 ground;
      void main(){vec4 pos=modelMatrix*vec4(position,1.);ground=pos.xz;gl_Position=projectionMatrix*viewMatrix*pos;}`,
    fragmentShader: /* glsl */`
      varying vec2 ground;
      uniform vec2 travellers;
      uniform float clockTime, reunion;
      ${dust}
      float coast(float x){ return .804+.126*sin(x*1.64-.75); }
      float shade(float x,float size) {
        vec2 r=(ground-vec2(x,coast(x)))*vec2(1.,1.68)/size;
        return exp(-dot(r,r));
      }
      void main(){
        float x=ground.x, z=ground.y, t=clockTime;
        float centre=coast(x);
        float spread=abs(z-centre);
        float road=exp(-10.*spread*spread)*smoothstep(.25,.55,z);
        float nearFeet=exp(-1.6*max(0.,x-travellers.y));
        float ripple=sin(z*106.+t*1.45+sin(12.*x+sin(z*9.+t)*2.6));
        float spark=grains(ground*vec2(20.,26.),t) + grains(ground*vec2(42.,31.)-.47,t*.8);
        float rim=exp(-44.*abs(.27-spread));
        vec3 base=vec3(.91,.61,.47)*(.3+.14*ripple)+vec3(.29,.24,.61)*.44;
        float glints=spark*.93 + ripple*ripple*.055;
        vec3 col=base+vec3(1.,.83,.52)*glints;
        float alpha=(road*(.35+glints)+.22*rim)*nearFeet;
        float shadow=clamp(.95*shade(travellers.x,.224)+.89*shade(travellers.y,.193),0.,1.);
        // One ripple when the returning paws land, then a sweep up the stars.
        float age=reunion-.82;
        float d=length(ground-vec2(travellers.y,coast(travellers.y)));
        float ring=(1.-smoothstep(.0,.026,abs(d-.085-.65*age)))*
          smoothstep(0.,.18,age)*(1.-smoothstep(.2,1.12,age));
        col+=vec3(1.,.81,.49)*ring;
        alpha+=ring*.63;
        col=mix(col,vec3(.036,.021,.107),shadow);
        gl_FragColor=vec4(col,clamp(alpha+shadow,.0,1.));
      }`,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(1.6, -.002, 1.65);
  mesh.renderOrder = 2;
  return mesh;
}

/** One instanced layer for pads, toes, the child's steps and their expanding ripples. */
export function prints(light: JourneyLight, marks: number[]) {
  const quad = new THREE.PlaneGeometry(.82, .82);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("mark", new THREE.InstancedBufferAttribute(new Float32Array(marks), 4));
  geometry.instanceCount = marks.length / 4;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...layer, uniforms: light, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 mark;
      varying vec2 stepAt;
      varying float age, dog;
      uniform float path;
      void main() {
        age=path-mark.z; dog=mark.w;
        stepAt=vec2(position.x,-position.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(mark.x+stepAt.x,.003,mark.y+stepAt.y,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 stepAt;
      varying float age, dog;
      uniform float clockTime;
      float pad(vec2 p,vec2 size) {
        float r=length(p/size);
        return 1.-smoothstep(.75,1.+min(fwidth(r),.52),r);
      }
      void main(){
        if(age<0.) discard;
        vec2 p=stepAt;
        float paw=pad(p+vec2(.019,0.),vec2(.031,.049));
        paw+=pad(p-vec2(.045,0.),vec2(.017,.023));
        paw+=pad(vec2(p.x-.027,abs(p.y)-.051),vec2(.017,.021));
        float sole=pad(p,vec2(.071,.047))* .57;
        float r=length(p);
        float wave=1.-smoothstep(.0,.012,abs(r-.035-min(1.,age)*.335));
        float light=smoothstep(0.,.13,age)*(1.-smoothstep(1.35,4.46,age));
        float fire=mix(sole,paw,dog)+.38*exp(-27.*r);
        vec3 tint=mix(vec3(.48,.53,.83),vec3(1.,.74,.32),dog);
        gl_FragColor=vec4(tint*(fire+.36*wave*(1.-smoothstep(.04,1.,age))),
          light*(.84+.16*cos(2.1*clockTime+24.*stepAt.x)));
      }`,
  }));
  mesh.renderOrder = 3; mesh.frustumCulled = false;
  return mesh;
}

/** Keep the same vertices and edges as the shell and the private reading room. */
export function heavens(light: JourneyLight, sky: Sky) {
  const star = (i: number, reflection: number) => {
    const s = sky.stars[i]!;
    return [s.x, s.y, reflection];
  };
  const dots = new THREE.BufferGeometry(), threads = new THREE.BufferGeometry();
  dots.setAttribute("position", new THREE.Float32BufferAttribute([0, 1].flatMap(m => sky.stars.flatMap((_, i) => star(i, m))), 3));
  threads.setAttribute("position", new THREE.Float32BufferAttribute([0, 1].flatMap(m => sky.edges.flatMap(([a,b]) => [...star(a, m), ...star(b, m)])), 3));
  const vertex = /* glsl */`
    uniform float clockTime, path, reunion;
    uniform vec2 view;
    varying float strength;
    void main(){
      float reflected=position.z;
      float aspect=view.x/view.y;
      float twinkle=.86+.14*sin(clockTime*2.3+position.y*37.+position.x*32.);
      float show=smoothstep(.3,3.7,path+position.y*.71);
      twinkle+=.56*(1.-smoothstep(.0,.34,abs(reunion-1.54-position.y*.47)));
      float x=.43+.341*position.x/aspect;
      float y=.505+.341*position.y;
      strength=twinkle*(.5+.5*show);
      if(reflected>.5) {
        y=.06-y;
        strength*=smoothstep(.13,.36,-y);
        x+=.012*sin(y*48.+clockTime*2.4);
        strength*=.32;
      }
      gl_Position=vec4(x,y,.93,1.);
      gl_PointSize=clamp(view.y*.056*twinkle,8.,86.);
    }`;
  const points = new THREE.Points(dots, new THREE.ShaderMaterial({
    ...layer, blending: THREE.AdditiveBlending, uniforms: light,
    vertexShader: vertex,
    fragmentShader: `
      varying float strength;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float core=1.-smoothstep(.34,.59,p.x+p.y+23.*p.x*p.y);
        float bloom=.6*exp(-19.*dot(p,p))+.12*exp(-5.*dot(p,p));
        gl_FragColor=vec4(vec3(1.,.77,.41)*bloom+vec3(1.,.94,.78)*core,strength);
      }`,
  }));
  const lines = new THREE.LineSegments(threads, new THREE.ShaderMaterial({
    ...layer, blending: THREE.AdditiveBlending, uniforms: light,
    vertexShader: vertex,
    fragmentShader: `varying float strength;
      void main(){gl_FragColor=vec4(1.,.78,.62,.5*strength);}`,
  }));
  points.frustumCulled = false; lines.frustumCulled = false;
  return [lines, points] as const;
}
