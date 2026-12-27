// The world. Pure maths with no graphics or physics in it, so the game, the physics and the
// test player all agree on exactly the same track. The same seed always gives the same track.
//
// Directions: the car drives toward -Z, so "s" (metres travelled) = -z. +X is right.

export const CHUNK = 50;        // metres per piece of world
export const ROW = 2;           // metres between terrain rows
export const ROAD = 4.6;        // half the road width
export const DECK = 7.6;        // half a bridge's width: wider than the road, so it is easy to hit at speed
// Sideways positions of terrain points, measured from the middle of the road.
export const COLS = (() => {
  const half = [0, 1.6, 3.2, 4.6, 5.8, 7.4, 9.5, 12, 15, 19, 24, 30, 38, 48, 60, 74, 90];
  return [...half.slice(1).reverse().map(v => -v), ...half];
})();

// ---------- small helpers ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}

// ---------- lands ----------
// ground/ground2 blend with noise, hill colours the high valley sides.
// grip and roll: how the off-road ground feels (roll = how much it slows you down).
export const LANDS = {
  meadow: { name: 'Meadow', ground: 0x9ad62e, ground2: 0x7fc31f, hill: 0x8f9a86, road: 0xb4b8c4, sky: 0x9cc4ff, fog: 0xe6f1ff, water: 0x2a9fd0, roll: 1.5,
    trees: ['tree_default', 'tree_oak', 'tree_fat'], rocks: ['rock_largeA', 'rock_largeC'], tufts: ['grass_large', 'flower_redA', 'flower_yellowA'] },
  river: { name: 'River Woods', ground: 0x86cf3a, ground2: 0x5fb23a, hill: 0x7f8f88, road: 0xb4b8c4, sky: 0x8fc0ff, fog: 0xdff0ff, water: 0x2592c8, roll: 1.5,
    trees: ['tree_oak', 'tree_pineRoundC', 'tree_default'], rocks: ['rock_tallC', 'rock_largeC'], tufts: ['grass_large', 'flower_purpleA'] },
  beach: { name: 'Sunny Beach', ground: 0xf4d58a, ground2: 0xeac06e, hill: 0xe2b468, road: 0xc9c4b8, sky: 0x86d0ff, fog: 0xfff3da, water: 0x23b8cf, roll: 2.0,
    trees: ['tree_palmTall', 'tree_palmBend', 'tree_palmDetailedTall'], rocks: ['rock_largeA'], tufts: ['grass_large'] },
  canyon: { name: 'Red Canyon', ground: 0xe8935c, ground2: 0xd97b48, hill: 0xb85c38, road: 0xc2a898, sky: 0xffc995, fog: 0xffe6cd, water: 0x2f98a8, roll: 1.7,
    trees: ['cactus_tall'], rocks: ['rock_tallA', 'rock_tallH', 'rock_tallC'], tufts: ['grass_large'] },
  snow: { name: 'Snowy Mountain', ground: 0xf3f8ff, ground2: 0xdbe8f8, hill: 0xa9bace, road: 0xa8b4c8, sky: 0x8fb6e8, fog: 0xeef5ff, water: 0x4fa8dc, roll: 1.2,
    trees: ['snow_tall', 'snow_round'], rocks: ['rock_tallC', 'rock_largeC'], tufts: [], snowy: true },
  candy: { name: 'Candy Land', ground: 0xffb3dc, ground2: 0xff9ad0, hill: 0xc79bff, road: 0xfff0f8, sky: 0xffc6ec, fog: 0xfff0fa, water: 0x8a5a3a, roll: 1.4,
    trees: ['lolly', 'gumdrop'], rocks: ['gumdrop'], tufts: ['flower_purpleA', 'flower_yellowA'], tint: 0xff8fd0 },
  autumn: { name: 'Autumn Forest', ground: 0xd9b23c, ground2: 0xc98f2e, hill: 0x9a7350, road: 0xb0a596, sky: 0xffd9a0, fog: 0xfff0d8, water: 0x2f8fae, roll: 1.5,
    trees: ['tree_default_fall', 'tree_oak_fall', 'tree_fat_fall'], rocks: ['rock_largeA', 'rock_tallH'], tufts: ['grass_large', 'flower_redA'] },
  moon: { name: 'Moon Valley', ground: 0x8f86c9, ground2: 0x786eb6, hill: 0x5a5296, road: 0xc4c0e8, sky: 0x1d1950, fog: 0x4a4390, water: 0x52e0d0, roll: 1.2,
    trees: ['crystal'], rocks: ['rock_tallH', 'crystal'], tufts: [], tint: 0xb0a8e8, night: true },
};
// Hand-ordered start, then endless lands of 250 m each.
const FIRST_LANDS = [[0, 'meadow'], [150, 'river'], [350, 'beach'], [550, 'canyon'], [800, 'snow'], [1000, 'candy'], [1250, 'autumn'], [1500, 'moon'], [1750, 'beach']];

// Hand-shaped hills for the first 1,000 m: [metres, height].
const FIRST_HILLS = [
  [-80, 3], [-30, .3], [-12, 0], [3, 0], [15, 1.7], [18, -3.2], [44, -11], [80, -11.6], [112, -10.8], [140, -12.8], [162, -13.4],
  [186, -10.8], [212, -15], [240, -16], [268, -14.4], [300, -17.6], [330, -16.4], [362, -20], [392, -18.2],
  [424, -22], [454, -20], [488, -24], [520, -22.3], [556, -27], [590, -25.4], [622, -29.5], [650, -29], [712, -29.6],
  [738, -30.4], [770, -40], [806, -42], [838, -39.8], [874, -45], [906, -42.8], [942, -48], [966, -45.6], [1000, -54],
];
// Rivers: start, end. The road crosses on a bridge; everything else is water.
const FIRST_RIVERS = [[172, 202], [654, 708]];

export class Track {
  constructor(seed = 7) {
    this.seed = seed;
    // The hills are the only thing that moves the car after launch. Climbs are kept gentler than drops,
    // because a steep climb would act like a wall and stop every slow car at the same spot.
    let y = FIRST_HILLS[0][1];
    this.pts = FIRST_HILLS.map(([s, h], i) => {
      const step = i ? h - FIRST_HILLS[i - 1][1] : 0;
      // Each drop and the climb after it share a size, so smaller hills mix with big ones.
      const size = s > 212 ? [1, 1.35, .75, 1.2, .8, 1.3, 1][Math.floor((i - 13) / 2) % 7] : 0;
      const grow = 1 + .35 * clamp((s - 400) / 600, 0, 1);         // taller the further you go
      y += size ? step * (step > 0 ? 1.9 : 1.4) * size * grow : s > 100 ? step * (step > 0 ? .45 : .8) : step;
      return [s, y];
    });
    this.rivers = [];
    this.lands = FIRST_LANDS.map(([s, id]) => ({ s, id }));
    this.r = rng(seed * 7919);
    this.nextRiver = 1130; this.zip = 5;
    this.chunks = new Map();
    for (const [a, b] of FIRST_RIVERS) this.addRiver(a, b);
  }

  addRiver(a, b, low = Math.min(this.h(a), this.h(b))) {
    this.rivers.push({ a, b, water: low - 2.4 });
  }

  // Make sure the endless part exists up to s.
  extend(s) {
    const { pts, r } = this;
    while (pts[pts.length - 1][0] < s + 200) {
      const [s0, h0] = pts[pts.length - 1];
      // Far away the valley gets flatter, so going further always takes better upgrades.
      const far = clamp((s0 - 1000) / 2200, 0, 1);
      if (s0 >= this.nextRiver) {           // a run-up, bridge, then a drop
        pts.push([s0 + 24, h0 - 2], [s0 + 74, h0 - 5], [s0 + 86, h0 - 5.6]);     // slopes down a little, so nobody gets stranded
        this.addRiver(s0 + 24, s0 + 74, h0 - 5);
        this.nextRiver = s0 + 380 + r() * 260; this.lastHill = 'river'; this.zip = Math.max(2, this.zip);
        continue;
      }
      // Hills get wilder the further you go, and you never know what is behind the next ridge.
      // Never two small ones in a row, and always a big drop after a river, to bring the speed back.
      const wild = clamp((s0 - 900) / 2200, 0, 1), big = lerp(1, 1.75, wild);
      let kinds = ['ripple', 'hill', 'hill', 'plunge', 'cliff', 'double', 'plunge'];
      if (wild > .3) kinds.push('cliff', 'double', 'plunge', 'steps');
      kinds = this.lastHill === 'river' ? ['plunge', 'cliff'] : kinds.filter(k => k !== this.lastHill);
      const kind = kinds[Math.floor(r() * kinds.length)]; this.lastHill = kind;
      let s = s0, y = h0; // An imaginary upgraded car drives along as we build. "zip" is its speed, counted as the height it could coast up.
      // A climb is never higher than its zip allows, so any ridge can be crossed. Far away the climbs use up more of it.
      const to = (ds, dy) => {
        const lost = ds * (lerp(.046, .042, far) + .0032 * this.zip), spare = this.zip - lost;
        if (dy > 0) dy = Math.min(dy, Math.max(.3, spare * lerp(.7, .95, far)));
        this.zip = Math.max(1, spare - dy); s += ds; y += dy; pts.push([s, y]);
      };
      // How high to climb after falling d metres: always less than the drop, or slow cars would never get over.
      const climb = d => { const up = Math.max(.6, (d - 2) * lerp(.4 + r() * .45, .72 + r() * .35, far)); to(18 + up * 3.4 + r() * 8, up); };
      if (kind === 'ripple') { const d = 2.4 + r() * 1.6; to(20 + r() * 8, -d); climb(d); }
      if (kind === 'hill') { const d = (5 + r() * 4) * big; to(26 + d * 1.4, -d); climb(d); }
      if (kind === 'plunge') { const d = (9 + r() * 5) * big; to(32 + d * 1.5, -d); climb(d); }
      if (kind === 'cliff') { const d = (6 + r() * 3) * big; to(9 + d * .9, -d); to(26 + r() * 14, -1.6); climb(d * .9); }           // flat, then the road just falls away
      if (kind === 'double') { const d = (7 + r() * 3) * big; to(28 + d, -d); to(20, d * .28); to(15, -d * .22); to(20 + d, d * .24); }     // two humps close together
      if (kind === 'steps') { for (let k = 0; k < 3; k++) { to(11, -(2.6 + r() * 1.8) * big * .8); to(17 + r() * 6, -.4); } }
    }
    const ids = Object.keys(LANDS);
    while (this.lands[this.lands.length - 1].s < s + 600) {
      const last = this.lands[this.lands.length - 1];
      const choices = ids.filter(i => i !== last.id && i !== 'river');
      this.lands.push({ s: last.s + 250, id: choices[Math.floor(r() * choices.length)] });
    }
  }

  // Height of the road.
  h(s) {
    if (s + 190 > this.pts[this.pts.length - 1][0] && s > 800) this.extend(s);
    return this.hill(s);
  }
  hill(s) {
    const p = this.pts;
    if (s <= p[0][0]) return p[0][1];
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] <= s) lo = m; else hi = m; }
    const slope = i => (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
    const tan = i => {
      if (i <= 0 || i >= p.length - 1) return 0;
      const a = slope(i - 1), b = slope(i);
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    };
    const L = p[hi][0] - p[lo][0], t = (s - p[lo][0]) / L, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[lo][1] + (t3 - 2 * t2 + t) * L * tan(lo) + (-2 * t3 + 3 * t2) * p[hi][1] + (t3 - t2) * L * tan(hi);
  }

  // Sideways position of the middle of the road.
  cx(s) { return smooth(110, 330, s) * (23 * Math.sin((s - 50) / 84) + 9 * Math.sin(s / 47)); }
  heading(s) { return (this.cx(s + 1) - this.cx(s - 1)) / 2; }     // sideways metres per metre

  riverAt(s, pad = 0) { this.extend(s); return this.rivers.find(r => s > r.a - pad && s < r.b + pad); }

  // Height of the land (not counting bridges). off = sideways distance from the road's middle.
  ground(s, off) {
    const d = Math.abs(off), edge = Math.max(0, d - 8);
    const n = noise(s / 38 + 50, off / 30 + 90) - .5, n2 = noise(s / 11 + 7, off / 11 + 3) - .5;
    let wall = .02 * Math.pow(edge, 1.88) * (.75 + noise(s / 70 + (off > 0 ? 300 : 0), 5) * .7);
    wall += n * Math.min(edge * .32, 12) + n2 * Math.min(edge * .06, 1.2);
    let y = this.h(s) + wall;
    const r = this.rivers.find(v => s > v.a - 1 && s < v.b + 1);
    if (r) {
      const dip = smooth(r.a, r.a + 7, s) * (1 - smooth(r.b - 17, r.b, s));
      y = lerp(y, r.water - 3 + n2 + wall * .06, dip);
    }
    return y;
  }
  // Height of whatever you would land on, bridges included.
  surface(s, off) {
    const g = this.ground(s, off);
    return Math.abs(off) <= DECK && this.rivers.some(v => s > v.a && s < v.b) ? Math.max(g, this.h(s)) : g;
  }

  landIndex(s) { this.extend(s); let i = 0; while (i + 1 < this.lands.length && this.lands[i + 1].s <= s) i++; return i; }
  // The land here, the one before it, and how far we have blended between them.
  landMix(s) {
    const i = this.landIndex(s), l = this.lands[i], prev = this.lands[Math.max(0, i - 1)];
    return { a: LANDS[prev.id], b: LANDS[l.id], t: i ? smooth(0, 36, s - l.s) : 1, index: i };
  }

  // Everything standing in piece number i of the world. Remembered so it is only made once.
  chunk(i) {
    let c = this.chunks.get(i);
    if (c) return c;
    const s0 = i * CHUNK, s1 = s0 + CHUNK;
    this.extend(s1 + 100);
    const r = rng(this.seed * 1000 + i * 77 + 5);
    c = { i, s0, s1, solids: [], tufts: [] };
    const place = (s, off, sink = 0) => ({ x: this.cx(s) + off, y: this.ground(s, off) - sink, z: -s });
    const land = s => { const m = this.landMix(s); return r() < m.t ? m.b : m.a; };

    // Trees and rocks: never on the road, thicker further up the sides.
    const count = i < 0 ? 10 : 15;
    for (let k = 0; k < count; k++) {
      const s = s0 + r() * CHUNK, side = r() < .5 ? -1 : 1;
      const off = side * (13 + Math.pow(r(), 1.2) * 47);
      if (this.riverAt(s, 3) || (s < 26 && s > -30 && Math.abs(off) < 13)) continue;
      const L = land(s), rock = r() < .22, type = rock ? L.rocks[Math.floor(r() * L.rocks.length)] : L.trees[Math.floor(r() * L.trees.length)];
      const scale = rock ? 2.2 + r() * 2.6 : type === 'cactus_tall' ? 4 + r() * 3 : 4.4 + r() * 2.6;
      c.solids.push({ type, rock, ...place(s, off, .15), rot: r() * 6.28, scale, off, tint: L.tint, snowy: L.snowy });
    }
    // Now and then a boulder close to the road, to steer around.
    if (i >= 6 && r() < .1) {
      const s = s0 + 8 + r() * 34, off = (r() < .5 ? -1 : 1) * (5.4 + r() * 2);
      if (!this.riverAt(s, 14)) {
        const L = land(s); c.solids.push({ type: L.rocks[0], rock: true, ...place(s, off, .1), rot: r() * 6.28, scale: 2 + r(), off, tint: L.tint, snowy: L.snowy });
      }
    }
    for (let k = 0; k < 130; k++) {
      const s = s0 + r() * CHUNK, off = (r() < .5 ? -1 : 1) * (5.6 + Math.pow(r(), 1.6) * 34);
      if (this.riverAt(s, 1)) continue;
      const L = land(s); if (!L.tufts.length) continue;
      const type = r() < .75 ? L.tufts[0] : L.tufts[Math.floor(r() * L.tufts.length)];
      c.tufts.push({ type, ...place(s, off, .05), rot: r() * 6.28, scale: 2 + r() * 1.8, tint: L.tint });
    }

    this.chunks.set(i, c);
    return c;
  }

  // Terrain points for piece i: used for both the picture and the physics so they always match.
  terrain(i) {
    const rows = CHUNK / ROW + 1, n = COLS.length, pos = new Float32Array(rows * n * 3);
    let p = 0;
    for (let a = 0; a < rows; a++) {
      const s = i * CHUNK + a * ROW, cx = this.cx(s);
      for (const off of COLS) { pos[p++] = cx + off; pos[p++] = this.ground(s, off); pos[p++] = -s; }
    }
    const idx = new Uint32Array((rows - 1) * (n - 1) * 6);
    p = 0;
    for (let a = 0; a < rows - 1; a++) for (let b = 0; b < n - 1; b++) {
      const v = a * n + b;
      idx[p++] = v; idx[p++] = v + 1; idx[p++] = v + n;
      idx[p++] = v + 1; idx[p++] = v + n + 1; idx[p++] = v + n;
    }
    return { pos, idx, rows, cols: n };
  }

  // A bridge: deck plus low side rails that rise gently out of the ground, so nothing hits a blunt end.
  bridge(r) {
    const a = r.a - 8, b = r.b + 8, n = Math.round((b - a) / ROW), pos = [], idx = [];
    const W = DECK, prof = [[-W - .5, -1], [-W - .5, 1], [-W, 1], [-W, 0], [W, 0], [W, 1], [W + .5, 1], [W + .5, -1]];
    for (let k = 0; k <= n; k++) {
      const s = a + (b - a) * k / n, up = Math.min(smooth(a, r.a, s), 1 - smooth(r.b, b, s));
      const deck = .06 * up;            // sits just above the road where they overlap
      for (const [o, e] of prof) pos.push(this.cx(s) + o, this.h(s) + deck + (e > 0 ? up * .85 : e < 0 ? -.9 * up - .1 : 0) - (up === 0 ? .1 : 0), -s);
    }
    const m = prof.length;
    for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
      const j2 = (j + 1) % m, v = k * m + j, w = k * m + j2;
      idx.push(v, w, v + m, w, w + m, v + m);
    }
    return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  }
}
