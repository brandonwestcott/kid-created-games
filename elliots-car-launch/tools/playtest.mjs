// An automatic player for checking the balance. Not used by the game itself.
//   node tools/playtest.mjs career [seed] [launches]   play from scratch, buying the cheapest upgrade each time
//   node tools/playtest.mjs levels [1,10,30] [x]   average distance at those upgrade levels (x: compare one card 6 levels ahead)
//   node tools/playtest.mjs rockets [20,30] [1,10]   what a rocket adds, at those levels and rocket levels
//   node tools/playtest.mjs trace [sling] [car] [seed]   one run, printed every half second
import R from '../lib/rapier/rapier.mjs';
import { Track, rng, clamp } from '../js/track.js';
import { Sim, STEP } from '../js/sim.js';
import { stats, rocketsOpen, price, incomeOf, short, fresh } from '../js/economy.js';

await R.init();
const track = new Track();

// Steers like a six-year-old: roughly along the road, a bit late, with wobbles.
// rocket: 'early' lights it 2 seconds in, 'late' when the car has slowed down.
export function run(levels, seed, onStep, rocket) {
  const r = rng(seed), sim = new Sim(R, track, stats(levels));
  sim.setPull(.85 + r() * .15, (r() - .5) * .3); if (rocket) sim.giveRocket(); sim.launch();
  let steer = 0, ends = 'stopped'; const seen = {};
  for (let i = 0; i < 60 * 240 && sim.state === 'run'; i++) {
    if (i % 18 === 0) {
      const s = -sim.body.translation().z;
      const v = sim.body.linvel(), off = sim.off ?? 0, drift = Math.atan2(v.x, -v.z) - Math.atan(track.heading(s));
      const want = -off * .1 - drift * 2 + (r() - .5) * .7;
      steer = Math.abs(want) < .2 ? 0 : clamp(want, -1, 1);
    }
    if (rocket && sim.t > (rocket === 'early' ? 2 : 4) && (rocket === 'early' || sim.speed < 12)) sim.fireRocket();
    sim.step(steer);
    onStep?.(sim, i);
    for (const e of sim.drain()) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'splash') ends = 'water'; }
  }
  const out = { m: sim.metres, t: sim.t, ends, seen, air: sim.maxAir };
  sim.free(); return out;
}

const [mode = 'career', ...a] = process.argv.slice(2);
if (mode === 'zoom') {            // zoom <sling> <car> <seed>: every tick in detail around each crash
  let log = [], after = 0, shown = 0;
  run({ sling: +a[0], car: +a[1], income: 1 }, +a[2], s => {
    const p = s.body.translation(), q = s.body.rotation(), v = s.body.linvel(), up = 1 - 2 * (q.x * q.x + q.z * q.z), nose = 2 * (q.w * q.x - q.y * q.z);
    log.push(`${s.t.toFixed(2)} ${(-p.z).toFixed(0)}m off ${(s.off ?? 0).toFixed(1)} high ${(p.y - track.surface(-p.z, s.off ?? 0) - .9).toFixed(2)} v ${Math.hypot(v.x, v.z).toFixed(1)} vy ${v.y.toFixed(1)} up ${up.toFixed(2)} nose ${nose.toFixed(2)} wheels ${s.wheels} ${s.events.filter(e => e.type !== 'coin').map(e => e.type + (e.power ? e.power.toFixed(1) : '')).join(' ')}`);
    if (s.events.some(e => ['hit', 'hop'].includes(e.type)) && !after && shown < 3) { after = 24; shown++; console.log('---'); log.slice(-14).filter((_, i) => i % 2 || i > 11).forEach(l => console.log(l)); }
    else if (after) { after--; if (after % 4 === 0) console.log(log[log.length - 1]); }
  });
} else if (mode === 'trace') {
  const out = run({ sling: +a[0] || 1, car: +a[1] || 1, income: 1 }, +a[2] || 1, (s, i) => {
    const big = s.events.find(e => e.type === 'hit' || e.type === 'hop'); if (big) console.log('   **', big.type, (big.power || 0).toFixed(1)); if (i % 30) return; const p = s.body.translation();
    console.log(`${s.t.toFixed(1)}s ${(-p.z).toFixed(0)}m off ${(s.off ?? 0).toFixed(1)} y+${(p.y - track.surface(-p.z, s.off ?? 0)).toFixed(1)} v ${s.speed.toFixed(1)} wheels ${s.wheels}`);
  });
  console.log(out);
} else if (mode === 'rockets') {
  const N = 20, list = (t, d) => (t || d).split(',').map(Number);
  for (const L of list(a[0], '20,30')) for (const [when, r] of [[null, 1], ...list(a[1], '1,10,30').flatMap(r => [['early', r], ['late', r]])]) {
    const d = [...Array(N)].map((_, i) => run({ sling: L, car: L, income: 1, rocket: r }, i * 13 + 3, null, when)), avg = f => (d.reduce((x, y) => x + f(y), 0) / N).toFixed(0);
    console.log(`level ${L} ${when ? `rocket ${r} ${when}` : 'no rocket'}: mean ${avg(x => x.m)} m  [${d.map(x => x.m).sort((x, y) => x - y).join(' ')}]  ${avg(x => x.t)}s  water ${d.filter(x => x.ends === 'water').length}`);
  }
} else if (mode === 'levels') {
  const N = 10, only = a[0]?.split(',').map(Number);      // e.g. `levels 1,10,30` to test just those
  for (const L of only || [1, 3, 6, 10, 20, 30, 45, 60]) for (const [s, c] of a[1] ? [[L + 6, L], [L, L + 6]] : [[L, L]]) {
    const d = [...Array(N)].map((_, i) => run({ sling: s, car: c, income: 1 }, i * 13 + 3)), ms = d.map(x => x.m).sort((x, y) => x - y);
    const avg = f => (d.reduce((x, y) => x + f(y), 0) / N).toFixed(0);
    console.log(`s${s} c${c}: mean ${avg(x => x.m)}  [${ms.join(' ')}]  ${avg(x => x.t)}s max ${Math.max(...d.map(x => x.t)).toFixed(0)}s  water ${d.filter(x => x.ends === 'water').length}  hops ${d.reduce((x, y) => x + (y.seen.hop || 0), 0)}`);
  }
} else {
  const seed = +a[0] || 1, g = fresh(), t0 = Date.now(); let play = 0, dry = 0;
  for (let n = 1; n <= (+a[1] || 30); n++) {
    const o = run(g.levels, seed * 1000 + n, null, rocketsOpen(g.levels) && 'late'), pay = Math.round(o.m * incomeOf(g.levels.income));
    g.coins += pay; play += o.t + 6; const record = o.m > g.best; g.best = Math.max(g.best, o.m); let bought = '';
    for (;;) {
      const k = Object.keys(g.levels).filter(x => x !== 'rocket' || rocketsOpen(g.levels)).sort((x, y) => price(x, g.levels[x]) - price(y, g.levels[y]))[0], c = price(k, g.levels[k]);
      if (c > g.coins) break; g.coins -= c; g.levels[k]++; bought += k[0];
    }
    if (!bought) dry++;
    if (n < 13 || n % 5 === 0) console.log(`#${n} ${o.m}m${record ? '*' : ''} ${o.t.toFixed(0)}s ${o.ends} +${short(pay)} buys ${bought || '-'} -> s${g.levels.sling} c${g.levels.car} i${g.levels.income} r${g.levels.rocket}  (${(play / 60).toFixed(0)} min)`);
  }
  console.log(`best ${g.best}m, launches with nothing to buy: ${dry}`);
}
