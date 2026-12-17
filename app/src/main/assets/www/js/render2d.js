'use strict';
/* Shpongleland – klassisk 2D-visning (ovenfra): brukes når WebGL mangler eller når spilleren velger «Klassisk 2D». */

const PARTS = [];
const ORBS = [0, 1, 2, 3, 4].map(i => ({ x: Math.random(), y: Math.random(), r: 0.25 + Math.random() * 0.25, s: 0.3 + i * 0.13, c: ['#ff5fa2', '#6be4ff', '#c77dff', '#ffd23f', '#2ec4b6'][i] }));
let atm = null, atmAt = 0;
function atmosphere(t) {
  const w = Math.ceil(VW / 6), h = Math.ceil(VH / 6);
  if (!atm || atm.width !== w || atm.height !== h) { atm = document.createElement('canvas'); atm.width = w; atm.height = h; atmAt = 0; }
  if (t < atmAt) return atm;
  atmAt = t + 120;
  const g = atm.getContext('2d'), ts = t / 1000;
  g.clearRect(0, 0, w, h);
  for (const o of ORBS) {
    const x = ((o.x + Math.sin(ts * o.s * 0.1 + o.r * 9) * 0.3) % 1 + 1) % 1 * w, y = ((o.y + Math.cos(ts * o.s * 0.08 + o.r * 5) * 0.3) % 1 + 1) % 1 * h;
    glow(g, x, y, Math.max(w, h) * o.r, o.c, 0.07);
  }
  g.drawImage(getVignette(), 0, 0, w, h);
  return atm;
}
const toSX = x => x * Z + ox, toSY = y => y * Z + oy;

/* ---------- partikler ---------- */
function ambient2d(x0, y0, x1, y1, dt) {
  // sporer over skog, gnister over bål
  let n = dt * 7;
  while (n > 0 && PARTS.length < 160) {
    if (Math.random() > n) break;
    n--;
    const x = x0 + Math.random() * (x1 - x0), y = y0 + Math.random() * (y1 - y0), tt = getT(Math.floor(x), Math.floor(y));
    if (tt === T.FOREST || tt === T.SWAMP || Math.random() < 0.15)
      PARTS.push({ x, y, vx: (Math.random() - 0.5) * 0.15, vy: -0.12 - Math.random() * 0.2, l: 4, m: 4, c: SPORE_C[Math.floor(Math.random() * 5)], r: 0.04 + Math.random() * 0.05, g: 0, w: Math.random() * TAU });
  }
  for (const f of FIRES) if (Math.random() < dt * 4 && PARTS.length < 200) PARTS.push({ x: f.x + 0.4 + Math.random() * 0.2, y: f.y + 0.4, vx: (Math.random() - 0.5) * 0.3, vy: -0.8, l: 1, m: 1, c: '#ff8a3d', r: 0.04, g: 0 });
}
function stepParts(dt) {
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const p = PARTS[i];
    p.l -= dt;
    if (p.l <= 0) { PARTS.splice(i, 1); continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.w !== undefined) { p.w += dt * 2; p.x += Math.sin(p.w) * dt * 0.15; }
  }
}

/* ---------- tegning ---------- */
const FLAT = { crop: 1, reed: 1, shroom: 1 };
function render2d(t, dt) {
  const g = gx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const tsec = t / 1000;
  // kamera
  let tx, ty;
  if (mode === 'play') { const r = rpos(P, t); tx = r.x + 0.5; ty = r.y + 0.5; }
  else { tx = 44 + Math.sin(tsec / 22) * 9; ty = 46 + Math.sin(tsec / 31) * 6; }
  camX = tx; camY = ty;
  const targetOff = mode === 'play' ? viewTarget() : 0;
  viewOff += (targetOff - viewOff) * Math.min(1, dt * 6);
  ox = Math.round((VW / 2 + viewOff - camX * Z) * DPR) / DPR;
  oy = Math.round((VH * 0.54 - camY * Z) * DPR) / DPR;
  const x0 = Math.floor(-ox / Z) - 1, x1 = Math.ceil((VW - ox) / Z) + 1, y0 = Math.floor(-oy / Z) - 2, y1 = Math.ceil((VH - oy) / Z) + 3;

  g.fillStyle = '#21184a'; g.fillRect(0, 0, VW, VH);
  // bakke
  chunkBudget = Math.max(chunkBudget, 2);
  const cs = CH * Z;
  for (let cy = Math.max(0, Math.floor(y0 / CH)); cy <= Math.min(Math.ceil(MAP_H / CH) - 1, Math.floor(y1 / CH)); cy++)
    for (let cx = Math.max(0, Math.floor(x0 / CH)); cx <= Math.min(Math.ceil(MAP_W / CH) - 1, Math.floor(x1 / CH)); cx++) {
      const c = getChunk(cx, cy), sx = cx * cs + ox, sy = cy * cs + oy;
      if (c) g.drawImage(c, sx, sy, cs + 0.6, cs + 0.6);
      else { const rgb = TILE_RGB[getT(cx * CH + 4, cy * CH + 4)]; g.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; g.fillRect(sx, sy, cs + 0.6, cs + 0.6); }
    }
  chunkBudget = 0;
  // vannglitter, fiskeplasser og ting på bakken
  for (let y = Math.max(0, y0); y <= Math.min(MAP_H - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(MAP_W - 1, x1); x++) {
      const tt = TILES[y * MAP_W + x];
      if (tt === T.WATER || tt === T.DEEP) {
        const h = hash2(x * 3 + 1, y * 7 + 2);
        if (h < 0.22) {
          const p = (tsec * 0.35 + h * 9) % 1, a = Math.sin(p * Math.PI) * 0.55;
          const sx = toSX(x + 0.2 + h * 2.5 % 0.6), sy = toSY(y + 0.3 + (h * 7) % 0.5);
          g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + Z * 0.12, sy - Z * 0.06 * (1 + p), sx + Z * 0.26, sy);
          g.lineWidth = Math.max(1, Z * 0.035); g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke();
        }
      }
      const o = OBJ[y * MAP_W + x];
      if (o && o.t === 'fish') drawFishSpot(g, x, y, toSX(x), toSY(y), Z, tsec);
    }
  for (const gi of GITEMS) {
    if (gi.x < x0 || gi.x > x1 || gi.y < y0 || gi.y > y1) continue;
    const same = GITEMS.filter(o => o.x === gi.x && o.y === gi.y), k = same.indexOf(gi);
    if (k > 3) continue;
    const s = Z * 0.56, sx = toSX(gi.x) + Z * 0.22 + (k % 2) * Z * 0.12, sy = toSY(gi.y) + Z * 0.24 + (k >> 1) * Z * 0.1;
    ell(g, sx + s / 2, sy + s * 0.85, s * 0.34, s * 0.1, 'rgba(30,0,50,.25)');
    g.drawImage(iconCanvas(gi.id), sx, sy, s, s);
    if ((tsec * 0.7 + gi.x * 0.31) % 3 < 0.25) glow(g, sx + s * 0.7, sy + s * 0.25, s * 0.4, '#ffffff', 0.7);
  }
  // mål og flagg
  if (mode === 'play') {
    if (P.path.length && !P.action) {
      const [fx, fy] = P.path[P.path.length - 1], sx = toSX(fx) + Z * 0.5, sy = toSY(fy) + Z * 0.8;
      ln(g, sx, sy, sx, sy - Z * 0.55, Math.max(1.5, Z * 0.04), '#3a1a4a');
      poly(g, [sx, sy - Z * 0.55, sx + Z * 0.32, sy - Z * 0.44, sx, sy - Z * 0.32], '#ff6b3d');
    }
    if (tapMark && t - tapMark.t < 500) {
      const k = (t - tapMark.t) / 500, sx = toSX(tapMark.x) + Z / 2, sy = toSY(tapMark.y) + Z / 2, r = Z * (0.28 - k * 0.12);
      g.globalAlpha = 1 - k;
      ln(g, sx - r, sy - r, sx + r, sy + r, Z * 0.08, tapMark.red ? '#ff3d5a' : '#ffd23f');
      ln(g, sx + r, sy - r, sx - r, sy + r, Z * 0.08, tapMark.red ? '#ff3d5a' : '#ffd23f');
      g.globalAlpha = 1;
    }
  }
  // sorterte ting: objekter, klipper og vesener
  const D = [];
  for (let y = Math.max(0, y0); y <= Math.min(MAP_H - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(MAP_W - 1, x1); x++) {
      const i = y * MAP_W + x, o = OBJ[i];
      if (o && o.t !== 'fish') D.push({ k: y + (FLAT[o.t] ? 0.2 : 1), o, x, y });
      if (TILES[i] === T.CLIFF) D.push({ k: y + 1, cl: 1, x, y });
    }
  if (mode === 'play' || mode === 'title') {
    for (const e of NPCL) { const r = rpos(e, t); if (r.x >= x0 - 1 && r.x <= x1 && r.y >= y0 && r.y <= y1) D.push({ k: r.y + 1.05, e, r, kind: 'npc' }); }
    for (const m of MONS) {
      if (m.dead && !(m.deathAt && t - m.deathAt < 700)) continue;
      const r = rpos(m, t);
      if (r.x >= x0 - 1 && r.x <= x1 && r.y >= y0 && r.y <= y1) D.push({ k: r.y + 1.05, e: m, r, kind: 'mon' });
    }
  }
  let pr = null;
  if (mode === 'play' && !(P.dead && P.deadT <= 1)) { pr = rpos(P, t); D.push({ k: pr.y + 1.06, e: P, r: pr, kind: 'player' }); }
  D.sort((a, b) => a.k - b.k);
  for (const d of D) {
    if (d.o) {
      const spr = SPR_OK[d.o.t] && !(d.o.t === 'rock' && d.o.k === 'gull') ? objSprite(d.o, d.x, d.y) : null;
      if (!spr) drawObj(g, d.o, d.x, d.y, toSX(d.x), toSY(d.y), Z, tsec);
      else if (d.o.t === 'tree' && !depleted(d.o)) {
        const bx = toSX(d.x) + Z / 2, by = toSY(d.y) + Z * 0.9;
        g.save(); g.translate(bx, by); g.transform(1, 0, Math.sin(tsec * 1.2 + d.x * 0.9 + d.y * 0.6) * 0.035, 1, 0, 0);
        g.drawImage(spr, -Z, -Z * 2.9, Z * 2, Z * 3.2); g.restore();
      } else g.drawImage(spr, toSX(d.x) - Z / 2, toSY(d.y) - Z * 2, Z * 2, Z * 3.2);
    }
    else if (d.cl) drawWallLike(g, d.x, d.y, toSX(d.x), toSY(d.y), Z, 0.7, '#8f7cae', '#5d4a7e', 'cliff');
    else drawEnt(g, d, t);
  }
  // partikler
  if (mode === 'play') ambient2d(x0, y0, x1, y1, dt);
  stepParts(dt);
  for (const p of PARTS) {
    const a = Math.min(1, p.l / p.m * 2, (p.m - p.l) * 3);
    glow(g, toSX(p.x), toSY(p.y), p.r * Z * 2.2, p.c, a * 0.9);
  }
  // overlegg over vesener: tall, livsstolper og prat
  for (const d of D) if (d.e) { const u = Z, cx = toSX(d.r.x) + u / 2, foot = toSY(d.r.y) + u * 0.86, h = entHeight(d) * u; drawOver(g, d, t, cx, foot - h, u, foot - h * 0.5); }
  // psykedeliske lysflekker og vignett i ett lag med lav oppløsning
  g.drawImage(atmosphere(t), 0, 0, VW, VH);
  screenFx(g, t, false);
}
function drawEnt(g, d, t) {
  const e = d.e, r = d.r, tsec = t / 1000;
  let fx = toSX(r.x) + Z / 2, fy = toSY(r.y) + Z * 0.86;
  const st = { face: e.face, walk: r.mv ? r.ph : -1, t: tsec + (e.hx || 0) * 0.37 };
  if (d.kind === 'player') {
    Object.assign(st, playerState(t));
    if (P.dead) g.globalAlpha = 0.5;
    drawHuman(g, fx, fy, Z, playerLook(), st);
    g.globalAlpha = 1;
    const a = P.action;
    if (st.act === 'fish' && st._tip && a) {
      const ex = (toSX(a.x) + Z * 0.5) * DPR, ey = (toSY(a.y) + Z * 0.55) * DPR, [px, py] = st._tip;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo((px + ex) / 2, Math.max(py, ey) + 12 * DPR, ex, ey);
      g.lineWidth = DPR; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
      circ(g, ex, ey + Math.sin(tsec * 4) * 2 * DPR, 3 * DPR, '#ff5fa2');
      g.restore();
    }
    return;
  }
  if (d.kind === 'npc') {
    const nd = e.d;
    st.float = nd.float;
    drawHuman(g, fx, fy, Z, nd.look, st);
    return;
  }
  // vesen
  const md = e.d, sz = md.size || 1;
  let alpha = 1;
  if (e.dead) { alpha = clamp(1 - (t - e.deathAt) / 700, 0, 1); fy += (1 - alpha) * Z * 0.15; }
  if (e.anim === 'atk' && t - e.animT0 < 450 && md.draw !== 'troll') {
    const k = Math.sin((t - e.animT0) / 450 * Math.PI) * Z * 0.16;
    const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[e.face] || [0, 0];
    fx += dir[0] * k; fy += dir[1] * k;
    if (md.draw === 'brain') { st.act = 'atk'; st.actT = (t - e.animT0) / 450; }
  }
  g.globalAlpha = alpha;
  if (md.draw === 'troll') {
    if (e.anim === 'atk' && t - e.animT0 < 600) { st.act = 'atk'; st.actT = (t - e.animT0) / 600; }
    st.wpn = { kind: 'club' };
    const u = Z * 1.22;
    drawHuman(g, fx, fy, u, TROLL, st);
    for (const s of [-1, 1]) {
      const mx = fx + s * u * 0.17, my = fy - u * 0.62 - (r.mv ? Math.abs(Math.sin(r.ph * TAU)) * u * 0.035 : 0);
      fillRR(g, mx - u * 0.025, my - u * 0.06, u * 0.05, u * 0.07, u * 0.02, '#f0e6d0');
      g.beginPath(); g.arc(mx, my - u * 0.05, u * 0.07, Math.PI, 0); g.fillStyle = s < 0 ? '#ff5fa2' : '#c77dff'; g.fill();
      circ(g, mx - u * 0.02, my - u * 0.08, u * 0.012, '#fff');
    }
  } else drawCreature(g, md.draw, fx, fy, Z * sz, st);
  g.globalAlpha = 1;
}
// ferdigtegnede objekter (trær, steiner, møbler) – tegnes én gang per zoomnivå
const SPR_OK = { tree: 1, rock: 1, crate: 1, barrel: 1, table: 1, bench: 1, bush: 1, boulder: 1, pine: 1, grave: 1, tent: 1, hay: 1, scarecrow: 1, sign: 1, booth: 1, counter: 1, fence: 1 };
const sprCache = new Map();
let sprScale = 0;
function objSprite(o, X, Y) {
  const sc = Math.max(8, Math.round(Z * DPR / 4) * 4);
  if (sc !== sprScale) { sprCache.clear(); sprScale = sc; }
  let key = o.t;
  if (o.t === 'tree') key += o.k + (depleted(o) ? 'd' : '') + ((X * 5 + Y * 3) % 3);
  else if (o.t === 'rock') key += o.k + (depleted(o) ? 'd' : '');
  else if (o.t === 'bush') key += X % 3;
  else if (o.t === 'booth') key += X % 2;
  else if (o.t === 'fence') { const f = (x, y) => { const q = getO(x, y); return q && q.t === 'fence' ? 1 : 0; }; key += '' + f(X + 1, Y) + f(X, Y + 1) + f(X - 1, Y) + f(X, Y - 1); }
  let c = sprCache.get(key);
  if (c) return c;
  if (sprCache.size > 120) return null;
  c = document.createElement('canvas'); c.width = sc * 2; c.height = Math.round(sc * 3.2);
  const g = c.getContext('2d');
  if (o.t === 'tree' && !depleted(o)) { g.translate(sc, sc * 2.9); drawObj(g, o, X, Y, -sc / 2, -sc * 0.9, sc, 0); }
  else drawObj(g, o, X, Y, sc / 2, sc * 2, sc, 0);
  sprCache.set(key, c);
  return c;
}

/* ---------- treff-testing ---------- */
const OBJ_H = { tree: 1.05, pine: 1.1, bigshroom: 1.0, deadtree: 0.9, lamp: 0.85, furnace: 0.45, wall: 0.8, scarecrow: 0.6, tent: 0.5, sign: 0.35, well: 0.3, altar: 0.3, grave: 0.3, boulder: 0.15, range: 0.25, booth: 0.1, counter: 0.1 };
function screenToWorld(px, py) { return [(px - ox) / Z, (py - oy) / Z]; }
function pick2d(px, py) {
  const [wx, wy] = screenToWorld(px, py), tx = Math.floor(wx), ty = Math.floor(wy);
  let best = null, bestK = -1e9;
  const t = now();
  const ents = [];
  for (const e of NPCL) ents.push({ e, kind: 'npc' });
  for (const m of MONS) if (!m.dead) ents.push({ e: m, kind: 'mon' });
  for (const d of ents) {
    const r = rpos(d.e, t); d.r = r;
    const sz = d.kind === 'mon' ? d.e.d.size || 1 : 1, h = entHeight(d) + 0.15, w = Math.max(0.42, 0.36 * sz);
    const cx = r.x + 0.5, base = r.y + 0.95;
    if (wx >= cx - w && wx <= cx + w && wy <= base && wy >= base - h) {
      const k = r.y + 1.05 - Math.abs(wx - cx) * 0.01;
      if (k > bestK) { bestK = k; best = { kind: d.kind, e: d.e }; }
    }
  }
  const ent = best;
  for (let yy = ty + 1; yy >= ty; yy--) {
    const o = getO(tx, yy);
    if (!o) continue;
    const h = OBJ_H[o.t] || 0;
    if (wy >= yy - h && wy < yy + 1 && yy + 1 > bestK) { bestK = yy + 1; best = { kind: 'obj', o, x: tx, y: yy }; }
  }
  if (ent && best && best.kind === 'obj' && !objOptions(best.o).length) best = ent;
  const tg = best || { kind: 'tile' };
  tg.x = tg.x === undefined ? tx : tg.x; tg.y = tg.y === undefined ? ty : tg.y;
  if (best && best.kind !== 'obj') { tg.x = tx; tg.y = ty; }
  if (best && best.kind === 'obj') { tg.wx = tx; tg.wy = ty; }
  const items = GITEMS.filter(g => g.x === tx && g.y === ty).reverse();
  if (items.length) tg.items = items;
  return tg;
}
