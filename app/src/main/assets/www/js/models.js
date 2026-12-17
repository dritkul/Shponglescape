'use strict';
/* Shpongleland – 3D-modeller: høyder, terreng, vann, klipper, bygninger, gjenstander og figurer.
   Alt er lavpolygon og fargelagt per hjørne – Shpongleland sin egen retro-3D-stil. */

const WL = -0.14, CS = 16, HW = MAP_W + 1, WALL_H = 1.12;
const NCX = Math.ceil(MAP_W / CS), NCY = Math.ceil(MAP_H / CS);
let HC = null, DECKH = null, NC = null, LDIST = null, CSH = null, TSH = null;
const _cc = new Map();
function C(h) { let c = _cc.get(h); if (!c) { c = hexC(h); _cc.set(h, c); } return c; }
const darkC = (h, k) => mulC(C(h), k);
const OBJ_SPRITE_EM = { shroom: 1, bigshroom: 1, lamp: 1 };

/* ---------- høyder ---------- */
const wetT = (x, y) => { if (!inMap(x, y)) return x < 0; const i = idx(x, y); return IS_WATER(TILES[i]) || WET[i] === 1; };
function landH(i, j) {
  let h = 0.25 + (fbm(i * 0.055 + 3.1, j * 0.055 + 7.7) - 0.5) * 1.5 + (vnoise(i * 0.23 + 11, j * 0.23 + 5) - 0.5) * 0.22;
  const m = smooth(76, 100, i) * smooth(44, 16, j);
  h += m * (0.9 + fbm(i * 0.1 + 4, j * 0.1 + 9) * 2.4);
  const sw = smooth(80, 92, i) * smooth(60, 74, j);
  return lerp(h, 0.08 + (vnoise(i * 0.3, j * 0.3) - 0.5) * 0.1, sw * 0.85);
}
function computeHeights() {
  // avstand fra vann, over land
  LDIST = new Float32Array(MAP_W * MAP_H).fill(99);
  const q = [];
  for (let i = 0; i < MAP_W * MAP_H; i++) if (IS_WATER(TILES[i]) || WET[i]) { LDIST[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % MAP_W, cy = (c / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inMap(nx, ny)) continue;
      const n = idx(nx, ny);
      if (LDIST[n] > LDIST[c] + 1) { LDIST[n] = LDIST[c] + 1; q.push(n); }
    }
  }
  HC = new Float32Array(HW * (MAP_H + 1));
  for (let j = 0; j <= MAP_H; j++) for (let i = 0; i <= MAP_W; i++) HC[j * HW + i] = landH(i, j);
  // flate soner rundt byen, gården, gruvene og leirene
  const zones = [
    [22, 26, 52, 62, 3, 1], [14, 61, 34, 71, 3, 1], [13, 72, 32, 85, 2, 0.8], [64, 55, 86, 71, 2, 0.9],
    [77, 25, 89, 37, 2, 1], [96, 4, 106, 12, 2, 1], [91, 75, 106, 88, 2, 1],
  ];
  for (const [x0, y0, x1, y1, f, a] of zones) {
    let s = 0, n = 0;
    for (let j = y0; j <= y1 + 1; j++) for (let i = x0; i <= x1 + 1; i++) { s += HC[j * HW + i]; n++; }
    const tgt = s / n;
    for (let j = Math.max(0, y0 - f); j <= Math.min(MAP_H, y1 + 1 + f); j++)
      for (let i = Math.max(0, x0 - f); i <= Math.min(MAP_W, x1 + 1 + f); i++) {
        const d = Math.hypot(Math.max(x0 - i, 0, i - (x1 + 1)), Math.max(y0 - j, 0, j - (y1 + 1)));
        HC[j * HW + i] = lerp(HC[j * HW + i], tgt, (1 - smooth(0, f, d)) * a);
      }
  }
  // strender og bunn
  for (let j = 0; j <= MAP_H; j++) for (let i = 0; i <= MAP_W; i++) {
    let nw = 0, wd = 0, ld = 99;
    for (const [tx, ty] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
      if (wetT(tx, ty)) { nw++; wd += inMap(tx, ty) ? Math.max(1, WDIST[idx(tx, ty)]) : 6; }
      else if (inMap(tx, ty)) ld = Math.min(ld, LDIST[idx(tx, ty)]);
    }
    const k = j * HW + i;
    if (nw === 4) HC[k] = WL - 0.3 - 0.55 * smooth(1, 4, wd / 4);
    else if (nw > 0) HC[k] = WL - 0.08;
    else HC[k] = lerp(0.03, Math.max(HC[k], 0.03), smooth(0.5, 4.5, ld));
  }
  // brodekk
  DECKH = HC.slice();
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (TILES[idx(x, y)] !== T.BRIDGE) continue;
    for (const [i, j] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) { const k = j * HW + i; DECKH[k] = Math.max(DECKH[k], HC[k] + 0.06, WL + 0.24); }
  }
  // normaler
  NC = new Float32Array(HW * (MAP_H + 1) * 3);
  const hAt = (i, j) => HC[Math.max(0, Math.min(MAP_H, j)) * HW + Math.max(0, Math.min(MAP_W, i))];
  for (let j = 0; j <= MAP_H; j++) for (let i = 0; i <= MAP_W; i++) {
    const nx = -(hAt(i + 1, j) - hAt(i - 1, j)) / 2, nz = -(hAt(i, j + 1) - hAt(i, j - 1)) / 2, l = Math.hypot(nx, 1, nz), k = (j * HW + i) * 3;
    NC[k] = nx / l; NC[k + 1] = 1 / l; NC[k + 2] = nz / l;
  }
  // innbakt skygge under trær, vegger og klipper
  CSH = new Float32Array(HW * (MAP_H + 1)).fill(1); TSH = new Float32Array(MAP_W * MAP_H).fill(1);
  const AO = { tree: 0.6, pine: 0.68, bigshroom: 0.62, deadtree: 0.85, bush: 0.74, boulder: 0.74, tent: 0.72, wall: 0.7, well: 0.78, furnace: 0.72, rock: 0.78, hay: 0.8, crate: 0.84, barrel: 0.84, grave: 0.84, booth: 0.8, counter: 0.8, range: 0.8, altar: 0.8 };
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(x, y), o = OBJ[i];
    let k = o ? AO[o.t] || 1 : 1;
    if (TILES[i] === T.CLIFF) k = 0.72;
    if (k >= 1) continue;
    TSH[i] *= k;
    for (const [a, b] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) CSH[b * HW + a] *= (1 + k) / 2;
  }
}
// høyde på bakken (eller brodekket) der figurer står
function groundAt(x, z) {
  const tx = Math.max(0, Math.min(MAP_W - 1, Math.floor(x))), tz = Math.max(0, Math.min(MAP_H - 1, Math.floor(z)));
  const fx = Math.max(0, Math.min(1, x - tx)), fz = Math.max(0, Math.min(1, z - tz));
  const H = TILES[tz * MAP_W + tx] === T.BRIDGE ? DECKH : HC, k = tz * HW + tx;
  return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + HW] * (1 - fx) + H[k + HW + 1] * fx) * fz;
}
function cliffTop(i, j) {
  const m = smooth(80, 96, i) * smooth(40, 22, j);
  return 0.85 + hash2(i * 3 + 7, j * 5 + 11) * 0.55 + m * (0.8 + hash2(i + 91, j + 37) * 0.9);
}
// høyde for treff-testing (klipper er høye)
function pickHeight(x, z) {
  const tx = Math.floor(x), tz = Math.floor(z);
  if (inMap(tx, tz) && TILES[tz * MAP_W + tx] === T.CLIFF) return groundAt(x, z) + (cliffTop(tx, tz) + cliffTop(tx + 1, tz) + cliffTop(tx, tz + 1) + cliffTop(tx + 1, tz + 1)) / 4;
  return groundAt(x, z);
}

/* ---------- farger på bakken ---------- */
function tileCol(t, x, y) {
  const base = TILE_RGB[t], tn = TINT[t];
  const p1 = (vnoise(x * 0.25, y * 0.25) - 0.5) * 2, p2 = (vnoise(x * 0.6 + 50, y * 0.6 + 20) - 0.5) * 2;
  return [base[0] + tn[0][0] * p1 + tn[1][0] * p2, base[1] + tn[0][1] * p1 + tn[1][1] * p2, base[2] + tn[0][2] * p1 + tn[1][2] * p2];
}
function bedCol(x, y) { const n = vnoise(x * 0.5, y * 0.5) - 0.5; return [168 + n * 30, 146 + n * 24, 126 + n * 20]; }
function cornerCol(i, j, own) {
  let r = 0, g = 0, b = 0, n = 0;
  for (const [tx, ty] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
    if (!inMap(tx, ty)) continue;
    const ti = idx(tx, ty), t = TILES[ti];
    if (TILE_CRISP[t] && t !== T.CLIFF) continue;
    if (IS_WATER(t) || WET[ti]) continue;
    const c = tileCol(t === T.CLIFF ? T.ROCKG : t, i, j);
    r += c[0]; g += c[1]; b += c[2]; n++;
  }
  return n ? [r / n, g / n, b / n] : own;
}
const clampC = c => [Math.max(0, Math.min(255, c[0])), Math.max(0, Math.min(255, c[1])), Math.max(0, Math.min(255, c[2]))];

/* ---------- terrengbiter ---------- */
const TMAT = { [T.COBBLE]: [2, 190, 1], [T.WOOD]: [3, 255, 1.25], [T.STONEF]: [4, 230, 1], [T.FIELD]: [3, 200, 1], [T.BRIDGE]: [3, 255, 1] };
function terrainChunk(cx, cy, mb) {
  mb.reset(); mb.ox = cx * CS; mb.oz = cy * CS;
  const x0 = cx * CS, y0 = cy * CS, x1 = Math.min(MAP_W, x0 + CS), y1 = Math.min(MAP_H, y0 + CS);
  const px = [0, 1, 1, 0], pz = [0, 0, 1, 1];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = idx(x, y), t = TILES[i], wet = IS_WATER(t) || WET[i] === 1, crisp = TILE_CRISP[t] && t !== T.CLIFF && !wet;
    const ks = [y * HW + x, y * HW + x + 1, (y + 1) * HW + x + 1, (y + 1) * HW + x];
    const own = wet ? bedCol(x + 0.5, y + 0.5) : tileCol(t === T.CLIFF ? T.ROCKG : t, x + 0.5, y + 0.5);
    const cols = [], hs = [];
    for (let n = 0; n < 4; n++) {
      const ci = x + px[n], cj = y + pz[n];
      let c = crisp ? mulC(own, 1 + (hash2(ci * 3 + 1, cj * 7 + 2) - 0.5) * 0.1) : wet ? bedCol(ci, cj) : cornerCol(ci, cj, own);
      cols.push(clampC(mulC(c, CSH[ks[n]])));
      hs.push(HC[ks[n]]);
    }
    const cc = clampC(mulC(own, TSH[i] * (crisp ? 1 : 1.02)));
    const hc = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
    const tm = wet ? [1, 120, 0.5] : TMAT[t] || [1, 175, 0.5], mat = tm[0], mw = tm[1], us = tm[2];
    let nx = 0, ny = 0, nz = 0;
    for (const k of ks) { nx += NC[k * 3]; ny += NC[k * 3 + 1]; nz += NC[k * 3 + 2]; }
    const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const ucx = (x + 0.5 - mb.ox) * us, ucz = (y + 0.5 - mb.oz) * us;
    for (let n = 0; n < 4; n++) {
      const m = (n + 1) & 3;
      mb.vtx(x + 0.5, hc, y + 0.5, nx, ny, nz, cc[0], cc[1], cc[2], 0, ucx, ucz, 0, mat, mw);
      for (const e of [n, m]) {
        const k = ks[e];
        mb.vtx(x + px[e], hs[e], y + pz[e], NC[k * 3], NC[k * 3 + 1], NC[k * 3 + 2], cols[e][0], cols[e][1], cols[e][2], 0, (x + px[e] - mb.ox) * us, (y + pz[e] - mb.oz) * us, 0, mat, mw);
      }
    }
  }
}
// vann: posisjon 3×f32 + farge (rgb, a = strandnærhet) = 16 byte
class WB {
  constructor(cap = 1024) { this.n = 0; this.cap = 0; this.buf = null; this._alloc(cap); }
  _alloc(cap) { const b = new ArrayBuffer(cap * 16); if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * 16)); this.buf = b; this.f = new Float32Array(b); this.u8 = new Uint8Array(b); this.cap = cap; }
  reset() { this.n = 0; return this; }
  v(x, y, z, c, a) {
    if (this.n >= this.cap) this._alloc(this.cap * 2);
    const i = this.n++; this.f[i * 4] = x; this.f[i * 4 + 1] = y; this.f[i * 4 + 2] = z;
    this.u8[i * 16 + 12] = c[0]; this.u8[i * 16 + 13] = c[1]; this.u8[i * 16 + 14] = c[2]; this.u8[i * 16 + 15] = Math.max(0, Math.min(255, a * 255));
  }
  quad(x0, z0, x1, z1, y, c, a) { // a: [nv, nø, sø, sv]
    const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    for (const n of [0, 1, 2, 0, 2, 3]) this.v(P[n][0], y, P[n][1], c[n], a[n]);
  }
  data() { return new Uint8Array(this.buf, 0, this.n * 16); }
}
const SHALLOW = [58, 204, 210], DEEPC = [40, 56, 158];
function waterCorner(i, j) {
  let d = 9;
  for (const [tx, ty] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) d = Math.min(d, !inMap(tx, ty) ? (tx < 0 ? 6 : 0) : wetT(tx, ty) ? WDIST[idx(tx, ty)] : 0);
  return d;
}
function waterChunk(cx, cy, wb) {
  wb.reset();
  const x0 = cx * CS, y0 = cy * CS, x1 = Math.min(MAP_W, x0 + CS), y1 = Math.min(MAP_H, y0 + CS);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (!wetT(x, y)) continue;
    const ds = [waterCorner(x, y), waterCorner(x + 1, y), waterCorner(x + 1, y + 1), waterCorner(x, y + 1)];
    wb.quad(x, y, x + 1, y + 1, WL, ds.map(d => mixC(SHALLOW, DEEPC, smooth(0.2, 2.8, d))), ds.map(d => 1 - smooth(0, 1.35, d)));
  }
  return wb.n;
}
// havet rundt øya og en «skjørtekant» av stein langs kartkanten
function outerSea(wb) {
  wb.reset();
  const E = 160, s = [0, 0, 0, 0], d = [DEEPC, DEEPC, DEEPC, DEEPC];
  wb.quad(-E, -E, MAP_W + E, 0, WL, d, s);
  wb.quad(-E, MAP_H, MAP_W + E, MAP_H + E, WL, d, s);
  wb.quad(-E, 0, 0, MAP_H, WL, d, s);
  wb.quad(MAP_W, 0, MAP_W + E, MAP_H, WL, d, s);
}
function skirt(mb) {
  const rock = C('#5d4a7e'), low = WL - 1.2;
  const side = (ax, az, bx, bz) => {
    const ha = HC[az * HW + ax], hb = HC[bz * HW + bx];
    if (ha < WL && hb < WL) return;
    mb.quad(ax, low, az, bx, low, bz, bx, hb, bz, ax, ha, az, rock, [MAP_W / 2, 0, MAP_H / 2]);
  };
  for (let x = 0; x < MAP_W; x++) { side(x, 0, x + 1, 0); side(x, MAP_H, x + 1, MAP_H); }
  for (let y = 0; y < MAP_H; y++) { side(0, y, 0, y + 1); side(MAP_W, y, MAP_W, y + 1); }
}

/* ---------- klipper ---------- */
function cliffTile(mb, x, y) {
  const isC = (a, b) => inMap(a, b) && TILES[idx(a, b)] === T.CLIFF;
  const ks = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
  const base = ks.map(([i, j]) => HC[j * HW + i]), top = ks.map(([i, j], n) => base[n] + cliffTop(i, j));
  const snowy = x > 84 && y < 35, mount = x > 76 && y < 46;
  // toppfarge: snø, stein eller gress fra naboene
  let tc;
  if (snowy) tc = C('#f0ecff');
  else {
    let g = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = getT(x + dx, y + dy); if ((t === T.GRASS || t === T.GRASS2 || t === T.FOREST) && !mount) g = t; }
    tc = g !== null ? mulC(tileCol(g, x, y), 0.92) : C('#a493c4');
  }
  const side = C(snowy ? '#8f86b8' : '#8f7cae'), dark = C('#5d4a7e');
  const cxp = x + 0.5, czp = y + 0.5, tcy = (top[0] + top[1] + top[2] + top[3]) / 4 + 0.12 + hash2(x * 11, y * 13) * 0.25;
  mb.mat = 1; mb.matW = 255; mb.uvs = 1.3; mb.jit = 0.12;
  const hint = [cxp, (Math.min(...base) + tcy) / 2 - 0.4, czp];
  for (let n = 0; n < 4; n++) {
    const m = (n + 1) & 3, [ax, az] = ks[n], [bx, bz] = ks[m];
    mb.tri(cxp, tcy, czp, ax, top[n], az, bx, top[m], bz, tc, [cxp, tcy - 2, czp]);
    // sideflate der naboen ikke er klippe
    const nb = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]][n];
    if (isC(nb[0], nb[1])) continue;
    const ox = (ax + bx) / 2 - cxp, oz = (az + bz) / 2 - czp;
    const out = 0.07 + hash2(ax * 7 + bx, az * 5 + bz) * 0.12, mh = lerp((base[n] + base[m]) / 2, (top[n] + top[m]) / 2, 0.45 + hash2(ax, bz) * 0.2);
    const mx = cxp + ox * (1 + out * 2), mz = czp + oz * (1 + out * 2);
    const colB = mixC(dark, side, 0.25), colT = mixC(side, tc, 0.2);
    mb.tri(mx, mh, mz, ax, base[n], az, bx, base[m], bz, colB, hint);
    mb.tri(mx, mh, mz, bx, base[m], bz, bx, top[m], bz, side, hint);
    mb.tri(mx, mh, mz, bx, top[m], bz, ax, top[n], az, colT, hint);
    mb.tri(mx, mh, mz, ax, top[n], az, ax, base[n], az, side, hint);
  }
  mb.mat = 0; mb.jit = 0.07;
}

/* ---------- små hjelpere for modeller ---------- */
function hexa(mb, bx, bz, by, tx, tz, ty, col, top, oz = 0) {
  const h = [0, (by + ty) / 2, oz];
  const B = [[-bx, by, -bz + oz], [bx, by, -bz + oz], [bx, by, bz + oz], [-bx, by, bz + oz]];
  const U = [[-tx, ty, -tz + oz], [tx, ty, -tz + oz], [tx, ty, tz + oz], [-tx, ty, tz + oz]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; mb.quad(B[i][0], B[i][1], B[i][2], B[j][0], B[j][1], B[j][2], U[j][0], U[j][1], U[j][2], U[i][0], U[i][1], U[i][2], col, h); }
  mb.quad(U[0][0], U[0][1], U[0][2], U[1][0], U[1][1], U[1][2], U[2][0], U[2][1], U[2][2], U[3][0], U[3][1], U[3][2], top || col, h);
  mb.quad(B[0][0], B[0][1], B[0][2], B[1][0], B[1][1], B[1][2], B[2][0], B[2][1], B[2][2], B[3][0], B[3][1], B[3][2], col, h);
}
// tynt blad (en trekant) fra bakken
function blade(mb, x, y, z, lx, lz, hgt, w, a, col) {
  const c = Math.cos(a) * w, s = Math.sin(a) * w;
  mb.tri(x - c, y, z - s, x + c, y, z + s, x + lx, y + hgt, z + lz, col, null);
}
const SEG7 = { 2: 'abged', 3: 'abgcd' };
function digit(mb, ch, x, y, z, w, hgt, col) {
  const t = w * 0.22, hh = hgt / 2;
  const S = { a: [x, y + hgt - t, x + w, y + hgt], g: [x, y + hh - t / 2, x + w, y + hh + t / 2], d: [x, y, x + w, y + t],
    b: [x + w - t, y + hh, x + w, y + hgt], c: [x + w - t, y, x + w, y + hh], e: [x, y, x + t, y + hh], f: [x, y + hh, x + t, y + hgt] };
  for (const s of SEG7[ch]) { const [x0, y0, x1, y1] = S[s]; mb.box(x0, y0, z, x1, y1, z + 0.014, col); }
}
function faceOpen(x, y) {
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (walkable(x + dx, y + dy)) return Math.atan2(dx, dy);
  return 0;
}
const isWall = (x, y) => { const o = getO(x, y); return !!o && o.t === 'wall'; };
const isFence = (x, y) => { const o = getO(x, y); return !!o && o.t === 'fence'; };

/* ---------- vegger, tak og broer ---------- */
function buildWall(mb, x, y, o, h) {
  const stone = o.m === 'stone', T2 = 0.17, H = WALL_H;
  const col = C(stone ? '#a898c0' : '#c88a5a'), top = C(stone ? '#d8cce8' : '#e8b080'), post = C(stone ? '#8a7aa8' : '#7a4a2a');
  mb.push(); mb.tr(x + 0.5, h, y + 0.5);
  mb.mat = stone ? 4 : 3; mb.matW = 235; mb.uvs = stone ? 1.5 : 1.7;
  const n = [isWall(x, y - 1), isWall(x + 1, y), isWall(x, y + 1), isWall(x - 1, y)];
  if (n[0]) mb.box(-T2, -0.3, -0.5, T2, H, 0, col, top, 16);
  if (n[2]) mb.box(-T2, -0.3, 0, T2, H, 0.5, col, top, 32);
  if (n[1]) mb.box(0, -0.3, -T2, 0.5, H, T2, col, top, 2);
  if (n[3]) mb.box(-0.5, -0.3, -T2, 0, H, T2, col, top, 1);
  mb.box(-T2 - 0.035, -0.3, -T2 - 0.035, T2 + 0.035, H + 0.05, T2 + 0.035, post, top);
  mb.mat = 0;
  // vinduer på rette veggstykker
  const straightX = n[1] && n[3] && !n[0] && !n[2], straightZ = n[0] && n[2] && !n[1] && !n[3];
  if ((straightX || straightZ) && hash2(x * 5 + 1, y * 3 + 7) < 0.5) {
    mb.em = 0.45;
    const glass = C('#ffcf6a'), sill = C(stone ? '#6e5e8a' : '#5a3218');
    for (const s of [-1, 1]) {
      const d = s * (T2 + 0.006);
      if (straightX) { mb.quad(-0.2, 0.45, d, 0.2, 0.45, d, 0.2, 0.82, d, -0.2, 0.82, d, glass, [0, 0.6, 0]); }
      else { mb.quad(d, 0.45, -0.2, d, 0.45, 0.2, d, 0.82, 0.2, d, 0.82, -0.2, glass, [0, 0.6, 0]); }
      mb.em = 0;
      if (straightX) mb.box(-0.24, 0.4, s > 0 ? T2 : -T2 - 0.06, 0.24, 0.45, s > 0 ? T2 + 0.06 : -T2, sill);
      else mb.box(s > 0 ? T2 : -T2 - 0.06, 0.4, -0.24, s > 0 ? T2 + 0.06 : -T2, 0.45, 0.24, sill);
      if (straightX) mb.box(-0.015, 0.45, d - 0.01, 0.015, 0.82, d + 0.01, sill); else mb.box(d - 0.01, 0.45, -0.015, d + 0.01, 0.82, 0.015, sill);
      mb.em = 0.45;
    }
    mb.em = 0;
  }
  mb.pop();
}
// bjelker over døråpninger
function lintels(mb, b) {
  const H = WALL_H, T2 = 0.17, stone = b.mat === 'stone', col = C(stone ? '#8a7aa8' : '#7a4a2a');
  const h = groundAt(b.x0 + 0.5, b.y0 + 0.5);
  const run = (pts) => {
    let s = -1;
    for (let k = 0; k <= pts.length; k++) {
      const gap = k < pts.length && !isWall(pts[k][0], pts[k][1]);
      if (gap && s < 0) s = k;
      if (!gap && s >= 0) {
        const a = pts[s - 1], z = pts[k];
        if (a && z) mb.box(Math.min(a[0], z[0]) + 0.5 - (a[0] === z[0] ? T2 : 0), h + H - 0.22, Math.min(a[1], z[1]) + 0.5 - (a[1] === z[1] ? T2 : 0),
          Math.max(a[0], z[0]) + 0.5 + (a[0] === z[0] ? T2 : 0), h + H + 0.02, Math.max(a[1], z[1]) + 0.5 + (a[1] === z[1] ? T2 : 0), col);
        s = -1;
      }
    }
  };
  const row = (y) => { const p = []; for (let x = b.x0; x <= b.x1; x++) p.push([x, y]); return p; };
  const col2 = (x) => { const p = []; for (let y = b.y0; y <= b.y1; y++) p.push([x, y]); return p; };
  run(row(b.y0)); run(row(b.y1)); run(col2(b.x0)); run(col2(b.x1));
}
function buildRoof(mb, b) {
  mb.reset();
  const h = groundAt(b.x0 + 0.5, b.y0 + 0.5), H = h + WALL_H, ov = 0.34;
  const X0 = b.x0 + 0.5 - ov, X1 = b.x1 + 0.5 + ov, Z0 = b.y0 + 0.5 - ov, Z1 = b.y1 + 0.5 + ov;
  const alongX = b.x1 - b.x0 >= b.y1 - b.y0, span = alongX ? Z1 - Z0 : X1 - X0, R = H + span * 0.4;
  const col = C(b.roof || '#c0602a'), dk = mulC(col, 0.62), wall = C(b.mat === 'stone' ? '#a898c0' : '#c88a5a'), e = H - 0.06;
  mb.mat = 3; mb.matW = 230; mb.uvs = 2.6; mb.jit = 0.05;
  const mid = [(X0 + X1) / 2, H - 1, (Z0 + Z1) / 2];
  if (alongX) {
    const zc = (Z0 + Z1) / 2;
    mb.quad(X0, e, Z0, X1, e, Z0, X1, R, zc, X0, R, zc, col, mid);
    mb.quad(X0, e, Z1, X0, R, zc, X1, R, zc, X1, e, Z1, col, mid);
    mb.mat = 4; mb.uvs = 1.5;
    for (const x of [b.x0 + 0.5, b.x1 + 0.5]) mb.tri(x, H, b.y0 + 0.5, x, H, b.y1 + 0.5, x, R - 0.08, zc, wall, mid);
    mb.mat = 0;
    for (const z of [Z0, Z1]) mb.quad(X0, e - 0.07, z, X1, e - 0.07, z, X1, e, z, X0, e, z, dk, mid);
    mb.box(X0 - 0.02, R - 0.03, zc - 0.07, X1 + 0.02, R + 0.06, zc + 0.07, dk);
  } else {
    const xc = (X0 + X1) / 2;
    mb.quad(X0, e, Z0, xc, R, Z0, xc, R, Z1, X0, e, Z1, col, mid);
    mb.quad(X1, e, Z0, X1, e, Z1, xc, R, Z1, xc, R, Z0, col, mid);
    mb.mat = 4; mb.uvs = 1.5;
    for (const z of [b.y0 + 0.5, b.y1 + 0.5]) mb.tri(b.x0 + 0.5, H, z, b.x1 + 0.5, H, z, xc, R - 0.08, z, wall, mid);
    mb.mat = 0;
    for (const x of [X0, X1]) mb.quad(x, e - 0.07, Z0, x, e - 0.07, Z1, x, e, Z1, x, e, Z0, dk, mid);
    mb.box(xc - 0.07, R - 0.03, Z0 - 0.02, xc + 0.07, R + 0.06, Z1 + 0.02, dk);
  }
  if (b.chimney) {
    const [cx, cy] = b.chimney;
    mb.mat = 4; mb.uvs = 2;
    mb.box(cx + 0.5 - 0.17, H - 0.2, cy + 0.5 - 0.17, cx + 0.5 + 0.17, R + 0.42, cy + 0.5 + 0.17, C('#8a7a9a'), C('#2a1a2a'));
    mb.mat = 0;
  }
  if (b.dome) {
    const cx = (b.x0 + b.x1) / 2 + 0.5, cz = (b.y0 + b.y1) / 2 + 0.5;
    mb.push(); mb.tr(cx, R - 0.05, cz);
    mb.cyl(8, 0.5, 0.5, 0, 0.28, C('#d8cce8'), C('#d8cce8'));
    mb.cyl(8, 0.52, 0.36, 0.28, 0.6, C('#7a3fbf')); mb.cyl(8, 0.36, 0.02, 0.6, 0.98, C('#9a5fdf'));
    mb.em = 1; mb.push(); mb.tr(0, 1.06, 0); mb.ico(0.09, C('#ffd23f')); mb.pop(); mb.em = 0;
    mb.pop();
  }
  return { R, H, cx: (X0 + X1) / 2, cz: (Z0 + Z1) / 2 };
}
function bridgeTile(mb, x, y) {
  const ks = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], hs = ks.map(([i, j]) => DECKH[j * HW + i]);
  const plank = C('#b8703f'), dark = C('#6a3a22'), alongX = getT(x - 1, y) === T.BRIDGE || getT(x + 1, y) === T.BRIDGE;
  mb.mat = 3; mb.matW = 255; mb.uvs = 1;
  // planker: retning på tvers av gangretningen
  const P = ks.map(([i, j], n) => [i, hs[n], j]);
  mb.uvSwap = alongX;
  mb.quad(P[0][0], P[0][1], P[0][2], P[1][0], P[1][1], P[1][2], P[2][0], P[2][1], P[2][2], P[3][0], P[3][1], P[3][2], plank, [x + 0.5, hs[0] - 1, y + 0.5]);
  mb.mat = 0; mb.uvSwap = false;
  const T2 = (dir) => { const [a, b] = [[0, 1], [1, 2], [2, 3], [3, 0]][dir]; return [P[a], P[b]]; };
  const nb = [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]];
  for (let d = 0; d < 4; d++) {
    const [nx, ny] = nb[d], t = getT(nx, ny);
    if (t === T.BRIDGE) continue;
    const [A, B] = T2(d);
    mb.quad(A[0], A[1] - 0.1, A[2], B[0], B[1] - 0.1, B[2], B[0], B[1], B[2], A[0], A[1], A[2], dark, [x + 0.5, hs[0], y + 0.5]);
    if (!wetT(nx, ny) && walkable(nx, ny)) continue;
    // rekkverk mot vannet
    for (const Q of [A, B]) { mb.push(); mb.tr(Q[0] + (x + 0.5 - Q[0]) * 0.12, Q[1], Q[2] + (y + 0.5 - Q[2]) * 0.12); mb.box(-0.04, -0.5, -0.04, 0.04, 0.5, 0.04, dark); mb.pop(); }
    const ix = (x + 0.5 - (A[0] + B[0]) / 2) * 0.12, iz = (y + 0.5 - (A[2] + B[2]) / 2) * 0.12;
    const ax = A[0] + ix, az = A[2] + iz, bx = B[0] + ix, bz = B[2] + iz;
    mb.push(); mb.tr((ax + bx) / 2, (A[1] + B[1]) / 2 + 0.42, (az + bz) / 2); mb.ry(Math.atan2(bx - ax, bz - az));
    mb.box(-0.035, -0.035, -0.5, 0.035, 0.035, 0.5, C('#d08a4a')); mb.pop();
  }
}

/* ---------- gjenstander ---------- */
const OBJ_BOX = { tree: [0.42, 1.9], pine: [0.38, 1.8], bigshroom: [0.5, 1.35], deadtree: [0.35, 1.3], lamp: [0.25, 1.35], furnace: [0.45, 1.25], wall: [0.5, 1.15],
  scarecrow: [0.4, 1.3], tent: [0.48, 1.0], sign: [0.38, 1.0], well: [0.45, 1.35], altar: [0.48, 0.75], grave: [0.32, 0.75], boulder: [0.45, 0.75], range: [0.45, 0.9],
  booth: [0.5, 0.95], counter: [0.5, 0.95], rock: [0.45, 0.75], fish: [0.45, 0.25], bush: [0.45, 0.75], crate: [0.38, 0.7], barrel: [0.32, 0.8], table: [0.45, 0.6],
  bench: [0.45, 0.6], anvil: [0.4, 0.6], hay: [0.45, 0.6], fence: [0.2, 0.75], fire: [0.35, 0.6], campfire: [0.42, 0.6], crop: [0.45, 0.6], reed: [0.4, 0.7], shroom: [0.4, 0.4] };
function treeBuild(mb, o, x, y, h, R) {
  const st = TREE_STYLE[o.k], s = 0.9 + R() * 0.25, seed = (x * 31 + y * 17) & 255;
  mb.push(); mb.tr(x + 0.5 + (R() - 0.5) * 0.14, h, y + 0.5 + (R() - 0.5) * 0.14); mb.ry(R() * TAU); mb.sc(s, s, s);
  const trunk = C(st.trunk), c = C(st.c), hi = C(st.h), d = C(st.d);
  mb.mat = 1; mb.matW = 200; mb.uvs = 4;
  if (depleted(o)) {
    mb.cyl(7, 0.18, 0.15, -0.05, 0.17, trunk, C('#f0d0b0')); mb.mat = 0;
    mb.push(); mb.tr(0.12, 0, 0.05); mb.rz(-1.2); mb.cyl(5, 0.05, 0.03, 0, 0.22, trunk); mb.pop();
    mb.pop(); return;
  }
  mb.push(); mb.rz((R() - 0.5) * 0.16);
  if (o.k === 'barlind') mb.cyl(6, 0.13, 0.09, -0.05, 0.55, trunk);
  else mb.cyl(6, 0.12, 0.075, -0.05, o.k === 'selje' ? 0.9 : 0.8, trunk);
  mb.pop(); mb.mat = 0;
  mb.sway = 1; mb.gy = h + 0.45 * s; mb.swayH = 1.2 * s;
  if (o.k === 'tre') {
    for (const [bx, by, bz, r] of [[-0.2, 0.98, 0.05, 0.33], [0.22, 1.02, -0.04, 0.31], [0.02, 1.32, 0.02, 0.36]]) { mb.push(); mb.tr(bx, by, bz); mb.ico(r, c, 0.22, seed + bx * 10, 0.88, 0, hi); mb.pop(); }
    // gyllen spiral rundt toppen
    mb.em = 0.65; mb.sway = 1;
    const gold = C('#ffd27a');
    let prev = null;
    for (let k = 0; k <= 28; k++) {
      const f = k / 28, a = f * 2.6 * TAU, r = 0.42 - f * 0.34, yy = 1.12 + f * 0.6, p = [Math.cos(a) * r, yy, Math.sin(a) * r];
      if (prev) mb.quad(prev[0], prev[1], prev[2], p[0], p[1], p[2], p[0], p[1] + 0.05, p[2], prev[0], prev[1] + 0.05, prev[2], gold, [0, yy, 0]);
      prev = p;
    }
    mb.em = 0;
  } else if (o.k === 'eik') {
    const tet = (cx, cy, cz, e, dep) => {
      if (dep === 0) {
        const r = e / Math.sqrt(3), hg = e * 0.8165, A = [cx, cy + hg, cz], V = [0, 1, 2].map(i => [cx + Math.cos(i * TAU / 3 + 0.3) * r, cy, cz + Math.sin(i * TAU / 3 + 0.3) * r]);
        const hint = [cx, cy + hg * 0.25, cz];
        for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; mb.tri(A[0], A[1], A[2], V[i][0], V[i][1], V[i][2], V[j][0], V[j][1], V[j][2], cy > 1.15 ? hi : c, hint); }
        mb.tri(V[0][0], V[0][1], V[0][2], V[1][0], V[1][1], V[1][2], V[2][0], V[2][1], V[2][2], d, hint);
        return;
      }
      const r = e / Math.sqrt(3), hg = e * 0.8165;
      tet(cx, cy + hg / 2, cz, e / 2, dep - 1);
      for (let i = 0; i < 3; i++) tet(cx + Math.cos(i * TAU / 3 + 0.3) * r / 2, cy, cz + Math.sin(i * TAU / 3 + 0.3) * r / 2, e / 2, dep - 1);
    };
    tet(0, 0.62, 0, 1.3, 2);
  } else if (o.k === 'selje') {
    mb.push(); mb.tr(0, 1.02, 0); mb.ico(0.46, c, 0.2, seed, 0.62, 0, hi); mb.pop();
    mb.push(); mb.tr(0.12, 1.28, -0.05); mb.ico(0.28, c, 0.2, seed + 5, 0.7, 0, hi); mb.pop();
    const strand = C('#c8ef5a');
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * TAU + R() * 0.3, r = 0.38 + R() * 0.08, len = 0.38 + R() * 0.22, cx2 = Math.cos(a) * r, cz2 = Math.sin(a) * r, tx = -Math.sin(a) * 0.035, tz = Math.cos(a) * 0.035;
      mb.quad(cx2 - tx, 0.98, cz2 - tz, cx2 + tx, 0.98, cz2 + tz, cx2 * 1.08 + tx, 0.98 - len, cz2 * 1.08 + tz, cx2 * 1.08 - tx, 0.98 - len, cz2 * 1.08 - tz, strand, null);
    }
    mb.em = 0.25;
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(), r = 0.25 + R() * 0.15; mb.push(); mb.tr(Math.cos(a) * r, 0.72 + R() * 0.12, Math.sin(a) * r); mb.oct(0.05, -0.1, 0.06, C('#ff8a3d')); mb.pop(); }
    mb.em = 0;
  } else {
    mb.cyl(7, 0.58, 0.14, 0.32, 0.92, d, c); mb.cyl(7, 0.46, 0.08, 0.78, 1.34, c, hi, false, 0.4); mb.cyl(7, 0.32, 0.0, 1.2, 1.78, hi, hi, false, 0.9);
    mb.em = 1;
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(), r = 0.55 + R() * 0.2; mb.push(); mb.tr(Math.cos(a) * r, 0.7 + R() * 0.9, Math.sin(a) * r); mb.oct(0.035, -0.05, 0.05, i % 2 ? C('#ffffff') : C('#d9a8ff')); mb.pop(); }
    mb.em = 0;
  }
  mb.sway = 0;
  mb.pop();
}
const ORE_C = { kobber: '#ff8a3d', tinn: '#e6ecf5', jern: '#c0503a', kull: '#1d1f24', gull: '#ffd23f' };
function rockBuild(mb, o, x, y, h, R) {
  const seed = (x * 7 + y * 13) & 255;
  mb.push(); mb.tr(x + 0.5, h, y + 0.5); mb.ry(R() * TAU);
  mb.mat = 1; mb.matW = 255; mb.uvs = 2; mb.jit = 0.1;
  if (depleted(o)) { mb.push(); mb.tr(0, 0.08, 0); mb.ico(0.32, C('#6a6080'), 0.25, seed, 0.5, 0, C('#857a9c')); mb.pop(); mb.mat = 0; mb.jit = 0.07; mb.pop(); return; }
  mb.push(); mb.tr(0, 0.2, 0); mb.ico(0.42, C('#7a6e96'), 0.22, seed, 0.72, 0, C('#a99cc4')); mb.pop();
  mb.mat = 0; mb.jit = 0.07;
  mb.em = o.k === 'gull' ? 0.6 : o.k === 'kull' ? 0 : 0.22;
  const oc = C(ORE_C[o.k]);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + R() * 0.6, el = 0.35 + R() * 0.75, ce = Math.cos(el);
    mb.push(); mb.tr(Math.cos(a) * ce * 0.36, 0.2 + Math.sin(el) * 0.28, Math.sin(a) * ce * 0.36); mb.ry(Math.PI - a); mb.rz(Math.PI / 2 - el);
    mb.oct(0.06, -0.02, 0.16 + R() * 0.06, oc, 4, R()); mb.pop();
  }
  mb.em = 0;
  mb.pop();
}
function fireBuild(mb, o, x, y, h, R) {
  mb.push(); mb.tr(x + 0.5, h, y + 0.5);
  if (o.t === 'campfire') for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; mb.push(); mb.tr(Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34); mb.ico(0.075, C('#8a7a9a'), 0.3, i, 0.7); mb.pop(); }
  for (const a of [0.6, -0.6, 1.9]) { mb.push(); mb.tr(0, 0.07, 0); mb.ry(a); mb.rx(Math.PI / 2 - 0.12); mb.cyl(5, 0.05, 0.045, -0.26, 0.26, C(a > 0 ? '#6a3a2a' : '#7a4a2a'), C('#f0b070')); mb.pop(); }
  mb.em = 1; mb.push(); mb.tr(0, 0.04, 0); mb.ico(0.12, C('#ff6a2a'), 0.3, 3, 0.4); mb.pop(); mb.em = 0;
  mb.pop();
}
// statiske gjenstander; legger animerte deler i props
function objBuild(mb, o, x, y, h, R, props) {
  const cx = x + 0.5, cz = y + 0.5;
  mb.push(); mb.tr(cx, h, cz);
  const wood = C('#b8783a'), dwood = C('#6a3a1a');
  switch (o.t) {
    case 'booth': case 'counter': {
      mb.ry(faceOpen(x, y));
      mb.mat = 3; mb.uvs = 2; mb.box(-0.5, 0, -0.42, 0.5, 0.78, 0.42, C('#8a5232')); mb.mat = 0;
      mb.box(-0.52, 0.78, -0.46, 0.52, 0.86, 0.46, C(o.t === 'booth' ? '#2aa08f' : '#e0a030'), C(o.t === 'booth' ? '#3ac0ae' : '#f0b848'));
      if (o.t === 'booth') {
        mb.box(-0.5, 0.86, -0.06, -0.44, 1.3, 0.06, C('#5a3a22')); mb.box(0.44, 0.86, -0.06, 0.5, 1.3, 0.06, C('#5a3a22'));
        if (x % 2 === 0) { mb.box(-0.2, 0.3, 0.42, 0.2, 0.62, 0.44, C('#ffd23f')); mb.em = 0.3; digit(mb, 2, -0.15, 0.36, 0.44, 0.11, 0.2, C('#3a1a4a')); digit(mb, 3, 0.03, 0.36, 0.44, 0.11, 0.2, C('#3a1a4a')); mb.em = 0; }
      } else {
        mb.push(); mb.tr(-0.22, 0.86, 0); mb.ico(0.09, C('#ff5fa2'), 0.05, 2, 0.8); mb.pop();
        mb.box(0.08, 0.86, -0.1, 0.24, 1.0, 0.06, C('#fff0d8'));
      }
      break;
    }
    case 'furnace': {
      mb.ry(faceOpen(x, y)); mb.mat = 4; mb.uvs = 2;
      mb.cyl(8, 0.46, 0.36, 0, 0.92, C('#7a6a96'), C('#a99cc4'), false, Math.PI / 8);
      mb.cyl(6, 0.14, 0.11, 0.92, 1.25, C('#5a4a72'), C('#1a0a14')); mb.mat = 0;
      mb.box(-0.22, 0.12, 0.3, 0.22, 0.5, 0.44, C('#2a0a1a'));
      mb.em = 1; mb.quad(-0.17, 0.14, 0.445, 0.17, 0.14, 0.445, 0.17, 0.46, 0.445, -0.17, 0.46, 0.445, C('#ff7a2a'), [0, 0.3, 0]); mb.em = 0;
      props.push({ k: 'furnace', x: cx, y: h + 0.3, z: cz, a: faceOpen(x, y) });
      break;
    }
    case 'anvil': {
      mb.ry(faceOpen(x, y) + Math.PI / 2);
      mb.mat = 1; mb.cyl(7, 0.2, 0.18, 0, 0.28, C('#7a4a2a'), C('#c08a58')); mb.mat = 0;
      mb.box(-0.1, 0.28, -0.08, 0.1, 0.36, 0.08, C('#3a3a48'));
      mb.box(-0.26, 0.36, -0.12, 0.2, 0.48, 0.12, C('#4a4a5a'), C('#8a8a9a'));
      mb.push(); mb.tr(0.2, 0.42, 0); mb.rz(-Math.PI / 2); mb.cyl(5, 0.07, 0.0, 0, 0.2, C('#4a4a5a')); mb.pop();
      break;
    }
    case 'range': {
      mb.ry(faceOpen(x, y)); mb.mat = 4; mb.uvs = 2;
      mb.box(-0.42, 0, -0.4, 0.42, 0.62, 0.4, C('#3a3248'), C('#5a5068')); mb.mat = 0;
      mb.box(-0.3, 0.1, 0.4, 0.3, 0.42, 0.42, C('#1a0a14'));
      mb.em = 0.9; mb.quad(-0.24, 0.14, 0.425, 0.24, 0.14, 0.425, 0.24, 0.38, 0.425, -0.24, 0.38, 0.425, C('#ff7a3a'), [0, 0.3, 0]); mb.em = 0;
      mb.push(); mb.tr(0.08, 0.62, -0.05); mb.cyl(8, 0.17, 0.19, 0, 0.18, C('#c77dff'), C('#5a2a7a')); mb.pop();
      mb.push(); mb.tr(0, 0, -0.3); mb.cyl(6, 0.07, 0.06, 0.62, 1.4, C('#5a5068'), C('#2a1a2a')); mb.pop();
      props.push({ k: 'steam', x: cx + 0.06, y: h + 0.85, z: cz - 0.04 });
      break;
    }
    case 'altar': {
      mb.ry(faceOpen(x, y)); mb.mat = 4; mb.uvs = 2;
      mb.box(-0.46, 0, -0.4, 0.46, 0.5, 0.4, C('#d8cce8'), C('#f4ecff')); mb.mat = 0;
      mb.box(-0.5, 0.5, -0.44, 0.5, 0.56, 0.44, C('#c0b0d8'), C('#fff8ff'));
      mb.em = 0.6; mb.box(-0.18, 0.2, 0.4, 0.18, 0.4, 0.405, C('#a46bff')); mb.em = 0;
      props.push({ k: 'altar', x: cx, y: h + 1.0, z: cz });
      break;
    }
    case 'fire': case 'campfire': break;
    case 'sign': {
      mb.ry(faceOpen(x, y) + (hash2(x, y) - 0.5) * 0.5);
      mb.mat = 1; mb.cyl(5, 0.05, 0.045, 0, 0.92, C('#6a3a2a')); mb.mat = 3; mb.uvs = 3;
      mb.box(-0.36, 0.56, -0.04, 0.36, 0.86, 0.04, C('#e0a030'), C('#f0c060')); mb.mat = 0;
      for (const yy of [0.66, 0.76]) mb.box(-0.24, yy, 0.04, 0.2, yy + 0.025, 0.05, C('#6a3a2a'));
      break;
    }
    case 'well': {
      mb.mat = 4; mb.uvs = 2;
      mb.cyl(10, 0.44, 0.42, 0, 0.42, C('#8a7aa8'), null);
      mb.mat = 0;
      for (let i = 0; i < 10; i++) { const a0 = i / 10 * TAU, a1 = (i + 1) / 10 * TAU; mb.quad(Math.cos(a0) * 0.42, 0.42, Math.sin(a0) * 0.42, Math.cos(a1) * 0.42, 0.42, Math.sin(a1) * 0.42, Math.cos(a1) * 0.3, 0.42, Math.sin(a1) * 0.3, Math.cos(a0) * 0.3, 0.42, Math.sin(a0) * 0.3, C('#b8a8cc'), [0, 0, 0]); }
      mb.em = 0.35; mb.cyl(10, 0.3, 0.3, 0.2, 0.36, C('#2ec4d6'), C('#3ad8e8')); mb.em = 0;
      for (const s of [-1, 1]) mb.box(s * 0.4 - 0.04, 0.4, -0.04, s * 0.4 + 0.04, 1.12, 0.04, C('#6a3a2a'));
      mb.box(-0.44, 0.98, -0.03, 0.44, 1.04, 0.03, C('#6a3a2a'));
      mb.cyl(4, 0.64, 0.0, 1.08, 1.42, C('#d13b7a'), null, true, Math.PI / 4);
      props.push({ k: 'well', x: cx, y: h + 0.37, z: cz });
      break;
    }
    case 'lamp': {
      mb.cyl(6, 0.1, 0.08, 0, 0.1, C('#3a2a4a')); mb.cyl(5, 0.035, 0.03, 0.1, 0.84, C('#3a2a4a'));
      mb.cyl(6, 0.09, 0.12, 0.82, 0.9, C('#4a3a5a'));
      mb.cyl(6, 0.08, 0.1, 1.3, 1.36, C('#4a3a5a'), C('#2a1a3a'));
      props.push({ k: 'lamp', x: cx, y: h + 1.1, z: cz, hue: x * 40 });
      break;
    }
    case 'crate': {
      mb.ry(hash2(x, y) * 0.6); mb.mat = 3; mb.uvs = 2.2;
      mb.box(-0.34, 0, -0.34, 0.34, 0.66, 0.34, wood, C('#d0904a')); mb.mat = 0;
      for (const z of [-0.345, 0.345]) { mb.push(); mb.tr(0, 0.33, z); mb.rz(0.78); mb.box(-0.43, -0.035, -0.01, 0.43, 0.035, 0.01, dwood); mb.pop(); }
      break;
    }
    case 'barrel': {
      mb.mat = 3; mb.uvs = 3;
      mb.cyl(9, 0.26, 0.32, 0, 0.38, C('#9a5a32')); mb.cyl(9, 0.32, 0.26, 0.38, 0.76, C('#9a5a32'), C('#c07a4a')); mb.mat = 0;
      for (const yy of [0.12, 0.62]) mb.cyl(9, 0.295, 0.295, yy, yy + 0.04, C('#3a3a48'), null);
      break;
    }
    case 'table': case 'bench': {
      mb.ry(hash2(x * 3, y) < 0.5 ? 0 : Math.PI / 2); mb.mat = 3; mb.uvs = 2;
      const top = o.t === 'table' ? 0.56 : 0.42;
      mb.box(-0.44, top - 0.06, -0.3, 0.44, top, 0.3, wood, C('#d0904a')); mb.mat = 0;
      for (const sx of [-0.36, 0.36]) for (const sz of [-0.22, 0.22]) mb.box(sx - 0.04, 0, sz - 0.04, sx + 0.04, top - 0.06, sz + 0.04, dwood);
      if (o.t === 'bench') mb.box(-0.44, top, -0.3, 0.44, top + 0.32, -0.24, wood);
      else { mb.cyl(8, 0.12, 0.12, top, top + 0.02, C('#ffffff')); mb.push(); mb.tr(0.22, top, 0.08); mb.cyl(6, 0.05, 0.06, 0, 0.1, C('#ff5fa2')); mb.pop(); }
      break;
    }
    case 'fence': {
      const col = C('#a86a3a'), pc = C('#7a4a2a');
      mb.box(-0.06, -0.1, -0.06, 0.06, 0.72, 0.06, pc, C('#c08a58'));
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (const [dx, dy] of dirs) if (isFence(x + dx, y + dy)) {
        for (const yy of [0.32, 0.56]) {
          if (dx) mb.box(dx > 0 ? 0 : -0.5, yy, -0.03, dx > 0 ? 0.5 : 0, yy + 0.07, 0.03, col);
          else mb.box(-0.03, yy, dy > 0 ? 0 : -0.5, 0.03, yy + 0.07, dy > 0 ? 0.5 : 0, col);
        }
      }
      break;
    }
    case 'bush': {
      const seed = x * 5 + y;
      mb.sway = 0.5; mb.gy = h; mb.swayH = 0.8;
      for (const [bx, by, bz, r] of [[-0.17, 0.26, 0.04, 0.25], [0.17, 0.24, -0.06, 0.25], [0, 0.42, 0, 0.27]]) { mb.push(); mb.tr(bx, by, bz); mb.ico(r, C('#2a8a62'), 0.22, seed + r * 10, 0.85, 0, C('#5ac08a')); mb.pop(); }
      mb.em = 0.3;
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + x, r = 0.3; mb.push(); mb.tr(Math.cos(a) * r, 0.3 + (i % 3) * 0.1, Math.sin(a) * r); mb.ico(0.045, C('#ff5fa2')); mb.pop(); }
      mb.em = 0; mb.sway = 0;
      break;
    }
    case 'boulder': {
      mb.ry(R() * TAU); mb.mat = 1; mb.uvs = 2; mb.jit = 0.12;
      mb.push(); mb.tr(0, 0.24, 0); mb.ico(0.44, C('#7a6a96'), 0.24, x + y * 3, 0.7, 0, C('#a99cc4')); mb.pop();
      mb.mat = 0; mb.jit = 0.07;
      if (o.snow) { mb.push(); mb.tr(0, 0.46, 0); mb.ico(0.3, C('#f4f0ff'), 0.15, x, 0.35); mb.pop(); }
      break;
    }
    case 'pine': {
      mb.ry(R() * TAU); const s = 0.9 + R() * 0.25; mb.sc(s, s, s);
      mb.cyl(5, 0.08, 0.06, 0, 0.4, C('#4a3a5a'));
      mb.sway = 0.6; mb.gy = h + 0.3; mb.swayH = 1.6;
      const cols = [C('#2a8aa8'), C('#3fb8c8'), C('#2a8aa8')];
      for (let i = 0; i < 3; i++) {
        const y0 = 0.25 + i * 0.42, w = 0.5 - i * 0.12;
        mb.cyl(6, w, 0.02, y0, y0 + 0.62, cols[i], null, true, i * 0.5);
        if (o.snow) mb.cyl(6, w * 0.45, 0.0, y0 + 0.34, y0 + 0.64, C('#f4f0ff'), null, false, i * 0.5);
      }
      mb.sway = 0;
      break;
    }
    case 'deadtree': {
      mb.ry(R() * TAU); const g = C('#5a5a6a');
      mb.mat = 1; mb.uvs = 4;
      mb.cyl(5, 0.1, 0.06, 0, 0.95, g);
      for (const [yy, ang, ry2, len] of [[0.5, 0.9, 0, 0.45], [0.66, 0.8, 2.6, 0.42], [0.8, 0.5, 4.4, 0.3]]) { mb.push(); mb.tr(0, yy, 0); mb.ry(ry2); mb.rz(ang); mb.cyl(4, 0.045, 0.02, 0, len, g); mb.pop(); }
      mb.mat = 0;
      props.push({ k: 'orb', x: cx + Math.cos(-R() * TAU) * 0, y: h + 1.15, z: cz });
      break;
    }
    case 'grave': {
      mb.ry(faceOpen(x, y) * 0 + (hash2(x, y) - 0.5) * 0.3);
      mb.push(); mb.tr(0, 0, 0.12); mb.sc(1, 0.35, 1.3); mb.ico(0.28, C('#5a4a3a'), 0.2, x * 3 + y); mb.pop();
      mb.mat = 1; mb.uvs = 3;
      mb.box(-0.22, 0, -0.17, 0.22, 0.52, -0.05, C('#8a8aa0'), C('#a8a8c0'));
      mb.push(); mb.tr(0, 0.52, -0.11); mb.rx(Math.PI / 2); mb.cyl(8, 0.22, 0.22, -0.06, 0.06, C('#8a8aa0'), C('#9a9ab4'), true); mb.pop();
      mb.mat = 0;
      mb.box(-0.1, 0.32, -0.052, 0.1, 0.36, -0.04, C('#4a4a60')); mb.box(-0.02, 0.22, -0.052, 0.02, 0.48, -0.04, C('#4a4a60'));
      break;
    }
    case 'tent': {
      mb.ry(faceOpen(x, y));
      const c = C('#c0602a'), s2 = C('#ffd23f');
      const hint = [0, 0.3, 0];
      mb.quad(-0.5, 0, -0.45, -0.5, 0, 0.45, 0, 0.95, 0.45, 0, 0.95, -0.45, c, hint);
      mb.quad(0.5, 0, -0.45, 0, 0.95, -0.45, 0, 0.95, 0.45, 0.5, 0, 0.45, c, hint);
      mb.tri(-0.5, 0, -0.45, 0, 0.95, -0.45, 0.5, 0, -0.45, c, hint);
      mb.tri(-0.5, 0, 0.45, 0.5, 0, 0.45, 0, 0.95, 0.45, s2, hint);
      mb.tri(-0.16, 0, 0.455, 0.16, 0, 0.455, 0, 0.45, 0.455, C('#2a1a10'), hint);
      mb.box(-0.03, 0.9, -0.5, 0.03, 1.02, 0.5, C('#6a3a2a'));
      break;
    }
    case 'hay': {
      mb.ry(hash2(x, y) * TAU); mb.push(); mb.tr(0, 0.3, 0); mb.rz(Math.PI / 2);
      mb.mat = 3; mb.uvs = 5; mb.cyl(9, 0.3, 0.3, -0.38, 0.38, C('#e8c24a'), C('#c8a030'), true); mb.mat = 0; mb.pop();
      break;
    }
    case 'scarecrow': {
      mb.ry(faceOpen(x, y));
      mb.cyl(5, 0.04, 0.035, 0, 1.0, C('#6a3a1a')); mb.box(-0.42, 0.7, -0.03, 0.42, 0.76, 0.03, C('#6a3a1a'));
      hexa(mb, 0.16, 0.09, 0.45, 0.2, 0.1, 0.82, C('#d13b7a'));
      mb.push(); mb.tr(0, 0.95, 0); mb.ico(0.13, C('#e8c24a'), 0.12, 4); mb.pop();
      mb.cyl(8, 0.2, 0.2, 1.03, 1.05, C('#7a3fbf')); mb.cyl(6, 0.11, 0.0, 1.05, 1.32, C('#7a3fbf'));
      mb.box(-0.06, 0.97, 0.11, -0.03, 1.0, 0.13, C('#2a1a1a')); mb.box(0.03, 0.97, 0.11, 0.06, 1.0, 0.13, C('#2a1a1a'));
      break;
    }
    case 'crop': {
      mb.sway = 1; mb.gy = h; mb.swayH = 0.55;
      for (let i = 0; i < 5; i++) {
        const sx = -0.34 + i * 0.17 + (R() - 0.5) * 0.06, sz = (R() - 0.5) * 0.5, hg = 0.36 + R() * 0.14;
        blade(mb, sx, 0, sz, 0, 0, hg, 0.025, R() * 3, C('#7a8a2a'));
        mb.push(); mb.tr(sx, hg - 0.06, sz); mb.oct(0.04, -0.06, 0.1, C('#ffd23f'), 4, R()); mb.pop();
      }
      mb.sway = 0;
      break;
    }
    case 'reed': {
      mb.sway = 1; mb.gy = h; mb.swayH = 0.65;
      for (let i = 0; i < 4; i++) {
        const sx = (R() - 0.5) * 0.6, sz = (R() - 0.5) * 0.6, hg = 0.5 + R() * 0.2;
        blade(mb, sx, 0, sz, (R() - 0.5) * 0.1, (R() - 0.5) * 0.1, hg, 0.022, R() * 3, C('#4a8a5a'));
        mb.push(); mb.tr(sx, hg * 0.72, sz); mb.cyl(5, 0.03, 0.03, 0, 0.13, C('#7a4a3a'), C('#8a5a4a')); mb.pop();
      }
      mb.sway = 0;
      break;
    }
    case 'shroom': {
      const cols = ['#6be4ff', '#ff5fa2', '#ffd23f', '#9dff6a'], c = C(cols[Math.floor((o.h || 0) * 4) % 4]);
      for (let i = 0; i < 3; i++) {
        const sx = -0.2 + i * 0.2 + (R() - 0.5) * 0.08, sz = (R() - 0.5) * 0.4, hg = 0.12 + (i % 2) * 0.08;
        mb.push(); mb.tr(sx, 0, sz);
        mb.cyl(5, 0.025, 0.022, 0, hg, C('#f4ecd8'));
        mb.em = 0.85; mb.cyl(7, 0.085, 0.0, hg, hg + 0.075, c, null, true); mb.em = 0;
        mb.pop();
      }
      props.push({ k: 'shroom', x: cx, y: h + 0.2, z: cz, c: cols[Math.floor((o.h || 0) * 4) % 4] });
      break;
    }
    case 'bigshroom': {
      const cols = ['#ff5fa2', '#7a3fbf', '#ff8a3d', '#2ec4b6'], cs = cols[Math.floor((o.h || 0) * 4) % 4], c = C(cs);
      mb.ry(R() * TAU);
      mb.cyl(7, 0.15, 0.12, 0, 0.98, C('#f4ecd8'), null);
      mb.em = 0.35;
      mb.cyl(10, 0.66, 0.4, 0.9, 1.15, c, null, true); mb.cyl(10, 0.4, 0.0, 1.15, 1.34, c, null);
      mb.em = 0.6; mb.cyl(10, 0.6, 0.6, 0.88, 0.9, darkC(cs, 0.6), null); mb.em = 0;
      for (const [dx, dy, dz, r] of [[-0.3, 1.1, 0.25, 0.07], [0.1, 1.27, -0.1, 0.08], [0.34, 1.06, -0.2, 0.06], [-0.1, 1.15, -0.4, 0.05], [0.25, 1.12, 0.32, 0.05]]) { mb.push(); mb.tr(dx, dy, dz); mb.ico(r, C('#ffffff'), 0, 0, 0.5); mb.pop(); }
      props.push({ k: 'bigshroom', x: cx, y: h + 1.05, z: cz, c: cs });
      break;
    }
    case 'fish': props.push({ k: 'fish', x: cx, y: WL, z: cz, ox: x, oy: y }); break;
  }
  mb.pop();
}
// pynt på bakken: gresstuster, blomster, småstein, skjell og lysprikker
function decor(mb, x, y, t, R, q) {
  const gx = x + 0.5, gz = y + 0.5, flowerH = hash2(x * 7 + 3, y * 13 + 5);
  if (t === T.GRASS || t === T.GRASS2 || t === T.FOREST) {
    const n = q > 1 ? 1 + (R() < 0.5 ? 1 : 0) : q > 0 ? (R() < 0.5 ? 1 : 0) : 0;
    mb.sway = 1; mb.swayH = 0.22;
    for (let k = 0; k < n; k++) {
      const px = x + 0.12 + R() * 0.76, pz = y + 0.12 + R() * 0.76, gh = groundAt(px, pz);
      const base = tileCol(t, px, pz), col = mulC(base, t === T.FOREST ? 1.25 : 0.82 + R() * 0.3);
      mb.gy = gh;
      for (let b = 0; b < 3; b++) blade(mb, px + (R() - 0.5) * 0.08, gh - 0.01, pz + (R() - 0.5) * 0.08, (R() - 0.5) * 0.08, (R() - 0.5) * 0.08, 0.1 + R() * 0.1, 0.022, R() * 3, clampC(col));
    }
    if (t !== T.FOREST && flowerH < 0.12 && q > 0) {
      const fc = C(FLOWER_C[Math.floor(R() * FLOWER_C.length)]);
      for (let k = 0; k < 4; k++) {
        const px = x + 0.15 + R() * 0.7, pz = y + 0.15 + R() * 0.7, gh = groundAt(px, pz), hg = 0.1 + R() * 0.06;
        mb.gy = gh; blade(mb, px, gh, pz, 0, 0, hg, 0.012, R() * 3, C('#3a8a4a'));
        mb.push(); mb.tr(px, gh + hg, pz); mb.ry(R() * 3); mb.em = 0.15;
        for (let p = 0; p < 4; p++) { const a = p * Math.PI / 2; mb.tri(0, 0, 0, Math.cos(a - 0.4) * 0.05, 0.01, Math.sin(a - 0.4) * 0.05, Math.cos(a + 0.4) * 0.05, 0.01, Math.sin(a + 0.4) * 0.05, fc, [0, -1, 0]); }
        mb.em = 0; mb.pop();
      }
    }
    mb.sway = 0;
    if (t === T.FOREST && flowerH < 0.35 && q > 0) {
      mb.em = 1;
      for (let k = 0; k < 2; k++) { const px = x + R(), pz = y + R(); mb.push(); mb.tr(px, groundAt(px, pz) + 0.03, pz); mb.oct(0.025, -0.02, 0.03, R() < 0.5 ? C('#78ffe6') : C('#ff78e6')); mb.pop(); }
      mb.em = 0;
    }
  } else if ((t === T.PATH || t === T.DIRT) && q > 0) {
    for (let k = 0; k < (R() < 0.5 ? 1 : 2); k++) { const px = x + R(), pz = y + R(); mb.push(); mb.tr(px, groundAt(px, pz), pz); mb.ry(R() * 3); mb.oct(0.04, -0.01, 0.04, R() < 0.5 ? C('#8a6a5a') : C('#c8b0a0'), 3); mb.pop(); }
  } else if (t === T.SAND && flowerH < 0.3 && q > 0) {
    const px = x + R(), pz = y + R(); mb.push(); mb.tr(px, groundAt(px, pz), pz); mb.ry(R() * 3); mb.oct(0.05, -0.01, 0.025, C('#ffaac8'), 5); mb.pop();
  } else if (t === T.ROCKG && flowerH < 0.25 && q > 0) {
    const px = x + R(), pz = y + R(); mb.push(); mb.tr(px, groundAt(px, pz), pz); mb.ry(R() * 3); mb.ico(0.07, C('#9a8cb8'), 0.3, x, 0.6); mb.pop();
  }
}

/* ---------- figurer ---------- */
const DARK = '#2a1a20';
function weaponMesh(kind, c, d, glow) {
  const mb = new MB(256);
  const metal = C(c || '#c0c8d0'), dk = C(d || '#5a3a2a'), wood = C('#8a5a32');
  switch (kind) {
    case 'sword': case 'dagger': {
      const L = kind === 'sword' ? 0.56 : 0.34;
      mb.box(-0.018, -0.018, -0.07, 0.018, 0.018, 0.06, C('#5a3a2a'));
      mb.box(-0.09, -0.022, 0.05, 0.09, 0.022, 0.085, C('#ffd23f'));
      if (glow) mb.em = 0.7;
      mb.box(-0.03, -0.009, 0.085, 0.03, 0.009, L, metal);
      mb.tri(-0.03, 0, L, 0.03, 0, L, 0, 0, L + 0.07, metal, null);
      mb.em = 0;
      mb.box(-0.006, 0.009, 0.1, 0.006, 0.012, L - 0.03, dk);
      break;
    }
    case 'axe':
      mb.box(-0.02, -0.02, -0.08, 0.02, 0.02, 0.46, wood);
      mb.box(-0.012, 0.0, 0.32, 0.012, 0.17, 0.46, metal); mb.box(-0.012, 0.15, 0.3, 0.012, 0.2, 0.48, metal);
      break;
    case 'pick':
      mb.box(-0.02, -0.02, -0.08, 0.02, 0.02, 0.46, wood);
      mb.box(-0.02, -0.18, 0.4, 0.02, 0.18, 0.46, metal);
      mb.tri(-0.02, 0.18, 0.4, 0.02, 0.18, 0.46, 0, 0.26, 0.37, metal, null); mb.tri(-0.02, -0.18, 0.4, 0.02, -0.18, 0.46, 0, -0.26, 0.37, metal, null);
      break;
    case 'hammer':
      mb.box(-0.018, -0.018, -0.05, 0.018, 0.018, 0.32, wood); mb.box(-0.05, -0.08, 0.26, 0.05, 0.08, 0.36, C('#5a5a6a'));
      break;
    case 'rod':
      mb.box(-0.012, -0.012, -0.08, 0.012, 0.012, 0.95, C('#a86a3a')); mb.box(-0.025, -0.025, 0.05, 0.025, 0.025, 0.12, C('#3a3a48'));
      break;
    case 'club':
      mb.push(); mb.rx(Math.PI / 2); mb.cyl(6, 0.035, 0.085, -0.08, 0.5, C('#7a5a3a')); mb.pop();
      mb.push(); mb.tr(0, 0, 0.52); mb.ico(0.11, C('#8a6a4a'), 0.2, 3); mb.pop();
      break;
    case 'flute':
      mb.push(); mb.rz(Math.PI / 2); mb.cyl(6, 0.022, 0.022, -0.2, 0.2, C('#c0a060'), C('#806030'), true); mb.pop();
      for (let i = 0; i < 4; i++) mb.box(-0.12 + i * 0.07, 0.018, -0.008, -0.105 + i * 0.07, 0.026, 0.008, C('#3a2a10'));
      break;
  }
  return meshOf(mb);
}
const _wpn = new Map();
function weapon3(kind, c, d, glow) { const k = kind + c + d + glow; let m = _wpn.get(k); if (!m) { m = weaponMesh(kind, c, d, glow); _wpn.set(k, m); } return m; }
// menneskefigur: deler med egne leddpunkter. L = utseende, g = utstyr {head, body, shield} (gearVis)
function humanParts(L, g) {
  const mb = new MB(512), P = {};
  const done = () => { const m = meshOf(mb); mb.reset(); mb.jit = 0.05; return m; };
  mb.jit = 0.05;
  const skin = C(L.skin), shirt = C(g.body ? g.body.c : L.shirt), pants = C(L.pants), hair = C(L.hair || '#2b1d14');
  // bein (ledd i hofta)
  mb.box(-0.055, -0.32, -0.062, 0.055, 0.02, 0.062, pants);
  mb.box(-0.062, -0.375, -0.075, 0.062, -0.315, 0.12, C(DARK));
  P.leg = done();
  // overkropp (ledd ved føttene, inkludert hals)
  hexa(mb, 0.13, 0.085, 0.33, 0.17, 0.095, 0.64, shirt, g.body ? mulC(shirt, 1.15) : shirt);
  mb.box(-0.136, 0.32, -0.092, 0.136, 0.37, 0.092, C('#3a2018'));
  mb.box(-0.045, 0.62, -0.045, 0.045, 0.71, 0.045, skin);
  if (g.body) {
    const dk = C(g.body.d);
    for (const s of [-1, 1]) mb.box(s * 0.13 - 0.07, 0.57, -0.1, s * 0.13 + 0.07, 0.68, 0.1, mulC(shirt, 0.85));
    for (const yy of [0.44, 0.53]) mb.box(-0.15, yy, 0.09, 0.15, yy + 0.018, 0.1, dk);
  } else if (!L.apron) {
    mb.em = 0.2; mb.push(); mb.tr(0, 0.53, 0.095); mb.rx(Math.PI / 2); mb.oct(0.035, -0.005, 0.005, C('#ffe9a0')); mb.pop(); mb.em = 0;
  }
  if (L.apron) mb.box(-0.115, 0.16, 0.086, 0.115, 0.58, 0.1, C(L.apron));
  if (L.mushrooms) for (const s of [-1, 1]) { mb.box(s * 0.17 - 0.02, 0.64, -0.02, s * 0.17 + 0.02, 0.72, 0.02, C('#f0e6d0')); mb.em = 0.8; mb.push(); mb.tr(s * 0.17, 0.71, 0); mb.cyl(7, 0.07, 0, 0, 0.07, C(s < 0 ? '#ff5fa2' : '#c77dff'), null, true); mb.pop(); mb.em = 0; }
  P.torso = done();
  // hode (ledd i halsen)
  mb.cyl(8, 0.122, 0.112, 0, 0.235, skin, L.style === 'bald' && !g.head ? mulC(skin, 1.12) : skin, true, Math.PI / 8);
  for (const s of [-1, 1]) mb.box(s * 0.045 - 0.016, 0.1, 0.108, s * 0.045 + 0.016, 0.142, 0.122, C('#1a0a20'));
  mb.box(-0.013, 0.065, 0.11, 0.013, 0.105, 0.135, mulC(skin, 0.9));
  if (!L.beard) mb.box(-0.03, 0.035, 0.108, 0.03, 0.045, 0.118, C('#9a3a4a'));
  const style = L.style || 'short', helm = !!g.head;
  if (style !== 'bald') {
    if (!helm) mb.cyl(8, 0.135, 0.1, 0.165, 0.275, hair, hair, false, Math.PI / 8);
    mb.box(-0.13, 0.03, -0.135, 0.13, helm ? 0.16 : 0.21, -0.02, hair);
    for (const s of [-1, 1]) mb.box(s * 0.12 - 0.015, 0.06, -0.11, s * 0.12 + 0.015, 0.2, 0.05, hair);
    if (style === 'long') { mb.box(-0.13, -0.17, -0.14, 0.13, 0.05, -0.05, hair); for (const s of [-1, 1]) mb.box(s * 0.125 - 0.02, -0.08, -0.08, s * 0.125 + 0.02, 0.1, 0.06, hair); }
    if (style === 'bun') { mb.push(); mb.tr(0, 0.25, -0.1); mb.ico(0.075, hair, 0.1, 2); mb.pop(); }
    if (style === 'braid') for (let i = 0; i < 3; i++) mb.box(-0.035, -0.04 - i * 0.09, -0.16, 0.035, 0.04 - i * 0.09, -0.1, hair);
  }
  if (L.beard) { mb.box(-0.1, -0.01, 0.045, 0.1, 0.075, 0.128, C(L.beard)); mb.box(-0.065, -0.06, 0.05, 0.065, 0.0, 0.12, C(L.beard)); }
  if (L.hat && !helm) { mb.cyl(12, 0.22, 0.22, 0.2, 0.225, C(L.hat)); mb.cyl(8, 0.135, 0.12, 0.22, 0.34, C(L.hat), darkC(L.hat, 0.85)); }
  if (L.goggles && !helm) {
    mb.box(-0.128, 0.175, -0.128, 0.128, 0.2, 0.128, C('#5a3a24'));
    for (const s of [-1, 1]) { mb.push(); mb.tr(s * 0.05, 0.19, 0.12); mb.rx(Math.PI / 2); mb.cyl(8, 0.04, 0.04, 0, 0.03, C('#c08a3a'), null); mb.em = 0.6; mb.cyl(8, 0.03, 0.03, 0.03, 0.032, C('#6be4ff'), null); mb.em = 0; mb.pop(); }
  }
  if (L.third) { mb.em = 1; mb.push(); mb.tr(0, 0.19, 0.118); mb.rx(Math.PI / 2); mb.oct(0.028, -0.012, 0.012, C('#e0b8ff')); mb.pop(); mb.em = 0; }
  if (helm) {
    const hc = C(g.head.c), hd = C(g.head.d);
    mb.cyl(8, 0.145, 0.118, 0.1, 0.29, hc, mulC(hc, 1.15), false, Math.PI / 8);
    mb.box(-0.016, 0.06, 0.118, 0.016, 0.2, 0.142, hd);
    mb.push(); mb.tr(0, 0.29, 0); mb.oct(0.03, 0, 0.06, C('#ffd23f')); mb.pop();
  }
  P.head = done();
  // armer (ledd i skulderen); h = høyre (våpen), v = venstre
  for (const side of ['armR', 'armL']) {
    mb.box(-0.045, -0.29, -0.046, 0.045, 0.035, 0.046, g.body ? mulC(shirt, 0.9) : shirt);
    mb.box(-0.04, -0.355, -0.042, 0.04, -0.285, 0.046, skin);
    if (side === 'armL' && g.shield) {
      mb.push(); mb.tr(0.07, -0.2, 0.03); mb.rz(-Math.PI / 2);
      mb.cyl(8, 0.16, 0.16, -0.025, 0.025, C(g.shield.c), mulC(C(g.shield.c), 1.18), true, Math.PI / 8);
      mb.push(); mb.tr(0, 0.025, 0); mb.oct(0.04, 0, 0.05, C('#ffd23f')); mb.pop();
      mb.pop();
    }
    P[side] = done();
  }
  if (L.cape) {
    mb.sway = 1; mb.gy = 0.6; mb.swayH = -0.5;
    if (L.capeGlow) mb.em = 0.45;
    mb.quad(-0.16, 0.62, -0.1, 0.16, 0.62, -0.1, 0.22, 0.1, -0.2, -0.22, 0.1, -0.2, C(L.cape), [0, 0.4, 0]);
    mb.sway = 0; mb.em = 0;
    P.cape = done();
  }
  return P;
}
const _hum = new Map();
function human3(L, g) {
  const key = JSON.stringify(L) + '|' + JSON.stringify(g);
  let p = _hum.get(key);
  if (!p) { p = humanParts(L, g); _hum.set(key, p); if (_hum.size > 40) _hum.delete(_hum.keys().next().value); }
  return p;
}
// vesener: hver har deler med leddpunkter
function creatureParts(kind) {
  const mb = new MB(512), P = {};
  const done = () => { const m = meshOf(mb); mb.reset(); return m; };
  switch (kind) {
    case 'rat': {
      mb.push(); mb.tr(0, 0.12, -0.02); mb.sc(1, 0.8, 1.45); mb.ico(0.13, C('#6a5a7a'), 0.12, 3, 1, 0, C('#8a7a9a')); mb.pop();
      mb.push(); mb.tr(0, 0.13, 0.15); mb.rx(Math.PI / 2); mb.cyl(6, 0.085, 0.02, 0, 0.17, C('#7a6a8a'), C('#e8a0c0')); mb.pop();
      mb.push(); mb.tr(0, 0.13, 0.33); mb.ico(0.025, C('#ff6bb5')); mb.pop();
      for (const s of [-1, 1]) { mb.tri(s * 0.04, 0.17, 0.16, s * 0.1, 0.18, 0.13, s * 0.07, 0.26, 0.14, C('#e8a0c0'), null); mb.box(s * 0.04 - 0.012, 0.16, 0.22, s * 0.04 + 0.012, 0.185, 0.235, C('#000000')); }
      for (const sx of [-0.07, 0.07]) for (const sz of [-0.1, 0.08]) mb.box(sx - 0.02, 0, sz - 0.02, sx + 0.02, 0.07, sz + 0.02, C('#4a3a5a'));
      mb.em = 1; for (let i = 0; i < 3; i++) { mb.push(); mb.tr((i - 1) * 0.05, 0.215, -0.06 + i * 0.04); mb.ico(0.022, C('#9dff6a')); mb.pop(); } mb.em = 0;
      P.body = done();
      mb.push(); mb.rx(-Math.PI / 2 - 0.3); mb.cyl(4, 0.018, 0.006, 0, 0.32, C('#e8a0c0')); mb.pop();
      P.tail = done(); P.tailAt = [0, 0.1, -0.2];
      break;
    }
    case 'hen': {
      mb.push(); mb.tr(0, 0.24, -0.02); mb.ico(0.155, C('#fff4fb'), 0.1, 5, 0.85, 0, C('#ffffff')); mb.pop();
      for (const s of [-1, 1]) { mb.push(); mb.tr(s * 0.12, 0.25, -0.03); mb.sc(0.5, 0.8, 1.1); mb.ico(0.09, C('#f0d8ff'), 0.1, 7); mb.pop(); }
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45, col = C(['#ff5fa2', '#ffd23f', '#6be4ff', '#9dff6a', '#c77dff'][i]);
        mb.push(); mb.tr(0, 0.3, -0.14); mb.rz(a * 0.6); mb.rx(-0.6); mb.quad(-0.03, 0, 0, 0.03, 0, 0, 0.04, 0.22, 0, -0.04, 0.22, 0, col, null); mb.pop();
      }
      for (const s of [-1, 1]) { mb.box(s * 0.05 - 0.012, 0, -0.012, s * 0.05 + 0.012, 0.13, 0.012, C('#ff8a3d')); mb.box(s * 0.05 - 0.03, 0, -0.01, s * 0.05 + 0.03, 0.012, 0.05, C('#ff8a3d')); }
      P.body = done();
      mb.ico(0.075, C('#fff4fb'), 0.08, 9); mb.push(); mb.tr(0, -0.01, 0.07); mb.rx(Math.PI / 2); mb.oct(0.03, -0.02, 0.07, C('#ffd23f')); mb.pop();
      mb.box(-0.012, 0.06, -0.04, 0.012, 0.11, 0.05, C('#ff3d6b'));
      for (const s of [-1, 1]) mb.box(s * 0.045 - 0.012, 0.01, 0.045, s * 0.045 + 0.012, 0.03, 0.06, C('#000000'));
      P.head = done(); P.headAt = [0, 0.38, 0.1];
      break;
    }
    case 'boar': {
      mb.push(); mb.tr(0, 0.33, -0.02); mb.sc(1, 0.9, 1.35); mb.ico(0.24, C('#7a2a6a'), 0.12, 11, 0.85, 0, C('#9a3a8a')); mb.pop();
      for (let i = 0; i < 5; i++) {
        const z = -0.26 + i * 0.12, s = 0.09 - Math.abs(i - 2) * 0.012, col = C(['#ff5fa2', '#ff7ac8', '#ffb03d', '#ff8a3d', '#ff5fa2'][i]);
        mb.tri(-s, 0.5, z - s, s, 0.5, z + s, 0, 0.5 + s * 1.8, z, col, null); mb.tri(s, 0.5, z - s, -s, 0.5, z + s, 0, 0.5 + s * 1.8, z, mulC(col, 0.8), null);
      }
      mb.push(); mb.tr(0, 0.33, 0.3); mb.ico(0.15, C('#8a3a7a'), 0.1, 13, 0.9); mb.pop();
      mb.push(); mb.tr(0, 0.29, 0.42); mb.rx(Math.PI / 2); mb.cyl(6, 0.06, 0.055, 0, 0.07, C('#ff9ad0'), C('#ffb8e0')); mb.pop();
      for (const s of [-1, 1]) {
        mb.push(); mb.tr(s * 0.07, 0.27, 0.42); mb.rz(-s * 0.5); mb.oct(0.015, 0, 0.1, C('#ffffff'), 4); mb.pop();
        mb.box(s * 0.06 - 0.015, 0.37, 0.4, s * 0.06 + 0.015, 0.4, 0.42, C('#ffd23f'));
        mb.tri(s * 0.07, 0.43, 0.3, s * 0.14, 0.44, 0.26, s * 0.1, 0.53, 0.28, C('#5a1a4a'), null);
      }
      P.body = done();
      mb.box(-0.035, -0.22, -0.035, 0.035, 0.02, 0.035, C('#3a1a3a'));
      P.leg = done(); P.legs = [[-0.12, 0.22, 0.16], [0.12, 0.22, 0.16], [-0.12, 0.22, -0.2], [0.12, 0.22, -0.2]];
      break;
    }
    case 'eye': {
      mb.push(); mb.tr(0, 0.1, 0); mb.ico(0.21, C('#7a3fbf'), 0.18, 17, 0.55, 0, C('#a06ae0')); mb.pop();
      for (let i = 0; i < 5; i++) { mb.push(); mb.ry(i / 5 * TAU); mb.tr(0, 0.06, 0.14); mb.rx(1.9); mb.cyl(4, 0.035, 0.01, 0, 0.2, C('#5a2a8a')); mb.pop(); }
      P.body = done();
      mb.cyl(6, 0.055, 0.045, 0, 0.34, C('#8a4fcf'), null);
      P.stalk = done();
      mb.ico(0.17, C('#fffafa'), 0, 0, 1, 1);
      mb.push(); mb.tr(0, 0, 0.15); mb.rx(Math.PI / 2); mb.em = 0.5; mb.cyl(10, 0.085, 0.085, 0, 0.025, C('#ff5fa2'), C('#ff5fa2')); mb.em = 0; mb.cyl(8, 0.042, 0.042, 0.025, 0.03, C('#0a0010'), C('#0a0010')); mb.pop();
      mb.em = 1; mb.box(-0.045, 0.04, 0.168, -0.02, 0.065, 0.175, C('#ffffff')); mb.em = 0;
      P.ball = done();
      break;
    }
    case 'suit': {
      const neon = C('#b8ff3a'), dk = C('#6ac81a');
      mb.em = 0.55; mb.box(-0.05, -0.32, -0.055, 0.05, 0.02, 0.055, neon); mb.em = 0;
      mb.box(-0.055, -0.375, -0.07, 0.055, -0.315, 0.12, C('#101010'));
      P.leg = done();
      mb.em = 0.55; hexa(mb, 0.13, 0.085, 0.33, 0.18, 0.1, 0.66, neon); mb.em = 0;
      mb.tri(-0.07, 0.66, 0.101, 0.07, 0.66, 0.101, 0, 0.48, 0.101, C('#0a0a0a'), null);
      mb.em = 0.8; mb.tri(-0.025, 0.62, 0.103, 0.025, 0.62, 0.103, 0, 0.42, 0.103, C('#ff3dbb'), null); mb.em = 0;
      mb.box(-0.05, 0.655, -0.05, 0.05, 0.67, 0.05, C('#0a0a0a'));
      // solbriller som svever der hodet skulle vært
      for (const s of [-1, 1]) mb.box(s * 0.055 - 0.045, 0.79, 0.09, s * 0.055 + 0.045, 0.83, 0.11, C('#0a0a14'));
      mb.box(-0.012, 0.81, 0.095, 0.012, 0.82, 0.105, C('#0a0a14'));
      for (const s of [-1, 1]) mb.box(s * 0.1 - 0.006, 0.81, -0.02, s * 0.1 + 0.006, 0.82, 0.1, C('#0a0a14'));
      P.torso = done();
      mb.em = 0.55; mb.box(-0.045, -0.3, -0.046, 0.045, 0.035, 0.046, dk); mb.em = 0;
      mb.box(-0.035, -0.305, -0.035, 0.035, -0.295, 0.035, C('#000000'));
      P.arm = done();
      break;
    }
    case 'brain': {
      mb.cyl(8, 0.38, 0.32, 0, 0.18, C('#3a2a4a'), C('#6a5a7a'), false, Math.PI / 8);
      mb.box(-0.34, 0.92, -0.34, 0.34, 0.98, 0.34, C('#3a2a4a'), C('#6a5a7a'));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 0.32 - 0.025, 0.18, sz * 0.32 - 0.025, sx * 0.32 + 0.025, 0.92, sz * 0.32 + 0.025, C('#5a4a6a'));
      mb.cyl(6, 0.05, 0.035, 0.18, 0.42, C('#d87aa8'));
      P.base = done();
      mb.ico(0.24, C('#ff9ac8'), 0.1, 21, 0.75, 1, C('#ffb8d8'));
      mb.box(-0.014, 0.1, -0.21, 0.014, 0.19, 0.21, C('#c0508a'));
      for (let i = 0; i < 7; i++) { const a = i * 0.9; mb.push(); mb.tr(Math.cos(a) * 0.16, 0.05 + (i % 3) * 0.04, Math.sin(a) * 0.16); mb.ico(0.075, C('#ff8ac0'), 0.15, i); mb.pop(); }
      P.brain = done(); P.brainAt = [0, 0.56, 0];
      mb.box(-0.3, 0.18, -0.3, 0.3, 0.92, 0.3, C('#8ae8f0'));
      P.glass = done();
      break;
    }
  }
  return P;
}
const _cre = new Map();
function creature3(kind) { let p = _cre.get(kind); if (!p) { p = creatureParts(kind); _cre.set(kind, p); } return p; }
// flagg (mål for gåing)
function flagMesh() {
  const mb = new MB(128);
  mb.cyl(5, 0.025, 0.02, 0, 0.62, C('#3a1a4a'));
  mb.sway = 1; mb.gy = 0.3; mb.swayH = 0.4;
  mb.quad(0, 0.62, 0, 0.32, 0.55, 0, 0.32, 0.55, 0.002, 0, 0.42, 0.002, C('#ff6b3d'), null);
  mb.tri(0, 0.62, 0, 0.32, 0.55, 0, 0, 0.42, 0, C('#ff6b3d'), null);
  return meshOf(mb);
}
