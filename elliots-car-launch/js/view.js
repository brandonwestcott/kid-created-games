// Everything you see: land, scenery, car, slingshot, camera and sparkles.
// It only draws. The rules live in sim.js and the world in track.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHUNK, COLS, ROAD, clamp, lerp, smooth, rng } from './track.js';
import { RIDE, WHEEL } from './sim.js';
import { carLook, slingLook } from './economy.js';

const AHEAD = 9;                         // pieces of world drawn in front of the car
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);
const lambert = o => new THREE.MeshLambertMaterial(o);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = V(), tmpS = V(), tmpC = new THREE.Color(), UP = V(0, 1, 0);
const NATURE = ['tree_default', 'tree_oak', 'tree_fat', 'tree_default_fall', 'tree_oak_fall', 'tree_fat_fall', 'tree_palmTall', 'tree_palmBend', 'tree_palmDetailedTall', 'cactus_tall',
  'tree_pineTallA_detailed', 'tree_pineRoundC', 'rock_largeA', 'rock_largeC', 'rock_tallA', 'rock_tallC', 'rock_tallH', 'grass_large', 'flower_redA', 'flower_yellowA', 'flower_purpleA'];

const LEAF = { tree_default: 0x4fb03a, tree_oak: 0x6cc040, tree_fat: 0x3fa04a, tree_palmTall: 0x52bd3f, tree_palmBend: 0x6bc63f, tree_palmDetailedTall: 0x46ad48, cactus_tall: 0x3f9d4e, tree_pineTallA_detailed: 0x2f8a55, tree_pineRoundC: 0x2f8f4a };
const SNOW = { tree_pineTallA_detailed: 'snow_tall', tree_pineRoundC: 'snow_round' };

function paint(geo, color) {             // give a whole shape one colour
  const g = geo.index ? geo.toNonIndexed() : geo, c = C(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const at = (geo, x, y, z) => geo.translate(x, y, z);

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio || 1, 2); this.renderer.setPixelRatio(this.ratio);
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0xffffff, 110, 430);
    this.cam = new THREE.PerspectiveCamera(60, 1, .3, 900);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x9a9a80, 1.7); this.sun = new THREE.DirectionalLight(0xfff2d8, 2.4);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .06;
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 60, bottom: -48, near: 1, far: 220 });
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.models = {}; this.chunks = new Map(); this.time = 0; this.hidden = []; this.flying = [];
    this.vertexMat = lambert({ vertexColors: true }); this.plantMat = lambert({ vertexColors: true, side: THREE.DoubleSide });
    this.look = V(); this.fov = 60; this.shake = 0;
    this.makeSky(); this.makeParticles(); this.resize();
  }

  async load(progress) {
    const loader = new GLTFLoader(); let n = 0;
    const special = ['sports-car'], all = [...NATURE, ...special];
    await Promise.all(all.map(async name => {
      let g; for (let go = 1; !g; go++) try { g = await loader.loadAsync(`assets/${name}.glb`); } catch (e) { if (go === 3) throw e; await new Promise(r => setTimeout(r, 400 * go)); }   // shaky wifi: try again
      if (NATURE.includes(name)) { this.models[name] = this.bake(g.scene, name); if (SNOW[name]) this.models[SNOW[name]] = this.bake(g.scene, name, true); } else this.models[name] = g.scene;
      progress?.(++n / all.length);
    }));
    // Shapes for the made-up lands
    const ball = (r, c, x, y, z, d = 1) => paint(at(new THREE.IcosahedronGeometry(r, d), x, y, z), c);
    this.models.lolly = mergeGeometries([paint(at(new THREE.CylinderGeometry(.035, .035, .9, 6), 0, .45, 0), 0xffffff), ball(.3, 0xff5fa8, 0, 1.05, 0, 2), paint(at(new THREE.TorusGeometry(.2, .045, 6, 16), 0, 1.05, .2), 0xffffff), paint(at(new THREE.TorusGeometry(.2, .045, 6, 16), 0, 1.05, -.2), 0xffffff)]);
    this.models.gumdrop = mergeGeometries([paint(at(new THREE.SphereGeometry(.36, 14, 8, 0, 7, 0, 1.6).scale(1, 1.35, 1), 0, 0, 0), 0x8be36a), paint(at(new THREE.TorusGeometry(.36, .05, 6, 14).rotateX(Math.PI / 2), 0, .05, 0), 0xffffff)]);
    this.models.crystal = mergeGeometries([[0, 1.3, .2, 0, 0], [.22, .8, .14, .35, 0], [-.2, .7, .13, -.4, .2]].map(([x, h, r, tilt, z], i) =>
      paint(at(new THREE.ConeGeometry(r, h, 5), 0, h / 2, 0).rotateZ(-tilt).translate(x, 0, z), [0x7ff5ff, 0xc59bff, 0xff9be8][i])));
    for (const k of ['lolly', 'gumdrop', 'crystal']) this.models[k].computeVertexNormals();
    this.makeShared();
  }

  // Squash a little model into one shape with its colours painted on, so hundreds can be drawn at once.
  bake(root, name, snow) {
    root.updateMatrixWorld(true); const parts = [];
    root.traverse(o => { if (o.isMesh) {
      let c = '#' + o.material.color.getHexString(); const leaf = /leaf|grass/i.test(o.material.name), rock = name.startsWith('rock');
      if (rock) c = leaf ? 0xc9bfae : 0x9c9082; else if (leaf && name.endsWith('_fall')) c = 0xf08a2c; else if (leaf) c = LEAF[name] ?? 0x55b535; else if (/bark/i.test(o.material.name)) c = 0x8f5f3c;
      parts.push(paint(o.geometry.clone().applyMatrix4(o.matrixWorld), c));
    } });
    const g = mergeGeometries(parts), sink = g.attributes.position; g.computeBoundingBox();
    const h = g.boundingBox.max.y;
    if (snow) {   // snow on the branches
      const c = g.attributes.color, nrm = g.attributes.normal;
      for (let i = 0; i < sink.count; i++) if (nrm.getY(i) > .15 && sink.getY(i) > h * .22) c.setXYZ(i, .92, .97, 1);
    }
    if (name === 'grass_large') { const c = g.attributes.color; for (let i = 0; i < sink.count; i++) { const k = .5 + .5 * sink.getY(i) / h; c.setXYZ(i, .36 * k, .72 * k, .06 * k); g.attributes.normal.setXYZ(i, 0, 1, 0); } }
    return g;
  }

  makeShared() {
    // Something shiny for the car to reflect: blue sky, bright clouds, green ground
    const env = new THREE.Scene(), box = (c, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); m.material.color.multiplyScalar(c === 0xffffff ? 5 : 1); m.position.set(x, y, z); env.add(m); };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying float h; void main(){ vec3 g = vec3(.09,.16,.05), l = vec3(.85,.93,1.), t = vec3(.16,.38,.85); gl_FragColor = vec4(h < 0. ? mix(l * .5, g, smoothstep(0., -.12, h)) : mix(l, t, smoothstep(0., .7, h)), 1.); }' }));
    env.add(dome); box(0xffffff, 14, 26, 8, 16, 1, 9); box(0xffffff, -22, 20, -14, 10, 1, 14); box(0xffffff, -8, 28, 20, 8, 1, 6);
    const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(env, .02).texture; pm.dispose();

    // Slingshot
    this.sling = new THREE.Group(); this.posts = []; this.bands = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(paint(new THREE.CylinderGeometry(.22, .3, 3.4, 10), 0x9a6236), this.vertexMat), cap = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .3, 12), lambert({ color: 0xffffff }));
      p.position.set(s * 2.7, 1.1, 0); cap.position.y = 1.45; p.castShadow = true; p.add(cap); p.cap = cap; this.posts.push(p);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, 1, 8).rotateX(Math.PI / 2), lambert({ color: 0xff5a4d, emissive: 0 })); b.castShadow = true; this.bands.push(b); this.sling.add(p, b);
    }
    this.scene.add(this.sling); this.snap = 9;

    // Finish-of-run flag
    this.flag = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 4.6, 8), lambert({ color: 0xffffff }));
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4, 8, 1).translate(1.1, 0, 0), lambert({ color: 0xff3b3b, side: THREE.DoubleSide })); pole.position.y = 2.3; this.cloth.position.y = 3.8;
    this.flag.add(pole, this.cloth); this.flag.visible = false; this.scene.add(this.flag);

    // Record band and evolution starburst
    this.record = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x5ff2ff, transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false })); this.record.visible = false; this.scene.add(this.record);
    const ray = []; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, w = .12; ray.push(0, 0, 0, Math.cos(a - w) * 14, Math.sin(a - w) * 14, 0, Math.cos(a + w) * 14, Math.sin(a + w) * 14, 0); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(ray, 3));
    this.burst = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false, fog: false })); this.burst.visible = false; this.scene.add(this.burst);
  }

  makeSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: C(0x9cc4ff) }, low: { value: C(0xffffff) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 p; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(.02, .5, normalize(p).y)), 1.); \n#include <colorspace_fragment>\n }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 12), this.skyMat); this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.clouds = new THREE.Group(); const r = rng(4), m = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8899aa, fog: false });
    for (let i = 0; i < 9; i++) {
      const g = mergeGeometries([0, 1, 2, 3].map(k => new THREE.IcosahedronGeometry(9 + r() * 9, 1).scale(1.3, .6, 1).translate((k - 1.5) * 13, r() * 4, r() * 8)));
      const c = new THREE.Mesh(g, m); c.position.set((r() - .5) * 700, 130 + r() * 80, -200 - r() * 350); this.clouds.add(c);
    }
    this.scene.add(this.clouds);
  }

  makeParticles() {
    const n = 500; this.bits = [];
    this.bitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: 0x333333 }), n);
    this.bitMesh.frustumCulled = false; this.bitMesh.count = 0; this.bitMesh.setColorAt(0, C(0xffffff)); this.scene.add(this.bitMesh); this.maxBits = n;
  }
  // Throw n little cubes from a point.
  spray(p, n, colors, { speed = 6, up = 5, size = .22, life = .9, vel = null, grav = 12 } = {}) {
    for (let i = 0; i < n; i++) {
      if (this.bits.length >= this.maxBits) this.bits.shift();
      const a = Math.random() * 6.283, s = Math.random() * speed;
      this.bits.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * s + (vel ? vel.x : 0), vy: Math.random() * up, vz: Math.sin(a) * s + (vel ? vel.z : 0), g: grav, t: 0, life: life * (.6 + Math.random() * .6), size: size * (.6 + Math.random() * .8), c: C(colors[Math.floor(Math.random() * colors.length)]), r: Math.random() * 6 });
    }
  }
  confetti(p) { this.spray(p, 130, [0xff4f7b, 0xffd23d, 0x4dd2ff, 0x7dff6a, 0xb57bff, 0xffffff], { speed: 9, up: 17, size: .3, life: 2.2, grav: 9 }); }

  // ---------- land ----------
  buildChunk(track, i) {
    const data = track.chunk(i), g = new THREE.Group(), t = track.terrain(i), n = t.pos.length / 3, col = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
    const a = new THREE.Color(), b = new THREE.Color(), road = new THREE.Color(), hill = new THREE.Color();
    for (let r = 0; r < t.rows; r++) {
      const s = i * CHUNK + r * 2, m = track.landMix(s), river = track.riverAt(s, 6);
      road.copy(C(m.a.road)).lerp(C(m.b.road), m.t); hill.copy(C(m.a.hill)).lerp(C(m.b.hill), m.t);
      for (let c = 0; c < t.cols; c++) {
        const k = r * t.cols + c, off = COLS[c], d = Math.abs(off), x = t.pos[k * 3], y = t.pos[k * 3 + 1];
        const v = (Math.sin(x * .37 + s * .21) + Math.sin(s * .13 - x * .17) + 2) / 4;
        a.copy(C(m.a.ground)).lerp(C(m.a.ground2), v); b.copy(C(m.b.ground)).lerp(C(m.b.ground2), v); a.lerp(b, m.t);
        a.lerp(hill, smooth(16, 60, d) * .85);
        if (river && y < river.water + 1.2) a.lerp(b.set(0xe8d49a), .75);
        a.lerp(road, 1 - smooth(4.4, 5.9, d));
        const wob = .95 + v * .09; col[k * 3] = a.r * wob; col[k * 3 + 1] = a.g * wob; col[k * 3 + 2] = a.b * wob;
        // Smooth shading straight from the height maths, so pieces join without a seam.
        const e = .8, dx = (track.ground(s, off + e) - track.ground(s, off - e)) / (2 * e), ds = (track.ground(s + e, off) - track.ground(s - e, off)) / (2 * e);
        tmpV.set(-dx, 1, ds).normalize(); nrm[k * 3] = tmpV.x; nrm[k * 3 + 1] = tmpV.y; nrm[k * 3 + 2] = tmpV.z;
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(t.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(t.idx, 1));
    const land = new THREE.Mesh(geo, this.vertexMat); land.receiveShadow = true; g.add(land);

    for (const r of track.rivers) if (Math.floor((r.a - 8) / CHUNK) === i) {
      const br = track.bridge(r), bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(br.pos, 3)); bg.setIndex(new THREE.BufferAttribute(br.idx, 1));
      const flat = bg.toNonIndexed(), pos = flat.attributes.position, cc = new Float32Array(pos.count * 3); flat.computeVertexNormals();
      for (let k = 0; k < pos.count; k++) {
        const face = Math.floor(k / 6) % 8, plank = Math.floor(Math.floor(k / 48) % 2); a.set(face === 3 ? (plank ? 0xb98a5a : 0xa87a4c) : face < 3 || (face > 3 && face < 7) ? 0xd9d2c4 : 0x8a6a48);
        cc[k * 3] = a.r; cc[k * 3 + 1] = a.g; cc[k * 3 + 2] = a.b;
      }
      flat.setAttribute('color', new THREE.BufferAttribute(cc, 3)); const mesh = new THREE.Mesh(flat, this.plantMat); mesh.receiveShadow = mesh.castShadow = true; g.add(mesh);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(180, r.b - r.a + 4, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: track.landMix((r.a + r.b) / 2).b.water, transparent: true, opacity: .88, shininess: 90, specular: 0x99bbcc }));
      w.position.set(track.cx((r.a + r.b) / 2), r.water, -(r.a + r.b) / 2); g.add(w);
    }

    // Dashed racing line down the middle of the road
    const dash = [];
    for (let s = data.s0; s < data.s1; s += 6) if (s > 6 || s < -6) {
      const q = (d, o) => [track.cx(s + d) + o, track.surface(s + d, 0) + .07, -(s + d)], A = q(0, -.16), B = q(0, .16);
      if (track.riverAt(s, 10)) continue; const E = q(1.4, -.16), F = q(1.4, .16), G = q(2.8, -.16), H = q(2.8, .16); dash.push(...A, ...B, ...E, ...B, ...F, ...E, ...E, ...F, ...G, ...F, ...H, ...G);
    }
    if (dash.length) { const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dash, 3)); g.add(new THREE.Mesh(dg, this.dashMat ||= new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -1 }))); }

    // Trees, rocks, grass: one draw per kind
    const byType = {}; for (const o of data.solids) (byType[o.type] ||= []).push(o);
    const tufts = {}; for (const o of data.tufts) (tufts[o.type] ||= []).push(o);
    const stamp = (list, type, shadow) => {
      const m = new THREE.InstancedMesh(this.models[type], this.plantMat, list.length); m.castShadow = shadow; m.receiveShadow = shadow;
      list.forEach((o, k) => {
        m.setMatrixAt(k, tmpM.compose(tmpV.set(o.x, o.y, o.z), tmpQ.setFromAxisAngle(UP, o.rot), tmpS.setScalar(o.scale)));
        const j = ((o.x * 13.7 + o.z * 7.3) % 1 + 1) % 1; tmpC.setHex(0xffffff); if (o.tint && !/lolly|gumdrop|crystal/.test(type)) tmpC.set(o.tint); else if (/lolly|gumdrop/.test(type)) tmpC.setHSL(j, .55, .82);
        if (o.snowy && o.rock) tmpC.setRGB(1.5, 1.7, 2); m.setColorAt(k, tmpC.multiplyScalar(.9 + j * .2)); o.mesh = m; o.slot = k;
      });
      m.computeBoundingSphere(); g.add(m);
    };
    for (const [k, l] of Object.entries(byType)) stamp(l, k, true);
    for (const [k, l] of Object.entries(tufts)) stamp(l, k, false);

    for (let s = Math.ceil(Math.max(1, data.s0) / 100) * 100; s < data.s1; s += 100) if (!track.riverAt(s, 2)) g.add(this.sign(track, s));
    this.scene.add(g); this.chunks.set(i, g);
  }
  sign(track, s) {                        // a distance sign every 100 m
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4, 4, 248, 120, 26); x.fill(); x.fillStyle = s % 500 ? '#2a6fdb' : '#ff7a1a'; x.beginPath(); x.roundRect(14, 14, 228, 100, 18); x.fill();
    x.fillStyle = '#fff'; x.font = '900 72px "Arial Rounded MT Bold", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 128, 68);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group(), p = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshBasicMaterial({ map: tx, transparent: true })), k = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2.6, 6), lambert({ color: 0xe8e8e8 }));
    p.position.y = 2.9; k.position.set(0, 1.2, -.08); g.add(p, k); g.position.set(track.cx(s) + 7.6, track.ground(s, 7.6), -s); return g;
  }
  drawAround(track, s, limit = 1) {       // build at most a few pieces per frame so it never stutters
    const here = Math.floor(s / CHUNK); let made = 0;
    for (let i = Math.max(-2, here - 2); i <= here + AHEAD && made < limit; i++) if (!this.chunks.has(i)) { this.buildChunk(track, i); made++; }
    for (const [i, g] of this.chunks) if (i < here - 3 || i > here + AHEAD + 2) {
      g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.material.map && o.geometry.type === 'PlaneGeometry') { o.material.map.dispose(); o.material.dispose(); o.geometry.dispose(); } });
      g.children[0].geometry.dispose(); this.scene.remove(g); this.chunks.delete(i);
    }
    return made;
  }

  // ---------- car ----------
  // The car model has parts named paint, trim, glass, head, tail... and one wheel (w_rim, w_tire) used four times.
  buildCar(level) {
    const look = carLook(level), group = new THREE.Group(), body = new THREE.Group(), wheels = [], has = p => look.all.includes(p), src = this.models['sports-car'], K = 1.02;
    const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap: this.env, envMapIntensity: .8, ...extra });
    const gloss = c => new THREE.MeshPhysicalMaterial({ color: c, metalness: .5, roughness: .42, clearcoat: .7, clearcoatRoughness: .05, envMap: this.env, envMapIntensity: .42 });
    const mats = {
      paint: gloss(look.car.paint), trim: gloss(look.car.trim), glass: std(0x0b1118, .75, .06, { envMapIntensity: 1.1 }), black: std(0x0a0a0b, .1, .7), chrome: std(0xd8dde2, 1, .12),
      head: std(0xffffff, 0, .3, { emissive: 0xe8f4ff, emissiveIntensity: 1.6 }), tail: std(0xff1010, 0, .3, { emissive: 0xff0a0a, emissiveIntensity: 1.4 }), signal: std(0xff8a00, 0, .3, { emissive: 0xff7a00, emissiveIntensity: .5 }),
      w_rim: has('Gold Wheels') ? std(0xffb818, 1, .22) : std(0xb9c0c8, .95, .25), w_tire: std(0x131314, 0, .8),
    };
    const parts = []; src.traverse(o => { if (o.isMesh) parts.push(o); });
    const mesh = o => { const m = new THREE.Mesh(o.geometry, mats[o.name] || mats.black); m.scale.copy(o.scale).multiplyScalar(K); m.castShadow = true; return m; };
    for (const o of parts) if (!o.name.startsWith('w_')) { const m = mesh(o); m.rotation.y = Math.PI; body.add(m); }     // the model faces +Z, our cars drive toward -Z
    const r = .384 * K; group.wheelR = r;
    for (const [x, z, slot] of [[-.98, -1.485, 0], [.98, -1.485, 1], [-.985, 1.314, 2], [.985, 1.314, 3]]) {
      const steer = new THREE.Group(), spin = new THREE.Group();
      for (const o of parts) if (o.name.startsWith('w_')) { const m = mesh(o); if (x < 0) m.rotation.y = Math.PI; spin.add(m); }
      steer.add(spin); steer.position.set(x * K, 0, z * K); Object.assign(steer, { front: slot < 2, slot, spin, lift: r - WHEEL.r }); wheels.push(steer); group.add(steer);
    }
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.5, .34, 4), mats.black); belly.position.set(0, .4, -.2); body.add(belly);      // dark filler so you cannot see through the wheel arches
    if (has('Spoiler')) {
      const g = new THREE.Group(), add = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
      add(1.9, .05, .4, 0, .3, 0, mats.black).rotation.x = .12; for (const s of [-1, 1]) { add(.06, .3, .22, s * .55, .14, -.02, mats.black); add(.04, .22, .46, s * .96, .32, 0, mats.paint); }
      g.position.set(0, .98, 1.72); body.add(g);
    }
    const wing = look.all.find(p => /Wings/.test(p));
    if (wing) {
      const span = { 'Glider Wings': 1.25, 'Big Wings': 1.65, 'Mega Wings': 2, 'Giant Wings': 2.4, 'Super Wings': 2.8 }[wing];
      for (const s of [-1, 1]) {
        const sh = new THREE.Shape([[0, -.7], [span, .25], [span, .75], [0, .8]].map(p => new THREE.Vector2(p[0], -p[1])));
        const w = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false }).rotateX(-Math.PI / 2), mats.trim), tip = new THREE.Mesh(new THREE.BoxGeometry(.08, .45, .55), mats.paint);
        w.material = gloss(look.car.trim); w.material.side = THREE.DoubleSide; w.scale.x = s; tip.position.set(s * span, .22, .5); const g = new THREE.Group(); w.castShadow = true; g.add(w, tip); g.position.set(s * .95, .66, .1); g.rotation.z = s * .12; g.side = s; body.add(g);
      }
    }
    body.position.y = -RIDE; group.add(body);
    return { group, body, wheels, look, spin: 0, r, trail: look.all.find(p => /Trail/.test(p)) };
  }
  // Two boosters strapped on top of the car when a rocket has been earned, with flames while it burns.
  buildRocket() {
    const g = new THREE.Group(), white = lambert({ color: 0xf4f6fa }), red = lambert({ color: 0xff4d3d }), dark = lambert({ color: 0x2a3040 });
    const outer = new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .85, depthWrite: false }), inner = new THREE.MeshBasicMaterial({ color: 0xfff3a0 }); g.flames = [];
    for (const s of [-1, 1]) {
      const add = (geo, m, z) => { const o = new THREE.Mesh(geo.rotateX(-Math.PI / 2), m); o.position.set(s * .42, .52, z); o.castShadow = true; g.add(o); return o; };
      add(new THREE.CylinderGeometry(.24, .24, 1.7, 14), white, .75); add(new THREE.ConeGeometry(.24, .6, 14), red, -.4); add(new THREE.CylinderGeometry(.245, .245, .18, 14), red, .2); add(new THREE.CylinderGeometry(.17, .26, .28, 14), dark, 1.72);
      for (const [w, l, m] of [[.25, 2.8, outer], [.14, 1.7, inner]]) { const f = add(new THREE.ConeGeometry(w, l, 12).rotateX(Math.PI).translate(0, -l / 2, 0), m, 1.85); f.castShadow = false; g.flames.push(f); }
    }
    return g;
  }
  setCar(level) { if (this.car) { this.scene.remove(this.car.group); this.car.group.traverse(o => { if (o.isMesh) o.material.dispose(); }); } this.car = this.buildCar(level); this.scene.add(this.car.group); }
  setSling(level) {
    const l = slingLook(level); this.slingColor = l.color; this.posts.forEach(p => { p.scale.set(1 + l.step * .16, 1, 1 + l.step * .16); p.cap.material.color.set(l.color); });
    this.bands.forEach(b => { b.material.color.set(l.color); b.material.emissive.set(l.color).multiplyScalar(l.step >= 3 ? .5 : .12); b.thick = 1 + l.step * .18; });
  }
  portrait(level, canvas) {               // little picture of the car for the upgrade card
    const s = new THREE.Scene(), car = this.buildCar(level).group, cam = new THREE.PerspectiveCamera(30, 1, .1, 50); car.children.forEach(c => { if (c.slot !== undefined) c.position.y = -RIDE + WHEEL.r + c.lift; });
    car.rotation.y = 2.5; s.add(car, new THREE.HemisphereLight(0xffffff, 0xaabbcc, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(3, 6, 5); s.add(d);
    s.background = C(0x8fd4ff); cam.position.set(0, 3, 9.5); cam.lookAt(0, -.15, 0);
    const el = this.renderer.domElement; cam.aspect = el.width / el.height; if (cam.aspect < 1) cam.fov = 30 / cam.aspect; cam.updateProjectionMatrix(); this.renderer.render(s, cam);
    const q = Math.min(el.width, el.height), x = canvas.getContext('2d'); x.drawImage(el, (el.width - q) / 2, (el.height - q) / 2, q, q, 0, 0, canvas.width, canvas.height);
  }

  // ---------- run start / end ----------
  reset(track, best) {
    for (const o of this.hidden) if (o.mesh?.parent) { o.mesh.setMatrixAt(o.slot, tmpM.compose(tmpV.set(o.x, o.y, o.z), tmpQ.setFromAxisAngle(UP, o.rot), tmpS.setScalar(o.scale))); o.mesh.instanceMatrix.needsUpdate = true; }
    this.hidden = []; this.flying.forEach(f => this.scene.remove(f.m)); this.flying = []; this.bits = []; this.flag.visible = false; this.snap = 9; this.shake = 0;
    this.record.visible = best > 30;
    if (best > 30) {
      const p = [], s = best;
      for (let c = 0; c < COLS.length - 1; c++) { const x0 = COLS[c], x1 = COLS[c + 1]; if (Math.abs(x0) > 48 || Math.abs(x1) > 48) continue; const a = [track.cx(s) + x0, track.surface(s, x0), -s], b = [track.cx(s) + x1, track.surface(s, x1), -s]; p.push(...a, ...b, b[0], b[1] + 2.6, b[2], ...a, b[0], b[1] + 2.6, b[2], a[0], a[1] + 2.6, a[2]); }
      this.record.geometry.dispose(); this.record.geometry = new THREE.BufferGeometry(); this.record.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    }
  }
  plantFlag(track, s, off) { off = clamp(off, -30, 30); off += off > 0 ? -2.3 : 2.3;      // beside the car, not through its roof
    this.flag.position.set(track.cx(s) + off, track.surface(s, off), -s); this.flag.visible = true; this.flag.scale.setScalar(.01); }
  bash(o, vel) {                          // a tree or rock gets knocked flying
    if (o.mesh) { o.mesh.setMatrixAt(o.slot, tmpM.makeScale(0, 0, 0)); o.mesh.instanceMatrix.needsUpdate = true; this.hidden.push(o); }
    const m = new THREE.Mesh(this.models[o.type], this.plantMat); m.position.set(o.x, o.y, o.z); m.rotation.y = o.rot; m.scale.setScalar(o.scale); m.castShadow = true; this.scene.add(m);
    this.flying.push({ m, v: V(vel.x * .7 + (Math.random() - .5) * 8, 8 + Math.random() * 5, vel.z * .85), w: V(-5 - Math.random() * 4, 0, (Math.random() - .5) * 8), t: 0 });
    this.spray({ x: o.x, y: o.y + 1.5, z: o.z }, 22, o.rock ? [0xb5a08c, 0x8d7b6b, 0xd0c0b0] : [0x6cc24a, 0x9ad62e, 0x8a5a34], { speed: 7, up: 8, vel: { x: vel.x * .5, z: vel.z * .5 } });
  }

  // ---------- every frame ----------
  frame(dt, sim, pose, mode, track) {
    this.time += dt; const { car } = this, p = pose.p, s = -p.z;
    car.group.position.copy(p); car.group.quaternion.copy(pose.q);
    // True rolling speed when slow, levelling off when fast: any quicker and the spokes flicker and seem to run backwards.
    const roll = sim.state === 'ready' ? 0 : sim.speed / car.r; car.spin -= 14 * Math.tanh(roll / 14) * dt;
    for (const w of car.wheels) { const i = sim.wheelPose(w.slot); w.position.y = WHEEL.y - (sim.state === 'ready' ? WHEEL.rest - .06 : clamp(i.len, .22, .4)) + w.lift; if (w.front) w.rotation.y += (clamp(i.steer * 1.6, -.4, .4) - w.rotation.y) * Math.min(1, dt * 12); w.spin.rotation.x = car.spin; }
    if (car.trail && mode === 'run' && sim.speed > 6) this.spray({ x: p.x, y: p.y - .2, z: p.z + 2 }, 2, car.trail[0] === 'R' ? [0xff4f4f, 0xffa52e, 0xffe94d, 0x5fe36a, 0x4db8ff, 0xb57bff] : [0xffe98a, 0xffffff], { speed: 1.5, up: 2, size: .3, life: 1.1, grav: 1 });
    if (mode === 'run' && sim.wheels > 1 && sim.speed > 9 && Math.random() < sim.speed / 40) {
      const m = track.landMix(s).b; this.spray({ x: p.x + (Math.random() - .5) * 1.6, y: p.y - .8, z: p.z + 1.5 }, 1, [Math.abs(sim.off) < ROAD ? 0xd8dae0 : m.ground2], { speed: 1.5, up: 2.5, size: .34, life: .6, grav: 3 });
    }

    // Rocket boosters
    const boost = this.boost ||= this.buildRocket(), on = sim.rocket === 'on' && mode === 'run'; if (boost.parent !== car.group) car.group.add(boost); boost.visible = sim.rocket !== 'none';
    for (const f of boost.flames) { f.visible = on; f.scale.set(1, 1, .75 + Math.random() * .5); }
    if (on) { this.shake = Math.max(this.shake, .12); this.spray({ x: p.x, y: p.y + .5, z: p.z + 3 }, 2, [0xffe14d, 0xff8a1e, 0xff4d3d, 0xd8dae0], { speed: 3, up: 1.5, size: .5, life: .7, grav: -1 }); }

    // Slingshot bands
    this.snap += dt; const pocket = tmpS;
    if (mode === 'aim' || mode === 'menu') pocket.copy(p).add(tmpV.set(0, -.1, 1.9).applyQuaternion(pose.q)); else pocket.set(0, track.h(0) + 2.1, Math.sin(this.snap * 38) * 2.4 * Math.exp(-this.snap * 4) * (this.snap < 2 ? -1 : 0));
    this.sling.position.y = track.h(0); this.sling.visible = mode !== 'menu' && mode !== 'evolve';
    this.bands.forEach((b, i) => { const a = V((i ? 1 : -1) * 2.7, 2.45, 0), e = pocket.clone(); e.y -= track.h(0); if (mode === 'aim') e.x += (i ? 1 : -1) * .8; b.position.copy(a).add(e).multiplyScalar(.5); const l = a.distanceTo(e); b.lookAt(tmpV.copy(e).add(this.sling.position)); const th = b.thick * clamp(1.5 - l * .06, .7, 1.4); b.scale.set(th, th, l); });

    // Sparkles and knocked-over trees
    let live = 0;
    this.bits = this.bits.filter(b => (b.t += dt) < b.life);
    for (const b of this.bits) {
      b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 6;
      this.bitMesh.setMatrixAt(live, tmpM.compose(tmpV.set(b.x, b.y, b.z), tmpQ.set(Math.sin(b.r) * .7, Math.cos(b.r) * .7, .1, .1).normalize(), tmpS.setScalar(b.size * (1 - b.t / b.life)))); this.bitMesh.setColorAt(live++, b.c);
    }
    this.bitMesh.count = live; this.bitMesh.instanceMatrix.needsUpdate = true; this.bitMesh.instanceColor.needsUpdate = true;
    this.flying = this.flying.filter(f => { f.t += dt; f.v.y -= 20 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += f.w.x * dt; f.m.rotation.z += f.w.z * dt; if (f.t > 1.6) this.scene.remove(f.m); return f.t <= 1.6; });
    if (this.flag.visible) { this.flag.scale.setScalar(Math.min(1, this.flag.scale.x + dt * 4)); this.cloth.rotation.y = Math.sin(this.time * 4) * .25; }
    this.record.material.opacity = .4 + Math.sin(this.time * 4) * .12;

    this.moveCamera(dt, sim, pose, mode, track);
    // Sky, haze and sunshine blend from land to land
    const cs = Math.max(0, -this.cam.position.z), m = track.landMix(cs + 25), k = smooth(0, 1, m.t);
    this.skyMat.uniforms.top.value.set(m.a.sky).lerp(tmpC.set(m.b.sky), k); this.skyMat.uniforms.low.value.set(m.a.fog).lerp(tmpC.set(m.b.fog), k); this.scene.fog.color.copy(this.skyMat.uniforms.low.value);
    const night = (m.a.night ? 1 - k : 0) + (m.b.night ? k : 0); this.sun.intensity = lerp(2.4, 1.5, night); this.hemi.intensity = lerp(1.7, 1.5, night);
    this.sky.position.copy(this.cam.position); this.clouds.position.set(this.cam.position.x * .9, this.cam.position.y * .95, this.cam.position.z); this.clouds.visible = night < .5;
    this.sun.position.set(p.x + 42, p.y + 75, p.z + 26); this.sun.target.position.set(p.x, p.y, p.z - 12);
    this.renderer.render(this.scene, this.cam);
  }

  moveCamera(dt, sim, pose, mode, track) {
    const p = pose.p, s = -p.z, tall = clamp(1.25 / this.cam.aspect, 1, 1.75), goal = V(), look = V(); let speed = 5, fov = 60;
    if (mode === 'menu') { goal.set(p.x + 4.3 * tall, p.y + 1.7, p.z - 5.4 * tall); look.set(p.x, p.y - 1.25 * tall, p.z); speed = 6; }
    else if (mode === 'evolve') {
      const a = this.time * 1.6; goal.set(p.x + Math.sin(a) * 7.5 * tall, p.y + 2.4, p.z + Math.cos(a) * 7.5 * tall); look.copy(p); speed = 9;
      this.burst.position.copy(p).add(tmpV.copy(p).sub(this.cam.position).setY(0).normalize().multiplyScalar(5)); this.burst.lookAt(this.cam.position); this.burst.rotateZ(this.time * .8);
    } else if (mode === 'aim') { goal.set(0, track.h(0) + 5.6 * tall, 14.5 * Math.sqrt(tall)); look.set(0, track.h(0) - .2, -14); speed = 6; }
    else if (mode === 'run') {
      const h = track.heading(s), l = Math.hypot(h, 1), back = (9.5 + sim.speed * .06) * Math.sqrt(tall);
      goal.set(p.x - h / l * back, p.y + 4.3 * Math.sqrt(tall), p.z + back / l); look.set(p.x + h / l * 9, p.y + .4, p.z - 9 / l);
      speed = lerp(1.6, 11, smooth(.1, 1.7, sim.t)); fov = 60 + Math.min(24, sim.speed * .5);        // the camera is left behind at launch, then catches up
    } else { const f = this.flag.position, a = this.time * .25; goal.set(f.x + Math.sin(a) * 9 * tall, f.y + 5, f.z + 11 * tall); look.set(f.x, f.y - .6, f.z); speed = 2.5; }
    const k = 1 - Math.exp(-speed * dt); this.cam.position.lerp(goal, k); this.look.lerp(look, 1 - Math.exp(-(mode === 'run' ? 14 : speed) * dt));
    const cs = -this.cam.position.z, floor = track.surface(cs, this.cam.position.x - track.cx(cs)) + 1.3; if (this.cam.position.y < floor) this.cam.position.y = floor;
    this.fov += (fov - this.fov) * Math.min(1, dt * 4); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); this.cam.lookAt(this.look);
    if (this.shake > .01) { this.cam.position.x += (Math.random() - .5) * this.shake; this.cam.position.y += (Math.random() - .5) * this.shake; this.shake *= Math.exp(-dt * 7); }
  }
  jumpCamera(p) { this.cam.position.set(p.x + 5.2, p.y + 2.2, p.z - 6.4); this.look.copy(p); this.fov = 60; }

  resize() { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // Slow device? Draw fewer pixels first, then drop shadows.
  easier() {
    if (this.ratio > 1) this.ratio = Math.max(1, this.ratio - .5); else if (this.renderer.shadowMap.enabled) { this.renderer.shadowMap.enabled = false; this.sun.castShadow = false; } else if (this.ratio > .7) this.ratio = .7; else return;
    this.renderer.setPixelRatio(this.ratio); this.resize();
  }
}
