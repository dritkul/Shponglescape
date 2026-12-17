'use strict';
/* Shpongleland – grensesnitt: tegning av verden, berøring, paneler, dialoger, tittelskjerm og oppstart */

const $ = id => document.getElementById(id);
const cv = $('cv'), gx = cv.getContext('2d', { alpha: false });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.floor(n).toLocaleString('nb-NO');
let VW = 0, VH = 0, DPR = 1, DPR_MAX = 2, Z = 48;
let camX = SPAWN.x + 0.5, camY = SPAWN.y + 0.5, viewOff = 0, ox = 0, oy = 0;
let mode = 'boot', selSlot = null, tapMark = null, mouse = null, hoverText = '';
let lastFrame = 0, slowFrames = 0, hotSave = null;
const PARTS = [];
const ORBS = [0, 1, 2, 3, 4].map(i => ({ x: Math.random(), y: Math.random(), r: 0.25 + Math.random() * 0.25, s: 0.3 + i * 0.13, c: ['#ff5fa2', '#6be4ff', '#c77dff', '#ffd23f', '#2ec4b6'][i] }));

/* ---------- størrelse ---------- */
const defaultZoom = () => clamp(Math.min(VW, VH) / 9, 30, 64);
function resize() {
  VW = innerWidth; VH = innerHeight;
  DPR = Math.min(DPR_MAX, window.devicePixelRatio || 1);
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  if (!S || !S.zoom) Z = defaultZoom();
  vignette = null; atm = null;
}
let vignette = null, atm = null, atmAt = 0;
function getVignette() {
  if (vignette) return vignette;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 60, 128, 128, 182);
  gr.addColorStop(0, 'rgba(24,6,40,0)'); gr.addColorStop(1, 'rgba(24,6,40,.5)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return (vignette = c);
}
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

/* ---------- posisjoner ---------- */
function rpos(e, t) {
  const tr = e.trail, n = tr.length - 1;
  if (n <= 0) return { x: e.x, y: e.y, mv: false, ph: 0 };
  const k = clamp((t - lastTickAt) / TICK_MS, 0, 1), f = k * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const a = tr[i], b = tr[i + 1];
  return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, mv: k < 1, ph: ((tickNo * n + f) * 0.5) % 1 };
}
const toSX = x => x * Z + ox, toSY = y => y * Z + oy;

/* ---------- utseende ---------- */
const TROLL = { skin: '#86b06c', hair: '#3c5a2a', style: 'bald', shirt: '#5a3f7a', pants: '#3a2a3a', beard: '#557a3a' };
function gearVis(id) {
  if (!id) return null;
  const ic = ITEMS[id].icon;
  return { kind: ic.k, c: ic.c || '#c08a58', d: ic.d || '#5a3a2a', glow: ic.glow };
}
function playerState(t) {
  const st = { face: P.face, t: t / 1000, helm: gearVis(S.equip.head), shield: gearVis(S.equip.shield), body: gearVis(S.equip.body), wpn: gearVis(S.equip.weapon) };
  if (st.wpn && !['sword', 'dagger', 'axe', 'pick'].includes(st.wpn.kind)) st.wpn = null;
  const a = P.action;
  if (a && !P.path.length) {
    if (a.type === 'gather') {
      if (a.kind === 'tree') { st.act = 'chop'; st.wpn = gearVis(a.tool.id); st.actT = (t % 1200) / 1200; }
      else if (a.kind === 'rock') { st.act = 'mine'; st.wpn = gearVis(a.tool.id); st.actT = (t % 1200) / 1200; }
      else { st.act = 'fish'; st.wpn = { kind: 'rod' }; }
    } else if (a.type === 'craft') {
      if (a.kind === 'smith') { st.act = 'smith'; st.wpn = { kind: 'hammer' }; st.actT = (t % 1200) / 1200; } else st.act = 'cook';
    } else if (a.type === 'light') st.act = 'cook';
  }
  if (P.anim === 'atk' && t - P.animT0 < 600) { st.act = 'atk'; st.actT = (t - P.animT0) / 600; }
  if (P.levUntil > t) st.float = true;
  return st;
}

/* ---------- partikler ---------- */
function puff(x, y, n, cols, sp = 1.6, life = 1.2, up = 0) {
  for (let i = 0; i < n && PARTS.length < 220; i++) {
    const a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.7);
    PARTS.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, l: life * (0.6 + Math.random() * 0.4), m: life, c: cols[i % cols.length], r: 0.06 + Math.random() * 0.08, g: up ? 0 : 1.5 });
  }
}
const SPORE_C = ['#9dff6a', '#c77dff', '#6be4ff', '#ffd23f', '#ff5fa2'];
function ambient(x0, y0, x1, y1, dt) {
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
function render(t, dt) {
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
  if (mode === 'play') ambient(x0, y0, x1, y1, dt);
  stepParts(dt);
  for (const p of PARTS) {
    const a = Math.min(1, p.l / p.m * 2, (p.m - p.l) * 3);
    glow(g, toSX(p.x), toSY(p.y), p.r * Z * 2.2, p.c, a * 0.9);
  }
  // overlegg over vesener: tall, livsstolper og prat
  for (const d of D) if (d.e) drawOver(g, d, t);
  // psykedeliske lysflekker og vignett i ett lag med lav oppløsning
  g.drawImage(atmosphere(t), 0, 0, VW, VH);
  if (mode === 'play' && P.dead) { g.fillStyle = `rgba(255,250,255,${clamp(1 - (P.deadT - 1) / 4, 0, 0.9)})`; g.fillRect(0, 0, VW, VH); }
  if (hoverText && mode === 'play' && mouse) {
    g.font = '800 15px Nunito, sans-serif'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(20,5,30,.85)';
    g.strokeText(hoverText, 14, 84); g.fillStyle = '#fff3e0'; g.fillText(hoverText, 14, 84);
  }
}
function viewTarget() {
  if (VW < VH) return panelOpen ? -($('panel').offsetWidth + 8) / 2 : 0;
  const side = 140 + (panelOpen ? $('panel').offsetWidth + 8 : 0);
  return -side / 2 + 20;
}
function drawEnt(g, d, t) {
  const e = d.e, r = d.r, tsec = t / 1000;
  let fx = toSX(r.x) + Z / 2, fy = toSY(r.y) + Z * 0.86;
  const st = { face: e.face, walk: r.mv ? r.ph : -1, t: tsec + (e.hx || 0) * 0.37 };
  if (d.kind === 'player') {
    Object.assign(st, playerState(t));
    if (P.dead) g.globalAlpha = 0.5;
    drawHuman(g, fx, fy, Z, S.look, st);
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
const MON_H = { rat: 0.45, hen: 0.55, boar: 0.6, eye: 1.05, suit: 1.0, brain: 0.95, troll: 1.15 };
function entHeight(d) {
  if (d.kind === 'mon') return (MON_H[d.e.d.draw] || 0.9) * (d.e.d.size || 1);
  return d.e.d && d.e.d.float || (d.kind === 'player' && P.levUntil > now()) ? 1.15 : 0.95;
}
function drawOver(g, d, t) {
  const e = d.e, r = d.r, cx = toSX(r.x) + Z / 2, top = toSY(r.y) + Z * 0.86 - entHeight(d) * Z;
  // oppdragsmerke
  if (d.kind === 'npc') {
    const mk = questMark(e.id);
    if (mk) {
      const b = Math.sin(t / 220) * Z * 0.05, y = top - Z * 0.22 + b;
      g.font = `bold ${Math.round(Z * 0.42)}px Shrikhand, Georgia, serif`; g.textAlign = 'center';
      g.lineWidth = 4; g.strokeStyle = '#3a1046'; g.strokeText(mk, cx, y); g.fillStyle = mk === '?' ? '#7dffe0' : '#ffd23f'; g.fillText(mk, cx, y);
    }
  }
  let y = top - Z * 0.08;
  if (t < e.hpUntil && !(d.kind === 'mon' && e.dead)) {
    const w = Z * 0.7, h = Math.max(4, Z * 0.09), f = d.kind === 'player' ? S.hp / maxHp() : e.hp / e.d.hp;
    g.fillStyle = '#e0245e'; g.fillRect(cx - w / 2, y - h, w, h);
    g.fillStyle = '#4fdc7a'; g.fillRect(cx - w / 2, y - h, w * clamp(f, 0, 1), h);
    y -= h + 4;
  }
  if (e.say && t < e.say.until) {
    g.font = `800 ${Math.round(clamp(Z * 0.3, 13, 17))}px Nunito, sans-serif`; g.textAlign = 'center';
    const hw = g.measureText(e.say.text).width / 2 + 6, tx = clamp(cx, hw, Math.max(hw, VW - hw));
    g.lineWidth = 3.5; g.strokeStyle = 'rgba(20,5,30,.9)'; g.strokeText(e.say.text, tx, y - 2); g.fillStyle = '#ffe066'; g.fillText(e.say.text, tx, y - 2);
  }
  // treff
  const sp = e.splats;
  for (let i = sp.length - 1; i >= 0; i--) if (t - sp[i].t > 1100) sp.splice(i, 1);
  sp.slice(-4).forEach((s, i) => {
    const k = (t - s.t) / 1100, R = Z * 0.2, sx = cx + [0, -R * 1.4, R * 1.4, 0][i], sy = toSY(r.y) + Z * 0.86 - entHeight(d) * Z * 0.5 + [0, R * 0.6, R * 0.6, -R * 1.4][i] - k * Z * 0.1;
    g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
    const col = s.v ? '#e0245e' : '#3b6fd0';
    g.beginPath();
    for (let j = 0; j < 16; j++) { const a = j / 16 * TAU, rr2 = j % 2 ? R : R * 1.18; g.lineTo(sx + Math.cos(a) * rr2, sy + Math.sin(a) * rr2); }
    g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2a0a20'; g.stroke();
    g.font = `900 ${Math.round(R * 1.15)}px Nunito, sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff';
    g.fillText(String(s.v), sx, sy + R * 0.4);
    g.globalAlpha = 1;
  });
}
function questMark(id) {
  if (mode !== 'play') return '';
  const st = k => qs(k).stage;
  switch (id) {
    case 'eldrid': return !S.tut ? '!' : st('jotun') === 2 ? '?' : '';
    case 'kari': return st('rotter') === 0 ? '!' : st('rotter') === 2 ? '?' : '';
    case 'haldor': return st('smed') === 0 ? '!' : st('smed') === 1 && invCount('bronse_dolk') ? '?' : '';
    case 'ola': return st('fest') === 0 ? '!' : st('fest') === 1 && invCount('reke') >= 5 && invCount('sild') >= 3 ? '?' : '';
  }
  return '';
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
const _iconCv = {};
function iconCanvas(id) {
  if (_iconCv[id]) return _iconCv[id];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  drawIcon(c.getContext('2d'), ITEMS[id].icon, 64);
  return (_iconCv[id] = c);
}

/* ---------- minikart ---------- */
const MS = 4, mm = $('mm'), mg = mm.getContext('2d');
let mmBase = null;
function buildMinimap() {
  const c = document.createElement('canvas'); c.width = MAP_W * MS; c.height = MAP_H * MS;
  const g = c.getContext('2d');
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const t = getT(x, y), rgb = TILE_RGB[t], o = getO(x, y);
    const k = t === T.WATER || t === T.DEEP ? 1 : 1.08;
    g.fillStyle = `rgb(${Math.min(255, rgb[0] * k) | 0},${Math.min(255, rgb[1] * k) | 0},${Math.min(255, rgb[2] * k) | 0})`;
    g.fillRect(x * MS, y * MS, MS, MS);
    if (!o) continue;
    if (o.t === 'tree') { circ(g, x * MS + 2, y * MS + 2, 2.2, TREE_STYLE[o.k].d); }
    else if (o.t === 'pine' || o.t === 'bigshroom' || o.t === 'deadtree') circ(g, x * MS + 2, y * MS + 2, 1.8, 'rgba(30,20,60,.55)');
    else if (o.t === 'wall') { g.fillStyle = '#f0e8ff'; g.fillRect(x * MS, y * MS, MS, MS); }
    else if (o.t === 'fence') { g.fillStyle = '#a8703a'; g.fillRect(x * MS + 1, y * MS + 1, 2, 2); }
    else if (o.t === 'rock') { g.fillStyle = ROCKS[o.k].c; g.fillRect(x * MS + 1, y * MS + 1, 2, 2); }
  }
  mmBase = c;
}
function drawMinimap(t) {
  const W = mm.width, g = mg;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#1a0f2e'; g.fillRect(0, 0, W, W);
  const cx = camX, cy = camY;
  const ox2 = W / 2 - cx * MS, oy2 = W / 2 - cy * MS;
  g.drawImage(mmBase, Math.round(ox2), Math.round(oy2));
  const dot = (x, y, c, r = 2.6) => { const sx = ox2 + (x + 0.5) * MS, sy = oy2 + (y + 0.5) * MS; if (sx < -4 || sy < -4 || sx > W + 4 || sy > W + 4) return; g.fillStyle = c; g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fill(); };
  for (const gi of GITEMS) dot(gi.x, gi.y, '#ff3d5a', 2);
  for (const m of MONS) if (!m.dead) dot(m.x, m.y, '#ffd23f');
  for (const n of NPCL) { const mk = questMark(n.id); dot(n.x, n.y, mk ? '#7dffe0' : '#ffffff', mk ? 3.4 : 2.6); }
  if (mode === 'play') {
    if (P.path.length) { const [fx, fy] = P.path[P.path.length - 1]; dot(fx, fy, '#ff6b3d', 3); }
    g.fillStyle = '#fff'; g.fillRect(W / 2 - 3, W / 2 - 3, 6, 6);
  }
}

/* ---------- valg ---------- */
const OBJ_H = { tree: 1.05, pine: 1.1, bigshroom: 1.0, deadtree: 0.9, lamp: 0.85, furnace: 0.45, wall: 0.8, scarecrow: 0.6, tent: 0.5, sign: 0.35, well: 0.3, altar: 0.3, grave: 0.3, boulder: 0.15, range: 0.25, booth: 0.1, counter: 0.1 };
function screenToWorld(px, py) { return [(px - ox) / Z, (py - oy) / Z]; }
function pick(px, py) {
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
  for (let yy = ty + 1; yy >= ty; yy--) {
    const o = getO(tx, yy);
    if (!o) continue;
    const h = OBJ_H[o.t] || 0;
    if (wy >= yy - h && wy < yy + 1 && yy + 1 > bestK) { bestK = yy + 1; best = { kind: 'obj', o, x: tx, y: yy }; }
  }
  const tg = best || { kind: 'tile' };
  tg.x = tg.x === undefined ? tx : tg.x; tg.y = tg.y === undefined ? ty : tg.y;
  if (best && best.kind !== 'obj') { tg.x = tx; tg.y = ty; }
  if (best && best.kind === 'obj') { tg.wx = tx; tg.wy = ty; }
  const items = GITEMS.filter(g => g.x === tx && g.y === ty).reverse();
  if (items.length) tg.items = items;
  return tg;
}
function walkTile(tg) { return tg.kind === 'obj' ? [tg.wx, tg.wy] : [tg.x, tg.y]; }
function optionsAt(tg) {
  const L = optionsFor(tg, selSlot);
  for (const o of L) if (o.walk) { const [x, y] = walkTile(tg); o.fn = () => walkTo(x, y); }
  return L;
}
function doOption(o, tg) {
  if (o.cancelSel) { setSel(null); return; }
  const markTile = o.walk || tg.kind === 'tile' ? walkTile(tg) : tg.kind === 'obj' ? [tg.x, tg.y] : tg.e ? [tg.e.x, tg.e.y] : walkTile(tg);
  tapMark = { x: markTile[0], y: markTile[1], t: now(), red: !o.walk && o.cls !== 'walk' };
  if (selSlot !== null) setSel(null);
  closeDialog();
  o.fn();
  if (o.cls === 'mon' && o.verb === 'Angrep') sfx('click');
}
function worldTap(px, py) {
  if (mode !== 'play' || P.dead) return;
  const tg = pick(px, py), L = optionsAt(tg);
  if (L.length) doOption(L[0], tg);
}
function worldMenu(px, py) {
  if (mode !== 'play' || P.dead) return;
  const tg = pick(px, py), L = optionsAt(tg);
  openMenu(px, py, L.map(o => ({ verb: o.verb, noun: o.noun, cls: o.cls, fn: () => doOption(o, tg) })));
}
function updateHover() {
  if (!mouse || mode !== 'play') { hoverText = ''; return; }
  const tg = pick(mouse.x, mouse.y), L = optionsAt(tg);
  if (!L.length) { hoverText = ''; return; }
  const n = L.length - 1;
  hoverText = `${L[0].verb}${L[0].noun ? ' ' + L[0].noun : ''}${n > 0 ? ` / ${n} valg til` : ''}`;
}

/* ---------- berøring på kartet ---------- */
const ptrs = new Map();
let press = null, pinch = null, swallow = false;
cv.addEventListener('pointerdown', e => {
  if (ctxOpen()) { closeMenu(); swallow = true; return; }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* syntetisk peker */ }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: Z };
    if (press) { clearTimeout(press.timer); press = null; }
    return;
  }
  if (e.button === 2) return;
  const p = { x: e.clientX, y: e.clientY, fired: false };
  p.timer = setTimeout(() => { p.fired = true; vibrate(); worldMenu(p.x, p.y); }, 420);
  press = p;
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; }
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(20, pinch.d));
    return;
  }
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) { clearTimeout(press.timer); press = null; }
});
function ptrEnd(e, cancel) {
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (swallow) { swallow = false; press = null; return; }
  if (!press) return;
  clearTimeout(press.timer);
  if (!cancel && !press.fired && e.button !== 2) { worldTap(press.x, press.y); updateHover(); }
  press = null;
}
cv.addEventListener('pointerup', e => ptrEnd(e, false));
cv.addEventListener('pointercancel', e => ptrEnd(e, true));
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { mouse = null; hoverText = ''; } });
cv.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (press && press.fired) return;
  if (press) { clearTimeout(press.timer); press = null; }
  worldMenu(e.clientX, e.clientY);
});
cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(Z * (e.deltaY < 0 ? 1.1 : 0.91)); }, { passive: false });
function setZoom(z) { Z = clamp(z, 26, 84); if (S) S.zoom = Z; }
function vibrate() { try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* */ } }
$('zin').onclick = () => setZoom(Z * 1.15);
$('zout').onclick = () => setZoom(Z / 1.15);
mm.addEventListener('pointerdown', e => {
  if (mode !== 'play' || P.dead) return;
  const r = mm.getBoundingClientRect(), k = mm.width / r.width;
  const px = (e.clientX - r.left) * k - mm.width / 2, py = (e.clientY - r.top) * k - mm.height / 2;
  if (px * px + py * py > (mm.width / 2) ** 2) return;
  const x = Math.floor(camX + px / MS), y = Math.floor(camY + py / MS);
  if (!inMap(x, y)) return;
  closeDialog(); setSel(null);
  const end = walkTo(x, y);
  if (end) tapMark = { x: end[0], y: end[1], t: now(), red: false };
});

/* ---------- trykk på grensesnitt (trykk og hold) ---------- */
function bindPress(el, sel, tap, long) {
  let p = null;
  el.addEventListener('pointerdown', e => {
    if (e.button === 2) return;
    const tg = e.target.closest(sel);
    if (!tg || !el.contains(tg)) return;
    p = { x: e.clientX, y: e.clientY, tg, fired: false };
    const cur = p;
    if (long) cur.timer = setTimeout(() => { cur.fired = true; vibrate(); long(cur.tg, cur.x, cur.y); }, 420);
  });
  el.addEventListener('pointermove', e => { if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) { clearTimeout(p.timer); p = null; } });
  el.addEventListener('pointerup', e => { if (!p) return; clearTimeout(p.timer); const q = p; p = null; if (!q.fired && e.button !== 2) tap(q.tg); });
  el.addEventListener('pointercancel', () => { if (p) clearTimeout(p.timer); p = null; });
  el.addEventListener('click', e => { if (e.detail !== 0) return; const tg = e.target.closest(sel); if (tg && el.contains(tg)) tap(tg); });
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (p && p.fired) return;
    const tg = e.target.closest(sel);
    if (p) { clearTimeout(p.timer); p = null; }
    if (tg && el.contains(tg) && long) long(tg, e.clientX, e.clientY);
  });
}

/* ---------- kontekstmeny ---------- */
const ctxEl = $('ctx');
let ctxAt = 0, ctxList = [];
const ctxOpen = () => !ctxEl.classList.contains('hidden');
function openMenu(x, y, list, title = 'Velg') {
  if (!list.length) return;
  ctxList = list.concat([{ verb: 'Avbryt', noun: '', cls: 'walk', fn: noop }]);
  ctxEl.innerHTML = `<div class="t">${esc(title)}</div>` + ctxList.map((o, i) => `<button role="menuitem" data-i="${i}">${esc(o.verb)}${o.noun ? ` <span class="n c-${o.cls}">${esc(o.noun)}</span>` : ''}</button>`).join('');
  ctxEl.classList.remove('hidden');
  const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
  ctxEl.style.left = clamp(x - w / 2, 4, VW - w - 4) + 'px';
  ctxEl.style.top = clamp(y - 18, 4, VH - h - 4) + 'px';
  ctxAt = now();
}
function closeMenu() { ctxEl.classList.add('hidden'); ctxList = []; }
ctxEl.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || now() - ctxAt < 220) return;
  const o = ctxList[+b.dataset.i];
  closeMenu();
  if (o) o.fn();
});
document.addEventListener('pointerdown', e => { if (ctxOpen() && !ctxEl.contains(e.target) && e.target !== cv) { closeMenu(); } }, true);

/* ---------- sekk ---------- */
const invEl = $('invgrid');
invEl.innerHTML = Array.from({ length: 28 }, (_, i) => `<button class="slot" data-i="${i}" aria-label="Tom plass"></button>`).join('');
const invSlots = [...invEl.children];
function qtyHtml(n, stack) {
  if (!stack && n <= 1) return '';
  if (n >= 1e7) return `<span class="q m">${Math.floor(n / 1e6)}M</span>`;
  if (n >= 1e5) return `<span class="q k">${Math.floor(n / 1e3)}K</span>`;
  return `<span class="q">${n}</span>`;
}
function slotHtml(id, n, extra = '') { return `<img src="${itemIcon(id)}" alt="">${qtyHtml(n, ITEMS[id].stack)}${extra}`; }
function renderInv() {
  if (!S) return;
  S.inv.forEach((s, i) => {
    const el = invSlots[i], key = s ? s.id + ':' + s.n : '';
    if (el.dataset.k !== key) {
      el.dataset.k = key;
      el.innerHTML = s ? slotHtml(s.id, s.n) : '';
      el.setAttribute('aria-label', s ? ITEMS[s.id].name + (s.n > 1 ? ' ' + s.n : '') : 'Tom plass');
    }
    el.classList.toggle('sel', selSlot === i);
  });
}
function setSel(i) {
  selSlot = i;
  renderInv();
  if (i !== null && S.inv[i]) msg(`Velg hva du vil bruke ${ITEMS[S.inv[i].id].name.toLowerCase()} på.`, 'dim');
}
bindPress(invEl, '.slot', el => {
  const i = +el.dataset.i, s = S.inv[i];
  closeMenu();
  if (selSlot !== null) {
    if (selSlot === i || !s) { setSel(null); return; }
    const a = selSlot; setSel(null); useOnInv(a, i); return;
  }
  if (!s) return;
  const L = invOptions(i);
  if (!L.length) return;
  runInvOpt(L[0], i);
}, (el, x, y) => {
  const i = +el.dataset.i, s = S.inv[i];
  if (!s) return;
  openMenu(x, y, invOptions(i).map(o => ({ verb: o.verb, noun: ITEMS[s.id].name, cls: 'inv', fn: () => runInvOpt(o, i) })), ITEMS[s.id].name);
});
function runInvOpt(o, i) {
  if (o.fn === 'select') { setSel(i); return; }
  o.fn();
  renderInv();
}

/* ---------- ferdigheter ---------- */
let skSel = null;
const SK_HINT = {
  attack: 'Gir høyere treffsikkerhet og lar deg bruke bedre våpen. Trenes med kampstilen Nøyaktig.',
  strength: 'Gir høyere maksimalt treff. Trenes med kampstilen Aggressiv.',
  defence: 'Gjør at du blir truffet sjeldnere og lar deg bruke bedre rustning. Trenes med kampstilen Defensiv.',
  hitpoints: 'Hvor mye skade du tåler. Øker litt hver gang du gjør skade.',
  prayer: 'Bevissthet utvides når du begraver bein eller ofrer dem på alteret i Bevissthetsmuseet.',
  woodcutting: 'Hogg trær med en øks. Fraktaltrær på nivå 15, fløytefrukttrær på 30 og evighetstrær på 50.',
  firemaking: 'Bruk fyrstål på ved for å tenne bål. Høyere nivå lar deg brenne sjeldnere ved.',
  fishing: 'Garn ved brygga, agnfiske i havet og fluefiske i elva fra nivå 20.',
  cooking: 'Stek rå mat på bål eller komfyren i kjøkkenet. Høyere nivå gir mindre brent mat.',
  mining: 'Hakk malm i Molekylgruvene: kobber og tinn, jern på 15, kull på 30 og gull på 40.',
  smithing: 'Smelt malm til barrer i smelteovnen og smi utstyr på ambolten. Du trenger en hammer.',
};
function renderSkills() {
  if (!S) return;
  $('sklist').innerHTML = SKILLS.map(s => `<button class="skb" data-s="${s.id}" aria-pressed="${skSel === s.id}" aria-label="${s.name} nivå ${lvl(s.id)}"><img src="${skillIcon(s.id)}" alt=""><span>${lvl(s.id)}</span></button>`).join('') +
    `<div class="skb" style="grid-column:span 1"><small style="font-size:12px;color:var(--dim)">Totalt</small><span>${totalLevel()}</span></div>`;
  const s = SKILL[skSel];
  if (!s) { $('skinfo').innerHTML = 'Trykk på en ferdighet for detaljer.'; return; }
  const L = lvl(s.id), xp = S.xp[s.id], a = XP_TABLE[L], b = XP_TABLE[L + 1] || a, f = L >= MAX_LVL ? 1 : (xp - a) / (b - a);
  $('skinfo').innerHTML = `<b style="color:var(--ink)">${s.name} – nivå ${L}</b><div class="bar"><i style="width:${(f * 100).toFixed(1)}%;background:${s.c}"></i></div>` +
    `${fmt(xp)} XP${L < MAX_LVL ? ` · ${fmt(b - xp)} til nivå ${L + 1}` : ''}<br>${SK_HINT[s.id]}`;
}
$('sklist').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; skSel = skSel === b.dataset.s ? null : b.dataset.s; renderSkills(); });

/* ---------- utstyr ---------- */
const EQ = [null, 'head', null, 'weapon', 'body', 'shield'];
const EQ_N = { head: 'Hode', weapon: 'Våpen', body: 'Kropp', shield: 'Skjold' };
function renderEquip() {
  if (!S) return;
  $('eqgrid').innerHTML = EQ.map(k => {
    if (!k) return '<div></div>';
    const id = S.equip[k];
    return id ? `<button class="slot" data-e="${k}" aria-label="${esc(ITEMS[id].name)}"><img src="${itemIcon(id)}" alt=""></button>`
      : `<div class="slot e0"><small style="font-size:11px;color:var(--dim)">${EQ_N[k]}</small></div>`;
  }).join('');
  const b = bonuses();
  $('eqstats').innerHTML = [['Treffbonus', '+' + b.acc], ['Styrkebonus', '+' + b.str], ['Forsvarsbonus', '+' + b.def], ['Maks treff', maxHit()]]
    .map(([a, v]) => `<div class="stat"><span>${a}</span><b>${v}</b></div>`).join('') + '<div class="info">Trykk på utstyr for å ta det av.</div>';
}
bindPress($('eqgrid'), '[data-e]', el => unequip(el.dataset.e), (el, x, y) => {
  const k = el.dataset.e, id = S.equip[k];
  if (id) openMenu(x, y, [{ verb: 'Ta av', noun: ITEMS[id].name, cls: 'inv', fn: () => unequip(k) }, { verb: 'Undersøk', noun: ITEMS[id].name, cls: 'inv', fn: () => msg(ITEMS[id].ex, 'ex') }], ITEMS[id].name);
});

/* ---------- kamp ---------- */
const STYLES = [['Nøyaktig', 'Angrep'], ['Aggressiv', 'Styrke'], ['Defensiv', 'Forsvar']];
function renderCombat() {
  if (!S) return;
  const w = S.equip.weapon ? ITEMS[S.equip.weapon].name : 'Ingen (knyttneve)';
  $('cbody').innerHTML = `<div class="stat"><span>Kampnivå</span><b>${combatLevel()}</b></div><div class="stat"><span>Våpen</span><b>${esc(w)}</b></div><div class="stat"><span>Maks treff</span><b>${maxHit()}</b></div>` +
    '<div class="sub">Kampstil</div>' + STYLES.map(([n, s], i) => `<button class="pill wide" data-st="${i}" aria-pressed="${S.style === i}" style="margin-bottom:5px">${n}<br><small style="font-weight:600">Trener ${s}</small></button>`).join('') +
    `<div class="sub">Når noe angriper deg</div><button class="pill wide" id="autoret" aria-pressed="${S.autoRet}">Slå tilbake automatisk: ${S.autoRet ? 'på' : 'av'}</button>`;
}
$('cbody').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.st !== undefined) S.style = +b.dataset.st;
  if (b.id === 'autoret') S.autoRet = !S.autoRet;
  sfx('click'); renderCombat(); renderEquip();
});

/* ---------- oppdrag ---------- */
let qSel = null;
function renderQuests() {
  if (!S) return;
  $('qlist').innerHTML = `<div class="stat" style="margin-bottom:4px"><span>Oppdragspoeng</span><b>${questPoints()} / ${QUESTS.reduce((a, q) => a + q.qp, 0)}</b></div>` +
    QUESTS.map(q => { const st = qs(q.id).stage, c = st === DONE ? 's9' : st ? 's1' : 's0'; return `<button class="qrow ${c}" data-q="${q.id}" aria-pressed="${qSel === q.id}">${esc(q.name)}</button>`; }).join('');
  $('qinfo').innerHTML = qSel ? `<b style="color:var(--ink)">${esc(QUESTS.find(q => q.id === qSel).name)}</b><br>${esc(questJournal(qSel))}` : 'Rødt: ikke startet. Gult: i gang. Grønt: fullført. Trykk på et oppdrag for å se hva du skal gjøre.';
}
$('qlist').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; qSel = qSel === b.dataset.q ? null : b.dataset.q; renderQuests(); });

/* ---------- meny ---------- */
function renderMenu() {
  if (!S) return;
  const mins = Math.floor(S.played * TICK_MS / 60000);
  $('menubody').innerHTML = `<div class="row" style="flex-direction:column;align-items:stretch">
    <button class="pill wide" data-m="sound" aria-pressed="${S.sound}">Lydeffekter: ${S.sound ? 'på' : 'av'}</button>
    <button class="pill wide" data-m="music" aria-pressed="${S.music}">Musikk: ${S.music ? 'på' : 'av'}</button>
    <button class="pill wide" data-m="help">Hjelp og kontroller</button>
    <button class="pill wide" data-m="save">Lagre nå</button>
    <button class="pill wide" data-m="about">Om Shpongleland</button>
    <button class="pill wide" data-m="new">Ny karakter …</button></div>
    <div class="info">${esc(S.name)} · spilletid ${Math.floor(mins / 60)} t ${mins % 60} min · ${fmt(Object.values(S.kills).reduce((a, b) => a + b, 0))} vesener beseiret</div>`;
}
$('menubody').addEventListener('click', e => {
  const b = e.target.closest('[data-m]');
  if (!b) return;
  const m = b.dataset.m;
  sfx('click');
  if (m === 'sound') S.sound = !S.sound;
  if (m === 'music') { S.music = !S.music; setMusic(S.music); }
  if (m === 'help') showHelp();
  if (m === 'about') showAbout();
  if (m === 'save') { save(); msg('Spillet er lagret.', 'good'); }
  if (m === 'new') { confirmBox('Ny karakter?', 'Dette sletter karakteren din for godt. Alt i Rom 23 forsvinner også.', 'Slett og start på nytt', () => { wipeSave(); hotSave = null; setMusic(false); UI.closeAll(); showTitle(null); }); return; }
  renderMenu();
});

/* ---------- faner ---------- */
let panelOpen = true, curTab = 'inv';
const panelEl = $('panel');
function showTab(tab) {
  if (tab === curTab && panelOpen) { panelOpen = false; }
  else { panelOpen = true; curTab = tab; }
  panelEl.classList.toggle('hidden', !panelOpen);
  document.body.classList.toggle('pnl', panelOpen);
  for (const b of $('tabs').children) b.setAttribute('aria-pressed', String(panelOpen && b.dataset.tab === curTab));
  for (const p of panelEl.children) p.classList.toggle('hidden', p.id !== 'p-' + curTab);
  if (curTab === 'menu') renderMenu();
  if (curTab === 'quests') renderQuests();
  sfx('click');
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

/* ---------- HUD ---------- */
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function setStyle(id, k, v) { const key = id + k; if (hudCache[key] !== v) { hudCache[key] = v; $(id).style[k] = v; } }
function renderHud() {
  if (!S || !P) return;
  const mh = maxHp();
  setText('hp-v', String(S.hp)); setStyle('hp-fill', 'height', (S.hp / mh * 100).toFixed(1) + '%');
  setText('run-v', String(Math.floor(S.run))); setStyle('run-fill', 'height', S.run.toFixed(1) + '%');
  $('orb-run').classList.toggle('on', S.runOn);
  const loc = placeName(P.x, P.y);
  if (hudCache.loc !== loc) { hudCache.loc = loc; $('loc').firstChild.textContent = loc; }
  setText('cb', 'Kampnivå ' + combatLevel());
}
$('orb-run').onclick = () => { if (!S) return; S.runOn = !S.runOn; renderHud(); sfx('click'); };
$('orb-hp').onclick = () => { if (!S) return; msg(`Helse: ${S.hp} av ${maxHp()}. Spis mat for å få tilbake helse.`, 'dim'); };

/* ---------- prat ---------- */
const chatEl = $('chat');
function addMsg(t, c) {
  const p = document.createElement('p');
  if (c) p.className = c;
  p.textContent = t;
  chatEl.appendChild(p);
  while (chatEl.children.length > 80) chatEl.removeChild(chatEl.firstChild);
  if (chatEl.classList.contains('big')) chatEl.scrollTop = chatEl.scrollHeight;
}
chatEl.addEventListener('click', () => { chatEl.classList.toggle('big'); chatEl.scrollTop = chatEl.scrollHeight; });

/* ---------- dialog ---------- */
const dlgEl = $('dialog'), pg = $('portrait').getContext('2d');
let dlgNext = null;
function speaker(npcId, isMe) {
  if (isMe) return { name: S.name, role: '', look: S.look };
  const d = NPCS[npcId] || { name: '?', role: '', look: S.look };
  return { name: d.name, role: d.role, look: d.look, float: d.float };
}
function drawPortrait(sp, face) {
  pg.setTransform(1, 0, 0, 1, 0, 0);
  pg.clearRect(0, 0, 168, 168);
  const gr = pg.createRadialGradient(84, 70, 10, 84, 84, 110);
  gr.addColorStop(0, '#6a3a8a'); gr.addColorStop(1, '#2a1438');
  pg.fillStyle = gr; pg.fillRect(0, 0, 168, 168);
  spiral(pg, 84, 74, 70, 3, 2, 'rgba(255,210,63,.18)', now() / 2000);
  drawHuman(pg, 84, 230, 230, sp.look, { face, t: 0.3, walk: -1 });
}
function showDialog() { dlgEl.classList.remove('hidden'); chatEl.classList.add('hidden'); }
function closeDialog() {
  if (dlgEl.classList.contains('hidden')) return;
  dlgEl.classList.add('hidden'); dlgNext = null;
  if (mode === 'play') chatEl.classList.remove('hidden');
}
UI.dialogText = (npcId, isMe, text, next) => {
  const sp = speaker(npcId, isMe);
  $('d-name').innerHTML = esc(sp.name) + (sp.role ? ` <small>${esc(sp.role)}</small>` : '');
  $('d-text').textContent = text;
  $('d-opts').innerHTML = ''; $('d-cont').classList.remove('hidden');
  drawPortrait(sp, 'down');
  dlgNext = next;
  showDialog();
};
UI.dialogOptions = (npcId, opts) => {
  $('d-name').textContent = 'Velg et svar';
  $('d-text').textContent = '';
  $('d-cont').classList.add('hidden');
  drawPortrait(speaker(npcId, true), 'down');
  $('d-opts').innerHTML = opts.map(([l], i) => `<button data-o="${i}">${esc(l)}</button>`).join('');
  dlgNext = null;
  dlgEl._opts = opts;
  showDialog();
};
UI.closeDialog = closeDialog;
dlgEl.addEventListener('click', e => {
  const b = e.target.closest('[data-o]');
  if (b) { const o = dlgEl._opts && dlgEl._opts[+b.dataset.o]; dlgEl._opts = null; sfx('click'); if (o) o[1](); return; }
  if (dlgNext) { const n = dlgNext; dlgNext = null; sfx('click'); n(); }
});

/* ---------- modaler ---------- */
const modalEl = $('modal'), mBody = $('m-body');
let modalKind = null, modalRender = null;
function openModal(title, kind, renderFn) {
  closeMenu();
  modalKind = kind; modalRender = renderFn; mBody.onclick = null;
  $('m-title').textContent = title;
  modalEl.classList.remove('hidden');
  renderFn();
  mBody.scrollTop = 0;
}
function closeModal() { modalEl.classList.add('hidden'); modalKind = null; modalRender = null; mBody.innerHTML = ''; }
$('m-close').onclick = closeModal;
modalEl.addEventListener('pointerdown', e => { if (e.target === modalEl) closeModal(); });
const qtyRow = (cur, list, key) => `<div class="row" style="margin-bottom:6px">${list.map(([v, l]) => `<button class="pill" data-${key}="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;

// lag-X (matlaging, smelting, smiing, ofring)
let mxQty = 'all';
UI.makeX = spec => {
  openModal(spec.title, 'make', () => {
    mBody.innerHTML = qtyRow(mxQty, [[1, '1'], [5, '5'], [10, '10'], ['all', 'Alle']], 'mq') +
      `<div class="mx">${spec.items.map((it, i) => {
        const low = lvl(spec.skill) < it.lvl, need = it.need ? it.need.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(' + ') : '';
        return `<button data-mx="${i}" aria-disabled="${!it.ok}"><img src="${itemIcon(it.id)}" alt=""><span>${esc(ITEMS[it.id].name)}<small${low ? ' class="no"' : ''}>Nivå ${it.lvl}${need ? ' · ' + esc(need) : it.max ? ` · har ${it.max}` : ''}</small></span></button>`;
      }).join('')}</div>`;
  });
  mBody.onclick = e => {
    const q = e.target.closest('[data-mq]');
    if (q) { mxQty = q.dataset.mq === 'all' ? 'all' : +q.dataset.mq; modalRender(); return; }
    const b = e.target.closest('[data-mx]');
    if (!b) return;
    const it = spec.items[+b.dataset.mx];
    if (lvl(spec.skill) < it.lvl) return msg(`Du trenger nivå ${it.lvl} i ${SKILL[spec.skill].name}.`);
    if (!it.ok || it.max <= 0) return msg('Du har ikke det som trengs.');
    closeModal();
    spec.onPick(it, mxQty === 'all' ? it.max : Math.min(mxQty, it.max));
  };
};

// Rom 23 (banken)
let bankQty = 1;
UI.openBank = () => {
  closeDialog();
  openModal('Rom 23', 'bank', () => {
    const ids = Object.keys(S.bank);
    mBody.innerHTML = qtyRow(bankQty, [[1, '1'], [5, '5'], [10, '10'], ['all', 'Alle']], 'bq') +
      `<div class="sub">I Rom 23 · ${ids.length} slag</div><div class="grid w" id="bk">${ids.length ? ids.map(id => `<button class="slot" data-b="${id}" aria-label="${esc(ITEMS[id].name)}">${slotHtml(id, S.bank[id])}</button>`).join('') : '<div class="info" style="grid-column:1/-1">Rommet er tomt. Ingenting varer, men ingenting går tapt.</div>'}</div>` +
      `<div class="sub">Sekken din – trykk for å sette inn</div><div class="grid w" id="bi">${S.inv.map((s, i) => s ? `<button class="slot" data-i="${i}">${slotHtml(s.id, s.n)}</button>` : '<div class="slot"></div>').join('')}</div>` +
      '<div class="row" style="margin-top:10px"><button class="btn alt" id="bdep">Sett inn alt</button></div>';
  });
  sfx('click');
};
const takeN = (have, q) => (q === 'all' ? have : Math.min(q, have));
bindPress(mBody, '[data-b],[data-i],[data-bq],#bdep,[data-sq],[data-sh]', el => {
  if (modalKind === 'bank') {
    if (el.dataset.bq) { bankQty = el.dataset.bq === 'all' ? 'all' : +el.dataset.bq; return modalRender(); }
    if (el.id === 'bdep') { bankDepositAll(); return modalRender(); }
    if (el.dataset.b) { bankWithdraw(el.dataset.b, takeN(S.bank[el.dataset.b] || 0, bankQty)); sfx('pickup'); return modalRender(); }
    if (el.dataset.i) { const s = S.inv[+el.dataset.i]; if (s) { bankDeposit(+el.dataset.i, takeN(invCount(s.id), bankQty)); sfx('drop'); } return modalRender(); }
  }
  if (modalKind === 'shop') {
    if (el.dataset.sq) { shopQty = +el.dataset.sq; return modalRender(); }
    if (el.dataset.sh) { shopBuy(el.dataset.sh, shopQty); return modalRender(); }
    if (el.dataset.i) { sellSlot(+el.dataset.i, shopQty); return modalRender(); }
  }
}, (el, x, y) => {
  if (modalKind === 'bank') {
    if (el.dataset.b) { const id = el.dataset.b, nm = ITEMS[id].name; openMenu(x, y, [1, 5, 10, 'all'].map(q => ({ verb: q === 'all' ? 'Ta ut alle' : `Ta ut ${q}`, noun: nm, cls: 'inv', fn: () => { bankWithdraw(id, takeN(S.bank[id] || 0, q)); modalRender && modalRender(); } })).concat([{ verb: 'Undersøk', noun: nm, cls: 'inv', fn: () => msg(ITEMS[id].ex, 'ex') }]), nm); }
    else if (el.dataset.i) { const i = +el.dataset.i, s = S.inv[i]; if (!s) return; const nm = ITEMS[s.id].name; openMenu(x, y, [1, 5, 10, 'all'].map(q => ({ verb: q === 'all' ? 'Sett inn alle' : `Sett inn ${q}`, noun: nm, cls: 'inv', fn: () => { if (S.inv[i]) bankDeposit(i, takeN(invCount(S.inv[i].id), q)); modalRender && modalRender(); } })), nm); }
  } else if (modalKind === 'shop') {
    if (el.dataset.sh) { const id = el.dataset.sh, nm = ITEMS[id].name; openMenu(x, y, [{ verb: 'Pris', noun: nm, cls: 'inv', fn: () => msg(`${nm} koster ${fmt(ITEMS[id].value)} mynter.`) }].concat([1, 5, 10].map(q => ({ verb: `Kjøp ${q}`, noun: nm, cls: 'inv', fn: () => { shopBuy(id, q); modalRender && modalRender(); } }))).concat([{ verb: 'Undersøk', noun: nm, cls: 'inv', fn: () => msg(ITEMS[id].ex, 'ex') }]), nm); }
    else if (el.dataset.i) { const i = +el.dataset.i, s = S.inv[i]; if (!s) return; const nm = ITEMS[s.id].name; openMenu(x, y, [{ verb: 'Verdi', noun: nm, cls: 'inv', fn: () => msg(s.id === 'mynter' ? 'Torvald tar ikke imot mynter.' : `Torvald gir deg ${fmt(sellPrice(s.id))} mynter for ${nm.toLowerCase()}.`) }].concat([1, 5, 10].map(q => ({ verb: `Selg ${q}`, noun: nm, cls: 'inv', fn: () => { sellSlot(i, q); modalRender && modalRender(); } }))), nm); }
  }
});

// Tedøs-handelen
let shopQty = 1, shopId = 'handel';
function sellSlot(i, n) {
  const s = S.inv[i];
  if (!s) return;
  if (s.id === 'mynter') return msg('Torvald tar ikke imot mynter.');
  const cnt = Math.min(n, invCount(s.id)), p = sellPrice(s.id), nm = ITEMS[s.id].name.toLowerCase();
  shopSell(i, n);
  msg(`Du selger ${cnt > 1 ? cnt + ' × ' : ''}${nm} for ${fmt(p * cnt)} mynter.`, 'dim');
}
UI.openShop = id => {
  closeDialog();
  shopId = id || 'handel';
  const sh = SHOPS[shopId];
  openModal(sh.name, 'shop', () => {
    mBody.innerHTML = qtyRow(shopQty, [[1, 'Kjøp/selg 1'], [5, '5'], [10, '10']], 'sq') +
      `<div class="sub">Varer – trykk for å kjøpe · du har ${fmt(invCount('mynter'))} mynter</div><div class="grid w">${sh.stock.map(id => `<button class="slot" data-sh="${id}" aria-label="${esc(ITEMS[id].name)}, ${ITEMS[id].value} mynter"><img src="${itemIcon(id)}" alt=""><span class="price">${fmt(ITEMS[id].value)}</span></button>`).join('')}</div>` +
      `<div class="sub">Sekken din – trykk for å selge</div><div class="grid w">${S.inv.map((s, i) => s ? `<button class="slot" data-i="${i}">${slotHtml(s.id, s.n, s.id === 'mynter' ? '' : `<span class="price">${fmt(sellPrice(s.id))}</span>`)}</button>` : '<div class="slot"></div>').join('')}</div>`;
  });
  sfx('click');
};

// oppdrag fullført
UI.questDone = (q, rewards) => {
  closeDialog();
  openModal('Oppdrag fullført!', 'quest', () => {
    mBody.innerHTML = `<h2 style="font-size:26px;margin:4px 0 6px;color:var(--ink)">${esc(q.name)}</h2><p style="margin:0 0 8px">Du har fullført oppdraget. Hjernen drømmer litt lysere.</p>
      <div class="sub">Belønning</div>${[`${q.qp} oppdragspoeng`].concat(rewards || []).map(r => `<div class="stat"><span>${esc(r)}</span></div>`).join('')}
      <div class="row" style="margin-top:12px"><button class="btn" id="qok">Hurra-shpongle!</button></div>`;
    $('qok').onclick = closeModal;
  });
  puff(P.x + 0.5, P.y - 0.2, 40, SPORE_C, 2.2, 1.6, 0.5);
};
function confirmBox(title, text, yes, fn) {
  openModal(title, 'confirm', () => {
    mBody.innerHTML = `<p style="margin:0 0 12px">${esc(text)}</p><div class="row"><button class="btn" id="cy">${esc(yes)}</button><button class="btn alt" id="cn">Avbryt</button></div>`;
    $('cy').onclick = () => { closeModal(); fn(); };
    $('cn').onclick = closeModal;
  });
}
function showHelp() {
  openModal('Hjelp', 'help', () => {
    mBody.innerHTML = `<div class="sub">Kontroller</div>
      <div class="stat"><span>Gå</span><b>Trykk på bakken eller minikartet</b></div>
      <div class="stat"><span>Gjør det vanligste</span><b>Trykk på ting og folk</b></div>
      <div class="stat"><span>Alle valg</span><b>Hold inne / høyreklikk</b></div>
      <div class="stat"><span>Bruk en ting på noe</span><b>Velg «Bruk» i sekken, trykk på målet</b></div>
      <div class="stat"><span>Zoom</span><b>Knip, rull eller + / −</b></div>
      <div class="stat"><span>Løp</span><b>Trykk på løpe-kulen</b></div>
      <div class="sub">Tips</div>${TIPS.map(t => `<p style="margin:4px 0;font-size:14px">${esc(t)}</p>`).join('')}
      <div class="sub">Lagring</div><p style="margin:4px 0;font-size:14px">Spillet lagres automatisk hvert 15. sekund og når du går ut.</p>`;
  });
}
function showAbout() {
  openModal('Om Shpongleland', 'about', () => {
    mBody.innerHTML = `<p style="margin:0 0 8px">Shpongleland er et lite rollespill i landet bak lukkede øyelokk, med sju ferdigheter å trene, fire oppdrag og en hjerne i en fisketank som drømmer mareritt.</p>
      <p style="margin:0 0 8px">Uoffisielt fanprosjekt inspirert av musikken til Shpongle. Ikke tilknyttet eller godkjent av artistene. All grafikk og lyd er laget for spillet.</p>
      <p style="margin:0;color:var(--dim);font-size:14px">Alt du ser og hører lages med kode mens du spiller: landskapet, figurene, ikonene, lydeffektene og den generative fløytemusikken.</p>`;
  });
}

/* ---------- XP og nivåer ---------- */
const xpEl = $('xpdrops');
UI.xpDrop = (sk, amt) => {
  const d = document.createElement('div');
  d.className = 'xpd';
  d.innerHTML = `<img src="${skillIcon(sk)}" alt="">+${+amt.toFixed(1)}`;
  xpEl.appendChild(d);
  setTimeout(() => d.remove(), 1650);
  while (xpEl.children.length > 6) xpEl.firstChild.remove();
};
let toastT = 0;
UI.levelUp = (sk, l) => {
  const el = $('toast');
  el.innerHTML = `<img src="${skillIcon(sk)}" alt=""><div><h3>Nytt nivå!</h3><p>${SKILL[sk].name} er nå nivå ${l}.</p></div>`;
  el.classList.remove('hidden');
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), 3200);
  puff(P.x + 0.5, P.y - 0.3, 30, SPORE_C, 2.4, 1.4, 0.6);
  sfx('level');
  renderCombat();
};

/* ---------- koble til spillogikken ---------- */
UI.msg = addMsg;
UI.inv = () => { renderInv(); if (modalKind === 'bank' || modalKind === 'shop') modalRender(); if (curTab === 'quests') renderQuests(); };
UI.equip = () => { renderEquip(); renderCombat(); renderInv(); };
UI.skills = () => { renderSkills(); };
UI.hud = renderHud;
UI.sfx = sfx;
UI.quests = renderQuests;
UI.closeAll = () => { closeMenu(); closeModal(); closeDialog(); };

/* ---------- tittelskjerm og karakter ---------- */
const look = { hair: START_LOOKS.hair[0], skin: START_LOOKS.skin[1], shirt: START_LOOKS.shirt[0], pants: START_LOOKS.pants[0], style: 'short' };
const STYLE_N = { short: 'Kort', long: 'Langt', bald: 'Skallet', braid: 'Flette' };
function swatches(id, key, list) {
  const el = $(id);
  el.innerHTML = list.map(v => key === 'style' ? `<button data-v="${v}" aria-pressed="${look[key] === v}">${STYLE_N[v]}</button>`
    : `<button data-v="${v}" aria-pressed="${look[key] === v}" aria-label="${v}" style="background:${v}"></button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    look[key] = b.dataset.v;
    if (key === 'shirt') look.pants = START_LOOKS.pants[START_LOOKS.shirt.indexOf(b.dataset.v) % START_LOOKS.pants.length];
    swatches(id, key, list);
  };
}
const prev = $('prev').getContext('2d');
function drawPreview(t) {
  prev.setTransform(1, 0, 0, 1, 0, 0);
  prev.clearRect(0, 0, 240, 280);
  const gr = prev.createRadialGradient(120, 150, 10, 120, 150, 130);
  gr.addColorStop(0, 'rgba(199,125,255,.45)'); gr.addColorStop(1, 'rgba(42,20,56,0)');
  prev.fillStyle = gr; prev.fillRect(0, 0, 240, 280);
  spiral(prev, 120, 150, 110, 3.5, 3, 'rgba(255,210,63,.16)', t / 3000);
  const faces = ['down', 'right', 'up', 'left'], face = faces[Math.floor(t / 1600) % 4];
  drawHuman(prev, 120, 262, 250, look, { face, walk: (t / 900) % 1, t: t / 1000, wpn: { kind: 'sword', c: '#c08a58', d: '#6a4a2a' } });
}
function showTitle(saved) {
  mode = 'title';
  $('title').classList.remove('hidden');
  ['hud', 'side', 'panel', 'chat'].forEach(id => $(id).classList.add('hidden'));
  swatches('sw-hair', 'hair', START_LOOKS.hair);
  swatches('sw-style', 'style', START_LOOKS.style);
  swatches('sw-skin', 'skin', START_LOOKS.skin);
  swatches('sw-shirt', 'shirt', START_LOOKS.shirt);
  const cont = $('b-cont');
  cont.classList.toggle('hidden', !saved);
  $('b-new').textContent = saved ? 'Ny karakter' : 'Start eventyret';
  if (saved) {
    cont.textContent = `Fortsett som ${saved.name}`;
    cont.onclick = () => startGame(saved, false);
  }
  $('b-new').onclick = () => {
    const go = () => {
      const name = ($('nm').value || '').replace(/[<>]/g, '').trim().slice(0, 14) || 'Vandrer';
      startGame(newState(name, Object.assign({}, look)), true);
    };
    if (saved) confirmBox('Starte på nytt?', `Du har allerede en karakter (${saved.name}). Hvis du lager en ny, slettes den gamle.`, 'Lag ny karakter', go);
    else go();
  };
}
function startGame(state, fresh) {
  auInit();
  hotSave = null;
  closeModal();
  if (fresh) wipeSave();
  startWorld(state);
  mode = 'play';
  Z = S.zoom || defaultZoom();
  PARTS.length = 0;
  $('title').classList.add('hidden');
  ['hud', 'side', 'panel', 'chat'].forEach(id => $(id).classList.remove('hidden'));
  chatEl.innerHTML = '';
  renderInv(); renderSkills(); renderEquip(); renderCombat(); renderQuests(); renderHud();
  panelOpen = false; showTab('inv');
  msg('Velkommen til Shpongleland – landet bak lukkede øyelokk.', 'lore');
  if (fresh || !S.tut) msg('Snakk med Lumi på torget. Hun har et gult utropstegn over hodet.', 'quest');
  else msg('Ingenting varer, men ingenting går tapt. Velkommen tilbake!', 'dim');
  setMusic(S.music);
  save();
  lastTickAt = now();
}

/* ---------- løkke ---------- */
let hoverAt = 0, chatterAt = 0, mmAt = 0;
function frame() {
  requestAnimationFrame(frame);
  const t = now(), dt = Math.min(0.1, (t - lastFrame) / 1000 || 0.016);
  // tilpass oppløsningen hvis telefonen sliter
  if (lastFrame && t - lastFrame > 34) slowFrames++; else slowFrames = Math.max(0, slowFrames - 0.5);
  if (slowFrames > 90 && DPR_MAX > 1) { DPR_MAX = DPR_MAX > 1.5 ? 1.5 : 1; slowFrames = 0; resize(); }
  lastFrame = t;
  if (mode === 'play') {
    let n = 0;
    while (t - lastTickAt >= TICK_MS && n < 4) { lastTickAt += TICK_MS; gameTick(); n++; }
    if (t - lastTickAt >= TICK_MS) lastTickAt = t;
    if (t > chatterAt) {
      chatterAt = t + 7000 + Math.random() * 6000;
      const n2 = NPCL.filter(e => (e.id === 'borger' || e.id === 'borger2' || e.id === 'floyte') && Math.abs(e.x - P.x) < 10 && Math.abs(e.y - P.y) < 7);
      if (n2.length) { const e = n2[Math.floor(Math.random() * n2.length)]; e.say = { text: e.id === 'floyte' ? '♪ ♫ ♪' : CHATTER[Math.floor(Math.random() * CHATTER.length)], until: t + 4500 }; }
    }
  }
  try { render(t, dt); } catch (e) { console.error(e); }
  if (t > mmAt) { mmAt = t + 90; drawMinimap(t); }
  if (mouse && t > hoverAt) { hoverAt = t + 120; updateHover(); }
  if (mode === 'title') drawPreview(t);
}

/* ---------- tastatur ---------- */
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { if (ctxOpen()) closeMenu(); else if (modalKind) closeModal(); else if (!dlgEl.classList.contains('hidden')) closeDialog(); else if (selSlot !== null) setSel(null); }
  if (mode !== 'play' || modalKind) return;
  const tabs = { 1: 'inv', 2: 'skills', 3: 'equip', 4: 'combat', 5: 'quests', 6: 'menu' };
  if (tabs[e.key]) showTab(tabs[e.key]);
  if ((e.key === ' ' || e.key === 'Enter') && dlgNext) { e.preventDefault(); const n = dlgNext; dlgNext = null; n(); }
  if (e.key === 'r' || e.key === 'R') { S.runOn = !S.runOn; renderHud(); }
});

/* ---------- Android og lagring ---------- */
window.gameSave = () => { if (mode === 'play') save(); };
window.gamePause = () => { window.gameSave(); audioPause(); };
window.gameResume = () => { audioResume(); lastTickAt = now(); };
window.onAndroidBack = () => {
  if (ctxOpen()) { closeMenu(); return true; }
  if (modalKind) { closeModal(); return true; }
  if (!dlgEl.classList.contains('hidden')) { closeDialog(); return true; }
  if (chatEl.classList.contains('big')) { chatEl.classList.remove('big'); return true; }
  if (selSlot !== null) { setSel(null); return true; }
  if (mode === 'play' && panelOpen) { showTab(curTab); return true; }
  window.gameSave();
  return false;
};
document.addEventListener('visibilitychange', () => { if (document.hidden) window.gamePause(); else window.gameResume(); });
addEventListener('pagehide', () => window.gameSave());
addEventListener('resize', resize);

/* ---------- oppstart ---------- */
function boot(data) {
  try {
    resize();
    genWorld();
    buildMinimap();
    // pynt for tittelskjermen: folk og vesener på plass
    NPCL = SPAWNS.npcs.map(s => Object.assign(mkEnt(s.x, s.y), { id: s.id, d: NPCS[s.id], hx: s.x, hy: s.y, r: s.r, busy: 0 }));
    MONS = SPAWNS.mons.map(s => Object.assign(mkEnt(s.x, s.y), { k: s.k, d: MONSTERS[s.k], hx: s.x, hy: s.y, r: s.r, hp: MONSTERS[s.k].hp, dead: false }));
    let saved = loadSaved();
    if (data && data.save) {
      let hot = null;
      try { hot = fixState(JSON.parse(JSON.stringify(data.save))); } catch (e) { hot = null; }
      if (hot && (!saved || (hot.played || 0) > (saved.played || 0))) saved = hot;
    }
    chunkBudget = 30;
    camX = 44; camY = 46;
    render(now(), 0.016);
    $('load').classList.add('hidden');
    showTitle(saved);
    const h = window.claude && window.claude.hot;
    hotSave = saved;
    if (h && h.snapshot) h.snapshot(() => ({ save: mode === 'play' && S ? serialize() : hotSave ? JSON.parse(JSON.stringify(hotSave)) : null }));
    requestAnimationFrame(frame);
  } catch (e) {
    $('load').textContent = 'Noe gikk galt under lasting: ' + e.message;
    throw e;
  }
}
{
  const h = window.claude && window.claude.hot;
  const go = d => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => boot(d || {}), () => boot(d || {}));
  if (h && h.ready) h.ready(go); else go(h && h.data);
}
