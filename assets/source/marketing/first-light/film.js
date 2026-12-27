// Rendered on the local game page, never loaded by the player.
async ({width = 1920, quality = .978, outroOnly = false}) => {
  const v = window.__abraxas.village;
  const { TurnFigure } = await import('/src/scenes/turn-figure.ts');
  const src = await (await fetch('/src/scenes/turn-figure.ts')).text();
  const T = await import(src.match(/from "([^"]+three\.js[^"]*)"/)[1]);
  const height = width * 9 / 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d', {alpha:false});
  c.imageSmoothingQuality = 'high';
  const logo = new Image();
  logo.src = '/src/ui/wordmark.svg';
  const font = "'Pretendard Variable', sans-serif";
  const text = '이름도 떠오르지 않아. 따라오라는 거야? …여긴 어디지? 경계의 성소 성좌의 마당 솔라 온기의 화로 포무 별자리 서고 셀렌 시간의 모루 토르스 네 마음이 향한 곳도 기억의 한 조각이란다. 나의 선택으로 그려 가는 우주는 어떤 모양일까?';
  await Promise.all([logo.decode(), ...[400,520,600,700].map(w => document.fonts.load(w + ' 52px ' + font, text))]);
  let seed = 517;
  const random = () => ((seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296);
  const {sin,cos,PI,exp} = Math;
  const ramp = (t,from,to) => T.MathUtils.smoothstep(t,from,to);
  const mix = T.MathUtils.lerp;
  const bell = (x,center,scale) => exp(-(((x-center)/scale)**2));
  const rad = T.MathUtils.degToRad;
  const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
  const aspect = 16/9;
  const r = v.renderer;
  cancelAnimationFrame(v.frame);
  v.setTitleView(false);
  v.setStoryScene('hub');
  v.setDemiMode('hidden');
  r.setPixelRatio(1);
  r.setSize(width,height,false);
  r.shadowMap.autoUpdate = true;

  const stage = new T.Scene(), cast = new T.Group();
  const eye = new T.PerspectiveCamera(31,aspect,.025,30);
  const mirror = new T.WebGLRenderTarget(width / 2,height / 2,{samples:2});
  stage.add(cast);
  const horizon = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    depthWrite:false,depthTest:false,toneMapped:false,
    uniforms:{
      clock:{value:0}, focal:{value:1}, angle:{value:0}, cameraXZ:{value:vec()}, turn:{value:0},
      reflection:{value:mirror.texture}, foot:{value:vec()}, paw:{value:vec()}, birth:{value:0}
    },
    vertexShader:`
      varying vec2 screen;
      void main(){
        screen=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader:`
      uniform float clock,focal,angle,turn,birth;
      uniform vec3 cameraXZ,foot,paw;
      uniform sampler2D reflection;
      varying vec2 screen;
      float hash(vec2 p){
        vec3 h=fract(p.xyx*.1031);
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float smoothNoise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
      }
      float mist(vec2 p){
        float a=.51,s=0.;
        for(int i=0;i<6;++i){
          s+=a*smoothNoise(p);
          p=mat2(1.61,-1.33,1.33,1.61)*p+vec2(12.4,3.72);
          a*=.515;
        }
        return s;
      }
      float glimmers(vec2 p,float cells,float size){
        vec2 u=p*cells;
        float h=hash(floor(u)+cells);
        float d=length(fract(u)-.5-.67*(vec2(hash(floor(u)),h)-.5));
        float r=size*(.24+.76*h);
        return (1.-smoothstep(.0,r+min(.15,fwidth(u.x)*.47),d))*pow(h,5.)*(.74+.26*sin(h*355.+clock*2.4));
      }
      vec3 sky(vec2 p){
        float x=p.x,y=abs(p.y);
        vec2 uv=vec2(x,y);
        vec2 w=vec2(x+.0029*clock,y);
        float cloud=mist(w*vec2(4.5,6.3)+2.3);
        float vein=mist(vec2(x*8.4,y*11.)+vec2(cloud*2.+3.,1.8));
        float belt=y-.167-.313*x+.082*sin(x*4.3)+.264*(cloud-.5);
        float stream=exp(-126.*belt*belt);
        vec3 color=mix(vec3(.265,.171,.39),vec3(.023,.04,.158),smoothstep(.0,.264,y));
        color+=vec3(.047,.038,.139)*cloud;
        color+=mix(vec3(.152,.106,.447),vec3(.458,.203,.368),.5+.5*sin(7.*x))*stream*pow(vein,1.58);
        color+=vec3(.573,.351,.46)*stream*pow(max(.0,vein-.255),2.3);
        color+=vec3(.387,.239,.146)*exp(-abs(y)*29.)*(.53+.47*sin(x*6.+1.));
        color+=vec3(.352,.241,.152)*pow(max(.0,1.-y*49.),3.5);
        float stars=glimmers(uv,54.,.072)+glimmers(uv,126.,.099)*.69+glimmers(uv,292.,.12)*stream*.53;
        color+=vec3(1.,.913,.754)*stars;
        return color;
      }
      void main(){
        vec2 uv=(2.*screen-1.)*vec2(1.7777778,1.)*focal;
        vec3 ray=normalize(vec3(uv.x,uv.y*cos(angle)-sin(angle),-cos(angle)-uv.y*sin(angle)));
        vec2 dir=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*ray.xz;
        vec2 sphere=vec2(atan(dir.x,-dir.y),asin(ray.y));
        vec3 color=sky(sphere);
        if(ray.y<0.){
          float farZ=cameraXZ.y/max(.0001,-ray.y);
          vec2 p=cameraXZ.xz+dir*farZ;
          float distance=length(p-foot.xz);
          float puppy=length(p-paw.xz);
          float field=smoothstep(.002,.095,-ray.y);
          float n=smoothNoise(p*vec2(6.,56.)+vec2(-.8,.3)*clock)-.5;
          float n2=smoothNoise(p*vec2(16.,116.)+vec2(.24,.27)*clock)-.5;
          float rings=sin(distance*38.-clock*5.2)*exp(-1.7*distance)+sin(puppy*47.-clock*6.5)*exp(-2.58*puppy);
          float shift=(.018*n+.008*n2+.0038*rings)*field;
          vec2 reflected=clamp(screen+vec2(.4*shift,shift),vec2(.002),vec2(.998));
          vec4 glass=texture2D(reflection,reflected);
          color*=mix(vec3(.817,.877,1.02),vec3(.135,.169,.43),smoothstep(.0,.428,-ray.y));
          color+=vec3(.077,.045,.132)*field;
          float current=smoothstep(.105,.63,n+.43*n2+.15*rings);
          color+=vec3(.43,.264,.338)*current*(.15+.62*exp(ray.y*16.))*field;
          color+=vec3(.154,.082,.219)*exp(-distance*1.1);
          color*=1.-.53*glass.a*field;
          color+=pow(max(glass.rgb,vec3(.0)),vec3(.55))*vec3(.43,.385,.566)*field*(.84+.27*n);
          color*=1.-.63*exp(-distance*distance*24.)-.56*exp(-puppy*puppy*36.);
          float halo=fract(distance*.89-clock*.19);
          float pulse=1.-smoothstep(.0,.012+distance*.004,abs(halo-.21));
          color+=vec3(.892,.586,.345)*pulse*exp(-distance*1.33)*(.64+.34*n);
          color+=vec3(.124,.09,.216)*rings*field*(.56+n*.35);
          float ring=abs(distance-.48*max(0.,clock-2.38));
          color+=vec3(1.,.83,.45)*birth*(1.-smoothstep(.003,.019,ring));
        }
        color+=vec3(.674,.366,.157)*birth*exp(-dot(uv,uv)*17.);
        gl_FragColor=vec4(max(color,vec3(0.)),1.);
      }
    `
  }));
  horizon.frustumCulled=false;
  horizon.renderOrder=-1000;
  stage.add(horizon);

  const avatar = key => {
    const model = new TurnFigure(key), rig = new T.Group();
    rig.add(model.object);
    cast.add(rig);
    return model;
  };
  const hero = avatar('player'), demi = avatar('demi');
  if (demi.model) demi.mesh.geometry=demi.mesh.geometry.clone();
  const pieces = [];
  const petals = 9;
  function buildShell(k) {
    const group = new T.Group(), pivot = new T.Group();
    cast.add(group);
    group.add(pivot);
    group.rotation.y=(k+.31)*2*PI/petals;
    const points=[], normals=[], paint=[], index=[];
    const W=18, H=88, span=(W+1)*(H+1);
    const edge = (q,t) => .147*sin(7.3*t+q*.72)+.051*sin(t*24.6+q*11.)
      +.045*Math.abs(2*((t*18+q*.19)%1)-1)+.026*cos(t*88+q);
    for(let layer=0;layer<2;layer++) for(let i=0;i<=H;i++)for(let j=0;j<=W;j++){
      const t=i/H, b=j/W;
      const z=t*PI;
      const angle=(b-.5)*2*PI/petals+mix(edge(k,t),edge((k+1)%petals,t),b);
      const radius=.336*sin(z)*(1+.143*cos(z));
      const y=.417-.416*cos(z);
      // Adjacent fragments share the unbroken shell normal, even along jagged edges.
      const n=vec(.416*sin(z)*sin(angle),-.336*(cos(z)+.143*cos(2*z)),.416*sin(z)*cos(angle)).normalize();
      const p=vec(radius*sin(angle),y,radius*cos(angle)).addScaledVector(n,-.012*layer);
      points.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      paint.push(b,t,layer);
      const h=layer*span+i*(W+1)+j, a=h-W-1;
      if(i&&j) {
        if(layer) index.push(a-1,h-1,a,a,h-1,h);
        else index.push(a-1,a,h-1,a,h,h-1);
      }
      if(i&&!layer) {
        if(j===0) index.push(a,h,a+span,h,h+span,a+span);
        if(j===W) index.push(a,a+span,h,h,a+span,h+span);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('sliceInfo',new T.Float32BufferAttribute(paint,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setIndex(index);
    const mat=new T.ShaderMaterial({
      transparent:true,toneMapped:false,
      uniforms:{phase:{value:k*.37},time:{value:0}},
      vertexShader:`
        attribute vec3 sliceInfo;
        varying vec3 q,n;
        void main(){
          q=sliceInfo; n=normalMatrix*normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 q,n;
        uniform float time,phase;
        void main(){
          vec3 normal=normalize(n);
          vec3 key=normalize(vec3(-.77,.64,.37));
          float light=smoothstep(-.476,.893,dot(normal,key));
          float glint=pow(max(.0,dot(normal,normalize(vec3(-.43,.35,.88)))),58.);
          float flare=pow(max(.0,dot(normal,normalize(vec3(.716,.37,.55)))),9.);
          float graze=pow(max(.0,1.-abs(normal.z)),2.3);
          vec3 shell=mix(vec3(.337,.225,.429),vec3(1.,.904,.807),light);
          shell+=vec3(.43,.202,.164)*flare+vec3(.39,.35,.255)*glint+vec3(.234,.246,.442)*graze;
          // Roll the brightest part of the key into ivory before adding the cracks.
          shell-=.68*max(shell-vec3(.819,.73,.656),vec3(0.));
          float opening=smoothstep(.93+phase*.1,1.31+phase*.165,time);
          float crack=min(q.x,1.-q.x)*(.323+.8*sin(3.14159*q.y));
          float stepper=1.16-1.22*smoothstep(.84,2.64,time);
          float blaze=smoothstep(stepper-.061,stepper+.074,q.y+.04*sin(3.*phase));
          float seam=(1.-smoothstep(.004,.013,crack));
          shell+=vec3(.985,.543,.119)*blaze*(seam+exp(-crack*31.)*.772);
          float glow=(.15+.09*cos(phase+time*11.))*opening+.179*smoothstep(1.96,2.75,time);
          shell+=vec3(.71,.336,.106)*glow;
          if(q.z>.999){
            float bounce=smoothstep(-.84,.69,dot(-normal,key));
            shell=mix(vec3(.436,.224,.381),vec3(1.04,.751,.619),bounce);
            shell+=vec3(.218,.119,.061)*(q.y+.8*graze)+vec3(.24,.15,.07)*exp(-crack*18.);
          }else if(q.z>.001) shell=mix(shell,vec3(1.1,.779,.466)+vec3(.0,.17,.28)*light,smoothstep(2.32,2.67,time));
          gl_FragColor=vec4(shell,1.-smoothstep(3.51,4.04,time));
        }`
    });
    pivot.add(new T.Mesh(geometry,mat));
    pieces.push({group,pivot,mat,k});
  }
  for(let i=0;i<petals;i++) buildShell(i);
  function act(model, x,z,yaw, t, distance=0) {
    const rig=model.object.parent;
    rig.position.set(x,0,z);
    rig.rotation.y=yaw;
    model.facing=yaw;
    model.play(distance>0?'walk':'idle');
    model.stride=PI*distance/model.stepLength;
    model.time=t-1/30;
    model.update(1/30);
    return rig;
  }
  function nod(model, pitch) {
    // Rotate about the nape. Blend the lower seam and leave the paws in place.
    const dog=model===demi;
    const geometry=model.mesh.geometry, pos=geometry.getAttribute('position'), normal=geometry.getAttribute('normal');
    const finish=geometry.getAttribute('pigment');
    // The textured puppy shares the v8 neck pivot and collar weights, in Y-up coordinates.
    const height=dog && model.model?.height;
    const z=height ? height*.17 : dog ? mix(.096,.022,model.seat) : .006;
    const y=height ? height*.53 : dog ? .332 : .346;
    const p=pos.array.slice(), n=normal.array.slice();
    for(let i=0;i<pos.count;i++) {
      const kind=height ? 0 : finish.getW(i);
      if(dog?(kind===19||Math.abs(kind-19.3)<.05):kind!==6&&kind!==1)continue;
      const weight=height ? ramp((p[i*3+1]+.45*(p[i*3+2]-.15*height))/height,.47,.70)
        : dog ? 1 : ramp(p[i*3+1],.318,.412);
      const angle=pitch*weight;
      const c=cos(angle),s=sin(angle);
      const j=i*3+1;
      pos.setY(i,y+c*(p[j]-y)-s*(p[j+1]-z));
      pos.setZ(i,z+c*(p[j+1]-z)+s*(p[j]-y));
      normal.setY(i,c*n[j]-s*n[j+1]);
      normal.setZ(i,c*n[j+1]+s*n[j]);
    }
    for(const a of [normal,pos]){a.clearUpdateRanges();a.needsUpdate=true}
    return ()=>{pos.array.set(p);normal.array.set(n);pos.needsUpdate=normal.needsUpdate=true};
  }
  function dream(t) {
    const opening=t<6;
    v.lights.setMood("sanctum");
    const parting=t>=26;
    const f=parting?t-26:opening?t:t-6;
    const u=horizon.material.uniforms;
    const look=vec();
    let turn=0;
    const h=hero.object.parent,d=demi.object.parent;
    h.visible=!opening||t>2.54;
    d.visible=!opening;
    for(const {group,pivot,mat,k} of pieces) {
      group.visible=opening&&t<4.05;
      if(!group.visible)continue;
      mat.uniforms.time.value=t;
      const delay=sin(k*7.2)*.078;
      const petal=ramp(t,2.54+delay,3.68+delay);
      const lift=ramp(t,2.32,2.87)-ramp(t,2.87,3.72);
      group.rotation.y=(k+.31)*2*PI/petals+.415*ramp(t,0,2.92);
      pivot.position.y=.021+.009*sin(3.3*t)+.038*lift-.123*petal;
      pivot.position.z=.001*ramp(t,1.95,2.72)+.27*petal;
      pivot.rotation.x=petal*(1.45+.194*sin(k*29.));
    }
    if(opening) {
      const approach=1-(1-Math.min(t/2.74,1))**2, offset=ramp(t,2.67,4.97);
      // Keep the paws inside the narrow base until the shell has unfolded.
      const rise=.127+.02*ramp(t,2.65,3.08)-.147*ramp(t,3.08,3.96);
      turn=-.18+.34*ramp(t,0,4.38);
      const dist=mix(3.56,1.841,approach)-.147*offset;
      const x=-.309*offset;
      eye.position.set(x+sin(turn)*dist,.47+.084*offset+.19*(1-approach),dist*cos(turn));
      look.set(x,.452-.134*offset,0);
      act(hero,0,0,turn-.226*ramp(t,3.95,5.7),t+3.99);
      h.position.y=rise;
      hero.blink=1-ramp(t,3.09,3.376)+bell(t,4.941,.058);
      h.rotation.z=.076*bell(t,4.566,.486);
    } else if(!parting){
      const p=ramp(f,.046,1.693), land=ramp(f,1.47,1.88);
      eye.position.set(.029,.566+f*.042,1.93-.094*f);
      look.set(.01,.259,.003);
      turn=.01;
      act(hero,.319,-.024,-.471-.958*ramp(f,0,.985),t-4);
      h.rotation.z=.086*bell(f,1.877,.45);
      act(demi,-1.108+.891*p,.024,1.592-.068*ramp(f,1.318,2.54),t-.856,p>0&&p<1?.891*p:0);
      demi.setSeat(land);
      d.rotation.z=.025*sin(f*13)*p*(1-land);
    } else {
      const move=ramp(f,.389,3.79);
      eye.position.set(-.128,.67-.064*move,2.13+.095*move);
      look.set(-.118,.329,.03);
      turn=.016;
      act(hero,.144,-.003,-.29+.224*move,f+.671);
      h.rotation.z=-.054*bell(f,2.22,.531);
      act(demi,.553,.027,-1.396+.684*ramp(f,.447,1.839),f-1.139);
      demi.setSeat(1);
    }
    hero.rimLight=parting?ramp(f,.84,2.21):0;
    eye.lookAt(look);
    eye.updateMatrixWorld();
    u.angle.value=Math.asin((eye.position.y-look.y)/eye.position.distanceTo(look));
    u.focal.value=Math.tan(rad(eye.fov)/2);
    u.turn.value=turn;
    u.cameraXZ.value.copy(eye.position);
    u.clock.value=t;
    u.birth.value=.91*bell(t,2.915,.528);
    u.foot.value.copy(h.position);
    u.paw.value.copy(d.position);
    if(!d.visible)u.paw.value.x=20;
    const backHero=nod(hero,opening?.141*bell(t,3.227,.421)+.048*bell(t,4.91,.64):parting?.031*bell(f,2.49,.28):.184*ramp(f,.36,1.263));
    const backPup=nod(demi,parting?-.089:-(.066+.251*ramp(f,.847,1.783)));
    horizon.visible=false;
    // At the waterline each departing fragment is swallowed by its ripple.
    cast.scale.y=-1;
    if(t>2.91)for(const {group} of pieces)group.visible=false;
    r.setRenderTarget(mirror);
    r.setClearColor(0x000000,0);
    r.render(stage,eye);
    r.setRenderTarget(null);
    horizon.visible=true;
    for(const {group} of pieces)group.visible=opening&&t<4.05;
    cast.scale.y=1;
    r.render(stage,eye);
    backHero();backPup();
  }


  const inFocus=document.createElement('canvas');
  inFocus.width=width;inFocus.height=height;
  const sharp=inFocus.getContext('2d');
  const walk = v.playerCharacter.figure;
  const companion = v.demi.figure;
  const friends = ['A','B','C','D'].map(id=>v.actors.get(id));
  const cuts = [12,14.25,16.5,18.75,21];
  const meet = t => cuts.findIndex((a,i) => a<=t && t<cuts[i+1]);
  const names = [['솔라','성좌의 마당'],['포무','온기의 화로'],['셀렌','별자리 서고'],['토르스','시간의 모루']];
  let lastShot = '';
  function village(t) {
    const cam = v.camera;
    const id = meet(t);
    const shot = t<12 ? 'arrival' : id>=0 ? 'guardian'+id : t<24 ? 'gate' : 'festival';
    const first = shot!==lastShot;
    if(first) {
      v.setStoryScene(shot==='gate'?'entrance':shot==='festival'?'festival':'hub');
      v.setFestivalLights(shot==='festival');
      v.player.visible = id === -1;
      v.demi.object.visible = id === -1;
      for(const [key,a] of v.actors) {
        a.marker.visible=false;
        if(a.character) a.object.visible = id===-1 || friends[id]===a;
      }
      v.postman.visible = shot==='gate';
      // Frame the doorway conversation past the roof ornament in the foreground.
      cam.near=shot==='gate'?8.92:.1;
      if(shot==='festival'){
        v.player.position.set(1.2,0,.97);
        friends[0].object.position.set(-.888,0,.913);
        friends[2].object.position.set(-.11,0,-.43);
        friends[3].object.position.set(.855,0,-.308);
      }
      v.lights.resize(4.4,aspect,2048);
      lastShot=shot;
    }
    let yaw=PI/4, pitch=35, half=1.75, aim=vec(), left=0;
    if(t<12) {
      const q=(t-9)/3, s=ramp(q,-.2,1.16);
      const x=4.784-1.445*q, z=8.717-2.503*q, heading=-2.618;
      act(walk,x,z,heading,t,.07+q*2.89);
      act(companion,x+.091,z-.632,heading-.1*sin(t*4),t,.05+q*2.89);
      aim.set(x+.051,.251,z-.322);
      pitch=26+9*s;
      yaw=1.343-.436*s;
      half=.893+1.519*s;
    } else if(id>=0) {
      const q=(t-cuts[id])/2.25, s=ramp(q,-.21,1.31);
      const sign=id%2 ? 1:-1;
      const friend=friends[id], model=friend.character.figure, pos=friend.object.position;
      pitch=17+4*s;
      // Keep the market awning and the foreground tree out of the portraits.
      yaw=[.695,.226,.11,.786][id]+sign*(s-.5)*[.168,.118,.342,.342][id];
      const heading=yaw+sign*mix(.714,.234,ramp(q,.03,.754));
      if(id===1) model.seedPose=q<.37?'peek':'show';
      act(model,pos.x,pos.z,heading,q*2.25+1.05);
      model.blink=id===1?1-ramp(Math.abs(q-.237),.052,.11):bell(q,[.342,0,.276,.571][id],.027);
      model.mesh.rotation.z+=sign*.043*bell(q,.64,.144);
      half=[.64,.493,.469,.529][id]*(1.07-.136*s);
      aim.copy(pos);
      aim.y=[.455,.34,.325,.354][id];
      left=sign*.676*half;
    } else if(t<24){
      const q=(t-21)/3, s=ramp(q,-.1,1.14);
      const p=v.postman.position;
      v.demi.object.visible=true;
      act(walk,p.x+.68,p.z+.128,-1.238-.092*s,t+1);
      act(companion,p.x+1.272,p.z+.065,-1.293,t+3);
      companion.setSeat(ramp(q,.076,.54));
      const light=v.characters.find(o=>o.figure.key==='resident-postman').figure;
      act(light,p.x,p.z,1.062+.138*sin(t*4),t);
      light.mesh.position.y+=.051;
      aim.set(p.x+.596,.235,p.z-.033);
      half=.978-.19*s; yaw=.035+.236*s; pitch=30-9*s;
    } else {
      const s=ramp((t-24)/2.84,-.193,1.048);
      aim.set(-.097,.374+.11*s,.1);
      yaw=.458+.347*s;
      pitch=26+19*s;
      half=1.366+2.56*s;
      walk.time=t;walk.update(1/30);
      companion.setSeat(1);
      if(first) friends[1].character.figure.seedPose='rest';
      for(const a of friends) {
        const p=a.object.position;
        act(a.character.figure,p.x,p.z,Math.atan2(aim.x-p.x,aim.z-p.z),t+p.z);
      }
    }
    if(id===-1) for(const actor of [v.player,v.demi.object]) actor.position.y=v.nature.heightAt(actor.position.x,actor.position.z);
    aim.addScaledVector(vec(cos(yaw),0,-sin(yaw)), left);
    const slope = rad(pitch);
    const offset = vec(sin(yaw),Math.tan(slope),cos(yaw));
    cam.position.copy(aim).addScaledVector(offset,10);
    cam.lookAt(aim);
    cam.updateMatrixWorld();
    cam.left= -aspect*half;cam.right= -cam.left;
    cam.top=half;cam.bottom= -cam.top;cam.updateProjectionMatrix();
    const pivot=aim.clone().addScaledVector(offset,-aim.y/offset.y);
    const present=[v.player,v.demi.object,v.postman,...friends.map(a=>a.object)].filter(o=>o.visible).map(o=>o.position);
    v.blobs.update();
    const advance = dt => {
      v.lights.update(dt,pivot,4.4,4.4);
      v.sanctuary.update(dt);
      v.effects?.update(dt,aim,cam);
      v.lightFlower?.update(dt,cam,false);
      v.nature.update(dt,aim,cam,present,false);
    };
    if(first)for(let i=0;i<12;i++)advance(.072);
    advance(1/30);
    v.groundCover.update(cam);
    r.setClearColor(0x32234b,1);
    r.render(v.scene,cam);
    if(id>=0||shot==='gate') {
      // Keep real contact shadows, then separate foreground and background for the portrait lens.
      const meshes=[];
      for(const parent of [v.postman,v.player,v.demi.object,...friends.map(a=>a.object)]){
        if(parent.visible) parent.traverse(child=>{if(child.isMesh)meshes.push(child)});
      }
      const layers=meshes.map(mesh=>mesh.layers.mask);
      r.shadowMap.autoUpdate=false;
      for(const mesh of meshes)mesh.layers.set(18);
      r.render(v.scene,cam);
      c.save();
      c.fillStyle='#342346';c.fillRect(0,0,width,height);
      c.filter='blur('+(width*(id>=0?.0047:.0023))+'px) saturate(1.08)';
      c.drawImage(r.domElement,0,0);
      c.restore();
      sharp.save();
      sharp.drawImage(r.domElement,0,0);
      sharp.globalCompositeOperation='destination-in';
      const y=height*(id>=0?.781:.664);
      sharp.translate(width/2,y);sharp.scale(width,height*.518);
      const mask=sharp.createLinearGradient(0,-.535,0,.505);
      mask.addColorStop(0,'#0000');mask.addColorStop(.356,'#000c');
      mask.addColorStop(.529,'#000');mask.addColorStop(.774,'#000c');mask.addColorStop(1,'#0000');
      sharp.fillStyle=mask;sharp.fillRect(-.5,-1.6,1,3.2);
      sharp.restore();
      c.drawImage(inFocus,0,0);
      cam.layers.set(18);
      r.setClearColor(0,0);
      r.render(v.scene,cam);
      cam.layers.set(0);
      meshes.forEach((m,i)=>m.layers.mask=layers[i]);
      r.shadowMap.autoUpdate=true;
    }
  }
  const specks=Array.from({length:202},()=>Array.from({length:8},random));
  function gradient(x,y,w,h,color,end='#190d3600') {
    c.save();
    c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,end);
    c.fillStyle=g;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  function star(x,y,r,color='#fff9da') {
    c.save();c.translate(x,y);c.scale(r,r*1.196);
    c.fillStyle=color;
    c.beginPath();c.moveTo(0,-1);
    c.quadraticCurveTo(.106,-.1,1,0);c.quadraticCurveTo(.11,.106,0,1);
    c.quadraticCurveTo(-.117,.098,-1,0);c.quadraticCurveTo(-.08,-.118,0,-1);
    c.fill();c.restore();
  }
  function join(a,b,w=2,color='#fcd48b') {
    c.strokeStyle=color;c.lineWidth=w;
    c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
  }
  function copy(line,x,y,size,weight=520,align='center',color='#fff9e8',tracking=-.024){
    c.save();
    c.font=weight+' '+size+'px '+font;
    c.letterSpacing=tracking*size+'px';
    c.textAlign=align;c.textBaseline='middle';
    c.shadowColor='#0e0927b8';c.shadowBlur=11;c.shadowOffsetY=3;
    c.fillStyle=color;c.fillText(line,x,y);
    const wide=c.measureText(line).width;
    const lo=align==='center'?x-wide/2:align==='left'?x:x-wide;
    if(lo<69||lo+wide>1851||y-size*.6<40||y+size*.6>1040)throw Error('Text outside picture '+line);
    c.restore();
  }
  function duration(t,start,end,ease=.375) {
    return ramp(t,start,start+ease)*(1-ramp(t,end-ease,end));
  }
  function shade(x=0,y=0,dx=1920,dy=0,tint='#100d2bdd'){
    const g=c.createLinearGradient(x,y,x+dx,y+dy);
    g.addColorStop(0,tint);g.addColorStop(.45,tint.slice(0,7)+'88');g.addColorStop(1,tint.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(0,0,1920,1080);
  }
  function thread(x,y,w=174){
    join([x-w,y],[x-18,y],1.5,'#ffd990b4');
    join([x+18,y],[x+w,y],1.5,'#ffd990b4');
    star(x,y,12,'#ffe1a5');
    for(const d of [-1,1])star(x+w*d,y,5,'#ffdf94');
  }
  function overlay(t) {
    c.save();
    c.scale(width/1920,width/1920);
    const night=t<9||t>=26.6, id=meet(t);
    const shadeCorners=c.createRadialGradient(960,483,370,960,509,1216);
    shadeCorners.addColorStop(0,'#15093600');
    shadeCorners.addColorStop(.604,'#0f082d1e');
    shadeCorners.addColorStop(1,'#08071f93');
    c.fillStyle=shadeCorners;c.fillRect(0,0,1920,1080);
    // Passing flecks of mica and the last few fragments from the shell.
    c.save();
    c.globalCompositeOperation='screen';
    for(const [a,b,d,e,f,g,h,i] of specks) {
      const x=(1920*a+36*sin(g*7+t*.67)+t*(g-.5)*14+80)%2090-80;
      const y=((1120*b+cos(d*6+t*.318)*21-t*(4+21*e)+2250)%1180)-49;
      const value=.5+.5*sin(t*(.92+e*.7)+d*12);
      const fade=night?1:id===-1?.64:.457;
      const size=(.81+f**5*7.8)*(.61+.48*value);
      c.globalAlpha=fade*(.07+.68*value**2);
      if(a<.46&&night&&y<351)star(x,y,size*1.33,'#ffe8b6');
      else {
        c.fillStyle=i>.29?'#ffdc96':'#c8d6ff';
        c.beginPath();c.arc(x,y,size*.384,0,PI*2);c.fill();
      }
      if(f>.82)gradient(x,y,size*4.6,size*4.6,'#ffba5954','#ff931f00');
      if(t>2.486&&t<4.73){
        const u=ramp(t,2.511+.371*a,3.915+.8*f);
        c.globalAlpha=.862*duration(u,0,1,.195)*(1-.42*ramp(t,3.09,3.382));
        const x=960+sin(PI*2*i)*(.297+.851*d)*(224+731*u);
        const y=607+cos(PI*2*i)*(.357+.613*e)*(320+649*u)-173*u+201*u*u;
        const s=(2+g**2*16)*(1-.81*u);
        gradient(x,y,4*s,4*s,'#ffb3389f','#ffb23700');star(x,y,s);
      }
    }
    c.globalAlpha=outroOnly ? 0 : .58*bell(t,9,.161)+.68*bell(t,26.6,.197);
    if(c.globalAlpha>.002)gradient(960,428,1641,467,'#fbdbb2b9','#d67cff00');
    if(t<3.63){
      c.globalAlpha=bell(t,2.928,.21);
      gradient(960,554,1282,918,'#fff5e3fd','#ffb85f00');
      c.globalAlpha=bell(t,2.954,.118)*.79;
      gradient(960,546,1690,271,'#fff9e7ff','#ffc55400');
    }
    if(t<2.1) {
      const u=ramp(t,.152,1.93);
      c.globalAlpha=duration(u,.01,1,.304);
      const line=x=>[1698-766*x,-24+464*x-78*sin(x*2.28)];
      for(let j=0;j<33;j++)join(line(u-.011*j),line(u-.011*(j+1)),3*(1-j/33),'#ffe7bcb8');
      star(...line(u),17);gradient(...line(u),102,102,'#ffca687a','#ffba5200');
    }
    c.restore();
    if(t>3.36&&t<6) {
      const a=duration(t,3.36,5.99,.403);
      c.globalAlpha=a;
      shade(0,0,1117,0,'#08062896');
      const x=198, y=563+23*(1-a);
      star(x+8,y-153,15,'#ffda86');
      join([x+38,y-153],[x+121,y-153],1.34,'#ffe8bbac');
      copy('…여긴 어디지?',x,y-57,56,470,'left','#ece3fb');
      c.globalAlpha=duration(t,3.869,5.99,.394);
      copy('이름도 떠오르지 않아.',x,y+29,70,600,'left');
    }
    if(t>6&&t<9){
      c.globalAlpha=duration(t,6.424,8.964);
      shade(0,1080,0,-253,'#0a071fce');
      copy('따라오라는 거야?',960,979,58,550);
    }
    if(t>=9&&t<12) {
      const a=duration(t,9.37,11.972,.438);
      c.globalAlpha=a;
      shade(0,1080,0,-479,'#0b0923f6');
      copy('경계의 성소',960,927+19*(1-a),79,590,'center','#fff9ec',.056);
      thread(960,839,133*a);
    }
    if(id>=0) {
      const f=t-cuts[id], right=id%2;
      const a=duration(f,0,2.25,.236);
      const x=right?1394:526;
      shade(right?1920:0,0,(right?-1:1)*1197,0,'#0b092df0');
      c.globalAlpha=a;
      const labelX=x+(right?29:-29)*(1-a);
      copy(names[id][1],labelX,447,45,500,'center','#ffe1ab',.063);
      copy(names[id][0],labelX,580,124,690,'center','#fff9eb',.044);
      thread(labelX,704,151*ramp(f,.022,.557));
    }
    if(t>=21&&t<24){
      c.globalAlpha=duration(t,21.017,23.984,.284);
      shade(0,1080,0,-414,'#08051ef5');
      copy('네 마음이 향한 곳도 기억의 한 조각이란다.',960,946,58,550);
    }
    if(t>=24&&t<26.6){
      const a=duration(t,24,26.6,.354);
      c.globalAlpha=a;shade(0,0,0,411,'#0d092afd');
      copy('나의 우주는 어떤 모양일까?',960,176+17*(1-a),76,600);
      const point=[[318,738],[524,387],[823,476],[1240,357],[1613,586],[1411,874]];
      for(let j=1;j<point.length;j++){
        const end=point[j],start=point[j-1],q=ramp(t,24.067+j*.206,24.576+j*.206);
        const next=[mix(start[0],end[0],q),mix(start[1],end[1],q)];
        if(q>0){
          join(start,next,1.82,'#ffdc8ea5');
          star(...next,12+13*sin(PI*q),'#ffdfa2');
          gradient(...next,67,67,'#ffcf6d79','#ffb44800');
        }
      }
    }
    if(t>=26.6) {
      const a=ramp(t,26.607,27.154);
      c.globalAlpha=a;shade(0,0,1113,0,'#090622b1');
      const w=751+38*a;
      c.drawImage(logo,579-w/2,463-w*48/348,w,w*96/348);
      c.globalAlpha=ramp(t,26.968,27.563);
      copy('선택으로 그려 가는 나의 우주',555,645,50,520,'center','#fff4da',.018);
    }
    c.restore();
  }
  window.draw = index => {
    const t=index/30;
    // The two crossings of the waterline overlap. Guardian entrances fall on the beat.
    const night=outroOnly ? 1 : 1-ramp(t,8.825,9.175)+ramp(t,26.385,26.815);
    if(night<1) {
      village(t);
      c.drawImage(r.domElement,0,0);
    }
    if(night>0){
      dream(t);
      c.globalAlpha=night;
      c.drawImage(r.domElement,0,0);
      c.globalAlpha=1;
    }
    overlay(t);
    return canvas.toDataURL('image/jpeg',quality);
  };
  return {width,height};
}
