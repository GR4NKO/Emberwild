import * as THREE from './three.module.js';
import {
  T, MW, MH, CXT, CYT, ARENA, TILE, at, free, inTown, SPAWN, HOUSES, need, WEAPONS, TIER_NAMES, SKILLS, skillsFor, MAX_RANK,
  MONS, MATS, STATS, STAT_INFO, WEAPON_RECIPE, ARMOR_RECIPE, REFINE_CHANCE, refineCost, MAX_REFINE, POTION_COST, newSave, cleanSave, rng, derive, rankMult
} from './shared.js';

const $ = s => document.querySelector(s);
const COLORS = ['#d64545', '#3f7fd6', '#e0a32e', '#8a52c9', '#2fae8a', '#e46fb0'];
const KEY = 'emberwild-online-v2';
let save = (() => { try { return cleanSave(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return newSave(); } })();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
let D = derive(save);
const NPCS = [
  { id: 'smith', name: 'Hilde the smith', x: 45 * T + 8, y: 46 * T + 8 },
  { id: 'shop', name: 'Brann the merchant', x: 51 * T + 8, y: 46 * T + 8 }
];
const wx = x => x / T;

// ================= renderer & scene =================
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const SKY = new THREE.Color('#9fd0f0');
scene.background = SKY; scene.fog = new THREE.Fog(SKY, 30, 60);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 200);
scene.add(new THREE.HemisphereLight('#d8eeff', '#3e5a30', 1.25));
const sun = new THREE.DirectionalLight('#fff0d0', 1.9);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
sun.shadow.bias = -.0008;
scene.add(sun, sun.target);

// ---------- ground texture ----------
const gc = document.createElement('canvas'); gc.width = MW * T; gc.height = MH * T;
const g = gc.getContext('2d'), r2 = rng(7);
const px = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const grass = (X, Y, b) => { px(b, X, Y, T, T); for (let i = 0; i < 5; i++) px(r2() < .5 ? '#79bd52' : '#4f8d36', X + (r2() * 15 | 0), Y + (r2() * 14 | 0), 1, 2); };
const { G, W, S, TR, P, ST, WL, FL, DG, RF, DR, AR } = TILE;
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  const X = x * T, Y = y * T, t = at(x, y);
  if (t === W) continue;
  if (t === G) grass(X, Y, '#64a846');
  else if (t === DG || t === TR) grass(X, Y, '#548f3b');
  else if (t === FL) { grass(X, Y, '#64a846'); for (let i = 0; i < 3; i++) px(['#f4e06d', '#f28bb0', '#ffffff'][i], X + 2 + (r2() * 11 | 0), Y + 2 + (r2() * 11 | 0), 2, 2); }
  else if (t === S) { px('#e3cb8f', X, Y, T, T); for (let i = 0; i < 6; i++) px('#cfb276', X + (r2() * 15 | 0), Y + (r2() * 15 | 0), 1, 1); }
  else if (t === P) { px('#c8a46a', X, Y, T, T); for (let i = 0; i < 5; i++) px(r2() < .5 ? '#b38f57' : '#d9b880', X + (r2() * 14 | 0), Y + (r2() * 14 | 0), 2, 1); }
  else if (t === ST || t === WL || t === RF || t === DR) { px('#9a9a92', X, Y, T, T); px('#83837c', X, Y + 7, T, 1); px('#83837c', X, Y + 15, T, 1); px('#83837c', X + (y % 2 ? 4 : 11), Y, 1, 7); px('#83837c', X + (y % 2 ? 11 : 4), Y + 8, 1, 7); }
  else if (t === AR) { px('#5d5a55', X, Y, T, T); px('#4b4844', X, Y + 15, T, 1); px('#4b4844', X + 15, Y, 1, T); if (r2() < .15) px('#ff7a2a', X + (r2() * 12 | 0), Y + (r2() * 12 | 0), 3, 1); }
  if (t !== W) for (const [a, b, fx, fy, fw, fh] of [[0, -1, 0, 0, T, 2], [0, 1, 0, T - 2, T, 2], [-1, 0, 0, 0, 2, T], [1, 0, T - 2, 0, 2, T]]) if (at(x + a, y + b) === W) px('#e9e2c4', X + fx, Y + fy, fw, fh);
}
// arena rune ring
g.strokeStyle = '#ff8a3a'; g.lineWidth = 2; g.beginPath(); g.arc((ARENA.x + .5) * T, (ARENA.y + .5) * T, (ARENA.r - 1) * T, 0, 7); g.stroke();
const groundTex = new THREE.CanvasTexture(gc);
groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.magFilter = THREE.NearestFilter; groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshLambertMaterial({ map: groundTex, alphaTest: .5 }));
ground.rotation.x = -Math.PI / 2; ground.position.set(MW / 2, 0, MH / 2); ground.receiveShadow = true;
scene.add(ground);
// water
const wc = document.createElement('canvas'); wc.width = wc.height = 64; const w2 = wc.getContext('2d');
w2.fillStyle = '#2d6dab'; w2.fillRect(0, 0, 64, 64);
for (let i = 0; i < 26; i++) { w2.fillStyle = r2() < .5 ? '#3d84c6' : '#6aaee4'; w2.fillRect(r2() * 60 | 0, r2() * 62 | 0, 3 + (r2() * 6 | 0), 1); }
const waterTex = new THREE.CanvasTexture(wc); waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(70, 70); waterTex.magFilter = THREE.NearestFilter; waterTex.colorSpace = THREE.SRGBColorSpace;
const water = new THREE.Mesh(new THREE.PlaneGeometry(MW + 120, MH + 120), new THREE.MeshLambertMaterial({ map: waterTex }));
water.rotation.x = -Math.PI / 2; water.position.set(MW / 2, -.18, MH / 2); scene.add(water);
// ground edge skirt so land reads as a raised shore
{
  const sk = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (at(x, y) !== W) for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (at(x + a, y + b) === W) sk.push([x, y, a, b]);
  const geo = new THREE.BoxGeometry(1, .2, 1), mat = new THREE.MeshLambertMaterial({ color: '#b89a6a' });
  const im = new THREE.InstancedMesh(geo, mat, sk.length), m4 = new THREE.Matrix4();
  sk.forEach(([x, y, a, b], i) => { m4.makeScale(a ? .08 : 1, 1, b ? .08 : 1); m4.setPosition(x + .5 + a * .46, -.1, y + .5 + b * .46); im.setMatrixAt(i, m4); });
  scene.add(im);
}
// trees
{
  const pos = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (at(x, y) === TR) pos.push([x, y]);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .16, .8, 6), new THREE.MeshLambertMaterial({ color: '#6b4423' }), pos.length);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.62, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), pos.length);
  const top = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.42, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), pos.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), c = new THREE.Color(), tr = rng(99);
  pos.forEach(([x, y], i) => {
    const s = .85 + tr() * .35, ox = (tr() - .5) * .25, oz = (tr() - .5) * .25;
    m4.compose(v.set(x + .5 + ox, .4 * s, y + .5 + oz), q.identity(), new THREE.Vector3(s, s, s)); trunk.setMatrixAt(i, m4);
    e.set(0, tr() * 6, 0); q.setFromEuler(e);
    m4.compose(v.set(x + .5 + ox, 1.05 * s, y + .5 + oz), q, new THREE.Vector3(s, s * .95, s)); crown.setMatrixAt(i, m4);
    m4.compose(v.set(x + .5 + ox, 1.55 * s, y + .5 + oz), q, new THREE.Vector3(s, s, s)); top.setMatrixAt(i, m4);
    c.setHSL(.27 + tr() * .07, .5, .27 + tr() * .08); crown.setColorAt(i, c); c.offsetHSL(0, 0, .06); top.setColorAt(i, c);
  });
  for (const m of [trunk, crown, top]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
}
// houses
for (const [hx, hy] of HOUSES) {
  const cx = CXT + hx + 2, cz = CYT + hy + 1.5, grp = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.5, 2.8), new THREE.MeshLambertMaterial({ color: '#dcbc8c' }));
  wall.position.y = .75;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.95, 1.5, 4), new THREE.MeshLambertMaterial({ color: '#ad4030', flatShading: true }));
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, .78); roof.position.y = 2.25;
  const door = new THREE.Mesh(new THREE.BoxGeometry(.7, 1, .05), new THREE.MeshLambertMaterial({ color: '#5a3a1e' }));
  door.position.set(-.5, .5, 1.42);
  const win = new THREE.Mesh(new THREE.BoxGeometry(.55, .45, .05), new THREE.MeshLambertMaterial({ color: '#a9dcff', emissive: '#334455' }));
  win.position.set(.9, .85, 1.42);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.9, .14, 2.9), new THREE.MeshLambertMaterial({ color: '#7a5030' })); beam.position.y = 1.5;
  grp.add(wall, roof, door, win, beam); grp.position.set(cx, 0, cz);
  grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(grp);
}
// arena stones and lamp posts
{
  const mat = new THREE.MeshLambertMaterial({ color: '#6c6862', flatShading: true }), glow = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, x = ARENA.x + .5 + Math.cos(a) * (ARENA.r + .7), z = ARENA.y + .5 + Math.sin(a) * (ARENA.r + .7);
    if (Math.abs(Math.cos(a)) < .2 && Math.sin(a) > 0) continue; // gap for the road
    const s = new THREE.Mesh(new THREE.BoxGeometry(.6, 2 + (i % 3) * .4, .6), mat); s.position.set(x, 1, z); s.rotation.set((i % 2 - .5) * .12, a, 0); s.castShadow = true; scene.add(s);
    const r = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .62), glow); r.position.set(x, 1.4, z); r.rotation.y = a; scene.add(r);
  }
  const post = new THREE.MeshLambertMaterial({ color: '#3a2e24' }), lampM = new THREE.MeshBasicMaterial({ color: '#ffd27a' });
  for (const [x, z] of [[CXT - 1.6, CYT - 7], [CXT + 1.6, CYT - 7], [CXT - 1.6, CYT + 7], [CXT + 1.6, CYT + 7], [CXT - 7, CYT - 1.6], [CXT - 7, CYT + 1.6], [CXT + 7, CYT - 1.6], [CXT + 7, CYT + 1.6]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1.6, 6), post); p.position.set(x, .8, z); p.castShadow = true;
    const l = new THREE.Mesh(new THREE.BoxGeometry(.22, .22, .22), lampM); l.position.set(x, 1.65, z);
    scene.add(p, l);
  }
}

// ================= pixel sprites =================
const texCache = new Map();
function makeTex(key, size, draw) {
  let t = texCache.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  draw(x, size);
  t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false;
  texCache.set(key, t); return t;
}
const BLADE = ['#a58a6a', '#b08d57', '#c9ccd2', '#9fe0ff', '#ff9a4a'];
function heroTex(col, dir, leg, swing, wtype, tier = 1, extra = '') {
  return makeTex(['h', col, dir, leg, swing, wtype, tier, extra].join('|'), 32, (c) => {
    const ox = 16, oy = 30;
    const r = (cl, a, b, w, h) => { c.fillStyle = cl; c.fillRect(ox + a, oy + b, w, h); };
    const m = dir === 1 ? -1 : 1, wr = (cl, a, b, w, h) => r(cl, m > 0 ? a : -a - w, b, w, h);
    const bl = BLADE[tier] || '#c9ccd2';
    const weapon = () => {
      if (swing) {
        if (wtype === 'bow') { wr('#8a5a2a', 5, -13, 1, 9); wr('#f2e6c0', 6, -9, 6, 1); return; }
        if (wtype === 'staff') { wr('#7a5a3a', 5, -18, 1, 16); wr('#bfe4ff', 4, -21, 3, 3); wr('#ffffff', 5, -20, 1, 1); return; }
        if (wtype === 'fist') { if (dir === 0) r('#f2c14e', -1, -5, 3, 3); else if (dir === 3) r('#f2c14e', -1, -15, 3, 3); else wr('#f2c14e', 6, -9, 3, 3); return; }
        const L = wtype === 'great' ? 13 : 9, Wd = wtype === 'great' ? 3 : 2;
        if (dir === 0) r(bl, -1, -5, Wd, L); else if (dir === 3) r(bl, -1, -14 - L, Wd, L); else wr(bl, 5, -9, L, Wd);
        return;
      }
      if (wtype === 'sword') { wr(bl, 5, -12, 1, 7); wr('#6a4a22', 4, -6, 3, 1); }
      else if (wtype === 'great') { wr(bl, 5, -20, 2, 13); wr('#6a4a22', 4, -7, 4, 1); }
      else if (wtype === 'bow') { wr('#8a5a2a', 5, -14, 1, 10); wr('#8a5a2a', 6, -15, 1, 1); wr('#8a5a2a', 6, -4, 1, 1); wr('#f2e6c0', 7, -14, 1, 10); }
      else if (wtype === 'staff') { wr('#7a5a3a', 6, -20, 1, 20); wr('#59b6ff', 5, -23, 3, 3); }
      else if (wtype === 'fist') { r('#f2c14e', -6, -6, 2, 2); r('#f2c14e', 4, -6, 2, 2); }
    };
    c.fillStyle = 'rgba(0,0,0,0)';
    if (dir === 3) weapon();
    r('#3a2a1c', -3, -4 - (leg > 0 ? 1 : 0), 2, 4); r('#3a2a1c', 1, -4 - (leg < 0 ? 1 : 0), 2, 4);
    r(col, -4, -10, 8, 6); r('#2a1d12', -4, -6, 8, 1); r('#e8c27a', -1, -6, 2, 1);
    r(col, -5, -9 + (leg > 0 ? 1 : 0), 1, 4); r(col, 4, -9 + (leg < 0 ? 1 : 0), 1, 4);
    r('#f1c27d', -5, -6 + (leg > 0 ? 1 : 0), 1, 1); r('#f1c27d', 4, -6 + (leg < 0 ? 1 : 0), 1, 1);
    r('#f1c27d', -3, -15, 6, 5);
    const hair = extra === 'smith' ? '#c9c9c9' : extra === 'shop' ? '#2a1a0e' : '#5b3a1e';
    if (dir === 3) r(hair, -3, -15, 6, 5); else { r(hair, -3, -16, 6, 2); if (dir === 1) r(hair, 1, -15, 2, 3); if (dir === 2) r(hair, -3, -15, 2, 3); }
    if (dir === 0) { r('#222', -2, -13, 1, 1); r('#222', 1, -13, 1, 1); } else if (dir === 1) r('#222', -2, -13, 1, 1); else if (dir === 2) r('#222', 1, -13, 1, 1);
    if (extra === 'smith') { r('#6b4423', -3, -10, 6, 7); r('#c9c9c9', -2, -12, 4, 2); r('#555a60', 6, -13, 3, 2); r('#7a5a3a', 7, -11, 1, 6); }
    if (extra === 'shop') { r('#3f2a14', -5, -17, 10, 2); r('#3f2a14', -3, -19, 6, 2); r('#7a4a1a', 6, -7, 6, 5); r('#f2c14e', 8, -6, 2, 2); }
    if (dir !== 3 && !extra) weapon();
  });
}
function monTex(t, frame, face) {
  const size = t === 'golem' ? 64 : 32;
  return makeTex(['m', t, frame, face].join('|'), size, (c, s) => {
    if (face < 0) { c.translate(s, 0); c.scale(-1, 1); }
    const ox = s / 2, oy = s - 2, r = (cl, a, b, w, h) => { c.fillStyle = cl; c.fillRect(ox + a, oy + b, w, h); };
    if (t === 'slime') {
      const w = 13 + frame, h = 9 - frame;
      r('#3f9e3f', -Math.floor(w / 2), -h, w, h); r('#4fc04f', -Math.floor(w / 2) + 1, -h - 1, w - 2, h - 1); r('#4fc04f', -Math.floor(w / 2) + 3, -h - 3, w - 6, 2);
      r('#a8f0a8', -4, -h, 3, 2); r('#143014', -3, -h + 3, 1, 2); r('#143014', 2, -h + 3, 1, 2);
    } else if (t === 'wolf') {
      const l = frame;
      r('#5e606b', -6, -4, 2, 4 - l); r('#5e606b', -2, -4, 2, 3 + l); r('#5e606b', 2, -4, 2, 4 - l); r('#5e606b', 5, -4, 2, 3 + l);
      r('#7d7f8a', -7, -10, 14, 7); r('#a3a5ae', -5, -5, 10, 1); r('#7d7f8a', -11, -12, 4, 3);
      r('#7d7f8a', 5, -14, 7, 7); r('#5c5e68', 6, -16, 2, 2); r('#5c5e68', 10, -16, 2, 2); r('#8d8f9a', 11, -11, 4, 3); r('#ffe14a', 9, -12, 1, 1); r('#1a1a1a', 14, -11, 1, 1);
    } else if (t === 'skel') {
      const l = frame;
      r('#d9d4c4', -3, -5, 1, 5 - l); r('#d9d4c4', 2, -5, 1, 4 + l);
      r('#e6e1d2', -4, -11, 8, 6); r('#3a352c', -3, -10, 6, 1); r('#3a352c', -3, -8, 6, 1);
      r('#d9d4c4', -6, -11, 1, 6); r('#d9d4c4', 5, -11, 1, 6); r('#8a6a4a', 6, -15, 1, 9); r('#b7b2a6', 5, -16, 3, 1);
      r('#eeeadc', -4, -18, 8, 7); r('#1a1a1a', -2, -16, 2, 2); r('#1a1a1a', 1, -16, 2, 2); r('#ff5a3a', -1, -16, 1, 1); r('#1a1a1a', -2, -12, 5, 1);
    } else {
      const l = frame;
      r('#4d4541', -14, -14 - l * 2, 10, 14); r('#4d4541', 4, -14 - (1 - l) * 2, 10, 14);
      r('#6e6560', -18, -40, 36, 27); r('#625a55', -18, -16, 36, 3);
      r('#ff8a3a', -2, -36, 4, 14); r('#ff8a3a', -10, -29, 20, 2); r('#ffd08a', -1, -33, 2, 6);
      r('#7d746e', -26, -44, 12, 12); r('#7d746e', 14, -44, 12, 12); r('#4f7a3a', -25, -45, 8, 3); r('#4f7a3a', 16, -45, 6, 2);
      r('#6e6560', -26, -32, 9, 18); r('#6e6560', 17, -32, 9, 18); r('#5d5450', -28, -15, 12, 9); r('#5d5450', 16, -15, 12, 9);
      r('#7d746e', -9, -54, 18, 14); r('#5d5450', -9, -42, 18, 2); r('#ffb347', -4, -49, 4, 3); r('#ffb347', 3, -49, 4, 3); r('#ff6a1a', -1, -45, 3, 1);
    }
  });
}
const npcTex = (id) => heroTex(id === 'smith' ? '#6b6f78' : '#9c6b30', 0, 0, 0, 'sword', 1, id);

// ================= entities =================
const ov = $('#ov');
const shadowGeo = new THREE.CircleGeometry(.36, 16), shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .3, depthWrite: false });
const ents = new Map(); // key -> entity
function mkEnt(key, size, kind) {
  const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: .5 });
  const spr = new THREE.Sprite(mat); spr.center.set(.5, 2 / size); const sc = size / T; spr.scale.set(sc, sc, 1);
  const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; if (size > 32) sh.scale.setScalar(3.2);
  const grp = new THREE.Group(); grp.add(spr, sh); scene.add(grp);
  spr.userData.key = key;
  const e = { key, kind, grp, spr, x: 0, y: 0, tx: 0, ty: 0, flash: 0, lbl: null, seen: 0, swing: 0, size };
  ents.set(key, e); return e;
}
function setMap(e, t) { const m = e.spr.material; if (m.map !== t) { const had = !!m.map; m.map = t; if (!had) m.needsUpdate = true; } }
function rmEnt(e) { scene.remove(e.grp); e.spr.material.dispose(); if (e.lbl) e.lbl.remove(); if (e.bub) e.bub.remove(); ents.delete(e.key); }
function label(e, html, cls) {
  if (!e.lbl) { e.lbl = document.createElement('div'); e.lbl.className = 'lbl ' + cls; ov.append(e.lbl); }
  return e.lbl;
}
for (const n of NPCS) { const e = mkEnt('n' + n.id, 32, 'npc'); e.x = e.tx = n.x; e.y = e.ty = n.y; setMap(e, npcTex(n.id)); e.npc = n; const l = label(e, '', 'npc'); l.textContent = n.name; }

// ================= network =================
let ws = null, myId = 0, online = false, started = false, players = [], bossInfo = { hp: 1, mhp: 1, resp: 0 }, st = { hp: 1, mp: 0, dead: 0, cds: {} };
const pl = { x: SPAWN.x, y: SPAWN.y, dir: 0, moving: false, walk: 0, swing: 0 };
const sendMsg = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function connect() {
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  try { ws = new WebSocket(url); } catch { $('#tmsg').textContent = 'Can’t reach the server.'; return; }
  ws.onopen = () => { online = true; $('#conn').style.display = 'none'; sendMsg({ t: 'join', save }); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  ws.onclose = () => {
    online = false; $('#net').textContent = 'Offline';
    if (started) { $('#conn').style.display = 'block'; setTimeout(connect, 2000); }
    else { $('#tmsg').textContent = 'Can’t reach the server. Retrying…'; setTimeout(connect, 2500); }
  };
}
function onMsg(m) {
  switch (m.t) {
    case 'welcome': myId = m.id; pl.x = m.x; pl.y = m.y; if (!started) begin(); break;
    case 'me': save = m.s; D = m.d; st.hp = m.hp; st.mp = m.mp; store(); hudDirty = true; refreshButtons(); if (modalOpen) renderModal(); break;
    case 'st': st = m; break;
    case 'snap': onSnap(m); break;
    case 'ev': for (const e of m.e) onEv(e); break;
    case 'tp': pl.x = m.x; pl.y = m.y; break;
    case 'toast': toast(m.txt); break;
    case 'sys': addLog('', m.txt, 'sys'); break;
    case 'chat': {
      addLog(m.n, m.txt);
      const e = m.p === myId ? meEnt : ents.get('p' + m.p);
      if (e) { if (!e.bub) { e.bub = document.createElement('div'); e.bub.className = 'bub'; ov.append(e.bub); } e.bub.textContent = m.txt; e.bubT = 6; }
      break;
    }
    case 'loot': {
      const parts = ['+' + m.g + ' gold'].concat(m.got); floatAt(m.x, m.y, parts.join(' · '), '#f2c14e', 1.3);
      break;
    }
    case 'refine': toast(m.ok ? 'Refine success: +' + m.r : (m.drop ? 'Refine failed. Dropped to +' + m.r : 'Refine failed')); break;
  }
}
const seenP = new Set(), seenM = new Set();
function onSnap(m) {
  players = m.p; bossInfo = m.b;
  seenP.clear(); seenM.clear();
  for (const p of m.p) {
    const [id, n, c, x, y, d, mv, lvl, hp, mhp, w, dead] = p;
    if (id === myId) continue;
    const k = 'p' + id; seenP.add(k);
    let e = ents.get(k); if (!e) { e = mkEnt(k, 32, 'player'); e.x = x; e.y = y; }
    Object.assign(e, { tx: x, ty: y, dir: d, mv, n, c, lvl, hp, mhp, w, dead, id });
  }
  for (const mm of m.m) {
    const [id, t, x, y, hp, face, fl] = mm;
    const k = 'm' + id; seenM.add(k);
    let e = ents.get(k); if (!e) { e = mkEnt(k, t === 'golem' ? 64 : 32, 'mon'); e.x = x; e.y = y; e.ph = Math.random() * 6; }
    Object.assign(e, { tx: x, ty: y, t, hp, face, fl, id, mhp: MONS[t].hp });
  }
  for (const e of [...ents.values()]) {
    if (e.kind === 'player' && !seenP.has(e.key)) rmEnt(e);
    if (e.kind === 'mon' && !seenM.has(e.key) && !e.dying) rmEnt(e);
  }
  if (target && !ents.get('m' + target)) { target = 0; auto = false; }
  $('#net').textContent = 'Online · ' + m.p.length + ' here';
}
const meEnt = mkEnt('me', 32, 'me');
{ const l = label(meEnt, '', 'you'); }

// ================= effects =================
const fx = [];
const ringGeo = new THREE.RingGeometry(.85, 1, 40);
function fxRing(x, y, r, color, dur = .4, grow = true) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(wx(x), .06, wx(y)); scene.add(m);
  fx.push({ m, t: 0, dur, up: t => { const s = (grow ? .3 + .7 * t : 1) * r / T; m.scale.set(s, s, s); m.material.opacity = 1 - t; } });
}
const ballGeo = new THREE.SphereGeometry(.12, 8, 6);
function fxProj(ax, ay, bx, by, color, dur = .18, size = 1, after) {
  const m = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color })); m.scale.setScalar(size); scene.add(m);
  fx.push({ m, t: 0, dur, up: t => m.position.set(wx(ax + (bx - ax) * t), .7 + Math.sin(t * 3.14) * .4, wx(ay + (by - ay) * t)), end: after });
}
const arcGeo = new THREE.RingGeometry(.55, 1, 20, 1, -1, 2);
function fxSlash(x, y, ang, r, color = '#ffffff') {
  const m = new THREE.Mesh(arcGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = -ang; m.position.set(wx(x), .5, wx(y)); const s = r / T; m.scale.set(s, s, s); scene.add(m);
  fx.push({ m, t: 0, dur: .2, up: t => { m.material.opacity = .9 * (1 - t); m.rotation.z = -ang + (t - .5) * .8; } });
}
function fxColumn(x, y, color, dur = .6, h = 2) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, h, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(wx(x), h / 2, wx(y)); scene.add(m);
  fx.push({ m, t: 0, dur, up: t => { m.material.opacity = .55 * (1 - t); m.scale.set(1 + t, 1, 1 + t); } });
}
const teleMat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide });
function fxTele(e) {
  const grp = new THREE.Group(); grp.position.set(wx(e.x), .05, wx(e.y)); scene.add(grp);
  let fill;
  if (e.s === 'circle') {
    const out = new THREE.Mesh(new THREE.CircleGeometry(e.r / T, 40), teleMat('#ff3a2a')); out.rotation.x = -Math.PI / 2;
    fill = new THREE.Mesh(new THREE.CircleGeometry(e.r / T, 40), teleMat('#ff6a3a')); fill.rotation.x = -Math.PI / 2; fill.position.y = .01;
    grp.add(out, fill);
  } else {
    const gm = new THREE.PlaneGeometry(e.len / T, e.w / T); gm.translate(e.len / T / 2, 0, 0); gm.rotateX(-Math.PI / 2);
    const out = new THREE.Mesh(gm, teleMat('#ff3a2a')); fill = new THREE.Mesh(gm, teleMat('#ff6a3a')); fill.position.y = .01;
    grp.add(out, fill); grp.rotation.y = -e.a;
  }
  fx.push({ m: grp, t: 0, dur: e.dur, up: t => { if (e.s === 'circle') fill.scale.setScalar(Math.max(.01, t)); else fill.scale.set(Math.max(.01, t), 1, 1); } });
}
function floatAt(x, y, txt, color, dur = .9, big = false) {
  const d = document.createElement('div'); d.className = 'num'; d.textContent = txt; d.style.color = color; if (big) d.style.fontSize = '24px';
  ov.append(d); nums.push({ d, x, y, t: 0, dur, h: 1.6 });
}
const nums = [];
let shake = 0;
function onEv(e) {
  const pe = id => id === myId ? meEnt : ents.get('p' + id);
  const mp = id => ents.get('m' + id);
  if (e.k === 'dmg') { floatAt(e.x, e.y, (e.c ? 'CRIT ' : '') + e.v, e.c ? '#ffd34a' : '#ffffff', .8, e.c); const m = mp(e.m); if (m) m.flash = .12; }
  else if (e.k === 'pdmg') { const p = pe(e.p); if (p) { floatAt(p.x, p.y, '-' + e.v, '#ff5a4a'); p.flash = .2; } if (e.p === myId) shake = .25; }
  else if (e.k === 'heal') { const p = pe(e.p); if (p) { floatAt(p.x, p.y, '+' + e.v, '#6dff8a'); fxColumn(p.x, p.y, '#6dff8a', .7); } }
  else if (e.k === 'die') { const m = mp(e.m); if (m) { fxRing(m.x, m.y, m.t === 'golem' ? 90 : 22, '#ffe7a8', .5); m.dying = .4; } }
  else if (e.k === 'lvl') { const p = pe(e.p); if (p) { fxColumn(p.x, p.y, '#f2c14e', 1.2, 3); fxRing(p.x, p.y, 40, '#f2c14e', .8); if (e.p === myId) floatAt(p.x, p.y - 10, 'LEVEL UP', '#f2c14e', 1.4, true); } }
  else if (e.k === 'atk') {
    const p = pe(e.p), m = mp(e.m); if (!p || !m) return;
    p.swing = .22; faceTo(p, m);
    if (e.w === 'bow') fxProj(p.x, p.y, m.x, m.y, '#ffe9a8', .18, .7);
    else if (e.w === 'staff') fxProj(p.x, p.y, m.x, m.y, '#8fd0ff', .2, 1.2);
    else fxSlash(p.x, p.y, Math.atan2(m.y - p.y, m.x - p.x), e.w === 'great' ? 30 : 22, e.w === 'fist' ? '#f2c14e' : '#ffffff');
  }
  else if (e.k === 'skill') {
    const p = pe(e.p); if (!p) return; p.swing = .3; const ang = Math.atan2(e.fy, e.fx), sk = SKILLS[e.s];
    if (Math.abs(e.fx) > Math.abs(e.fy)) p.dir = e.fx < 0 ? 1 : 2; else p.dir = e.fy < 0 ? 3 : 0;
    if (e.s === 'cleave' || e.s === 'shock') { fxSlash(p.x, p.y, ang, sk.r + 6, e.s === 'shock' ? '#9ad8ff' : '#fff2c0'); fxSlash(p.x, p.y, ang + .3, sk.r, '#ffffff'); }
    else if (e.s === 'breaker' || e.s === 'jab') { fxRing(e.x, e.y, 20, '#ffd34a', .3); }
    else if (e.s === 'quake') { fxRing(p.x, p.y, sk.r, '#d9a05a', .5); fxRing(p.x, p.y, sk.r * .6, '#ffe0a0', .35); if (e.p === myId) shake = .2; }
    else if (e.s === 'charge') { fxRing(e.x, e.y, 30, '#ffffff', .35); }
    else if (e.s === 'power') { fxProj(p.x, p.y, e.x, e.y, '#fff3a0', .15, 1.4); }
    else if (e.s === 'rain') { for (let i = 0; i < 4; i++) setTimeout(() => fxRing(e.x, e.y, sk.r, '#ffe9a8', .4), 300 + i * 450); }
    else if (e.s === 'fireball') { fxProj(p.x, p.y, e.x, e.y, '#ff7a2a', .25, 2.2, () => { fxRing(e.x, e.y, sk.r, '#ff9a3a', .45); fxColumn(e.x, e.y, '#ff6a1a', .4, 1.2); }); }
    else if (e.s === 'nova') { fxRing(p.x, p.y, sk.r, '#9fe4ff', .55); fxColumn(p.x, p.y, '#c8f0ff', .5, 1.4); }
    else if (e.s === 'heal') { fxRing(p.x, p.y, sk.r, '#6dff8a', .6); }
  }
  else if (e.k === 'tele') fxTele(e);
  else if (e.k === 'boom') {
    if (e.s === 'circle') { fxRing(e.x, e.y, e.r, '#ff9a3a', .4); fxColumn(e.x, e.y, '#ff6a1a', .35, 1.5); }
    else fxRing(e.x + Math.cos(e.a) * e.len / 2, e.y + Math.sin(e.a) * e.len / 2, e.len / 2, '#ff9a3a', .4);
    if (Math.hypot(pl.x - e.x, pl.y - e.y) < 220) shake = .3;
  }
}
const faceTo = (p, m) => { const dx = m.x - p.x, dy = m.y - p.y; if (Math.abs(dx) > Math.abs(dy)) p.dir = dx < 0 ? 1 : 2; else p.dir = dy < 0 ? 3 : 0; };

// ================= input =================
const keys = new Set(); const joy = { x: 0, y: 0 };
let target = 0, auto = false, atkClient = 0;
const typing = () => document.activeElement && document.activeElement.tagName === 'INPUT';
addEventListener('keydown', e => {
  if (typing()) { if (e.key === 'Escape') { $('#chatbar').classList.remove('on'); document.activeElement.blur(); } return; }
  if (!started) return;
  const k = e.key.toLowerCase();
  if (e.key === 'Enter') { e.preventDefault(); openChat(); return; }
  if (e.key === 'Escape') { closeModal(); return; }
  if (modalOpen) return;
  keys.add(k);
  if (k === ' ') { e.preventDefault(); attackPress(); }
  if (k === 'tab') { e.preventDefault(); cycleTarget(); }
  if (k === '1' || k === '2' || k === '3') useSkillSlot(+k - 1);
  if (k === 'q') sendMsg({ t: 'pot' });
  if (k === 'e') talk();
  if (k === 'm' || k === 'c') openMenu();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
const stick = $('#stick'), knob = $('#knob'); let sid = null;
const sm = e => { const r = stick.getBoundingClientRect(); let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const d = Math.hypot(x, y), mx = 46; if (d > mx) { x *= mx / d; y *= mx / d; } knob.style.transform = `translate(${x}px,${y}px)`; joy.x = x / mx; joy.y = y / mx; };
stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); sm(e); });
stick.addEventListener('pointermove', e => { if (e.pointerId === sid) sm(e); });
const se = () => { sid = null; joy.x = joy.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', se); stick.addEventListener('pointercancel', se);
$('#bA').addEventListener('pointerdown', e => { e.preventDefault(); attackPress(); });
$('#bP').addEventListener('click', () => sendMsg({ t: 'pot' }));
['s0', 's1', 's2'].forEach((id, i) => $('#' + id).addEventListener('pointerdown', e => { e.preventDefault(); useSkillSlot(i); }));
$('#bM').addEventListener('click', openMenu);
$('#bT').addEventListener('click', talk);
const openChat = () => { $('#chatbar').classList.add('on'); $('#chatin').focus(); };
$('#bC').addEventListener('click', openChat);
$('#chatbar').addEventListener('submit', e => { e.preventDefault(); const i = $('#chatin'), t = i.value.trim(); i.value = ''; i.blur(); $('#chatbar').classList.remove('on'); if (t) sendMsg({ t: 'chat', txt: t }); });
// tap a monster or NPC to select it
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerdown', e => {
  if (!started) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const sprites = [...ents.values()].filter(x => x.kind === 'mon' || x.kind === 'npc').map(x => x.spr);
  const hit = ray.intersectObjects(sprites)[0];
  if (!hit) return;
  const en = ents.get(hit.object.userData.key);
  if (en.kind === 'npc') { if (dist(en, pl) < 60) openNpc(en.npc.id); else toast('Walk closer to talk'); return; }
  target = en.id; auto = true;
});
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const monList = () => [...ents.values()].filter(e => e.kind === 'mon' && !e.dying);
function nearestMon(maxD) { let best = null, bd = maxD; for (const m of monList()) { const d = dist(m, pl); if (d < bd) { bd = d; best = m; } } return best; }
function attackPress() {
  const cur = ents.get('m' + target);
  if (!cur || cur.dying) { const m = nearestMon(170); if (!m) { toast('No monster nearby'); return; } target = m.id; }
  auto = true;
}
function cycleTarget() {
  const list = monList().filter(m => dist(m, pl) < 200).sort((a, b) => dist(a, pl) - dist(b, pl));
  if (!list.length) return; const i = list.findIndex(m => m.id === target); target = list[(i + 1) % list.length].id;
}
function useSkillSlot(i) {
  const id = skillsFor(save.wtype)[i]; if (!id) return;
  if (!(save.skills[id] > 0)) { openMenu('skills'); return; }
  let tg = ents.get('m' + target);
  const sk = SKILLS[id];
  if ((!tg || tg.dying) && ['single', 'blast', 'zone'].includes(sk.shape)) { const m = nearestMon((sk.range || D.range) + 12); if (m) { tg = m; target = m.id; } }
  const [fx, fy] = tg ? [tg.x - pl.x, tg.y - pl.y] : [[0, -1, 1, 0][pl.dir] || 0, [1, 0, 0, -1][pl.dir]];
  sendMsg({ t: 'skill', s: id, id: tg ? tg.id : 0, fx, fy });
}
const nearNpc = () => NPCS.find(n => dist(n, pl) < 50);
function talk() { const n = nearNpc(); if (n) openNpc(n.id); }

// ================= HUD =================
let hudDirty = true, toastT = 0;
const toast = s => { const e = $('#toast'); e.textContent = s; e.style.opacity = 1; toastT = 2.4; };
const logEl = $('#log');
function addLog(who, txt, cls) {
  const d = document.createElement('div'); if (cls) d.className = cls;
  if (who) { const em = document.createElement('em'); em.textContent = who + ': '; d.append(em); }
  d.append(document.createTextNode(txt)); logEl.append(d);
  while (logEl.children.length > 6) logEl.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 14000);
}
function refreshButtons() {
  skillsFor(save.wtype).forEach((id, i) => {
    const b = $('#s' + i), r = save.skills[id] || 0;
    b.querySelector('b').textContent = SKILLS[id].name;
    b.classList.toggle('lock', !r); b.dataset.id = id;
  });
  $('#potn').textContent = save.pots;
  $('#mdot').style.display = save.sp > 0 || save.kp > 0 ? 'block' : 'none';
}
const mini = $('#mini'), mc = mini.getContext('2d');
const miniBase = document.createElement('canvas'); miniBase.width = MW; miniBase.height = MH;
{
  const b = miniBase.getContext('2d'), col = { [G]: '#5fa443', [W]: '#2c6aa8', [S]: '#e3cb8f', [TR]: '#2f6b2a', [P]: '#c8a46a', [ST]: '#9a9a92', [WL]: '#c79a63', [FL]: '#5fa443', [DG]: '#4f9139', [RF]: '#a8402f', [DR]: '#c79a63', [AR]: '#5d5a55' };
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { b.fillStyle = col[at(x, y)]; b.fillRect(x, y, 1, 1); }
}
function drawMini() {
  const z = 2, cx = pl.x / T, cy = pl.y / T, half = 52 / z;
  mc.imageSmoothingEnabled = false; mc.fillStyle = '#2c6aa8'; mc.fillRect(0, 0, 104, 104);
  mc.drawImage(miniBase, cx - half, cy - half, half * 2, half * 2, 0, 0, 104, 104);
  const dot = (x, y, c, s) => { mc.fillStyle = c; mc.fillRect(Math.round((x / T - cx + half) * z) - s / 2, Math.round((y / T - cy + half) * z) - s / 2, s, s); };
  for (const e of ents.values()) {
    if (e.kind === 'player') dot(e.x, e.y, '#7fe0ff', 5);
    else if (e.kind === 'mon' && e.t === 'golem') dot(e.x, e.y, '#ff3a2a', 8);
    else if (e.kind === 'npc') dot(e.x, e.y, '#f2c14e', 4);
  }
  dot(pl.x, pl.y, '#ffffff', 5);
  // arrow to boss when off-map
  const bx = (ARENA.x + .5 - cx) * z, by = (ARENA.y + .5 - cy) * z;
  if (Math.abs(bx) > 48 || Math.abs(by) > 48) { const a = Math.atan2(by, bx); mc.fillStyle = bossInfo.resp ? '#888' : '#ff3a2a'; mc.beginPath(); const r = 44; mc.arc(52 + Math.cos(a) * r, 52 + Math.sin(a) * r, 4, 0, 7); mc.fill(); }
}
let lastHud = '';
function hud() {
  const k = [save.n, save.lvl, st.hp, st.mp, D.mhp, D.mmp, save.xp, save.gold, save.pots, target, bossInfo.hp, bossInfo.resp].join('|');
  if (k !== lastHud) {
    lastHud = k;
    $('#nm').textContent = save.n; $('#lv').textContent = save.lvl;
    $('#hp i').style.width = (st.hp / D.mhp * 100) + '%'; $('#hp span').textContent = st.hp + ' / ' + D.mhp;
    $('#mp i').style.width = (st.mp / D.mmp * 100) + '%'; $('#mp span').textContent = st.mp + ' / ' + D.mmp;
    $('#xp i').style.width = (save.xp / need(save.lvl) * 100) + '%';
    $('#gold').textContent = save.gold; $('#potn').textContent = save.pots;
  }
  const tg = ents.get('m' + target);
  if (tg && !tg.dying) { $('#tgt').style.display = 'block'; const d = MONS[tg.t]; $('#tgtn').textContent = d.name + ' · Lv ' + d.lvl; $('#tgt .bar i').style.width = (tg.hp / tg.mhp * 100) + '%'; $('#tgt .bar span').textContent = tg.hp + ' / ' + tg.mhp; }
  else $('#tgt').style.display = 'none';
  const nearBoss = Math.hypot(pl.x / T - ARENA.x, pl.y / T - ARENA.y) < ARENA.r + 9;
  $('#bossbar').style.display = nearBoss ? 'block' : 'none';
  if (nearBoss) {
    if (bossInfo.resp) { $('#bossn').textContent = 'Ashen Golem returns in ' + Math.floor(bossInfo.resp / 60) + ':' + String(bossInfo.resp % 60).padStart(2, '0'); $('#bossbar .bar i').style.width = '0%'; }
    else { $('#bossn').textContent = 'Ashen Golem · Lv 18 · ' + bossInfo.hp + ' / ' + bossInfo.mhp; $('#bossbar .bar i').style.width = (bossInfo.hp / bossInfo.mhp * 100) + '%'; }
  }
  skillsFor(save.wtype).forEach((id, i) => { const c = st.cds && st.cds[id] || 0; $('#s' + i + ' .cd').style.height = Math.min(100, c / SKILLS[id].cd * 100) + '%'; });
  $('#bT').style.display = nearNpc() ? 'block' : 'none';
  $('#dead').style.display = st.dead ? 'grid' : 'none'; if (st.dead) $('#deadt').textContent = 'Rising in town in ' + st.dead;
}

// ================= menus =================
let modalOpen = false, modalKind = '', modalTab = '';
const modal = $('#modal');
function openModal(kind, tab) { modalKind = kind; modalTab = tab; modalOpen = true; modal.classList.add('on'); keys.clear(); renderModal(); }
function closeModal() { modalOpen = false; modal.classList.remove('on'); }
$('#mclose').addEventListener('click', closeModal);
modal.addEventListener('pointerdown', e => { if (e.target === modal) closeModal(); });
function openMenu(tab) { openModal('menu', typeof tab === 'string' ? tab : 'stats'); }
function openNpc(id) { openModal(id, id === 'smith' ? 'forge' : 'shop'); }
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const btn = (txt, go, on, f) => { const b = el('button', 'btn' + (go ? ' go' : ''), txt); b.disabled = !on; b.onclick = f; return b; };
const wName = (type, w) => TIER_NAMES[w.t] + ' ' + WEAPONS[type].name + (w.r ? ' +' + w.r : '');
const aName = a => a.t ? TIER_NAMES[a.t] + ' armour' + (a.r ? ' +' + a.r : '') : 'No armour';
function costPills(c) {
  const box = el('div');
  const g = el('span', 'pill' + (save.gold < c.gold ? ' miss' : ''), c.gold + 'g'); box.append(g);
  for (const k in c.mats) box.append(el('span', 'pill' + ((save.mats[k] || 0) < c.mats[k] ? ' miss' : ''), c.mats[k] + ' ' + MATS[k] + ' (' + (save.mats[k] || 0) + ')'));
  return box;
}
const canPay = c => save.gold >= c.gold && Object.keys(c.mats).every(k => (save.mats[k] || 0) >= c.mats[k]);
function row(title, sub, right) { const r = el('div', 'row'), t = el('div', 't'); t.append(el('div', '', title)); if (sub) t.append(typeof sub === 'string' ? el('div', 'small', sub) : sub); r.append(t); for (const x of [].concat(right || [])) r.append(x); return r; }
function renderModal() {
  const tabs = $('#tabs'), body = $('#mbody'); tabs.textContent = ''; body.textContent = '';
  const tabDefs = modalKind === 'menu' ? [['stats', 'Status'], ['skills', 'Skills'], ['gear', 'Gear']] : modalKind === 'smith' ? [['forge', 'Forge'], ['refine', 'Refine']] : [['shop', 'Shop']];
  $('#mtitle').textContent = modalKind === 'menu' ? save.n + ' · Lv ' + save.lvl : modalKind === 'smith' ? 'Hilde the smith' : 'Brann the merchant';
  for (const [k, n] of tabDefs) { const b = el('button', modalTab === k ? 'on' : '', n); b.onclick = () => { modalTab = k; renderModal(); }; tabs.append(b); }
  if (modalTab === 'stats') {
    body.append(el('div', '', save.sp ? 'You have ' + save.sp + ' stat point' + (save.sp > 1 ? 's' : '') + ' to spend. You gain 3 each level.' : 'You gain 3 stat points each level. No class locks you in.'));
    for (const k of STATS) body.append(row(k, STAT_INFO[k], [el('div', 'stat', save.stats[k]), btn('+1', true, save.sp > 0, () => sendMsg({ t: 'alloc', k }))]));
    const gd = el('div', 'grid2');
    const items = [['HP', D.mhp], ['MP', D.mmp], [WEAPONS[save.wtype].magic ? 'Magic attack' : 'Attack', D.atk], ['Magic attack', D.matk], ['Defence', D.def], ['Critical', Math.round(D.crit * 100) + '%'], ['Attacks per sec', (1 / D.aspd).toFixed(2)], ['Move speed', Math.round(D.spd)]];
    for (const [a, b] of items) { const d = el('div', '', a); d.append(el('span', '', String(b))); gd.append(d); }
    body.append(el('h3', '', 'Your numbers'), gd);
    body.append(el('div', 'small', 'XP ' + save.xp + ' / ' + need(save.lvl)));
  } else if (modalTab === 'skills') {
    body.append(el('div', '', save.kp ? 'You have ' + save.kp + ' skill point' + (save.kp > 1 ? 's' : '') + '. Each rank adds 15% power.' : 'You gain 1 skill point each level. Each rank adds 15% power.'));
    for (const type of Object.keys(WEAPONS).concat('support')) {
      body.append(el('h3', '', type === 'support' ? 'Support (any weapon)' : WEAPONS[type].name + (type === save.wtype ? ' · equipped' : '')));
      for (const id of Object.keys(SKILLS).filter(k => (SKILLS[k].w || 'support') === type)) {
        const sk = SKILLS[id], r = save.skills[id] || 0;
        row && body.append(row(sk.name + ' · rank ' + r + '/' + MAX_RANK, sk.desc + ' ' + sk.mp + ' MP, ' + sk.cd + 's cooldown.', btn(r ? 'Rank up' : 'Learn', true, save.kp > 0 && r < MAX_RANK, () => sendMsg({ t: 'learn', k: id }))));
      }
    }
  } else if (modalTab === 'gear') {
    body.append(el('div', '', 'You own every weapon type. Switch any time; each has its own skills. Forge and refine them with Hilde in town.'));
    body.append(el('h3', '', 'Weapons'));
    for (const type in WEAPONS) {
      const w = save.weapons[type], eq = save.wtype === type;
      body.append(row(wName(type, w), WEAPONS[type].magic ? 'Scales with INT' : 'Scales with ' + Object.keys(WEAPONS[type].scale).join(' and '), btn(eq ? 'Equipped' : 'Equip', !eq, !eq, () => sendMsg({ t: 'equip', w: type }))));
    }
    body.append(el('h3', '', 'Armour'), row(aName(save.armor), 'Defence ' + D.def));
    body.append(el('h3', '', 'Materials'));
    for (const k in MATS) body.append(row(MATS[k], null, el('div', 'stat', save.mats[k] || 0)));
    body.append(row('Potions', 'Restore 45% HP. Press Q or the Pot button.', el('div', 'stat', save.pots)));
  } else if (modalTab === 'forge') {
    body.append(el('div', '', 'Forging raises an item to the next tier. Its refine level resets.'));
    for (const type in WEAPONS) {
      const w = save.weapons[type], c = WEAPON_RECIPE[w.t + 1];
      body.append(row(wName(type, w), c ? costPills(c) : 'Highest tier', c ? btn('Forge ' + TIER_NAMES[w.t + 1], true, canPay(c), () => sendMsg({ t: 'craft', w: type })) : null));
    }
    const ac = ARMOR_RECIPE[save.armor.t + 1];
    body.append(row(aName(save.armor), ac ? costPills(ac) : 'Highest tier', ac ? btn(save.armor.t ? 'Forge ' + TIER_NAMES[save.armor.t + 1] : 'Forge', true, canPay(ac), () => sendMsg({ t: 'craft', kind: 'armor' })) : null));
  } else if (modalTab === 'refine') {
    body.append(el('div', '', 'Refining adds 10% power per level. It can fail. From +5, a failure drops the item one level.'));
    const one = (name, item, msg) => {
      if (!item.t) { body.append(row(name, 'Forge it first')); return; }
      if (item.r >= MAX_REFINE) { body.append(row(name, 'Fully refined')); return; }
      const c = refineCost(item.r), sub = costPills(c); sub.prepend(el('span', 'pill', Math.round(REFINE_CHANCE[item.r] * 100) + '% chance'));
      body.append(row(name, sub, btn('Refine', true, canPay(c), () => sendMsg(msg))));
    };
    for (const type in WEAPONS) one(wName(type, save.weapons[type]), save.weapons[type], { t: 'refine', w: type });
    one(aName(save.armor), save.armor, { t: 'refine', kind: 'armor' });
  } else if (modalTab === 'shop') {
    body.append(el('div', '', 'You have ' + save.gold + ' gold.'));
    body.append(row('Healing potion', 'Restores 45% of your HP. You carry ' + save.pots + '.', btn('Buy · ' + POTION_COST + 'g', true, save.gold >= POTION_COST, () => sendMsg({ t: 'buy' }))));
  }
}

// ================= main loop =================
let camDist = 16, zoom = 1;
addEventListener('wheel', e => { zoom = Math.max(.6, Math.min(1.6, zoom * (e.deltaY > 0 ? 1.08 : .93))); }, { passive: true });
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  camDist = Math.max(17, Math.min(30, 6 / half));
}
addEventListener('resize', resize); resize();
const proj = new THREE.Vector3();
const toScreen = (x, h, y) => { proj.set(wx(x), h, wx(y)).project(camera); return [(proj.x + 1) / 2 * innerWidth, (1 - proj.y) / 2 * innerHeight, proj.z < 1]; };
let last = performance.now(), posT = 0, time = 0;
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
  // ---- my movement
  let mx = 0, my = 0;
  if (started && !modalOpen && !typing()) {
    if (keys.has('arrowleft') || keys.has('a')) mx--; if (keys.has('arrowright') || keys.has('d')) mx++;
    if (keys.has('arrowup') || keys.has('w')) my--; if (keys.has('arrowdown') || keys.has('s')) my++;
    if (Math.hypot(joy.x, joy.y) > .2) { mx = joy.x; my = joy.y; }
  }
  const manual = Math.hypot(mx, my) > .1;
  if (manual) auto = false;
  const tg = ents.get('m' + target);
  if (auto && tg && !tg.dying && !st.dead) {
    const d = dist(tg, pl), reach = D.range + (tg.t === 'golem' ? 22 : 6);
    if (d > reach) { mx = (tg.x - pl.x) / d; my = (tg.y - pl.y) / d; }
    else { faceTo(pl, tg); if (now - atkClient > D.aspd * 1000) { atkClient = now; sendMsg({ t: 'atk', id: tg.id }); } }
  }
  const ml = Math.hypot(mx, my);
  pl.moving = started && !st.dead && ml > .1;
  if (pl.moving) {
    mx /= Math.max(1, ml); my /= Math.max(1, ml);
    if (Math.abs(mx) > Math.abs(my)) pl.dir = mx < 0 ? 1 : 2; else pl.dir = my < 0 ? 3 : 0;
    const sp = D.spd * dt, nx = pl.x + mx * sp, ny = pl.y + my * sp;
    if (free(nx, pl.y)) pl.x = nx; if (free(pl.x, ny)) pl.y = ny;
    pl.walk += dt * 10;
  } else pl.walk = 0;
  posT -= dt; if (started && posT <= 0) { posT = 1 / 15; sendMsg({ t: 'pos', x: Math.round(pl.x), y: Math.round(pl.y), d: pl.dir, m: pl.moving ? 1 : 0 }); }
  // ---- entities
  meEnt.x = pl.x; meEnt.y = pl.y; meEnt.dir = pl.dir; meEnt.grp.visible = started && !st.dead;
  for (const e of ents.values()) {
    if (e.kind !== 'me' && e.kind !== 'npc') { const k = Math.min(1, dt * 10); e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; if (Math.hypot(e.tx - e.x, e.ty - e.y) > 150) { e.x = e.tx; e.y = e.ty; } }
    e.grp.position.set(wx(e.x), 0, wx(e.y));
    e.flash = Math.max(0, e.flash - dt); e.swing = Math.max(0, e.swing - dt);
    const leg = (w) => w ? [0, 1, 0, -1][Math.floor(w) % 4] : 0;
    if (e.kind === 'me') setMap(e, heroTex(COLORS[save.c], pl.dir, leg(pl.walk), e.swing > 0 ? 1 : 0, save.wtype, save.weapons[save.wtype].t));
    else if (e.kind === 'player') { e.grp.visible = !e.dead; e.walk = e.mv ? (e.walk || 0) + dt * 10 : 0; setMap(e, heroTex(COLORS[e.c] || COLORS[0], e.dir, leg(e.walk), e.swing > 0 ? 1 : 0, e.w || 'sword')); }
    else if (e.kind === 'mon') {
      const fr = e.t === 'slime' ? (Math.sin(time * 6 + e.ph) > 0 ? 1 : 0) : (Math.sin(time * (e.t === 'golem' ? 4 : 10) + e.ph) > 0 ? 1 : 0);
      setMap(e, monTex(e.t, fr, e.face || 1));
      if (e.dying) { e.dying -= dt; e.spr.material.opacity = Math.max(0, e.dying / .4); if (e.dying <= 0) { rmEnt(e); continue; } }
      e.spr.material.color.set(e.fl & 2 ? '#a8dcff' : '#ffffff');
    }
    if (e.flash > 0) e.spr.material.color.set('#ff7a6a'); else if (e.kind !== 'mon') e.spr.material.color.set('#ffffff');
  }
  // ---- camera
  const shx = shake > 0 ? (Math.random() - .5) * .25 : 0; shake = Math.max(0, shake - dt);
  const cd = camDist * zoom, tx = wx(pl.x), tz = wx(pl.y);
  camera.position.set(tx + shx, cd * .78, tz + cd * .63 + shx); camera.lookAt(tx, .6, tz);
  scene.fog.near = cd * .9; scene.fog.far = cd * 2.3;
  sun.position.set(tx - 10, 22, tz + 6); sun.target.position.set(tx, 0, tz);
  waterTex.offset.x = time * .01; waterTex.offset.y = Math.sin(time * .5) * .01;
  // ---- effects
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const t = Math.min(1, f.t / f.dur); f.up(t); if (t >= 1) { scene.remove(f.m); f.m.traverse(o => { if (o.material) o.material.dispose(); }); if (f.end) f.end(); fx.splice(i, 1); } }
  renderer.render(scene, camera);
  // ---- overlay
  for (const e of ents.values()) {
    const [sx, sy, vis] = toScreen(e.x, e.size > 32 ? 4 : 1.25, e.y);
    const show = vis && e.grp.visible;
    if (e.kind === 'player' && show) {
      const l = label(e, '', ''); if (l._k !== e.n + e.lvl + e.hp) { l._k = e.n + e.lvl + e.hp; l.textContent = e.n + ' · ' + e.lvl; const hb = el('div', 'hb'), i = el('i'); i.style.width = (e.hp / e.mhp * 100) + '%'; hb.append(i); l.append(hb); }
    }
    if (e.kind === 'me') { const l = e.lbl; if (l.textContent !== save.n) l.textContent = save.n; }
    if (e.kind === 'mon') {
      const want = e.id === target || e.hp < e.mhp;
      if (want && show) { const l = label(e, '', 'mon'); const k = e.id === target ? 1 : 0; if (l._k !== e.hp + '|' + k) { l._k = e.hp + '|' + k; l.textContent = k ? '▼ ' + MONS[e.t].name : ''; const hb = el('div', 'hb'), i = el('i'); i.style.width = (e.hp / e.mhp * 100) + '%'; hb.append(i); l.append(hb); } }
      else if (e.lbl) { e.lbl.remove(); e.lbl = null; }
    }
    if (e.lbl) { e.lbl.style.display = show ? 'block' : 'none'; if (show) e.lbl.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-100%)`; e.lbl.style.left = '0'; e.lbl.style.top = '0'; }
    if (e.bub) { e.bubT -= dt; if (e.bubT <= 0) { e.bub.remove(); e.bub = null; } else { e.bub.style.left = '0'; e.bub.style.top = '0'; e.bub.style.transform = `translate(${sx}px,${sy - 22}px) translate(-50%,-100%)`; e.bub.style.display = show ? 'block' : 'none'; } }
  }
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i]; n.t += dt; const [sx, sy, vis] = toScreen(n.x, n.h + n.t * 1.2, n.y);
    n.d.style.left = '0'; n.d.style.top = '0'; n.d.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-50%)`; n.d.style.opacity = Math.min(1, (n.dur - n.t) * 3); n.d.style.display = vis ? 'block' : 'none';
    if (n.t >= n.dur) { n.d.remove(); nums.splice(i, 1); }
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('#toast').style.opacity = 0; }
  if (started) { hud(); drawMini(); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ================= title =================
const swEl = $('#sw');
COLORS.forEach((c, i) => { const b = el('button'); b.style.background = c; b.setAttribute('aria-label', 'Colour ' + (i + 1)); if (i === save.c) b.className = 'on'; b.onclick = () => { save.c = i; for (const x of swEl.children) x.classList.remove('on'); b.classList.add('on'); }; swEl.append(b); });
$('#tname').value = save.n === 'Wanderer' ? '' : save.n;
$('#play').onclick = () => {
  save.n = ($('#tname').value.trim() || 'Wanderer').slice(0, 14); store();
  $('#play').disabled = true; $('#tmsg').textContent = 'Connecting…'; connect();
};
function begin() {
  started = true; $('#title').style.display = 'none'; refreshButtons();
  addLog('', 'Welcome. Hilde forges gear, Brann sells potions. The Ashen Golem waits in the north.', 'sys');
  if (save.sp > 0 || save.kp > 0) toast('Open the Menu to spend your points');
}
