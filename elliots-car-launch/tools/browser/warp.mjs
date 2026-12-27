// node warp.mjs <name> <w> <h> <saveJSON> <s:speed,...>  drops the car further down the track to look at each land
import { chromium, URL_BASE, OUT, OPTS } from './setup.mjs';
const why = async (p, n) => console.log('STUCK', n, JSON.stringify(await Promise.race([p.evaluate(async () => ({ text: document.getElementById('loadText')?.textContent, bar: document.querySelector('.bar i')?.style.width, mode: window.carGame?.mode ?? 'none', vis: document.visibilityState, raf: await Promise.race([new Promise(r => requestAnimationFrame(() => r('runs'))), new Promise(r => setTimeout(() => r('NO FRAMES'), 1500))]), res: performance.getEntriesByType('resource').length })), new Promise(r => setTimeout(() => r('page does not answer'), 5000))])));
const [name, w, h, saved, spots] = process.argv.slice(2), out = OUT;
const b = await chromium.launch(OPTS);
const p = await b.newPage({ viewport: { width: +w, height: +h } }); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 400))); p.on('requestfailed', r => errs.push('FAILED ' + r.url().split('/').pop() + ' ' + r.failure()?.errorText));
await p.addInitScript(s => localStorage.setItem('elliots-car-launch-v1', s), saved); await p.goto(URL_BASE + '/elliots-car-launch/index.html');
try { await p.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 9000 }); } catch (e) { await why(p, process.argv[2]); throw e; } await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${name}-menu.jpg`, type: 'jpeg', quality: 80 });
if (spots === 'buy') { for (const k of ['car', 'sling']) { await p.click(`.card.${k}`); for (const t of [700, 900]) { await p.waitForTimeout(t); await p.screenshot({ path: `${out}/${name}-${k}${t}.jpg`, type: 'jpeg', quality: 80 }); } await p.waitForTimeout(2600); } console.log(name, JSON.stringify(await p.evaluate(() => carGame.data)), errs); await b.close(); process.exit(); }
await p.keyboard.down('Space'); await p.waitForTimeout(900); await p.keyboard.up('Space'); await p.waitForTimeout(1200);
for (const q of spots.split(',')) { const [s, v] = q.split(':').map(Number);
  await p.evaluate(([s, v]) => { const g = carGame, t = g.track, B = g.sim.body; g.sim.state = 'run'; g.sim.best = s; g.sim.bestAt = g.sim.t; const a = Math.atan(t.heading(s)); B.setTranslation({ x: t.cx(s), y: t.h(s) + 1.2, z: -s }, true); B.setRotation({ x: 0, y: Math.sin(-a / 2), z: 0, w: Math.cos(a / 2) }, true); B.setLinvel({ x: Math.sin(a) * v, y: 0, z: -Math.cos(a) * v }, true); B.setAngvel({ x: 0, y: 0, z: 0 }, true); }, [s, v]);
  await p.waitForTimeout(1900); await p.screenshot({ path: `${out}/${name}-${s}.jpg`, type: 'jpeg', quality: 80 }); }
console.log(name, await p.evaluate(() => carGame.mode + ' ' + carGame.sim.metres), errs.length ? errs : 'no errors'); await b.close();
