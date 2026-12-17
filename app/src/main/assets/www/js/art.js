'use strict';
/* Shpongleland – grafikk. Alt tegnes med kode: bakke, objekter, figurer og ikoner. */

const TAU = Math.PI * 2;
function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const _shade = new Map();
function shade(h, f) {
  const k = h + '|' + f;
  let r = _shade.get(k);
  if (r) return r;
  const c = hexRgb(h), t = f < 0 ? 0 : 255, a = Math.abs(f);
  r = `rgb(${Math.round(c[0] + (t - c[0]) * a)},${Math.round(c[1] + (t - c[1]) * a)},${Math.round(c[2] + (t - c[2]) * a)})`;
  _shade.set(k, r);
  return r;
}
function rgba(h, a) { const c = hexRgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function hsl(h, s, l, a = 1) { return `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`; }
function ell(g, x, y, rx, ry, f) { g.beginPath(); g.ellipse(x, y, Math.max(rx, 0.01), Math.max(ry, 0.01), 0, 0, TAU); g.fillStyle = f; g.fill(); }
function circ(g, x, y, r, f) { g.beginPath(); g.arc(x, y, Math.max(r, 0.01), 0, TAU); g.fillStyle = f; g.fill(); }
function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function fillRR(g, x, y, w, h, r, f) { rr(g, x, y, w, h, r); g.fillStyle = f; g.fill(); }
function ln(g, x1, y1, x2, y2, w, col) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke(); }
function poly(g, pts, f) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = f; g.fill(); }
function spiral(g, x, y, r, turns, w, col, rot = 0) {
  g.beginPath();
  const n = 40 * turns;
  for (let i = 0; i <= n; i++) {
    const a = rot + (i / n) * turns * TAU, rr2 = r * (i / n);
    const px = x + Math.cos(a) * rr2, py = y + Math.sin(a) * rr2;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke();
}

/* ---------- glød-sprites ---------- */
const _glow = new Map();
function glowSprite(col) {
  let c = _glow.get(col);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, rgba(col, 0.9)); gr.addColorStop(0.35, rgba(col, 0.35)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glow.set(col, c);
  return c;
}
function glow(g, x, y, r, col, a) { g.globalAlpha = a; g.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }

/* ---------- bakken (forhåndstegnede biter) ---------- */
const CPX = 40, CH = 8, CW = CPX * CH;
const GRAIN = new Float32Array(256 * 256);
{ const r = rng(99); for (let i = 0; i < GRAIN.length; i++) GRAIN[i] = r(); }
const TINT = [
  [[-30, 8, 48], [46, 26, -34]], [[-30, 8, 48], [46, 26, -34]], [[24, -8, -24], [-12, -12, 26]], [[14, -6, 18], [-10, 4, 8]],
  [[12, -14, 22], [0, 10, -12]], [[0, 0, 0], [0, 0, 0]], [[0, 0, 0], [0, 0, 0]], [[10, 0, -6], [-6, 0, 6]], [[12, -8, 18], [-8, 6, 4]],
  [[-12, 34, 22], [24, -12, 36]], [[22, -10, 30], [-16, 12, 12]], [[22, -10, 30], [-16, 12, 12]], [[-12, 0, 12], [12, -6, 18]],
  [[10, 0, -6], [-6, 0, 6]], [[22, 12, -22], [-12, 12, 0]], [[46, -12, 42], [-24, 34, 22]], [[22, -10, -10], [-10, -8, 22]],
];
const chunkCache = new Map();
let chunkBudget = 0;
function clearChunks() { chunkCache.clear(); }
function getChunk(cx, cy) {
  const k = cx + ',' + cy;
  let c = chunkCache.get(k);
  if (c) { chunkCache.delete(k); chunkCache.set(k, c); return c; }
  if (chunkBudget <= 0) return null;
  chunkBudget--;
  c = buildChunk(cx, cy);
  chunkCache.set(k, c);
  if (chunkCache.size > 56) chunkCache.delete(chunkCache.keys().next().value);
  return c;
}
function wdistAt(u, v) {
  const x = u - 0.5, y = v - 0.5, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const s = (a, b) => (inMap(a, b) ? Math.min(WDIST[idx(a, b)], 8) : 8);
  const a = s(xi, yi), b = s(xi + 1, yi), c = s(xi, yi + 1), d = s(xi + 1, yi + 1);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
function buildChunk(cx, cy) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = CW;
  const g = cv.getContext('2d');
  const img = g.createImageData(CW, CW), D = img.data;
  const x0 = cx * CH, y0 = cy * CH;
  const B = 2, NB = CW / B;
  for (let by = 0; by < NB; by++) {
    const v = y0 + (by * B + 1) / CPX;
    for (let bx = 0; bx < NB; bx++) {
      const u = x0 + (bx * B + 1) / CPX;
      let t = getT(Math.floor(u), Math.floor(v));
      if (!TILE_CRISP[t]) {
        const wu = u + (vnoise(u * 1.7, v * 1.7) - 0.5) * 0.6, wv = v + (vnoise(u * 1.7 + 31.7, v * 1.7 + 11.3) - 0.5) * 0.6;
        const t2 = getT(Math.floor(wu), Math.floor(wv));
        if (!TILE_CRISP[t2]) t = t2;
      }
      let r, gg, b;
      if (t === T.WATER || t === T.DEEP) {
        const d = wdistAt(u, v), k = Math.min(1, Math.max(0, (d - 0.4) / 3.2));
        r = 64 + (48 - 64) * k; gg = 214 + (62 - 214) * k; b = 206 + (168 - 206) * k;
        const c = Math.sin(u * 5.3 + Math.sin(v * 2.1) * 1.7) * Math.sin(v * 4.7 + Math.sin(u * 1.9) * 1.3);
        r += c * 10 + (c > 0.55 ? 34 : 0); gg += c * 10 - (c > 0.55 ? 6 : 0); b += c * 12 + (c > 0.55 ? 18 : 0);
        if (d < 0.6) { const f = (0.6 - d) / 0.6 * 0.75; r += (236 - r) * f; gg += (252 - gg) * f; b += (255 - b) * f; }
      } else {
        const base = TILE_RGB[t], tn = TINT[t];
        const p1 = (vnoise(u * 0.25, v * 0.25) - 0.5) * 2, p2 = (vnoise(u * 0.6 + 50, v * 0.6 + 20) - 0.5) * 2;
        r = base[0] + tn[0][0] * p1 + tn[1][0] * p2; gg = base[1] + tn[0][1] * p1 + tn[1][1] * p2; b = base[2] + tn[0][2] * p1 + tn[1][2] * p2;
      }
      for (let yy = 0; yy < B; yy++) {
        const py = by * B + yy;
        for (let xx = 0; xx < B; xx++) {
          const px = bx * B + xx, o = (py * CW + px) * 4;
          const gr = (GRAIN[(((cy * CW + py) & 255) << 8) | ((cx * CW + px) & 255)] - 0.5) * 16;
          D[o] = r + gr; D[o + 1] = gg + gr; D[o + 2] = b + gr; D[o + 3] = 255;
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
  for (let ty = 0; ty < CH; ty++)
    for (let tx = 0; tx < CH; tx++) tileDetail(g, x0 + tx, y0 + ty, tx * CPX, ty * CPX, CPX);
  return cv;
}
const FLOWER_C = ['#ff5fa2', '#ffd23f', '#6be4ff', '#ff8a3d', '#c77dff', '#ffffff'];
function tileDetail(g, x, y, ox, oy, P) {
  const t = getT(x, y), h = hash2(x * 7 + 3, y * 13 + 5), R = rng((x * 73856093) ^ (y * 19349663));
  switch (t) {
    case T.GRASS: case T.GRASS2: case T.FOREST: {
      const n = 3 + Math.floor(h * 4);
      for (let i = 0; i < n; i++) {
        const px = ox + R() * P, py = oy + R() * P, l = P * (0.08 + R() * 0.06);
        const col = t === T.FOREST ? (R() < 0.5 ? 'rgba(160,120,255,.35)' : 'rgba(30,20,60,.35)') : (R() < 0.5 ? 'rgba(220,255,170,.35)' : 'rgba(20,70,40,.35)');
        ln(g, px, py, px - l * 0.4, py - l, 1.2, col); ln(g, px, py, px + l * 0.1, py - l * 1.2, 1.2, col); ln(g, px, py, px + l * 0.5, py - l * 0.9, 1.2, col);
      }
      if (t !== T.FOREST && h < 0.12) {
        const c = FLOWER_C[Math.floor(R() * FLOWER_C.length)];
        for (let i = 0; i < 3 + R() * 3; i++) {
          const px = ox + P * 0.15 + R() * P * 0.7, py = oy + P * 0.15 + R() * P * 0.7;
          for (let k = 0; k < 5; k++) circ(g, px + Math.cos(k * 1.256) * P * 0.04, py + Math.sin(k * 1.256) * P * 0.04, P * 0.035, c);
          circ(g, px, py, P * 0.03, '#ffe066');
        }
      }
      if (t === T.FOREST && h < 0.35)
        for (let i = 0; i < 3; i++) circ(g, ox + R() * P, oy + R() * P, P * 0.025, R() < 0.5 ? 'rgba(120,255,230,.7)' : 'rgba(255,120,230,.7)');
      break;
    }
    case T.PATH: case T.DIRT:
      for (let i = 0; i < 2 + R() * 3; i++) ell(g, ox + R() * P, oy + R() * P, P * (0.03 + R() * 0.04), P * (0.02 + R() * 0.03), R() < 0.5 ? 'rgba(90,50,40,.35)' : 'rgba(255,230,200,.35)');
      break;
    case T.COBBLE:
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const sx = ox + i * P / 2 + (j % 2 ? P * 0.12 : 0), sy = oy + j * P / 2;
        fillRR(g, sx + 1.5, sy + 1.5, P / 2 - 3, P / 2 - 3, P * 0.12, `rgba(${200 + R() * 40},${170 + R() * 30},${210 + R() * 30},.35)`);
        rr(g, sx + 1.5, sy + 1.5, P / 2 - 3, P / 2 - 3, P * 0.12); g.lineWidth = 1; g.strokeStyle = 'rgba(60,40,80,.35)'; g.stroke();
      }
      break;
    case T.WOOD: case T.BRIDGE: {
      const vert = t === T.BRIDGE;
      for (let i = 1; i < 4; i++) {
        if (vert) ln(g, ox + i * P / 4, oy, ox + i * P / 4, oy + P, 1.4, 'rgba(70,30,20,.45)');
        else ln(g, ox, oy + i * P / 4, ox + P, oy + i * P / 4, 1.4, 'rgba(70,30,20,.45)');
      }
      if (vert) {
        if (IS_WATER(getT(x, y - 1)) || (getT(x, y - 1) !== T.BRIDGE && !walkable(x, y - 1))) { g.fillStyle = 'rgba(60,25,15,.8)'; g.fillRect(ox, oy, P, P * 0.12); }
        if (IS_WATER(getT(x, y + 1))) { g.fillStyle = 'rgba(60,25,15,.8)'; g.fillRect(ox, oy + P * 0.88, P, P * 0.12); }
      } else if (h < 0.3) ln(g, ox + h * P * 3, oy, ox + h * P * 3, oy + P / 4, 1.2, 'rgba(70,30,20,.4)');
      break;
    }
    case T.STONEF:
      g.strokeStyle = 'rgba(50,30,70,.35)'; g.lineWidth = 1.2;
      g.strokeRect(ox + 0.5, oy + 0.5, P / 2, P / 2); g.strokeRect(ox + P / 2 + 0.5, oy + P / 2 + 0.5, P / 2 - 1, P / 2 - 1);
      if ((x + y) % 3 === 0) spiral(g, ox + P / 2, oy + P / 2, P * 0.3, 2, 1.4, 'rgba(255,200,255,.28)', h * 6);
      break;
    case T.FIELD:
      for (let i = 0; i < 3; i++) ln(g, ox, oy + P * (0.2 + i * 0.3), ox + P, oy + P * (0.2 + i * 0.3), 2, 'rgba(90,50,20,.35)');
      break;
    case T.SNOW:
      for (let i = 0; i < 4; i++) circ(g, ox + R() * P, oy + R() * P, P * 0.02, R() < 0.5 ? 'rgba(255,255,255,.9)' : 'rgba(190,160,255,.8)');
      break;
    case T.SWAMP:
      if (h < 0.4) ell(g, ox + P * (0.3 + R() * 0.4), oy + P * (0.3 + R() * 0.4), P * 0.25, P * 0.14, 'rgba(10,40,40,.45)');
      for (let i = 0; i < 2; i++) circ(g, ox + R() * P, oy + R() * P, P * 0.025, 'rgba(160,255,120,.6)');
      break;
    case T.SAND:
      if (h < 0.3) circ(g, ox + R() * P, oy + R() * P, P * 0.035, 'rgba(255,170,200,.7)');
      break;
    case T.ROCKG:
      for (let i = 0; i < 2; i++) { const px = ox + R() * P, py = oy + R() * P; ln(g, px, py, px + (R() - 0.5) * P * 0.3, py + (R() - 0.5) * P * 0.3, 1, 'rgba(50,30,70,.4)'); }
      if (h < 0.3) ell(g, ox + R() * P, oy + R() * P, P * 0.05, P * 0.035, 'rgba(230,210,255,.4)');
      break;
  }
}

/* ---------- objekter ---------- */
const TREE_STYLE = {
  tre: { trunk: '#6a3a5a', c: '#e0569b', h: '#ffa8d0', d: '#9a2a6a' },
  eik: { trunk: '#3a4a5a', c: '#2aa08f', h: '#8af0d0', d: '#17605a' },
  selje: { trunk: '#5a5a2a', c: '#a6d13a', h: '#e6ff8a', d: '#5e8a1a' },
  barlind: { trunk: '#2a1f4a', c: '#4a3aa8', h: '#a890ff', d: '#231a6a' },
};
function drawTree(g, o, X, Y, sx, sy, s, t) {
  const st = TREE_STYLE[o.k], cx = sx + s * 0.5, by = sy + s * 0.9;
  const dep = o.dep && tickNo < o.dep;
  ell(g, cx + s * 0.14, by, s * 0.46, s * 0.17, 'rgba(30,0,50,.25)');
  if (dep) {
    fillRR(g, cx - s * 0.2, by - s * 0.2, s * 0.4, s * 0.2, s * 0.05, st.trunk);
    ell(g, cx, by - s * 0.2, s * 0.2, s * 0.09, shade(st.trunk, 0.35));
    spiral(g, cx, by - s * 0.2, s * 0.15, 2, 1, shade(st.trunk, -0.3));
    return;
  }
  const sway = Math.sin(t * 1.2 + X * 0.9 + Y * 0.6) * s * 0.025;
  fillRR(g, cx - s * 0.09, by - s * 0.6, s * 0.18, s * 0.6, s * 0.06, st.trunk);
  g.fillStyle = shade(st.trunk, -0.3); g.fillRect(cx + s * 0.02, by - s * 0.58, s * 0.07, s * 0.56);
  const big = o.k === 'eik' || o.k === 'barlind' ? 1.15 : 1;
  const blobs = o.k === 'eik'
    ? [[-0.26, -0.72, 0.28], [0.26, -0.72, 0.28], [0, -1.08, 0.3], [-0.14, -0.9, 0.26], [0.14, -0.9, 0.26]]
    : [[-0.22, -0.78, 0.3], [0.22, -0.8, 0.29], [0, -1.08, 0.34]];
  for (const [bx, byy, r] of blobs) circ(g, cx + bx * s * big + sway, by + byy * s * big, r * s * big, st.d);
  for (const [bx, byy, r] of blobs) circ(g, cx + (bx - 0.04) * s * big + sway, by + (byy - 0.05) * s * big, r * 0.86 * s * big, st.c);
  for (const [bx, byy, r] of blobs) circ(g, cx + (bx - 0.1) * s * big + sway, by + (byy - 0.12) * s * big, r * 0.36 * s * big, st.h);
  const top = by - 1.08 * s * big;
  if (o.k === 'tre') spiral(g, cx + sway, top + s * 0.05, s * 0.22, 2.2, s * 0.035, 'rgba(255,230,150,.75)', t * 0.4 + X);
  if (o.k === 'eik') {
    const tri = (x, y, r, d) => { if (d === 0) { poly(g, [x, y - r, x + r * 0.87, y + r * 0.5, x - r * 0.87, y + r * 0.5], 'rgba(220,255,240,.45)'); return; }
      tri(x, y - r / 2, r / 2, d - 1); tri(x - r * 0.43, y + r / 4, r / 2, d - 1); tri(x + r * 0.43, y + r / 4, r / 2, d - 1); };
    tri(cx + sway, top + s * 0.38, s * 0.26, 2);
  }
  if (o.k === 'selje') {
    for (let i = 0; i < 9; i++) {
      const ax = cx + (i - 4) * s * 0.1 + sway, ay = by - s * 0.7 - Math.abs(i - 4) * s * 0.04;
      ln(g, ax, ay, ax + Math.sin(t * 1.5 + i) * s * 0.04, ay + s * (0.42 - Math.abs(i - 4) * 0.03), s * 0.035, '#c8ef5a');
    }
    for (let i = 0; i < 4; i++) { const fx = cx + (i - 1.5) * s * 0.2 + sway, fy = by - s * (0.55 + (i % 2) * 0.2); ell(g, fx, fy, s * 0.04, s * 0.08, '#ff8a3d'); circ(g, fx, fy - s * 0.02, s * 0.012, '#5a2a10'); }
  }
  if (o.k === 'barlind')
    for (let i = 0; i < 6; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7 + X);
      circ(g, cx + Math.cos(i * 2.1 + X) * s * 0.3 + sway, by - s * (0.85 + Math.sin(i * 1.3) * 0.25) * big, s * 0.025, `rgba(255,255,255,${a})`);
    }
}
function drawRock(g, o, X, Y, sx, sy, s, t) {
  const st = ROCKS[o.k], cx = sx + s * 0.5, by = sy + s * 0.88, dep = o.dep && tickNo < o.dep;
  ell(g, cx + s * 0.1, by, s * 0.44, s * 0.15, 'rgba(30,0,50,.25)');
  const sc = dep ? 0.75 : 1;
  const pts = [-0.4, 0, -0.36, -0.36, -0.1, -0.56, 0.22, -0.5, 0.4, -0.26, 0.42, 0];
  poly(g, pts.map((v, i) => (i % 2 ? by + v * s * sc : cx + v * s * sc)), '#6f6488');
  poly(g, [-0.36, -0.36, -0.1, -0.56, 0.22, -0.5, 0.1, -0.3, -0.2, -0.22].map((v, i) => (i % 2 ? by + v * s * sc : cx + v * s * sc)), '#a99cc4');
  poly(g, [0.1, -0.3, 0.22, -0.5, 0.4, -0.26, 0.42, 0, 0.15, 0].map((v, i) => (i % 2 ? by + v * s * sc : cx + v * s * sc)), '#564a70');
  if (dep) return;
  const spots = [[-0.18, -0.3], [0.05, -0.42], [0.22, -0.18], [-0.05, -0.12], [0.28, -0.36]];
  spots.forEach(([dx, dy], i) => {
    circ(g, cx + dx * s, by + dy * s, s * 0.055, st.c);
    circ(g, cx + (dx - 0.015) * s, by + (dy - 0.02) * s, s * 0.02, 'rgba(255,255,255,.7)');
    if (o.k === 'gull' && Math.sin(t * 4 + i * 2) > 0.8) glow(g, cx + dx * s, by + dy * s, s * 0.12, '#fff3a0', 0.8);
  });
}
function drawWallLike(g, X, Y, sx, sy, s, h, top, front, mat) {
  const same = (x, y) => { if (mat === 'cliff') return getT(x, y) === T.CLIFF; const o = getO(x, y); return o && o.t === 'wall'; };
  const below = same(X, Y + 1);
  const H = s * h;
  if (!below) {
    g.fillStyle = front; g.fillRect(sx, sy + s - H, s + 0.5, H + 0.5);
    if (mat === 'stone') {
      g.strokeStyle = 'rgba(40,20,60,.45)'; g.lineWidth = 1;
      for (let r = 0; r < 3; r++) {
        const yy = sy + s - H + (r + 1) * H / 3;
        ln(g, sx, yy, sx + s, yy, 1, 'rgba(40,20,60,.4)');
        const off = r % 2 ? s / 2 : s / 4;
        ln(g, sx + off, yy - H / 3, sx + off, yy, 1, 'rgba(40,20,60,.4)');
      }
    } else if (mat === 'wood') {
      for (let i = 1; i < 4; i++) ln(g, sx + i * s / 4, sy + s - H, sx + i * s / 4, sy + s, 1, 'rgba(60,20,10,.45)');
      if ((X * 7 + Y) % 5 === 0) spiral(g, sx + s / 2, sy + s - H / 2, H * 0.3, 2, 1.5, 'rgba(255,220,120,.6)');
    } else {
      for (let i = 0; i < 3; i++) { const xx = sx + s * (0.2 + i * 0.3 + hash2(X, Y + i) * 0.1); ln(g, xx, sy + s - H, xx + s * 0.05, sy + s, 1.2, 'rgba(30,10,50,.45)'); }
    }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(sx, sy + s - 3, s + 0.5, 3);
  }
  g.fillStyle = top; g.fillRect(sx, sy - H, s + 0.5, s + 0.5);
  if (mat === 'cliff') {
    const k = hash2(X, Y);
    circ(g, sx + s * (0.25 + k * 0.5), sy - H + s * (0.3 + k * 0.3), s * 0.12, 'rgba(255,255,255,.08)');
    if (getT(X, Y) === T.CLIFF && Y < 34 && X > 85) { g.fillStyle = 'rgba(240,235,255,.75)'; g.fillRect(sx, sy - H, s + 0.5, s * 0.35); }
  }
  g.strokeStyle = 'rgba(30,10,50,.5)'; g.lineWidth = 1.5;
  if (!same(X, Y - 1)) ln(g, sx, sy - H, sx + s, sy - H, 1.5, 'rgba(255,255,255,.25)');
  if (!same(X - 1, Y)) ln(g, sx, sy - H, sx, sy + s - (below ? 0 : H), 1.5, 'rgba(30,10,50,.45)');
  if (!same(X + 1, Y)) ln(g, sx + s, sy - H, sx + s, sy + s - (below ? 0 : H), 1.5, 'rgba(30,10,50,.45)');
}
function drawFlame(g, x, by, w, h, t, k = 0) {
  const f = 1 + Math.sin(t * 14 + k) * 0.08 + Math.sin(t * 23 + k * 2) * 0.05;
  const L = [['#ff3d8b', 1], ['#ff8a3d', 0.75], ['#ffe066', 0.5], ['#fff8e0', 0.25]];
  for (const [c, sc] of L) {
    const ww = w * sc, hh = h * sc * f;
    g.beginPath(); g.moveTo(x - ww, by);
    g.quadraticCurveTo(x - ww * 1.1, by - hh * 0.5, x + Math.sin(t * 9 + k) * ww * 0.3, by - hh);
    g.quadraticCurveTo(x + ww * 1.1, by - hh * 0.5, x + ww, by);
    g.closePath(); g.fillStyle = c; g.fill();
  }
}
function drawObj(g, o, X, Y, sx, sy, s, t) {
  const cx = sx + s * 0.5, by = sy + s * 0.9;
  switch (o.t) {
    case 'tree': return drawTree(g, o, X, Y, sx, sy, s, t);
    case 'rock': return drawRock(g, o, X, Y, sx, sy, s, t);
    case 'wall': return o.m === 'stone' ? drawWallLike(g, X, Y, sx, sy, s, 0.8, '#b8a8cc', '#7a6a96', 'stone') : drawWallLike(g, X, Y, sx, sy, s, 0.8, '#c88a5a', '#8a5232', 'wood');
    case 'booth': case 'counter': {
      const top = o.t === 'booth' ? '#2aa08f' : '#e0a030';
      fillRR(g, sx + 1, sy + s * 0.15, s - 2, s * 0.75, s * 0.06, '#8a5232');
      g.fillStyle = top; g.fillRect(sx + 1, sy + s * 0.05, s - 2, s * 0.22);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(sx + 1, sy + s * 0.05, s - 2, s * 0.05);
      if (o.t === 'booth' && X % 2 === 0) { fillRR(g, cx - s * 0.18, sy + s * 0.42, s * 0.36, s * 0.24, 3, '#ffd23f'); g.fillStyle = '#3a1a4a'; g.font = `bold ${Math.round(s * 0.2)}px sans-serif`; g.textAlign = 'center'; g.fillText('23', cx, sy + s * 0.61); }
      if (o.t === 'counter') { circ(g, cx - s * 0.2, sy + s * 0.1, s * 0.08, '#ff5fa2'); fillRR(g, cx + s * 0.05, sy - s * 0.04, s * 0.14, s * 0.14, 2, '#fff0d8'); }
      return;
    }
    case 'furnace': {
      ell(g, cx + s * 0.1, by, s * 0.5, s * 0.16, 'rgba(30,0,50,.3)');
      fillRR(g, sx + s * 0.08, sy - s * 0.4, s * 0.84, s * 1.25, s * 0.15, '#7a6a96');
      fillRR(g, sx + s * 0.08, sy - s * 0.4, s * 0.84, s * 0.3, s * 0.15, '#a99cc4');
      fillRR(g, cx - s * 0.25, sy + s * 0.2, s * 0.5, s * 0.45, s * 0.2, '#2a0a1a');
      glow(g, cx, sy + s * 0.45, s * 0.55, '#ff6a3d', 0.55 + Math.sin(t * 6) * 0.15);
      drawFlame(g, cx, sy + s * 0.62, s * 0.18, s * 0.3, t, X);
      return;
    }
    case 'anvil': {
      ell(g, cx + s * 0.1, by, s * 0.4, s * 0.13, 'rgba(30,0,50,.3)');
      fillRR(g, cx - s * 0.18, by - s * 0.3, s * 0.36, s * 0.3, 3, '#7a4a2a');
      poly(g, [cx - s * 0.38, by - s * 0.52, cx + s * 0.38, by - s * 0.52, cx + s * 0.2, by - s * 0.36, cx - s * 0.12, by - s * 0.36], '#3a3a48');
      poly(g, [cx - s * 0.38, by - s * 0.52, cx + s * 0.38, by - s * 0.52, cx + s * 0.34, by - s * 0.56, cx - s * 0.3, by - s * 0.58], '#6a6a7a');
      return;
    }
    case 'range': {
      ell(g, cx + s * 0.1, by, s * 0.5, s * 0.15, 'rgba(30,0,50,.3)');
      fillRR(g, sx + s * 0.08, sy + s * 0.05, s * 0.84, s * 0.85, s * 0.08, '#3a3248');
      fillRR(g, sx + s * 0.08, sy - s * 0.05, s * 0.84, s * 0.25, s * 0.08, '#5a5068');
      fillRR(g, cx - s * 0.22, sy + s * 0.4, s * 0.44, s * 0.28, 4, '#1a0a14');
      glow(g, cx, sy + s * 0.55, s * 0.35, '#ff6a3d', 0.5 + Math.sin(t * 5) * 0.1);
      ell(g, cx, sy + s * 0.02, s * 0.2, s * 0.08, '#c77dff');
      for (let i = 0; i < 2; i++) { const k = (t * 0.6 + i * 0.5) % 1; circ(g, cx + Math.sin(k * 6 + i) * s * 0.06, sy - s * (0.05 + k * 0.5), s * 0.05 * (1 - k), `rgba(255,255,255,${0.5 * (1 - k)})`); }
      return;
    }
    case 'altar': {
      ell(g, cx + s * 0.1, by, s * 0.5, s * 0.15, 'rgba(30,0,50,.3)');
      fillRR(g, sx + s * 0.05, sy + s * 0.3, s * 0.9, s * 0.6, s * 0.08, '#d8cce8');
      fillRR(g, sx + s * 0.05, sy + s * 0.2, s * 0.9, s * 0.2, s * 0.08, '#f4ecff');
      const p = 0.5 + 0.5 * Math.sin(t * 2 + X);
      glow(g, cx, sy - s * 0.05, s * (0.5 + p * 0.2), '#c77dff', 0.6);
      poly(g, [cx, sy - s * 0.45, cx + s * 0.16, sy - s * 0.1, cx, sy + s * 0.22, cx - s * 0.16, sy - s * 0.1], '#a46bff');
      poly(g, [cx, sy - s * 0.45, cx + s * 0.16, sy - s * 0.1, cx, sy - s * 0.05], '#e6d0ff');
      spiral(g, cx, sy + s * 0.6, s * 0.18, 2, 1.5, 'rgba(120,60,180,.6)', t);
      return;
    }
    case 'fire': case 'campfire': {
      ell(g, cx, by - s * 0.05, s * 0.36, s * 0.12, 'rgba(0,0,0,.25)');
      if (o.t === 'campfire') for (let i = 0; i < 8; i++) circ(g, cx + Math.cos(i * 0.785) * s * 0.32, by - s * 0.1 + Math.sin(i * 0.785) * s * 0.12, s * 0.07, '#8a7a9a');
      ln(g, cx - s * 0.25, by - s * 0.05, cx + s * 0.25, by - s * 0.18, s * 0.09, '#6a3a2a');
      ln(g, cx + s * 0.25, by - s * 0.05, cx - s * 0.25, by - s * 0.18, s * 0.09, '#7a4a2a');
      glow(g, cx, by - s * 0.3, s * 0.9, '#ff8a3d', 0.35 + Math.sin(t * 7 + X) * 0.06);
      drawFlame(g, cx, by - s * 0.1, s * 0.22, s * 0.6, t, X * 3 + Y);
      return;
    }
    case 'sign': {
      ell(g, cx + s * 0.08, by, s * 0.25, s * 0.08, 'rgba(30,0,50,.25)');
      ln(g, cx, by, cx, by - s * 0.75, s * 0.08, '#6a3a2a');
      fillRR(g, cx - s * 0.36, by - s * 0.9, s * 0.72, s * 0.32, 3, '#e0a030');
      ln(g, cx - s * 0.25, by - s * 0.78, cx + s * 0.2, by - s * 0.78, 1.5, '#6a3a2a');
      ln(g, cx - s * 0.25, by - s * 0.69, cx + s * 0.1, by - s * 0.69, 1.5, '#6a3a2a');
      return;
    }
    case 'well': {
      ell(g, cx + s * 0.1, by, s * 0.5, s * 0.17, 'rgba(30,0,50,.3)');
      ell(g, cx, by - s * 0.25, s * 0.44, s * 0.28, '#8a7aa8');
      ell(g, cx, by - s * 0.3, s * 0.44, s * 0.25, '#b8a8cc');
      ell(g, cx, by - s * 0.3, s * 0.32, s * 0.17, '#2ec4d6');
      spiral(g, cx, by - s * 0.3, s * 0.28, 2.5, 1.5, 'rgba(255,255,255,.7)', -t * 1.5);
      ln(g, cx - s * 0.4, by - s * 0.3, cx - s * 0.4, by - s * 1.1, s * 0.06, '#6a3a2a');
      ln(g, cx + s * 0.4, by - s * 0.3, cx + s * 0.4, by - s * 1.1, s * 0.06, '#6a3a2a');
      poly(g, [cx - s * 0.55, by - s * 1.05, cx, by - s * 1.4, cx + s * 0.55, by - s * 1.05], '#d13b7a');
      return;
    }
    case 'lamp': {
      ell(g, cx + s * 0.08, by, s * 0.2, s * 0.07, 'rgba(30,0,50,.25)');
      ln(g, cx, by, cx, by - s * 0.8, s * 0.07, '#3a2a4a');
      const hue = (t * 30 + X * 40) % 360;
      glow(g, cx, by - s * 1.05, s * 0.6, '#ff6bb5', 0.35);
      fillRR(g, cx - s * 0.13, by - s * 1.35, s * 0.26, s * 0.55, s * 0.12, hsl(hue, 80, 55, 0.85));
      for (let i = 0; i < 3; i++) { const k = (Math.sin(t * 0.8 + i * 2.1 + X) + 1) / 2; circ(g, cx + (i - 1) * s * 0.05, by - s * (0.88 + k * 0.38), s * 0.055, hsl(hue + 120, 90, 70)); }
      fillRR(g, cx - s * 0.1, by - s * 1.4, s * 0.2, s * 0.08, 2, '#3a2a4a');
      return;
    }
    case 'crate': {
      ell(g, cx + s * 0.1, by, s * 0.4, s * 0.13, 'rgba(30,0,50,.25)');
      fillRR(g, sx + s * 0.15, sy + s * 0.15, s * 0.7, s * 0.72, 3, '#b8783a');
      g.strokeStyle = '#6a3a1a'; g.lineWidth = 2; g.strokeRect(sx + s * 0.15, sy + s * 0.15, s * 0.7, s * 0.72);
      ln(g, sx + s * 0.15, sy + s * 0.15, sx + s * 0.85, sy + s * 0.87, 2, '#6a3a1a');
      return;
    }
    case 'barrel': {
      ell(g, cx + s * 0.1, by, s * 0.34, s * 0.12, 'rgba(30,0,50,.25)');
      fillRR(g, cx - s * 0.28, sy + s * 0.1, s * 0.56, s * 0.8, s * 0.2, '#9a5a32');
      ell(g, cx, sy + s * 0.12, s * 0.28, s * 0.1, '#c07a4a');
      ln(g, cx - s * 0.28, sy + s * 0.35, cx + s * 0.28, sy + s * 0.35, 2, '#3a3a48');
      ln(g, cx - s * 0.28, sy + s * 0.7, cx + s * 0.28, sy + s * 0.7, 2, '#3a3a48');
      return;
    }
    case 'table': case 'bench': {
      ell(g, cx + s * 0.1, by, s * 0.45, s * 0.12, 'rgba(30,0,50,.25)');
      fillRR(g, sx + s * 0.1, sy + s * 0.3, s * 0.8, s * 0.3, 3, '#b8783a');
      ln(g, sx + s * 0.2, sy + s * 0.6, sx + s * 0.2, by, s * 0.07, '#6a3a1a');
      ln(g, sx + s * 0.8, sy + s * 0.6, sx + s * 0.8, by, s * 0.07, '#6a3a1a');
      if (o.t === 'table') { ell(g, cx - s * 0.12, sy + s * 0.38, s * 0.1, s * 0.05, '#fff'); circ(g, cx + s * 0.18, sy + s * 0.36, s * 0.06, '#ff5fa2'); }
      return;
    }
    case 'fence': {
      const f = (x, y) => { const q = getO(x, y); return q && q.t === 'fence'; };
      ell(g, cx + s * 0.05, by, s * 0.12, s * 0.05, 'rgba(30,0,50,.2)');
      if (f(X + 1, Y)) { ln(g, cx, sy + s * 0.45, sx + s * 1.5, sy + s * 0.45, s * 0.07, '#a86a3a'); ln(g, cx, sy + s * 0.7, sx + s * 1.5, sy + s * 0.7, s * 0.07, '#a86a3a'); }
      if (f(X, Y + 1)) { ln(g, cx, sy + s * 0.5, cx, sy + s * 1.5, s * 0.07, '#a86a3a'); }
      fillRR(g, cx - s * 0.06, sy + s * 0.25, s * 0.12, s * 0.65, 2, '#7a4a2a');
      return;
    }
    case 'bush': {
      ell(g, cx + s * 0.1, by, s * 0.4, s * 0.13, 'rgba(30,0,50,.25)');
      circ(g, cx - s * 0.18, by - s * 0.3, s * 0.24, '#2a7a5a'); circ(g, cx + s * 0.18, by - s * 0.28, s * 0.24, '#2a7a5a'); circ(g, cx, by - s * 0.45, s * 0.26, '#3aa07a');
      circ(g, cx - s * 0.08, by - s * 0.52, s * 0.1, '#8af0c0');
      for (let i = 0; i < 4; i++) circ(g, cx + Math.cos(i * 1.7 + X) * s * 0.22, by - s * 0.35 + Math.sin(i * 2.3) * s * 0.12, s * 0.04, '#ff5fa2');
      return;
    }
    case 'boulder': {
      ell(g, cx + s * 0.1, by, s * 0.42, s * 0.14, 'rgba(30,0,50,.25)');
      ell(g, cx, by - s * 0.25, s * 0.4, s * 0.3, '#7a6a96'); ell(g, cx - s * 0.08, by - s * 0.33, s * 0.26, s * 0.18, '#a99cc4');
      if (o.snow) ell(g, cx - s * 0.04, by - s * 0.48, s * 0.26, s * 0.09, '#f4f0ff');
      return;
    }
    case 'pine': {
      ell(g, cx + s * 0.12, by, s * 0.35, s * 0.12, 'rgba(30,0,50,.25)');
      ln(g, cx, by, cx, by - s * 0.3, s * 0.1, '#4a3a5a');
      for (let i = 0; i < 3; i++) {
        const w = s * (0.42 - i * 0.1), yb = by - s * (0.2 + i * 0.32);
        poly(g, [cx - w, yb, cx, yb - s * 0.5, cx + w, yb], i % 2 ? '#3fb8c8' : '#2a8aa8');
        poly(g, [cx - w * 0.2, yb - s * 0.05, cx, yb - s * 0.5, cx + w * 0.4, yb - s * 0.1], 'rgba(220,255,255,.5)');
        if (o.snow) poly(g, [cx - w * 0.45, yb - s * 0.28, cx, yb - s * 0.5, cx + w * 0.45, yb - s * 0.28], '#f4f0ff');
      }
      return;
    }
    case 'deadtree': {
      ell(g, cx + s * 0.1, by, s * 0.3, s * 0.1, 'rgba(0,0,0,.25)');
      g.lineCap = 'round';
      ln(g, cx, by, cx, by - s * 0.9, s * 0.1, '#5a5a6a');
      ln(g, cx, by - s * 0.5, cx - s * 0.35, by - s * 0.85, s * 0.06, '#5a5a6a');
      ln(g, cx, by - s * 0.65, cx + s * 0.32, by - s * 1.05, s * 0.06, '#5a5a6a');
      ln(g, cx - s * 0.35, by - s * 0.85, cx - s * 0.45, by - s * 1.05, s * 0.04, '#5a5a6a');
      glow(g, cx + s * 0.32, by - s * 1.05, s * 0.18, '#9dff6a', 0.4 + Math.sin(t * 3 + X) * 0.3);
      return;
    }
    case 'grave': {
      ell(g, cx + s * 0.1, by, s * 0.32, s * 0.1, 'rgba(0,0,0,.25)');
      rr(g, cx - s * 0.24, by - s * 0.75, s * 0.48, s * 0.75, s * 0.24); g.fillStyle = '#8a8aa0'; g.fill();
      rr(g, cx - s * 0.24, by - s * 0.75, s * 0.2, s * 0.75, s * 0.1); g.fillStyle = '#a8a8c0'; g.fill();
      spiral(g, cx, by - s * 0.45, s * 0.13, 1.6, 1.5, '#4a4a60');
      return;
    }
    case 'tent': {
      ell(g, cx + s * 0.1, by, s * 0.55, s * 0.15, 'rgba(0,0,0,.25)');
      poly(g, [cx - s * 0.55, by, cx, by - s * 1.0, cx + s * 0.55, by], '#c0602a');
      poly(g, [cx - s * 0.18, by, cx, by - s * 1.0, cx + s * 0.18, by], '#ffd23f');
      poly(g, [cx - s * 0.12, by, cx, by - s * 0.45, cx + s * 0.12, by], '#2a1a10');
      return;
    }
    case 'hay': {
      ell(g, cx + s * 0.1, by, s * 0.42, s * 0.13, 'rgba(0,0,0,.25)');
      fillRR(g, sx + s * 0.1, sy + s * 0.25, s * 0.8, s * 0.62, s * 0.18, '#e8c24a');
      for (let i = 0; i < 5; i++) ln(g, sx + s * (0.18 + i * 0.15), sy + s * 0.3, sx + s * (0.2 + i * 0.15), sy + s * 0.82, 1, 'rgba(140,100,20,.6)');
      return;
    }
    case 'scarecrow': {
      ln(g, cx, by, cx, by - s * 1.0, s * 0.07, '#6a3a1a'); ln(g, cx - s * 0.4, by - s * 0.7, cx + s * 0.4, by - s * 0.7, s * 0.06, '#6a3a1a');
      fillRR(g, cx - s * 0.2, by - s * 0.8, s * 0.4, s * 0.4, 4, '#d13b7a');
      circ(g, cx, by - s * 1.0, s * 0.14, '#e8c24a'); poly(g, [cx - s * 0.22, by - s * 1.05, cx, by - s * 1.35, cx + s * 0.22, by - s * 1.05], '#7a3fbf');
      return;
    }
    case 'crop': {
      for (let i = 0; i < 3; i++) { const x = sx + s * (0.2 + i * 0.3), sw = Math.sin(t * 1.5 + X + i) * s * 0.03; ln(g, x, sy + s * 0.85, x + sw, sy + s * 0.3, 1.5, '#7a8a2a'); ell(g, x + sw, sy + s * 0.3, s * 0.04, s * 0.1, '#ffd23f'); }
      return;
    }
    case 'reed': {
      for (let i = 0; i < 3; i++) { const x = sx + s * (0.3 + i * 0.2), sw = Math.sin(t * 1.3 + X * 2 + i) * s * 0.04; ln(g, x, sy + s * 0.9, x + sw, sy + s * 0.2, 1.4, '#4a8a5a'); ell(g, x + sw, sy + s * 0.25, s * 0.03, s * 0.09, '#7a4a3a'); }
      return;
    }
    case 'shroom': {
      const cols = ['#6be4ff', '#ff5fa2', '#ffd23f', '#9dff6a'], c = cols[Math.floor((o.h || 0) * 4)];
      const p = 0.5 + 0.5 * Math.sin(t * 2 + X * 1.3 + Y);
      glow(g, cx, sy + s * 0.6, s * 0.45, c, 0.25 + p * 0.25);
      for (let i = 0; i < 3; i++) {
        const x = sx + s * (0.3 + i * 0.2), yb = sy + s * (0.85 - (i % 2) * 0.12), hh = s * (0.18 + (i % 2) * 0.08);
        ln(g, x, yb, x, yb - hh, s * 0.05, '#f4ecd8');
        g.beginPath(); g.arc(x, yb - hh, s * 0.09, Math.PI, 0); g.closePath(); g.fillStyle = c; g.fill();
        circ(g, x - s * 0.03, yb - hh - s * 0.04, s * 0.015, '#fff');
      }
      return;
    }
    case 'bigshroom': {
      const cols = ['#ff5fa2', '#7a3fbf', '#ff8a3d', '#2ec4b6'], c = cols[Math.floor((o.h || 0) * 4)];
      const br = 1 + Math.sin(t * 1.2 + X) * 0.03;
      ell(g, cx + s * 0.15, by, s * 0.6, s * 0.18, 'rgba(30,0,50,.28)');
      fillRR(g, cx - s * 0.14, by - s * 0.9, s * 0.28, s * 0.9, s * 0.1, '#f4ecd8');
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(cx + s * 0.03, by - s * 0.88, s * 0.1, s * 0.86);
      glow(g, cx, by - s * 1.05, s * 1.1, c, 0.3);
      g.beginPath(); g.ellipse(cx, by - s * 0.95, s * 0.62 * br, s * 0.5 * br, 0, Math.PI, 0); g.closePath(); g.fillStyle = c; g.fill();
      ell(g, cx, by - s * 0.95, s * 0.62 * br, s * 0.1, shade(c, -0.35));
      for (const [dx, dy, r] of [[-0.3, -1.1, 0.07], [0.1, -1.3, 0.09], [0.32, -1.05, 0.06], [-0.05, -1.08, 0.05]]) circ(g, cx + dx * s, by + dy * s, r * s, 'rgba(255,255,255,.85)');
      return;
    }
  }
}
function drawFishSpot(g, X, Y, sx, sy, s, t) {
  const cx = sx + s * 0.5, cy = sy + s * 0.5;
  for (let i = 0; i < 3; i++) {
    const k = ((t * 0.7 + i / 3 + X * 0.13) % 1);
    g.beginPath(); g.ellipse(cx, cy, s * 0.1 + k * s * 0.38, (s * 0.1 + k * s * 0.38) * 0.55, 0, 0, TAU);
    g.lineWidth = 2; g.strokeStyle = hsl(t * 60 + i * 120, 90, 85, 0.8 * (1 - k)); g.stroke();
  }
  const j = (t * 0.5 + X * 0.37) % 3;
  if (j < 0.4) { const k = j / 0.4; ell(g, cx + (k - 0.5) * s * 0.5, cy - Math.sin(k * Math.PI) * s * 0.35, s * 0.08, s * 0.035, '#ffd0f0'); }
  circ(g, cx + Math.sin(t * 2 + X) * s * 0.15, cy + Math.cos(t * 1.7 + Y) * s * 0.1, s * 0.03, 'rgba(255,255,255,.8)');
}

/* ---------- figurer ---------- */
function armRect(g, x, y, ang, len, w, col, hand) {
  g.save(); g.translate(x, y); g.rotate(ang);
  fillRR(g, -w / 2, 0, w, len, w / 2, col);
  if (hand) circ(g, 0, len, w * 0.6, hand);
  g.restore();
}
function drawWeapon(g, kind, c, d, u, t, extra) {
  // drawn in arm-local frame: hand at origin, pointing along +y
  switch (kind) {
    case 'sword': case 'dagger': {
      const L = kind === 'sword' ? u * 0.5 : u * 0.3;
      if (extra && extra.glow) glow(g, 0, L * 0.6, L * 0.7, '#9af0ff', 0.45);
      poly(g, [-u * 0.035, u * 0.06, u * 0.035, u * 0.06, u * 0.02, L, 0, L + u * 0.06, -u * 0.02, L], c);
      ln(g, 0, u * 0.08, 0, L, u * 0.012, d);
      ln(g, -u * 0.09, u * 0.05, u * 0.09, u * 0.05, u * 0.04, '#ffd23f');
      ln(g, 0, -u * 0.04, 0, u * 0.03, u * 0.045, '#5a3a2a');
      return;
    }
    case 'axe': ln(g, 0, -u * 0.05, 0, u * 0.42, u * 0.045, '#8a5a32'); poly(g, [0, u * 0.3, u * 0.18, u * 0.24, u * 0.2, u * 0.44, 0, u * 0.4], c); return;
    case 'pick': ln(g, 0, -u * 0.05, 0, u * 0.42, u * 0.045, '#8a5a32'); g.beginPath(); g.moveTo(-u * 0.2, u * 0.32); g.quadraticCurveTo(0, u * 0.44, u * 0.2, u * 0.32); g.lineWidth = u * 0.05; g.strokeStyle = c; g.stroke(); return;
    case 'hammer': ln(g, 0, 0, 0, u * 0.3, u * 0.04, '#8a5a32'); fillRR(g, -u * 0.08, u * 0.26, u * 0.16, u * 0.1, 2, '#5a5a6a'); return;
    case 'rod': ln(g, 0, 0, 0, u * 0.85, u * 0.03, '#a86a3a'); return;
    case 'club': fillRR(g, -u * 0.06, -u * 0.05, u * 0.12, u * 0.55, u * 0.06, '#7a5a3a'); circ(g, 0, u * 0.48, u * 0.11, '#8a6a4a'); return;
  }
}
const HUMAN_ACTS = { atk: 1, chop: 1, mine: 1, smith: 1 };
function drawHuman(g, fx, fy, u, L, st) {
  const face = st.face || 'down', t = st.t || 0;
  if (face === 'left') { const s2 = Object.assign({}, st, { face: 'right' }); g.save(); g.translate(fx, 0); g.scale(-1, 1); drawHuman(g, 0, fy, u, L, s2); g.restore(); st._tip = s2._tip; return; }
  const side = face === 'right', back = face === 'up';
  const walking = st.walk >= 0, ph = walking ? st.walk : 0;
  const bob = walking ? Math.abs(Math.sin(ph * TAU)) * u * 0.035 : Math.sin(t * 2) * u * 0.006;
  const lift = L.float || st.float ? u * (0.2 + Math.sin(t * 2.2) * 0.05) : 0;
  ell(g, fx, fy - u * 0.02, u * (lift ? 0.18 : 0.24), u * (lift ? 0.06 : 0.085), 'rgba(30,0,50,.28)');
  if (lift) glow(g, fx, fy - u * 0.05, u * 0.3, '#c77dff', 0.3);
  const y0 = fy - lift - bob;
  const legH = u * 0.27, torsoH = u * 0.32, torsoW = side ? u * 0.25 : u * 0.34, headR = u * 0.155;
  const hipY = y0 - legH, shY = hipY - torsoH, headY = shY - headR * 0.8;
  const swing = walking ? Math.sin(ph * TAU) : 0;
  const skin = L.skin, shirt = st.body ? st.body.c : L.shirt, pants = L.pants;
  // weapon arm angle
  const wSign = back ? 1 : side ? 1 : -1;
  let wAng = wSign * -swing * 0.45, oAng = -wSign * -swing * 0.45 * (side ? -1 : 1);
  if (st.act && HUMAN_ACTS[st.act]) {
    const e = st.actT < 0.55 ? (st.actT / 0.55) : 1 - (st.actT - 0.55) / 0.45 * 0.15;
    const k = st.actT < 0.55 ? 1 - e : e;
    wAng = wSign * (2.6 - 3.0 * (1 - k));
  } else if (st.act === 'fish') wAng = wSign * (side ? -1.2 : 1.9);
  else if (st.act === 'cook') { wAng = wSign * 0.9; oAng = -wSign * 0.9; }
  else if (st.act === 'flute' || L.flute) { wAng = wSign * 1.9; oAng = -wSign * 1.6; }
  const armL = u * 0.27, armW = u * 0.085;
  const shoulderX = torsoW / 2 + u * 0.02;
  const wX = side ? fx + u * 0.02 : fx + (back ? -shoulderX : shoulderX);
  const oX = side ? fx - u * 0.02 : fx + (back ? shoulderX : -shoulderX);
  const wpn = st.wpn;
  const drawWpnArm = () => {
    armRect(g, wX, shY + u * 0.03, wAng, armL, armW, shirt, skin);
    if (wpn) {
      g.save(); g.translate(wX, shY + u * 0.03); g.rotate(wAng); g.translate(0, armL);
      g.rotate(st.act === 'fish' ? 0 : wSign * -0.6);
      drawWeapon(g, wpn.kind, wpn.c, wpn.d, u, t, wpn);
      if (st.act === 'fish') { const M = g.getTransform(); st._tip = [M.c * u * 0.85 + M.e, M.d * u * 0.85 + M.f]; }
      g.restore();
    }
  };
  const drawShield = () => {
    if (!st.shield) return;
    const sx = oX + (side ? -u * 0.05 : back ? u * 0.04 : -u * 0.04), sy = shY + u * 0.2;
    rr(g, sx - u * 0.13, sy - u * 0.14, u * 0.26, u * 0.3, u * 0.12); g.fillStyle = st.shield.c; g.fill();
    g.lineWidth = u * 0.03; g.strokeStyle = st.shield.d; g.stroke();
    circ(g, sx, sy, u * 0.045, '#ffd23f');
  };
  const drawCape = () => { if (!L.cape) return; if (L.capeGlow) glow(g, fx, (shY + y0) / 2, torsoW * 1.3, L.cape, 0.35 + 0.15 * Math.sin(t * 2.5)); poly(g, [fx - torsoW * 0.55, shY, fx + torsoW * 0.55, shY, fx + torsoW * 0.75 + Math.sin(t * 2) * u * 0.02, y0 - u * 0.05, fx - torsoW * 0.75, y0 - u * 0.05], L.cape); };
  // behind body
  if (!back) drawCape();
  if (back) { drawWpnArm(); }
  if (side) drawShield(); else if (back) drawShield();
  if (side) armRect(g, oX, shY + u * 0.03, oAng, armL, armW, shade(shirt, -0.25), shade(skin, -0.15));
  // legs
  const legW = u * 0.1;
  if (side) {
    fillRR(g, fx - legW / 2 + swing * u * 0.08, hipY, legW, legH, legW / 2, shade(pants, -0.2));
    fillRR(g, fx - legW / 2 - swing * u * 0.08, hipY, legW, legH, legW / 2, pants);
    ell(g, fx + swing * u * 0.08 + u * 0.03, y0 - u * 0.015, u * 0.07, u * 0.035, '#2a1a20');
    ell(g, fx - swing * u * 0.08 + u * 0.03, y0 - u * 0.015, u * 0.07, u * 0.035, '#2a1a20');
  } else {
    const la = Math.max(0, swing) * u * 0.05, lb = Math.max(0, -swing) * u * 0.05;
    fillRR(g, fx - u * 0.13, hipY, legW, legH - la, legW / 2, pants);
    fillRR(g, fx + u * 0.03, hipY, legW, legH - lb, legW / 2, shade(pants, -0.15));
    ell(g, fx - u * 0.08, y0 - la - u * 0.015, u * 0.06, u * 0.035, '#2a1a20');
    ell(g, fx + u * 0.08, y0 - lb - u * 0.015, u * 0.06, u * 0.035, '#2a1a20');
  }
  // torso
  fillRR(g, fx - torsoW / 2, shY, torsoW, torsoH + u * 0.02, u * 0.08, shirt);
  g.save(); rr(g, fx - torsoW / 2, shY, torsoW, torsoH + u * 0.02, u * 0.08); g.clip();
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(fx + torsoW * 0.15, shY, torsoW, torsoH + u * 0.02);
  g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(fx - torsoW / 2, shY, torsoW * 0.25, torsoH);
  if (st.body) { ln(g, fx - torsoW / 2, shY + torsoH * 0.4, fx + torsoW / 2, shY + torsoH * 0.4, 1.2, st.body.d); ln(g, fx - torsoW / 2, shY + torsoH * 0.7, fx + torsoW / 2, shY + torsoH * 0.7, 1.2, st.body.d); }
  else if (!side && !back) spiral(g, fx, shY + torsoH * 0.45, torsoH * 0.22, 1.6, 1.2, 'rgba(255,255,255,.35)');
  if (L.apron && !back) { g.fillStyle = L.apron; g.fillRect(fx - torsoW * 0.38, shY + torsoH * 0.35, torsoW * (side ? 0.6 : 0.76), torsoH * 0.9); }
  g.restore();
  g.fillStyle = '#3a2018'; g.fillRect(fx - torsoW / 2, hipY - u * 0.03, torsoW, u * 0.04);
  if (st.body) { circ(g, fx - torsoW / 2, shY + u * 0.04, u * 0.07, st.body.c); if (!side) circ(g, fx + torsoW / 2, shY + u * 0.04, u * 0.07, st.body.c); }
  // off arm (front) + shield when facing down
  if (!side) armRect(g, oX, shY + u * 0.03, oAng, armL, armW, shade(shirt, back ? -0.1 : 0), skin);
  if (!side && !back) drawShield();
  // head
  const hx = fx + (side ? u * 0.02 : 0);
  if (L.style === 'long' && !back) poly(g, [hx - headR * 1.05, headY - headR * 0.2, hx + headR * 1.05, headY - headR * 0.2, hx + headR * 1.0, headY + headR * 1.6, hx - headR * 1.0, headY + headR * 1.6], L.hair);
  circ(g, hx, headY, headR, skin);
  circ(g, hx + headR * 0.35, headY + headR * 0.2, headR * 0.75, 'rgba(0,0,0,.08)');
  if (back) {
    if (L.style !== 'bald') { circ(g, hx, headY - headR * 0.05, headR * 1.03, L.hair); if (L.style === 'long') fillRR(g, hx - headR, headY, headR * 2, headR * 1.7, headR * 0.6, L.hair); if (L.style === 'braid') ln(g, hx, headY, hx, headY + headR * 2.2, headR * 0.35, L.hair); if (L.style === 'bun') circ(g, hx, headY - headR * 0.9, headR * 0.45, L.hair); }
  } else if (side) {
    if (L.style !== 'bald') {
      g.beginPath(); g.arc(hx, headY, headR * 1.04, Math.PI * 0.55, Math.PI * 1.95); g.closePath(); g.fillStyle = L.hair; g.fill();
      if (L.style === 'long') fillRR(g, hx - headR * 1.05, headY - headR * 0.2, headR * 1.0, headR * 1.8, headR * 0.4, L.hair);
      if (L.style === 'bun') circ(g, hx - headR * 0.7, headY - headR * 0.7, headR * 0.42, L.hair);
      if (L.style === 'braid') ln(g, hx - headR * 0.8, headY, hx - headR * 1.0, headY + headR * 2, headR * 0.3, L.hair);
    }
    circ(g, hx + headR * 0.5, headY - headR * 0.05, headR * 0.13, '#1a0a20');
    if (L.beard) { g.beginPath(); g.arc(hx + headR * 0.3, headY + headR * 0.35, headR * 0.65, 0, Math.PI); g.fillStyle = L.beard; g.fill(); }
  } else {
    if (L.style !== 'bald') {
      g.beginPath(); g.arc(hx, headY, headR * 1.05, Math.PI * 1.02, Math.PI * 1.98); g.lineTo(hx + headR * 0.95, headY - headR * 0.15);
      g.quadraticCurveTo(hx, headY - headR * 0.5, hx - headR * 0.95, headY - headR * 0.15); g.closePath(); g.fillStyle = L.hair; g.fill();
      if (L.style === 'bun') circ(g, hx, headY - headR * 1.05, headR * 0.42, L.hair);
      if (L.style === 'braid') ln(g, hx + headR * 0.9, headY, hx + headR * 1.15, headY + headR * 1.9, headR * 0.3, L.hair);
    } else circ(g, hx - headR * 0.35, headY - headR * 0.5, headR * 0.22, 'rgba(255,255,255,.35)');
    circ(g, hx - headR * 0.38, headY + headR * 0.05, headR * 0.13, '#1a0a20');
    circ(g, hx + headR * 0.38, headY + headR * 0.05, headR * 0.13, '#1a0a20');
    if (L.beard) { g.beginPath(); g.arc(hx, headY + headR * 0.35, headR * 0.75, 0, Math.PI); g.fillStyle = L.beard; g.fill(); }
    if (L.third) { const p = 0.5 + 0.5 * Math.sin(t * 3); glow(g, hx, headY - headR * 0.42, headR * 0.7, '#c77dff', 0.5 * p); ell(g, hx, headY - headR * 0.42, headR * 0.2, headR * 0.12, '#fff'); circ(g, hx, headY - headR * 0.42, headR * 0.09, '#7a3fbf'); }
    if (L.goggles) { for (const d of [-1, 1]) { circ(g, hx + d * headR * 0.4, headY - headR * 0.45, headR * 0.28, '#c08a3a'); circ(g, hx + d * headR * 0.4, headY - headR * 0.45, headR * 0.18, '#6be4ff'); } }
  }
  if (L.hat) {
    ell(g, hx, headY - headR * 0.45, headR * 1.45, headR * 0.45, shade(L.hat, -0.15));
    g.beginPath(); g.arc(hx, headY - headR * 0.5, headR * 0.95, Math.PI, 0); g.fillStyle = L.hat; g.fill();
  }
  if (st.helm) {
    g.beginPath(); g.arc(hx, headY - headR * 0.05, headR * 1.12, Math.PI * 1.0, Math.PI * 2.0); g.lineTo(hx + headR * 1.12, headY + headR * 0.3);
    g.lineTo(hx + headR * 0.8, headY + headR * 0.3); g.lineTo(hx + headR * 0.8, headY); g.lineTo(hx - headR * 0.8, headY); g.lineTo(hx - headR * 0.8, headY + headR * 0.3);
    g.lineTo(hx - headR * 1.12, headY + headR * 0.3); g.closePath(); g.fillStyle = st.helm.c; g.fill();
    g.lineWidth = 1.2; g.strokeStyle = st.helm.d; g.stroke();
    if (!back && !side) ln(g, hx, headY - headR * 0.2, hx, headY + headR * 0.35, headR * 0.18, st.helm.d);
    circ(g, hx - headR * 0.4, headY - headR * 0.6, headR * 0.15, 'rgba(255,255,255,.4)');
  }
  // weapon arm in front
  if (!back) drawWpnArm();
  if (L.flute || st.act === 'flute') {
    ln(g, hx - headR * 1.6, headY + headR * 0.6, hx + headR * 1.6, headY + headR * 0.5, headR * 0.22, '#c0a060');
    for (let i = 0; i < 4; i++) circ(g, hx - headR * 0.8 + i * headR * 0.5, headY + headR * 0.55, headR * 0.06, '#3a2a10');
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.4 + i / 3) % 1;
      g.globalAlpha = 1 - k; g.fillStyle = hsl(t * 80 + i * 110, 90, 65); g.font = `bold ${Math.round(u * 0.22)}px sans-serif`; g.textAlign = 'center';
      g.fillText(i % 2 ? '♪' : '♫', hx + headR * 1.6 + Math.sin(k * 6 + i) * u * 0.1, headY - k * u * 0.7);
      g.globalAlpha = 1;
    }
  }
}

function drawCreature(g, kind, fx, fy, u, st) {
  const t = st.t || 0, face = st.face || 'down';
  const walking = st.walk >= 0, ph = walking ? st.walk : 0;
  const flip = face === 'left' ? -1 : 1;
  const hop = walking ? Math.abs(Math.sin(ph * TAU)) * u * 0.05 : 0;
  g.save(); g.translate(fx, fy); if (flip < 0) g.scale(-1, 1);
  switch (kind) {
    case 'rat': {
      ell(g, 0, -u * 0.02, u * 0.22, u * 0.07, 'rgba(30,0,50,.25)');
      g.beginPath(); g.moveTo(-u * 0.18, -u * 0.08); g.quadraticCurveTo(-u * 0.4, -u * 0.05 + Math.sin(t * 5) * u * 0.05, -u * 0.42, -u * 0.22); g.lineWidth = u * 0.03; g.strokeStyle = '#e8a0c0'; g.stroke();
      ell(g, 0, -u * 0.13 - hop, u * 0.2, u * 0.12, '#6a5a7a');
      ell(g, -u * 0.03, -u * 0.17 - hop, u * 0.14, u * 0.06, '#8a7a9a');
      ell(g, u * 0.18, -u * 0.12 - hop, u * 0.1, u * 0.07, '#7a6a8a');
      circ(g, u * 0.13, -u * 0.2 - hop, u * 0.05, '#e8a0c0'); circ(g, u * 0.27, -u * 0.12 - hop, u * 0.025, '#ff6bb5'); circ(g, u * 0.2, -u * 0.15 - hop, u * 0.018, '#000');
      for (let i = 0; i < 3; i++) { const p = 0.5 + 0.5 * Math.sin(t * 3 + i * 2); circ(g, (i - 1) * u * 0.08, -u * 0.2 - hop, u * 0.025, `rgba(157,255,106,${0.5 + p * 0.5})`); }
      break;
    }
    case 'hen': {
      ell(g, 0, -u * 0.02, u * 0.18, u * 0.06, 'rgba(30,0,50,.25)');
      ln(g, -u * 0.04, -u * 0.02, -u * 0.04, -u * 0.12, u * 0.025, '#ff8a3d'); ln(g, u * 0.05, -u * 0.02, u * 0.05, -u * 0.12, u * 0.025, '#ff8a3d');
      for (let i = 0; i < 4; i++) { g.save(); g.translate(-u * 0.14, -u * 0.25 - hop); g.rotate(-0.9 - i * 0.25); fillRR(g, -u * 0.03, -u * 0.18, u * 0.06, u * 0.18, u * 0.03, hsl(t * 40 + i * 70, 85, 60)); g.restore(); }
      ell(g, 0, -u * 0.22 - hop, u * 0.17, u * 0.13, '#fff4fb');
      ell(g, -u * 0.04, -u * 0.22 - hop, u * 0.1, u * 0.07, '#f0d8ff');
      circ(g, u * 0.13, -u * 0.36 - hop, u * 0.08, '#fff4fb');
      poly(g, [u * 0.2, -u * 0.37 - hop, u * 0.27, -u * 0.34 - hop, u * 0.2, -u * 0.32 - hop], '#ffd23f');
      circ(g, u * 0.11, -u * 0.44 - hop, u * 0.035, '#ff3d6b'); circ(g, u * 0.15, -u * 0.45 - hop, u * 0.035, '#ff3d6b');
      circ(g, u * 0.15, -u * 0.37 - hop, u * 0.017, '#000');
      break;
    }
    case 'boar': {
      ell(g, 0, -u * 0.02, u * 0.32, u * 0.09, 'rgba(30,0,50,.25)');
      for (const lx of [-0.18, -0.06, 0.08, 0.2]) ln(g, lx * u, -u * 0.05, lx * u + Math.sin(ph * TAU + lx * 9) * u * 0.03, -u * 0.18, u * 0.06, '#3a1a3a');
      ell(g, 0, -u * 0.28 - hop, u * 0.3, u * 0.18, '#7a2a6a');
      for (let i = 0; i < 4; i++) { const x = -u * 0.2 + i * u * 0.12, s2 = u * (0.08 - i * 0.012); poly(g, [x - s2, -u * 0.4 - hop, x, -u * 0.4 - s2 * 1.6 - hop, x + s2, -u * 0.4 - hop], hsl(300 + i * 25 + t * 30, 70, 60)); }
      ell(g, u * 0.28, -u * 0.25 - hop, u * 0.14, u * 0.12, '#8a3a7a');
      ell(g, u * 0.4, -u * 0.22 - hop, u * 0.05, u * 0.05, '#ff9ad0');
      ln(g, u * 0.34, -u * 0.18 - hop, u * 0.42, -u * 0.3 - hop, u * 0.025, '#fff');
      circ(g, u * 0.3, -u * 0.31 - hop, u * 0.025, '#ffd23f');
      break;
    }
    case 'eye': {
      const bob = Math.sin(t * 2) * u * 0.04;
      ell(g, 0, -u * 0.02, u * 0.26, u * 0.08, 'rgba(30,0,50,.25)');
      for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; ln(g, Math.sin(a) * u * 0.12, -u * 0.12, Math.sin(a) * u * 0.25 + Math.sin(t * 4 + i) * u * 0.03, -u * 0.02, u * 0.05, '#5a2a8a'); }
      ell(g, 0, -u * 0.2, u * 0.24, u * 0.15, '#7a3fbf');
      ell(g, -u * 0.06, -u * 0.25, u * 0.12, u * 0.06, '#a06ae0');
      const sx2 = Math.sin(t * 1.3) * u * 0.08;
      g.beginPath(); g.moveTo(0, -u * 0.3); g.quadraticCurveTo(sx2, -u * 0.6, sx2 * 0.5, -u * 0.85 + bob); g.lineWidth = u * 0.08; g.strokeStyle = '#8a4fcf'; g.stroke();
      const ex = sx2 * 0.5, ey = -u * 0.95 + bob;
      circ(g, ex, ey, u * 0.17, '#fff');
      circ(g, ex + u * 0.04, ey + u * 0.01, u * 0.1, hsl(t * 90, 90, 55));
      circ(g, ex + u * 0.06, ey + u * 0.01, u * 0.05, '#0a0010');
      circ(g, ex - u * 0.04, ey - u * 0.06, u * 0.03, '#fff');
      g.beginPath(); g.arc(ex, ey, u * 0.17, 0, TAU); g.lineWidth = u * 0.025; g.strokeStyle = '#5a2a8a'; g.stroke();
      break;
    }
    case 'suit': {
      const fl = Math.sin(t * 2.5) * u * 0.03;
      ell(g, 0, -u * 0.02, u * 0.22, u * 0.07, 'rgba(30,0,50,.2)');
      glow(g, 0, -u * 0.5, u * 0.7, '#9dff6a', 0.3);
      const neon = '#b8ff3a', dk = '#6ac81a';
      const sw = walking ? Math.sin(ph * TAU) * u * 0.06 : 0;
      fillRR(g, -u * 0.13 + sw, -u * 0.32 + fl, u * 0.1, u * 0.3, u * 0.04, dk); fillRR(g, u * 0.03 - sw, -u * 0.32 + fl, u * 0.1, u * 0.3, u * 0.04, neon);
      ell(g, -u * 0.08 + sw, -u * 0.02 + fl, u * 0.07, u * 0.03, '#1a1a1a'); ell(g, u * 0.08 - sw, -u * 0.02 + fl, u * 0.07, u * 0.03, '#1a1a1a');
      fillRR(g, -u * 0.18, -u * 0.66 + fl, u * 0.36, u * 0.38, u * 0.06, neon);
      poly(g, [-u * 0.06, -u * 0.66 + fl, 0, -u * 0.5 + fl, u * 0.06, -u * 0.66 + fl], '#0a0a0a');
      poly(g, [-u * 0.025, -u * 0.6 + fl, u * 0.025, -u * 0.6 + fl, 0, -u * 0.42 + fl], '#ff3dbb');
      armRect(g, -u * 0.2, -u * 0.62 + fl, 0.25 + Math.sin(t * 2) * 0.2, u * 0.28, u * 0.08, dk, null);
      armRect(g, u * 0.2, -u * 0.62 + fl, -0.25 - Math.sin(t * 2) * 0.2, u * 0.28, u * 0.08, neon, null);
      ell(g, 0, -u * 0.66 + fl, u * 0.08, u * 0.025, 'rgba(0,0,0,.6)');
      fillRR(g, -u * 0.13, -u * 0.82 + fl, u * 0.11, u * 0.06, u * 0.02, '#0a0a14'); fillRR(g, u * 0.02, -u * 0.82 + fl, u * 0.11, u * 0.06, u * 0.02, '#0a0a14');
      ln(g, -u * 0.02, -u * 0.8 + fl, u * 0.02, -u * 0.8 + fl, u * 0.015, '#0a0a14');
      break;
    }
    case 'brain': {
      ell(g, 0, -u * 0.02, u * 0.42, u * 0.12, 'rgba(30,0,50,.3)');
      fillRR(g, -u * 0.36, -u * 0.18, u * 0.72, u * 0.18, u * 0.04, '#3a2a4a');
      fillRR(g, -u * 0.36, -u * 0.2, u * 0.72, u * 0.04, u * 0.02, '#6a5a7a');
      const tx = -u * 0.32, ty = -u * 0.95, tw = u * 0.64, th = u * 0.76;
      g.fillStyle = 'rgba(80,220,230,.35)'; g.fillRect(tx, ty, tw, th);
      g.fillStyle = 'rgba(120,240,255,.25)'; g.fillRect(tx, ty + th * 0.12, tw, th * 0.88);
      const p = 1 + Math.sin(t * 2.4) * 0.04;
      glow(g, 0, -u * 0.55, u * 0.55, '#ff6bb5', 0.35 + Math.sin(t * 2.4) * 0.1);
      ell(g, 0, -u * 0.56, u * 0.24 * p, u * 0.18 * p, '#ff9ac8');
      g.strokeStyle = '#c0508a'; g.lineWidth = u * 0.018; g.lineCap = 'round';
      ln(g, 0, -u * 0.72 * p, 0, -u * 0.4, u * 0.018, '#c0508a');
      for (let i = 0; i < 6; i++) { const a = i * 1.05; g.beginPath(); const cx2 = Math.cos(a) * u * 0.12, cy2 = -u * 0.56 + Math.sin(a) * u * 0.09; g.arc(cx2, cy2, u * 0.05, a, a + 2.6); g.stroke(); }
      ln(g, 0, -u * 0.4, 0, -u * 0.22, u * 0.04, '#d87aa8');
      for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i / 4) % 1; circ(g, tx + tw * (0.2 + i * 0.2), ty + th * (1 - k), u * 0.02, 'rgba(255,255,255,.7)'); }
      g.strokeStyle = 'rgba(220,250,255,.8)'; g.lineWidth = u * 0.02; g.strokeRect(tx, ty, tw, th);
      ln(g, tx + tw * 0.15, ty + th * 0.1, tx + tw * 0.15, ty + th * 0.6, u * 0.02, 'rgba(255,255,255,.5)');
      if (st.act === 'atk' && st.actT < 0.6) {
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + t * 10; ln(g, 0, -u * 0.56, Math.cos(a) * u * 0.5, -u * 0.56 + Math.sin(a) * u * 0.35, u * 0.02, '#fff36a'); }
      }
      break;
    }
  }
  g.restore();
}

/* ---------- ikoner ---------- */
function iconOutline(g, S) { g.lineWidth = S * 0.035; g.strokeStyle = 'rgba(20,5,30,.75)'; g.lineJoin = 'round'; g.lineCap = 'round'; }
function drawIcon(g, ic, S) {
  const c = ic.c || '#cccccc', d = ic.d || shade(c, -0.4), m = S / 2;
  iconOutline(g, S);
  const strokeFill = (f) => { g.fillStyle = f; g.fill(); g.stroke(); };
  switch (ic.k) {
    case 'coins':
      for (let i = 2; i >= 0; i--) { g.beginPath(); g.ellipse(m - S * 0.06 + i * S * 0.07, m + S * 0.18 - i * S * 0.14, S * 0.26, S * 0.11, 0, 0, TAU); strokeFill(i ? '#e8b42a' : '#ffd23f'); }
      spiral(g, m + S * 0.08, m - S * 0.1, S * 0.08, 1.5, S * 0.025, '#a8780a');
      break;
    case 'log':
      g.save(); g.translate(m, m); g.rotate(-0.45);
      for (const oy of [S * 0.1, -S * 0.12]) {
        rr(g, -S * 0.34, oy - S * 0.1, S * 0.62, S * 0.2, S * 0.1); strokeFill(c);
        g.beginPath(); g.ellipse(S * 0.28, oy, S * 0.07, S * 0.1, 0, 0, TAU); strokeFill(ic.c2);
        spiral(g, S * 0.28, oy, S * 0.06, 1.5, S * 0.015, shade(c, -0.2));
      }
      g.restore();
      break;
    case 'fruit':
      g.save(); g.translate(m, m); g.rotate(-0.6);
      rr(g, -S * 0.36, -S * 0.11, S * 0.72, S * 0.22, S * 0.11); strokeFill('#ff8a3d');
      for (let i = 0; i < 4; i++) circ(g, -S * 0.18 + i * S * 0.12, 0, S * 0.03, '#7a2a10');
      g.beginPath(); g.ellipse(S * 0.28, -S * 0.15, S * 0.1, S * 0.05, -0.5, 0, TAU); strokeFill('#7ad13a');
      g.restore();
      break;
    case 'ore':
      g.beginPath(); g.moveTo(S * 0.15, S * 0.7); g.lineTo(S * 0.2, S * 0.35); g.lineTo(S * 0.45, S * 0.2); g.lineTo(S * 0.75, S * 0.3); g.lineTo(S * 0.85, S * 0.65); g.lineTo(S * 0.55, S * 0.82); g.closePath(); strokeFill('#8a7aa8');
      for (const [x, y, r] of [[0.35, 0.45, 0.1], [0.6, 0.4, 0.09], [0.55, 0.65, 0.08], [0.3, 0.66, 0.06]]) { circ(g, S * x, S * y, S * r, c); circ(g, S * (x - 0.03), S * (y - 0.03), S * r * 0.35, 'rgba(255,255,255,.7)'); }
      break;
    case 'bar':
      g.beginPath(); g.moveTo(S * 0.1, S * 0.62); g.lineTo(S * 0.28, S * 0.36); g.lineTo(S * 0.9, S * 0.36); g.lineTo(S * 0.72, S * 0.62); g.closePath(); strokeFill(shade(c, 0.35));
      g.beginPath(); g.moveTo(S * 0.1, S * 0.62); g.lineTo(S * 0.72, S * 0.62); g.lineTo(S * 0.72, S * 0.76); g.lineTo(S * 0.1, S * 0.76); g.closePath(); strokeFill(c);
      g.beginPath(); g.moveTo(S * 0.72, S * 0.62); g.lineTo(S * 0.9, S * 0.36); g.lineTo(S * 0.9, S * 0.5); g.lineTo(S * 0.72, S * 0.76); g.closePath(); strokeFill(shade(c, -0.3));
      break;
    case 'shrimp':
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(m + Math.cos(i * 0.6 - 0.4) * S * 0.2, m + Math.sin(i * 0.6 - 0.4) * S * 0.2, S * (0.12 - i * 0.015), 0, TAU); strokeFill(shade(c, i * 0.06)); }
      ln(g, m + S * 0.2, m - S * 0.1, m + S * 0.4, m - S * 0.35, S * 0.02, c);
      circ(g, m + S * 0.22, m - S * 0.02, S * 0.025, '#000');
      break;
    case 'fish': {
      const big = ic.big ? 1.12 : 1;
      g.save(); g.translate(m, m); g.rotate(-0.5); g.scale(big, big);
      g.beginPath(); g.moveTo(-S * 0.3, 0); g.lineTo(-S * 0.45, -S * 0.15); g.lineTo(-S * 0.45, S * 0.15); g.closePath(); strokeFill(shade(c, -0.2));
      g.beginPath(); g.ellipse(0, 0, S * 0.32, S * 0.14, 0, 0, TAU); strokeFill(c);
      if (ic.rainbow) for (let i = 0; i < 4; i++) ln(g, -S * 0.15 + i * S * 0.09, -S * 0.1, -S * 0.15 + i * S * 0.09, S * 0.1, S * 0.03, hsl(i * 80, 90, 65));
      if (ic.spots) for (let i = 0; i < 5; i++) circ(g, -S * 0.15 + i * S * 0.07, (i % 2 ? -1 : 1) * S * 0.04, S * 0.02, '#ffe066');
      circ(g, S * 0.2, -S * 0.03, S * 0.03, '#111');
      g.restore();
      break;
    }
    case 'leg':
      g.save(); g.translate(m, m); g.rotate(0.7);
      ln(g, 0, S * 0.1, 0, S * 0.36, S * 0.08, '#f8f0e0'); circ(g, -S * 0.04, S * 0.38, S * 0.05, '#f8f0e0'); circ(g, S * 0.04, S * 0.38, S * 0.05, '#f8f0e0');
      g.beginPath(); g.ellipse(0, -S * 0.08, S * 0.2, S * 0.24, 0, 0, TAU); strokeFill(c);
      g.restore();
      break;
    case 'steak':
      g.beginPath(); g.ellipse(m, m, S * 0.34, S * 0.25, -0.3, 0, TAU); strokeFill('#f8e8e0');
      g.beginPath(); g.ellipse(m - S * 0.02, m + S * 0.01, S * 0.28, S * 0.19, -0.3, 0, TAU); g.fillStyle = c; g.fill();
      spiral(g, m, m, S * 0.12, 1.5, S * 0.025, 'rgba(255,255,255,.4)');
      break;
    case 'tea':
      g.beginPath(); g.ellipse(m, S * 0.78, S * 0.36, S * 0.08, 0, 0, TAU); strokeFill('#2ec4b6');
      g.beginPath(); g.moveTo(S * 0.22, S * 0.42); g.lineTo(S * 0.78, S * 0.42); g.lineTo(S * 0.7, S * 0.74); g.lineTo(S * 0.3, S * 0.74); g.closePath(); strokeFill('#fff4fb');
      g.beginPath(); g.arc(S * 0.8, S * 0.55, S * 0.08, -1.2, 1.2); g.lineWidth = S * 0.04; g.strokeStyle = '#fff4fb'; g.stroke();
      ell(g, m, S * 0.44, S * 0.26, S * 0.05, '#a0522d');
      spiral(g, m - S * 0.08, S * 0.22, S * 0.08, 1.2, S * 0.03, 'rgba(200,120,255,.9)');
      spiral(g, m + S * 0.1, S * 0.18, S * 0.07, 1.2, S * 0.03, 'rgba(255,140,200,.9)');
      break;
    case 'bone': {
      const k = ic.big === 2 ? 1.2 : ic.big ? 1.1 : 0.95;
      g.save(); g.translate(m, m); g.rotate(-0.7); g.scale(k, k);
      rr(g, -S * 0.25, -S * 0.06, S * 0.5, S * 0.12, S * 0.05); strokeFill('#f8f0e0');
      for (const [x, y] of [[-0.27, -0.07], [-0.27, 0.07], [0.27, -0.07], [0.27, 0.07]]) { g.beginPath(); g.arc(S * x, S * y, S * 0.08, 0, TAU); strokeFill('#f8f0e0'); }
      g.fillStyle = '#f8f0e0'; g.fillRect(-S * 0.26, -S * 0.05, S * 0.52, S * 0.1);
      g.restore();
      break;
    }
    case 'crystal':
      glow(g, m, m, S * 0.45, '#c77dff', 0.6);
      g.beginPath(); g.moveTo(m, S * 0.08); g.lineTo(S * 0.75, S * 0.4); g.lineTo(m, S * 0.92); g.lineTo(S * 0.25, S * 0.4); g.closePath(); strokeFill('#a46bff');
      poly(g, [m, S * 0.08, S * 0.75, S * 0.4, m, S * 0.45], '#e6d0ff');
      break;
    case 'feather':
      g.save(); g.translate(m, m); g.rotate(0.7);
      g.beginPath(); g.ellipse(0, -S * 0.05, S * 0.12, S * 0.34, 0, 0, TAU); strokeFill('#fff4fb');
      for (let i = 0; i < 4; i++) ln(g, -S * 0.1, -S * 0.25 + i * S * 0.12, S * 0.1, -S * 0.2 + i * S * 0.12, S * 0.03, hsl(i * 90, 90, 70));
      ln(g, 0, -S * 0.35, 0, S * 0.38, S * 0.025, '#a08070');
      g.restore();
      break;
    case 'bait':
      for (let i = 0; i < 3; i++) { g.beginPath(); for (let k = 0; k <= 10; k++) { const x = S * 0.2 + k * S * 0.06, y = S * (0.32 + i * 0.18) + Math.sin(k * 0.9 + i) * S * 0.05; if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.lineWidth = S * 0.07; g.strokeStyle = '#3a1a20'; g.stroke(); g.lineWidth = S * 0.045; g.strokeStyle = '#ff9ac0'; g.stroke(); }
      break;
    case 'lens':
      g.beginPath(); g.arc(m, m, S * 0.3, 0, TAU); strokeFill('#c08a3a');
      circ(g, m, m, S * 0.22, '#7ae0ff'); circ(g, m + S * 0.03, m, S * 0.1, '#7a3fbf'); circ(g, m + S * 0.04, m, S * 0.05, '#000'); circ(g, m - S * 0.08, m - S * 0.08, S * 0.05, '#fff');
      break;
    case 'tinder':
      g.beginPath(); g.arc(S * 0.4, m, S * 0.2, Math.PI * 0.6, Math.PI * 1.4, true); g.lineWidth = S * 0.12; g.strokeStyle = '#2a1a30'; g.stroke(); g.lineWidth = S * 0.07; g.strokeStyle = '#c9d4de'; g.stroke();
      g.beginPath(); g.moveTo(S * 0.6, S * 0.35); g.lineTo(S * 0.85, S * 0.45); g.lineTo(S * 0.78, S * 0.72); g.lineTo(S * 0.55, S * 0.65); g.closePath(); strokeFill('#8a8a9a');
      circ(g, S * 0.62, S * 0.3, S * 0.04, '#ffd23f');
      break;
    case 'hammer':
      g.save(); g.translate(m, m); g.rotate(-0.7);
      rr(g, -S * 0.04, -S * 0.1, S * 0.08, S * 0.5, S * 0.04); strokeFill('#a86a3a');
      rr(g, -S * 0.2, -S * 0.25, S * 0.4, S * 0.17, S * 0.03); strokeFill('#7a7a8a');
      g.restore();
      break;
    case 'net':
      g.beginPath(); g.arc(S * 0.42, S * 0.42, S * 0.26, 0, TAU); g.fillStyle = 'rgba(255,255,255,.15)'; g.fill(); g.stroke();
      g.save(); g.beginPath(); g.arc(S * 0.42, S * 0.42, S * 0.25, 0, TAU); g.clip();
      for (let i = -3; i <= 3; i++) { ln(g, S * 0.42 + i * S * 0.08, S * 0.1, S * 0.42 + i * S * 0.08, S * 0.75, S * 0.015, '#e8e0c8'); ln(g, S * 0.1, S * 0.42 + i * S * 0.08, S * 0.75, S * 0.42 + i * S * 0.08, S * 0.015, '#e8e0c8'); }
      g.restore();
      g.beginPath(); g.arc(S * 0.42, S * 0.42, S * 0.26, 0, TAU); g.lineWidth = S * 0.04; g.strokeStyle = '#a86a3a'; g.stroke();
      ln(g, S * 0.6, S * 0.6, S * 0.88, S * 0.88, S * 0.06, '#a86a3a');
      break;
    case 'rod':
      ln(g, S * 0.15, S * 0.88, S * 0.82, S * 0.12, S * 0.07, '#2a1a20'); ln(g, S * 0.15, S * 0.88, S * 0.82, S * 0.12, S * 0.045, '#c08a4a');
      ln(g, S * 0.82, S * 0.12, S * 0.82, S * 0.6, S * 0.012, '#ddd');
      if (ic.fly) { circ(g, S * 0.82, S * 0.62, S * 0.06, '#ff5fa2'); circ(g, S * 0.86, S * 0.6, S * 0.035, '#6be4ff'); } else circ(g, S * 0.82, S * 0.62, S * 0.03, '#aaa');
      circ(g, S * 0.28, S * 0.72, S * 0.07, '#5a5a6a');
      break;
    case 'sword': case 'dagger': {
      const L = ic.k === 'sword' ? 0.62 : 0.42;
      g.save(); g.translate(S * 0.22, S * 0.78); g.rotate(-Math.PI / 4);
      if (ic.glow) glow(g, 0, -S * L * 0.6, S * 0.45, '#9af0ff', 0.7);
      g.beginPath(); g.moveTo(-S * 0.05, -S * 0.1); g.lineTo(-S * 0.05, -S * L); g.lineTo(0, -S * (L + 0.1)); g.lineTo(S * 0.05, -S * L); g.lineTo(S * 0.05, -S * 0.1); g.closePath(); strokeFill(c);
      ln(g, 0, -S * 0.12, 0, -S * L, S * 0.02, d);
      rr(g, -S * 0.14, -S * 0.12, S * 0.28, S * 0.06, S * 0.02); strokeFill('#ffd23f');
      rr(g, -S * 0.03, -S * 0.06, S * 0.06, S * 0.14, S * 0.02); strokeFill('#6a3a2a');
      g.restore();
      break;
    }
    case 'axe': case 'axeS':
      g.save(); g.translate(m, m); g.rotate(-0.6);
      rr(g, -S * 0.035, -S * 0.36, S * 0.07, S * 0.72, S * 0.03); strokeFill('#a86a3a');
      g.beginPath(); g.moveTo(S * 0.02, -S * 0.32); g.quadraticCurveTo(S * 0.36, -S * 0.34, S * 0.3, -S * 0.04); g.lineTo(S * 0.02, -S * 0.12); g.closePath(); strokeFill(ic.k === 'axeS' ? '#c9d4de' : c);
      g.restore();
      break;
    case 'pick': case 'pickS':
      g.save(); g.translate(m, m); g.rotate(-0.6);
      rr(g, -S * 0.035, -S * 0.3, S * 0.07, S * 0.68, S * 0.03); strokeFill('#a86a3a');
      g.beginPath(); g.moveTo(-S * 0.36, -S * 0.12); g.quadraticCurveTo(0, -S * 0.46, S * 0.36, -S * 0.12); g.quadraticCurveTo(0, -S * 0.34, -S * 0.36, -S * 0.12); strokeFill(ic.k === 'pickS' ? '#9aa3ad' : c);
      g.restore();
      break;
    case 'helm':
      g.beginPath(); g.arc(m, S * 0.55, S * 0.3, Math.PI, 0); g.lineTo(S * 0.8, S * 0.78); g.lineTo(S * 0.62, S * 0.78); g.lineTo(S * 0.62, S * 0.6); g.lineTo(S * 0.38, S * 0.6); g.lineTo(S * 0.38, S * 0.78); g.lineTo(S * 0.2, S * 0.78); g.closePath(); strokeFill(c);
      ln(g, m, S * 0.3, m, S * 0.7, S * 0.05, d);
      circ(g, S * 0.38, S * 0.38, S * 0.05, 'rgba(255,255,255,.6)');
      break;
    case 'shield': case 'shieldS': {
      const cc = ic.k === 'shieldS' ? '#4a8fe0' : c, dd = ic.k === 'shieldS' ? '#1f4f9a' : d;
      g.beginPath(); g.moveTo(S * 0.2, S * 0.18); g.lineTo(S * 0.8, S * 0.18); g.lineTo(S * 0.78, S * 0.55); g.quadraticCurveTo(S * 0.7, S * 0.78, m, S * 0.9); g.quadraticCurveTo(S * 0.3, S * 0.78, S * 0.22, S * 0.55); g.closePath(); strokeFill(cc);
      g.beginPath(); g.moveTo(S * 0.27, S * 0.24); g.lineTo(S * 0.73, S * 0.24); g.lineTo(S * 0.71, S * 0.54); g.quadraticCurveTo(S * 0.65, S * 0.72, m, S * 0.82); g.quadraticCurveTo(S * 0.35, S * 0.72, S * 0.29, S * 0.54); g.closePath(); g.lineWidth = S * 0.03; g.strokeStyle = dd; g.stroke();
      circ(g, m, S * 0.48, S * 0.07, '#ffd23f');
      break;
    }
    case 'body':
      g.beginPath(); g.moveTo(S * 0.3, S * 0.15); g.lineTo(S * 0.7, S * 0.15); g.lineTo(S * 0.88, S * 0.3); g.lineTo(S * 0.78, S * 0.48); g.lineTo(S * 0.7, S * 0.42); g.lineTo(S * 0.7, S * 0.86); g.lineTo(S * 0.3, S * 0.86); g.lineTo(S * 0.3, S * 0.42); g.lineTo(S * 0.22, S * 0.48); g.lineTo(S * 0.12, S * 0.3); g.closePath(); strokeFill(c);
      for (let i = 0; i < 3; i++) ln(g, S * 0.32, S * (0.45 + i * 0.13), S * 0.68, S * (0.45 + i * 0.13), S * 0.025, d);
      g.beginPath(); g.moveTo(S * 0.4, S * 0.15); g.lineTo(m, S * 0.28); g.lineTo(S * 0.6, S * 0.15); g.lineWidth = S * 0.03; g.strokeStyle = d; g.stroke();
      break;
    case 'cape': {
      if (ic.glow) glow(g, m, m, S * 0.46, c, 0.55);
      g.beginPath(); g.moveTo(S * 0.34, S * 0.14); g.lineTo(S * 0.66, S * 0.14); g.quadraticCurveTo(S * 0.86, S * 0.5, S * 0.84, S * 0.88);
      g.quadraticCurveTo(m, S * 0.8, S * 0.16, S * 0.88); g.quadraticCurveTo(S * 0.14, S * 0.5, S * 0.34, S * 0.14); g.closePath(); strokeFill(c);
      for (let i = 0; i < 3; i++) ln(g, S * (0.38 + i * 0.12), S * 0.3, S * (0.3 + i * 0.2), S * 0.8, S * 0.025, d);
      iconOutline(g, S); rr(g, S * 0.3, S * 0.1, S * 0.4, S * 0.09, S * 0.04); strokeFill(d);
      break;
    }
    case 'amulet':
      g.beginPath(); g.moveTo(S * 0.2, S * 0.1); g.quadraticCurveTo(m, S * 0.74, S * 0.8, S * 0.1); g.lineWidth = S * 0.05; g.strokeStyle = '#ffd23f'; g.stroke();
      glow(g, m, S * 0.62, S * 0.32, c, 0.7); iconOutline(g, S);
      g.beginPath(); g.arc(m, S * 0.62, S * 0.18, 0, TAU); strokeFill('#ffd23f');
      g.beginPath(); g.moveTo(m - S * 0.13, S * 0.62); g.quadraticCurveTo(m, S * 0.5, m + S * 0.13, S * 0.62); g.quadraticCurveTo(m, S * 0.74, m - S * 0.13, S * 0.62); strokeFill('#fff4fb');
      circ(g, m, S * 0.62, S * 0.06, c); circ(g, m, S * 0.62, S * 0.028, '#1a0a2a');
      break;
    case 'fist':
      rr(g, S * 0.25, S * 0.3, S * 0.5, S * 0.42, S * 0.12); strokeFill('#f0c09a');
      for (let i = 0; i < 4; i++) ln(g, S * (0.3 + i * 0.12), S * 0.32, S * (0.3 + i * 0.12), S * 0.45, S * 0.02, '#a0704a');
      rr(g, S * 0.18, S * 0.48, S * 0.2, S * 0.14, S * 0.06); strokeFill('#f0c09a');
      break;
    case 'heart':
      g.beginPath(); g.moveTo(m, S * 0.82); g.bezierCurveTo(S * 0.05, S * 0.5, S * 0.18, S * 0.12, m, S * 0.32); g.bezierCurveTo(S * 0.82, S * 0.12, S * 0.95, S * 0.5, m, S * 0.82); strokeFill('#ff4d6d');
      circ(g, S * 0.35, S * 0.36, S * 0.06, 'rgba(255,255,255,.6)');
      break;
    case 'eye':
      g.beginPath(); g.moveTo(S * 0.08, m); g.quadraticCurveTo(m, S * 0.1, S * 0.92, m); g.quadraticCurveTo(m, S * 0.9, S * 0.08, m); strokeFill('#fff4fb');
      circ(g, m, m, S * 0.2, '#c77dff'); spiral(g, m, m, S * 0.17, 2, S * 0.025, '#3a1a6a'); circ(g, m - S * 0.06, m - S * 0.06, S * 0.04, '#fff');
      break;
    case 'flame':
      g.save(); g.translate(0, S * 0.08); drawFlame(g, m, S * 0.82, S * 0.26, S * 0.7, 0.3, 1); g.restore();
      break;
    case 'fishS':
      drawIcon(g, { k: 'fish', c: '#2ec4d6', rainbow: 1 }, S);
      break;
    case 'pot':
      g.beginPath(); g.moveTo(S * 0.18, S * 0.42); g.lineTo(S * 0.82, S * 0.42); g.lineTo(S * 0.76, S * 0.8); g.quadraticCurveTo(m, S * 0.9, S * 0.24, S * 0.8); g.closePath(); strokeFill('#7a3fbf');
      rr(g, S * 0.12, S * 0.36, S * 0.76, S * 0.09, S * 0.04); strokeFill('#a46bff');
      spiral(g, S * 0.4, S * 0.2, S * 0.08, 1.2, S * 0.03, 'rgba(255,255,255,.8)'); spiral(g, S * 0.6, S * 0.16, S * 0.07, 1.2, S * 0.03, 'rgba(255,255,255,.8)');
      break;
    case 'anvil':
      g.beginPath(); g.moveTo(S * 0.08, S * 0.35); g.lineTo(S * 0.9, S * 0.35); g.lineTo(S * 0.72, S * 0.52); g.lineTo(S * 0.62, S * 0.52); g.lineTo(S * 0.66, S * 0.75); g.lineTo(S * 0.78, S * 0.82); g.lineTo(S * 0.22, S * 0.82); g.lineTo(S * 0.34, S * 0.75); g.lineTo(S * 0.38, S * 0.52); g.lineTo(S * 0.25, S * 0.52); g.closePath(); strokeFill('#5a5a6a');
      ln(g, S * 0.12, S * 0.38, S * 0.85, S * 0.38, S * 0.03, '#9a9aaa');
      break;
  }
}
const _icons = {};
function iconURL(key, ic) {
  if (_icons[key]) return _icons[key];
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  drawIcon(g, ic, S);
  return (_icons[key] = cv.toDataURL());
}
function itemIcon(id) { return iconURL('i:' + id, ITEMS[id].icon); }
function skillIcon(id) { return iconURL('s:' + id, { k: SKILL[id].icon }); }
