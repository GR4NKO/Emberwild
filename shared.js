// Shared by the server and the browser: world map, stats, weapons, skills, monsters, crafting.
export const T = 16, MW = 96, MH = 96, CXT = 48, CYT = 48;
export const ARENA = { x: CXT, y: CYT - 31, r: 7 }; // boss arena, in tiles
export const TILE = { G: 0, W: 1, S: 2, TR: 3, P: 4, ST: 5, WL: 6, FL: 7, DG: 8, RF: 9, DR: 10, AR: 11 };
const { G, W, S, TR, P, ST, WL, FL, DG, RF, DR, AR } = TILE;
export const SOLID = new Set([W, TR, WL, RF, DR]);

const mkR = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const rng = mkR;
const R = mkR(20261212);
const noise = n => { const g = Array.from({ length: n * n }, () => R()); const a = (i, j) => g[((j % n + n) % n) * n + ((i % n + n) % n)]; const s = t => t * t * (3 - 2 * t); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = s(x - xi), v = s(y - yi); return (a(xi, yi) * (1 - u) + a(xi + 1, yi) * u) * (1 - v) + (a(xi, yi + 1) * (1 - u) + a(xi + 1, yi + 1) * u) * v; }; };
const N1 = noise(32), N2 = noise(32), N3 = noise(32);

export const map = new Uint8Array(MW * MH);
export const at = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? W : map[y * MW + x];
const put = (x, y, t) => { if (x >= 0 && y >= 0 && x < MW && y < MH) map[y * MW + x] = t; };

for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
  const d = Math.hypot(x - CXT, y - CYT);
  const h = N1(x / 9, y / 9) * .6 + N2(x / 3.5, y / 3.5) * .4 - Math.max(0, (d - 34) / 9);
  let t = G;
  if (h < .3) t = W; else if (h < .35) t = S; else { const f = N3(x / 5, y / 5); if (f > .6 && R() > .25) t = TR; else if (f > .5) t = DG; else if (R() < .04) t = FL; }
  if (x < 2 || y < 2 || x > MW - 3 || y > MH - 3) t = W;
  map[y * MW + x] = t;
}
// boss arena: a stone plateau on the north
for (let y = ARENA.y - ARENA.r - 2; y <= ARENA.y + ARENA.r + 2; y++) for (let x = ARENA.x - ARENA.r - 2; x <= ARENA.x + ARENA.r + 2; x++) {
  const d = Math.hypot(x - ARENA.x, y - ARENA.y);
  if (d <= ARENA.r) put(x, y, AR); else if (d <= ARENA.r + 2) put(x, y, G);
}
// town
for (let y = CYT - 10; y <= CYT + 10; y++) for (let x = CXT - 10; x <= CXT + 10; x++) {
  const dx = x - CXT, dy = y - CYT;
  if (Math.abs(dx) <= 6 && Math.abs(dy) <= 6) put(x, y, ST);
  else if (SOLID.has(at(x, y)) || at(x, y) === S) put(x, y, R() < .06 ? FL : G);
}
// roads
for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 7; i < 39; i++) for (const k of [-1, 0]) {
  const x = CXT + dx * i + (dy ? k : 0), y = CYT + dy * i + (dx ? k : 0);
  if (at(x, y) === AR) continue;
  put(x, y, P);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(x + a, y + b) === TR) put(x + a, y + b, G);
}
export const HOUSES = [[-6, -6], [3, -6], [-6, 3], [3, 3]];
for (const [hx, hy] of HOUSES) for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) put(CXT + hx + i, CYT + hy + j, j < 2 ? RF : (i === 1 ? DR : WL));

export const isSolid = (x, y) => SOLID.has(at(Math.floor(x / T), Math.floor(y / T)));
export const free = (x, y) => !isSolid(x - 4, y - 4) && !isSolid(x + 4, y - 4) && !isSolid(x - 4, y + 1) && !isSolid(x + 4, y + 1);
export const tileD = (x, y) => Math.hypot(x / T - CXT, y / T - CYT);
export const inTown = (x, y) => tileD(x, y) < 11;
export const SPAWN = { x: CXT * T, y: (CYT + 3) * T };

// ---------------- stats & gear ----------------
export const STATS = ['STR', 'INT', 'VIT', 'AGI', 'DEX'];
export const STAT_INFO = {
  STR: 'Attack with swords, greatswords and knuckles',
  INT: 'Magic attack, healing and max MP',
  VIT: 'Max HP and defence',
  AGI: 'Attack speed, move speed, knuckle damage',
  DEX: 'Bow damage and critical chance'
};
export const WEAPONS = {
  sword: { name: 'Sword', range: 30, base: 9, scale: { STR: 2, DEX: .6 }, spd: 1.0 },
  great: { name: 'Greatsword', range: 34, base: 15, scale: { STR: 3 }, spd: .68 },
  bow: { name: 'Bow', range: 112, base: 9, scale: { DEX: 2.3, STR: .4 }, spd: .9 },
  staff: { name: 'Staff', range: 92, base: 6, scale: { INT: 2.6 }, spd: .8, magic: true },
  fist: { name: 'Knuckles', range: 24, base: 6, scale: { AGI: 1.6, STR: 1 }, spd: 1.55 }
};
export const TIER_NAMES = ['', 'Bronze', 'Iron', 'Mythril', 'Ember'];
export const TIER_MULT = [0, 1, 2.2, 3.7, 5.4];
export const ARMOR_DEF = [0, 3, 8, 15, 25];
export const weaponAtk = w => WEAPONS[w.type].base * TIER_MULT[w.t] * (1 + w.r * .1);
export const armorDef = a => ARMOR_DEF[a.t] * (1 + a.r * .1);
export const need = lvl => Math.round(25 * lvl ** 1.6);

export function derive(p) {
  const s = p.stats, type = p.wtype, w = WEAPONS[type], wa = weaponAtk({ type, ...p.weapons[type] }), ad = armorDef(p.armor);
  let atk = wa + p.lvl * 1.5; for (const k in w.scale) atk += s[k] * w.scale[k];
  const matk = (w.magic ? wa : 0) + s.INT * 2.6 + p.lvl;
  return {
    mhp: Math.round(70 + s.VIT * 12 + p.lvl * 10 + ad * 3),
    mmp: Math.round(40 + s.INT * 4 + p.lvl * 2),
    atk: Math.round(w.magic ? matk : atk),
    matk: Math.round(matk),
    def: Math.round(ad + s.VIT * .6),
    aspd: Math.max(.32, 1.1 / (w.spd * (1 + s.AGI * .02))),
    crit: Math.min(.5, .05 + s.DEX * .004 + s.AGI * .002),
    spd: 72 + Math.min(30, s.AGI * .6),
    range: w.range
  };
}

// ---------------- skills ----------------
export const SKILLS = {
  cleave: { w: 'sword', name: 'Cleave', mp: 12, cd: 4, mult: 1.9, shape: 'arc', r: 36, desc: 'A wide slash that hits every foe in front of you.' },
  breaker: { w: 'sword', name: 'Guard Break', mp: 16, cd: 7, mult: 3.4, shape: 'single', stun: 1.2, desc: 'A heavy strike that stuns the target.' },
  quake: { w: 'great', name: 'Quake', mp: 18, cd: 7, mult: 2.5, shape: 'circle', r: 42, desc: 'Smash the ground and hit everything around you.' },
  charge: { w: 'great', name: 'Charge', mp: 14, cd: 6, mult: 2.8, shape: 'dash', len: 64, desc: 'Rush forward, cutting through foes in your path.' },
  power: { w: 'bow', name: 'Power Shot', mp: 12, cd: 5, mult: 3.2, shape: 'single', range: 140, desc: 'A long, piercing shot at one target.' },
  rain: { w: 'bow', name: 'Arrow Rain', mp: 20, cd: 9, mult: 1.0, shape: 'zone', r: 38, ticks: 4, range: 120, desc: 'Arrows fall on an area four times.' },
  fireball: { w: 'staff', name: 'Fireball', mp: 16, cd: 4, mult: 2.6, shape: 'blast', r: 30, range: 120, desc: 'An exploding ball of fire.' },
  nova: { w: 'staff', name: 'Frost Nova', mp: 20, cd: 8, mult: 2.0, shape: 'circle', r: 46, slow: 2.5, desc: 'Freeze and slow every foe around you.' },
  jab: { w: 'fist', name: 'Rapid Jab', mp: 10, cd: 3, mult: .95, hits: 4, shape: 'single', desc: 'Four fast punches.' },
  shock: { w: 'fist', name: 'Shockwave', mp: 16, cd: 6, mult: 2.2, shape: 'arc', r: 42, knock: 1, desc: 'A blast of force that knocks foes back.' },
  heal: { w: null, name: 'Heal', mp: 18, cd: 6, shape: 'heal', r: 64, desc: 'Heal yourself and every player near you. Scales with INT.' }
};
export const skillsFor = type => Object.keys(SKILLS).filter(k => SKILLS[k].w === type).concat('heal');
export const rankMult = r => 1 + (r - 1) * .15;
export const MAX_RANK = 5;

// ---------------- monsters ----------------
export const MONS = {
  slime: { name: 'Slime', lvl: 1, hp: 36, atk: 7, def: 0, spd: 24, xp: 7, g: [2, 4], r: [12, 22], n: 16, agg: 60, drop: [['gel', .6]] },
  wolf: { name: 'Wolf', lvl: 6, hp: 150, atk: 18, def: 3, spd: 48, xp: 24, g: [5, 9], r: [22, 30], n: 13, agg: 80, drop: [['fang', .5], ['gel', .2]] },
  skel: { name: 'Skeleton', lvl: 12, hp: 400, atk: 34, def: 8, spd: 36, xp: 65, g: [10, 18], r: [30, 41], n: 11, agg: 90, drop: [['bone', .5], ['ore', .18]] },
  golem: { name: 'Ashen Golem', lvl: 18, hp: 9000, atk: 46, def: 12, spd: 18, xp: 1000, g: [150, 250], boss: true, drop: [['core', 1], ['ore', 1], ['bone', 1]] }
};
export const MATS = { gel: 'Slime gel', fang: 'Wolf fang', bone: 'Bone shard', ore: 'Iron ore', core: 'Golem core' };

// ---------------- smith ----------------
// cost to reach tier t (index = target tier)
export const WEAPON_RECIPE = [null, null,
  { gold: 60, mats: { gel: 6, fang: 4 } },
  { gold: 220, mats: { fang: 8, bone: 6, ore: 2 } },
  { gold: 650, mats: { bone: 6, ore: 4, core: 1 } }];
export const ARMOR_RECIPE = [null,
  { gold: 30, mats: { gel: 5 } },
  { gold: 90, mats: { fang: 6, gel: 3 } },
  { gold: 260, mats: { bone: 6, ore: 3 } },
  { gold: 700, mats: { core: 2, ore: 5 } }];
export const REFINE_CHANCE = [1, 1, .9, .8, .7, .6, .5, .4, .3];
export const refineCost = r => ({ gold: 20 + r * r * 15, mats: r >= 4 ? { ore: r - 3 } : {} });
export const MAX_REFINE = 9;
export const POTION_COST = 15;

export function newSave(n = 'Wanderer', c = 0) {
  return {
    v: 2, n, c, lvl: 1, xp: 0, gold: 20, pots: 3,
    stats: { STR: 1, INT: 1, VIT: 1, AGI: 1, DEX: 1 }, sp: 3, kp: 1, skills: {},
    wtype: 'sword',
    weapons: { sword: { t: 1, r: 0 }, great: { t: 1, r: 0 }, bow: { t: 1, r: 0 }, staff: { t: 1, r: 0 }, fist: { t: 1, r: 0 } },
    armor: { t: 0, r: 0 },
    mats: { gel: 0, fang: 0, bone: 0, ore: 0, core: 0 }
  };
}

// Clean a save sent by a browser so a broken or edited one can't crash the server.
export function cleanSave(s) {
  const d = newSave();
  if (!s || typeof s !== 'object') return d;
  const int = (v, a, b, def) => Number.isFinite(v) ? Math.max(a, Math.min(b, Math.floor(v))) : def;
  const o = d;
  o.n = String(s.n || 'Wanderer').replace(/[\u0000-\u001f]/g, '').slice(0, 14) || 'Wanderer';
  o.c = int(s.c, 0, 5, 0); o.lvl = int(s.lvl, 1, 99, 1); o.xp = int(s.xp, 0, 1e9, 0);
  o.gold = int(s.gold, 0, 1e9, 20); o.pots = int(s.pots, 0, 999, 3);
  if (s.stats) for (const k of STATS) o.stats[k] = int(s.stats[k], 1, 999, 1);
  o.sp = int(s.sp, 0, 999, 3); o.kp = int(s.kp, 0, 999, 1);
  if (s.skills) for (const k in SKILLS) if (s.skills[k]) o.skills[k] = int(s.skills[k], 0, MAX_RANK, 0);
  if (WEAPONS[s.wtype]) o.wtype = s.wtype;
  if (s.weapons) for (const k in WEAPONS) if (s.weapons[k]) o.weapons[k] = { t: int(s.weapons[k].t, 1, 4, 1), r: int(s.weapons[k].r, 0, MAX_REFINE, 0) };
  if (s.armor) o.armor = { t: int(s.armor.t, 0, 4, 0), r: int(s.armor.r, 0, MAX_REFINE, 0) };
  if (s.mats) for (const k in MATS) o.mats[k] = int(s.mats[k], 0, 99999, 0);
  return o;
}
