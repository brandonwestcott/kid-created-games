// Every screen at iPhone sizes in WebKit (Safari's engine): checks nothing spills or overlaps, and saves screenshots.
// Needs PW (a playwright-core that matches the installed WebKit) and serve.mjs running. node iphone.mjs [size,size]
import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path';
const { webkit } = createRequire(process.env.PW + '/')('playwright-core'), K = 'elliots-car-launch-v1';
const OUT = process.env.OUT || path.join(os.tmpdir(), 'car-launch-shots'); fs.mkdirSync(OUT, { recursive: true });
// Width, height, then safe areas (top, sides, bottom) for notches. Short heights = Safari's bars showing.
const SIZES = { se1: [320, 454], se: [375, 547], mini: [375, 629], i15: [393, 659], max: [430, 739], home: [393, 852, 59, 0, 34], land: [734, 331, 0, 59, 21], landse: [667, 331] };
const pick = process.argv[2]?.split(','), b = await webkit.launch(); let bad = 0;

const check = () => {       // runs in the page: buttons and text that leave the screen, overlap, or do not fit
  const R = e => e.getBoundingClientRect(), name = e => e.id || e.className || e.textContent, seen = e => R(e).width && getComputedStyle(e).visibility !== 'hidden' && !e.closest('#loading');
  const cover = ['sure', 'grownup', 'math', 'result'].map(i => document.getElementById(i)).find(e => !e.classList.contains('hide'));
  const all = [...(cover || document).querySelectorAll('button, a.round, input, #start, #title, #wallet, #carName, #problem, .level, .name, .cost b')].filter(seen), out = [];
  const scrolls = cover?.id === 'grownup', text = e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  for (const e of all) {
    const r = R(e); if (r.left < -.5 || r.right > innerWidth + .5 || (!scrolls && (r.top < -.5 || r.bottom > innerHeight + .5))) out.push('off screen: ' + name(e));
    if (e.matches('.name, .cost b, #rocket b, #double, #next, #pad button')) { const t = text(e), o = R(e.matches('.cost b') ? e.parentElement : e); if (t.left < o.left - .5 || t.right > o.right + .5) out.push('text does not fit: ' + name(e) + ' ' + e.textContent); }
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [x, y] = [all[i], all[j]]; if (x.contains(y) || y.contains(x)) continue; const p = x.matches('.name') ? text(x) : R(x), q = y.matches('.name') ? text(y) : R(y);
    if ((x.matches('.level') && y.matches('.card')) || (y.matches('.level') && x.matches('.card'))) continue;
    if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`overlap: ${name(x)} / ${name(y)}`);
  }
  return out;
};
async function one(n) {
  const [w, h, top = 0, side = 0, bottom = 0] = SIZES[n], c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage();
  const say = (s, list) => { if (list.length) bad++; console.log(list.length ? 'FAIL' : 'PASS', `${n} ${w}x${h}: ${s}`, [...new Set(list)].join(' | ')); };
  const look = async s => { await p.waitForTimeout(450); say(s, await p.evaluate(check)); await p.screenshot({ path: `${OUT}/iphone-${n}-${s}.png` }); }, tap = id => p.evaluate(id => document.getElementById(id).click(), id);
  const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.route('**/style.css', async r => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace(/env\(safe-area-inset-(\w+)\)/g, (_, k) => ({ top, bottom }[k] ?? side) + 'px') }); });
  const start = async levels => { await p.evaluate(([K, levels]) => localStorage.setItem(K, JSON.stringify({ coins: 5.23e6, best: 12700, runs: 40, levels })), [K, levels]); await p.reload(); await p.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 40000 }); await p.waitForTimeout(900); };
  try {
    await p.goto('http://127.0.0.1:8792/elliots-car-launch/index.html');
    await start({ sling: 128, car: 19, income: 122, rocket: 1 }); await look('three');
    await start({ sling: 128, car: 119, income: 122, rocket: 125 }); await look('menu');
    await tap('rocket'); await p.evaluate(() => { document.getElementById('mathText').textContent = '888 + 888'; for (const x of '8888') document.querySelector(`#pad button:nth-child(8)`).click(); document.getElementById('mathText').textContent = '888 + 888'; }); await look('maths'); await tap('mathSkip');
    await tap('reset'); await look('settings'); await tap('startOver'); await tap('sureCheck'); await look('sure'); await tap('sureNo'); await tap('keep');
    await p.evaluate(() => { carGame.sim.giveRocket(); }); await p.keyboard.down('ArrowDown'); await p.waitForTimeout(1200); await p.keyboard.up('ArrowDown'); await p.waitForTimeout(900); await look('run');
    await p.evaluate(() => carGame.sim.finish()); await p.waitForTimeout(2300); await look('result');
  } catch (e) { errs.push(e.message.split('\n')[0]); }
  say('no errors', errs); await c.close();
}
const todo = Object.keys(SIZES).filter(n => !pick || pick.includes(n));
await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));     // three at a time
await b.close(); process.exit(bad ? 1 : 0);
