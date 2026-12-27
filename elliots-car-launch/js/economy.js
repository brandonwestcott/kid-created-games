// Coins, prices, upgrades and car evolutions. Change numbers here to rebalance the game,
// then run `node tools/playtest.mjs` to see how many launches things take.

export const BALANCE = {
  price: { sling: 500, car: 500, income: 600 },   // cost of the first upgrade
  grow: { sling: 1.28, car: 1.28, income: 1.3 }, // each level costs this much more
  income: 5,            // coins per metre at level 1
  incomeGrow: 1.17,     // income gets this much bigger each level
};

// Every 5 car levels the car evolves: part, part, new car, part, part, new car...
export const CARS = [       // paint = main colour, trim = lower panels and roof
  { name: 'Red Racer', paint: 0xc80a0a, trim: 0x15171c, parts: ['Spoiler', 'Glider Wings'] },
  { name: 'Yellow Stinger', paint: 0xffae00, trim: 0x101114, parts: ['Spoiler', 'Gold Wheels'] },
  { name: 'Blue Bolt', paint: 0x0648d8, trim: 0xd5dbe3, parts: ['Big Wings', 'Sparkle Trail'] },
  { name: 'Silver Comet', paint: 0xb9c3cf, trim: 0xb00f16, parts: ['Mega Wings', 'Gold Wheels'] },
  { name: 'Purple Phantom', paint: 0x5a12c8, trim: 0x0c0a14, parts: ['Giant Wings', 'Rainbow Trail'] },
];
export const SLINGS = [
  { name: 'Rope', color: 0xb98b52 }, { name: 'Rubber', color: 0xff5a4d }, { name: 'Super Stretchy', color: 0x9b4dff },
  { name: 'Gold', color: 0xffc928 }, { name: 'Lightning', color: 0x5fe8ff }, { name: 'Rainbow', color: 0xff6ad5 },
];

export const price = (kind, level) => Math.round(BALANCE.price[kind] * Math.pow(BALANCE.grow[kind], level - 1));
export const incomeOf = level => BALANCE.income * Math.pow(BALANCE.incomeGrow, level - 1);

// What the car looks like at a level.
export function carLook(level) {
  const step = Math.floor((level - 1) / 5), last = CARS.length * 3 - 1, capped = Math.min(step, last);
  const tier = Math.floor(capped / 3), parts = CARS[tier].parts.slice(0, capped % 3);
  return { tier, parts, car: CARS[tier], step };
}
export function slingLook(level) {
  const step = Math.min(Math.floor((level - 1) / 5), SLINGS.length - 1);
  return { ...SLINGS[step], step };
}

// How upgrades change the physics.
export function stats(levels) {
  const c = levels.car - 1, s = levels.sling - 1;
  return {
    launch: 42 + 42 * (1 - Math.exp(-s / 28)),      // metres per second at full pull
    roll: .58 + .57 * Math.exp(-c / 17),             // slowing down from rolling
    drag: .0011 + .0017 * Math.exp(-c / 30),        // slowing down from air
    glide: .5 * (1 - Math.exp(-c / 28)),            // wings: how much of gravity is cancelled when falling
    steady: 1 + 1.6 * (1 - Math.exp(-c / 15)),      // keeps the car level in the air, so it lands on its wheels
  };
}

// 950 -> "950", 2110 -> "2.11K", 4800000 -> "4.8M"
export function short(n) {
  if (n < 1000) return String(Math.floor(n));
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp'];
  let u = -1;
  while (n >= 999.5 && u < units.length - 1) { n /= 1000; u++; }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1') + units[u];
}

// ---------- resume code ----------
// Carries the three upgrade levels to another device, e.g. "0C08-09F3". Not secret, just handy.
// Base 32 without I, L, O and U so it is easy to read out loud: 2 characters per level + 2 to catch typos.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', ORDER = ['sling', 'car', 'income'], MAX = 1023;
const two = n => ABC[n >> 5] + ABC[n & 31];
const check = l => (l[0] * 31 + l[1] * 337 + l[2] * 701 + 5) % 1021;
export function makeCode(levels) {
  const l = ORDER.map(k => Math.min(levels[k], MAX)), c = l.map(two).join('') + two(check(l));
  return c.slice(0, 4) + '-' + c.slice(4);
}
// Gives back { sling, car, income }, or null if the code has a mistake in it.
export function readCode(text) {
  const c = text.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[\s-]/g, '');
  if (c.length !== 8 || [...c].some(x => !ABC.includes(x))) return null;
  const n = [0, 2, 4, 6].map(i => ABC.indexOf(c[i]) * 32 + ABC.indexOf(c[i + 1])), l = n.slice(0, 3);
  return l.some(x => x < 1) || check(l) !== n[3] ? null : Object.fromEntries(ORDER.map((k, i) => [k, l[i]]));
}

const KEY = 'elliots-car-launch-v1';
export function fresh() { return { coins: 0, best: 0, runs: 0, levels: { sling: 1, car: 1, income: 1 }, muted: false }; }
export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)), f = fresh();
    if (!d || !d.levels) return f;
    for (const k of Object.keys(f.levels)) f.levels[k] = Math.max(1, Math.floor(+d.levels[k]) || 1);
    for (const k of ['coins', 'best', 'runs']) f[k] = Math.max(0, +d[k] || 0);
    f.muted = !!d.muted;
    return f;
  } catch { return fresh(); }
}
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private browsing: just don't save */ } }
