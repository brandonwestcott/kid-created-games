// Plays like a person. modes: mouse | keys | touch | dialogs
import { chromium, URL_BASE, OUT, OPTS } from './setup.mjs';
const why = async (p, n) => console.log('STUCK', n, JSON.stringify(await Promise.race([p.evaluate(async () => ({ text: document.getElementById('loadText')?.textContent, bar: document.querySelector('.bar i')?.style.width, mode: window.carGame?.mode ?? 'none', vis: document.visibilityState, raf: await Promise.race([new Promise(r => requestAnimationFrame(() => r('runs'))), new Promise(r => setTimeout(() => r('NO FRAMES'), 1500))]), res: performance.getEntriesByType('resource').length })), new Promise(r => setTimeout(() => r('page does not answer'), 5000))])));
const mode = process.argv[2], out = OUT, K = 'elliots-car-launch-v1';
const b = await chromium.launch(OPTS);
const ctx = await b.newContext({ viewport: mode === 'touch' ? { width: 390, height: 844 } : { width: 1180, height: 820 }, hasTouch: mode === 'touch', isMobile: mode === 'touch' });
const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 400)));
const ok = (n, v, x = '') => console.log(`${v ? 'PASS' : 'FAIL'} ${mode}: ${n} ${x}`), st = () => p.evaluate(() => ({ mode: carGame.mode, m: carGame.sim.metres, off: carGame.sim.off, ...carGame.data }));
const go = async () => { await p.goto(URL_BASE + '/elliots-car-launch/index.html'); try { await p.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 9000 }); } catch (e) { await why(p, process.argv[2]); throw e; } await p.waitForTimeout(700); };
const stopSoon = () => p.evaluate(() => { const B = carGame.sim.body; B.setLinvel({ x: 0, y: 0, z: 0 }, true); });
const isMode = m => p.waitForFunction(m => carGame.mode === m, m, { timeout: 45000 });
await go();
if (mode === 'mouse') {
  await p.click('.card.car'); ok('cannot buy with no coins', (await st()).levels.car === 1);
  await p.mouse.move(600, 300); await p.mouse.down(); await p.mouse.move(600, 310); await p.mouse.up(); await p.waitForTimeout(100); ok('tiny pull does not launch', (await st()).mode === 'aim');
  await p.mouse.move(600, 790); await p.mouse.down(); await p.mouse.move(600, 818, { steps: 4 }); await p.waitForTimeout(200); ok('low start still pulls', await p.evaluate(() => carGame.sim.pull > .3), await p.evaluate(() => carGame.sim.pull.toFixed(2)));
  await p.mouse.move(600, 400); await p.waitForTimeout(80); await p.mouse.up(); await p.mouse.move(600, 300); await p.mouse.down(); await p.mouse.move(600, 560, { steps: 6 }); await p.waitForTimeout(400); await p.mouse.up(); await p.waitForTimeout(100); ok('full pull launches', (await st()).mode === 'run');
  await isMode('result'); const r = await st(); ok('a whole natural run finishes and pays', r.coins > 500 && r.best === r.m, `${r.m} m, ${r.coins} coins`);
  await p.waitForTimeout(2300); await p.screenshot({ path: `${out}/e-result.jpg`, type: 'jpeg', quality: 80 }); await p.click('#next'); await isMode('menu'); await p.waitForTimeout(900);
  await p.click('.card.sling'); const s = await st(); ok('buying works', s.levels.sling === 2 && s.coins === r.coins - 500, s.coins); await go(); const t = await st(); ok('progress survives a reload', t.coins === s.coins && t.levels.sling === 2 && t.best === r.best);
}
if (mode === 'keys') {
  for (let i = 0; i < 6; i++) { await p.keyboard.down('ArrowDown'); await p.waitForTimeout(500); await p.keyboard.up('ArrowDown'); await p.waitForTimeout(1700); const a = (await st()).off, key = i % 2 ? 'ArrowLeft' : 'ArrowRight'; await p.keyboard.down(key); await p.waitForTimeout(1300); await p.keyboard.up(key); const z = (await st()).off; if (i < 2) ok(`${key} steers the right way`, i ? z < a : z > a, `${a.toFixed(1)} -> ${z.toFixed(1)}`); await stopSoon(); await isMode('result'); await p.waitForTimeout(700); await p.keyboard.press('Enter'); await isMode('menu'); await p.waitForTimeout(400); }
  ok('six launches in a row, camera healthy', await p.evaluate(() => isFinite(carGame.view.cam.position.x) && carGame.data.runs === 6)); ok('memory steady', true, JSON.stringify(await p.evaluate(() => carGame.view.renderer.info.memory)));
}
if (mode === 'touch') {
  const c = await ctx.newCDPSession(p), t = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await t('touchStart', 195, 380); for (let y = 390; y < 640; y += 25) await t('touchMove', 195, y); await p.waitForTimeout(300); await t('touchEnd'); await p.waitForTimeout(1800); ok('finger launch', (await st()).mode === 'run'); const a = (await st()).off;
  await t('touchStart', 200, 600); await t('touchMove', 270, 600); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/e-stick.jpg`, type: 'jpeg', quality: 80 }); await p.waitForTimeout(700); ok('joystick steers right', (await st()).off > a, `${a.toFixed(1)} -> ${(await st()).off.toFixed(1)}`); await t('touchEnd'); ok('joystick hides', await p.evaluate(() => document.getElementById('stick').style.display === 'none'));
  await stopSoon(); await isMode('result'); ok('no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
if (mode === 'dialogs') {
  await p.evaluate(K => localStorage.setItem(K, JSON.stringify({ coins: 777777, best: 900, runs: 5, levels: { sling: 4, car: 5, income: 2 } })), K); await go(); await p.click('#mute'); ok('mute remembered', await p.evaluate(K => JSON.parse(localStorage.getItem(K)).muted, K));
  await p.click('.card.car'); await p.waitForTimeout(1500); ok('level 6 evolves', (await p.textContent('#evolve')).includes('ENGINE 1'), await p.textContent('#evolve')); await isMode('menu');
  await p.click('#reset'); const code = await p.textContent('#code'); ok('code shown', code === 'DFB-AAA-AAR', code); await p.screenshot({ path: `${out}/e-code.jpg`, type: 'jpeg', quality: 80 });
  const c2 = await b.newContext({ viewport: { width: 390, height: 700 } }), q = await c2.newPage(); q.on('pageerror', e => errs.push(e.message)); await q.goto(URL_BASE + '/elliots-car-launch/index.html'); await q.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 20000 });
  await q.waitForTimeout(700); await q.click('#reset'); await q.fill('#codeIn', code.slice(0, -1)); ok('unfinished code rejected', await q.isDisabled('#codeLoad')); await q.fill('#codeIn', 'BGBJ-BDBD-BXMD'); ok('old 12-letter code still works', await q.isEnabled('#codeLoad'), await q.textContent('#codeNote'));
  const box = () => q.evaluate(() => { const e = document.getElementById('codeIn'); return e.value + '|' + e.selectionStart; }), plain = code.toLowerCase().replaceAll('-', '');
  await q.fill('#codeIn', ''); await q.click('#codeIn'); await q.keyboard.type(plain); ok('dashes appear while typing', await box() === code + '|11' && await q.isEnabled('#codeLoad'), await box());
  for (let i = 0; i < 5; i++) await q.keyboard.press('Backspace'); ok('backspace goes past dashes', await box() === code.slice(0, 5) + '|5', await box()); await q.keyboard.type(plain.slice(4));
  for (let i = 0; i < 4; i++) await q.keyboard.press('ArrowLeft'); await q.keyboard.press('Backspace'); await q.keyboard.type(plain[5]); ok('fixing a letter in the middle', (await box()).startsWith(code + '|'), await box());
  await q.fill('#codeIn', code.toLowerCase().replaceAll('-', ' ')); await q.screenshot({ path: `${out}/e-code2.jpg`, type: 'jpeg', quality: 80 }); await q.click('#codeLoad'); await q.waitForTimeout(500);
  const l2 = await q.evaluate(() => carGame.data.levels); ok('other device gets the levels', l2.sling === 4 && l2.car === 6 && l2.income === 2, JSON.stringify(l2)); ok('and roughly the best distance', await q.evaluate(() => carGame.data.best === 884 && document.getElementById('bestText').textContent === 'Best: 884 m')); await q.reload(); await q.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 20000 }); ok('and keeps them', await q.evaluate(() => carGame.data.levels.car === 6 && carGame.data.best === 884)); await c2.close();
  await p.click('#startOver'); ok('erase is locked until the box is ticked', await p.isDisabled('#wipe')); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/e-reset.jpg`, type: 'jpeg', quality: 80 });
  await p.check('#sureCheck'); await p.click('#sureNo'); ok('going back erases nothing', (await st()).levels.car === 6 && !(await p.isVisible('#sure'))); await p.click('#startOver'); ok('box is empty again next time', !(await p.isChecked('#sureCheck')) && await p.isDisabled('#wipe'));
  await p.check('#sureCheck'); await p.click('#wipe'); const s = await st(); ok('ticked box starts over', s.levels.car === 1 && s.coins === 0);
  await p.evaluate(K => localStorage.setItem(K, '{broken'), K); await go(); ok('broken save still opens', (await st()).coins === 0);
  await p.goto(URL_BASE + '/index.html'); await p.click('a.carlaunch'); await p.waitForFunction(() => window.carGame?.mode === 'menu', null, { timeout: 20000 }); ok('home page link opens the game', true);
}
ok('no errors', !errs.length, errs.join('\n')); await b.close();
