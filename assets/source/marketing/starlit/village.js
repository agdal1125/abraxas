// Evaluated in the local development build on a fresh, fully loaded title screen.
async ({width, height, paws}) => {
  const {village: v, game} = window.__abraxas;
  const three = performance.getEntriesByType('resource').find(o => /\/three\.js\?/.test(o.name));
  const T = await import(three?.name || '/node_modules/.vite/deps/three.js');
  const {applyFigureLook} = await import('/src/scenes/figure-light.ts');
  const {PLAYER_STRIDE} = await import('/src/scenes/turn-figure.ts');
  const {sin, cos, PI} = Math, deg = PI / 180, aspect = width / height;
  const ease = x => (x = Math.min(1, Math.max(0, x)), x*x*(3-2*x));
  const vec = (...p) => new T.Vector3(...p);
  const r = v.renderer, cam = new T.PerspectiveCamera(30, aspect, .1, 80);
  const hero = v.playerCharacter.figure, demi = v.demi.figure;
  const guardians = ['A','B','C','D'].map(id => v.actors.get(id));
  const owl = v.characters.find(c => c.figure.key === 'resident-postman').figure;
  cancelAnimationFrame(v.frame);
  v.setTitleView(false);
  game.panel('', []);
  v.setStoryScene('hub');
  r.setPixelRatio(1);
  r.setSize(width, height, false);
  r.setClearColor(0x504579, 1);
  v.effects.resize(false, width/800);
  v.nature.resize(false, 1);
  v.lights.resize(2.2, aspect, 2048);
  r.shadowMap.autoUpdate = false;
  v.lights.cloudShade.visible = false;
  const clearView = ['signboard-library','signboard-entrance','prop-36','prop-40','prop-41','prop-6',
    'signboard-plaza','prop-54','prop-73','signboard-smithy','signboard-bakery','prop-396','prop-52','prop-55'];

  // Match the GLB's split UV seams to the welded vertices of the v8 animation.
  const steps = new Float32Array(await (await fetch(paws)).arrayBuffer());
  const stride = steps.length / 172;
  if (!stride || stride%3 || !steps.every(Number.isFinite)) throw Error('Invalid Demi motion');
  const coat = demi.mesh.geometry.clone(), points = coat.attributes.position;
  const offsets = Array.from({length:points.count}, (_,i) => {
    let error = Infinity, index;
    for (let j=0; j<stride; j+=3) {
      const d = (points.getX(i)-steps[j])**2+(points.getY(i)-steps[j+1])**2+(points.getZ(i)-steps[j+2])**2;
      if (d<error) {error=d; index=j;}
    }
    if (error>1e-7) throw Error('Demi mesh and motion differ at '+i);
    return index;
  });
  function poseDemi(frame) {
    demi.mesh.geometry = coat;
    demi.mesh.position.set(0,0,0);
    demi.mesh.rotation.set(0,0,0);
    demi.mesh.scale.setScalar(1);
    offsets.forEach((j,i) => {
      const k=j+stride*(frame<360 ? frame-284 : frame-548);
      points.setXYZ(i,steps[k],steps[k+1],steps[k+2]);
    });
    points.needsUpdate = true;
    coat.computeVertexNormals();
  }

  // Move on a circular aperture. An off-axis projection keeps the eyes at the same pixel.
  const samples = 48;
  const rgb = new T.FramebufferTexture(width,height);
  const sum = new T.WebGLRenderTarget(width,height, {type:T.HalfFloatType,depthBuffer:false});
  const pass = new T.Scene(), screen = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const quad = new T.Mesh(new T.PlaneGeometry(2,2));
  pass.add(quad);
  const vertexShader = 'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const collect = new T.ShaderMaterial({
    vertexShader, uniforms:{picture:{value:rgb},fraction:{value:1/samples}},
    transparent:true, blending:T.AdditiveBlending, toneMapped:false, depthTest:false, depthWrite:false,
    fragmentShader:'uniform sampler2D picture; uniform float fraction; varying vec2 st; void main(){vec3 c=texture2D(picture,st).rgb;gl_FragColor=vec4(c*c,fraction);}'
  });
  const resolve = new T.ShaderMaterial({
    vertexShader, uniforms:{picture:{value:sum.texture}}, toneMapped:false, depthTest:false, depthWrite:false,
    fragmentShader:`
      uniform sampler2D picture;
      varying vec2 st;
      void main(){
        vec3 c=sqrt(texture2D(picture,st).rgb);
        c*=vec3(1.045,1.015,1.012);
        c=mix(c,.87+.13*(1.-exp(-max(c-.87,0.)*7.4)),smoothstep(.87,1.,c));
        c*=1.-.56*dot(st-.5,st-.5);
        gl_FragColor=vec4(c,1.);
      }`
  });
  function expose(distance,half) {
    const eye = cam.position.clone();
    r.setRenderTarget(sum); r.setClearColor(0,0); r.clear();
    r.setClearColor(0x423867,1);
    quad.material = collect;
    r.shadowMap.needsUpdate = true;
    const focus = [.21,.22,.227,.108,.20,.11][last+1];
    const aperture = last===-1 || last===4 ? .045 : .061;
    const bias = distance/(distance-focus);
    for (let i=0; i<samples; i++) {
      const radius = aperture*half*Math.sqrt((i+.5)/samples);
      const x = radius*cos(i*2.39996), y = radius*sin(i*2.39996);
      cam.position.copy(eye).add(vec(x,y,0).applyQuaternion(cam.quaternion));
      cam.updateMatrixWorld();
      cam.projectionMatrix.elements[8] = -bias*x/(aspect*half);
      cam.projectionMatrix.elements[9] = -bias*y/half;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      r.setRenderTarget(null);
      r.render(v.scene,cam);
      r.copyFramebufferToTexture(rgb);
      r.setRenderTarget(sum);
      r.autoClear=false; r.render(pass,screen); r.autoClear=true;
    }
    quad.material=resolve;
    r.setRenderTarget(null);
    r.render(pass,screen);
  }

  function place(model, x, z, heading, time, pose, distance=0) {
    const rig = model.object.parent;
    rig.position.set(x,v.nature.heightAt(x,z),z);
    rig.rotation.y = model.facing = heading;
    model.play(pose);
    model.stride = PI * distance/model.stepLength;
    model.time = time-1/30;
    model.update(1/30);
    return rig.position;
  }

  // Rotate the shoulders into the close-up while leaving the planted feet in place.
  const turns = guardians.map(a => a.character.figure.model.geometry.clone());
  function glance(actor,angle) {
    const {geometry,height} = actor.model;
    const dest = actor.mesh.geometry = turns[last];
    const src = geometry.attributes.position, out = dest.attributes.position;
    for (let i=0; i<src.count; i++) {
      const a = angle*ease((src.getY(i)/height-.08)/.5);
      const x = src.getX(i), z = src.getZ(i);
      out.setX(i,cos(a)*x+sin(a)*z);
      out.setZ(i,-sin(a)*x+cos(a)*z);
    }
    out.needsUpdate=true;
    dest.computeVertexNormals();
  }

  // Reframe the game's two drifter layers around the cast, always behind the eyes.
  await v.effects.whenReady;
  const [petals, motes] = v.effects.particles;
  const lantern = new T.Sprite(new T.SpriteMaterial({
    map:v.effects.glow.material.map, color:0xffb749, depthWrite:false,
    transparent:true, blending:T.AdditiveBlending, toneMapped:false
  }));
  v.scene.add(lantern);
  function floaters(t, anchor, heading) {
    const night = last===4, c=cos(heading), s=sin(heading);
    const rise = ease(t/2.7);
    for (const points of [motes,petals]) {
      const gold = points === motes;
      points.visible = gold || night;
      if (!points.visible) continue;
      const {position,color} = points.geometry.attributes;
      points.material.size = height*(gold ? .048 : .026);
      points.material.opacity = gold ? night ? .96 : .68 : .69;
      for (let i=0; i<position.count; i++) {
        const phase = i*2.399+(gold?0:1);
        const spread = ((i*.618+.21)%1-.5)*2.85;
        const depth = -.26-(i%4)*.15;
        let u = spread + .1*sin(phase+t*1.23);
        let y = .06+.86*((i*.414+.28)%1)+.11*cos(phase+t*1.66);
        if (night) {
          y+=.45*rise;
          if (!gold) {
            u=-.64+(.22+rise)*spread+.09*cos(t*1.5+phase);
            y=.48+.1*((i%3)-1)+(.49+.092*i)*rise;
          }
        }
        position.setXYZ(i,anchor.x+c*u+s*depth,anchor.y+y,anchor.z-s*u+c*depth);
        const light = .15+.85*(.5+.5*sin(phase+.62+t*2.1))**2;
        color.setXYZ(i,light,light*.59,light*.19);
      }
      position.needsUpdate = color.needsUpdate = true;
    }
    lantern.visible = night;
    if (night) {
      lantern.position.copy(owl.mesh.localToWorld(vec(0,.27,.204)));
      lantern.scale.setScalar(.39+.066*sin(t*3.1));
      lantern.material.opacity = .54+.17*sin(t*3.1);
    }
  }

  function camera(aim, yaw, pitch, half, range, side, first) {
    const offset = vec(sin(yaw), Math.tan(pitch*deg), cos(yaw));
    aim.addScaledVector(vec(cos(yaw),0,-sin(yaw)), side);
    cam.position.copy(aim).addScaledVector(offset, range);
    cam.lookAt(aim);
    const distance = cam.position.distanceTo(aim);
    cam.fov = 2*Math.atan(half/distance)/deg;
    cam.near = distance-(last === -1 ? .726 : 1.18);
    // The game's flora streams against the visible width and height at the subject plane.
    Object.assign(cam, {top:half, bottom:-half, left:-half*aspect, right:half*aspect});
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const present = [v.player,v.demi.object,v.postman,...guardians.map(a => a.object)]
      .filter(o => o.visible).map(o => o.position);
    if (first) {
      v.nature.frameSubjects(present);
      for (const key of clearView) {
        const prop = v.propObjects.get(key);
        if (prop) prop.visible = false;
      }
    }
    v.blobs.update();
    function advance(dt) {
      v.lights.update(dt,aim,2.2,2.2);
      v.sanctuary.update(dt);
      v.lightFlower?.update(dt,cam,false);
      v.nature.update(dt,present[0],cam,present,false,present.at(-1));
    }
    if (first) for (let i=0; i<12; i++) advance(.072);
    advance(1/30);
    v.groundCover.update(cam);
    for (const part of v.groundCover.parts.values()) part.mesh.visible = false;
    expose(distance,half);
  }

  const sites = [
    [-.59,-.75,.58,.895], [8.96,-3.948,.82,.695], [-9.19,-.63,.26,.803], [11.34,7.18,.78,.776]
  ];
  let last;
  window.compose = index => {
    const id = Math.min(4, Math.max(-1,Math.floor((index-360)/66)));
    const first = last !== id;
    const night = id === 4;
    if (first) {
      last = id;
      v.lights.setMood(night ? 'festival' : 'sanctum');
      v.setFestivalLights(night);
      applyFigureLook({tint:'#FFF0E7',rim:'#FFDC98',rimStrength:.67,bounce:'#E6CEFF'});
      v.scene.fog = new T.Fog(night ? 0x302158 : 0x635993, 3.32, night ? 8 : 12);
      v.lights.sun.intensity = night ? 2.5 : 3.1;
      v.lights.sky.intensity = night ? .83 : 1.1;
      for (const actor of v.actors.values()) {
        actor.marker.visible = false;
        if (actor.character) actor.object.visible = actor === guardians[id];
      }
      v.player.visible = v.demi.object.visible = id === -1 || night;
      v.postman.visible = night;
      v.nature.stones.mesh.visible = false;
    }
    if (id === -1) {
      const t = (index-285)/30, q = t/2.5;
      const heading=.28, c=cos(heading), s=sin(heading);
      const travel=(t-.16)*PLAYER_STRIDE/.56;
      const x=7.32+s*(travel-.7), z=4.08+c*(travel-.7);
      const p=place(hero,x+.286*c,z-.286*s,heading-.04,t+1.56,'walk',travel+2*PLAYER_STRIDE);
      const dog=place(demi,x-.238*c+.11*s,z+.238*s+.11*c,heading,t+3.73,'walk',travel+.708);
      poseDemi(index);
      const aim = vec(x,.5*(p.y+dog.y)+.319,z);
      floaters(t,vec(7.32,0,4.08),heading);
      camera(aim,heading+.65-.54*q,16-4*q,.544-.034*q,2.22,.275-.015*q,first);
    } else if (!night) {
      const [x,z,a,h] = sites[id], side = id%2 ? -1 : 1;
      const t = (index-360-id*66)/30, q = t/2.2, arc = ease(q);
      const actor = guardians[id].character.figure;
      actor.tilt = side*.029*sin(PI*q);
      if (id===1) {
        if (first) actor.bow = .13;
        actor.seedPose = q < .29 ? 'peek' : 'show';
      }
      const p = place(actor,x,z,a+side*.445,t+[.65,4.47,3.57,.29][id],'idle');
      glance(actor, side*(.225-.45*ease((q-.13)*1.45)));
      const aim = p.clone().add(vec(0,h*.468,0));
      const half = h*(.682-.066*q);
      floaters(t,p,a);
      camera(aim,a+side*(.12-.226*arc),15-4*q,half,2.34,side*half*.70,first);
    } else {
      const t=(index-624)/30, q=t/3.2;
      const x=4.62, z=7.72, a=-.38, c=cos(a), s=sin(a);
      const cast = (model,u,w,angle,phase,pose) =>
        place(model,x+c*u+s*w,z-s*u+c*w,a+angle,t+phase,pose);
      hero.tilt = .058*sin(PI*q);
      const p=cast(hero,.09,.01,-.67-.13*ease(q),3.52,'idle');
      cast(demi,.58,.13,-1.13+.26*q,4.82,'sit');
      poseDemi(index);
      cast(owl,-.64,.014,1.02-.46*q,1.41,'talk');
      owl.mesh.position.y += .18+.13*q;
      const aim=vec(x,p.y+.535+.167*ease(q),z);
      floaters(t,vec(x,p.y,z),a);
      camera(aim,a+.15-.33*q,20-6*q,.714+.12*ease(q),2.76,0,first);
    }
    return r.domElement.toDataURL('image/png');
  };
  return [T.REVISION,r.domElement.width,r.domElement.height];
}
