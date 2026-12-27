// One launch, simulated with the Rapier physics engine. No graphics in here: the game draws
// whatever this says, and tools/playtest.mjs runs it thousands of times faster than real life.
//
// The slingshot gives one big push and the hills do the rest, until the car gets an engine: that holds its speed
// up until the fuel runs out. After that it is back to coasting.
// A rocket (earned before the launch, one per run) is lit by the player and blasts until it burns out.
import { CHUNK, ROAD, DECK, clamp } from './track.js';

export const STEP = 1 / 60;
export const G = 16;                 // a bit stronger than real gravity: feels punchy
export const PULL = 7;               // metres you can pull back
const ROCKET = { push: 24, top: 78, lift: .75 };   // acceleration, speed it stops pushing at, how much of gravity it cancels in the air
const WHEEL = { r: .55, x: .9, z: 1.22, y: -.05, rest: .36 };
export const RIDE = .9;              // height of the car's middle above the road
const yawQ = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
const rot = (q, v) => {               // turn vector v by quaternion q
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx };
};
const mulQ = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});

export class Sim {
  constructor(R, track, stats) {
    this.R = R; this.track = track; this.stats = stats;
    this.world = new R.World({ x: 0, y: -G, z: 0 });
    this.world.timestep = STEP;
    this.pieces = new Map(); this.events = [];
    this.state = 'ready';              // ready -> run -> done
    this.t = 0; this.best = 0; this.bestAt = 0; this.air = 0; this.maxAir = 0;
    this.flipT = 0; this.hops = 0; this.wet = false; this.crashT = 0; this.steerNow = 0;
    this.speed = 0; this.off = 0; this.s = 0; this.wheels = 0;   // read by the camera before the first tick
    this.loadAround(0);

    const y = track.h(0) + RIDE;
    this.body = this.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, y, 0)
      .setCcdEnabled(true).setAngularDamping(.5).setCanSleep(false)
      .setAdditionalMassProperties(1000, { x: 0, y: -.35, z: 0 }, { x: 1500, y: 1700, z: 620 }, { x: 0, y: 0, z: 0, w: 1 }));
    this.shell = this.world.createCollider(R.ColliderDesc.roundCuboid(.85, .28, 1.85, .12).setTranslation(0, .02, 0)
      .setDensity(0).setFriction(.3).setRestitution(.25), this.body);
    this.car = this.world.createVehicleController(this.body);
    this.car.indexUpAxis = 1; this.car.setIndexForwardAxis = 2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {   // front left, front right, back left, back right
      this.car.addWheel({ x: sx * WHEEL.x, y: WHEEL.y, z: sz * WHEEL.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, WHEEL.rest, WHEEL.r);
      this.car.setWheelSuspensionStiffness(i, 42); this.car.setWheelMaxSuspensionTravel(i, .34);
      this.car.setWheelSuspensionCompression(i, 5); this.car.setWheelSuspensionRelaxation(i, 6.5);
      this.car.setWheelMaxSuspensionForce(i, 60000); this.car.setWheelFrictionSlip(i, 1.6); this.car.setWheelSideFrictionStiffness(i, .8);
    });
    this.rocket = 'none'; this.burn = 0; this.gliding = false;   // none -> ready -> on -> used, and seconds of burning left
    this.fuel = stats.fuel || 0; this.setPull(0, 0);
  }
  free() { this.world.removeVehicleController(this.car); this.world.free(); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  // ---------- pieces of world ----------
  loadAround(s) {
    const here = Math.floor(s / CHUNK);
    for (let i = Math.max(-1, here - 1); i <= here + 3; i++) if (!this.pieces.has(i)) this.loadPiece(i);
    for (const [i, p] of this.pieces) if (i < here - 2) {
      p.colliders.forEach(c => this.world.removeCollider(c, false));
      this.pieces.delete(i);
    }
  }
  loadPiece(i) {
    const { R, track, world } = this, c = track.chunk(i), piece = { colliders: [], solids: [] };
    const add = d => { const k = world.createCollider(d); piece.colliders.push(k); return k; };
    const t = track.terrain(i);
    add(R.ColliderDesc.trimesh(t.pos, t.idx).setFriction(.45).setRestitution(.1));
    for (const r of track.rivers) if (Math.floor((r.a - 8) / CHUNK) === i) {
      const b = track.bridge(r); add(R.ColliderDesc.trimesh(b.pos, b.idx).setFriction(.2).setRestitution(.1));
    }
    for (const o of c.solids) {
      if (Math.abs(o.off) > 40) continue;                         // too far up the side to ever be hit
      const d = o.rock ? R.ColliderDesc.ball(o.scale * .36).setTranslation(o.x, o.y + o.scale * .12, o.z)
        : R.ColliderDesc.cylinder(o.scale * .5, .12 + o.scale * .05).setTranslation(o.x, o.y + o.scale * .5, o.z);
      piece.solids.push({ o, collider: add(d.setRestitution(.4).setFriction(.2)), i });
    }
    this.pieces.set(i, piece);
  }

  // ---------- slingshot ----------
  // pull 0..1, aim -1..1 (positive = car will fly to the right)
  setPull(pull, aim) {
    this.pull = clamp(pull, 0, 1); this.aim = clamp(aim, -1, 1);
    const a = this.aim * .3, d = this.pull * PULL, x = -Math.sin(a) * d, s = -Math.cos(a) * d;
    const pitch = Math.atan((this.track.h(s + 1) - this.track.h(s - 1)) / 2);
    this.body.setTranslation({ x, y: this.track.h(s) + RIDE, z: -s }, true);
    this.body.setRotation(mulQ(yawQ(-a), { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  launch() {
    const v = this.stats.launch * (.45 + .55 * this.pull), a = this.aim * .3;
    this.body.setLinvel({ x: Math.sin(a) * v, y: v * .02, z: -Math.cos(a) * v }, true);
    this.state = 'run'; this.t = 0; this.bestAt = 0; this.prevV = this.body.linvel();
    this.emit('launch', { speed: v, pull: this.pull });
  }

  // ---------- rocket ----------
  giveRocket() { if (this.rocket === 'none') this.rocket = 'ready'; }
  fireRocket() {
    if (this.rocket !== 'ready' || this.state !== 'run') return false;
    this.rocket = 'on'; this.burn = this.stats.rocketTime; this.bestAt = this.t; this.emit('rocket'); return true;
  }

  // ---------- one tick (1/60 s) ----------
  // steer -1..1, positive = right
  step(steer = 0) {
    if (this.state === 'ready') return;
    const { body, track, car, stats } = this, p = body.translation(), q = body.rotation(), s = -p.z;
    let v = body.linvel(), w = body.angvel();
    const v0 = v;
    const off = p.x - track.cx(s), speed = Math.hypot(v.x, v.z), up = rot(q, { x: 0, y: 1, z: 0 }), fwd = rot(q, { x: 0, y: 0, z: -1 });
    this.t += STEP;
    this.loadAround(s);
    const running = this.state === 'run';
    if (!running) steer = 0;

    // Steering. With no touch, the car helps itself a little to follow the road.
    let wheels = 0; for (let i = 0; i < 4; i++) if (car.wheelIsInContact(i)) wheels++;
    const flying = wheels === 0;
    const road = Math.atan(track.heading(s + 6)), nose = Math.atan2(fwd.x, -fwd.z);
    let want = steer * .85;
    if (!steer && running) {
      const turn = Math.atan2(Math.sin(road - nose), Math.cos(road - nose)), help = Math.abs(turn) > .5 || Math.abs(off) > 9 ? .8 : flying ? .6 : .3;   // more help when sideways or up a hillside
      want = clamp(turn * .9 - off * .012, -help, help);
    }
    this.steerNow += (want - this.steerNow) * .18;
    const angle = clamp(Math.atan(2.44 * this.steerNow / Math.max(speed, 2.5)), -.5, .5);
    car.setWheelSteering(0, -angle); car.setWheelSteering(1, -angle);

    // Which ground are we on?
    const m = track.landMix(s), onRoad = Math.abs(off) < ROAD + .4 || (Math.abs(off) < DECK && !!track.riverAt(s));
    const rough = onRoad ? 1 : (m.a.roll + (m.b.roll - m.a.roll) * m.t);
    for (let i = 0; i < 4; i++) car.setWheelFrictionSlip(i, onRoad ? 1.6 : 1.25);
    car.updateVehicle(STEP, this.R.QueryFilterFlags.EXCLUDE_DYNAMIC);
    v = body.linvel();
    // A slammed suspension makes the tyres grip like glue for an instant. Let them slide instead.
    const left = Math.hypot(v.x, v.z), least = speed - .35;
    if (speed > 6 && left < least) { const k = least / Math.max(left, .01), fit = left > speed * .5; v = { x: fit ? v.x * k : v0.x * least / speed, y: v.y, z: fit ? v.z * k : v0.z * least / speed }; body.setLinvel(v, true); }

    let ax = 0, ay = 0, az = 0;
    if (!flying) {                                        // rolling slows us down
      const slow = this.t < 1.2 ? 0 : Math.min(stats.roll * rough + stats.drag * speed * speed, speed / STEP) / Math.max(speed, .01);
      ax -= v.x * slow; az -= v.z * slow;
      if (this.fuel > 0 && running && wheels > 1 && fwd.x * v.x + fwd.z * v.z > 0) {      // engine: pushes only when slower than its speed
        const gas = clamp((stats.engineSpeed - speed) / 3, 0, 1);
        this.fuel -= gas * STEP; const push = gas * 7.5; ax += fwd.x * push; ay += fwd.y * push; az += fwd.z * push;
      }
    } else {
      const slow = stats.drag * .35 * speed; ax -= v.x * slow; az -= v.z * slow;
      if (v.y < 0 && up.y > .3) ay += G * stats.glide;    // wings hold us up
      ax += this.steerNow * stats.air * -fwd.z; az += this.steerNow * stats.air * fwd.x;
      // Gently level out in the air, unless we just crashed (tumbling is funny!)
      const hopping = this.t - (this.hopT ?? -9) < 1.3;
      if (hopping || this.rocket === 'on' || this.t - this.crashT > .6 || this.crashT === 0) {
        // Aim the nose along the slope we are about to land on.
        const high = p.y - track.surface(s, off), fall = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * Math.max(0, high - RIDE)))) / G;
        const at = s + speed * clamp(fall, .05, 1.2), slope = Math.atan((track.h(at + 2) - track.h(at - 2)) / 4);
        const near = 1 - clamp((fall - .3) / .9, 0, 1), pitchGoal = slope * near + Math.atan2(v.y, Math.max(speed, 5)) * .6 * (1 - near), pitch = Math.asin(clamp(fwd.y, -1, 1));
        const right = rot(q, { x: 1, y: 0, z: 0 }), firm = hopping ? 4 : stats.steady, kp = 7 * firm, kd = 3.4 * Math.sqrt(firm);
        const tp = (pitchGoal - pitch) * kp, tr = Math.atan2(right.y, up.y) * kp, turn = Math.atan2(v.x, -v.z) - nose;
        const ty = -Math.atan2(Math.sin(turn), Math.cos(turn)) * 5;
        const cw = w;
        body.setAngvel({
          x: cw.x + ((right.x * tp + fwd.x * tr) - cw.x * kd) * STEP,
          y: cw.y + ((right.y * tp + fwd.y * tr) + ty - cw.y * 1.6) * STEP,
          z: cw.z + ((right.z * tp + fwd.z * tr) - cw.z * kd) * STEP,
        }, true);
      }
    }
    if (this.rocket === 'on' && running) {
      // Push where the nose points. Tumbling or facing the wrong way? Then push along the road instead.
      const good = up.y > .5 && Math.cos(nose - road) > .5, a = good ? nose : road, push = ROCKET.push * clamp((ROCKET.top - speed) / 8, 0, 1);
      ax += Math.sin(a) * push; az -= Math.cos(a) * push;
      if (flying) { if (v.y < 0) ay += G * Math.max(0, ROCKET.lift - (up.y > .3 ? stats.glide : 0)); } else if (good) ay += fwd.y * push;
      this.burn -= STEP; if (this.burn <= 0) { this.burn = 0; this.rocket = 'used'; this.emit('burnout'); }
    }
    if (running && (this.rocket === 'on' || (this.rocket === 'used' && this.gliding))) {
      this.gliding = speed > 30 || this.rocket === 'on';
      // Rocket speed would fly off at the first bend, so the car follows the road by itself (more gently while the player
      // steers) and skims over water, until the rocket is out and it has slowed down again.
      const turn = Math.atan(track.heading(s + speed * .35)) - clamp(off * .03, -.5, .5) - Math.atan2(v.x, -v.z), bend = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 3, -1.2, 1.2) * (steer ? .4 : 1);
      ax -= v.z * bend; az += v.x * bend;
      const river = track.riverAt(s, 6); if (river && p.y < river.water + 2.5) ay += G + (4 - v.y) * 6;
    }
    // Half-pipe: a car that slides up a hillside curves back toward the road.
    if (!flying && running && speed > 6 && Math.abs(off) > 8) {
      const goal = road - Math.sign(off) * .3, d = Math.atan2(v.x, -v.z) - goal, bend = clamp(-Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1.3, 1.3);
      ax += -v.z * bend; az += v.x * bend;
    }
    if (Math.abs(off) > 34) ax -= Math.sign(off) * (Math.abs(off) - 34) * 2.2;   // soft edge of the world
    body.setLinvel({ x: v.x + ax * STEP, y: v.y + ay * STEP, z: v.z + az * STEP }, true);

    // Landings
    if (flying) { this.air += STEP; this.maxAir = Math.max(this.maxAir, this.air); }
    else { if (this.air > .45) this.emit('land', { air: this.air, speed }); this.air = 0; }

    this.bash(p, s);
    const before = body.linvel();
    this.world.step();
    let after = body.linvel();
    // Hard landings: keep the speed that runs along the slope instead of slamming to a stop on an uphill.
    const now = body.translation(), gs = -now.z, go = now.x - track.cx(gs);
    if (up.y > .3 && now.y - track.ground(gs, go) < 2.2) {
      const nx = -(track.ground(gs, go + .8) - track.ground(gs, go - .8)) / 1.6, nz = (track.ground(gs + .8, go) - track.ground(gs - .8, go)) / 1.6, l = Math.hypot(nx, 1, nz);
      const into = (before.x * nx + before.y + before.z * nz) / l;               // speed straight into the ground
      if (into < -5) {
        const keep = .93, k = into / l, gx = (before.x - nx * k) * keep, gy = (before.y - k) * keep, gz = (before.z - nz * k) * keep;
        if (Math.hypot(after.x, after.y, after.z) < Math.hypot(gx, gy, gz) && Math.hypot(after.x, after.z) < Math.hypot(gx, gz)) {
          body.setLinvel({ x: gx, y: gy + 1, z: gz }, true); after = body.linvel();
          const s0 = body.angvel(); body.setAngvel({ x: s0.x * .4, y: s0.y * .5, z: s0.z * .4 }, true);
        }
      }
    }
    const hit = Math.hypot(after.x - before.x, after.z - before.z);
    if (hit > 2.6) { if (hit > 4) this.crashT = this.t + (hit > 9 ? .5 : 0); this.emit('hit', { power: hit, x: p.x, y: p.y, z: p.z }); }
    this.wheels = wheels; this.speed = speed; this.off = off; this.s = s;

    this.rescue(p, s, off, up);
    if (running) this.progress(s, p, up, speed);
  }

  // A fast car crashes straight THROUGH trees and rocks and only loses a little speed.
  bash(p, s) {
    const v = this.body.linvel(), speed = Math.hypot(v.x, v.z);
    if (speed < 13) return;
    for (const piece of this.pieces.values()) for (let k = piece.solids.length - 1; k >= 0; k--) {
      const { o, collider } = piece.solids[k], need = o.rock ? 21 : 13;
      if (speed < need || Math.abs(o.z - p.z) > 7) continue;
      const size = o.rock ? o.scale * .36 : .12 + o.scale * .05, reach = 2.2 + size, ahead = 2.8 + size + speed * STEP * 2;
      const dx = o.x - p.x, dz = o.z - p.z, along = (dx * v.x + dz * v.z) / speed, side = Math.abs(dx * v.z - dz * v.x) / speed;
      if (along < -1.5 || along > ahead || side > reach || p.y - o.y > o.scale * (o.rock ? .5 : 1) + .6 || o.y - p.y > 2.5) continue;
      this.world.removeCollider(collider, false);
      piece.colliders.splice(piece.colliders.indexOf(collider), 1); piece.solids.splice(k, 1);
      const keep = o.rock ? .84 : .93;
      this.body.setLinvel({ x: v.x * keep, y: v.y + (o.rock ? 1.5 : .4), z: v.z * keep }, true);
      this.emit('bash', { solid: o, rock: o.rock, x: o.x, y: o.y, z: o.z });
      return;
    }
  }

  // Keep the car out of trouble: never under the ground, never stuck on its roof.
  rescue(p, s, off, up) {
    const { body, track } = this, floor = track.ground(s, off);
    if (p.y < floor - .6) { const v = body.linvel(); body.setTranslation({ x: p.x, y: floor + 1.2, z: p.z }, true); body.setLinvel({ x: v.x, y: Math.max(1, v.y), z: v.z }, true); }
    if (up.y < .35 && this.wheels < 2 && p.y - floor < 2.2 && !this.wet) this.flipT += STEP; else this.flipT = Math.max(0, this.flipT - STEP * 2);
    if (this.flipT > 1.1 && this.hops < 4 && this.state === 'run') {
      // Hop back onto the wheels: spin around the axis that turns "car up" into "world up".
      this.flipT = 0; this.hops++; this.bestAt = this.t;
      const ang = Math.acos(clamp(up.y, -1, 1)); let ax = { x: -up.z, y: 0, z: up.x }, l = Math.hypot(ax.x, ax.z);
      if (l < .2) { const f = rot(body.rotation(), { x: 0, y: 0, z: 1 }); ax = f; l = Math.hypot(f.x, f.y, f.z); }
      const v = body.linvel(), k = ang / .8 / l;
      body.setLinvel({ x: v.x, y: 6.5, z: v.z - .5 }, true); body.setAngvel({ x: ax.x * k, y: ax.y * k, z: ax.z * k }, true);
      this.hopT = this.t; this.emit('hop');
    }
  }

  progress(s, p, up, speed) {
    if (s > this.best + .4) { this.best = s; this.bestAt = this.t; }
    const r = this.track.rivers.find(k => s > k.a && s < k.b);
    if (r && p.y < r.water + .3) {
      this.wet = true; this.best = Math.max(this.best, s); this.emit('splash', { x: p.x, y: r.water, z: p.z }); return this.finish();
    }
    // Over when it stops getting further. A car still rolling (say, back down off a hillside) gets a longer chance.
    // With a rocket still unused there is also longer to light it.
    const wait = this.t - this.bestAt;
    if (wait > 5 || (wait > (this.rocket === 'ready' ? 4 : 1.6) && speed < 3.5 && !(up.y < .35 && this.hops < 4))) this.finish();
  }
  finish() { this.state = 'done'; if (this.rocket === 'on') this.rocket = 'used'; this.best = Math.max(0, this.best); this.emit('done', { best: this.best, wet: this.wet }); }
  // Metres shown to the player.
  get metres() { return Math.floor(Math.max(0, this.state === 'done' ? this.best : Math.max(this.best, 0))); }

  wheelPose(i) { return { len: this.car.wheelSuspensionLength(i) ?? WHEEL.rest, steer: this.car.wheelSteering(i) ?? 0, touching: this.car.wheelIsInContact(i) }; }
}
export { WHEEL };
