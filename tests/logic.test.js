'use strict';
// Logikktester for Shpongleland. Spillfilene er vanlige nettleserskript med felles globalt
// omfang, så de lastes inn i en egen vm-kontekst med et minimalt nettlesermiljø.
// Kjør med: npm test   (eller: node --test tests/*.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www', 'js');

function makeGame() {
  const store = new Map();
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const ctx = vm.createContext({ console, performance, localStorage });
  const src = ['data.js', 'world.js', 'game.js'].map(f => fs.readFileSync(path.join(JS, f), 'utf8')).join('\n;\n');
  vm.runInContext(src, ctx, { filename: 'spill.js' });
  // verdier fra en annen vm-kontekst har egne prototyper; kopier dem som JSON før sammenligning
  const run = code => { const v = vm.runInContext(code, ctx); return v === undefined || v === null ? v : JSON.parse(JSON.stringify(v)); };
  run('genWorld()');
  return { run, store };
}

const G = makeGame();
const run = G.run;
// ny karakter i en frisk verden
function fresh() { run("startWorld(newState('Testa', { skin: '#e2b08a', hair: '#2b1d14', style: 'short', shirt: '#7a3fbf', pants: '#2e1f4a' }))"); }

test('erfaringstabellen stiger og passer med nivåene', () => {
  const ok = run(`(() => {
    for (let l = 2; l <= MAX_LVL; l++) { if (!(XP_TABLE[l] > XP_TABLE[l - 1])) return 'ikke stigende ved ' + l; if (lvlForXp(XP_TABLE[l]) !== l) return 'feil nivå ved ' + l; if (lvlForXp(XP_TABLE[l] - 1) !== l - 1) return 'feil rett under ' + l; }
    return lvlForXp(1e12) === MAX_LVL ? 'ok' : 'tak';
  })()`);
  assert.equal(ok, 'ok');
});

test('verdenen er lik hver gang den lages', () => {
  const sig = () => run('(() => { let h = 0; for (let i = 0; i < TILES.length; i++) h = (h * 31 + TILES[i] + (OBJ[i] ? OBJ[i].t.length : 0)) >>> 0; return h; })()');
  const a = sig();
  run('genWorld()');
  assert.equal(sig(), a);
});

test('alle personer, vesener og ting man kan bruke, kan nås fra startpunktet', () => {
  const res = run(`(() => {
    const seen = new Uint8Array(MAP_W * MAP_H), q = [idx(SPAWN.x, SPAWN.y)]; seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % MAP_W, y = (c / MAP_W) | 0;
      for (const [dx, dy] of DIRS8) { const nx = x + dx, ny = y + dy; if (!inMap(nx, ny) || !canStep(x, y, dx, dy)) continue; const n = idx(nx, ny); if (!seen[n]) { seen[n] = 1; q.push(n); } }
    }
    const near = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inMap(x + dx, y + dy) && seen[idx(x + dx, y + dy)]) return true; return false; };
    const bad = [];
    // personer bak disker (banken, butikken) nås over disken med lengre rekkevidde
    const reachable = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inMap(x + dx, y + dy) && seen[idx(x + dx, y + dy)]) return true; return false; };
    for (const s of SPAWNS.npcs) if (!reachable(s.x, s.y, s.id && NPCS[s.id].reach || 0)) bad.push(s.id + '@' + s.x + ',' + s.y);
    for (const s of SPAWNS.mons) if (!seen[idx(s.x, s.y)]) bad.push(s.k + '@' + s.x + ',' + s.y);
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const o = OBJ[idx(x, y)];
      if (o && ['tree', 'rock', 'fish', 'booth', 'counter', 'furnace', 'anvil', 'range', 'altar', 'campfire'].includes(o.t) && !near(x, y)) bad.push(o.t + '@' + x + ',' + y);
    }
    return { walkable: walkable(SPAWN.x, SPAWN.y), reach: q.length, bad };
  })()`);
  assert.ok(res.walkable, 'startpunktet må være gåbart');
  assert.ok(res.reach > 3000, 'for lite av kartet kan nås: ' + res.reach);
  assert.deepEqual(res.bad, []);
});

test('alle gjenstander som nevnes i data, finnes', () => {
  const missing = run(`(() => {
    const ids = [];
    for (const m of Object.values(MONSTERS)) for (const d of m.drops) ids.push(['drop ' + m.name, d[0]]);
    for (const sh of Object.values(SHOPS)) for (const id of sh.stock.concat(sh.pays || [])) ids.push(['butikk ' + sh.name, id]);
    for (const t of Object.values(TREES)) { ids.push(['tre', t.log]); if (t.bonus) ids.push(['tre', t.bonus]); }
    for (const r of Object.values(ROCKS)) ids.push(['stein', r.ore]);
    for (const f of Object.values(FISHSPOTS)) { ids.push(['fiske', f.tool]); if (f.bait) ids.push(['agn', f.bait]); for (const c of f.catches) ids.push(['fangst', c.fish]); }
    for (const [k, c] of Object.entries(COOK)) ids.push(['mat', k], ['mat', c.out], ['mat', c.burnt]);
    for (const r of SMELT) { ids.push(['smelt', r.out]); for (const [n] of r.need) ids.push(['smelt', n]); }
    for (const r of SMITH) ids.push(['smi', r.out], ['smi', r.bar]);
    for (const k of Object.keys(FIRE)) ids.push(['bål', k]);
    return ids.filter(([, id]) => !ITEMS[id]).map(([w, id]) => w + ': ' + id);
  })()`);
  assert.deepEqual(missing, []);
});

test('utstyr bruker kjente plasser og ferdigheter', () => {
  const bad = run(`(() => {
    const slots = Object.keys(newState('x', {}).equip), bad = [];
    for (const it of Object.values(ITEMS)) if (it.equip) {
      if (!slots.includes(it.equip.slot)) bad.push(it.id + ': plass ' + it.equip.slot);
      for (const sk of Object.keys(it.equip.req || {})) if (!SKILL[sk]) bad.push(it.id + ': ferdighet ' + sk);
    }
    for (const n of Object.values(NPCS)) if (n.shop && !SHOPS[n.shop]) bad.push(n.name + ': butikk ' + n.shop);
    return bad;
  })()`);
  assert.deepEqual(bad, []);
});

test('sekken stabler mynter og nekter når den er full', () => {
  fresh();
  const r = run(`(() => {
    S.inv = new Array(28).fill(null);
    invAdd('mynter', 10); invAdd('mynter', 5);
    const coinsSlots = S.inv.filter(s => s && s.id === 'mynter').length;
    for (let i = 0; i < 27; i++) invAdd('ved', 1);
    const full = invFree() === 0, extra = invAdd('ved', 1), moreCoins = invAdd('mynter', 3);
    invRemove('ved', 2);
    return { coins: invCount('mynter'), coinsSlots, full, extra, moreCoins: !!moreCoins, ved: invCount('ved'), free: invFree() };
  })()`);
  assert.equal(r.coinsSlots, 1);
  assert.equal(r.coins, 18);
  assert.ok(r.full);
  assert.ok(!r.extra, 'skal ikke få plass til mer ved');
  assert.ok(r.moreCoins, 'mynter stables selv med full sekk');
  assert.equal(r.ved, 25);
  assert.equal(r.free, 2);
});

test('stifinning finner veien fra torget til banken', () => {
  fresh();
  const r = run(`(() => {
    const booth = [34, 41];
    const p = bfs(P.x, P.y, (x, y) => cheb(x, y, booth[0], booth[1]) === 1);
    if (!p) return null;
    let x = P.x, y = P.y;
    for (const [nx, ny] of p) { if (!canStep(x, y, nx - x, ny - y)) return 'ulovlig steg'; x = nx; y = ny; }
    return cheb(x, y, booth[0], booth[1]);
  })()`);
  assert.equal(r, 1);
});

test('kamp: en rotte dør, og spilleren får erfaring og bein', () => {
  fresh();
  const r = run(`(() => {
    const m = MONS.find(m => m.k === 'rotte');
    P.x = m.x + 1; P.y = m.y; P.trail = [[P.x, P.y]];
    const xp0 = S.xp.attack + S.xp.strength + S.xp.defence;
    startAttack(m);
    let t = 0;
    while (!m.dead && t < 400) { gameTick(); t++; if (!P.action && !m.dead) startAttack(m); }
    return { dead: m.dead, ticks: t, xp: S.xp.attack + S.xp.strength + S.xp.defence - xp0, bones: GITEMS.some(g => g.id === 'bein'), alive: !P.dead };
  })()`);
  assert.ok(r.dead, 'rotta skal dø innen 400 tikk');
  assert.ok(r.xp > 0);
  assert.ok(r.bones, 'rotta skal slippe bein');
  assert.ok(r.alive);
});

test('maks treff øker med styrke og utstyr', () => {
  fresh();
  const r = run(`(() => {
    S.equip.weapon = null; S.xp.strength = 0; const a = maxHit();
    S.xp.strength = XP_TABLE[40]; const b = maxHit();
    S.equip.weapon = 'stal_sverd'; const c = maxHit();
    return [a, b, c];
  })()`);
  assert.ok(r[0] < r[1] && r[1] <= r[2], JSON.stringify(r));
});

test('oppdraget Damprykter: lysdrakter gir dampessens', () => {
  fresh();
  const r = run(`(() => {
    const m = MONS.find(m => m.k === 'draug');
    killMon(m);
    const before = invCount('dampessens');
    qs('damp').stage = 1;
    for (let i = 0; i < 5; i++) killMon(m);
    return { before, after: invCount('dampessens'), journal: questJournal('damp') };
  })()`);
  assert.equal(r.before, 0, 'ingen essens før oppdraget er startet');
  assert.equal(r.after, 3, 'maks tre essenser');
  assert.match(r.journal, /Dagny/);
});

test('oppdragsdagboken har tekst for alle oppdrag og stadier', () => {
  fresh();
  const empty = run(`(() => {
    const bad = [];
    for (const q of QUESTS) for (const st of [0, 1, 2, DONE]) { qs(q.id).stage = st; if (!questJournal(q.id)) bad.push(q.id + ':' + st); }
    return bad;
  })()`);
  assert.deepEqual(empty, []);
});

test('Ola betaler mer for fisk, og oppdragsting kan ikke selges', () => {
  const r = run(`(() => { curShop = 'fiske'; const a = sellPrice('raa_laks'); curShop = 'handel'; const b = sellPrice('raa_laks'); return [a, b, sellPrice('dampessens')]; })()`);
  assert.ok(r[0] > r[1], JSON.stringify(r));
  assert.equal(r[2], 0);
});

test('lagring: rundtur, oppgradering fra versjon 1 og avvisning av ødelagte data', () => {
  fresh();
  const r = run(`(() => {
    S.xp.mining = 1234; invAdd('linse', 2);
    const back = fixState(JSON.parse(JSON.stringify(serialize())));
    const old = JSON.parse(JSON.stringify(serialize()));
    old.v = 1; old.equip = { head: null, weapon: 'tresverd', body: null, shield: null }; old.volMus = undefined;
    const up = fixState(old);
    const future = serialize(); future.v = SAVE_VERSION + 1;
    const junk = serialize(); junk.inv = 'tull';
    const odd = serialize(); odd.inv[0] = { id: 'finnes_ikke', n: 1 }; odd.bank = { finnes_ikke: 3, ved: -2, eik: 4 };
    const fixed = fixState(odd);
    return {
      same: back.xp.mining === 1234 && back.inv.some(s => s && s.id === 'linse' && s.n === 1),
      up: [up.v, 'cape' in up.equip, 'neck' in up.equip, up.volMus],
      future: fixState(future), junk: fixState(junk), nil: fixState(null),
      fixedInv: fixed.inv[0], fixedBank: fixed.bank,
    };
  })()`);
  assert.ok(r.same);
  assert.deepEqual(r.up, [2, true, true, 0.6]);
  assert.equal(r.future, null);
  assert.equal(r.junk, null);
  assert.equal(r.nil, null);
  assert.equal(r.fixedInv, null);
  assert.deepEqual(r.fixedBank, { eik: 4 });
});

test('lagring: reservekopien brukes hvis hovedlagringen er ødelagt', () => {
  fresh();
  run('save()');
  assert.ok(G.store.get('shpongleland.save.bak'), 'reservekopi skal finnes etter første lagring');
  G.store.set('shpongleland.save.v1', '{ødelagt');
  const name = run('(() => { const s = loadSaved(); return s && s.name; })()');
  assert.equal(name, 'Testa');
  run('wipeSave()');
  assert.equal(run('loadSaved()'), null);
});

test('banken: sett inn alt og utstyret', () => {
  fresh();
  const r = run(`(() => {
    S.bank = {}; S.equip.weapon = 'tresverd'; S.equip.cape = 'spiralkappe';
    const worn = bankDepositWorn();
    bankDepositAll();
    return { worn, equipEmpty: Object.values(S.equip).every(v => !v), invEmpty: S.inv.every(s => !s), bank: S.bank.tresverd + S.bank.spiralkappe, coins: S.bank.mynter };
  })()`);
  assert.equal(r.worn, 2);
  assert.ok(r.equipEmpty && r.invEmpty);
  assert.equal(r.bank, 2);
  assert.equal(r.coins, 25);
});
