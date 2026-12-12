// Emberwild Online server: serves the game and runs the shared world.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  T, ARENA, SPAWN, free, tileD, inTown, derive, need, WEAPONS, SKILLS, MAX_RANK, rankMult, MONS, MATS, STATS,
  WEAPON_RECIPE, ARMOR_RECIPE, REFINE_CHANCE, refineCost, MAX_REFINE, POTION_COST, cleanSave
} from './shared.js';

const PORT = process.env.PORT || 3000;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = new Set(['/index.html', '/game.js', '/shared.js', '/three.module.js']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/health') { res.writeHead(200); res.end('ok'); return; }
  if (!PUBLIC.has(p)) { res.writeHead(404); res.end('Not found'); return; }
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server, maxPayload: 32 * 1024 });

// ---------------- world state ----------------
let nextId = 1;
const players = new Map();
const mons = [];
const timers = [];
let events = [];
const later = (ms, fn) => timers.push({ at: Date.now() + ms, fn });
const ev = e => events.push(e);
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearArena = (x, y) => Math.hypot(x / T - ARENA.x, y / T - ARENA.y) < ARENA.r + 4;

function spot(t) {
  const m = MONS[t];
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * 6.283, d = rand(m.r[0], m.r[1]);
    const x = (48 + Math.cos(a) * d) * T, y = (48 + Math.sin(a) * d) * T;
    if (free(x, y) && !nearArena(x, y)) return { x, y };
  }
  return { x: 62 * T, y: 48 * T };
}
function spawnMon(t) {
  const p = spot(t), m = MONS[t];
  return { id: nextId++, t, x: p.x, y: p.y, hp: m.hp, mhp: m.hp, cd: 0, wt: 0, wd: [0, 0], face: 1, slowT: 0, stunT: 0, kx: 0, ky: 0, dead: false, resp: 0, contrib: new Set() };
}
for (const t in MONS) if (!MONS[t].boss) for (let i = 0; i < MONS[t].n; i++) mons.push(spawnMon(t));
const BOSS_HOME = { x: ARENA.x * T + 8, y: ARENA.y * T + 8 };
const boss = { id: nextId++, t: 'golem', x: BOSS_HOME.x, y: BOSS_HOME.y, hp: MONS.golem.hp, mhp: MONS.golem.hp, cd: 0, face: 1, slowT: 0, stunT: 0, kx: 0, ky: 0, dead: false, resp: 0, contrib: new Set(), patT: 3, pat: 0, boss: true };
mons.push(boss);

// ---------------- helpers ----------------
const send = (p, o) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(o)); };
const broadcast = o => { const s = JSON.stringify(o); for (const p of players.values()) if (p.ws.readyState === 1 && p.joined) p.ws.send(s); };
function refresh(p) { const old = p.d; p.d = derive(p.save); if (old) { p.hp = Math.min(p.d.mhp, p.hp + Math.max(0, p.d.mhp - old.mhp)); p.mp = Math.min(p.d.mmp, p.mp + Math.max(0, p.d.mmp - old.mmp)); } }
function me(p) { send(p, { t: 'me', s: p.save, d: p.d, hp: Math.round(p.hp), mp: Math.round(p.mp) }); }
const toast = (p, txt) => send(p, { t: 'toast', txt });

function gainXp(p, n) {
  const s = p.save; s.xp += n; let up = false;
  while (s.xp >= need(s.lvl) && s.lvl < 99) { s.xp -= need(s.lvl); s.lvl++; s.sp += 3; s.kp += 1; up = true; }
  if (up) { refresh(p); p.hp = p.d.mhp; p.mp = p.d.mmp; ev({ k: 'lvl', p: p.id }); toast(p, 'Level ' + s.lvl + '. 3 stat points and 1 skill point'); }
}
function killMon(m) {
  const def = MONS[m.t];
  m.dead = true; m.resp = m.boss ? 150 : rand(8, 15);
  ev({ k: 'die', m: m.id });
  for (const pid of m.contrib) {
    const p = players.get(pid); if (!p || p.dead) continue;
    if (dist(p, m) > 400) continue;
    const g = Math.floor(rand(def.g[0], def.g[1] + 1)); p.save.gold += g;
    const got = [];
    for (const [mat, ch] of def.drop) if (Math.random() < ch) { p.save.mats[mat]++; got.push(MATS[mat]); }
    if (Math.random() < (m.boss ? 1 : .05)) { p.save.pots += m.boss ? 3 : 1; got.push('potion'); }
    send(p, { t: 'loot', x: m.x, y: m.y, g, got });
    gainXp(p, def.xp);
    me(p);
  }
  if (m.boss) broadcast({ t: 'toast', txt: 'The Ashen Golem has fallen' });
  m.contrib.clear();
}
function hitMon(p, m, mult, opts = {}) {
  if (m.dead) return;
  const def = MONS[m.t];
  const crit = Math.random() < p.d.crit;
  const base = (opts.magic ? p.d.matk : p.d.atk) * mult;
  const v = Math.max(1, Math.round((base - def.def) * rand(.88, 1.12) * (crit ? 1.8 : 1)));
  m.hp -= v; m.contrib.add(p.id);
  ev({ k: 'dmg', x: Math.round(m.x), y: Math.round(m.y), v, c: crit ? 1 : 0, m: m.id });
  if (opts.stun && !m.boss) m.stunT = opts.stun;
  if (opts.slow) m.slowT = opts.slow;
  if (opts.knock && !m.boss) { const a = Math.atan2(m.y - p.y, m.x - p.x); m.kx = Math.cos(a) * 260; m.ky = Math.sin(a) * 260; }
  if (m.hp <= 0) killMon(m);
}
function hurt(p, raw) {
  if (p.dead || inTown(p.x, p.y)) return;
  const v = Math.max(1, Math.round((raw - p.d.def * .8) * rand(.9, 1.1)));
  p.hp -= v; p.calmT = 5;
  ev({ k: 'pdmg', p: p.id, v });
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deadT = 4;
    const lost = Math.floor(p.save.gold * .05); p.save.gold -= lost;
    toast(p, lost ? 'You fell and dropped ' + lost + ' gold' : 'You fell');
    me(p);
  }
}
const living = () => [...players.values()].filter(p => p.joined && !p.dead);

// ---------------- player actions ----------------
const skillOk = (p, id) => {
  const sk = SKILLS[id], r = p.save.skills[id] || 0, now = Date.now();
  if (!sk || r < 1 || p.dead) return null;
  if (sk.w && sk.w !== p.save.wtype) return null;
  if ((p.cds[id] || 0) > now) return null;
  if (p.mp < sk.mp) { toast(p, 'Not enough MP'); return null; }
  return { sk, r };
};
function useSkill(p, id, tid, fx, fy) {
  const ok = skillOk(p, id); if (!ok) return;
  const { sk, r } = ok, mult = (sk.mult || 0) * rankMult(r);
  const target = mons.find(m => m.id === tid && !m.dead);
  const fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
  if (target) { const a = Math.atan2(target.y - p.y, target.x - p.x); fx = Math.cos(a); fy = Math.sin(a); }
  const magic = !!WEAPONS[p.save.wtype].magic;
  const range = (sk.range || p.d.range) + 12;
  const needsTarget = ['single', 'blast', 'zone'].includes(sk.shape);
  if (needsTarget && (!target || dist(p, target) > range)) { toast(p, target ? 'Target out of range' : 'No target'); return; }
  p.mp -= sk.mp; p.cds[id] = Date.now() + sk.cd * 1000;
  const alive = mons.filter(m => !m.dead);
  let x = p.x, y = p.y;
  if (sk.shape === 'single') {
    const n = sk.hits || 1;
    for (let i = 0; i < n; i++) later(i * 120, () => hitMon(p, target, mult, { stun: sk.stun, magic }));
    x = target.x; y = target.y;
  } else if (sk.shape === 'arc') {
    for (const m of alive) { const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < sk.r + (m.boss ? 16 : 0) && (dx * fx + dy * fy) / d > .15) hitMon(p, m, mult, { knock: sk.knock, magic }); }
  } else if (sk.shape === 'circle') {
    for (const m of alive) if (dist(m, p) < sk.r + (m.boss ? 16 : 0)) hitMon(p, m, mult, { slow: sk.slow, magic });
  } else if (sk.shape === 'dash') {
    const sx = p.x, sy = p.y; let ex = sx, ey = sy;
    for (let i = 4; i <= sk.len; i += 4) { const nx = sx + fx * i, ny = sy + fy * i; if (!free(nx, ny)) break; ex = nx; ey = ny; }
    for (const m of alive) {
      const vx = ex - sx, vy = ey - sy, L = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((m.x - sx) * vx + (m.y - sy) * vy) / L));
      if (Math.hypot(m.x - (sx + vx * t), m.y - (sy + vy * t)) < 20 + (m.boss ? 16 : 0)) hitMon(p, m, mult, { magic });
    }
    p.x = ex; p.y = ey; send(p, { t: 'tp', x: ex, y: ey }); x = ex; y = ey;
  } else if (sk.shape === 'blast') {
    x = target.x; y = target.y;
    later(250, () => { for (const m of mons) if (!m.dead && Math.hypot(m.x - x, m.y - y) < sk.r + (m.boss ? 16 : 0)) hitMon(p, m, mult, { magic: true }); });
  } else if (sk.shape === 'zone') {
    x = target.x; y = target.y;
    for (let i = 0; i < sk.ticks; i++) later(300 + i * 450, () => { for (const m of mons) if (!m.dead && Math.hypot(m.x - x, m.y - y) < sk.r + (m.boss ? 16 : 0)) hitMon(p, m, mult, { magic }); });
  } else if (sk.shape === 'heal') {
    const amt = Math.round((25 + p.d.matk * 1.4) * rankMult(r));
    for (const q of living()) if (dist(q, p) < sk.r) { q.hp = Math.min(q.d.mhp, q.hp + amt); ev({ k: 'heal', p: q.id, v: amt }); if (q !== p) me(q); }
  }
  ev({ k: 'skill', p: p.id, s: id, x: Math.round(x), y: Math.round(y), fx: +fx.toFixed(2), fy: +fy.toFixed(2) });
  me(p);
}
function basicAttack(p, tid) {
  const now = Date.now();
  if (p.dead || now - p.lastAtk < p.d.aspd * 900) return;
  const m = mons.find(m => m.id === tid && !m.dead);
  if (!m || dist(p, m) > p.d.range + 14 + (m.boss ? 16 : 0)) return;
  p.lastAtk = now;
  const ranged = p.save.wtype === 'bow' || p.save.wtype === 'staff';
  ev({ k: 'atk', p: p.id, m: m.id, w: p.save.wtype });
  if (ranged) later(180, () => hitMon(p, m, 1, { magic: p.save.wtype === 'staff' })); else hitMon(p, m, 1);
}
function payable(s, cost) { if (s.gold < cost.gold) return false; for (const k in cost.mats) if ((s.mats[k] || 0) < cost.mats[k]) return false; return true; }
function pay(s, cost) { s.gold -= cost.gold; for (const k in cost.mats) s.mats[k] -= cost.mats[k]; }
const nearNpc = (p, x, y) => Math.hypot(p.x - x, p.y - y) < 60;

function handle(p, msg) {
  const s = p.save;
  switch (msg.t) {
    case 'pos': {
      if (p.dead) return;
      const now = Date.now(), el = Math.min(1, (now - p.posT) / 1000); p.posT = now;
      let x = +msg.x, y = +msg.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const maxD = p.d.spd * el * 1.6 + 12, d = Math.hypot(x - p.x, y - p.y);
      if (d > maxD) { x = p.x + (x - p.x) / d * maxD; y = p.y + (y - p.y) / d * maxD; }
      if (free(x, y)) { p.x = x; p.y = y; }
      p.dir = (msg.d | 0) & 3; p.moving = !!msg.m;
      return;
    }
    case 'atk': return basicAttack(p, msg.id | 0);
    case 'skill': return useSkill(p, String(msg.s), msg.id | 0, +msg.fx || 0, +msg.fy || 1);
    case 'pot': {
      if (p.dead || s.pots < 1 || p.hp >= p.d.mhp) return;
      s.pots--; const v = Math.round(p.d.mhp * .45); p.hp = Math.min(p.d.mhp, p.hp + v); ev({ k: 'heal', p: p.id, v }); me(p); return;
    }
    case 'alloc': { const k = String(msg.k); if (!STATS.includes(k) || s.sp < 1) return; s.sp--; s.stats[k]++; refresh(p); me(p); return; }
    case 'learn': {
      const k = String(msg.k), sk = SKILLS[k]; if (!sk || s.kp < 1 || (s.skills[k] || 0) >= MAX_RANK) return;
      s.kp--; s.skills[k] = (s.skills[k] || 0) + 1; me(p); return;
    }
    case 'equip': { const w = String(msg.w); if (!WEAPONS[w]) return; s.wtype = w; refresh(p); me(p); return; }
    case 'buy': {
      if (!nearNpc(p, 51 * T, 46 * T)) return;
      if (s.gold < POTION_COST) return; s.gold -= POTION_COST; s.pots++; me(p); return;
    }
    case 'craft': {
      if (!nearNpc(p, 45 * T, 46 * T)) return;
      if (msg.kind === 'armor') { const nt = s.armor.t + 1, c = ARMOR_RECIPE[nt]; if (!c || !payable(s, c)) return; pay(s, c); s.armor = { t: nt, r: 0 }; toast(p, 'Armour forged'); }
      else { const w = s.weapons[msg.w]; if (!w) return; const nt = w.t + 1, c = WEAPON_RECIPE[nt]; if (!c || !payable(s, c)) return; pay(s, c); s.weapons[msg.w] = { t: nt, r: 0 }; toast(p, WEAPONS[msg.w].name + ' forged'); }
      refresh(p); me(p); return;
    }
    case 'refine': {
      if (!nearNpc(p, 45 * T, 46 * T)) return;
      const item = msg.kind === 'armor' ? s.armor : s.weapons[msg.w];
      if (!item || item.t < 1 || item.r >= MAX_REFINE) return;
      const c = refineCost(item.r); if (!payable(s, c)) return; pay(s, c);
      if (Math.random() < REFINE_CHANCE[item.r]) { item.r++; send(p, { t: 'refine', ok: true, r: item.r }); }
      else { const drop = item.r >= 5; if (drop) item.r--; send(p, { t: 'refine', ok: false, r: item.r, drop }); }
      refresh(p); me(p); return;
    }
    case 'chat': {
      const now = Date.now(); if (now - p.chatT < 900) return; p.chatT = now;
      const txt = String(msg.txt || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 100); if (!txt) return;
      broadcast({ t: 'chat', p: p.id, n: s.n, txt }); return;
    }
  }
}

wss.on('connection', ws => {
  const p = { id: nextId++, ws, joined: false, x: SPAWN.x, y: SPAWN.y, dir: 0, moving: false, hp: 1, mp: 0, dead: false, deadT: 0, lastAtk: 0, cds: {}, posT: Date.now(), chatT: 0, calmT: 0 };
  ws.on('message', raw => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (!p.joined) {
      if (msg.t !== 'join') return;
      p.save = cleanSave(msg.save); refresh(p); p.hp = p.d.mhp; p.mp = p.d.mmp; p.joined = true;
      players.set(p.id, p);
      send(p, { t: 'welcome', id: p.id, x: p.x, y: p.y });
      me(p);
      broadcast({ t: 'sys', txt: p.save.n + ' entered the realm' });
      return;
    }
    try { handle(p, msg); } catch (e) { console.error('bad message', e); }
  });
  ws.on('close', () => { if (players.delete(p.id) && p.save) broadcast({ t: 'sys', txt: p.save.n + ' left' }); });
  ws.on('error', () => {});
});

// ---------------- boss ----------------
function tele(shape, o, delay, dmgMult) {
  ev({ k: 'tele', s: shape, ...o, dur: delay });
  later(delay * 1000, () => {
    if (boss.dead) return;
    for (const p of living()) {
      let hit = false;
      if (shape === 'circle') hit = Math.hypot(p.x - o.x, p.y - o.y) < o.r;
      else { const dx = p.x - o.x, dy = p.y - o.y, ca = Math.cos(o.a), sa = Math.sin(o.a), along = dx * ca + dy * sa, side = -dx * sa + dy * ca; hit = along > 0 && along < o.len && Math.abs(side) < o.w / 2; }
      if (hit) hurt(p, MONS.golem.atk * dmgMult);
    }
    ev({ k: 'boom', s: shape, ...o });
  });
}
function bossTick(dt) {
  if (boss.dead) {
    boss.resp -= dt;
    if (boss.resp <= 0) { Object.assign(boss, { dead: false, hp: boss.mhp, x: BOSS_HOME.x, y: BOSS_HOME.y, patT: 3 }); broadcast({ t: 'toast', txt: 'The Ashen Golem has awakened in the north' }); }
    return;
  }
  const near = living().filter(p => dist(p, boss) < 170);
  if (!near.length) { boss.hp = Math.min(boss.mhp, boss.hp + boss.mhp * .02 * dt); boss.contrib.clear(); const d = dist(boss, BOSS_HOME); if (d > 4) { boss.x += (BOSS_HOME.x - boss.x) / d * 30 * dt; boss.y += (BOSS_HOME.y - boss.y) / d * 30 * dt; } return; }
  const tgt = near.reduce((a, b) => dist(a, boss) < dist(b, boss) ? a : b);
  const enraged = boss.hp < boss.mhp / 2;
  const d = dist(tgt, boss);
  if (d > 44) { const nx = boss.x + (tgt.x - boss.x) / d * MONS.golem.spd * (enraged ? 1.4 : 1) * dt, ny = boss.y + (tgt.y - boss.y) / d * MONS.golem.spd * dt; if (Math.hypot(nx / T - ARENA.x - .5, ny / T - ARENA.y - .5) < ARENA.r - 1) { boss.x = nx; boss.y = ny; } }
  boss.face = tgt.x < boss.x ? -1 : 1;
  boss.cd -= dt;
  if (d < 52 && boss.cd <= 0) { hurt(tgt, MONS.golem.atk); boss.cd = 1.6; ev({ k: 'batk' }); }
  boss.patT -= dt;
  if (boss.patT <= 0) {
    const pat = boss.pat++ % 3;
    if (pat === 0) tele('circle', { x: Math.round(boss.x), y: Math.round(boss.y), r: 58 }, enraged ? 1.0 : 1.4, 1.8);
    else if (pat === 1) { const a = Math.atan2(tgt.y - boss.y, tgt.x - boss.x); tele('rect', { x: Math.round(boss.x), y: Math.round(boss.y), a: +a.toFixed(3), len: 170, w: 34 }, enraged ? .9 : 1.2, 1.6); }
    else for (const p of near) tele('circle', { x: Math.round(p.x), y: Math.round(p.y), r: 30 }, enraged ? 1.0 : 1.4, 1.3);
    boss.patT = enraged ? 2.2 : 3.2;
  }
}

// ---------------- main loop ----------------
let last = Date.now(), snapT = 0;
setInterval(() => {
  const now = Date.now(), dt = Math.min(.2, (now - last) / 1000); last = now;
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (e) { console.error(e); } }
  const live = living();
  for (const p of players.values()) {
    if (!p.joined) continue;
    if (p.dead) { p.deadT -= dt; if (p.deadT <= 0) { p.dead = false; p.hp = p.d.mhp; p.mp = p.d.mmp; p.x = SPAWN.x; p.y = SPAWN.y; send(p, { t: 'tp', x: p.x, y: p.y }); me(p); } continue; }
    p.calmT -= dt; const town = inTown(p.x, p.y);
    if (p.hp < p.d.mhp && (town || p.calmT < 0)) p.hp = Math.min(p.d.mhp, p.hp + p.d.mhp * (town ? .12 : .015) * dt);
    if (p.mp < p.d.mmp) p.mp = Math.min(p.d.mmp, p.mp + (town ? 6 : 1.6 + p.save.stats.INT * .05) * dt);
  }
  for (const m of mons) {
    if (m.boss) continue;
    if (m.dead) { m.resp -= dt; if (m.resp <= 0) Object.assign(m, spawnMon(m.t), { id: m.id }); continue; }
    const def = MONS[m.t];
    m.stunT -= dt; m.slowT -= dt; m.cd -= dt;
    let tgt = null, td = def.agg;
    for (const p of live) { const d = dist(p, m); if (d < td && !inTown(p.x, p.y)) { td = d; tgt = p; } }
    if (!tgt && m.contrib.size) { m.contrib.clear(); m.hp = Math.min(m.mhp, m.hp + m.mhp * .5); }
    let ux = 0, uy = 0;
    if (m.stunT > 0) { }
    else if (tgt) { if (td > 11) { ux = (tgt.x - m.x) / td; uy = (tgt.y - m.y) / td; } }
    else { m.wt -= dt; if (m.wt <= 0) { m.wt = rand(1, 4); const a = Math.random() * 6.283; m.wd = Math.random() < .4 ? [0, 0] : [Math.cos(a) * .45, Math.sin(a) * .45]; } ux = m.wd[0]; uy = m.wd[1]; }
    const sp = def.spd * (m.slowT > 0 ? .4 : 1) * dt;
    const nx = m.x + ux * sp + m.kx * dt, ny = m.y + uy * sp + m.ky * dt;
    m.kx *= .8; m.ky *= .8;
    if (free(nx, m.y) && tileD(nx, m.y) >= 11 && !nearArena(nx, m.y)) m.x = nx;
    if (free(m.x, ny) && tileD(m.x, ny) >= 11 && !nearArena(m.x, ny)) m.y = ny;
    if (Math.abs(ux) > .05) m.face = ux < 0 ? -1 : 1;
    if (tgt && td < 15 && m.cd <= 0 && m.stunT <= 0) { hurt(tgt, def.atk); m.cd = 1.2; }
  }
  bossTick(dt);
  if (events.length) { broadcast({ t: 'ev', e: events }); events = []; }
  snapT -= dt;
  if (snapT <= 0) {
    snapT = .1;
    const ps = [], ms = [];
    for (const p of players.values()) if (p.joined) ps.push([p.id, p.save.n, p.save.c, Math.round(p.x), Math.round(p.y), p.dir, p.moving ? 1 : 0, p.save.lvl, Math.round(p.hp), p.d.mhp, p.save.wtype, p.dead ? 1 : 0]);
    for (const m of mons) if (!m.dead) ms.push([m.id, m.t, Math.round(m.x), Math.round(m.y), Math.max(0, Math.round(m.hp)), m.face, (m.stunT > 0 ? 1 : 0) | (m.slowT > 0 ? 2 : 0)]);
    const snap = JSON.stringify({ t: 'snap', p: ps, m: ms, b: { hp: Math.max(0, Math.round(boss.hp)), mhp: boss.mhp, resp: boss.dead ? Math.ceil(boss.resp) : 0 } });
    for (const p of players.values()) if (p.joined && p.ws.readyState === 1) {
      p.ws.send(snap);
      p.ws.send(JSON.stringify({ t: 'st', hp: Math.round(p.hp), mp: Math.round(p.mp), dead: p.dead ? Math.ceil(p.deadT) : 0, cds: Object.fromEntries(Object.entries(p.cds).map(([k, v]) => [k, Math.max(0, (v - now) / 1000)]).filter(e => e[1] > 0)) }));
    }
  }
}, 50);

// save progress lives in each browser; nudge clients every 20 s
setInterval(() => { for (const p of players.values()) if (p.joined) me(p); }, 20000);

server.listen(PORT, () => console.log('Emberwild Online running on port ' + PORT));
