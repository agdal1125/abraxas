// First Light. Ten bars at 80 bpm, with four three-beat portraits in the middle.
// The guardians quote the arrival melodies in client/src/ui/motifs.ts.
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const rate = 48000, frames = 30 * rate
const L = new Float32Array(frames), R = new Float32Array(frames)
const { PI, sin, cos, exp, tanh, min, max, abs, round } = Math
const tau = 2 * PI
const hz = key => 440 * 2 ** ((key - 69) / 12)
let seed = 517
const rand = () => (seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296
function add(at, seconds, gain, pan, voice) {
  const start = round(at * rate), end = min(frames, start + round(seconds * rate))
  const left = gain * cos((1 + pan) * PI / 4), right = gain * sin((1 + pan) * PI / 4)
  for (let i = max(0,start); i < end; i++) {
    const t = (i - start) / rate
    const v = voice(t) * min(1, (end-i) / 720)
    L[i] += v * left
    R[i] += v * right
  }
}

// Felt hammers, a shorter wooden mallet, and the glass harmonics of the shell.
function sound(at, note, level, length = 1, pan = 0, color = 'felt') {
  const f = hz(note), bell = color === 'glass', wood = color === 'wood'
  const parts = bell ? [[1,1,1],[2.014,.25,.61],[3.93,.057,.3],[5.19,.026,.18]]
    : wood ? [[1,1,.52],[1.995,.087,.29],[3,.168,.36],[4.12,.085,.13]]
    : [[1,1,1],[1.0018,.33,.7],[2.0005,.37,.52],[3.004,.207,.343],[4.014,.081,.252],[6.049,.064,.119]]
  for (const [mult, volume, decay] of parts) {
    const w = tau * f * mult, time = length * decay
    const rise = (bell ? 420 : wood ? 890 : 206) * (1 + .23 * mult)
    const phase = mult === 1 ? 0 : rand() * 4.1
    add(at, time * 2.5, level * volume, pan, t =>
      (1-exp(-t*rise)) * exp(-2.49*t/time) * sin(w*t+phase+.22*exp(-81*t)))
  }
}

function chord(at, length, [bass,...voicing], intensity) {
  const swell = (key, vol, side) => {
    const w = tau * hz(key) * (1 + .0033 * side), phi = tau * rand()
    add(at-.21, length+.78, vol * intensity, side, t => {
      const a = min(1,t/.51,(length+.78-t)/.754)
      const x = w*t + phi + .106*sin(t*27.3+phi) + .32*sin(t*4.4)
      return (a*a*(3-2*a)) * (.92+.08*cos(t*3+phi)) *
        (sin(x)+.28*sin(2*x+.5)+.15*sin(3*x+1.5)+.058*sin(4*x)+.031*sin(5*x+phi))
    })
  }
  swell(bass,.082,0)
  for (const [i,key] of voicing.entries()) {
    swell(key,.032,-.76+i*.075)
    swell(key,.034,.42+i*.13)
    if (at > 1) sound(at+.025*i,key,.057*intensity,1.64,-.48+.313*i)
  }
  sound(max(at,.045),bass,.179*intensity,1.87,-.02)
}

// Mirror sea, air through cracks, paw taps.
function air(at,span,volume,pan,cut,peak) {
  let low=0, high=0
  add(at,span,volume,pan,t => {
    const u = t/span
    const envelope = u<peak ? u/peak : (1-u)/(1-peak)
    const x = 2*rand()-1
    low += cut*(x-low)
    high += cut*.18*(x-high)
    return (low-high)*envelope**2
  })
}
function thump(t,volume,f=62) {
  add(t,.88,volume,0,u=>(1-exp(-350*u))*exp(-8.4*u)*sin(tau*(f*u-.673*exp(-37*u))))
}
for (const [at,len,notes,gain] of [
  [0,3,[45,52,59,60,64],.57], [3,3,[41,48,55,60,64],.92],
  [6,3,[40,48,55,60,64],.69], [9,3,[43,50,57,60,67],.88],
  [12,2.25,[36,48,55,60,64],.98], [14.25,2.25,[41,48,55,57,64],.92],
  [16.5,2.25,[40,47,55,59,62],.88], [18.75,2.25,[38,50,57,60,67],.99],
  [21,3,[41,48,57,60,62],.77], [24,1.52,[43,50,55,60,64],1],
  [25.5,1.365,[43,50,55,59,62],.94], [26.88,2.45,[36,48,55,62,64],1.07]
]) chord(at,len,notes,gain)

for (const side of [-1,1]) {
  air(-1.4,6.2,.138,side*.84,.051,.645)
  air(1.76,2.5,.115,side*.7,.259,.48)
  air(8.23,1.55,.091,side*.68,.097,.537)
  air(23.364,5.33,.173,side*.86,.058,.562)
}
for (const [t,vol] of [[.16,.092],[.46,.064],[1.54,.13],[1.839,.078],[2.915,.263],[8.996,.15],[26.94,.24]]) thump(t,vol)
for (const [t,pan] of [[1.327,-.45],[1.887,.41],[2.324,-.23],[2.659,.26]]) {
  for (let i=0;i<4;i++) air(t+rand()*.069,.04+rand()*.051,.078-i*.009,pan,.681,.024)
  sound(t+ .017,pan<0?83:88,.039,.491,pan,'glass')
}
for (const [t,n] of [[6.36,67],[6.574,72],[6.789,76],[7.005,72],[7.244,79],[7.55,84]]) {
  air(t,.144,.114,-.25,.095,.087)
  thump(t,.039,117)
  sound(t+.021,n,.031,.397,-.27,'glass')
}

// Strings and a recurring three-note question.
for (const [at,arp] of [
  [0,[57,64,71,72]], [3,[48,55,60,64,69,64,62,60]],
  [6,[52,55,60,64,67,64,60,55]], [9,[50,57,60,62,67,62,59,55]],
  [12,[48,55,60,64,67,64]], [14.25,[48,55,57,64,60,57]],
  [16.5,[47,52,55,59,64,62]], [18.75,[50,57,62,60,57,50]],
  [21,[48,55,57,62,64,62]], [24,[55,60,64,67,62,67,71,74]]
]) {
  arp.forEach((note,i)=>sound(at+.375*i+rand()*.019,note,(i%2?.048:.069)*(at===0?.77:1),
    at===6?.688:1.43,i%2?.446:-.369,at===6?'wood':'felt'))
}

function line(at,notes,times,level,decay,pan=0,voice='felt') {
  assert.equal(notes.length,times.length)
  notes.forEach((key,i)=>{
    const t=at+times[i]
    const weight=level*(i===0?1:i===notes.length-1?.91:.71+rand()*.149)
    sound(t,key,weight,decay,pan,voice)
    if (key<80 && voice!=='wood') sound(t+.015,key+12,.127*weight,decay*1.55,-pan,'glass')
  })
}
line(.238,[76,71,67],[0,.521,.893],.103,1.617,-.156,'glass')
line(2.733,[72,76,79,84,88],[0,.076,.124,.193,.329],.044,1.86,.31,'glass')
line(3.022,[76,74,72,67,69,72],[0,.708,1.095,1.51,2.254,2.628],.146,1.365,.073)
line(6.012,[76,67,72,76,79,76,74],[0,.382,.746,1.146,1.51,2.06,2.624],.142,.877,-.184,'wood')
line(9,[74,72,69,67,71,74],[0,.755,1.127,1.502,2.236,2.652],.146,1.59,.114)
line(12,[67,72,76,79,84],[0,.221,.446,.687,1.126],.135,1.342,.276,'glass')
line(14.25,[60,64,62,67,64,72],[0,.207,.403,.741,1.131,1.508],.195,1.062,-.274,'wood')
line(16.5,[76,71,67,69,64],[0,.42,.827,1.23,1.681],.135,1.454,.225)
line(16.89,[76,71,67,69,64],[0,.42,.827,1.23,1.681],.039,1.041,-.42,'glass')
line(18.75,[50,57,62,57,55,50],[0,.379,.752,1.127,1.508,1.884],.155,.995,-.273,'wood')
line(21,[69,72,76,74,72],[0,.391,.753,1.876,2.308],.118,1.514,.06)
line(24,[67,72,76,79,81,83],[0,.384,.75,1.128,1.51,1.872],.123,1.533,.075)
line(24.51,[79,84,88,91,88],[0,.203,.417,.617,.819],.037,.894,.251,'glass')
line(26.562,[62,67,72,76,79,84],[0,.087,.184,.261,.382,.479],.107,2.24,-.138)
line(26.966,[76,74,72,84],[0,.572,1.124,1.185],.145,2.128,.133)
for (const t of [9,10.5,12,13.5,14.25,15.75,16.5,18.75,19.5,20.25,24,25.5,26.25]) {
  thump(t,t===18.75?.164:.078)
  air(t,.371,.06,.217,.031,.103)
  air(t+.385,.15,.021,-.344,.556,.053)
}

// Damped reflections, with slightly different lengths on the two sides of the room.
function hall(a,b,taps) {
  const tail = new Float32Array(frames)
  for (const n of taps) {
    const delay = new Float32Array(n)
    let lp = 0
    for (let i=0,j=0;i<frames;i++,j=(j+1)%n) {
      const y=delay[j]
      lp += .368*(y-lp)
      tail[i] += y*.11
      delay[j] = a[i]*.71+b[i]*.29+.813*lp
    }
  }
  for(const n of [523,857,211]) {
    const mem = new Float32Array(n)
    for (let i=0,j=0;i<frames;i++,j=(j+1)%n) {
      const x=tail[i],y=mem[j]-.56*x
      mem[j]=x+.56*y
      tail[i]=y
    }
  }
  return tail
}
const lRoom=hall(L,R,[1951,2473,2909,3307,3659,3967,4547,5113])
const rRoom=hall(R,L,[2081,2539,3061,3433,3847,4159,4799,5297])
const wav = Buffer.alloc(44 + frames * 4)
wav.write('RIFF',0)
wav.writeUInt32LE(wav.length-8,4)
wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16)
wav.writeUInt16LE(1,20)
wav.writeUInt16LE(2,22)
wav.writeUInt32LE(rate,24)
wav.writeUInt32LE(rate*4,28)
wav.writeUInt16LE(4,32)
wav.writeUInt16LE(16,34)
wav.write('data',36)
wav.writeUInt32LE(frames*4,40)
let peak = 0
for(let i=0;i<frames;i++) {
  const t=i/rate
  const fade=min(t/.041,1,(30-t)/1.269)
  const gain=.867*fade*fade*(3-2*fade)
  const left=gain*tanh(1.46*(L[i]+lRoom[i]))
  const right=gain*tanh(1.46*(R[i]+rRoom[i]))
  peak=max(peak,abs(left),abs(right))
  wav.writeInt16LE(round(32767*left),44+4*i)
  wav.writeInt16LE(round(32767*right),46+4*i)
}
assert(peak>.28 && peak<.9,'Check for silence, invalid samples or clipping')
writeFileSync(process.argv[2]??'first-light.wav',wav)
