'use strict';
/* Shpongleland – spillogikk: tilstand, ticks, handlinger, kamp, ferdigheter og oppdrag */

let S = null, P = null;
let MONS = [], NPCL = [], GITEMS = [], FIRES = [];
let tickNo = 0, lastTickAt = 0;
const DONE = 9;
const SAVE_KEY = 'shpongleland.save.v1', BACKUP_KEY = 'shpongleland.save.bak', SAVE_VERSION = 2;
const noop = () => {};
const UI = {
  msg: noop, inv: noop, equip: noop, skills: noop, hud: noop, xpDrop: noop, levelUp: noop, sfx: noop, openBank: noop, openShop: noop,
  makeX: noop, dialogText: noop, dialogOptions: noop, closeDialog: noop, questDone: noop, quests: noop, closeAll: noop,
};

const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const lvl = sk => lvlForXp(S.xp[sk]);
const maxHp = () => lvl('hitpoints');
const msg = (t, c) => UI.msg(t, c);
const now = () => performance.now();

/* ---------- tilstand ---------- */
function mkEnt(x, y) { return { x, y, trail: [[x, y]], face: 'down', splats: [], hpUntil: 0, say: null, anim: null, animT0: 0 }; }
function newState(name, look) {
  const xp = {};
  SKILLS.forEach(s => (xp[s.id] = 0));
  xp.hitpoints = XP_TABLE[10];
  const st = {
    v: SAVE_VERSION, name, look, x: SPAWN.x, y: SPAWN.y, inv: new Array(28).fill(null),
    equip: { head: null, weapon: 'tresverd', body: null, shield: null, cape: null, neck: null }, bank: {}, xp, hp: 10, run: 100, runOn: false,
    quests: {}, style: 0, autoRet: true, sound: true, music: true, played: 0, kills: {}, tut: 0, zoom: 0, volMus: 0.6, volSfx: 0.6,
  };
  const add = (id, n) => { const it = ITEMS[id]; if (it.stack) st.inv[st.inv.indexOf(null)] = { id, n }; else for (let i = 0; i < n; i++) st.inv[st.inv.indexOf(null)] = { id, n: 1 }; };
  add('bronse_oks', 1); add('bronse_hakke', 1); add('garn', 1); add('fyrstaal', 1); add('te', 2); add('mynter', 25);
  return st;
}
// lagringer fra eldre versjoner oppgraderes her, ett steg om gangen
const MIGRATE = {
  1: s => { s.equip = Object.assign({ cape: null, neck: null }, s.equip); s.volMus = 0.6; s.volSfx = 0.6; },
};
function fixState(s) {
  if (!s || typeof s !== 'object' || !s.xp || !Array.isArray(s.inv)) return null;
  let v = Number.isInteger(s.v) ? s.v : 1;
  if (v > SAVE_VERSION) return null; // fra en nyere versjon av spillet
  while (v < SAVE_VERSION) { if (MIGRATE[v]) MIGRATE[v](s); v++; }
  s.v = SAVE_VERSION;
  SKILLS.forEach(k => { if (typeof s.xp[k.id] !== 'number') s.xp[k.id] = k.id === 'hitpoints' ? XP_TABLE[10] : 0; });
  s.inv = s.inv.slice(0, 28).map(x => (x && ITEMS[x.id] && x.n > 0 ? x : null));
  while (s.inv.length < 28) s.inv.push(null);
  s.bank = s.bank || {};
  for (const k in s.bank) if (!ITEMS[k] || !(s.bank[k] > 0)) delete s.bank[k];
  s.equip = Object.assign({ head: null, weapon: null, body: null, shield: null, cape: null, neck: null }, s.equip || {});
  for (const k in s.equip) if (s.equip[k] && !ITEMS[s.equip[k]]) s.equip[k] = null;
  s.quests = s.quests || {}; s.kills = s.kills || {};
  s.look = Object.assign({ skin: '#e2b08a', hair: '#2b1d14', style: 'short', shirt: '#7a3fbf', pants: '#2e1f4a' }, s.look || {});
  s.name = String(s.name || 'Vandrer').slice(0, 16);
  if (typeof s.hp !== 'number') s.hp = 10;
  if (typeof s.run !== 'number') s.run = 100;
  ['sound', 'music', 'autoRet'].forEach(k => { if (typeof s[k] !== 'boolean') s[k] = true; });
  s.style = [0, 1, 2].includes(s.style) ? s.style : 0;
  for (const k of ['volMus', 'volSfx']) s[k] = typeof s[k] === 'number' && s[k] >= 0 && s[k] <= 1 ? s[k] : 0.6;
  if (!Number.isFinite(s.played) || s.played < 0) s.played = 0;
  if (!walkable(s.x, s.y)) { s.x = SPAWN.x; s.y = SPAWN.y; }
  return s;
}
function serialize() { if (P) { S.x = P.x; S.y = P.y; } return JSON.parse(JSON.stringify(S)); }
let saveN = 0;
function save() {
  if (!S || !P) return;
  try {
    const str = JSON.stringify(serialize());
    localStorage.setItem(SAVE_KEY, str);
    // en ekstra kopi av og til, i tilfelle hovedlagringen blir ødelagt
    if (saveN++ % 6 === 0) localStorage.setItem(BACKUP_KEY, str);
  } catch (e) { /* lagring utilgjengelig */ }
}
function readSave(key) { try { const s = localStorage.getItem(key); return s ? fixState(JSON.parse(s)) : null; } catch (e) { return null; } }
function loadSaved() { return readSave(SAVE_KEY) || readSave(BACKUP_KEY); }
function wipeSave() { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(BACKUP_KEY); } catch (e) { /* */ } }

function startWorld(state) {
  S = state;
  S.hp = Math.min(Math.max(1, S.hp), maxHp());
  P = mkEnt(S.x, S.y);
  Object.assign(P, { path: [], action: null, cd: 0, eatCd: 0, dead: false, deadT: 0, levUntil: 0, isPlayer: true });
  MONS = SPAWNS.mons.map(s => Object.assign(mkEnt(s.x, s.y), { k: s.k, d: MONSTERS[s.k], hx: s.x, hy: s.y, r: s.r, hp: MONSTERS[s.k].hp, dead: false, target: false, cd: 0 }));
  NPCL = SPAWNS.npcs.map(s => Object.assign(mkEnt(s.x, s.y), { id: s.id, d: NPCS[s.id], hx: s.x, hy: s.y, r: s.r, busy: 0 }));
  GITEMS = []; FIRES = [];
  lastTickAt = now();
}

/* ---------- sekk ---------- */
function invCount(id) { let c = 0; for (const s of S.inv) if (s && s.id === id) c += s.n; return c; }
function invFree() { let c = 0; for (const s of S.inv) if (!s) c++; return c; }
function canAdd(id, n = 1) { const it = ITEMS[id]; if (it.stack) return S.inv.some(s => s && s.id === id) || invFree() > 0; return invFree() >= n; }
function invAdd(id, n = 1) {
  const it = ITEMS[id];
  let added = 0;
  if (it.stack) {
    let s = S.inv.find(s => s && s.id === id);
    if (!s) { const i = S.inv.indexOf(null); if (i < 0) return 0; s = S.inv[i] = { id, n: 0 }; }
    s.n += n; added = n;
  } else for (let k = 0; k < n; k++) { const i = S.inv.indexOf(null); if (i < 0) break; S.inv[i] = { id, n: 1 }; added++; }
  UI.inv();
  return added;
}
function invRemove(id, n = 1) {
  let left = n;
  for (let i = 0; i < S.inv.length && left > 0; i++) {
    const s = S.inv[i];
    if (!s || s.id !== id) continue;
    const take = Math.min(s.n, left);
    s.n -= take; left -= take;
    if (s.n <= 0) S.inv[i] = null;
  }
  UI.inv();
  return n - left;
}
function bestTool(type, skill) {
  const ids = S.inv.filter(Boolean).map(s => s.id);
  if (S.equip.weapon) ids.push(S.equip.weapon);
  let best = null;
  for (const id of ids) { const t = ITEMS[id].tool; if (t && t.type === type && lvl(skill) >= t.lvl && (!best || t.tier > best.tier)) best = Object.assign({ id }, t); }
  return best;
}
function hasToolType(type) { return S.inv.some(s => s && ITEMS[s.id].tool && ITEMS[s.id].tool.type === type) || (S.equip.weapon && ITEMS[S.equip.weapon].tool && ITEMS[S.equip.weapon].tool.type === type); }

/* ---------- erfaring ---------- */
function addXp(sk, amt) {
  const before = lvl(sk);
  S.xp[sk] = Math.min(200e6, S.xp[sk] + amt);
  const after = lvl(sk);
  UI.xpDrop(sk, amt);
  if (after > before) {
    if (sk === 'hitpoints') S.hp += after - before;
    msg(`Gratulerer! Du har nådd nivå ${after} i ${SKILL[sk].name}.`, 'good');
    UI.levelUp(sk, after);
  }
  UI.skills();
}
function combatLevel() { return Math.floor((lvl('attack') + lvl('strength') + lvl('defence') + lvl('hitpoints')) / 4 + lvl('prayer') / 8); }
function totalLevel() { return SKILLS.reduce((a, s) => a + lvl(s.id), 0); }
function bonuses() {
  const b = { acc: 0, str: 0, def: 0 };
  for (const k in S.equip) { const id = S.equip[k]; if (!id) continue; const e = ITEMS[id].equip; b.acc += e.acc || 0; b.str += e.str || 0; b.def += e.def || 0; }
  return b;
}
function maxHit() { return 1 + Math.floor((lvl('strength') + (S.style === 1 ? 3 : 0) + bonuses().str) / 7); }

/* ---------- stifinning ---------- */
const BFS_PREV = new Int32Array(MAP_W * MAP_H), BFS_SEEN = new Uint32Array(MAP_W * MAP_H), BFS_Q = new Int32Array(MAP_W * MAP_H);
let bfsGen = 0;
const DIRS8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
function canStep(x, y, dx, dy) {
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (!dx && !dy)) return false;
  if (!walkable(x + dx, y + dy)) return false;
  if (dx && dy) return walkable(x + dx, y) && walkable(x, y + dy);
  return true;
}
function bfs(sx, sy, goal, fallback) {
  bfsGen++;
  let head = 0, tail = 0;
  const s = idx(sx, sy);
  BFS_SEEN[s] = bfsGen; BFS_PREV[s] = -1; BFS_Q[tail++] = s;
  let found = -1, best = s, bestD = fallback ? cheb(sx, sy, fallback[0], fallback[1]) : 1e9;
  while (head < tail) {
    const c = BFS_Q[head++], cx = c % MAP_W, cy = (c / MAP_W) | 0;
    if (goal(cx, cy)) { found = c; break; }
    if (fallback) { const d = cheb(cx, cy, fallback[0], fallback[1]); if (d < bestD) { bestD = d; best = c; } }
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx, ny = cy + dy;
      if (!inMap(nx, ny)) continue;
      const n = idx(nx, ny);
      if (BFS_SEEN[n] === bfsGen || !canStep(cx, cy, dx, dy)) continue;
      BFS_SEEN[n] = bfsGen; BFS_PREV[n] = c; BFS_Q[tail++] = n;
    }
  }
  const end = found >= 0 ? found : fallback ? best : -1;
  if (end < 0) return null;
  const path = [];
  for (let c = end; c !== s; c = BFS_PREV[c]) path.push([c % MAP_W, (c / MAP_W) | 0]);
  return path.reverse();
}

/* ---------- bevegelse ---------- */
function faceDir(e, dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) e.face = dx > 0 ? 'right' : 'left';
  else if (dy) e.face = dy > 0 ? 'down' : 'up';
}
function faceTo(e, x, y) { faceDir(e, x - e.x, y - e.y); }
function stepEnt(e, nx, ny) { faceDir(e, nx - e.x, ny - e.y); e.x = nx; e.y = ny; e.trail.push([nx, ny]); }
function occupied(x, y, self) {
  if (P && !P.dead && P.x === x && P.y === y) return true;
  for (const o of MONS) if (o !== self && !o.dead && o.x === x && o.y === y) return true;
  for (const n of NPCL) if (n !== self && n.x === x && n.y === y) return true;
  return false;
}
function stopAction() { P.action = null; }
function walkTo(x, y) {
  stopAction();
  const p = bfs(P.x, P.y, (a, b) => a === x && b === y, [x, y]);
  P.path = p || [];
  return P.path.length ? P.path[P.path.length - 1] : null;
}
function setAction(a) {
  P.action = a; P.path = [];
  if (!inReach(a)) {
    const p = pathFor(a);
    if (p === null) { msg('Du kommer deg ikke dit.'); P.action = null; return false; }
    P.path = p; noteTarget(a);
  }
  return true;
}
function noteTarget(a) { const e = a.m || a.e; if (e) { a.tx = e.x; a.ty = e.y; } }
function inReach(a) {
  switch (a.type) {
    case 'obj': case 'gather': case 'craft': return cheb(P.x, P.y, a.x, a.y) === 1;
    case 'npc': return cheb(P.x, P.y, a.e.x, a.e.y) <= (a.e.d.reach || 1);
    case 'attack': return Math.abs(P.x - a.m.x) + Math.abs(P.y - a.m.y) === 1;
    case 'pickup': return P.x === a.gi.x && P.y === a.gi.y;
    default: return true;
  }
}
function pathFor(a) {
  switch (a.type) {
    case 'obj': case 'gather': case 'craft': return bfs(P.x, P.y, (x, y) => cheb(x, y, a.x, a.y) === 1);
    case 'npc': { const r = a.e.d.reach || 1; return bfs(P.x, P.y, (x, y) => cheb(x, y, a.e.x, a.e.y) <= r && !(x === a.e.x && y === a.e.y)); }
    case 'attack': return bfs(P.x, P.y, (x, y) => Math.abs(x - a.m.x) + Math.abs(y - a.m.y) === 1);
    case 'pickup': return bfs(P.x, P.y, (x, y) => x === a.gi.x && y === a.gi.y);
  }
  return [];
}
function actionValid(a) {
  switch (a.type) {
    case 'attack': return !a.m.dead;
    case 'obj': case 'gather': case 'craft': return getO(a.x, a.y) === a.o;
    case 'pickup': return GITEMS.includes(a.gi);
    default: return true;
  }
}

/* ---------- tick ---------- */
function gameTick() {
  tickNo++;
  P.trail = [[P.x, P.y]];
  for (const m of MONS) m.trail = [[m.x, m.y]];
  for (const n of NPCL) n.trail = [[n.x, n.y]];
  if (P.cd > 0) P.cd--;
  if (P.eatCd > 0) P.eatCd--;
  if (P.dead) { if (--P.deadT <= 0) respawnPlayer(); } else tickPlayer();
  for (const m of MONS) tickMon(m);
  for (const n of NPCL) tickNpc(n);
  tickWorld();
  S.played++;
  if (tickNo % 50 === 0 && !P.dead && S.hp < maxHp()) S.hp++;
  if (tickNo % 25 === 0) save();
  UI.hud();
}
function tickPlayer() {
  let a = P.action;
  if (a && !actionValid(a)) { stopAction(); a = null; }
  if (a && !inReach(a)) {
    const moved = (a.m && (a.m.x !== a.tx || a.m.y !== a.ty)) || (a.e && (a.e.x !== a.tx || a.e.y !== a.ty));
    if (!P.path.length || moved) {
      const p = pathFor(a);
      if (p === null) { msg('Du kommer deg ikke dit.'); stopAction(); } else { P.path = p; noteTarget(a); }
    }
  }
  let ran = false;
  if (P.path.length) {
    ran = S.runOn && S.run >= 1 && P.path.length > 1;
    for (let i = 0; i < (ran ? 2 : 1) && P.path.length; i++) {
      const [nx, ny] = P.path[0];
      if (!canStep(P.x, P.y, nx - P.x, ny - P.y)) { P.path = []; break; }
      P.path.shift(); stepEnt(P, nx, ny);
    }
  }
  S.run = ran ? Math.max(0, S.run - 0.7) : Math.min(100, S.run + 0.4);
  a = P.action;
  if (a && inReach(a)) { P.path = []; perform(a); }
}
function perform(a) {
  switch (a.type) {
    case 'obj': P.action = null; faceTo(P, a.x, a.y); objInteract(a); break;
    case 'npc': P.action = null; faceTo(P, a.e.x, a.e.y); faceTo(a.e, P.x, P.y); a.e.busy = tickNo + 12; npcInteract(a.e, a.opt); break;
    case 'pickup': P.action = null; pickup(a.gi); break;
    case 'gather': gatherTick(a); break;
    case 'craft': craftTick(a); break;
    case 'attack': attackTick(a); break;
    case 'light': lightTick(a); break;
  }
}
function tickWorld() {
  for (let i = FIRES.length - 1; i >= 0; i--) {
    const f = FIRES[i];
    if (tickNo >= f.o.until) { if (getO(f.x, f.y) === f.o) put(f.x, f.y, null); FIRES.splice(i, 1); }
  }
  for (let i = GITEMS.length - 1; i >= 0; i--) if (tickNo >= GITEMS[i].until) GITEMS.splice(i, 1);
}
function tickNpc(n) {
  if (n.busy > tickNo || !n.r || Math.random() > 0.1) return;
  const dx = rint(-1, 1), dy = rint(-1, 1), nx = n.x + dx, ny = n.y + dy;
  if ((dx || dy) && cheb(nx, ny, n.hx, n.hy) <= n.r && canStep(n.x, n.y, dx, dy) && !occupied(nx, ny, n)) stepEnt(n, nx, ny);
}

/* ---------- vesener ---------- */
function tickMon(m) {
  if (m.dead) { if (tickNo >= m.respawnAt) respawnMon(m); return; }
  if (m.cd > 0) m.cd--;
  if (m.target) {
    if (P.dead || cheb(m.x, m.y, m.hx, m.hy) > m.r + 8 || cheb(P.x, P.y, m.hx, m.hy) > m.r + 10) { m.target = false; return; }
    if (Math.abs(P.x - m.x) + Math.abs(P.y - m.y) === 1) { faceTo(m, P.x, P.y); if (m.cd <= 0) monAttack(m); }
    else stepToward(m, P.x, P.y);
    return;
  }
  if (m.d.aggro && !P.dead && cheb(m.x, m.y, P.x, P.y) <= 4 && (m.k === 'jotun' || combatLevel() <= m.d.lvl * 2) && cheb(P.x, P.y, m.hx, m.hy) <= m.r + 6) {
    m.target = true; m.cd = Math.max(m.cd, 1);
    m.say = { text: m.k === 'jotun' ? 'DU FORSTYRRER DRØMMEN!' : m.k === 'draug' ? '…' : 'Blink!', until: now() + 2000 };
    return;
  }
  if (Math.random() < 0.12) {
    const dx = rint(-1, 1), dy = rint(-1, 1), nx = m.x + dx, ny = m.y + dy;
    if ((dx || dy) && cheb(nx, ny, m.hx, m.hy) <= m.r && canStep(m.x, m.y, dx, dy) && !occupied(nx, ny, m)) stepEnt(m, nx, ny);
  }
}
function stepToward(m, tx, ty) {
  const dx = Math.sign(tx - m.x), dy = Math.sign(ty - m.y);
  for (const [ax, ay] of [[dx, dy], [dx, 0], [0, dy]]) {
    if (!ax && !ay) continue;
    const nx = m.x + ax, ny = m.y + ay;
    if (canStep(m.x, m.y, ax, ay) && !occupied(nx, ny, m) && cheb(nx, ny, m.hx, m.hy) <= m.r + 8) { stepEnt(m, nx, ny); return true; }
  }
  return false;
}
function respawnMon(m) {
  if (occupied(m.hx, m.hy, m)) { m.respawnAt = tickNo + 3; return; }
  Object.assign(m, { x: m.hx, y: m.hy, hp: m.d.hp, dead: false, target: false, cd: 0, splats: [], trail: [[m.hx, m.hy]], hpUntil: 0 });
}
function monAttack(m) {
  const b = bonuses();
  const A = m.d.att + 5, D = (lvl('defence') + (S.style === 2 ? 3 : 0) + 5) * (1 + b.def / 40);
  let dmg = Math.random() < A / (A + D) ? rint(1, m.d.max) : 0;
  dmg = Math.min(dmg, S.hp);
  S.hp -= dmg;
  P.splats.push({ v: dmg, t: now() }); P.hpUntil = now() + 6000;
  m.anim = 'atk'; m.animT0 = now(); m.cd = m.d.speed;
  UI.sfx(dmg ? 'hurt' : 'miss');
  if (S.autoRet && !P.action && !P.path.length) P.action = { type: 'attack', m };
  if (S.hp <= 0) playerDie();
  UI.hud();
}
function startAttack(m) {
  if (m.dead) return;
  if (m.k === 'jotun' && qs('jotun').stage === 0) msg('Lumi på torget vet mer om denne hjernen …', 'quest');
  setAction({ type: 'attack', m });
}
function attackTick(a) {
  const m = a.m;
  faceTo(P, m.x, m.y);
  if (P.cd > 0) return;
  const b = bonuses(), st = S.style;
  const A = (lvl('attack') + (st === 0 ? 3 : 0) + 5) * (1 + b.acc / 40), D = m.d.def + 5;
  let dmg = Math.random() < A / (A + D) ? rint(1, maxHit()) : 0;
  dmg = Math.min(dmg, m.hp);
  P.anim = 'atk'; P.animT0 = now();
  m.hp -= dmg; m.splats.push({ v: dmg, t: now() }); m.hpUntil = now() + 6000;
  UI.sfx(dmg ? 'hit' : 'miss');
  if (dmg) { addXp(['attack', 'strength', 'defence'][st], dmg * 4); addXp('hitpoints', dmg * 1.33); }
  if (!m.target) { m.target = true; m.cd = Math.max(m.cd, 2); }
  P.cd = 4;
  if (m.hp <= 0) killMon(m);
}
function killMon(m) {
  m.dead = true; m.deathAt = now(); m.respawnAt = tickNo + m.d.respawn; m.target = false;
  UI.sfx('die');
  for (const [id, a, b, ch] of m.d.drops) if (Math.random() < ch) dropGround(id, rint(a, b), m.x, m.y);
  S.kills[m.k] = (S.kills[m.k] || 0) + 1;
  questKill(m.k, m);
  if (P.action && P.action.m === m) stopAction();
}
function playerDie() {
  P.dead = true; P.deadT = 4; P.action = null; P.path = [];
  msg('Alt blir hvitt … Du er død!', 'bad'); UI.sfx('death');
  for (const m of MONS) m.target = false;
}
function respawnPlayer() {
  const coins = invCount('mynter');
  if (coins) invRemove('mynter', coins);
  P.dead = false; S.hp = maxHp(); P.x = SPAWN.x; P.y = SPAWN.y; P.trail = [[P.x, P.y]]; P.splats = [];
  msg(coins ? `Du våkner på torget i Shpongleby. Myntene dine (${coins}) ble igjen i drømmen.` : 'Du våkner på torget i Shpongleby.', 'bad');
  UI.hud(); UI.inv();
}

/* ---------- bakkegjenstander ---------- */
function dropGround(id, n, x, y, ticks = 200) {
  const it = ITEMS[id];
  if (it.stack) {
    const g = GITEMS.find(g => g.id === id && g.x === x && g.y === y);
    if (g) { g.n += n; g.until = tickNo + ticks; return; }
    GITEMS.push({ id, n, x, y, until: tickNo + ticks });
  } else for (let i = 0; i < n; i++) GITEMS.push({ id, n: 1, x, y, until: tickNo + ticks });
}
function pickup(gi) {
  if (!GITEMS.includes(gi)) return;
  if (!canAdd(gi.id, 1)) return msg('Sekken din er full.');
  invAdd(gi.id, gi.n);
  GITEMS.splice(GITEMS.indexOf(gi), 1);
  UI.sfx('pickup');
}
function dropSlot(i) {
  const s = S.inv[i];
  if (!s) return;
  S.inv[i] = null;
  dropGround(s.id, s.n, P.x, P.y, 300);
  UI.inv(); UI.sfx('drop');
}

/* ---------- mat, utstyr og bein ---------- */
function eat(i) {
  const s = S.inv[i];
  if (!s || P.eatCd > 0 || P.dead) return;
  const it = ITEMS[s.id];
  if (!it.heal) return;
  S.inv[i] = null;
  const before = S.hp;
  S.hp = Math.min(maxHp(), S.hp + it.heal);
  const healed = S.hp - before;
  msg((it.id === 'te' ? 'Du drikker teen og havner i en behagelig tedøs.' : `Du spiser ${it.name.toLowerCase()}.`) + (healed ? ` Du får tilbake ${healed} helse.` : ''));
  if (it.levitate) { P.levUntil = now() + 30000; msg('Du føler deg lett som en fjær … Velkommen til Levitasjonsnasjonen!', 'good'); UI.sfx('flute'); }
  P.eatCd = 2;
  if (P.action && P.action.type === 'attack') P.cd = Math.max(P.cd, 2);
  UI.inv(); UI.hud(); UI.sfx('eat');
}
function bury(i) {
  const s = S.inv[i];
  if (!s || P.eatCd > 0) return;
  const it = ITEMS[s.id];
  S.inv[i] = null;
  addXp('prayer', it.bury);
  msg(it.buryVerb ? 'Du mediterer over krystallen. Bevisstheten din utvider seg i alle retninger.' : 'Du begraver beinene. Bevisstheten din utvider seg litt.');
  P.eatCd = 2;
  UI.inv(); UI.sfx('bury');
}
function equipSlot(i) {
  const s = S.inv[i];
  if (!s) return;
  const it = ITEMS[s.id], e = it.equip;
  if (!e) return;
  for (const [sk, l] of Object.entries(e.req || {})) if (lvl(sk) < l) return msg(`Du trenger nivå ${l} i ${SKILL[sk].name} for å bruke ${it.name.toLowerCase()}.`);
  const old = S.equip[e.slot];
  S.equip[e.slot] = s.id;
  S.inv[i] = old ? { id: old, n: 1 } : null;
  UI.inv(); UI.equip(); UI.sfx('equip');
}
function unequip(slot) {
  const id = S.equip[slot];
  if (!id) return;
  if (!invFree()) return msg('Sekken din er full.');
  S.equip[slot] = null;
  invAdd(id, 1);
  UI.equip(); UI.sfx('equip');
}

/* ---------- ressurser ---------- */
function gatherChance(L, req, tier) { return Math.min(0.9, 0.3 + (L - req) * 0.02 + (tier - 1) * 0.1); }
const depleted = o => o.dep && tickNo < o.dep;
function startGather(x, y, o) {
  if (o.t === 'tree') {
    const d = TREES[o.k];
    if (depleted(o)) return msg('Det er bare en stubbe igjen.');
    if (lvl('woodcutting') < d.lvl) return msg(`Du trenger nivå ${d.lvl} i Vedhogst for å hogge et ${d.name.toLowerCase()}.`);
    const tool = bestTool('axe', 'woodcutting');
    if (!tool) return msg(hasToolType('axe') ? 'Du har ikke høyt nok nivå i Vedhogst til å bruke øksa di.' : 'Du trenger en øks for å hogge trær.');
    if (!canAdd(d.log)) return msg('Sekken din er full.');
    msg('Du svinger øksa mot treet.', 'dim');
    P.action = { type: 'gather', kind: 'tree', x, y, o, timer: 0, tool };
  } else if (o.t === 'rock') {
    const d = ROCKS[o.k];
    if (depleted(o)) return msg('Det er ingen malm igjen i steinen akkurat nå.');
    if (lvl('mining') < d.lvl) return msg(`Du trenger nivå ${d.lvl} i Gruvedrift for å hakke her.`);
    const tool = bestTool('pick', 'mining');
    if (!tool) return msg(hasToolType('pick') ? 'Du har ikke høyt nok nivå i Gruvedrift til å bruke hakka di.' : 'Du trenger en hakke for å utvinne malm.');
    if (!canAdd(d.ore)) return msg('Sekken din er full.');
    msg('Du begynner å hakke i steinen.', 'dim');
    P.action = { type: 'gather', kind: 'rock', x, y, o, timer: 0, tool };
  } else if (o.t === 'fish') {
    const d = FISHSPOTS[o.k], minL = Math.min(...d.catches.map(c => c.lvl));
    if (!invCount(d.tool)) return msg(`Du trenger ${d.toolName} for å fiske her.`);
    if (d.bait && !invCount(d.bait)) return msg(`Du trenger ${ITEMS[d.bait].name.toLowerCase()} for å fiske her.`);
    if (lvl('fishing') < minL) return msg(`Du trenger nivå ${minL} i Fiske for å fiske her.`);
    if (!canAdd(d.catches[d.catches.length - 1].fish)) return msg('Sekken din er full.');
    msg(o.k === 'garn' ? 'Du kaster ut garnet.' : 'Du kaster ut snøret og venter.', 'dim');
    P.action = { type: 'gather', kind: 'fish', x, y, o, timer: 0, tool: { tier: 1 } };
  }
}
function gatherTick(a) {
  const o = a.o;
  faceTo(P, a.x, a.y);
  a.timer++;
  if (a.timer % 3 !== 0) return;
  if (a.kind === 'tree') {
    const d = TREES[o.k];
    if (depleted(o)) return stopAction();
    if (!canAdd(d.log)) { msg('Sekken din er full.'); return stopAction(); }
    UI.sfx('chop');
    if (Math.random() < gatherChance(lvl('woodcutting'), d.lvl, a.tool.tier)) {
      invAdd(d.log, 1); addXp('woodcutting', d.xp);
      msg(`Du får en ${ITEMS[d.log].name.toLowerCase()}.`, 'dim');
      if (d.bonus && Math.random() < 0.1 && canAdd(d.bonus)) { invAdd(d.bonus, 1); msg('En fløytefrukt faller ned og nynner en liten melodi!', 'good'); UI.sfx('flute'); }
      if (Math.random() < d.dep) { o.dep = tickNo + d.respawn; msg('Treet snurrer sammen til en stubbe.', 'dim'); stopAction(); }
    }
  } else if (a.kind === 'rock') {
    const d = ROCKS[o.k];
    if (depleted(o)) return stopAction();
    if (!canAdd(d.ore)) { msg('Sekken din er full.'); return stopAction(); }
    UI.sfx('mine');
    if (Math.random() < gatherChance(lvl('mining'), d.lvl, a.tool.tier) * 0.9) {
      invAdd(d.ore, 1); addXp('mining', d.xp);
      msg(`Du får ${ITEMS[d.ore].name.toLowerCase()}.`, 'dim');
      o.dep = tickNo + d.respawn;
      stopAction();
    }
  } else {
    const d = FISHSPOTS[o.k];
    if (d.bait && !invCount(d.bait)) { msg(`Du har ikke mer ${ITEMS[d.bait].name.toLowerCase()}.`); return stopAction(); }
    if (!canAdd(d.catches[d.catches.length - 1].fish)) { msg('Sekken din er full.'); return stopAction(); }
    UI.sfx('splash');
    for (const c of d.catches) {
      if (lvl('fishing') < c.lvl) continue;
      if (Math.random() < gatherChance(lvl('fishing'), c.lvl, 1) * 0.85) {
        if (d.bait) invRemove(d.bait, 1);
        invAdd(c.fish, 1); addXp('fishing', c.xp);
        msg(`Du fanger ${ITEMS[c.fish].name.toLowerCase().replace('rå ', '')}!`, 'dim');
        break;
      }
    }
  }
}

/* ---------- bål ---------- */
const FIRE_OK = new Set([T.GRASS, T.GRASS2, T.PATH, T.DIRT, T.FOREST, T.SAND, T.ROCKG, T.SNOW, T.SWAMP, T.COBBLE]);
function startLight(id) {
  const f = FIRE[id];
  if (!f) return;
  if (!invCount('fyrstaal')) return msg('Du trenger et fyrstål for å tenne bål.');
  if (lvl('firemaking') < f.lvl) return msg(`Du trenger nivå ${f.lvl} i Bålbrenning for å tenne på ${ITEMS[id].name.toLowerCase()}.`);
  if (getO(P.x, P.y) || !FIRE_OK.has(getT(P.x, P.y))) return msg('Du kan ikke tenne bål her.');
  P.path = []; P.action = { type: 'light', id, timer: 0 };
  msg('Du slår gnister mot veden …', 'dim');
}
function lightTick(a) {
  a.timer++;
  if (a.timer % 2) return;
  if (!invCount(a.id)) return stopAction();
  const f = FIRE[a.id];
  UI.sfx('strike');
  if (Math.random() < Math.min(0.95, 0.45 + (lvl('firemaking') - f.lvl) * 0.03)) {
    invRemove(a.id, 1);
    const fire = { t: 'fire', until: tickNo + 80 + rint(0, 50) };
    put(P.x, P.y, fire); FIRES.push({ x: P.x, y: P.y, o: fire });
    addXp('firemaking', f.xp);
    msg('Bålet blusser opp i alle regnbuens farger.', 'dim'); UI.sfx('fire');
    stopAction();
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) if (canStep(P.x, P.y, dx, dy)) { P.path = [[P.x + dx, P.y + dy]]; break; }
  }
}

/* ---------- håndverk ---------- */
function openCook(x, y, o, only) {
  const raws = Object.keys(COOK).filter(id => invCount(id) && (!only || id === only));
  if (!raws.length) return msg('Du har ingenting å lage mat av.');
  UI.makeX({
    title: 'Hva vil du lage?', skill: 'cooking',
    items: raws.map(id => ({ id: COOK[id].out, src: id, lvl: COOK[id].lvl, ok: lvl('cooking') >= COOK[id].lvl, max: invCount(id) })),
    onPick: (it, n) => { P.action = { type: 'craft', kind: 'cook', x, y, o, rec: it.src, left: n, timer: 0 }; },
  });
}
function openSmelt(x, y, o) {
  if (!SMELT.some(r => r.need.some(([id]) => invCount(id)))) return msg('Du har ingen malm å smelte.');
  UI.makeX({
    title: 'Hva vil du smelte?', skill: 'smithing',
    items: SMELT.map((r, i) => {
      const max = Math.min(...r.need.map(([id, n]) => Math.floor(invCount(id) / n)));
      return { id: r.out, src: i, lvl: r.lvl, ok: lvl('smithing') >= r.lvl && max > 0, max, need: r.need };
    }),
    onPick: (it, n) => { P.action = { type: 'craft', kind: 'smelt', x, y, o, rec: it.src, left: n, timer: 0 }; },
  });
}
function openSmith(x, y, o, onlyBar) {
  if (!invCount('hammer')) return msg('Du trenger en hammer for å smi.');
  const bars = [...new Set(SMITH.map(r => r.bar))].filter(b => invCount(b) && (!onlyBar || b === onlyBar));
  if (!bars.length) return msg('Du har ingen barrer å smi med.');
  UI.makeX({
    title: 'Hva vil du smi?', skill: 'smithing',
    items: SMITH.filter(r => bars.includes(r.bar)).map(r => {
      const max = Math.floor(invCount(r.bar) / r.bars);
      return { id: r.out, src: r, lvl: r.lvl, ok: lvl('smithing') >= r.lvl && max > 0, max, need: [[r.bar, r.bars]] };
    }),
    onPick: (it, n) => { P.action = { type: 'craft', kind: 'smith', x, y, o, rec: it.src, left: n, timer: 0 }; },
  });
}
function openOffer(x, y, o) {
  const bones = Object.keys(ITEMS).filter(id => ITEMS[id].bury && invCount(id));
  if (!bones.length) return msg('Du har ingen bein å ofre.');
  UI.makeX({
    title: 'Hva vil du ofre?', skill: 'prayer',
    items: bones.map(id => ({ id, src: id, lvl: 1, ok: true, max: invCount(id) })),
    onPick: (it, n) => { P.action = { type: 'craft', kind: 'offer', x, y, o, rec: it.src, left: n, timer: 0 }; },
  });
}
function craftTick(a) {
  faceTo(P, a.x, a.y);
  const iv = a.kind === 'smith' || a.kind === 'smelt' ? 4 : 3;
  if (a.timer++ % iv !== 0) return;
  if (a.kind === 'cook') {
    const c = COOK[a.rec];
    if (!invCount(a.rec)) { msg('Du har ikke mer å steke.'); return stopAction(); }
    invRemove(a.rec, 1);
    const burn = Math.max(0, 0.55 - (lvl('cooking') - c.lvl) * 0.03 - (a.o.t === 'range' ? 0.1 : 0));
    UI.sfx('sizzle');
    if (Math.random() < burn) { invAdd(c.burnt, 1); msg('Oops! Du brant maten.', 'dim'); }
    else { invAdd(c.out, 1); addXp('cooking', c.xp); msg(`Du lager ${ITEMS[c.out].name.toLowerCase()}.`, 'dim'); }
  } else if (a.kind === 'smelt') {
    const r = SMELT[a.rec];
    if (!r.need.every(([id, n]) => invCount(id) >= n)) { msg('Du har ikke nok malm.'); return stopAction(); }
    r.need.forEach(([id, n]) => invRemove(id, n));
    UI.sfx('smelt');
    if (r.chance && Math.random() > r.chance) msg('Molekylene nektet å danse. Malmen ble ødelagt.', 'dim');
    else { invAdd(r.out, 1); addXp('smithing', r.xp); msg(`Du smelter en ${ITEMS[r.out].name.toLowerCase()}.`, 'dim'); }
  } else if (a.kind === 'smith') {
    const r = a.rec;
    if (!invCount('hammer')) { msg('Du trenger en hammer.'); return stopAction(); }
    if (invCount(r.bar) < r.bars) { msg('Du har ikke nok barrer.'); return stopAction(); }
    invRemove(r.bar, r.bars); invAdd(r.out, 1); addXp('smithing', r.xp);
    UI.sfx('anvil');
    msg(`Molekylene danser på plass: ${ITEMS[r.out].name.toLowerCase()}.`, 'dim');
  } else if (a.kind === 'offer') {
    if (!invCount(a.rec)) return stopAction();
    invRemove(a.rec, 1); addXp('prayer', ITEMS[a.rec].bury * 2.5);
    UI.sfx('bury');
    msg('Alteret gløder, og beinet løses opp i lilla lys.', 'dim');
  }
  if (--a.left <= 0) stopAction();
}

/* ---------- interaksjon ---------- */
function objOptions(o) {
  if (o.t === 'tree') return depleted(o) ? [] : ['Hogg'];
  if (o.t === 'rock') return ['Utvinn'];
  if (o.t === 'fish') return [FISHSPOTS[o.k].verb];
  return OBJ_DEF[o.t].opts || [];
}
function objName(o) {
  if (o.t === 'tree') return depleted(o) ? 'Stubbe' : TREES[o.k].name;
  if (o.t === 'rock') return depleted(o) ? 'Tom stein' : ROCKS[o.k].name;
  return OBJ_DEF[o.t].name;
}
const TREE_EX = { tre: 'Barken snurrer i evige spiraler.', eik: 'Hver gren er en mindre kopi av hele treet.', selje: 'Fruktene ser ut som små fløyter.', barlind: 'Det har stått her siden før drømmen begynte.' };
function objExamine(o) {
  if (o.t === 'tree') return depleted(o) ? 'Noen har hogget ned dette treet.' : TREE_EX[o.k];
  if (o.t === 'rock') return depleted(o) ? 'Molekylene samler seg på nytt.' : `Det er ${ITEMS[ROCKS[o.k].ore].name.toLowerCase()} i denne steinen.`;
  return OBJ_DEF[o.t].ex || 'Ingenting spesielt.';
}
function objInteract(a) {
  const { x, y } = a, o = getO(x, y);
  if (!o) return;
  if (a.opt === '__use') return objUse(x, y, o, a.id);
  switch (a.opt) {
    case 'Hogg': case 'Utvinn': case 'Kast garn': case 'Agnfiske': case 'Fluefiske': return startGather(x, y, o);
    case 'Bank': return UI.openBank();
    case 'Handel': return UI.openShop(o.shop || 'handel');
    case 'Smelt': return openSmelt(x, y, o);
    case 'Smi': return openSmith(x, y, o);
    case 'Lag mat': return openCook(x, y, o);
    case 'Mediter': UI.sfx('bury'); return msg('Du lukker øynene. Fargene bak øyelokkene danser i spiraler.', 'lore');
    case 'Ofre bein': return openOffer(x, y, o);
    case 'Les': return msg(SIGNS[o.id], 'lore');
  }
}
function objUse(x, y, o, id) {
  if (!invCount(id)) return;
  if (['fire', 'campfire', 'range'].includes(o.t) && COOK[id]) return openCook(x, y, o, id);
  if (o.t === 'furnace' && SMELT.some(r => r.need.some(([n]) => n === id))) return openSmelt(x, y, o);
  if (o.t === 'anvil' && SMITH.some(r => r.bar === id)) return openSmith(x, y, o, id);
  if (o.t === 'altar' && ITEMS[id].bury) return openOffer(x, y, o);
  msg('Ingenting interessant skjer.');
}
function npcInteract(e, opt) {
  if (opt === 'Bank') return UI.openBank();
  if (opt === 'Handel') return UI.openShop(e.d.shop);
  if (opt === '__use') return msg(`${e.d.name} ser rart på deg.`);
  talk(e);
}
function useOnInv(a, b) {
  const A = S.inv[a], B = S.inv[b];
  if (!A || !B || a === b) return;
  const pair = [A.id, B.id];
  const log = pair.find(id => FIRE[id]);
  if (log && pair.includes('fyrstaal')) return startLight(log);
  msg('Ingenting interessant skjer.');
}

/* ---------- valg for menyer ---------- */
function targetName(tg) {
  if (tg.kind === 'obj') return objName(tg.o);
  if (tg.kind === 'npc') return tg.e.d.name;
  if (tg.kind === 'mon') return `${tg.e.d.name} (nivå ${tg.e.d.lvl})`;
  if (tg.kind === 'gitem') return ITEMS[tg.gi.id].name;
  return '';
}
function optionsFor(tg, sel) {
  const L = [];
  if (sel != null && S.inv[sel] && tg.kind !== 'tile') {
    const id = S.inv[sel].id, nm = ITEMS[id].name;
    const fn = () => {
      if (tg.kind === 'obj') setAction({ type: 'obj', x: tg.x, y: tg.y, o: tg.o, opt: '__use', id });
      else if (tg.kind === 'npc') setAction({ type: 'npc', e: tg.e, opt: '__use' });
      else msg('Ingenting interessant skjer.');
    };
    L.push({ verb: `Bruk ${nm} på`, noun: targetName(tg), cls: tg.kind, fn });
    L.push({ verb: 'Avbryt', noun: '', cls: 'walk', fn: noop, cancelSel: true });
    return L;
  }
  if (tg.kind === 'mon') {
    L.push({ verb: 'Angrip', noun: targetName(tg), cls: 'mon', fn: () => startAttack(tg.e) });
  } else if (tg.kind === 'npc') {
    for (const o of tg.e.d.opts) L.push({ verb: o, noun: tg.e.d.name, cls: 'npc', fn: () => setAction({ type: 'npc', e: tg.e, opt: o }) });
  } else if (tg.kind === 'obj') {
    for (const o of objOptions(tg.o)) L.push({ verb: o, noun: objName(tg.o), cls: 'obj', fn: () => setAction({ type: 'obj', x: tg.x, y: tg.y, o: tg.o, opt: o }) });
  }
  if (tg.items) for (const gi of tg.items.slice(0, 6)) L.push({ verb: 'Ta opp', noun: ITEMS[gi.id].name + (gi.n > 1 ? ` (${gi.n})` : ''), cls: 'item', fn: () => setAction({ type: 'pickup', gi }) });
  L.push({ verb: 'Gå hit', noun: '', cls: 'walk', fn: () => walkTo(tg.x, tg.y), walk: true });
  if (tg.kind === 'mon') L.push({ verb: 'Undersøk', noun: targetName(tg), cls: 'mon', fn: () => msg(tg.e.d.ex, 'ex') });
  if (tg.kind === 'npc') L.push({ verb: 'Undersøk', noun: tg.e.d.name, cls: 'npc', fn: () => msg(tg.e.d.ex, 'ex') });
  if (tg.kind === 'obj') L.push({ verb: 'Undersøk', noun: objName(tg.o), cls: 'obj', fn: () => msg(objExamine(tg.o), 'ex') });
  if (tg.items) for (const gi of tg.items.slice(0, 3)) L.push({ verb: 'Undersøk', noun: ITEMS[gi.id].name, cls: 'item', fn: () => msg(ITEMS[gi.id].ex, 'ex') });
  return L;
}
function invOptions(i) {
  const s = S.inv[i];
  if (!s) return [];
  const it = ITEMS[s.id], L = [];
  if (it.heal) L.push({ verb: it.id === 'te' ? 'Drikk' : 'Spis', fn: () => eat(i) });
  if (it.equip) L.push({ verb: it.equip.slot === 'weapon' ? 'Hold' : 'Ta på', fn: () => equipSlot(i) });
  if (it.bury) L.push({ verb: it.buryVerb || 'Begrav', fn: () => bury(i) });
  if (FIRE[s.id] && invCount('fyrstaal')) L.push({ verb: 'Tenn på', fn: () => startLight(s.id) });
  L.push({ verb: 'Bruk', fn: 'select' });
  L.push({ verb: 'Slipp', fn: () => dropSlot(i) });
  L.push({ verb: 'Undersøk', fn: () => msg(it.ex + (it.stack && s.n > 1 ? ` (${s.n.toLocaleString('nb-NO')})` : ''), 'ex') });
  return L;
}

/* ---------- bank og butikk ---------- */
function bankDeposit(i, n) {
  const s = S.inv[i];
  if (!s) return;
  const id = s.id, have = invCount(id);
  n = Math.min(n, have);
  invRemove(id, n);
  S.bank[id] = (S.bank[id] || 0) + n;
}
function bankDepositWorn() {
  let n = 0;
  for (const k in S.equip) { const id = S.equip[k]; if (!id) continue; S.bank[id] = (S.bank[id] || 0) + 1; S.equip[k] = null; n++; }
  if (n) { UI.equip(); UI.sfx('equip'); }
  return n;
}
function bankDepositAll() { for (let i = 0; i < 28; i++) if (S.inv[i]) bankDeposit(i, S.inv[i].n * 28); UI.sfx('coin'); }
function bankWithdraw(id, n) {
  const have = S.bank[id] || 0;
  n = Math.min(n, have);
  if (n <= 0) return;
  const it = ITEMS[id];
  const got = it.stack ? (canAdd(id) ? invAdd(id, n) : 0) : invAdd(id, Math.min(n, invFree()));
  S.bank[id] -= got;
  if (S.bank[id] <= 0) delete S.bank[id];
  if (got < n) msg('Sekken din er full.');
}
let curShop = 'handel';
const sellPrice = id => {
  const sh = SHOPS[curShop], k = sh && sh.pays && sh.pays.includes(id) ? 0.6 : 0.4;
  return ITEMS[id].quest ? 0 : Math.max(id === 'mynter' ? 0 : 1, Math.floor(ITEMS[id].value * k));
};
function shopBuy(id, n) {
  const it = ITEMS[id], price = it.value;
  let bought = 0;
  for (let k = 0; k < n; k++) {
    if (invCount('mynter') < price) { msg('Du har ikke nok mynter.'); break; }
    if (!canAdd(id)) { msg('Sekken din er full.'); break; }
    invRemove('mynter', price); invAdd(id, 1); bought++;
  }
  if (bought) UI.sfx('coin');
}
function shopSell(i, n) {
  const s = S.inv[i];
  if (!s || s.id === 'mynter') return;
  if (ITEMS[s.id].quest) return msg('Den er for viktig til å selges.');
  const id = s.id, cnt = Math.min(n, invCount(id)), p = sellPrice(id);
  invRemove(id, cnt);
  invAdd('mynter', p * cnt);
  UI.sfx('coin');
}

/* ---------- oppdrag ---------- */
function qs(id) { return S.quests[id] || (S.quests[id] = { stage: 0, n: 0 }); }
function questPoints() { return QUESTS.reduce((a, q) => a + (qs(q.id).stage === DONE ? q.qp : 0), 0); }
function questKill(k, m) {
  const dq = qs('damp');
  if (k === 'draug' && dq.stage === 1 && invCount('dampessens') < 3) {
    if (!invAdd('dampessens', 1)) dropGround('dampessens', 1, m ? m.x : P.x, m ? m.y : P.y, 400);
    msg(`Lysdrakten løser seg opp i damp og etterlater en dampessens (${Math.min(3, invCount('dampessens'))}/3).`, 'quest');
    UI.quests();
  }
  const q = qs('rotter');
  if (k === 'rotte' && q.stage === 1) {
    q.n = (q.n || 0) + 1;
    msg(`Sporerotter: ${Math.min(q.n, 5)}/5`, 'quest');
    if (q.n >= 5) { q.stage = 2; msg('Du har tatt nok sporerotter. Gå tilbake til Kari.', 'quest'); }
    UI.quests();
  }
  const j = qs('jotun');
  if (k === 'jotun' && j.stage === 1) { j.stage = 2; msg('Hjernen våkner med et blendende lysglimt! Gå tilbake til Lumi.', 'quest'); UI.quests(); }
}
function questJournal(id) {
  const q = qs(id), info = QUESTS.find(x => x.id === id);
  if (q.stage === DONE) return 'Fullført!';
  if (q.stage === 0) return info.start;
  switch (id) {
    case 'rotter': return q.stage === 1 ? `Ta sporerottene i Karis låve: ${Math.min(q.n || 0, 5)}/5.` : 'Gå tilbake til Kari på Dorset-gården.';
    case 'smed': return 'Smelt en bronsebarre (kobbermalm + tinnmalm) og smi en bronsedolk. Vis den til Haldor.';
    case 'fest': return `Ola trenger 5 kosmoreker (har ${invCount('reke')}) og 3 regnbuesild (har ${invCount('sild')}) – stekte.`;
    case 'damp': return invCount('dampessens') >= 3 ? 'Gå tilbake til Dagny ved gravlunden med de tre dampessensene.' : `Beseir lysdrakter på Dampryktenes gravlund og samle dampessens: ${invCount('dampessens')}/3. De er nivå 38 og angriper uoppfordret.`;
    case 'oye': return `Vera trenger 3 periskoplinser (har ${invCount('linse')}) og 1 jernbarre (har ${invCount('jernbarre')}). Periskopvesenene på Stjernefjellet slipper linser.`;
    case 'jotun': return q.stage === 1 ? 'Vekk Hjernen i fisketanken på Sannhetens guddommelige topp i nordøst.' : 'Gå tilbake til Lumi på torget.';
  }
  return '';
}
function completeQuest(id, rewards) {
  qs(id).stage = DONE;
  UI.questDone(QUESTS.find(q => q.id === id), rewards);
  UI.quests(); UI.sfx('quest');
}
function giveRewards(list) {
  for (const r of list) {
    if (r.xp) addXp(r.xp, r.n);
    else if (r.item) { if (!invAdd(r.item, r.n)) { S.bank[r.item] = (S.bank[r.item] || 0) + r.n; msg(`${ITEMS[r.item].name} ble sendt til Rom 23.`); } }
  }
  return list.map(r => (r.xp ? `${Math.round(r.n).toLocaleString('nb-NO')} XP i ${SKILL[r.xp].name}` : `${r.n > 1 ? r.n.toLocaleString('nb-NO') + ' × ' : ''}${ITEMS[r.item].name}`));
}

/* ---------- samtaler ---------- */
function chain(npcId, steps) {
  let i = 0;
  const run = () => {
    if (i >= steps.length) return UI.closeDialog();
    const st = steps[i++];
    if (st[0] === 'f') { const r = st[1](); return typeof r === 'function' ? r() : run(); }
    if (st[0] === 'o') return UI.dialogOptions(npcId, st[1].map(([lab, fn]) => [lab, () => { const r = fn && fn(); if (typeof r === 'function') r(); else UI.closeDialog(); }]));
    UI.dialogText(npcId, st[0] === 'm', st[1], run);
  };
  return run;
}
const TIPS = [
  'Trykk på løpe-knappen øverst for å løpe. Det bruker energi, som fylles opp når du går.',
  'Mat helbreder deg. Stek kosmoreker på et bål eller på komfyren i kjøkkenet.',
  'Komfyren i kjøkkenet brenner maten sjeldnere enn et bål.',
  'Begrav bein eller ofre dem på alteret i Bevissthetsmuseet for å trene Bevissthet. Alteret gir mer.',
  'Bruk et fyrstål på ved for å tenne bål. Høyere Bålbrenning lar deg brenne sjeldnere ved.',
  'Kampstilen bestemmer hvilken ferdighet du trener: Nøyaktig gir Angrep, Aggressiv gir Styrke, og Defensiv gir Forsvar.',
  'Periskopvesener og lysdrakter angriper deg uoppfordret. Hold deg borte til du er sterk nok.',
  'Rom 23 tar vare på alt du legger der. Ingenting varer, men ingenting går tapt.',
];
const CHATTER = [
  'Er du shponglet?', 'Jeg har ikke rørt bakken på tre år. Levitasjonsnasjonen for alltid!',
  'Har du hørt dampryktene fra myra? En usynlig mann går visst rundt i en lysende drakt.',
  'Pass deg for periskopvesenene på fjellet. De ser rett inn i deg.', 'Evighetstrærne i nord vokser i flere dimensjoner samtidig.',
  'Ingenting varer, men ingenting går tapt.', 'Jeg drakk så mye te i går at jeg havnet i en tedøs i tre dager.',
  'Lukk øynene. Ser du spiralene? Det er Shpongleland som vinker.',
];
function talk(e) {
  const id = e.id, me = S.name;
  let steps;
  switch (id) {
    case 'eldrid': {
      if (!S.tut) {
        steps = [
          ['n', `Hei, ${me}! Velkommen til Shpongleland – landet som finnes bak lukkede øyelokk.`],
          ['n', 'Jeg er Lumi, en lingvistisk mystiker. Jeg oversetter mellom shpongolesisk og alle andre språk. Er du shponglet ennå? Det kommer.'],
          ['n', 'Trykk på bakken for å gå. Trykk på ting og folk for å gjøre det mest naturlige: hogge, fiske, snakke eller angripe.'],
          ['n', 'Hold fingeren inne – eller høyreklikk – for å se alle valg, også «Undersøk». Det samme gjelder tingene i sekken din.'],
          ['n', 'Rom 23 – banken – ligger nordvest for torget. Torvald selger verktøy og te nordøst. Molekylsmia og kjøkkenet ligger rett sør.'],
          ['n', 'Vil du bli sterkere, kan du begynne med sporerottene på Dorset-gården i sørvest. Hold deg unna Stjernefjellet i nordøst til du er klar …'],
          ['f', () => { S.tut = 1; msg('Tips: «Oppdrag»-fanen viser hvem som trenger hjelp.', 'quest'); }],
        ];
        break;
      }
      const q = qs('jotun');
      const lore = () => chain(id, [
        ['n', 'Shpongleland drømmes av Hjernen – en enorm hjerne i en fisketank på toppen av Stjernefjellet.'],
        ['n', 'Så lenge Hjernen drømmer vakre drømmer, snurrer spiraltrærne, og havet glitrer av salig bevissthet.'],
        ['n', 'Men drømmen har sprukket. Sporerotter, periskopvesener og en usynlig mann i lysende drakt siver ut av sprekkene.'],
        ['m', 'Hva kan jeg gjøre?'],
        ['n', 'Bli sterk. Og når du er klar, kan du spørre meg om Hjernen i fisketanken.'],
      ]);
      let questStep;
      if (q.stage === 0) questStep = () => chain(id, [
        ['n', 'Hjernen på toppen drømmer mareritt, og marerittene lekker ned til oss.'],
        ['n', 'Noen må klatre opp til Sannhetens guddommelige topp og vekke den – med makt, er jeg redd. Den er nivå 72, så ta med mye mat.'],
        ['o', [['Jeg skal vekke Hjernen.', () => { q.stage = 1; UI.quests(); return chain(id, [['n', 'Mot er det første steget mot sannhet. Stien går nordøst forbi Fraktalskogen og opp Stjernefjellet.']]); }], ['Det høres farlig ut.', null]]],
      ]);
      else if (q.stage === 1) questStep = () => chain(id, [['n', 'Hjernen drømmer fortsatt mareritt. Stien går forbi Sporetroll-leiren og opp Stjernefjellet. Ta med mye mat!']]);
      else if (q.stage === 2) questStep = () => chain(id, [
        ['n', 'Du klarte det! Kjenner du det? Drømmen er lys igjen. Det var et sant, guddommelig øyeblikk.'],
        ['f', () => completeQuest('jotun', giveRewards([{ item: 'mynter', n: 1500 }, { xp: 'attack', n: 2000 }, { xp: 'strength', n: 2000 }, { xp: 'defence', n: 2000 }]))],
      ]);
      else questStep = () => chain(id, [['n', 'Shpongleland drømmer i fred takket være deg. Er du shponglet nå?']]);
      steps = [
        ['n', `Hei igjen, ${me}. Hva vil du snakke om?`],
        ['o', [['Fortell om Shpongleland.', lore], ['Hjernen i fisketanken.', questStep], ['Gi meg et tips.', () => chain(id, [['n', TIPS[rint(0, TIPS.length - 1)]]])], ['Ha det.', null]]],
      ];
      break;
    }
    case 'kari': {
      const q = qs('rotter');
      if (q.stage === 0) steps = [
        ['n', 'Å, hei! Unnskyld, jeg er litt oppskaket. Låven min kryr av sporerotter!'],
        ['n', 'De drysser lysende sporer over alt kornet, og nå ser hønene mine ting som ikke er der.'],
        ['o', [['Jeg skal ta meg av dem.', () => { q.stage = 1; q.n = 0; UI.quests(); return chain(id, [['n', 'Tusen takk! Fem rotter burde skremme resten. Låven er rett bak meg.']]); }], ['Lykke til med det.', null]]],
      ];
      else if (q.stage === 1) steps = [['n', `Hvordan går det med rottene? Du har tatt ${Math.min(q.n || 0, 5)} av 5.`]];
      else if (q.stage === 2) steps = [
        ['n', 'Låven er stille igjen! Her, ta dette som takk – og litt te fra Torvald.'],
        ['f', () => completeQuest('rotter', giveRewards([{ item: 'mynter', n: 250 }, { item: 'te', n: 3 }, { xp: 'attack', n: 300 }]))],
      ];
      else steps = [['n', 'Takk igjen! Hønene mine legger regnbueegg igjen.']];
      break;
    }
    case 'haldor': {
      const q = qs('smed');
      if (q.stage === 0) steps = [
        ['n', 'Hm? Et nytt ansikt i Molekylsmia. Vet du hvordan man sjonglerer molekyler?'],
        ['n', 'Det er det smiing egentlig er: du overtaler molekylene til å danse i en ny form.'],
        ['o', [['Lær meg!', () => {
          q.stage = 1; UI.quests();
          const gotHammer = !invCount('hammer') && invAdd('hammer', 1);
          return chain(id, [
            ...(gotHammer ? [['n', 'Her, ta denne hammeren. Den har sjonglert mer enn de fleste.']] : []),
            ['n', 'Først trenger du en bronsebarre. Hent kobbermalm og tinnmalm i Molekylgruvene øst for elva, og smelt dem i ovnen her.'],
            ['n', 'Så hamrer du barren til en bronsedolk på ambolten. Vis meg dolken når du er ferdig.'],
          ]);
        }], ['Ikke nå.', null]]],
      ];
      else if (q.stage === 1) {
        if (invCount('bronse_dolk')) steps = [
          ['m', 'Se, jeg har smidd en bronsedolk!'],
          ['n', 'La meg se … Molekylene sitter perfekt! Du er en ekte sjonglør.'],
          ['f', () => { invRemove('bronse_dolk', 1); completeQuest('smed', giveRewards([{ item: 'jern_hakke', n: 1 }, { item: 'mynter', n: 80 }, { xp: 'smithing', n: 400 }, { xp: 'mining', n: 200 }])); }],
        ];
        else steps = [['n', 'Har du smidd bronsedolken ennå? Kobber og tinn finner du i Molekylgruvene. Smelt dem i ovnen, og hamre barren på ambolten.']];
      } else steps = [['n', 'Molekylene hilser! Kom tilbake når du vil smi noe større.']];
      break;
    }
    case 'ola': {
      const q = qs('fest');
      if (q.stage === 0) steps = [
        ['n', 'Ohoi! Ola heter jeg. I kveld holder jeg fest ved Havet av salig bevissthet.'],
        ['n', 'Men vi trenger en ny måte å si hurra på – og mat! Kan du skaffe 5 kosmoreker og 3 regnbuesild? Stekte, altså.'],
        ['o', [['Hurra! Jeg fikser det.', () => { q.stage = 1; UI.quests(); return chain(id, [['n', 'Flott! Kosmoreker tar du med garn her ved brygga. Regnbuesild tar du med fiskestang og agn. Torvald selger utstyret.']]); }], ['Jeg er ingen fisker.', null]]],
      ];
      else if (q.stage === 1) {
        const r = invCount('reke'), s = invCount('sild');
        if (r >= 5 && s >= 3) steps = [
          ['n', 'Hurra! … Nei, vent: HURRA-SHPONGLE! Der har vi det – en ny måte å si hurra på!'],
          ['n', 'Ta denne fluestanga. Med den kan du fange stjerneørret og drømmelaks i Fløytefruktelva.'],
          ['f', () => { invRemove('reke', 5); invRemove('sild', 3); completeQuest('fest', giveRewards([{ item: 'fluestang', n: 1 }, { item: 'fjaer', n: 40 }, { xp: 'fishing', n: 350 }, { xp: 'cooking', n: 350 }])); }],
        ];
        else steps = [['n', `Jeg trenger fortsatt ${Math.max(0, 5 - r)} kosmoreker og ${Math.max(0, 3 - s)} regnbuesild – stekte!`]];
      } else steps = [
        ['n', 'Hurra-shpongle! Har du prøvd fluefiske i elva ennå?'],
        ['o', [['La meg se fiskeutstyret ditt.', () => UI.openShop('fiske')], ['Ha det.', null]]],
      ];
      break;
    }
    case 'dagny': {
      const q = qs('damp');
      if (q.stage === 0) steps = [
        ['n', 'Pst! Kom ikke nærmere gravlunden uten grunn. Har du hørt dampryktene?'],
        ['n', 'De er sanne, alle sammen. Rykter som ingen tror på, fordamper – og dampen samler seg her og blir til lysdrakter.'],
        ['n', 'Usynlige menn i lysende drakter. De vandrer mellom gravene og hvisker ting som nesten er sanne.'],
        ['o', [['Jeg skal stoppe dem.', () => { q.stage = 1; UI.quests(); return chain(id, [['n', 'Modig! Når en lysdrakt løser seg opp, blir det igjen en dampessens. Gi meg tre, så kan jeg veve noe fint av dem.'], ['n', 'Men pass deg: de er nivå 38 og angriper alle som kommer for nær. Ta med mat.']]); }], ['Jeg tror ikke på rykter.', null]]],
      ];
      else if (q.stage === 1) {
        if (invCount('dampessens') >= 3) steps = [
          ['m', 'Jeg har tre dampessenser.'],
          ['n', 'Hør hvordan de hvisker … Gi dem hit. Jeg vever dem til en kappe – et rykte du kan ha på deg.'],
          ['f', () => { invRemove('dampessens', 3); completeQuest('damp', giveRewards([{ item: 'dampkappe', n: 1 }, { item: 'mynter', n: 500 }, { xp: 'defence', n: 2500 }, { xp: 'prayer', n: 1000 }])); }],
        ];
        else steps = [['n', `Du har ${invCount('dampessens')} av 3 dampessenser. Lysdraktene vandrer mellom gravene rett sør for meg.`]];
      } else steps = [['n', 'Dampkappa kler deg. Folk vil snakke om deg – og nå vet du hva det kan føre til.']];
      break;
    }
    case 'vera': {
      const q = qs('oye');
      const L = invCount('linse'), J = invCount('jernbarre');
      if (q.stage === 0) steps = [
        ['n', 'Velkommen til Bevissthetsmuseet! Se deg gjerne om, men ikke stirr for lenge på alteret.'],
        ['n', 'Vår viktigste montre står tom. Den skulle romme Det tredje øyet – et smykke som lar deg se det andre bare drømmer om.'],
        ['n', 'Periskopvesenene på Stjernefjellet har linser som ser rett inn i bevisstheten. Tre slike linser og en jernbarre til innfatningen, så kan jeg lage det.'],
        ['o', [['Jeg skaffer linsene.', () => { q.stage = 1; UI.quests(); return chain(id, [['n', 'Fantastisk! Periskopvesenene er nivå 24 og angriper uoppfordret. Jernbarre smelter du av jernmalm i Molekylsmia.']]); }], ['Kanskje senere.', null]]],
      ];
      else if (q.stage === 1) {
        if (L >= 3 && J >= 1) steps = [
          ['m', 'Her er tre periskoplinser og en jernbarre.'],
          ['n', 'Se på dem – de ser tilbake! Et øyeblikk … slik, ja. Det tredje øyet er åpent.'],
          ['n', 'Museet får en kopi. Originalen er din: den passer best rundt halsen til den som skaffet linsene.'],
          ['f', () => { invRemove('linse', 3); invRemove('jernbarre', 1); completeQuest('oye', giveRewards([{ item: 'tredje_oye', n: 1 }, { item: 'mynter', n: 300 }, { xp: 'prayer', n: 1500 }, { xp: 'smithing', n: 500 }])); }],
        ];
        else steps = [['n', `Jeg trenger fortsatt ${Math.max(0, 3 - L)} periskoplinser og ${Math.max(0, 1 - J)} jernbarre.`]];
      } else steps = [['n', 'Kopien av Det tredje øyet trekker mange besøkende. Noen påstår at den blunker.']];
      break;
    }
    case 'floyte':
      steps = [
        ['n', '♪ … Å, en lytter. Hver tone jeg spiller blir til en liten fugl som flyr opp til Hjernen på fjellet.'],
        ['n', 'Fløytefrukttrærne langs elva vokste fra tonene mine. Hogg dem når du har nådd nivå 30, så faller det kanskje ned en frukt. Spis den, og du svever.'],
        ['o', [['Spill en melodi for meg.', () => { UI.sfx('melody'); msg('Fløytemesteren spiller en slingrende melodi. Verden blir litt mer lilla.', 'lore'); }], ['Ha det.', null]]],
      ];
      break;
    case 'sigrun':
      steps = [
        ['n', 'Velkommen til Rom 23. Det som legges her, går aldri tapt.'],
        ['o', [['Åpne banken.', () => UI.openBank()], ['Hvorfor heter det Rom 23?', () => chain(id, [['n', 'Ingen vet. Rommet var her før byen. Kanskje før drømmen.']])], ['Ha det.', null]]],
      ];
      break;
    case 'torvald':
      steps = [
        ['n', 'Velkommen til Tedøs-handelen! Verktøy, te og litt av hvert. Har du tid til en kopp?'],
        ['o', [['La meg se varene.', () => UI.openShop('handel')], ['Ha det.', null]]],
      ];
      break;
    default:
      steps = [['n', CHATTER[rint(0, CHATTER.length - 1)]]];
  }
  chain(id, steps)();
}
