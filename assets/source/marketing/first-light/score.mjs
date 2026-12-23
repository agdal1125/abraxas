// Still Water. Five slow bars for the trailer, four for the in-game opening.
// The village plays individual notes from the same two instruments on its own clock.
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const mode = process.argv[3] ?? 'film'
assert.ok(['film', 'prelude', 'village', 'memory'].includes(mode))
const bank = mode === 'village', opening = mode === 'prelude', memory = mode === 'memory'
const seconds = bank ? 18 : opening ? 24 : 30
const rate = 48000, frames = seconds * rate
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

const smooth = t => { t = max(0,min(1,t)); return t*t*(3-2*t) }

// Quiet felt strike. The upper partials arrive first and die before the two strings separate.
function felt(at, key, gain, pan, span = 5) {
  for (const [ratio, level, sustain, width] of [
    [1,.642,1,-.08], [1.00165,.285,.85,.15], [2.0007,.54,.8,-.18], [3.004,.13,.65,.21],
    [4.003,.124,.61,-.15], [5.023,.036,.26,.05], [6.017,.033,.35,.17]
  ]) {
    const w = tau * hz(key) * ratio, phase = rand() * .75, duration = span * sustain
    add(at,duration,level*gain,pan+width,t => {
      const tail = exp(-5.25*t/duration) * smooth((duration-t)/.38)
      return (1-exp(-39*t)) * tail * sin(w*t+phase-.085*ratio*exp(-20*t))
    })
  }
  // The delayed octave floats above the felt, then recedes into the room.
  if (key >= 52) {
    const w = tau * hz(key)
    add(at+.21,span*1.13,gain*.186,.49-pan,t =>
      smooth(t/.61)*exp(-2.6*t/span)*smooth((span*1.13-t)/1.64) *
        (sin(w*2.0018*t+.16*sin(4.3*t))+.38*sin(w*3.0012*t+.08*sin(9.1*t))))
    add(at+.013,span*.85,gain*.126,.19+pan,t =>
      smooth(t/.063)*exp(-5.38*t/span)*smooth((span*.85-t)/.77)*(sin(w*2.00015*t)+.59*sin(w*4.001*t+.53)+.24*sin(w*6.003*t+.94)))
    add(at+.71,span,gain*.14,pan-.39,t =>
      (1-exp(-5*t))*exp(-4*t/span)*smooth((span-t)/1.4)*(sin(w*t)+.76*sin(w*1.997*t)))
  }
}

// Swelling, slightly detuned reeds. Each pair breathes in opposite directions.
function veil(at, key, gain, pan, length = 8.7) {
  for (const side of [-1,1]) {
    const w = tau * hz(key) * (1 + side * .00124), phase = rand()*2
    const delay = side > 0 ? .045 : 0
    add(at+delay,length,gain*.61,pan+.42*side,t => {
      const a = smooth(t / 1.45) * smooth((length-t) / (length*.59))
      const x = w*t + phase + .23*sin(3*t+phase) + .029*sin(26*t)
      const silk = .21+.14*sin(1.29*t+phase)
      return a*(.9+.1*cos(1.8*t+phase))*(.72*sin(x)+silk*sin(x*2+phase)+.111*sin(x*3+.2)+.093*sin(x*4))
    })
  }
}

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
function pulse(at, strength, pitch) {
  add(at,1.4,strength,0,t => smooth(t/.068)*exp(-4.6*t)*sin(tau*pitch*t-.55*exp(-6*t)))
}

if (bank) {
  // Two padded regions. Leave time for the room to decay between notes and for codec priming.
  felt(.25,64,.398,0,5.35)
  veil(8.25,55,.346,0,8.05)
} else {
  // A common tone over the changing bass keeps the four meetings in one continuous phrase.
  const chords = opening ? [
    [0,45,52,59,64], [5.85,41,48,55,60], [11.88,40,47,55,62], [17.64,36,48,55,62,64]
  ] : [
    [0,45,52,59,64], [5.88,41,48,55,60], [11.85,36,48,55,62], [17.91,38,50,57,60],
    [23.78,36,48,55,62,64]
  ]
  for (const [at,bass,...upper] of chords) {
    veil(at-.78,bass,.066,0,8.44)
    upper.forEach((n,i)=>veil(at-.91+.17*i,n,.032-.003*i,-.36+.231*i,8.85))
    felt(at+.03,bass,.045,0,5.48)
  }
  // The last phrase resolves through the ninth. Let the next image enter on the decay.
  const line = opening ? [
    [.66,64,.14], [2.92,59,.114], [4.63,55,.079], [7.09,57,.11],
    [9.36,64,.17], [11.43,62,.09], [13.94,59,.096], [16.22,67,.121],
    [17.74,64,.102], [19.57,62,.084], [20.64,60,.121]
  ] : [
    [.38,64,.138], [1.97,59,.102], [3.17,55,.093], [6.23,57,.133], [8.39,60,.101],
    [10.63,62,.076], [12.07,67,.119], [14.38,64,.128], [16.64,59,.11],
    [18.83,57,.115], [21.37,55,.077], [23.96,64,.121], [25.48,62,.081], [26.92,60,.137]
  ]
  for (const [i,[at,n,g]] of line.entries()) {
    const side = .19*sin(i*1.28+.74)
    felt(at,n,g,side)
    if (i%2===0) veil(at-.26,n+12,g*.118,-side,5.67)
  }
  // A single sustained upper line connects the cuts.
  for (const [at,n] of (opening ? [[10.62,71],[14.1,69],[20.37,67]]
                                : [[4.71,71],[8.65,69],[13.46,67],[17.69,64],[22.08,62],[26.63,67]])) {
    veil(at-.33,n,.018,.22,5.31)
  }
  const bloom = opening ? 9.36 : 2.94, greeting = opening ? 16.22 : 8.22
  for (const side of [-1,1]) {
    air(-2.2,bloom+3,.058,side*.87,.029,.59)
    air(bloom-1.16,4.67,.055,side*.84,.14,.32)
    air(greeting-1.8,3.44,.057,side*.76,.063,.58)
    air(seconds-7,7,.047,side*.8,.094,.47)
  }
  for (const t of opening ? [2.2,4.01] : [.47,memory ? .92 : 1.73]) pulse(t,.041,84)
  for (const [i,t] of (opening ? [5.81,7.1,8.43] : [1.32,1.88,2.34]).entries()) {
    const pan = i%2 ? .35 : -.33
    for (let k=0;k<3;k++) air(t+rand()*.066,.085+rand()*.074,(.035-.006*k)*(memory ? .73 : 1),pan,.46,.15)
    felt(t+.02,[76,71,72][i],.017,pan,1.57)
  }
  pulse(bloom,.084,65.41)
  veil(bloom-.78,72,.028,-.14,5.4)
  felt(greeting,76,.025,.23,4.4)
  // Water under a paw, with the weight below the rustle. No pitched chime per stride.
  // The new cut moves onto moss at nine seconds. Its landings there come from the game.
  const steps = memory ? [5.01,5.283,5.947,6.194,6.386,6.56,6.737,6.928,7.18]
    : opening ? [11.4,12.6,13.8,18.06,18.74,19.43]
    : [6.36,6.57,6.79,7.01,7.24,7.55,9.61,10.17,10.75,11.3]
  for (const [i,t] of steps.entries()) {
    const pan = memory ? (t<6 ? 0 : -.43+.055*(i-3)) : opening ? .06 : t<8 ? -.36+.035*i : .09
    // The puppy takes six quick steps over the same water as the child.
    const weight = memory && t>6 ? .57 : 1
    air(t,.238,.074*weight,pan,.036,.27)
    air(t+.041,.184,.018*weight,pan,.132,.28)
  }
}

// Damped reflections, with slightly different lengths on the two sides of the room.
function hall(a,b,taps) {
  const tail = new Float32Array(frames)
  for (const n of taps) {
    const delay = new Float32Array(n)
    let lp = 0
    for (let i=0,j=0;i<frames;i++,j=(j+1)%n) {
      const y=delay[j]
      lp += .254*(y-lp)
      tail[i] += y*.11
      delay[j] = a[i]*.71+b[i]*.29+.866*lp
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
  const fade=bank ? smooth(t/.08)*smooth(abs(t-8)/.68)*smooth((seconds-t)/.8)
    : smooth(t/.74)*smooth((seconds-t)/1.95)
  const gain=(bank ? .90 : 1.28)*fade
  const left=gain*tanh(1.22*(L[i]+lRoom[i]))
  const right=gain*tanh(1.22*(R[i]+rRoom[i]))
  peak=max(peak,abs(left),abs(right))
  wav.writeInt16LE(round(32767*left),44+4*i)
  wav.writeInt16LE(round(32767*right),46+4*i)
}
assert(peak>.22 && peak<.9, 'Unexpected sample peak '+peak)
writeFileSync(process.argv[2]??'first-light.wav',wav)
