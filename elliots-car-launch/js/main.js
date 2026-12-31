// Ties it all together: menu -> pull -> launch -> steer -> coins -> upgrades -> again!
import * as THREE from 'three';
import RAPIER from '../lib/rapier/rapier.mjs';
import { Track, clamp } from './track.js';
import { Sim, STEP } from './sim.js';
import { View } from './view.js';
import { BALANCE, load, save, fresh, price, incomeOf, stats, short, carLook, slingLook, rocketsOpen, makeCode, readCode } from './economy.js';
import { makeProblem } from './math.js';
import { sfx, unlock, setMuted, rolling, jet } from './audio.js';

const $ = id => document.getElementById(id), show = (el, on) => el.classList.toggle('hide', !on);
const track = new Track(); let data = load(), view, sim, mode = 'load', modeT = 0;
const keys = {}; let drag = null, steer = 0, pull = 0, aim = 0, notch = 0, acc = 0, last = 0, land = 0, passed = false, pay = null, busy = false;
const now = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, old = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() };

// ---------- screens ----------
function setMode(m) { mode = m; modeT = 0; document.body.classList.toggle('playing', m !== 'menu'); hint(''); if (m !== 'run') { $('stick').style.display = 'none'; rolling(0, false); jet(false); } drawRocket(); }
function hint(t) { if (t) $('hint').textContent = t; $('hint').classList.toggle('on', !!t); }
function banner(t) { const b = $('banner'); b.textContent = t; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
function replay(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }

// The rocket button: earn it on the menu with a maths problem, then tap the same button during the run.
function drawRocket() {
  const b = $('rocket'), r = sim?.rocket, look = !rocketsOpen(data.levels) ? '' : mode === 'menu' ? (r === 'ready' ? 'ready' : 'get') : mode === 'aim' ? (r === 'ready' ? 'ready' : '') : mode === 'run' ? { ready: 'go', on: 'on' }[r] || '' : '';
  b.className = look || 'hide'; if (!look) return;
  const text = { get: 'Get rocket!', ready: 'Ready!', go: 'BLAST!', on: 'Whoosh!' }[look];
  b.lastElementChild.textContent = text; b.setAttribute('aria-label', { get: 'Solve a maths problem to get a rocket', ready: 'Rocket ready', go: 'Fire the rocket', on: 'Rocket burning' }[look]);
}
function fireRocket() {
  if (mode !== 'run' || !sim.fireRocket()) return;
  sfx.rocket(); jet(true); hint(''); drawRocket();
}

function drawMenu() {
  document.querySelector('.card.rocket').classList.toggle('hide', !rocketsOpen(data.levels)); $('cards').classList.toggle('four', rocketsOpen(data.levels));
  $('rocketText').textContent = stats(data.levels).rocketTime.toFixed(1) + 's'; drawRocket();
  $('coins').textContent = short(data.coins);
  $('carName').textContent = carLook(data.levels.car).car.name;
  $('bestText').textContent = data.best ? `Best: ${data.best.toLocaleString('en-US')} m` : '';
  const m = incomeOf(data.levels.income) / BALANCE.income; $('incomeText').textContent = 'x' + (m < 100 ? m.toFixed(1) : short(m));
  $('bandArt').setAttribute('stroke', '#' + slingLook(data.levels.sling).color.toString(16).padStart(6, '0'));
  for (const c of document.querySelectorAll('.card')) {
    const k = c.dataset.kind, l = data.levels[k], cost = price(k, l), on = (l - 1) % 5 + 1;
    c.querySelector('.level').textContent = l; c.querySelector('.cost b').textContent = short(cost); c.classList.toggle('poor', cost > data.coins);
    c.querySelector('.pips').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('');
    c.setAttribute('aria-label', `Upgrade ${c.querySelector('.name').textContent}, level ${l}, costs ${short(cost)} coins`);
  }
}
function drawCar() { view.setCar(data.levels.car); view.portrait(data.levels.car, $('carArt')); }

function buy(card) {
  if (mode !== 'menu') return;
  unlock(); const k = card.dataset.kind, cost = price(k, data.levels[k]), closed = !rocketsOpen(data.levels);
  if (cost > data.coins) { sfx.no(); replay(card, 'nope'); return; }
  const before = { car: carLook(data.levels.car), sling: slingLook(data.levels.sling) };
  data.coins -= cost; data.levels[k]++; save(data); sfx.buy(); replay(card, 'bought'); drawMenu();
  sim.stats = stats(data.levels); sim.fuel = sim.stats.fuel;
  if (closed && rocketsOpen(data.levels)) return evolve('ROCKETS UNLOCKED!');
  if (k === 'car') { const a = carLook(data.levels.car); if (a.tier !== before.car.tier) evolve(`NEW CAR!\n${a.car.name}`); else if (a.parts.length !== before.car.parts.length) { const part = a.parts[a.parts.length - 1]; evolve(/Engine/.test(part) ? `${part.toUpperCase()}!\nMORE SPEED!` : `GOT ${part.toUpperCase()}!`); }; }
  if (k === 'sling') { view.setSling(data.levels.sling); const a = slingLook(data.levels.sling); if (a.step !== before.sling.step) { banner(`${a.name} Slingshot!`); sfx.tada(); view.confetti(pose.p); } }
}
function evolve(text) {
  setMode('evolve'); view.burst.visible = true; sfx.evolve();
  setTimeout(() => {
    drawCar(); view.confetti(pose.p); sfx.tada(); $('evolve').firstElementChild.innerText = text; show($('evolve'), true);
    setTimeout(() => { show($('evolve'), false); view.burst.visible = false; setMode('menu'); drawMenu(); }, 1900);
  }, 1000);
}

// ---------- a run ----------
function newRun() {
  sim?.free(); sim = new Sim(RAPIER, track, stats(data.levels));
  pull = aim = steer = 0; notch = 0; land = 0; passed = false; pay = null; drag = null; acc = 0;
  read(now); copy(old, now); copy(pose, now);
  view.reset(track, data.best); while (view.drawAround(track, 0, 20)); view.jumpCamera(pose.p);
  $('metres').textContent = ''; show($('result'), false); setMode('menu'); drawMenu();
}
const read = o => { const p = sim.body.translation(), q = sim.body.rotation(); o.p.set(p.x, p.y, p.z); o.q.set(q.x, q.y, q.z, q.w); };
const copy = (a, b) => { a.p.copy(b.p); a.q.copy(b.q); };

function startAim() { setMode('aim'); hint(data.runs < 3 ? 'Pull back… and let go!' : ''); }
function letGo() {
  if (pull < .12) { pull = aim = 0; sim.setPull(0, 0); read(now); copy(old, now); hint('Pull back further!'); return; }
  sim.launch(); setMode('run'); view.snap = 0; sfx.launch(pull); view.spray({ x: pose.p.x, y: pose.p.y - .5, z: pose.p.z + 2 }, 40, [0xffffff, 0xe8eef8], { speed: 8, up: 5, size: .5, life: .8, grav: 4 });
  if (sim.rocket === 'ready') hint('Tap the rocket for a BLAST!'); else if (data.runs < 4) hint('Hold and slide to steer!');
}
function finish() {
  const m = sim.metres, coins = Math.round(m * incomeOf(data.levels.income)), record = m > data.best && data.best > 0;
  data.runs++; data.best = Math.max(data.best, m); data.coins += coins; save(data);       // saved right away, even if the page is closed now
  pay = { m, coins, record, from: 0, to: coins, start: .8, shown: 0, done: false }; $('double').classList.toggle('hide', coins < 1); setMode('result');
  view.plantFlag(track, sim.best, sim.off || 0); if (record) { sfx.record(); view.confetti({ x: view.flag.position.x, y: view.flag.position.y + 2, z: view.flag.position.z }); }
  $('metres').textContent = ''; $('resMetres').textContent = m.toLocaleString('en-US') + ' m'; $('resCoins').lastElementChild.textContent = '0';
  $('newRecord').style.display = record ? '' : 'none';
}
function next() {
  if (mode !== 'result' || busy || modeT < .5 || problem) return;
  busy = true; sfx.click(); $('iris').classList.add('shut'); setTimeout(() => { newRun(); $('iris').classList.remove('shut'); replay($('wallet'), 'pop'); busy = false; }, 320);
}

// ---------- maths: solve one to get the run's coins again (after a run) or to earn a rocket (before it) ----------
let problem = null, forRocket = false, typed = '';
const waiting = { double: null, rocket: null };     // each button keeps its problem until it is solved, so "No thanks" does not swap it
// The first miss says try again, later ones show the hint
const missNote = () => !problem.misses ? '' : problem.misses > 1 ? problem.hint : 'So close! Try again!';
function drawMath(note = '') { $('mathText').textContent = problem.text; $('mathAnswer').textContent = typed || '?'; $('mathNote').textContent = note; }
function openMath() {
  forRocket = mode === 'menu'; if (busy || problem || (forRocket ? !rocketsOpen(data.levels) || sim.rocket !== 'none' : mode !== 'result')) return;
  $('mathTitle').textContent = forRocket ? 'Solve it to get a rocket!' : 'Solve it to double your money!';
  problem = waiting[forRocket ? 'rocket' : 'double'] ||= { ...makeProblem(), misses: 0 }; typed = ''; sfx.click(); show($('result'), false); show($('math'), true); document.activeElement?.blur(); drawMath(missNote());
}
function closeMath() { problem = null; show($('math'), false); show($('result'), mode === 'result'); }
function mathKey(k) {
  if (!problem) return;
  if (k === 'back') { typed = typed.slice(0, -1); sfx.click(); return drawMath(); }
  if (k !== 'ok') { if (typed.length < 4) typed += k; sfx.click(); return drawMath(); }
  if (!typed) return;
  if (+typed !== problem.answer) {                  // wrong answers cost nothing: try as often as you like, with a hint
    problem.misses++; typed = ''; sfx.no(); replay($('problem'), 'nope'); return drawMath(missNote());
  }
  waiting[forRocket ? 'rocket' : 'double'] = null;
  if (forRocket) { closeMath(); sim.giveRocket(); drawRocket(); sfx.tada(); banner('ROCKET READY!'); view.confetti(pose.p); return; }
  data.coins += pay.coins; save(data); closeMath(); $('double').classList.add('hide');
  Object.assign(pay, { from: pay.coins, to: pay.coins * 2, start: modeT, shown: 0, done: false });
  sfx.record(); banner('DOUBLE MONEY!'); view.confetti({ x: view.flag.position.x, y: view.flag.position.y + 2, z: view.flag.position.z });
}
for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok']) {
  const b = document.createElement('button'); b.textContent = { back: '⌫', ok: '✓' }[k] || k; b.className = k; b.setAttribute('aria-label', { back: 'Erase', ok: 'Check answer' }[k] || k);
  b.addEventListener('click', () => { mathKey(k); b.blur(); }); $('pad').append(b);
}
$('double').addEventListener('click', openMath); $('mathSkip').addEventListener('click', () => { sfx.click(); closeMath(); });

function events() {
  for (const e of sim.drain()) {
    if (e.type === 'land') { sfx.land(e.air); view.shake = Math.min(.5, e.air * .16); view.spray({ x: now.p.x, y: now.p.y - .7, z: now.p.z }, 14, [track.landMix(sim.s).b.ground2, 0xffffff], { speed: 6, up: 3, size: .35, life: .6, grav: 4 }); }
    else if (e.type === 'hit') { sfx.hit(e.power); view.shake = Math.min(.8, e.power * .05); view.spray(e, Math.min(24, e.power * 2), [0xffe14d, 0xffffff, 0xff9d2e], { speed: 8, up: 6, size: .2, life: .5 }); }
    else if (e.type === 'bash') { sfx.bash(e.rock); view.bash(e.solid, sim.body.linvel()); view.shake = .35; }
    else if (e.type === 'hop') { sfx.hop(); banner('Oopsie… HOP!'); }
    else if (e.type === 'splash') { sfx.splash(); banner('SPLASH!'); view.spray(e, 90, [0xffffff, 0x9be4ff, 0x4fc3f0], { speed: 8, up: 14, size: .4, life: 1.3 }); }
    else if (e.type === 'rocket') { view.shake = .7; banner('BLAST OFF!'); }
    else if (e.type === 'burnout') { jet(false); drawRocket(); }
    else if (e.type === 'done') finish();
  }
}

function tick(dt) {
  modeT += dt;
  if (mode === 'aim') {
    if (keys.pull) pull = Math.min(1, pull + dt * 1.3);
    if (pull > 0 && !drag) aim = clamp(aim + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * dt * 1.6, -1, 1);
    sim.setPull(pull, aim); read(now); copy(old, now); const n = Math.floor(pull * 12); if (n > notch) sfx.ratchet(pull); notch = n;
  } else if (mode === 'run' || mode === 'result') {
    const k = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); if (steer || k) if (modeT > (sim.rocket === 'ready' ? 2.5 : .6)) hint('');
    acc = Math.min(acc + dt, .1);
    while (acc >= STEP) { acc -= STEP; copy(old, now); sim.step(mode === 'run' ? (k || steer) : 0); read(now); }
    events();
    if (mode === 'run') {
      $('metres').textContent = sim.metres.toLocaleString('en-US') + ' m'; rolling(sim.speed || 0, sim.wheels > 0);
      const l = track.landIndex(sim.s || 0); if (l > land) { land = l; banner(`${track.landMix(sim.s).b.name}!`); sfx.land_new(); }
      if (!passed && data.best > 30 && sim.best > data.best) { passed = true; view.record.visible = false; banner('NEW RECORD!'); sfx.record(); view.confetti({ x: now.p.x, y: now.p.y + 1, z: now.p.z - 6 }); }
      if (sim.rocket === 'on') $('rocket').style.setProperty('--left', sim.burn / sim.stats.rocketTime);
      if (modeT > 6) hint('');
    } else if (modeT > (sim.wet ? 1 : .7)) {
      show($('result'), !problem);
      if (!pay.done) {
        const t = clamp((modeT - pay.start) / 1.1, 0, 1), v = pay.from + (pay.to - pay.from) * (1 - Math.pow(1 - t, 3)); if (Math.floor(t * 18) > pay.shown) { pay.shown = Math.floor(t * 18); sfx.count(t); }
        $('resCoins').lastElementChild.textContent = short(v); if (t >= 1) { pay.done = true; sfx.paid(); }
      }
    }
  }
}

let slow = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const real = (t - last) / 1000; last = t; const dt = clamp(real, 0, .05);
  if (real < .2 && !document.hidden) { slow += real; if (++frames === 90) { if (slow / 90 > .024) view.easier(); slow = frames = 0; } }
  tick(dt);
  const a = clamp(acc / STEP, 0, 1); if (mode === 'run' || mode === 'result') { pose.p.lerpVectors(old.p, now.p, a); pose.q.slerpQuaternions(old.q, now.q, a); } else copy(pose, now);
  // On the menu the car drops in from the sky with a little squash
  if (mode === 'menu' && modeT < .7) { const h = modeT < .35 ? 5 * (1 - (modeT / .35) ** 2) : -.16 * Math.sin((modeT - .35) / .35 * Math.PI); pose.p.y += h; }
  if (mode === 'evolve') { pose.p.y += Math.min(1, modeT * 2) * 1.1; }
  view.drawAround(track, -pose.p.z, 1); view.frame(dt, sim, pose, mode, track);
}

// ---------- touch, mouse and keys ----------
const canvas = $('game');
canvas.addEventListener('pointerdown', e => {
  unlock(); if (drag || busy) return; if (e.pointerType === 'mouse' && e.button) return;
  if (mode === 'menu') startAim();
  if (mode === 'aim') drag = { id: e.pointerId, x: e.clientX, y: e.clientY, reach: clamp(innerHeight - e.clientY - 14, 60, Math.min(innerHeight, 800) * .27) };   // starting low on the screen still allows a full pull
  else if (mode === 'run') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, steer: true }; const s = $('stick'); s.style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; s.firstElementChild.style.transform = ''; }
  else if (mode === 'result') { if (pay.done) next(); else if (modeT > 1) modeT = 99; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
});
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.steer) { steer = Math.abs(dx) < 6 ? 0 : clamp(dx / 52, -1, 1); $('stick').firstElementChild.style.transform = `translateX(${steer * 42}px)`; }
  else if (mode === 'aim') { pull = clamp(dy / drag.reach, 0, 1); aim = clamp(-dx / (Math.min(innerWidth, 900) * .28), -1, 1); }
});
const up = e => { if (!drag || drag.id !== e.pointerId) return; const was = drag; drag = null; steer = 0; $('stick').style.display = 'none'; if (!was.steer && mode === 'aim') letGo(); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const KEYS = { ArrowUp: 'fire', w: 'fire', W: 'fire', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'pull', ' ': 'pull', s: 'pull', S: 'pull' };
addEventListener('keydown', e => {
  if (!$('grownup').classList.contains('hide')) return;
  if (problem) {                                    // number keys work too
    const k = /^[0-9]$/.test(e.key) ? e.key : { Enter: 'ok', Backspace: 'back' }[e.key];
    if (e.key === 'Escape') closeMath(); else if (k && !(k === 'ok' && e.target.closest?.('#math button'))) { e.preventDefault(); mathKey(k); }
    return;
  }
  const k = KEYS[e.key]; if (!k && e.key !== 'Enter') return; if (e.target.closest?.('button, a') && [' ', 'Enter'].includes(e.key)) return;
  e.preventDefault(); unlock(); if (e.repeat) return;
  if (mode === 'result' && (k === 'pull' || e.key === 'Enter')) return next();
  if (mode === 'run' && (e.key === ' ' || k === 'fire')) return fireRocket();
  if (k) keys[k] = true; if (k === 'pull' && mode === 'menu') startAim();
});
addEventListener('keyup', e => { const k = KEYS[e.key]; if (!k) return; const was = keys[k]; keys[k] = false; if (k === 'pull' && was && mode === 'aim' && !drag) letGo(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('resize', () => { view?.resize(); });
addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => { buy(c); c.blur(); }));
$('next').addEventListener('click', next);
// Fires on touch-down: a second finger (the first one is steering) does not always make a click.
$('rocket').addEventListener('pointerdown', () => { unlock(); fireRocket(); });
$('rocket').addEventListener('click', () => { unlock(); $('rocket').blur(); if (mode === 'menu') openMath(); else fireRocket(); });
const drawMute = () => { $('mute').textContent = data.muted ? '🔇' : '🔊'; setMuted(data.muted); };
$('mute').addEventListener('click', () => { unlock(); data.muted = !data.muted; save(data); drawMute(); $('mute').blur(); });

// Resume code: shows this device's code, and loads one from another device
let found = null;
function checkCode() {
  const text = $('codeIn').value; found = readCode(text); $('codeLoad').disabled = !found;
  $('codeNote').textContent = found ? `Slingshot ${found.levels.sling} · Car ${found.levels.car} · Coins ${found.levels.income}${found.levels.rocket > 1 ? ` · Rocket ${found.levels.rocket}` : ''} · Best ${found.best.toLocaleString('en-US')} m` : [12, 14].includes(text.replace(/[\s-]/g, '').length) ? 'Hmm, that code is not right yet. Check each letter!' : '';
}
function loadCode() {
  if (!found) return;
  data.levels = { ...found.levels }; data.best = Math.max(data.best, found.best); save(data);      // never lose a longer record made here
  show($('grownup'), false); view.setSling(data.levels.sling); newRun(); drawCar(); sfx.tada(); view.confetti(pose.p); banner('Welcome back!');
}
// Puts the dashes in while typing, and keeps the cursor next to the same letter
function tidyCode() {
  const el = $('codeIn'), clean = t => t.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 14);
  const n = clean(el.value.slice(0, el.selectionStart)).length, text = (clean(el.value).match(/.{1,3}/g) || []).join('-');
  if (text !== el.value) { el.value = text; const at = n + Math.floor(Math.max(0, n - 1) / 3); el.setSelectionRange(at, at); }
  checkCode();
}
$('codeIn').addEventListener('input', tidyCode); $('codeLoad').addEventListener('click', loadCode);
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') loadCode(); });
$('codeCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('code').textContent); $('codeCopy').textContent = 'Copied!'; }
  catch { getSelection().selectAllChildren($('code')); $('codeCopy').textContent = 'Selected'; }        // copying is blocked on some devices
  setTimeout(() => { $('codeCopy').textContent = 'Copy'; }, 1500);
});

// Settings. Starting over asks again in its own pop-up, and the box must be ticked first
$('reset').addEventListener('click', () => { $('code').textContent = makeCode(data); $('codeIn').value = ''; checkCode(); show($('sure'), false); show($('grownup'), true); });
$('keep').addEventListener('click', () => show($('grownup'), false));
$('startOver').addEventListener('click', () => { $('sureCheck').checked = false; $('wipe').disabled = true; show($('sure'), true); $('sureNo').focus(); });
$('sureCheck').addEventListener('change', () => { $('wipe').disabled = !$('sureCheck').checked; });
$('sureNo').addEventListener('click', () => { show($('sure'), false); $('startOver').focus(); });
$('wipe').addEventListener('click', () => { data = { ...fresh(), muted: data.muted }; save(data); show($('sure'), false); show($('grownup'), false); view.setSling(1); drawCar(); newRun(); });

// ---------- go! ----------
(async () => {
  try {
    view = new View(canvas); const bar = document.querySelector('.bar i');
    await Promise.all([RAPIER.init(), view.load(p => { bar.style.width = 4 + p * 96 + '%'; })]);
    view.setSling(data.levels.sling); drawMute(); newRun(); drawCar();
    requestAnimationFrame(t => { last = t; frame(t); }); $('loading').classList.add('gone');
    window.carGame = { get sim() { return sim; }, get mode() { return mode; }, get data() { return data; }, view, track };   // for testing in the browser console
  } catch (e) {
    console.error(e);
    $('loadText').textContent = location.protocol === 'file:' ? 'This game needs to be opened from the website, not straight from the file.' : 'Oh no, the game could not start. Try reloading the page!';
  }
})();
