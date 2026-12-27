// Coins, prices, upgrades and car evolutions. Change numbers here to rebalance the game,
// then run `node tools/playtest.mjs` to see how many launches things take.

export const BALANCE = {
  price: { sling: 500, car: 500, income: 600, rocket: 50000 },   // cost of the first upgrade (rockets arrive late, when coins are plentiful)
  grow: { sling: 1.28, car: 1.28, income: 1.3, rocket: 1.28 }, // each level costs this much more
  income: 5,            // coins per metre at level 1
  incomeGrow: 1.17,     // income gets this much bigger each level
};

// Every 5 car levels the car evolves: engine, wings, new car, engine, wings, new car...
// "has" is what a car already comes with, so nothing is lost when a new car arrives. Engines change the speed, not the look.
export const CARS = [       // paint = main colour, trim = lower panels and roof
  { name: 'Red Racer', paint: 0xc80a0a, trim: 0x15171c, has: [], parts: ['Engine 1', 'Glider Wings'] },
  { name: 'Yellow Stinger', paint: 0xffae00, trim: 0x101114, has: ['Spoiler', 'Glider Wings'], parts: ['Engine 2', 'Big Wings'] },
  { name: 'Blue Bolt', paint: 0x0648d8, trim: 0xd5dbe3, has: ['Gold Wheels', 'Big Wings'], parts: ['Engine 3', 'Mega Wings'] },
  { name: 'Silver Comet', paint: 0xb9c3cf, trim: 0xb00f16, has: ['Gold Wheels', 'Mega Wings', 'Sparkle Trail'], parts: ['Engine 4', 'Giant Wings'] },
  { name: 'Purple Phantom', paint: 0x5a12c8, trim: 0x0c0a14, has: ['Gold Wheels', 'Giant Wings', 'Rainbow Trail'], parts: ['Engine 5', 'Super Wings'] },
];
export const SLINGS = [
  { name: 'Rope', color: 0xb98b52 }, { name: 'Rubber', color: 0xff5a4d }, { name: 'Super Stretchy', color: 0x9b4dff },
  { name: 'Gold', color: 0xffc928 }, { name: 'Lightning', color: 0x5fe8ff }, { name: 'Rainbow', color: 0xff6ad5 },
];

// Rockets: from this car level on, a maths problem before the launch earns one rocket for that run.
export const ROCKET_AT = 20;
export const rocketsOpen = levels => levels.car >= ROCKET_AT;

export const price = (kind, level) => Math.round(BALANCE.price[kind] * Math.pow(BALANCE.grow[kind], level - 1));
export const incomeOf = level => BALANCE.income * Math.pow(BALANCE.incomeGrow, level - 1);

// What the car looks like at a level.
export function carLook(level) {
  const step = Math.floor((level - 1) / 5), last = CARS.length * 3 - 1, capped = Math.min(step, last);
  const tier = Math.floor(capped / 3), parts = CARS[tier].parts.slice(0, capped % 3);
  // Newest first, so the biggest wings win. engine = how many engines we have had so far (0 = none yet).
  return { tier, parts, all: [...parts].reverse().concat(CARS[tier].has), car: CARS[tier], step, engine: tier + (parts.length ? 1 : 0) };
}
export function slingLook(level) {
  const step = Math.min(Math.floor((level - 1) / 5), SLINGS.length - 1);
  return { ...SLINGS[step], step };
}

// How upgrades change the physics.
export function stats(levels) {
  const c = levels.car - 1, s = levels.sling - 1, engine = carLook(levels.car).engine;
  return {
    launch: 42 + 42 * (1 - Math.exp(-s / 28)),      // metres per second at full pull
    roll: .88 + .39 * Math.exp(-c / 16),             // slowing down from rolling
    drag: .0011 + .0017 * Math.exp(-c / 30),        // slowing down from air
    // The engine keeps the car at this speed (metres per second) until its fuel (seconds of pushing) runs out.
    // Every engine is a big step, and every car level after the first engine adds a little more.
    engineSpeed: engine ? 15 + engine * 3 + c * .25 : 0,
    fuel: engine ? .8 + engine * .6 + c * .2 : 0,
    glide: .5 * (1 - Math.exp(-c / 28)),            // wings: how much of gravity is cancelled when falling
    air: 9 + 9 * (1 - Math.exp(-c / 15)),           // steering strength while flying
    steady: 1 + 1.6 * (1 - Math.exp(-c / 15)),      // keeps the car level in the air, so it lands on its wheels
    rocketTime: 2.5 + 12 * (1 - Math.exp(-((levels.rocket || 1) - 1) / 30)),   // seconds one rocket burns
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
// Carries the four upgrade levels and roughly the best distance to another device, e.g. "CFB-AAB-ACH". Not secret, just handy.
// Letters only (easy on a tablet), big or small, shown in threes. Without the dashes, CFBAABACH, the order is slingshot, car, coins, rocket:
//   CFBA  one letter per upgrade, A=1 ... Z=26
//   ABAC  how many 26s to add to each, A=0 ... Z=25, so car F+B = 6 + 26 = level 32
//   H     best distance, A=0 ... Z=25: this many steps of (all four levels added up) x 4 m. Rounded down, so never further than the real one.
const ORDER = ['sling', 'car', 'income', 'rocket'], BEST_STEP = 4, MAX_LEVEL = 26 * 26;
const letter = n => String.fromCharCode(65 + n), value = x => x.charCodeAt(0) - 65;
const bestStep = levels => ORDER.reduce((n, k) => n + levels[k], 0) * BEST_STEP;
export function makeCode({ levels, best }) {
  const l = Object.fromEntries(ORDER.map(k => [k, Math.min(levels[k], MAX_LEVEL)])), all = f => ORDER.map(k => letter(f(l[k] - 1))).join('');
  return (all(n => n % 26) + all(n => Math.floor(n / 26)) + letter(Math.min(25, Math.floor(best / bestStep(l))))).match(/.{3}/g).join('-');
}
// Gives back { levels: { sling, car, income, rocket }, best }, or null if it is not a whole code.
export function readCode(text) {
  const c = text.toUpperCase().replace(/[\s-]/g, '');
  if (!/^[A-Z]{9}$/.test(c)) return readOldCode(c);
  const levels = Object.fromEntries(ORDER.map((k, i) => [k, value(c[i]) + 1 + value(c[i + 4]) * 26]));
  return { levels, best: value(c[8]) * bestStep(levels) };
}
// Older codes had 12 letters, or 14 with a rocket level: 2 per level, 4 for the exact distance, 2 to catch typos. No vowels.
const ABC = 'BCDFGHJKLMNPQRSTVWXYZ', number = t => [...t].reduce((n, x) => n * ABC.length + ABC.indexOf(x), 0);
function readOldCode(c) {
  const t = c.slice(0, -2);
  if ((c.length !== 12 && c.length !== 14) || [...c].some(x => !ABC.includes(x))) return null;
  if ([...t].reduce((n, x, i) => n + ABC.indexOf(x) * (i * 17 + 5), 7) % 439 !== number(c.slice(-2))) return null;
  const [sling, car, income] = [0, 2, 4].map(i => number(t.slice(i, i + 2))), rocket = t.length > 10 ? number(t.slice(10)) : 1;
  return Math.min(sling, car, income, rocket) < 1 ? null : { levels: { sling, car, income, rocket }, best: number(t.slice(6, 10)) };
}

const KEY = 'elliots-car-launch-v1';
export function fresh() { return { coins: 0, best: 0, runs: 0, levels: { sling: 1, car: 1, income: 1, rocket: 1 }, muted: false }; }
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
