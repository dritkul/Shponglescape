'use strict';
/* Shpongleland – 3D-kjerne: matematikk, mesh-bygger, shadere og prosedyrale teksturer (WebGL 1).
   Ingen eksterne biblioteker: alt lages med kode når spillet starter. */

/* ---------- matriser ---------- */
const M4 = {
  make() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  persp(o, fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    o.fill(0); o[0] = t / asp; o[5] = t; o[10] = (f + n) * nf; o[11] = -1; o[14] = 2 * f * n * nf;
    return o;
  },
  lookAt(o, e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz) || 1;
    zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
    o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
    o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
    return o;
  },
  mul(o, a, b) {
    const r = M4._t;
    for (let j = 0; j < 4; j++) {
      const b0 = b[j * 4], b1 = b[j * 4 + 1], b2 = b[j * 4 + 2], b3 = b[j * 4 + 3];
      r[j * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      r[j * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      r[j * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      r[j * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    o.set(r); return o;
  },
  inv(o, a) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7],
      a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },
};
M4._t = new Float32Array(16);

/* Affine 3x4-matriser for modellering: [x-akse, y-akse, z-akse, flytting]. Alle operasjoner er lokale (m = m ∘ op). */
const X3 = {
  make() { return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]); },
  id(m) { m.set(X3._id); return m; },
  tr(m, x, y, z) { m[9] += x * m[0] + y * m[3] + z * m[6]; m[10] += x * m[1] + y * m[4] + z * m[7]; m[11] += x * m[2] + y * m[5] + z * m[8]; return m; },
  ry(m, a) {
    if (!a) return m;
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < 3; i++) { const x = m[i], z = m[6 + i]; m[i] = c * x - s * z; m[6 + i] = s * x + c * z; }
    return m;
  },
  rx(m, a) {
    if (!a) return m;
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < 3; i++) { const y = m[3 + i], z = m[6 + i]; m[3 + i] = c * y + s * z; m[6 + i] = -s * y + c * z; }
    return m;
  },
  rz(m, a) {
    if (!a) return m;
    const c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < 3; i++) { const x = m[i], y = m[3 + i]; m[i] = c * x + s * y; m[3 + i] = -s * x + c * y; }
    return m;
  },
  sc(m, x, y = x, z = x) { for (let i = 0; i < 3; i++) { m[i] *= x; m[3 + i] *= y; m[6 + i] *= z; } return m; },
  apply(m, x, y, z, out) { out[0] = m[0] * x + m[3] * y + m[6] * z + m[9]; out[1] = m[1] * x + m[4] * y + m[7] * z + m[10]; out[2] = m[2] * x + m[5] * y + m[8] * z + m[11]; return out; },
};
X3._id = X3.make();

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
function hexC(h) { const c = hexRgb(h); return [c[0], c[1], c[2]]; }
function mixC(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function mulC(a, k) { return [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)]; }

/* ---------- mesh-bygger ----------
   Hjørneformat (32 byte): posisjon 3×f32 | normal 3×i8 + svai i8 | farge 3×u8 + selvlys u8 | uv 2×f32 | materialvekter 4×u8 */
const VSTRIDE = 32;
class MB {
  constructor(cap = 2048) {
    this.n = 0; this.buf = null; this._alloc(cap);
    this.X = X3.make(); this.stack = [];
    this.em = 0; this.sway = 0; this.gy = 0; this.swayH = 1; this.mat = 0; this.matW = 255; this.uvs = 1; this.jit = 0.07; this.ox = 0; this.oz = 0; this.uvSwap = false;
    this._p = [0, 0, 0];
  }
  _alloc(cap) {
    const b = new ArrayBuffer(cap * VSTRIDE);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * VSTRIDE));
    this.buf = b; this.f = new Float32Array(b); this.u8 = new Uint8Array(b); this.i8 = new Int8Array(b); this.cap = cap;
  }
  reset() { this.n = 0; X3.id(this.X); this.stack.length = 0; this.em = 0; this.sway = 0; this.mat = 0; this.matW = 255; this.uvs = 1; this.jit = 0.07; this.uvSwap = false; return this; }
  push() { this.stack.push(this.X.slice()); return this; }
  pop() { this.X.set(this.stack.pop()); return this; }
  tr(x, y, z) { X3.tr(this.X, x, y, z); return this; }
  ry(a) { X3.ry(this.X, a); return this; }
  rx(a) { X3.rx(this.X, a); return this; }
  rz(a) { X3.rz(this.X, a); return this; }
  sc(x, y, z) { X3.sc(this.X, x, y, z); return this; }
  // ett hjørne i verdenskoordinater
  vtx(px, py, pz, nx, ny, nz, r, g, b, em, u, v, sw, mat, matW) {
    if (this.n >= this.cap) this._alloc(this.cap * 2);
    const i = this.n++, fo = i * 8, bo = i * 32, f = this.f, u8 = this.u8, i8 = this.i8;
    f[fo] = px; f[fo + 1] = py; f[fo + 2] = pz;
    i8[bo + 12] = Math.round(nx * 127); i8[bo + 13] = Math.round(ny * 127); i8[bo + 14] = Math.round(nz * 127); i8[bo + 15] = Math.round(Math.max(0, Math.min(1, sw)) * 127);
    u8[bo + 16] = r; u8[bo + 17] = g; u8[bo + 18] = b; u8[bo + 19] = em * 255;
    f[fo + 5] = u; f[fo + 6] = v;
    u8[bo + 28] = mat === 1 ? matW : 0; u8[bo + 29] = mat === 2 ? matW : 0; u8[bo + 30] = mat === 3 ? matW : 0; u8[bo + 31] = mat === 4 ? matW : 0;
  }
  // trekant i lokale koordinater med flat normal; hint = punkt «inni» formen (normalen snus bort fra det)
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, col, hint) {
    const m = this.X;
    const Ax = m[0] * ax + m[3] * ay + m[6] * az + m[9], Ay = m[1] * ax + m[4] * ay + m[7] * az + m[10], Az = m[2] * ax + m[5] * ay + m[8] * az + m[11];
    const Bx = m[0] * bx + m[3] * by + m[6] * bz + m[9], By = m[1] * bx + m[4] * by + m[7] * bz + m[10], Bz = m[2] * bx + m[5] * by + m[8] * bz + m[11];
    const Cx = m[0] * cx + m[3] * cy + m[6] * cz + m[9], Cy = m[1] * cx + m[4] * cy + m[7] * cz + m[10], Cz = m[2] * cx + m[5] * cy + m[8] * cz + m[11];
    let nx = (By - Ay) * (Cz - Az) - (Bz - Az) * (Cy - Ay), ny = (Bz - Az) * (Cx - Ax) - (Bx - Ax) * (Cz - Az), nz = (Bx - Ax) * (Cy - Ay) - (By - Ay) * (Cx - Ax);
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const mx = (Ax + Bx + Cx) / 3, my = (Ay + By + Cy) / 3, mz = (Az + Bz + Cz) / 3;
    if (hint) {
      const h = X3.apply(m, hint[0], hint[1], hint[2], this._p);
      if ((mx - h[0]) * nx + (my - h[1]) * ny + (mz - h[2]) * nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    const j = 1 + (hash2(Math.floor(mx * 97.1 + mz * 13.7), Math.floor(my * 61.3 + mz * 29.9)) - 0.5) * this.jit * 2;
    const r = Math.min(255, col[0] * j), g = Math.min(255, col[1] * j), b = Math.min(255, col[2] * j);
    const ax2 = Math.abs(nx), ay2 = Math.abs(ny), az2 = Math.abs(nz), s = this.uvs, ox = this.ox, oz = this.oz;
    const sw = this.sway, gy = this.gy, sh = this.swayH, em = this.em, mat = this.mat, mw = this.matW;
    const P = [Ax, Ay, Az, Bx, By, Bz, Cx, Cy, Cz];
    for (let k = 0; k < 9; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2];
      let u, v;
      if (ay2 >= ax2 && ay2 >= az2) { if (this.uvSwap) { u = (z - oz) * s; v = (x - ox) * s; } else { u = (x - ox) * s; v = (z - oz) * s; } } else if (ax2 >= az2) { u = (z - oz) * s; v = y * s; } else { u = (x - ox) * s; v = y * s; }
      this.vtx(x, y, z, nx, ny, nz, r, g, b, em, u, v, sw ? sw * (y - gy) / sh : 0, mat, mw);
    }
  }
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, col, hint) {
    this.tri(ax, ay, az, bx, by, bz, cx, cy, cz, col, hint);
    this.tri(ax, ay, az, cx, cy, cz, dx, dy, dz, col, hint);
  }
  // boks fra (x0,y0,z0) til (x1,y1,z1); skip: bitmaske 1=-x 2=+x 4=-y 8=+y 16=-z 32=+z; top = egen farge på toppen
  box(x0, y0, z0, x1, y1, z1, col, top, skip = 0) {
    const h = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], t = top || col;
    if (!(skip & 1)) this.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, col, h);
    if (!(skip & 2)) this.quad(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, col, h);
    if (!(skip & 4)) this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, col, h);
    if (!(skip & 8)) this.quad(x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0, t, h);
    if (!(skip & 16)) this.quad(x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0, col, h);
    if (!(skip & 32)) this.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, col, h);
  }
  // prisme/sylinder med n sider: r0 nede, r1 oppe
  cyl(n, r0, r1, y0, y1, col, top, bot = false, rot = 0) {
    const h = [0, (y0 + y1) / 2, 0], tc = top === undefined ? col : top;
    for (let i = 0; i < n; i++) {
      const a0 = rot + i / n * TAU, a1 = rot + (i + 1) / n * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.quad(c0 * r0, y0, s0 * r0, c1 * r0, y0, s1 * r0, c1 * r1, y1, s1 * r1, c0 * r1, y1, s0 * r1, col, h);
      if (tc && r1 > 0.001) this.tri(0, y1, 0, c0 * r1, y1, s0 * r1, c1 * r1, y1, s1 * r1, tc, [0, y1 - 1, 0]);
      if (bot && r0 > 0.001) this.tri(0, y0, 0, c1 * r0, y0, s1 * r0, c0 * r0, y0, s0 * r0, col, [0, y0 + 1, 0]);
    }
  }
  // lavpolygon-kule (ikosaeder, valgfritt delt én gang) med tilfeldig ujevnhet
  ico(r, col, jit = 0, seed = 0, sy = 1, sub = 0, top) {
    const V = ICO_V[sub], F = ICO_F[sub], P = new Array(V.length);
    for (let i = 0; i < V.length; i++) {
      const k = 1 + (jit ? (hash2(i * 7 + seed * 13, seed * 3 + i) - 0.5) * 2 * jit : 0);
      P[i] = [V[i][0] * r * k, V[i][1] * r * k * sy, V[i][2] * r * k];
    }
    const h = [0, 0, 0];
    for (const [a, b, c] of F) {
      const A = P[a], B = P[b], C = P[c], c2 = top && (A[1] + B[1] + C[1]) / 3 > r * 0.35 * sy ? top : col;
      this.tri(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], c2, h);
    }
  }
  // oktaeder (krystall)
  oct(r, h0, h1, col, n = 4, rot = 0) {
    const c = [0, (h0 + h1) / 2, 0];
    for (let i = 0; i < n; i++) {
      const a0 = rot + i / n * TAU, a1 = rot + (i + 1) / n * TAU, x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r, ym = (h0 + h1) / 2;
      this.tri(0, h1, 0, x0, ym, z0, x1, ym, z1, col, c);
      this.tri(0, h0, 0, x1, ym, z1, x0, ym, z0, col, c);
    }
  }
  data() { return new Uint8Array(this.buf, 0, this.n * VSTRIDE); }
  copy() { return { u8: new Uint8Array(this.buf.slice(0, this.n * VSTRIDE)), n: this.n }; }
}
// ikosaeder og én gang oppdelt ikosaeder
const ICO_V = [], ICO_F = [];
{
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map(v => { const l = Math.hypot(...v); return v.map(x => x / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  ICO_V.push(V); ICO_F.push(F);
  const V2 = V.slice(), mid = new Map(), F2 = [];
  const m = (a, b) => {
    const k = a < b ? a + '_' + b : b + '_' + a;
    if (mid.has(k)) return mid.get(k);
    const p = [(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2], l = Math.hypot(...p);
    V2.push(p.map(x => x / l)); mid.set(k, V2.length - 1); return V2.length - 1;
  };
  for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  ICO_V.push(V2); ICO_F.push(F2);
}

/* ---------- shadere ---------- */
const SH_LIT_V = `
attribute vec3 aPos; attribute vec4 aNrm; attribute vec4 aCol; attribute vec2 aUV; attribute vec4 aMat;
uniform mat4 uVP; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform float uTime; uniform vec3 uCam; uniform vec2 uFog;
varying vec3 vCol; varying vec2 vUV; varying vec4 vMat; varying float vFog; varying float vEm;
void main(){
  vec3 p = aPos;
  float sw = aNrm.w;
  if (sw > 0.001) { float ph = uTime * 1.35 + p.x * 0.73 + p.z * 0.51; p.x += sin(ph) * 0.07 * sw; p.z += cos(ph * 0.83) * 0.05 * sw; }
  vec3 n = aNrm.xyz; float nl = length(n); n = nl > 0.01 ? n / nl : vec3(0.0, 1.0, 0.0);
  float d = max(dot(n, uSun), 0.0);
  vec3 light = mix(uGnd, uSky, n.y * 0.5 + 0.5) + uSunC * d;
  float em = aCol.a;
  em *= 0.82 + 0.18 * sin(uTime * 2.2 + aPos.x * 1.7 + aPos.z * 1.3);
  vCol = aCol.rgb * mix(light, vec3(1.15), em);
  vEm = em; vUV = aUV; vMat = aMat;
  vFog = clamp((length(p - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const SH_LIT_F = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex; uniform vec3 uFogC; uniform float uGlow; uniform float uAlpha;
varying vec3 vCol; varying vec2 vUV; varying vec4 vMat; varying float vFog; varying float vEm;
void main(){
  float w = vMat.r + vMat.g + vMat.b + vMat.a;
  vec3 c = vCol;
  if (w > 0.01) { float k = dot(texture2D(uTex, vUV), vMat); c *= 1.0 + (k - 0.5 * w) * 0.95; }
  c += vCol * vEm * uGlow;
  gl_FragColor = vec4(mix(c, uFogC, vFog * (1.0 - vEm * 0.35)), uAlpha);
}`;
const SH_WATER_V = `
attribute vec3 aPos; attribute vec4 aCol;
uniform mat4 uVP; uniform float uTime; uniform vec3 uCam; uniform vec2 uFog;
varying vec3 vCol; varying float vShore; varying float vFog; varying vec3 vP;
void main(){
  vec3 p = aPos;
  float w = sin(p.x * 1.25 + uTime * 1.1) * 0.5 + sin(p.z * 1.6 - uTime * 0.85 + p.x * 0.3) * 0.5;
  p.y += w * 0.035 * (1.0 - aCol.a * 0.6);
  vCol = aCol.rgb; vShore = aCol.a; vP = p;
  vFog = clamp((length(p - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const SH_WATER_F = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float uTime; uniform vec3 uFogC; uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunC; uniform float uLight;
varying vec3 vCol; varying float vShore; varying float vFog; varying vec3 vP;
void main(){
  vec2 q = vP.xz;
  float c = sin(q.x * 5.3 + sin(q.y * 2.1 + uTime * 0.6) * 1.7) * sin(q.y * 4.7 + sin(q.x * 1.9 - uTime * 0.5) * 1.3);
  vec3 col = vCol * uLight + c * 0.045 + smoothstep(0.7, 0.97, c) * 0.16 * uLight;
  vec3 v = normalize(uCam - vP);
  float fr = pow(1.0 - max(v.y, 0.0), 3.0);
  col = mix(col, vec3(0.86, 0.8, 1.0) * uLight, fr * 0.45);
  vec3 h = normalize(v + uSun);
  float sp = pow(max(h.y + c * 0.04, 0.0), 160.0);
  col += uSunC * sp * 0.9;
  float f = smoothstep(0.68, 1.02, vShore + 0.1 * sin(uTime * 1.6 + q.x * 2.3 + q.y * 1.7));
  col = mix(col, vec3(0.95, 0.98, 1.0) * max(uLight, 0.55), f * 0.6);
  float a = mix(0.9, 0.72, vShore) + f * 0.25;
  gl_FragColor = vec4(mix(col, uFogC, vFog), mix(a, 1.0, vFog));
}`;
const SH_SPR_V = `
attribute vec3 aPos; attribute vec2 aUV; attribute vec4 aCol;
uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uFog;
varying vec2 vUV; varying vec4 vCol; varying float vFog;
void main(){
  vUV = aUV; vCol = aCol;
  vFog = clamp((length(aPos - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  gl_Position = uVP * vec4(aPos, 1.0);
}`;
const SH_SPR_F = `
precision mediump float;
uniform sampler2D uTex; uniform vec3 uFogC; uniform float uAdd;
varying vec2 vUV; varying vec4 vCol; varying float vFog;
void main(){
  vec4 c = texture2D(uTex, vUV) * vCol;
  if (c.a < 0.01) discard;
  if (uAdd > 0.5) c.a *= 1.0 - vFog; else c.rgb = mix(c.rgb, uFogC, vFog);
  gl_FragColor = c;
}`;
const SH_SKY_V = `
attribute vec3 aPos;
uniform mat4 uVP; uniform vec3 uCam;
varying vec3 vD;
void main(){ vD = aPos; gl_Position = uVP * vec4(uCam + aPos * 60.0, 1.0); }`;
const SH_SKY_F = `
precision mediump float;
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunD; uniform vec3 uSunC;
varying vec3 vD;
void main(){
  vec3 d = normalize(vD);
  float k = pow(clamp(d.y, 0.0, 1.0), 0.55);
  vec3 c = mix(uHor, uZen, k);
  float s = max(dot(d, uSunD), 0.0);
  c += uSunC * (pow(s, 24.0) * 0.5 + pow(s, 400.0) * 1.2);
  gl_FragColor = vec4(c, 1.0);
}`;

function glProgram(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Program: ' + gl.getProgramInfoLog(p));
  const prog = { p, a: {}, u: {} };
  const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0, nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < na; i++) { const n = gl.getActiveAttrib(p, i).name; prog.a[n] = gl.getAttribLocation(p, n); }
  for (let i = 0; i < nu; i++) { const n = gl.getActiveUniform(p, i).name; prog.u[n] = gl.getUniformLocation(p, n); }
  return prog;
}

/* ---------- prosedyrale teksturer ---------- */
// flisbar verdistøy med periode per
function pnoise(x, y, per, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const H = (a, b) => hash2((((a % per) + per) % per) + seed * 1013, (((b % per) + per) % per) + seed * 7919);
  const a = H(xi, yi), b = H(xi + 1, yi), c = H(xi, yi + 1), d = H(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function makeDetailPixels() {
  const N = 256, D = new Uint8Array(N * N * 4);
  // brosteiner: flisbare Voronoi-celler, 3×3 per repetisjon (sjekker bare nabocellene)
  const G = 3, cellPt = (i, j) => {
    const ii = ((i % G) + G) % G, jj = ((j % G) + G) % G;
    return [(i + 0.2 + hash2(ii, jj + 40) * 0.6) / G, (j + 0.2 + hash2(ii + 70, jj) * 0.6) / G, hash2(ii + 9, jj + 9)];
  };
  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N, o = (y * N + x) * 4;
      // R: organisk (gress, jord, stein)
      const n1 = pnoise(u * 32, v * 32, 32, 1), n2 = pnoise(u * 8, v * 8, 8, 2), n3 = pnoise(u * 64, v * 64, 64, 3);
      D[o] = Math.max(0, Math.min(255, (0.5 + (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.35 + (n3 - 0.5) * 0.4) * 255));
      // G: brostein
      let f1 = 9, f2 = 9, id = 0;
      const ci = Math.floor(u * G), cj = Math.floor(v * G);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const p = cellPt(ci + ox, cj + oy), d = Math.hypot(u - p[0], v - p[1]);
        if (d < f1) { f2 = f1; f1 = d; id = p[2]; } else if (d < f2) f2 = d;
      }
      const edge = smooth(0.0, 0.05, f2 - f1), bump = 1 - Math.min(1, f1 * G * 1.25) * 0.35;
      D[o + 1] = Math.max(0, Math.min(255, (0.12 + edge * (0.55 + id * 0.25) * bump + (n1 - 0.5) * 0.12) * 255));
      // B: planker (4 per repetisjon, langs u)
      const row = Math.floor(v * 4), fv = v * 4 - row, joint = (u + hash2(row, 5) ) % 1;
      const gap = Math.min(smooth(0, 0.08, fv), smooth(1, 0.92, fv), smooth(0, 0.015, Math.abs(joint - 0.5) - 0.005));
      const grain = pnoise(u * 4, v * 64, 4, 4) * 0.5 + pnoise(u * 16, v * 128, 16, 5) * 0.5;
      D[o + 2] = Math.max(0, Math.min(255, (0.08 + gap * (0.55 + (hash2(row, 17) - 0.5) * 0.25 + (grain - 0.5) * 0.35)) * 255));
      // A: murstein/heller i forband (4 rader)
      const br = Math.floor(v * 4), fb = v * 4 - br, bu = (u * 2 + (br % 2) * 0.5) % 1, bi = Math.floor(u * 2 + (br % 2) * 0.5);
      const mortar = Math.min(smooth(0, 0.07, fb), smooth(1, 0.93, fb), smooth(0, 0.035, bu), smooth(1, 0.965, bu));
      D[o + 3] = Math.max(0, Math.min(255, (0.12 + mortar * (0.6 + (hash2(bi, br + 30) - 0.5) * 0.3 + (n3 - 0.5) * 0.2)) * 255));
    }
  }
  return D;
}
// spriteark 256×256: 4×4 celler à 64 px
const SPR = { glow: 0, star: 1, ring: 2, shadow: 3, smoke: 4, cross: 5, spiral: 6, flame: 7, note: 8, drop: 9 };
function makeSpriteCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * 64 + 32, Math.floor(i / 4) * 64 + 32); fn(); g.restore(); };
  const rad = (r0, r1, stops) => { const gr = g.createRadialGradient(0, 0, r0, 0, 0, r1); stops.forEach(([k, c2]) => gr.addColorStop(k, c2)); g.fillStyle = gr; g.fillRect(-32, -32, 64, 64); };
  cell(SPR.glow, () => rad(0, 31, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [0.6, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,0)']]));
  cell(SPR.star, () => {
    rad(0, 14, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    g.fillStyle = '#fff';
    for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-30, 0); g.quadraticCurveTo(0, 2.5, 30, 0); g.quadraticCurveTo(0, -2.5, -30, 0); g.fill(); g.restore(); }
  });
  cell(SPR.ring, () => rad(18, 30, [[0, 'rgba(255,255,255,0)'], [0.45, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]));
  cell(SPR.shadow, () => rad(0, 31, [[0, 'rgba(0,0,0,.62)'], [0.55, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']]));
  cell(SPR.smoke, () => {
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 8 + (i % 3) * 3; g.save(); g.translate(Math.cos(a) * 9, Math.sin(a) * 9); const gr = g.createRadialGradient(0, 0, 0, 0, 0, r + 8); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-24, -24, 48, 48); g.restore(); }
  });
  cell(SPR.cross, () => { g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(-20, -20); g.lineTo(20, 20); g.moveTo(20, -20); g.lineTo(-20, 20); g.stroke(); });
  cell(SPR.spiral, () => { g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 90; i++) { const k = i / 90, a = k * 3 * TAU, r = 2 + k * 26; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); });
  cell(SPR.flame, () => {
    const gr = g.createRadialGradient(0, 12, 2, 0, 6, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-16, 22); g.quadraticCurveTo(-20, -4, 0, -30); g.quadraticCurveTo(20, -4, 16, 22); g.quadraticCurveTo(0, 32, -16, 22); g.fill();
  });
  cell(SPR.note, () => { g.fillStyle = '#fff'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♫', 0, 2); });
  cell(SPR.drop, () => rad(0, 12, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]));
  return c;
}
function glTexture(gl, src, w, h, repeat, mip) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return t;
}

/* ---------- dynamiske buffere ---------- */
// samler figurdeler (ferdige mesher) med transformasjon hver ramme, tegnes med ett kall
class DynBatch {
  constructor(cap = 8192) { this.n = 0; this._alloc(cap); this.vb = null; this.vbCap = 0; }
  _alloc(cap) {
    const b = new ArrayBuffer(cap * VSTRIDE);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * VSTRIDE));
    this.buf = b; this.f = new Float32Array(b); this.u8 = new Uint8Array(b); this.i8 = new Int8Array(b); this.cap = cap;
  }
  clear() { this.n = 0; }
  // m: mesh {f, i8, u8, n}; X: affin matrise; tint: [r,g,b] multiplikator eller null; em: tving selvlys (0..1) eller -1
  add(mesh, X, tint, em = -1) {
    const cnt = mesh.n;
    while (this.n + cnt > this.cap) this._alloc(this.cap * 2);
    const sf = mesh.f, si = mesh.i8, su = mesh.u8, df = this.f, di = this.i8, du = this.u8;
    const m0 = X[0], m1 = X[1], m2 = X[2], m3 = X[3], m4 = X[4], m5 = X[5], m6 = X[6], m7 = X[7], m8 = X[8], tx = X[9], ty = X[10], tz = X[11];
    // normaler: bruk lineærdelen, normaliser per hjørne (lav oppløsning holder)
    du.set(su.subarray(0, cnt * VSTRIDE), this.n * VSTRIDE);
    for (let i = 0; i < cnt; i++) {
      const so = i * 8, bo = i * 32, d = (this.n + i), dfo = d * 8, dbo = d * 32;
      const x = sf[so], y = sf[so + 1], z = sf[so + 2];
      df[dfo] = m0 * x + m3 * y + m6 * z + tx; df[dfo + 1] = m1 * x + m4 * y + m7 * z + ty; df[dfo + 2] = m2 * x + m5 * y + m8 * z + tz;
      const nx = si[bo + 12], ny = si[bo + 13], nz = si[bo + 14];
      let ax = m0 * nx + m3 * ny + m6 * nz, ay = m1 * nx + m4 * ny + m7 * nz, az = m2 * nx + m5 * ny + m8 * nz;
      const l = 127 / (Math.hypot(ax, ay, az) || 1);
      di[dbo + 12] = ax * l; di[dbo + 13] = ay * l; di[dbo + 14] = az * l;
      if (tint) { du[dbo + 16] = Math.min(255, su[bo + 16] * tint[0]); du[dbo + 17] = Math.min(255, su[bo + 17] * tint[1]); du[dbo + 18] = Math.min(255, su[bo + 18] * tint[2]); }
      if (em >= 0) du[dbo + 19] = em * 255;
    }
    this.n += cnt;
  }
  upload(gl) {
    if (!this.vb) this.vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    const bytes = this.n * VSTRIDE;
    if (bytes > this.vbCap) { this.vbCap = Math.max(bytes, this.cap * VSTRIDE); gl.bufferData(gl.ARRAY_BUFFER, this.vbCap, gl.DYNAMIC_DRAW); }
    if (bytes) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.u8.subarray(0, bytes));
  }
}
function meshOf(mb) {
  const u8 = new Uint8Array(mb.buf.slice(0, mb.n * VSTRIDE));
  return { u8, f: new Float32Array(u8.buffer), i8: new Int8Array(u8.buffer), n: mb.n };
}

// sprites: posisjon 3×f32, uv 2×f32, farge 4×u8 = 24 byte
const SSTRIDE = 24;
class SpriteBatch {
  constructor(cap = 4096) { this.n = 0; this.cap = 0; this.buf = null; this._alloc(cap); this.vb = null; this.vbCap = 0; }
  _alloc(cap) {
    const b = new ArrayBuffer(cap * SSTRIDE);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * SSTRIDE));
    this.buf = b; this.f = new Float32Array(b); this.u8 = new Uint8Array(b); this.cap = cap;
  }
  clear() { this.n = 0; }
  v(x, y, z, u, v, r, g, b, a) {
    if (this.n >= this.cap) this._alloc(this.cap * 2);
    const i = this.n++, fo = i * 6, bo = i * 24;
    this.f[fo] = x; this.f[fo + 1] = y; this.f[fo + 2] = z; this.f[fo + 3] = u; this.f[fo + 4] = v;
    this.u8[bo + 20] = r; this.u8[bo + 21] = g; this.u8[bo + 22] = b; this.u8[bo + 23] = a;
  }
  // quad fra fire hjørner (a,b,c,d) med uv-rektangel
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, v0, u1, v1, r, g, b, a) {
    this.v(ax, ay, az, u0, v1, r, g, b, a); this.v(bx, by, bz, u1, v1, r, g, b, a); this.v(cx, cy, cz, u1, v0, r, g, b, a);
    this.v(ax, ay, az, u0, v1, r, g, b, a); this.v(cx, cy, cz, u1, v0, r, g, b, a); this.v(dx, dy, dz, u0, v0, r, g, b, a);
  }
  upload(gl) {
    if (!this.vb) this.vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    const bytes = this.n * SSTRIDE;
    if (bytes > this.vbCap) { this.vbCap = Math.max(bytes, this.cap * SSTRIDE); gl.bufferData(gl.ARRAY_BUFFER, this.vbCap, gl.DYNAMIC_DRAW); }
    if (bytes) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.u8.subarray(0, bytes));
  }
}
