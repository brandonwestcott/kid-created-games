// Every sound is made here with Web Audio: no sound files.
let ctx, out, wind, windGain, roll, rollGain, jetNoise, jetGain, muted = false;

export function unlock() {                     // browsers only allow sound after a tap
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : .5;
  const squash = ctx.createDynamicsCompressor(); out.connect(squash); squash.connect(ctx.destination);
  [wind, windGain] = loop('bandpass', 700); [roll, rollGain] = loop('lowpass', 160); [jetNoise, jetGain] = loop('lowpass', 900);
}
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : .5, ctx.currentTime, .02); }

let noiseBuf;
function noise() {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n;
}
function loop(type, freq) {
  const n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.value = freq; g.gain.value = 0; n.connect(f); f.connect(g); g.connect(out); n.start();
  return [f, g];
}
function tone(freq, dur, { type = 'sine', vol = .3, to, at = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02);
}
function puff(dur, freq, vol = .4, to = freq / 3, type = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  n.connect(f); f.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + dur + .02);
}
const chord = (notes, gap, opt) => notes.forEach((n, i) => tone(n, .5, { type: 'triangle', vol: .22, at: i * gap, ...opt }));

export const sfx = {
  click: () => tone(520, .08, { type: 'square', vol: .08 }),
  ratchet: p => tone(180 + p * 380, .05, { type: 'square', vol: .12 }),
  launch: p => { puff(.7, 2600, .6, 200); tone(140, .5, { type: 'sawtooth', vol: .25, to: 700 * (.5 + p) }); tone(70, .35, { vol: .6, to: 40 }); },
  land: a => { puff(.2, 420, Math.min(.6, .2 + a * .15), 80); tone(95, .18, { vol: Math.min(.5, .2 + a * .1), to: 45 }); },
  hit: p => { const v = Math.min(.6, p / 22); puff(.25, 1500, v, 150); tone(150, .2, { type: 'square', vol: v * .5, to: 50 }); },
  bash: rock => { puff(.35, rock ? 900 : 3200, .55, 200); tone(rock ? 90 : 210, .2, { type: 'triangle', vol: .4, to: 60 }); },
  rocket: () => { puff(1, 400, .7, 3500); tone(60, .9, { type: 'sawtooth', vol: .3, to: 260 }); },
  hop: () => tone(240, .25, { type: 'triangle', vol: .3, to: 620 }),
  splash: () => { puff(.9, 1800, .7, 250); tone(420, .35, { vol: .25, to: 90 }); },
  land_new: () => chord([523, 659, 784], .09),
  record: () => chord([523, 659, 784, 1047, 1319], .1, { vol: .26 }),
  count: k => tone(500 + k * 700, .05, { type: 'triangle', vol: .12 }),
  paid: () => chord([784, 988, 1175, 1568], .06),
  buy: () => { tone(440, .12, { type: 'triangle', vol: .3 }); tone(660, .2, { type: 'triangle', vol: .3, at: .08 }); },
  no: () => tone(200, .15, { type: 'triangle', vol: .2, to: 150 }),
  evolve: () => { chord([392, 494, 587, 784, 988, 1175], .13, { vol: .25 }); puff(1, 600, .2, 6000, 'bandpass'); },
  tada: () => { chord([523, 659, 784, 1047], 0, { vol: .2 }); chord([2093, 2637, 3136], .08, { vol: .08, at: .1 }); puff(.4, 5000, .25, 900); },
};
export function jet(on) {                       // the roar while a rocket burns
  if (!ctx) return;
  jetGain.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, on ? .08 : .2); jetNoise.frequency.setTargetAtTime(on ? 1100 : 300, ctx.currentTime, .2);
}
export function rolling(speed, onGround) {      // wind and tyre noise follow the speed
  if (!ctx) return;
  windGain.gain.setTargetAtTime(Math.min(.28, speed * speed / 6500), ctx.currentTime, .1); wind.frequency.setTargetAtTime(400 + speed * 22, ctx.currentTime, .1);
  rollGain.gain.setTargetAtTime(onGround ? Math.min(.5, speed / 45) : 0, ctx.currentTime, .05); roll.frequency.setTargetAtTime(90 + speed * 5, ctx.currentTime, .1);
}
