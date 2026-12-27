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
// Carries the three upgrade levels and the best distance to another device, e.g. "BGBG-BFBC-CVDX". Not secret, just handy.
// Letters only, big or small. No vowels, so it never spells a word and I/O can't be mistaken for 1/0:
// 2 letters per level + 4 for the distance in metres + 2 to catch typos.
// Once the rocket is upgraded its level goes in too (14 letters). Without it the code is the older 12 letters, which still work.
const ABC = 'BCDFGHJKLMNPQRSTVWXYZ', ORDER = ['sling', 'car', 'income'], N = ABC.length;
const MAX_LEVEL = N ** 2 - 1, MAX_BEST = N ** 4 - 1;      // 440 and 194,480 m
const letters = (n, size) => { let t = ''; while (size--) { t = ABC[n % N] + t; n = Math.floor(n / N); } return t; };
const number = t => [...t].reduce((n, x) => n * N + ABC.indexOf(x), 0);
// Each place has its own weight and 439 is prime, so one wrong letter or two swapped letters always shows.
const check = t => letters([...t].reduce((n, x, i) => n + ABC.indexOf(x) * (i * 17 + 5), 7) % 439, 2);
export function makeCode({ levels, best }) {
  const t = ORDER.map(k => letters(Math.min(levels[k], MAX_LEVEL), 2)).join('') + letters(Math.min(Math.floor(best), MAX_BEST), 4)
    + (levels.rocket > 1 ? letters(Math.min(levels.rocket, MAX_LEVEL), 2) : '');
  return (t + check(t)).match(/.{1,4}/g).join('-');
}
// Gives back { levels: { sling, car, income, rocket }, best }, or null if the code has a mistake in it.
export function readCode(text) {
  const c = text.toUpperCase().replace(/[\s-]/g, ''), t = c.slice(0, -2);
  if ((c.length !== 12 && c.length !== 14) || [...c].some(x => !ABC.includes(x)) || check(t) !== c.slice(-2)) return null;
  const l = [0, 2, 4].map(i => number(t.slice(i, i + 2))), rocket = t.length > 10 ? number(t.slice(10)) : 1;
  return l.some(x => x < 1) || rocket < 1 ? null : { levels: { ...Object.fromEntries(ORDER.map((k, i) => [k, l[i]])), rocket }, best: number(t.slice(6, 10)) };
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
