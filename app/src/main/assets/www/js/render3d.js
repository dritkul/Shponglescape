'use strict';
/* Shpongleland – 3D-visning (WebGL 1): roterbart kamera, dag og natt, terreng i biter med synsfelt-utvelging,
   figurer med ledd og animasjoner, partikler og lysglød, og treff-testing med stråler.
   Spillet faller tilbake til den klassiske 2D-visningen når WebGL ikke finnes. */

const R3 = (() => {
  const A = { on: false, ok: false, yaw: 0, pitch: 0.76, dist: 11, q: 1, dn: true, keys: null, stats: { draws: 0, tris: 0, vis: 0, built: 0, ms: 0 } };
  const PMIN = 0.42, PMAX = 1.36, DMIN = 4.5, DMAX = 26, DAY = 2000;
  let gl = null, cvs = null, lost = false, frameNo = 0, scale = 1, adapt = 1, slow = 0, yawGoal = null, first = true;
  let pLit = null, pWat = null, pSpr = null, pSky = null, texDet = null, texSpr = null, texIco = null, detPix = null;
  let skyVB = null, skyN = 0, seaVB = null, seaN = 0, skirtVB = null, skirtN = 0;
  let chunks = [], roofs = [], maxH = 6, cur = null, enabled = 0, fogS = 12, fogE = 40, camInit = false, ts = 0, wasMode = '';
  const mb = new MB(1 << 15), wb = new WB(4096);
  const eb = new DynBatch(1 << 14), gb = new DynBatch(1024);
  // sprite-partier: sb = skygger og merker på bakken, ib = ting på bakken, xb = røyk, ab = lys (additivt), kb = stjernehimmel
  const sb = new SpriteBatch(512), ib = new SpriteBatch(256), xb = new SpriteBatch(1024), ab = new SpriteBatch(4096), kb = new SpriteBatch(1024);
  const V = M4.make(), PR = M4.make(), VP = M4.make(), IVP = M4.make(), FP = new Float32Array(24);
  const eye = [0, 0, 0], tgt = [0, 0, 0], RT = [1, 0, 0], UPV = [0, 1, 0], YUP = [0, 1, 0];
  const PT = [], OV = [], TIP = [0, 0, 0];
  let tipOn = false;
  const POOL = [];
  let poolI = 0;
  const xm = () => { if (poolI >= POOL.length) POOL.push(X3.make()); return POOL[poolI++]; };
  const xc = m => { const o = xm(); o.set(m); return o; };
  const DYN = { tree: 1, rock: 1, fire: 1, campfire: 1 };
  const tileR = (x, y) => rng((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ 0x2545f491) | 0);
  const FAR = [1e4, 2e4];
  const CUV = [];
  for (let i = 0; i < 16; i++) { const u0 = (i & 3) * 0.25, v0 = (i >> 2) * 0.25, e = 1 / 512; CUV.push([u0 + e, v0 + e, u0 + 0.25 - e, v0 + 0.25 - e]); }
  const STARS = [];
  { const R = rng(4242); for (let i = 0; i < 150; i++) { const y = 0.1 + R() * 0.88, a = R() * TAU, r = Math.sqrt(1 - y * y); STARS.push([Math.cos(a) * r, y, Math.sin(a) * r, 0.3 + R() * 0.55, R() * 10, R()]); } }
  const MOON = (() => { const v = [-0.45, 0.62, -0.64], l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); })();
  const GALAXY = (() => { const v = [0.55, 0.5, -0.67], l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); })();
  const FLAG = flagMesh();
  const BULB = (() => { const m = new MB(256); m.em = 1; m.ico(0.075, [255, 255, 255]); return meshOf(m); })();
  const CLUB = { kind: 'club' };
  const FLASH = [1.9, 1.45, 1.45], DEADT = [0.75, 0.7, 0.85];
  const CRE_H = { rat: 0.34, hen: 0.52, boar: 0.64, eye: 0.82, suit: 0.9, brain: 1.02 };
  const FACE_YAW = { down: 0, up: Math.PI, right: Math.PI / 2, left: -Math.PI / 2 };
  let trollL = null;

  function hue(h, s = 0.85, l = 0.62) {
    h = (((h % 360) + 360) % 360) / 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = ((t % 1) + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }

  /* ---------- oppstart og GL-ressurser ---------- */
  A.init = function (canvas) {
    cvs = canvas;
    const o = { alpha: false, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false };
    try { gl = canvas.getContext('webgl', o) || canvas.getContext('experimental-webgl', o); } catch (e) { gl = null; }
    if (!gl) return (A.ok = false);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }, false);
    canvas.addEventListener('webglcontextrestored', () => { try { setup(); lost = false; } catch (e) { console.error(e); A.ok = false; } }, false);
    try { setup(); A.ok = true; } catch (e) { console.error(e); A.ok = false; }
    return A.ok;
  };
  function setup() {
    pLit = glProgram(gl, SH_LIT_V, SH_LIT_F); pWat = glProgram(gl, SH_WATER_V, SH_WATER_F);
    pSpr = glProgram(gl, SH_SPR_V, SH_SPR_F); pSky = glProgram(gl, SH_SKY_V, SH_SKY_F);
    cur = null; enabled = 0;
    if (!detPix) detPix = makeDetailPixels();
    texDet = glTexture(gl, detPix, 256, 256, true, true);
    texSpr = glTexture(gl, makeSpriteCanvas(), 256, 256, false, true);
    texIco = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texIco);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    icoSlots.clear();
    const V2 = ICO_V[1], F2 = ICO_F[1], sky = new Float32Array(F2.length * 9);
    let k = 0;
    for (const f of F2) for (const i of f) { sky[k++] = V2[i][0]; sky[k++] = V2[i][1]; sky[k++] = V2[i][2]; }
    skyVB = buf(sky, null); skyN = F2.length * 3;
    for (const B of [eb, gb, sb, ib, xb, ab, kb]) { B.vb = null; B.vbCap = 0; }
    for (const c of chunks) { c.sVB = c.dVB = c.wVB = null; c.sN = c.dN = c.wN = 0; c.sig = null; c.need = true; }
    seaVB = skirtVB = null;
    if (chunks.length) buildGlobal();
    first = true;
  }
  function buf(data, vb) {
    if (!vb) vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return vb;
  }

  /* ---------- verden i biter ---------- */
  A.build = function () {
    computeHeights();
    let top = -9;
    for (let i = 0; i < HC.length; i++) if (HC[i] > top) top = HC[i];
    maxH = top + 4.6;
    chunks = [];
    for (let cy = 0; cy < NCY; cy++) for (let cx = 0; cx < NCX; cx++) {
      const x0 = cx * CS, y0 = cy * CS, x1 = Math.min(MAP_W, x0 + CS), y1 = Math.min(MAP_H, y0 + CS);
      let lo = 99, hi = -99, cliff = false;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const h = HC[j * HW + i]; if (h < lo) lo = h; if (h > hi) hi = h; }
      const dyn = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = idx(x, y), o = OBJ[i];
        if (o && DYN[o.t]) dyn.push(i);
        if (TILES[i] === T.CLIFF) cliff = true;
      }
      chunks.push({ cx, cy, x0, y0, x1, y1, lo: Math.min(lo, WL) - 1.4, hi: hi + (cliff ? 4.6 : 2.8), dyn, props: [], fires: [], sVB: null, sN: 0, dVB: null, dN: 0, wVB: null, wN: 0, sig: null, need: true });
    }
    roofs = BUILDINGS.map(b => ({ b, vb: null, n: 0, a: 1, info: null }));
    if (gl) buildGlobal();
    first = true;
  };
  function buildGlobal() {
    outerSea(wb); seaVB = buf(wb.data(), seaVB); seaN = wb.n;
    mb.reset(); skirt(mb); skirtVB = buf(mb.data(), skirtVB); skirtN = mb.n;
    for (const r of roofs) { r.info = buildRoof(mb, r.b); r.vb = buf(mb.data(), r.vb); r.n = mb.n; }
  }
  function buildStatic(c) {
    const t0 = performance.now();
    terrainChunk(c.cx, c.cy, mb);
    const props = [];
    for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) {
      const i = idx(x, y), t = TILES[i], o = OBJ[i], R = tileR(x, y);
      if (t === T.CLIFF) cliffTile(mb, x, y);
      else if (t === T.BRIDGE) bridgeTile(mb, x, y);
      if (o) {
        if (o.t === 'wall') buildWall(mb, x, y, o, groundAt(x + 0.5, y + 0.5));
        else if (!DYN[o.t]) objBuild(mb, o, x, y, groundAt(x + 0.5, y + 0.5), R, props);
      } else if (!TILE_BLOCK[t]) decor(mb, x, y, t, R, A.q);
    }
    for (const b of BUILDINGS) {
      const bx = (b.x0 + b.x1) >> 1, by = (b.y0 + b.y1) >> 1;
      if (bx >= c.x0 && bx < c.x1 && by >= c.y0 && by < c.y1) lintels(mb, b);
    }
    c.sVB = buf(mb.data(), c.sVB); c.sN = mb.n; c.props = props;
    c.wN = waterChunk(c.cx, c.cy, wb);
    if (c.wN) c.wVB = buf(wb.data(), c.wVB);
    c.need = false;
    A.stats.built++;
    A.stats.ms = performance.now() - t0;
  }
  function sig(c) {
    let s = 7;
    for (const i of c.dyn) { const o = OBJ[i]; s = (Math.imul(s, 31) + (o ? (depleted(o) ? 2 : 1) : 0)) | 0; }
    for (const f of FIRES) if (f.x >= c.x0 && f.x < c.x1 && f.y >= c.y0 && f.y < c.y1 && getO(f.x, f.y) === f.o) s = (Math.imul(s, 31) + f.x * 977 + f.y * 13 + 3) | 0;
    return s;
  }
  function buildDyn(c) {
    mb.reset(); mb.ox = c.x0; mb.oz = c.y0;
    c.fires.length = 0;
    for (const i of c.dyn) {
      const o = OBJ[i];
      if (!o) continue;
      const x = i % MAP_W, y = (i / MAP_W) | 0, h = groundAt(x + 0.5, y + 0.5), R = tileR(x, y);
      if (o.t === 'tree') treeBuild(mb, o, x, y, h, R);
      else if (o.t === 'rock') rockBuild(mb, o, x, y, h, R);
      else { fireBuild(mb, o, x, y, h, R); c.fires.push([x + 0.5, h, y + 0.5]); }
    }
    for (const f of FIRES) {
      if (f.x < c.x0 || f.x >= c.x1 || f.y < c.y0 || f.y >= c.y1 || getO(f.x, f.y) !== f.o) continue;
      const h = groundAt(f.x + 0.5, f.y + 0.5);
      fireBuild(mb, f.o, f.x, f.y, h, tileR(f.x, f.y)); c.fires.push([f.x + 0.5, h, f.y + 0.5]);
    }
    c.dVB = buf(mb.data(), c.dVB); c.dN = mb.n; c.sig = sig(c);
  }
  A.setQuality = function (q) {
    q = clamp(q | 0, 0, 2);
    if (q === A.q) return;
    A.q = q; adapt = 1;
    for (const c of chunks) c.need = true;
    A.resize();
  };

  /* ---------- lys, dag og natt ---------- */
  const PAL = {
    day: { zen: [0.3, 0.5, 0.95], hor: [0.86, 0.8, 0.95], sun: [0.68, 0.62, 0.52], sky: [0.56, 0.55, 0.7], gnd: [0.38, 0.3, 0.35] },
    dusk: { zen: [0.28, 0.18, 0.55], hor: [1.0, 0.58, 0.5], sun: [0.88, 0.52, 0.34], sky: [0.48, 0.42, 0.62], gnd: [0.3, 0.2, 0.28] },
    night: { zen: [0.03, 0.025, 0.12], hor: [0.17, 0.1, 0.31], sun: [0.2, 0.25, 0.5], sky: [0.3, 0.28, 0.55], gnd: [0.13, 0.1, 0.22] },
  };
  const env = { zen: [0, 0, 0], hor: [0, 0, 0], sun: [0, 0, 0], sky: [0, 0, 0], gnd: [0, 0, 0], ld: [0, 1, 0], sd: [0, 1, 0], sunSky: [0, 0, 0], spec: [0, 0, 0], L: 1, glow: 0.2, wl: 1 };
  function computeEnv(t) {
    let p = 0.6;
    if (mode === 'play' && S && A.dn) p = ((S.played + clamp((t - lastTickAt) / TICK_MS, 0, 1) + DAY * 0.3) % DAY) / DAY;
    A.phase = p;
    let el, az;
    if (p < 0.72) { const k = p / 0.72; el = Math.sin(k * Math.PI) * 1.05 - 0.05; az = 0.9 + k * (Math.PI - 1.2); }
    else { const k = (p - 0.72) / 0.28; el = -0.05 - Math.sin(k * Math.PI) * 0.7; az = Math.PI - 0.3 + k * 2.6; }
    const ce = Math.cos(el);
    env.sd[0] = Math.cos(az) * ce; env.sd[1] = Math.sin(el); env.sd[2] = Math.sin(az) * ce;
    const L = env.L = smooth(-0.1, 0.22, el), D = smooth(-0.24, 0.02, el) * (1 - smooth(0.06, 0.42, el));
    for (const k of ['zen', 'hor', 'sun', 'sky', 'gnd']) {
      const a = PAL.night[k], b = PAL.day[k], d = PAL.dusk[k], o = env[k];
      for (let i = 0; i < 3; i++) o[i] = lerp(lerp(a[i], b[i], L), d[i], D * 0.85);
    }
    // svak psykedelisk drift i himmelen
    env.zen[0] += Math.sin(ts * 0.05) * 0.04 * L; env.zen[2] -= Math.sin(ts * 0.037) * 0.03 * L;
    // lysretning: sola om dagen (aldri helt flatt), månen om natta
    const sEl = Math.max(el, 0.2), sc = Math.cos(sEl), ld = env.ld;
    ld[0] = lerp(MOON[0], Math.cos(az) * sc, L); ld[1] = lerp(MOON[1], Math.sin(sEl), L); ld[2] = lerp(MOON[2], Math.sin(az) * sc, L);
    const ll = Math.hypot(ld[0], ld[1], ld[2]); ld[0] /= ll; ld[1] /= ll; ld[2] /= ll;
    for (let i = 0; i < 3; i++) { env.sunSky[i] = env.sun[i] * L * 1.25; env.spec[i] = env.sun[i] * (0.45 + L * 0.7); }
    env.glow = 0.14 + (1 - L) * 0.86; env.wl = 0.42 + 0.58 * L;
  }

  /* ---------- kamera ---------- */
  function camera(t, dt) {
    let tx, tz, lift = 0.55;
    if (mode === 'play' && P) { const r = rpos(P, t); tx = r.x + 0.5; tz = r.y + 0.5; if (P.levUntil > t) lift = 0.8; }
    else { const s = t / 1000; tx = 41.5 + Math.sin(s / 23) * 4.5; tz = 47 + Math.sin(s / 31) * 3.5; }
    const gy = groundAt(tx, tz) + lift;
    if (!camInit || mode !== wasMode) { tgt[1] = gy; camInit = true; }
    wasMode = mode;
    tgt[0] = tx; tgt[2] = tz; tgt[1] += (gy - tgt[1]) * Math.min(1, dt * 6);
    camX = tx; camY = tz;
    const K = A.keys;
    if (K && K.size && mode === 'play') {
      if (K.has('ArrowLeft')) { A.yaw += dt * 1.9; yawGoal = null; }
      if (K.has('ArrowRight')) { A.yaw -= dt * 1.9; yawGoal = null; }
      if (K.has('ArrowUp')) A.pitch = clamp(A.pitch - dt * 0.9, PMIN, PMAX);
      if (K.has('ArrowDown')) A.pitch = clamp(A.pitch + dt * 0.9, PMIN, PMAX);
      A.save();
    }
    if (mode !== 'play') A.yaw += dt * 0.045;
    if (yawGoal !== null) {
      const d = Math.atan2(Math.sin(yawGoal - A.yaw), Math.cos(yawGoal - A.yaw));
      A.yaw += d * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.002) { A.yaw = yawGoal; yawGoal = null; A.save(); }
    }
    A.yaw = Math.atan2(Math.sin(A.yaw), Math.cos(A.yaw));
    const yaw = A.yaw, pitch = mode === 'play' ? A.pitch : 0.6, dist = mode === 'play' ? A.dist : 14, cp = Math.cos(pitch);
    eye[0] = tgt[0] + Math.sin(yaw) * cp * dist; eye[1] = tgt[1] + Math.sin(pitch) * dist; eye[2] = tgt[2] + Math.cos(yaw) * cp * dist;
    const floor = Math.max(WL, groundAt(clamp(eye[0], 0, MAP_W - 0.01), clamp(eye[2], 0, MAP_H - 0.01))) + 0.7;
    if (eye[1] < floor) eye[1] = floor;
    M4.lookAt(V, eye, tgt, YUP);
    const asp = cvs.width / Math.max(1, cvs.height);
    M4.persp(PR, asp < 1 ? 0.98 : 0.74, asp, 0.25, 170);
    const off = mode === 'play' ? viewTarget() : 0;
    viewOff += (off - viewOff) * Math.min(1, dt * 6);
    PR[8] -= 2 * viewOff / Math.max(1, VW); PR[9] += 0.08;
    M4.mul(VP, PR, V); M4.inv(IVP, VP);
    for (let i = 0; i < 6; i++) {
      const r = i >> 1, s = i & 1 ? -1 : 1, o = i * 4;
      FP[o] = VP[3] + s * VP[r]; FP[o + 1] = VP[7] + s * VP[4 + r]; FP[o + 2] = VP[11] + s * VP[8 + r]; FP[o + 3] = VP[15] + s * VP[12 + r];
    }
    RT[0] = V[0]; RT[1] = V[4]; RT[2] = V[8]; UPV[0] = V[1]; UPV[1] = V[5]; UPV[2] = V[9];
    fogS = dist + 8; fogE = dist + [26, 36, 48][A.q];
  }
  function boxVis(x0, y0, z0, x1, y1, z1) {
    for (let i = 0; i < 24; i += 4) {
      const a = FP[i], b = FP[i + 1], c = FP[i + 2];
      if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + FP[i + 3] < 0) return false;
    }
    return true;
  }
  A.rotate = (dx, dy) => { A.yaw -= dx * 0.0085; A.pitch = clamp(A.pitch + dy * 0.006, PMIN, PMAX); yawGoal = null; A.save(); };
  A.twist = da => { A.yaw += da; yawGoal = null; A.save(); };
  A.zoom = f => { A.dist = clamp(A.dist * f, DMIN, DMAX); A.save(); };
  A.north = () => { yawGoal = 0; };
  A.save = () => { if (S) S.cam = [Math.round(A.yaw * 1000) / 1000, Math.round(A.pitch * 1000) / 1000, Math.round(A.dist * 100) / 100]; };
  A.load = s => {
    const c = s && s.cam;
    if (Array.isArray(c) && c.length === 3 && c.every(Number.isFinite)) { A.yaw = c[0]; A.pitch = clamp(c[1], PMIN, PMAX); A.dist = clamp(c[2], DMIN, DMAX); }
    else { A.yaw = 0; A.pitch = 0.76; A.dist = VW < VH ? 14 : 12; }
    yawGoal = null; camInit = false;
  };

  /* ---------- størrelse og ytelse ---------- */
  A.resize = function () {
    if (!cvs) return;
    scale = Math.min(window.devicePixelRatio || 1, [1, 1.5, 2][A.q]) * adapt;
    const w = Math.max(1, Math.round(VW * scale)), h = Math.max(1, Math.round(VH * scale));
    if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; }
  };
  function adaptive(dt) {
    if (dt > 0.036) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 80 && adapt > 0.56) { adapt *= 0.82; slow = 0; A.resize(); }
  }
  A.enable = on => { A.on = !!on && A.ok; if (cvs) cvs.style.display = A.on ? 'block' : 'none'; };
  A.ready = () => A.ok && !lost && !!pLit && chunks.length > 0;

  /* ---------- tegneverktøy ---------- */
  function use(p) {
    if (cur === p) return;
    cur = p; gl.useProgram(p.p);
    let need = 0;
    for (const k in p.a) if (p.a[k] >= 0) need |= 1 << p.a[k];
    for (let i = 0; i < 8; i++) {
      const b = 1 << i;
      if ((need & b) && !(enabled & b)) gl.enableVertexAttribArray(i);
      else if (!(need & b) && (enabled & b)) gl.disableVertexAttribArray(i);
    }
    enabled = need;
  }
  function ptrLit() {
    const a = pLit.a;
    gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aNrm, 4, gl.BYTE, true, 32, 12);
    gl.vertexAttribPointer(a.aCol, 4, gl.UNSIGNED_BYTE, true, 32, 16); gl.vertexAttribPointer(a.aUV, 2, gl.FLOAT, false, 32, 20);
    gl.vertexAttribPointer(a.aMat, 4, gl.UNSIGNED_BYTE, true, 32, 28);
  }
  function litPass(alpha) {
    use(pLit);
    const u = pLit.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uSun, env.ld); gl.uniform3fv(u.uSunC, env.sun);
    gl.uniform3fv(u.uSky, env.sky); gl.uniform3fv(u.uGnd, env.gnd); gl.uniform1f(u.uTime, ts); gl.uniform3fv(u.uCam, eye);
    gl.uniform2f(u.uFog, fogS, fogE); gl.uniform3fv(u.uFogC, env.hor); gl.uniform1f(u.uGlow, env.glow); gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1i(u.uTex, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texDet);
  }
  function drawLit(vb, n) {
    if (!n || !vb) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); ptrLit(); gl.drawArrays(gl.TRIANGLES, 0, n);
    A.stats.draws++; A.stats.tris += n / 3;
  }
  function drawBatch(B) {
    if (!B.n) return;
    B.upload(gl); ptrLit(); gl.drawArrays(gl.TRIANGLES, 0, B.n);
    A.stats.draws++; A.stats.tris += B.n / 3;
  }
  function drawSpr(B, tex, add, fog) {
    if (!B.n) return;
    use(pSpr);
    const u = pSpr.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, eye);
    gl.uniform2f(u.uFog, fog ? fog[0] : fogS, fog ? fog[1] : fogE); gl.uniform3fv(u.uFogC, env.hor);
    gl.uniform1f(u.uAdd, add ? 1 : 0); gl.uniform1i(u.uTex, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    B.upload(gl);
    const a = pSpr.a;
    gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(a.aUV, 2, gl.FLOAT, false, 24, 12);
    gl.vertexAttribPointer(a.aCol, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    gl.drawArrays(gl.TRIANGLES, 0, B.n);
    A.stats.draws++;
  }
  // tavle som alltid vender mot kameraet; cyl = står rett opp (flammer)
  function bb(B, x, y, z, w, h, uv, r, g, b, a, rot = 0, cyl = false) {
    let rx = RT[0], ry = RT[1], rz = RT[2], ux = cyl ? 0 : UPV[0], uy = cyl ? 1 : UPV[1], uz = cyl ? 0 : UPV[2];
    if (rot) {
      const c = Math.cos(rot), s = Math.sin(rot), nx = rx * c + ux * s, ny = ry * c + uy * s, nz = rz * c + uz * s;
      ux = -rx * s + ux * c; uy = -ry * s + uy * c; uz = -rz * s + uz * c; rx = nx; ry = ny; rz = nz;
    }
    const hw = w / 2, hh = h / 2;
    a = Math.max(0, Math.min(255, a));
    B.quad(x - rx * hw - ux * hh, y - ry * hw - uy * hh, z - rz * hw - uz * hh, x + rx * hw - ux * hh, y + ry * hw - uy * hh, z + rz * hw - uz * hh,
      x + rx * hw + ux * hh, y + ry * hw + uy * hh, z + rz * hw + uz * hh, x - rx * hw + ux * hh, y - ry * hw + uy * hh, z - rz * hw + uz * hh,
      uv[0], uv[1], uv[2], uv[3], r, g, b, a);
  }
  // flat på bakken
  function decal(B, x, y, z, w, uv, r, g, b, a, rot = 0) {
    const c = Math.cos(rot) * w / 2, s = Math.sin(rot) * w / 2;
    a = Math.max(0, Math.min(255, a));
    B.quad(x - c - s, y, z - s + c, x + c - s, y, z + s + c, x + c + s, y, z + s - c, x - c + s, y, z - s - c, uv[0], uv[1], uv[2], uv[3], r, g, b, a);
  }
  // ikonatlas for ting på bakken (64 plasser, minst nylig brukt kastes ut)
  const icoSlots = new Map();
  function icoUV(id) {
    let e = icoSlots.get(id);
    if (!e) {
      let slot = icoSlots.size;
      if (slot >= 64) {
        let old = null;
        for (const kv of icoSlots) if (!old || kv[1].f < old[1].f) old = kv;
        if (old[1].f === frameNo) return null;
        slot = old[1].s; icoSlots.delete(old[0]);
      }
      gl.bindTexture(gl.TEXTURE_2D, texIco);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (slot & 7) * 64, (slot >> 3) * 64, gl.RGBA, gl.UNSIGNED_BYTE, iconCanvas(id));
      e = { s: slot, f: frameNo }; icoSlots.set(id, e);
    }
    e.f = frameNo;
    const u0 = (e.s & 7) / 8, v0 = (e.s >> 3) / 8, d = 1 / 512;
    return [u0 + d, v0 + d, u0 + 0.125 - d, v0 + 0.125 - d];
  }

  /* ---------- figurer ---------- */
  function yawOf(e, r, t, dt, look) {
    if (e._yw === undefined) { e._yw = FACE_YAW[e.face] || 0; e._ya = e._yw; e._fc = e.face; }
    if (e._fc !== e.face) { e._fc = e.face; if (!r.mv) e._yw = FACE_YAW[e.face] || 0; }
    const tr = e.trail;
    let moved = false;
    if (r.mv && tr.length > 1) {
      const n = tr.length - 1, k = clamp((t - lastTickAt) / TICK_MS, 0, 1), i = Math.min(n - 1, Math.floor(k * n));
      const dx = tr[i + 1][0] - tr[i][0], dy = tr[i + 1][1] - tr[i][1];
      if (dx || dy) { e._yw = Math.atan2(dx, dy); moved = true; }
    }
    if (!moved && look) { const dx = look[0] - r.x, dy = look[1] - r.y; if (dx || dy) e._yw = Math.atan2(dx, dy); }
    const d = Math.atan2(Math.sin(e._yw - e._ya), Math.cos(e._yw - e._ya));
    e._ya += d * Math.min(1, dt * 12);
    return e._ya;
  }
  function swing(k, a0, a1, a2) {
    if (k < 0.5) return a0 + (a1 - a0) * smooth(0, 1, k / 0.5);
    if (k < 0.66) return a1 + (a2 - a1) * ((k - 0.5) / 0.16);
    return a2 + (a0 - a2) * smooth(0, 1, (k - 0.66) / 0.34);
  }
  const flash = (e, t) => { const sp = e.splats; return sp.length && t - sp[sp.length - 1].t < 150 ? FLASH : null; };
  // menneskefigur: bein og armer svinger, overkroppen bøyer seg, verktøyet sitter i høyre hånd
  function humanRig(B, pt, x, y, z, yaw, s, st, tint, em = -1) {
    const tt = st.t, walking = st.walk >= 0, ph = walking ? st.walk * TAU : 0;
    const lift = st.float ? 0.22 + Math.sin(tt * 2.2) * 0.05 : 0;
    const root = xm();
    X3.id(root); X3.tr(root, x, y + lift * s, z); X3.ry(root, yaw); X3.sc(root, s, s, s);
    if (st.fall) X3.rx(root, -st.fall * 1.45);
    let legA = 0, legB = 0, bob, armR, armL, sprR = 0.07, sprL = 0.07, lean = 0, headP = 0, twR = 0;
    if (walking) { const sw = Math.sin(ph); legA = sw * 0.62; legB = -legA; bob = Math.abs(Math.cos(ph)) * 0.03; armR = -sw * 0.5; armL = sw * 0.5; }
    else { bob = Math.sin(tt * 2) * 0.006; armR = Math.sin(tt * 1.6) * 0.03; armL = -armR; }
    if (st.float) { legA = legB = 0.35; armR = armL = -0.15; sprR = sprL = 0.55; }
    const k = st.actT || 0;
    switch (st.act) {
      case 'atk': armR = swing(k, -0.35, -2.5, -0.6); lean = k > 0.45 && k < 0.85 ? 0.12 : 0.03; break;
      case 'chop': armR = swing(k, -0.5, -2.2, -0.7); twR = -0.45; lean = 0.08; armL = -0.5; break;
      case 'mine': armR = swing(k, -0.4, -2.7, -0.5); lean = 0.14; armL = -0.6; break;
      case 'smith': armR = swing(k, -0.9, -1.9, -0.75); lean = 0.18; armL = -0.8; headP = 0.25; break;
      case 'cook': armR = -0.95 + Math.sin(tt * 4) * 0.12; armL = -0.85; lean = 0.08; headP = 0.25; break;
      case 'fish': armR = -1.0 + Math.sin(tt * 1.3) * 0.04; armL = -0.55; break;
      case 'flute': armR = -1.5; armL = -1.45; sprR = 0.42; sprL = 0.2; break;
    }
    for (let i = 0; i < 2; i++) { const L = xc(root); X3.tr(L, i ? 0.075 : -0.075, 0.36, 0); X3.rx(L, i ? legB : legA); B.add(pt.leg, L, tint, em); }
    const TO = xc(root);
    X3.tr(TO, 0, bob, 0);
    if (lean) { X3.tr(TO, 0, 0.36, 0); X3.rx(TO, lean); X3.tr(TO, 0, -0.36, 0); }
    B.add(pt.torso, TO, tint, em);
    if (pt.cape) {
      const CP = xc(TO);
      X3.tr(CP, 0, 0.62, 0); X3.rx(CP, walking ? 0.3 + Math.sin(ph * 2) * 0.05 : 0.06 + Math.sin(tt * 1.4) * 0.03); X3.tr(CP, 0, -0.62, 0);
      B.add(pt.cape, CP, tint, em);
    }
    const H = xc(TO);
    X3.tr(H, 0, 0.69, 0); X3.rx(H, headP);
    B.add(pt.head, H, tint, em);
    const AR = xc(TO);
    X3.tr(AR, -0.205, 0.63, 0); X3.rz(AR, -sprR); if (twR) X3.ry(AR, twR); X3.rx(AR, armR);
    B.add(pt.armR, AR, tint, em);
    const AL = xc(TO);
    X3.tr(AL, 0.205, 0.63, 0); X3.rz(AL, sprL); X3.rx(AL, armL);
    B.add(pt.armL, AL, tint, em);
    if (st.wpn) {
      const W = xc(AR);
      X3.tr(W, 0, -0.33, 0); X3.rx(W, st.act === 'fish' ? -0.55 : -0.2);
      B.add(weapon3(st.wpn.kind, st.wpn.c, st.wpn.d, st.wpn.glow), W, tint, em);
      if (st.act === 'fish') { X3.apply(W, 0, 0, 0.95, TIP); tipOn = true; }
    }
    if (st.flute) { const F = xc(H); X3.tr(F, -0.12, 0.06, 0.15); X3.ry(F, 0.3); B.add(weapon3('flute'), F, tint, em); }
    return lift * s;
  }
  function creatureRig(B, kind, pt, x, y, z, yaw, s, st, tint) {
    const tt = st.t, walking = st.walk >= 0, ph = walking ? st.walk * TAU : 0, em = -1;
    const root = xm();
    X3.id(root); X3.tr(root, x, y, z); X3.ry(root, yaw); X3.sc(root, s, s, s);
    switch (kind) {
      case 'rat': {
        const BD = xc(root); X3.tr(BD, 0, walking ? Math.abs(Math.sin(ph * 2)) * 0.03 : 0, 0); B.add(pt.body, BD, tint, em);
        const TL = xc(BD); X3.tr(TL, pt.tailAt[0], pt.tailAt[1], pt.tailAt[2]); X3.ry(TL, Math.sin(tt * 7) * 0.45); B.add(pt.tail, TL, tint, em);
        break;
      }
      case 'hen': {
        const BD = xc(root); X3.tr(BD, 0, walking ? Math.abs(Math.sin(ph * 2)) * 0.06 : 0, 0); B.add(pt.body, BD, tint, em);
        const pk = (tt * 0.6 + st.seed) % 3, peck = !walking && pk < 0.35 ? Math.sin(pk / 0.35 * Math.PI) * 0.9 : 0;
        const HD = xc(BD); X3.tr(HD, pt.headAt[0], pt.headAt[1], pt.headAt[2]); X3.rx(HD, peck + (walking ? Math.sin(ph * 2) * 0.2 : 0)); B.add(pt.head, HD, tint, em);
        break;
      }
      case 'boar': {
        const BD = xc(root); X3.tr(BD, 0, walking ? Math.abs(Math.sin(ph * 2)) * 0.02 : Math.sin(tt * 2) * 0.004, 0); B.add(pt.body, BD, tint, em);
        pt.legs.forEach((p, i) => { const L = xc(root); X3.tr(L, p[0], p[1], p[2]); X3.rx(L, walking ? Math.sin(ph * 2 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0); B.add(pt.leg, L, tint, em); });
        break;
      }
      case 'eye': {
        B.add(pt.body, root, tint, em);
        const SK = xc(root); X3.tr(SK, 0, 0.14, 0); X3.rz(SK, Math.sin(tt * 1.3 + st.seed) * 0.14); X3.rx(SK, Math.cos(tt * 1.1) * 0.1 - st.lunge * 0.6); B.add(pt.stalk, SK, tint, em);
        const BA = xc(SK); X3.tr(BA, 0, 0.44, 0); X3.ry(BA, st.lookYaw || 0); X3.rx(BA, 0.2 + st.lunge * 0.4); B.add(pt.ball, BA, tint, st.lunge > 0.05 ? st.lunge * 0.8 : em);
        break;
      }
      case 'suit': {
        const legA = walking ? Math.sin(ph) * 0.6 : 0, bob = walking ? Math.abs(Math.cos(ph)) * 0.03 : Math.sin(tt * 2) * 0.008;
        for (let i = 0; i < 2; i++) { const L = xc(root); X3.tr(L, i ? 0.075 : -0.075, 0.36, 0); X3.rx(L, i ? -legA : legA); B.add(pt.leg, L, tint, em); }
        const TO = xc(root); X3.tr(TO, 0, bob, 0); B.add(pt.torso, TO, tint, em);
        const aR = st.act === 'atk' ? swing(st.actT, -0.3, -1.9, -1.2) : walking ? -legA * 0.7 : -0.1 + Math.sin(tt * 1.5) * 0.05;
        const aL = walking ? legA * 0.7 : -0.1 - Math.sin(tt * 1.5) * 0.05;
        for (let i = 0; i < 2; i++) { const sx = i ? 1 : -1, AM = xc(TO); X3.tr(AM, sx * 0.205, 0.63, 0); X3.rz(AM, sx * 0.08); X3.rx(AM, i ? aL : aR); B.add(pt.arm, AM, tint, em); }
        break;
      }
      case 'brain': {
        B.add(pt.base, root, tint, em);
        const BR = xc(root), pul = 1 + Math.sin(tt * 3.1) * 0.035 + st.lunge * 0.14;
        X3.tr(BR, pt.brainAt[0], pt.brainAt[1] + Math.sin(tt * 1.6) * 0.035, pt.brainAt[2]); X3.ry(BR, tt * 0.3); X3.sc(BR, pul, pul, pul);
        B.add(pt.brain, BR, tint, st.lunge > 0.05 ? 0.25 + st.lunge * 0.6 : em);
        gb.add(pt.glass, root, null, -1);
        break;
      }
    }
  }
  function shadow(x, y, z, r, lift) {
    const k = 1 - Math.min(0.55, lift || 0);
    decal(sb, x, y + 0.035, z, r * 2 * k, CUV[SPR.shadow], 255, 255, 255, 200 * k);
  }
  function npc(e, r, t, dt) {
    const nd = e.d, x = r.x + 0.5, z = r.y + 0.5, gy = groundAt(x, z), yaw = yawOf(e, r, t, dt, null);
    if (!e._p3) e._p3 = human3(nd.look, {});
    const fl = !!nd.look.flute;
    const st = { walk: r.mv ? r.ph : -1, t: t / 1000 + (e.hx || 0) * 0.37, float: !!nd.float, act: fl ? 'flute' : null, flute: fl };
    const lift = humanRig(eb, e._p3, x, gy, z, yaw, 1, st, flash(e, t));
    shadow(x, gy, z, 0.3, lift);
    OV.push({ e, kind: 'npc', r, x, z, gy, h: 1.0 + lift });
    if (fl && Math.random() < dt * 1.3) addP(x + Math.sin(yaw - 0.6) * 0.25, gy + 0.85, z + Math.cos(yaw - 0.6) * 0.25, (Math.random() - 0.5) * 0.1, 0.42, (Math.random() - 0.5) * 0.1, 2.4, hue(Math.random() * 360, 0.9, 0.66), 0.3, 3);
  }
  function mon(m, r, t, dt) {
    const md = m.d, kind = md.draw, sz = md.size || 1;
    let x = r.x + 0.5, z = r.y + 0.5;
    const look = mode === 'play' && P && m.target && !P.dead && !m.dead ? [P.x, P.y] : null;
    const yaw = yawOf(m, r, t, dt, look);
    const st = { walk: r.mv ? r.ph : -1, t: t / 1000 + (m.hx || 0) * 0.37, seed: (m.hx || 0) * 0.7, lunge: 0 };
    const dur = kind === 'troll' ? 600 : 450;
    if (m.anim === 'atk' && t - m.animT0 < dur) {
      const k = (t - m.animT0) / dur;
      st.act = 'atk'; st.actT = k;
      if (kind !== 'troll') { st.lunge = Math.sin(k * Math.PI); x += Math.sin(yaw) * st.lunge * 0.2 * sz; z += Math.cos(yaw) * st.lunge * 0.2 * sz; }
      if (kind === 'brain' && k < 0.6) decal(ab, x, groundAt(x, z) + 0.06, z, 0.6 + k * 5, CUV[SPR.ring], 255, 120, 200, (1 - k / 0.6) * 200);
    }
    let s = sz, gy = groundAt(x, z);
    if (m.dead) {
      const k = clamp((t - m.deathAt) / 700, 0, 1);
      s *= 1 - k * 0.9; gy -= k * 0.1;
      if (m._dz !== m.deathAt) { m._dz = m.deathAt; burst(x, gy + 0.35 * sz, z, 18, SPORE_C, 1.5, 1.1, 0.4); }
    }
    const tint = flash(m, t);
    if (kind === 'troll') {
      if (!trollL) trollL = Object.assign({}, TROLL, { mushrooms: 1 });
      st.wpn = CLUB;
      humanRig(eb, human3(trollL, {}), x, gy, z, yaw, 1.22 * s, st, tint);
    } else {
      if (kind === 'eye') st.lookYaw = look ? 0 : Math.sin(st.t * 0.6) * 0.7;
      creatureRig(eb, kind, creature3(kind), x, gy, z, yaw, s, st, tint);
    }
    if (!m.dead) shadow(x, gy, z, (kind === 'brain' ? 0.48 : kind === 'rat' ? 0.22 : kind === 'hen' ? 0.24 : 0.32) * sz, 0);
    OV.push({ e: m, kind: 'mon', r, x, z, gy, h: (kind === 'troll' ? 1.22 : CRE_H[kind] || 0.9) * sz });
  }
  function player(t, dt) {
    const r = rpos(P, t), st = playerState(t), a = P.action;
    let look = null;
    if (a && !P.path.length) { if (a.m) look = [a.m.x, a.m.y]; else if (a.e) look = [a.e.x, a.e.y]; else if (a.x !== undefined) look = [a.x, a.y]; }
    const yaw = yawOf(P, r, t, dt, look), x = r.x + 0.5, z = r.y + 0.5, gy = groundAt(x, z);
    const parts = human3(playerLook(), { head: st.helm, body: st.body, shield: st.shield });
    const fall = P.dead ? clamp(4 - P.deadT + (t - lastTickAt) / TICK_MS, 0, 1) : 0;
    const pose = { walk: r.mv ? r.ph : -1, t: t / 1000, act: st.act, actT: st.actT, float: st.float, fall, wpn: st.wpn };
    const lift = humanRig(eb, parts, x, gy, z, yaw, 1, pose, flash(P, t) || (P.dead ? DEADT : null));
    shadow(x, gy, z, 0.32, lift);
    OV.push({ e: P, kind: 'player', r, x, z, gy, h: 1.02 + lift });
  }
  function entities(t, dt) {
    const near = r => Math.abs(r.x + 0.5 - tgt[0]) < fogE && Math.abs(r.y + 0.5 - tgt[2]) < fogE;
    if (mode === 'play' || mode === 'title' || mode === 'boot') {
      for (const e of NPCL) { const r = rpos(e, t); if (near(r)) npc(e, r, t, dt); }
      for (const m of MONS) {
        if (m.dead && !(m.deathAt && t - m.deathAt < 700)) continue;
        const r = rpos(m, t);
        if (near(r)) mon(m, r, t, dt);
      }
    }
    if (mode !== 'play' || !P) return;
    if (!(P.dead && P.deadT <= 1)) player(t, dt);
    if (P.path.length && !P.action) {
      const [fx, fy] = P.path[P.path.length - 1], X = xm();
      X3.id(X); X3.tr(X, fx + 0.5, groundAt(fx + 0.5, fy + 0.5), fy + 0.5);
      eb.add(FLAG, X, null, -1);
    }
    if (tapMark && t - tapMark.t < 500) {
      const k = (t - tapMark.t) / 500, x = tapMark.x + 0.5, z = tapMark.y + 0.5, c = tapMark.red ? [255, 61, 90] : [255, 210, 63];
      decal(sb, x, groundAt(x, z) + 0.05, z, 0.56 - k * 0.24, CUV[SPR.cross], c[0], c[1], c[2], 255 * (1 - k));
    }
    // ting på bakken
    for (let i = 0; i < GITEMS.length; i++) {
      const gi = GITEMS[i];
      if (Math.abs(gi.x + 0.5 - tgt[0]) > fogE || Math.abs(gi.y + 0.5 - tgt[2]) > fogE) continue;
      let k = 0;
      for (let j = 0; j < i; j++) if (GITEMS[j].x === gi.x && GITEMS[j].y === gi.y) k++;
      if (k > 3) continue;
      const uv = icoUV(gi.id);
      if (!uv) continue;
      const x = gi.x + 0.5 + ((k & 1) - 0.5) * 0.3, z = gi.y + 0.5 + ((k >> 1) - 0.5) * 0.26, gy = groundAt(x, z);
      bb(ib, x, gy + 0.25 + Math.sin(ts * 2 + i) * 0.015, z, 0.46, 0.46, uv, 255, 255, 255, 255);
      decal(sb, x, gy + 0.035, z, 0.42, CUV[SPR.shadow], 255, 255, 255, 120);
      if ((ts * 0.7 + gi.x * 0.31) % 3 < 0.25) bb(ab, x + 0.1, gy + 0.4, z, 0.36, 0.36, CUV[SPR.star], 255, 255, 255, 210);
    }
  }

  /* ---------- lys, ild og partikler ---------- */
  function addP(x, y, z, vx, vy, vz, life, col, size, kind, grav = 0) {
    if (PT.length >= [160, 320, 480][A.q]) return;
    PT.push({ x, y, z, vx, vy, vz, l: life, m: life, c: col, s: size, k: kind, g: grav, w: Math.random() * TAU });
  }
  const spark = (x, y, z, c) => addP(x, y, z, (Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5, 0.7 + Math.random() * 0.4, c, 0.07, 1, -0.4);
  const smoke = (x, y, z, s, c) => addP(x, y, z, (Math.random() - 0.5) * 0.1, 0.32 + Math.random() * 0.15, (Math.random() - 0.5) * 0.1, 2.4, c, s, 2);
  const spore = (x, y, z) => addP(x, y, z, (Math.random() - 0.5) * 0.12, 0.12 + Math.random() * 0.2, (Math.random() - 0.5) * 0.12, 4 + Math.random() * 2, C(SPORE_C[(Math.random() * 5) | 0]), 0.09 + Math.random() * 0.07, 0);
  function burst(x, y, z, n, cols, sp, life, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, b = Math.random() * 2 - 1, v = sp * (0.3 + Math.random() * 0.7), r = Math.sqrt(1 - b * b);
      addP(x, y, z, Math.cos(a) * r * v, Math.abs(b) * v * 0.8 + up, Math.sin(a) * r * v, life * (0.6 + Math.random() * 0.4), C(cols[i % cols.length]), 0.08 + Math.random() * 0.07, 0, -1.2);
    }
  }
  A.puff = (x, z, n, cols, sp, life, up) => { if (heightsReady()) burst(x, groundAt(x, z) + 0.75, z, n, cols, sp * 0.8, life, up * 2); };
  const heightsReady = () => !!HC && chunks.length > 0;
  function fire(f, dt) {
    const [x, y, z] = f, fl = 0.85 + Math.sin(ts * 13 + x) * 0.08 + Math.sin(ts * 23.7 + z) * 0.07;
    bb(ab, x, y + 0.35, z, 2.0 * fl, 2.0 * fl, CUV[SPR.glow], 255, 130, 60, 130 + (1 - env.L) * 80);
    for (let i = 0; i < 3; i++) {
      const c = hue(ts * 60 + i * 120 + x * 30, 1, 0.6), s = (0.62 - i * 0.12) * fl;
      bb(ab, x + Math.sin(ts * 3 + i * 2) * 0.04, y + 0.1 + s * 0.42, z + Math.cos(ts * 2.6 + i) * 0.04, s * 0.85, s, CUV[SPR.flame], c[0], c[1], c[2], 220, 0, true);
    }
    if (Math.random() < dt * 5) spark(x, y + 0.3, z, hue(Math.random() * 360, 1, 0.65));
  }
  function props(c, dt) {
    const night = 1 - env.L;
    for (const p of c.props) {
      switch (p.k) {
        case 'furnace': {
          const fx = p.x + Math.sin(p.a) * 0.5, fz = p.z + Math.cos(p.a) * 0.5, f = 0.8 + Math.sin(ts * 11 + p.x) * 0.1 + Math.sin(ts * 17.3) * 0.08;
          bb(ab, fx, p.y, fz, 1.1 * f, 1.1 * f, CUV[SPR.glow], 255, 140, 60, 150);
          if (Math.random() < dt * 2) spark(fx, p.y + 0.1, fz, [255, 160, 70]);
          break;
        }
        case 'steam': if (Math.random() < dt * 2.2) smoke(p.x, p.y, p.z, 0.25, [235, 225, 255]); break;
        case 'altar': {
          const y = p.y + Math.sin(ts * 1.5) * 0.06;
          bb(ab, p.x, y, p.z, 0.55, 0.55, CUV[SPR.star], 210, 160, 255, 220, ts * 0.8);
          bb(ab, p.x, y, p.z, 1.1, 1.1, CUV[SPR.glow], 170, 110, 255, 110);
          break;
        }
        case 'well': bb(ab, p.x, p.y + 0.02, p.z, 0.75, 0.75, CUV[SPR.glow], 90, 220, 235, 70 + 40 * Math.sin(ts * 2)); break;
        case 'lamp': {
          const col = hue(p.hue + ts * 40, 0.85, 0.62), X = xm();
          X3.id(X); X3.tr(X, p.x, p.y, p.z);
          eb.add(BULB, X, [col[0] / 255, col[1] / 255, col[2] / 255], 1);
          bb(ab, p.x, p.y, p.z, 1.0 + night * 1.8, 1.0 + night * 1.8, CUV[SPR.glow], col[0], col[1], col[2], 110 + night * 120);
          if (night > 0.4) decal(ab, p.x, groundAt(p.x, p.z) + 0.04, p.z, 2.6, CUV[SPR.glow], col[0], col[1], col[2], night * 70);
          break;
        }
        case 'orb': {
          const a = ts * 0.7 + p.x, x = p.x + Math.cos(a) * 0.5, z = p.z + Math.sin(a) * 0.5, y = p.y + Math.sin(ts * 1.3 + p.z) * 0.15;
          bb(ab, x, y, z, 0.55, 0.55, CUV[SPR.glow], 150, 255, 220, 200); bb(ab, x, y, z, 0.18, 0.18, CUV[SPR.glow], 255, 255, 255, 255);
          break;
        }
        case 'shroom': { const c2 = C(p.c); bb(ab, p.x, p.y, p.z, 0.7, 0.7, CUV[SPR.glow], c2[0], c2[1], c2[2], 60 + night * 120); break; }
        case 'bigshroom': {
          const c2 = C(p.c);
          bb(ab, p.x, p.y, p.z, 1.9, 1.9, CUV[SPR.glow], c2[0], c2[1], c2[2], 40 + night * 110);
          if (Math.random() < dt * 0.5) spore(p.x + (Math.random() - 0.5), p.y, p.z + (Math.random() - 0.5));
          break;
        }
        case 'fish': {
          for (let i = 0; i < 2; i++) {
            const k = (ts * 0.55 + i * 0.5 + p.ox * 0.13) % 1;
            decal(ab, p.x + Math.sin(p.ox) * 0.15, WL + 0.06, p.z + Math.cos(p.oy) * 0.15, 0.25 + k * 0.8, CUV[SPR.ring], 255, 255, 255, (1 - k) * 150);
          }
          if (Math.random() < dt * 0.7) addP(p.x + (Math.random() - 0.5) * 0.5, WL + 0.04, p.z + (Math.random() - 0.5) * 0.5, 0, 0.25, 0, 0.6, [200, 255, 255], 0.05, 1);
          break;
        }
      }
    }
    for (const f of c.fires) fire(f, dt);
  }
  function chimneys(dt) {
    if (!A.q) return;
    for (const r of roofs) {
      const b = r.b;
      if (!b.chimney || !r.info) continue;
      const x = b.chimney[0] + 0.5, z = b.chimney[1] + 0.5;
      if (Math.hypot(x - tgt[0], z - tgt[2]) > fogE) continue;
      if (Math.random() < dt * 1.3) smoke(x, r.info.R + 0.5, z, 0.3, [230, 220, 250]);
    }
  }
  function ambient(dt) {
    let n = dt * [3, 6, 9][A.q] * (1 + (1 - env.L) * 1.5);
    while (n > 0) {
      if (Math.random() > n) break;
      n--;
      const a = Math.random() * TAU, r = 2 + Math.random() * 11, x = tgt[0] + Math.cos(a) * r, z = tgt[2] + Math.sin(a) * r;
      const tt = getT(Math.floor(x), Math.floor(z));
      if (IS_WATER(tt) || tt === T.CLIFF) continue;
      const y = groundAt(x, z) + 0.1 + Math.random() * 0.6;
      if (tt === T.FOREST || tt === T.SWAMP || Math.random() < 0.18) spore(x, y, z);
      else if (env.L < 0.6 && (tt === T.GRASS || tt === T.GRASS2 || tt === T.FIELD)) addP(x, y + 0.2, z, (Math.random() - 0.5) * 0.2, 0.05, (Math.random() - 0.5) * 0.2, 4, [220, 255, 120], 0.07, 4);
    }
  }
  function particles(dt) {
    for (let i = PT.length - 1; i >= 0; i--) {
      const p = PT[i];
      p.l -= dt;
      if (p.l <= 0) { PT[i] = PT[PT.length - 1]; PT.pop(); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.k === 0 || p.k === 4) { p.w += dt * 2; p.x += Math.sin(p.w) * dt * 0.15; p.z += Math.cos(p.w * 0.8) * dt * 0.12; }
      if (p.k === 3) { p.w += dt * 3; p.x += Math.sin(p.w) * dt * 0.3; }
      const a = Math.min(1, p.l / p.m * 2, (p.m - p.l) * 4), c = p.c;
      if (p.k === 2) { const s = p.s * (1 + (1 - p.l / p.m) * 2.2); bb(xb, p.x, p.y, p.z, s, s, CUV[SPR.smoke], c[0], c[1], c[2], a * 95, p.w); }
      else if (p.k === 3) bb(ab, p.x, p.y, p.z, p.s, p.s, CUV[SPR.note], c[0], c[1], c[2], a * 255);
      else if (p.k === 4) bb(ab, p.x, p.y, p.z, p.s * 2.6, p.s * 2.6, CUV[SPR.glow], c[0], c[1], c[2], a * 255 * (0.5 + 0.5 * Math.sin(p.w * 3)));
      else bb(ab, p.x, p.y, p.z, p.s * 2.6, p.s * 2.6, CUV[SPR.glow], c[0], c[1], c[2], a * (p.k === 1 ? 255 : 200));
    }
  }
  function skySprites() {
    const n = 1 - env.L;
    if (n < 0.02) return;
    const R = 50;
    for (const s of STARS) bb(kb, eye[0] + s[0] * R, eye[1] + s[1] * R, eye[2] + s[2] * R, s[3], s[3], CUV[SPR.star], 255, 250, 235, n * (0.55 + 0.45 * Math.sin(ts * (1 + s[5] * 2) + s[4])) * 255);
    const m = MOON, g = GALAXY;
    bb(kb, eye[0] + g[0] * R, eye[1] + g[1] * R, eye[2] + g[2] * R, 17, 17, CUV[SPR.spiral], 200, 140, 255, n * 60, ts * 0.05);
    bb(kb, eye[0] + m[0] * R, eye[1] + m[1] * R, eye[2] + m[2] * R, 10, 10, CUV[SPR.glow], 190, 200, 255, n * 150);
    bb(kb, eye[0] + m[0] * R, eye[1] + m[1] * R, eye[2] + m[2] * R, 3.2, 3.2, CUV[SPR.drop], 255, 252, 240, n * 255);
  }

  /* ---------- tegning ---------- */
  function visible() {
    const out = [];
    for (const c of chunks) {
      const dx = Math.max(c.x0 - eye[0], 0, eye[0] - c.x1), dz = Math.max(c.y0 - eye[2], 0, eye[2] - c.y1);
      if (dx * dx + dz * dz > (fogE + 3) * (fogE + 3)) continue;
      if (!boxVis(c.x0, c.lo, c.y0, c.x1, c.hi, c.y1)) continue;
      out.push(c);
    }
    return out;
  }
  function buildSome(vis, ms) {
    const t0 = performance.now();
    const d2 = c => { const x = (c.x0 + c.x1) / 2 - tgt[0], z = (c.y0 + c.y1) / 2 - tgt[2]; return x * x + z * z; };
    const todo = vis.filter(c => c.need).sort((a, b) => d2(a) - d2(b));
    for (const c of todo) { buildStatic(c); if (performance.now() - t0 > ms) break; }
    for (const c of vis) if (c.sVB && (c.sig === null || sig(c) !== c.sig)) buildDyn(c);
    if (performance.now() - t0 < ms * 0.4) {
      let best = null;
      for (const c of chunks) if (c.need && (!best || d2(c) < d2(best))) best = c;
      if (best) buildStatic(best);
    }
  }
  A.prebuild = function (ms) {
    const t0 = performance.now();
    for (const c of chunks) { if (c.need) buildStatic(c); if (performance.now() - t0 > ms) break; }
  };
  A.render = function (t, dt) {
    if (!A.ready()) return false;
    frameNo++; poolI = 0; ts = (t / 1000) % 3600;
    A.stats.draws = 0; A.stats.tris = 0;
    adaptive(dt);
    A.resize();
    computeEnv(t);
    camera(t, dt);
    const vis = visible();
    A.stats.vis = vis.length;
    buildSome(vis, first ? 1e9 : mode === 'play' ? 5 : 9);
    first = false;
    eb.clear(); gb.clear(); sb.clear(); ib.clear(); xb.clear(); ab.clear(); kb.clear();
    OV.length = 0; tipOn = false;
    const px = mode === 'play' && P ? P.x : -99, py = mode === 'play' && P ? P.y : -99;
    for (const r of roofs) { const b = r.b, inside = px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1; r.a += ((inside ? 0 : 1) - r.a) * Math.min(1, dt * 7); }
    entities(t, dt);
    for (const c of vis) if (c.sVB) props(c, dt);
    chimneys(dt);
    if (mode === 'play' || mode === 'title') ambient(dt);
    particles(dt);
    skySprites();
    draw(vis);
    overlay(t);
    return true;
  };
  function draw(vis) {
    gl.viewport(0, 0, cvs.width, cvs.height);
    gl.clearColor(env.hor[0], env.hor[1], env.hor[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    // himmel
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    use(pSky);
    let u = pSky.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uZen, env.zen); gl.uniform3fv(u.uHor, env.hor);
    gl.uniform3fv(u.uSunD, env.sd); gl.uniform3fv(u.uSunC, env.sunSky);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyVB); gl.vertexAttribPointer(pSky.a.aPos, 3, gl.FLOAT, false, 12, 0); gl.drawArrays(gl.TRIANGLES, 0, skyN);
    if (kb.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); drawSpr(kb, texSpr, true, FAR); gl.disable(gl.BLEND); }
    // faste ting
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    litPass(1);
    for (const c of vis) { drawLit(c.sVB, c.sN); drawLit(c.dVB, c.dN); }
    drawLit(skirtVB, skirtN);
    const roofOn = r => boxVis(r.b.x0, r.info ? r.info.H - 0.3 : 0, r.b.y0, r.b.x1 + 1, r.info ? r.info.R + 1.2 : 9, r.b.y1 + 1);
    for (const r of roofs) if (r.a > 0.995 && roofOn(r)) drawLit(r.vb, r.n);
    drawBatch(eb);
    // gjennomsiktig: skygger, ting, vann, glass, takene som tones bort, røyk og lys
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    drawSpr(sb, texSpr, false); drawSpr(ib, texIco, false);
    use(pWat);
    u = pWat.u;
    gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uTime, ts); gl.uniform3fv(u.uCam, eye); gl.uniform2f(u.uFog, fogS, fogE);
    gl.uniform3fv(u.uFogC, env.hor); gl.uniform3fv(u.uSun, env.ld); gl.uniform3fv(u.uSunC, env.spec); gl.uniform1f(u.uLight, env.wl);
    const a = pWat.a;
    const wat = (vb, n) => { if (!n || !vb) return; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(a.aCol, 4, gl.UNSIGNED_BYTE, true, 16, 12); gl.drawArrays(gl.TRIANGLES, 0, n); A.stats.draws++; };
    for (const c of vis) wat(c.wVB, c.wN);
    wat(seaVB, seaN);
    if (gb.n) { litPass(0.3); drawBatch(gb); }
    for (const r of roofs) if (r.a <= 0.995 && r.a > 0.02 && roofOn(r)) { litPass(r.a); drawLit(r.vb, r.n); }
    drawSpr(xb, texSpr, false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    drawSpr(ab, texSpr, true);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  /* ---------- skjermlag: tall, livsstolper, prat og fiskesnøre ---------- */
  const sp1 = [0, 0, 0], sp2 = [0, 0, 0];
  function proj(x, y, z, out) {
    const m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 0.05) return null;
    out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * VW;
    out[1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * VH;
    out[2] = w;
    return out;
  }
  A.project = (x, y, z) => { const o = [0, 0, 0]; return proj(x, y, z, o); };
  function overlay(t) {
    const g = gx;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, VW, VH);
    const f = PR[5] * VH / 2;
    for (const v of OV) {
      if (!proj(v.x, v.gy + v.h, v.z, sp1)) continue;
      if (sp1[0] < -80 || sp1[0] > VW + 80 || sp1[1] < -80 || sp1[1] > VH + 120) continue;
      const u = clamp(f / sp1[2], 22, 84), mid = proj(v.x, v.gy + v.h * 0.5, v.z, sp2) ? sp2[1] : sp1[1];
      drawOver(g, v, t, sp1[0], sp1[1], u, mid);
    }
    const a = P && P.action;
    if (tipOn && mode === 'play' && a && a.x !== undefined && proj(TIP[0], TIP[1], TIP[2], sp1) && proj(a.x + 0.5, WL + 0.04 + Math.sin(t / 250) * 0.02, a.y + 0.5, sp2)) {
      g.beginPath(); g.moveTo(sp1[0], sp1[1]); g.quadraticCurveTo((sp1[0] + sp2[0]) / 2, Math.max(sp1[1], sp2[1]) + 14, sp2[0], sp2[1]);
      g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke();
      circ(g, sp2[0], sp2[1], 3.2, '#ff5fa2');
    }
    screenFx(g, t, true);
  }

  /* ---------- treff-testing ---------- */
  function unproj(px, py, o, d) {
    const nx = px / VW * 2 - 1, ny = 1 - py / VH * 2, m = IVP;
    const at = z => { const w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; };
    const p0 = at(-1), p1 = at(1);
    const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) || 1;
    o[0] = p0[0]; o[1] = p0[1]; o[2] = p0[2];
    d[0] = (p1[0] - p0[0]) / l; d[1] = (p1[1] - p0[1]) / l; d[2] = (p1[2] - p0[2]) / l;
  }
  const hAt = (x, z) => (x >= 0 && z >= 0 && x < MAP_W && z < MAP_H ? Math.max(pickHeight(x, z), WL) : WL);
  function groundT(o, d) {
    let prev = 0, t = 0;
    const lim = fogE + A.dist + 30;
    while (t < lim) {
      const y = o[1] + d[1] * t, h = hAt(o[0] + d[0] * t, o[2] + d[2] * t);
      if (y <= h) {
        let lo = prev, hi = t;
        for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (o[1] + d[1] * mid <= hAt(o[0] + d[0] * mid, o[2] + d[2] * mid)) hi = mid; else lo = mid; }
        return hi;
      }
      prev = t;
      t += clamp((y - h) * 0.6, 0.04, 0.5);
    }
    return -1;
  }
  function rayBox(o, d, lo, hi) {
    let tmin = -1e9, tmax = 1e9;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return -1; continue; }
      let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
      if (a > b) { const s = a; a = b; b = s; }
      if (a > tmin) tmin = a;
      if (b < tmax) tmax = b;
      if (tmin > tmax) return -1;
    }
    return tmax < 0 ? -1 : Math.max(0, tmin);
  }
  function rayCyl(o, d, cx, cz, r, y0, y1) {
    const ox = o[0] - cx, oz = o[2] - cz, a = d[0] * d[0] + d[2] * d[2];
    let ta = -1e9, tb = 1e9;
    if (a < 1e-9) { if (ox * ox + oz * oz > r * r) return -1; }
    else {
      const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
      if (disc < 0) return -1;
      const s = Math.sqrt(disc); ta = (-b - s) / a; tb = (-b + s) / a;
    }
    if (Math.abs(d[1]) > 1e-9) { let ya = (y0 - o[1]) / d[1], yb = (y1 - o[1]) / d[1]; if (ya > yb) { const s = ya; ya = yb; yb = s; } ta = Math.max(ta, ya); tb = Math.min(tb, yb); }
    else if (o[1] < y0 || o[1] > y1) return -1;
    return ta <= tb && tb >= 0 ? Math.max(ta, 0) : -1;
  }
  // samme svar som 2D-versjonen: { kind: obj/npc/mon/tile, x, y, (wx, wy), items } – eller null for himmelen
  A.pick = function (px, py) {
    if (!A.ready()) return null;
    const o = [0, 0, 0], d = [0, 0, 0];
    unproj(px, py, o, d);
    const tg = groundT(o, d);
    if (tg < 0) return null;
    let best = null, bt = tg + 0.02;
    const t = now();
    for (let li = 0; li < 2; li++) for (const e of li ? MONS : NPCL) {
      if (li && e.dead) continue;
      const r = rpos(e, t), sz = li ? e.d.size || 1 : 1, x = r.x + 0.5, z = r.y + 0.5, gy = groundAt(x, z);
      const h = li ? (e.d.draw === 'troll' ? 1.25 : CRE_H[e.d.draw] || 0.9) * sz + 0.15 : 1.15 + (e.d.float ? 0.25 : 0);
      const ht = rayCyl(o, d, x, z, Math.max(0.36, 0.3 * sz), gy - 0.05, gy + h);
      if (ht >= 0 && ht < bt) { bt = ht; best = { kind: li ? 'mon' : 'npc', e }; }
    }
    const ent = best;
    const t0 = d[1] < -1e-4 ? Math.max(0, (maxH - o[1]) / d[1]) : 0, seen = new Set();
    for (let s = t0; s <= tg + 0.05; s += 0.1) {
      const x = Math.floor(o[0] + d[0] * s), z = Math.floor(o[2] + d[2] * s);
      if (!inMap(x, z)) continue;
      const k = z * MAP_W + x;
      if (seen.has(k)) continue;
      seen.add(k);
      const ob = OBJ[k];
      if (!ob) continue;
      let bx = OBJ_BOX[ob.t];
      if (!bx) continue;
      if ((ob.t === 'tree' || ob.t === 'rock') && depleted(ob)) bx = [0.3, 0.32];
      const base = ob.t === 'fish' ? WL - 0.05 : groundAt(x + 0.5, z + 0.5) - 0.05;
      const ht = rayBox(o, d, [x + 0.5 - bx[0], base, z + 0.5 - bx[0]], [x + 0.5 + bx[0], base + bx[1], z + 0.5 + bx[0]]);
      if (ht >= 0 && ht < bt) { bt = ht; best = { kind: 'obj', o: ob, x, y: z }; }
    }
    // en disk eller benk foran en butikkeier skal ikke stjele trykket
    if (ent && best && best.kind === 'obj' && !objOptions(best.o).length) best = ent;
    const gx2 = o[0] + d[0] * tg, gz2 = o[2] + d[2] * tg, tx = Math.floor(gx2), ty = Math.floor(gz2);
    const out = best || { kind: 'tile' };
    if (out.kind === 'obj') { out.wx = tx; out.wy = ty; } else { out.x = tx; out.y = ty; }
    const items = GITEMS.filter(g2 => g2.x === tx && g2.y === ty).reverse();
    if (items.length) out.items = items;
    return out;
  };
  A.debug = () => ({ chunks: chunks.length, built: chunks.filter(c => !c.need).length, verts: chunks.reduce((s, c) => s + c.sN + c.dN, 0), parts: PT.length, scale, adapt, q: A.q, stats: Object.assign({}, A.stats) });
  return A;
})();
