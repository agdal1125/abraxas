// Called only by the local trailer capture. The page keeps its own scene and dialogue DOM.
async ({width, height, ratio = 1, lines}) => {
  const {village: v, game: g} = window.__abraxas;
  const {PLAYER_STRIDE} = await import('/src/scenes/turn-figure.ts');
  const {surfaceAt} = await import('/src/scenes/footing.ts');
  const {sin, cos, PI} = Math;
  const r = v.renderer, cam = v.camera, aspect = width / height;
  const hero = v.playerCharacter.figure, puppy = v.demi.figure;
  const wardens = ['C','B','D','A'].map(id => v.actors.get(id));
  const wisp = v.characters.find(c => c.figure.key === 'resident-postman').figure;
  const vec = (...p) => new cam.position.constructor(...p);
  const ease = x => (x=Math.min(1,Math.max(0,x)), x*x*(3-2*x));
  cancelAnimationFrame(v.frame);
  v.setTitleView(false);
  g.state.lang = 'ko'; g.playerName = '별의 아이'; g.hubActive = false; g.clearNotice();
  g.setTextSize(true);
  g.setAutoAdvance(false);
  g.panel('', []);
  v.setStoryScene('hub');
  r.setPixelRatio(ratio);
  r.setSize(width,height);
  v.effects?.resize(false,ratio);
  v.nature.resize(false,1);
  v.lights.resize(3,aspect,ratio>1?2048:1024);
  r.shadowMap.autoUpdate = true;
  r.shadowMap.needsUpdate = true;
  const note = document.body.appendChild(document.createElement('div'));
  note.textContent = '게임 화면 재구성';
  note.style.cssText = 'position:fixed;top:4.8%;right:3.2%;color:white;font-size:15px;letter-spacing:.01em;font-weight:550;text-shadow:0 0 3px #15102d,0 1px 5px #15102d,0 1px 9px #15102d;pointer-events:none;z-index:10';
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = `
    .dialogue > * { animation:none!important; transition:none!important }
    .hud, .hud-menu, .move-hint, .world-notice { display:none!important }
    .dialogue > :is(.speaker-portrait,.panel) { margin-left:96px }
    .dialogue .speaker { min-width:5em; text-align:center }
  `;

  const scene = r.domElement;
  const film = document.createElement('canvas');
  const w = film.width = Math.round(width * devicePixelRatio);
  const h = film.height = Math.round(height * devicePixelRatio);
  const frame = film.getContext('2d', {alpha:false});
  frame.imageSmoothingQuality = 'high';
  film.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  scene.after(film);
  scene.style.opacity = '0';
  const mat = document.createElement('canvas');
  mat.width=w; mat.height=h;
  const sharp = mat.getContext('2d');
  sharp.imageSmoothingQuality = 'high';
  const band = sharp.createLinearGradient(0,0,0,h);
  for(const [t,c] of [[0,'#0000'],[.37,'#0000'],[.51,'#0008'],[.58,'#000'],[.67,'#000'],[.76,'#000a'],[.94,'#0000']])
    band.addColorStop(t,c);
  function lens() {
    // Retain the real cast shadows while defocusing the scenery behind the players.
    const layers = [];
    for(const rig of [v.player,v.demi.object,v.postman,...wardens.map(a=>a.object)]) {
      if(rig.visible)rig.traverse(o=>{if(o.isMesh)layers.push([o,o.layers.mask])});
    }
    r.shadowMap.autoUpdate = false;
    for(const [o] of layers)o.layers.set(18);
    r.setClearColor(0x282343,1);
    r.render(v.scene, cam);
    frame.save();
    frame.fillStyle='#27233b';frame.fillRect(0,0,w,h);
    frame.filter='blur('+w*.0048+'px)';
    frame.drawImage(scene,0,0,w,h);
    frame.restore();
    sharp.globalCompositeOperation='copy';
    sharp.drawImage(scene,0,0,w,h);
    sharp.globalCompositeOperation='destination-in';
    sharp.fillStyle=band;sharp.fillRect(0,0,w,h);
    frame.drawImage(mat,0,0);
    if (lamp.visible) {
      const hit = lamp.position.clone().add(vec(0, .825 * lamp.scale.y, 0)).project(cam);
      const x = (hit.x + 1) * w / 2, y = (1 - hit.y) * h / 2, radius = w * .068;
      const glow = frame.createRadialGradient(x,y,0,x,y,radius);
      glow.addColorStop(0, '#fff5c6ed');glow.addColorStop(.21,'#feca819c');glow.addColorStop(1,'#fa9b4200');
      frame.fillStyle=glow;
      frame.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
    cam.layers.set(18);
    r.setClearColor(0,0);
    r.render(v.scene,cam);
    frame.drawImage(scene,0,0,w,h);
    for(const [o,mask] of layers)o.layers.mask=mask;
    cam.layers.set(0);
    r.shadowMap.autoUpdate=true;
  }

  function place(model, x, z, heading, time, pose, distance=0) {
    const rig = model.object.parent;
    rig.position.set(x, v.nature.heightAt(x,z), z);
    rig.rotation.y = model.facing = heading;
    model.play(pose);
    model.stride = PI * distance / model.stepLength;
    model.time = time-1/30;
    model.update(1/30);
    return rig;
  }

  function camera(aim, yaw, pitch, half, first) {
    const offset = vec(sin(yaw), Math.tan(pitch*PI/180), cos(yaw));
    cam.position.copy(aim).addScaledVector(offset,10);
    cam.lookAt(aim); cam.updateMatrixWorld();
    cam.left=-aspect*half; cam.right=-cam.left;
    // Keep the plaza roof on the camera side of the near plane.
    cam.near = cam.position.distanceTo(aim) - (last === 3 ? 1.19 : 3);
    cam.top=half; cam.bottom=-half; cam.updateProjectionMatrix();
    const pivot = aim.clone().addScaledVector(offset,-aim.y/offset.y);
    const present = [v.player,v.demi.object,v.postman,...wardens.map(a=>a.object)].filter(o=>o.visible).map(o=>o.position);
    if (first) {
      // Keep the clearing under the cast fixed throughout each take.
      if (last >= 0) {
        const ground = last === 4 ? [...present, v.demi.object.position.clone().add(vec(0,0,.34))] : present;
        v.nature.frameSubjects(ground);
      }
      for(const key of exclude){const prop=v.propObjects.get(key);if(prop)prop.visible=false;}
      lamp.visible = house.visible = last === -1;
      // The fence at the edge of the lantern close-up is in the same batch as the road stones.
      v.nature.stones.mesh.visible = last < 3;
    }
    v.blobs.update();
    function advance(dt) {
      v.lights.update(dt,pivot,3,3);
      v.sanctuary.update(dt);
      v.effects?.update(dt,aim,cam);
      v.lightFlower?.update(dt,cam,false);
      v.nature.update(dt,v.player.position,cam,present,false,v.demi.object.position);
    }
    if(first) for(let i=0;i<12;i++)advance(.072);
    advance(1/30);
    v.groundCover.update(cam);
    // The opening path crosses two pebble clusters. Keep the meadow and leave out the placed clusters.
    if (last < 0) for (const part of v.groundCover.parts.values()) part.mesh.visible = false;
    r.render(v.scene,cam);
    lens();
  }
  async function panel(line,id) {
    g.panel(line,[]);
    const picture = document.querySelector('.speaker-portrait img');
    if(!picture) throw Error('Missing speaker in '+line);
    await Promise.all([document.fonts.ready, picture.decode()]);
    v.player.visible = v.demi.object.visible = true;
    for(const a of v.actors.values()) {
      a.marker.visible = false;
      if(a.character) a.object.visible = a===wardens[id];
    }
    v.postman.visible = id===4;
  }

  const scenes = [
    [-10.7,-2.15,.25],
    [8.78,-3.09,1.37],
    [13.1,7.3,.90],
    [-4.88,.68,1.49],
    [4.62,7.72,.36],
  ];
  // Keep the signs, foreground post and moon bench out of the tracking shots.
  const exclude = [
    'signboard-library','signboard-entrance','prop-36','prop-40','prop-41','prop-6',
    'signboard-plaza','prop-54','prop-73','signboard-smithy',
  ];
  const bell = await v.place({asset:'prop-or-bell',x:13.1,z:7.3});
  const lamp = await v.place({asset:'streetlight',x:8.74,z:2.51,rot:.84,scale:.44});
  const house = v.propObjects.get('prop-52');
  v.freeze(house,false);
  house.position.set(6.8, v.nature.heightAt(6.8,2.23), 2.23);
  house.rotation.y = .70;
  house.scale.setScalar(.46);
  v.freeze(bell,false);
  bell.scale.multiplyScalar(.68);

  // Capture the unmodified game footfall through Web Audio on its own sample clock.
  const interval = .56, firstFoot = 9.04;
  async function footfalls() {
    const {sfx,setAmbience,readyAudio} = await import('/src/ui/sfx.ts');
    setAmbience(false);
    const original = window.AudioContext, random = Math.random;
    const ctx = new OfflineAudioContext(1,48000*4,48000);
    let offset = 0, seed = 72341;
    const voice = new Proxy(ctx, {get(node,key) {
      if(key==='state') return 'running';
      if(key==='currentTime') return offset;
      const prop=node[key];
      return typeof prop==='function' ? prop.bind(node) : prop;
    }});
    try {
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      window.AudioContext=class {constructor(){return voice}};
      window.dispatchEvent(new Event('pointerup'));
      if(readyAudio()!==voice)throw Error('Run the capture on a fresh, untouched title screen.');
      for(let i=0;firstFoot+i*interval<12;i++){
        offset=firstFoot+i*interval-9;
        sfx.step('moss');
      }
    } finally {
      window.AudioContext=original;
      Math.random=random;
    }
    const pcm = (await ctx.startRendering()).getChannelData(0);
    const bytes = new Uint8Array(pcm.buffer);
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(raw);
  }
  window.footfalls=footfalls;

  let last = -2;
  window.compose = async index => {
    const t = index/30;
    const id = t < 12 ? -1 : Math.min(4, Math.floor((t-12)/2.5));
    const night = id === 4;
    const first = id !== last;
    if (first) {
      await panel(lines[id+1],id);
      bell.visible = id===2;
      v.lights.setMood(night ? 'festival':'sanctum');
      v.setFestivalLights(night);
      last = id;
    }
    if (id === -1) {
      // Game audio fires once per full stride. Use the same distance for the model.
      const move = ease((t-8.75)/3.4);
      const a = .28, c = cos(a), s = sin(a);
      const distance = (t-firstFoot-interval)*PLAYER_STRIDE/interval;
      const d = distance-.592;
      const x = 8.325+s*d, z = 3.72+c*d;
      const p = place(hero,x+.33*c,z-.33*s,a,t-8,'walk',distance+2*PLAYER_STRIDE);
      // Walk slightly ahead to keep the ear and tail separate through the whole stride.
      const lead = .396;
      const dog = place(puppy,x-.33*c+s*lead,z+.33*s+c*lead,a,t-9,'walk',distance+.708);
      if (surfaceAt(p.position.x,p.position.z,v.footing()) !== 'moss') throw Error('Wrong surface at '+index);
      const y = (p.position.y+dog.position.y)/2;
      const yaw = a+1.073+.113*move;
      camera(vec(x-.154*cos(yaw),y+.126,z+.154*sin(yaw)),yaw,13+3*move,.52+.035*move,first);
    } else {
      const u = t-(12+id*2.5), q = ease(u/(night?4.65:2.5));
      const [x,z,a] = scenes[id], c=cos(a), s=sin(a);
      const cast = (model,across,depth,angle,at,pose) =>
        place(model,x+c*across+s*depth,z-s*across+c*depth,a+angle,at,pose);
      const speaker = night ? wisp : wardens[id].character.figure;
      const lift = sin(PI*q);
      const duo = id===0 || id===3;
      v.player.visible = duo || night;
      v.demi.object.visible = night;
      const offset = night ? .135 : .20;
      hero.tilt = (.024+.013*id)*sin(PI*(q-.15));
      cast(hero,offset,.018,night ? -.553+.31*q:-.682+.12*lift,u+3.43,'idle');
      cast(puppy,.592,.075,-1.16+.29*lift,u+2.42,'sit');
      puppy.setSeat(1);
      const turn = [.586+.041*lift,.41-.27*q,1.11-.566*ease((u-.27)/1.6),.31+.648*q,.98+.15*q][id];
      speaker.tilt = [.042,-.048,-.022,.033,.016][id]*lift;
      if(id===1) speaker.seedPose = q<.29 ? 'peek':'show';
      cast(speaker,-.56,.018,turn,u+[.36,4.48,3.62,.16,1.71][id],'talk');
      if (id===2) {
        bell.position.set(x-c*.073+s*.222,v.nature.heightAt(x,z),z+s*.073+c*.222);
        bell.rotation.y = a-.11;
      }
      if(night) speaker.mesh.position.y+=.052;
      // Match the screen position and scale of the two faces on the title cut.
      const ending = night ? ease((t-25.09)/1.49) : 0;
      const center = night ? .04-.151*ending : duo ? -.18 : id === 2 ? -.455 : -.56;
      const high = [.228,.205,.183,.293,.142+.144*ending][id];
      const framing = [.645-.041*q,.54+.027*q,.566-.022*q,.720-.038*q,.749-.057*q-.101*ending][id];
      const arc = [.14-.065*q,-.172+.243*q,-.037+.211*q,.119-.075*q,.29-.402*q][id];
      const pitch = [21-3*q,16+5*q,18-5*q,21+3*q,24-7*q][id];
      const aim = vec(x+c*center,high,z-s*center);
      camera(aim,a+arc,pitch,framing,first);
    }
    g.overlay.style.opacity = String(id<0 ? ease((t-9.12)/.20) : night ? 1-ease((t-26)/.40) : 1);
    const paragraph = document.querySelector('.dialogue .panel p');
    if (!paragraph || paragraph.scrollHeight > paragraph.clientHeight + 1)
      throw Error('Dialogue clipped at ' + index);
    return document.body.innerText.split('\n').filter(Boolean).slice(0,4);
  };
  return [innerWidth,innerHeight,r.domElement.width,r.domElement.height];
}
