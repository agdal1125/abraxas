// Paint only the titles and the transition light. All camera movement lives in the 3D scenes.
async () => {
  const pair = [
    ['솔라','성좌의 마당'], ['포무','온기의 화로'], ['셀렌','별자리 서고'], ['토르스','시간의 모루']
  ];
  const first = ['이름도','떠오르지 않아.'], road = ['잃어버린','기억을 찾아'];
  const night = '성좌의 밤, 기억의 문이 열린다.';
  const note = '게임 화면 재구성', end = '선택으로 그려 가는 나의 우주';
  const characters = [...pair.flat(),...first,...road,night,note,end].join(' ');
  const face = '"Pretendard Variable"';
  const font = await document.fonts.load('600 80px '+face, characters);
  if (!font.length || !document.fonts.check('600 80px '+face,characters)) throw Error('Missing Korean type');
  const mark = new Image();
  mark.src = '/src/ui/wordmark.svg';
  await mark.decode();
  const canvas = document.createElement('canvas');
  const w=canvas.width=1920, h=canvas.height=1080;
  const ctx = canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const gold='#ffe197', pearl='#fff8e5';
  const ease = x => (x=Math.min(1,Math.max(0,x)),x*x*(3-2*x));
  const windowed = (n,start,stop,rise,fall) => ease((n-start)/rise)*ease((stop-n)/fall);
  const star = new Path2D('M0 -13 C1 -3 3 -1 10 0 C3 1 1 3 0 13 C-1 3 -3 1 -10 0 C-3 -1 -1 -3 0 -13Z');
  function light(x,y,r,alpha) {
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,'#fff3cd');
    gradient.addColorStop(.18,'#ffc27087');
    gradient.addColorStop(1,'#ffb96500');
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha*=alpha;
    ctx.fillStyle=gradient;
    ctx.fillRect(x-r,y-r,2*r,2*r);
    ctx.restore();
  }

  function spark(x,y,s) {
    ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
    ctx.fillStyle=gold; ctx.shadowColor='#ffc262b3'; ctx.shadowBlur=12;
    ctx.fill(star); ctx.restore();
  }
  function type(text,x,y,size,weight,spacing,fill,maxWidth) {
    ctx.save(); ctx.fillStyle=fill;
    ctx.font=weight+' '+size+'px '+face; ctx.letterSpacing=spacing+'px';
    ctx.textAlign='center';
    const m=ctx.measureText(text);
    if (m.width>maxWidth) throw Error('Title overflow '+text);
    const baseline=y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    ctx.shadowColor='#120c2df5'; ctx.shadowOffsetY=4; ctx.shadowBlur=14;
    ctx.fillText(text,x,baseline);
    ctx.restore();
  }
  function shade(x0,y0,x1,y1,opacity) {
    const shade=ctx.createLinearGradient(x0,y0,x1,y1);
    shade.addColorStop(0,'#100c2a00');
    shade.addColorStop(.53,'#110d30aa');
    shade.addColorStop(1,'#0e0926f5');
    ctx.save(); ctx.globalAlpha*=opacity;
    ctx.fillStyle=shade; ctx.fillRect(0,0,w,h); ctx.restore();
  }
  function shadow(x,y,rx,ry,opacity) {
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const wash=ctx.createRadialGradient(0,0,0,0,0,1);
    wash.addColorStop(0,'#120d31');
    wash.addColorStop(.35,'#140f35df');
    wash.addColorStop(.72,'#160f3a58');
    wash.addColorStop(1,'#180f3a00');
    ctx.fillStyle=wash;ctx.globalAlpha*=opacity;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  function ornament(x,y,amount) {
    const len=120*amount;
    ctx.save();
    const g=ctx.createLinearGradient(x-len-20,y,x+len+20,y);
    g.addColorStop(0,'#ffe19700'); g.addColorStop(.5,'#ffe197eb'); g.addColorStop(1,'#ffe19700');
    ctx.fillStyle=g;
    ctx.fillRect(x-22-len,y-1,len,2); ctx.fillRect(x+22,y-1,len,2);
    spark(x,y,.83+amount*.46);
    ctx.restore();
  }
  function story(lines,x,y,age,duration) {
    const arrival=ease(age/8);
    ctx.save(); ctx.globalAlpha=windowed(age,-1,duration,7,6);
    ornament(x,y-114,arrival);
    const top=y+12*(1-arrival);
    type(lines[0],x,top-19,78,540,.9,pearl,636);
    type(lines[1],x,top+84,84,660,.1,pearl,642);
    ctx.restore();
  }
  function portrait(id,age) {
    const side=id%2, x=w*(side?.247:.753);
    const [name,place]=pair[id];
    shade(0,.55*h,0,h,.294);
    shadow(x,h*.745,w*.33,h*.46,.675);
    ctx.save();ctx.globalAlpha=windowed(age,-1,66,6,6);
    const move=ease(age/10), y=h*.727+15*(1-move);
    type(place,x,y-85,49,580,3.1,gold,355);
    for(const direction of [-1,1]) spark(x+direction*(151+15*move),y-85,.78);
    type(name,x,y+36,115,730,2.6,pearl,385);
    ctx.restore();
  }
  function logo(index) {
    const a=ease((index-796)/16), show=ease((index-804)/13);
    const width=874-18*ease((index-797)/78), height=width*96/348;
    const left=(w-width)*.5, top=h*.068+17*(1-a);
    ctx.save();
    ctx.globalAlpha=a;
    shade(0,h*.59,0,h*.05,.307);
    ctx.shadowColor='#100c2cd8'; ctx.shadowBlur=24;ctx.shadowOffsetY=7;
    ctx.drawImage(mark,left,top,width,height);
    ctx.restore();
    ctx.save(); ctx.globalAlpha=show;
    type(end,w/2,h*.363+9*(1-show),57,555,1.6,pearl,1000);
    ctx.restore();
    const t=ease((index-804)/30);
    const x=left+(88*(1-t)**2+280*t*(1-t)+209*t*t)*width/348;
    const y=top+(30*(1-t)**2-14*t*(1-t)+20*t*t)*width/348;
    const glow=windowed(index,804,864,8,27);
    light(x,y,95+47*t,glow*(.39+.26*t));
    spark(x,y,glow*(.78+1.31*t));
  }
  window.finish = async (index, image) => {
    if (index<0 || index>=900 || !Number.isInteger(index)) throw Error('Invalid time');
    const pic=new Image();
    pic.src=image;
    await pic.decode();
    const expected = index>=285 && index<720 ? 2880 : w;
    if (pic.naturalWidth!==expected || pic.naturalHeight!==expected*9/16) throw Error('Wrong size at '+index);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(pic,0,0,w,h);
    if (index>=84 && index<97) {
      // At the cut, the glow leaves the crack and spills onto the water.
      if (index<89) light(w*.64,h*.49,w*.26,.62*ease((index-84)/5));
      else light(w*.57,h*.49,w*1.02,.95*ease((97-index)/8));
    }
    if(index>=132&&index<183) {
      shade(w*.53,0,w*.025,0,.42);
      shadow(w*.271,h*.521,w*.266,h*.305,.735);
      story(first,w*.271,h*.49,index-132,51);
    }
    if(index>=285&&index<720) {
      if (index<360) {
        shade(w*.54,h*.53,w*.99,h*.55,.77);
        story(road,w*.792,h*.5,index-285,75);
      } else if (index<624) {
        portrait(Math.floor((index-360)/66),(index-360)%66);
      } else {
        shade(0,h*.385,0,0,.88);
        ctx.save(); ctx.globalAlpha=windowed(index,624,720,10,9);
        type(night,w*.5,h*.192,70,630,.84,pearl,1300);
        ctx.restore();
      }
      shadow(w*.896,h*.042,w*.19,h*.155,.83);
      type(note,w*.887,h*.07,37,610,.3,'#fffbef',310);
    }
    if(index>=796) logo(index);
    return canvas.toDataURL('image/png').split(',')[1];
  };
}
