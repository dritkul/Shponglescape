'use strict';
/* Shpongleland – verden: fliser, objekter og plassering */

const MAP_W = 112, MAP_H = 96;
const T = { GRASS: 0, GRASS2: 1, PATH: 2, COBBLE: 3, SAND: 4, WATER: 5, DEEP: 6, WOOD: 7, STONEF: 8, SWAMP: 9, ROCKG: 10, CLIFF: 11, SNOW: 12, BRIDGE: 13, FIELD: 14, FOREST: 15, DIRT: 16 };
// base colours (RGB) and blocking per tile type
const TILE_RGB = [
  [92, 172, 104], [70, 156, 116], [222, 156, 100], [170, 142, 176], [248, 210, 164], [46, 196, 206], [52, 92, 178],
  [176, 104, 72], [152, 132, 168], [44, 92, 92], [140, 122, 156], [98, 76, 120], [238, 230, 252], [184, 112, 72],
  [190, 126, 72], [82, 72, 136], [146, 104, 96],
];
const TILE_BLOCK = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const TILE_CRISP = [0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0];
const IS_WATER = t => t === T.WATER || t === T.DEEP;

// object definitions: block, name, ex (examine)
const OBJ_DEF = {
  tree: { block: 1 }, rock: { block: 1 }, fish: { block: 1, name: 'Fiskeplass', ex: 'Det vaker fisk her.' },
  wall: { block: 1, name: 'Vegg' },
  booth: { block: 1, name: 'Bankskranke', ex: 'Her kan du bruke banken.', opts: ['Bank'] },
  counter: { block: 1, name: 'Disk', ex: 'En disk full av varer.', opts: ['Handel'] },
  furnace: { block: 1, name: 'Smelteovn', ex: 'Glovarm. Her smelter man malm.', opts: ['Smelt'] },
  anvil: { block: 1, name: 'Ambolt', ex: 'Tung og svart. Her smir man.', opts: ['Smi'] },
  range: { block: 1, name: 'Komfyr', ex: 'Mindre fare for å brenne maten her.', opts: ['Lag mat'] },
  fire: { block: 1, name: 'Bål', ex: 'Varmt og knitrende.', opts: ['Lag mat'] },
  campfire: { block: 1, name: 'Leirbål', ex: 'Trollenes leirbål.', opts: ['Lag mat'] },
  altar: { block: 1, name: 'Bevissthetsalter', ex: 'Hjertet i Bevissthetsmuseet. Det summer.', opts: ['Mediter', 'Ofre bein'] },
  sign: { block: 1, name: 'Skilt', ex: 'Et veiskilt.', opts: ['Les'] },
  well: { block: 1, name: 'Ønskebrønn', ex: 'Vannet virvler i spiraler.' },
  lamp: { block: 1, name: 'Lavalampe', ex: 'Klumpene flyter opp og ned i evig ro.' },
  crate: { block: 1, name: 'Kasse', ex: 'En kasse full av varer.' },
  barrel: { block: 1, name: 'Tønne', ex: 'Lukter av regnbuesild.' },
  table: { block: 1, name: 'Bord', ex: 'Et solid bord.' },
  fence: { block: 1, name: 'Gjerde', ex: 'Holder de kosmiske hønene inne.' },
  bush: { block: 1, name: 'Busk', ex: 'En tett busk.' },
  boulder: { block: 1, name: 'Steinblokk', ex: 'En stor stein.' },
  pine: { block: 1, name: 'Krystallfuru', ex: 'Nålene ringer som små bjeller.' },
  deadtree: { block: 1, name: 'Dødt tre', ex: 'Grått og knudrete.' },
  grave: { block: 1, name: 'Gravstein', ex: 'Her hviler et rykte som ble til damp.' },
  tent: { block: 1, name: 'Telt', ex: 'Lukter sopp og troll.' },
  hay: { block: 1, name: 'Høyball', ex: 'Tørt høy.' },
  scarecrow: { block: 1, name: 'Fugleskremsel', ex: 'Det skremmer ikke engang deg.' },
  crop: { block: 0, name: 'Kornåker', ex: 'Gyllent korn.' },
  reed: { block: 0, name: 'Siv', ex: 'Siv som rasler i vinden.' },
  bench: { block: 1, name: 'Benk', ex: 'Folk sitter her og ser på tankene sine.' },
  shroom: { block: 0, name: 'Lysende sopp', ex: 'Sporene glitrer i lufta rundt den.' },
  bigshroom: { block: 1, name: 'Kjempesopp', ex: 'En sopp så stor som et hus. Den puster.' },
};

let TILES = new Uint8Array(MAP_W * MAP_H);
let OBJ = new Array(MAP_W * MAP_H).fill(null);
let WDIST = new Float32Array(MAP_W * MAP_H); // distance from land for water shading
const SPAWN = { x: 40, y: 51 };
const SPAWNS = { npcs: [], mons: [] };
const SIGNS = {};
const BUILDINGS = []; // rektangler for tak og innendørs-sjekk
let WET = new Uint8Array(MAP_W * MAP_H); // broer som står over vann

function rng(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { return vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 9.1, y * 4.3 + 3.7) * 0.1; }

const idx = (x, y) => y * MAP_W + x;
const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
function setT(x, y, t) { if (inMap(x, y)) TILES[idx(x, y)] = t; }
function getT(x, y) { return inMap(x, y) ? TILES[idx(x, y)] : T.CLIFF; }
function getO(x, y) { return inMap(x, y) ? OBJ[idx(x, y)] : null; }
function put(x, y, o) { if (inMap(x, y)) OBJ[idx(x, y)] = o; }
function fillRect(x0, y0, x1, y1, t) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, t); }

function walkable(x, y) {
  if (!inMap(x, y)) return false;
  const i = idx(x, y);
  if (TILE_BLOCK[TILES[i]]) return false;
  const o = OBJ[i];
  return !o || !OBJ_DEF[o.t].block;
}

// call fn(x,y,d) for every tile within r of the polyline (min distance)
function stroke(pts, r, fn) {
  const best = new Map();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(len * 4));
    for (let s = 0; s <= steps; s++) {
      const px = ax + (bx - ax) * s / steps, py = ay + (by - ay) * s / steps;
      for (let y = Math.floor(py - r - 1); y <= Math.ceil(py + r); y++)
        for (let x = Math.floor(px - r - 1); x <= Math.ceil(px + r); x++) {
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
          if (d <= r && inMap(x, y)) { const k = idx(x, y); if (!best.has(k) || best.get(k) > d) best.set(k, d); }
        }
    }
  }
  best.forEach((d, k) => fn(k % MAP_W, (k / MAP_W) | 0, d));
}

function road(pts, w) {
  stroke(pts, w, (x, y) => {
    const t = getT(x, y);
    if (IS_WATER(t)) { setT(x, y, T.BRIDGE); WET[idx(x, y)] = 1; }
    else if (t !== T.BRIDGE && t !== T.COBBLE && t !== T.WOOD && t !== T.STONEF) setT(x, y, T.PATH);
    const o = getO(x, y);
    if (o && o.t !== 'wall' && o.t !== 'fence') put(x, y, null);
  });
}

function building(x0, y0, x1, y1, mat, floor, doors, info = {}) {
  BUILDINGS.push(Object.assign({ x0, y0, x1, y1, mat }, info));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      setT(x, y, floor);
      const edge = x === x0 || x === x1 || y === y0 || y === y1;
      put(x, y, edge ? { t: 'wall', m: mat } : null);
    }
  for (const [dx, dy] of doors) put(dx, dy, null);
}

function fenceRect(x0, y0, x1, y1, gaps) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (x === x0 || x === x1 || y === y0 || y === y1) put(x, y, { t: 'fence' });
  for (const [gx, gy] of gaps) put(gx, gy, null);
}

function nearestFree(x, y, maxR = 8) {
  for (let r = 0; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (walkable(x + dx, y + dy)) return [x + dx, y + dy];
      }
  return [x, y];
}

const NATURAL = new Set([T.GRASS, T.GRASS2, T.FOREST, T.DIRT, T.ROCKG, T.SNOW, T.SWAMP, T.SAND]);
function freeAround(x, y, r) {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const o = getO(x + dx, y + dy), t = getT(x + dx, y + dy);
      if (o && o.t !== 'crop' && o.t !== 'reed') return false;
      if (t === T.PATH || t === T.BRIDGE || t === T.COBBLE || t === T.WOOD || t === T.STONEF) return false;
    }
  return true;
}
function canPlace(x, y, spacing = 1) {
  if (!inMap(x, y)) return false;
  if (!NATURAL.has(getT(x, y)) || getO(x, y)) return false;
  return freeAround(x, y, spacing);
}
function inRect(x, y, r) { return x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3]; }

function placeSpot(k, x, y) {
  for (let r = 0; r <= 7; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const sx = x + dx, sy = y + dy;
        if (!IS_WATER(getT(sx, sy)) || getO(sx, sy)) continue;
        let land = false;
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (walkable(sx + ax, sy + ay)) land = true;
        if (!land) continue;
        let near = false;
        for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const o = getO(sx + xx, sy + yy); if (o && o.t === 'fish') near = true; }
        if (near) continue;
        put(sx, sy, { t: 'fish', k });
        if (getT(sx, sy) === T.DEEP) setT(sx, sy, T.WATER);
        return true;
      }
  return false;
}

function genWorld() {
  TILES = new Uint8Array(MAP_W * MAP_H);
  OBJ = new Array(MAP_W * MAP_H).fill(null);
  SPAWNS.npcs = []; SPAWNS.mons = [];
  BUILDINGS.length = 0; WET = new Uint8Array(MAP_W * MAP_H);
  const R = rng(20261217);

  // 1. base ground
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) setT(x, y, fbm(x * 0.09, y * 0.09) > 0.56 ? T.GRASS2 : T.GRASS);

  // regions
  const NWF = [11, 3, 55, 34], BOAR = [63, 14, 89, 47];
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const n = fbm(x * 0.12 + 40, y * 0.12);
      if ((inRect(x, y, NWF) || inRect(x, y, BOAR)) && n > 0.38) setT(x, y, T.FOREST);
      // mountains NE
      const mx = 86 + (fbm(y * 0.15, 11) - 0.5) * 8, my = 34 + (fbm(x * 0.15, 21) - 0.5) * 8;
      if (x >= mx && y <= my) {
        setT(x, y, (y < 17 + (fbm(x * 0.2, 31) - 0.5) * 8 && x > 90) ? T.SNOW : T.ROCKG);
        if (fbm(x * 0.21 + 7, y * 0.21 + 3) > 0.63) setT(x, y, T.CLIFF);
      }
      // swamp SE
      const sx = 86 + (fbm(y * 0.13, 51) - 0.5) * 8, sy = 68 + (fbm(x * 0.13, 61) - 0.5) * 8;
      if (x >= sx && y >= sy) {
        setT(x, y, T.SWAMP);
        if (fbm(x * 0.25 + 3, y * 0.25 + 8) > 0.66) setT(x, y, T.WATER);
      }
      // mine SE of river
      const mineEdge = (fbm(x * 0.3, y * 0.3 + 70) - 0.5) * 3;
      if (x >= 65 + mineEdge && x <= 86 && y >= 55 + mineEdge && y <= 71) setT(x, y, T.ROCKG);
    }
  // mine walls
  for (let x = 70; x <= 87; x++) for (let y = 53; y <= 55; y++) if (fbm(x * 0.4, y * 0.4) > 0.35 || y === 54) setT(x, y, T.CLIFF);
  for (let y = 53; y <= 70; y++) for (let x = 86; x <= 88; x++) if (fbm(x * 0.4 + 9, y * 0.4) > 0.3 || x === 87) setT(x, y, T.CLIFF);

  // 2. sea on the west coast
  const coast = [];
  for (let y = 0; y < MAP_H; y++) {
    const c = 9 + Math.round((fbm(y * 0.11, 3.3) - 0.5) * 7);
    coast[y] = c;
    for (let x = 0; x < c + 2; x++) setT(x, y, x < c - 3 ? T.DEEP : x < c ? T.WATER : T.SAND);
  }

  // 3. river and lake
  const river = [[57, -2], [58, 10], [56, 22], [58, 34], [59, 44], [59, 52], [60, 60], [62, 68], [66, 76], [69, 82]];
  stroke(river, 1.75, (x, y, d) => setT(x, y, d < 0.55 ? T.DEEP : T.WATER));
  for (let y = 70; y < MAP_H; y++)
    for (let x = 50; x < 92; x++) {
      const nx = (x + 0.5 - 70) / 11, ny = (y + 0.5 - 84) / 6.8;
      const d = Math.sqrt(nx * nx + ny * ny) + (fbm(x * 0.3, y * 0.3) - 0.5) * 0.35;
      if (d < 0.55) setT(x, y, T.DEEP);
      else if (d < 1) setT(x, y, T.WATER);
      else if (d < 1.18 && !IS_WATER(getT(x, y))) setT(x, y, T.SAND);
    }

  // 4. borders
  for (let x = 0; x < MAP_W; x++) {
    const n = Math.round(fbm(x * 0.2, 7) * 3);
    for (let y = 0; y <= n; y++) if (!IS_WATER(getT(x, y)) || x > 12) setT(x, y, IS_WATER(getT(x, y)) ? getT(x, y) : T.CLIFF);
    const s = MAP_H - 2 - Math.round(fbm(x * 0.2, 17) * 3);
    for (let y = s; y < MAP_H; y++) if (x > coast[y] + 1) setT(x, y, T.CLIFF);
  }
  for (let y = 0; y < MAP_H; y++) {
    const e = MAP_W - 2 - Math.round(fbm(y * 0.2, 27) * 3);
    for (let x = e; x < MAP_W; x++) setT(x, y, T.CLIFF);
  }

  // 5. farm fields
  for (let y = 73; y <= 84; y++) for (let x = 14; x <= 31; x++) if (!IS_WATER(getT(x, y))) setT(x, y, T.FIELD);

  // 6. village Lindvik
  fillRect(32, 45, 50, 54, T.COBBLE);
  building(31, 38, 38, 44, 'stone', T.STONEF, [[34, 44], [35, 44]], { roof: '#1f8a7a', id: 'bank' });   // bank
  for (let x = 32; x <= 37; x++) put(x, 41, { t: 'booth' });
  building(42, 38, 49, 44, 'wood', T.WOOD, [[45, 44], [46, 44]], { roof: '#e0a030', id: 'shop' });      // butikk
  for (let x = 43; x <= 48; x++) put(x, 41, { t: 'counter', shop: 'handel' });
  put(43, 39, { t: 'crate' }); put(48, 39, { t: 'barrel' });
  building(37, 28, 44, 34, 'stone', T.STONEF, [[40, 34], [41, 34]], { roof: '#7a3fbf', id: 'museum', dome: 1 }); // museum
  put(40, 30, { t: 'altar' }); put(41, 30, { t: 'altar' });
  put(38, 32, { t: 'bench' }); put(43, 32, { t: 'bench' });
  building(41, 55, 48, 60, 'stone', T.STONEF, [[43, 55], [44, 55], [45, 55], [46, 55]], { roof: '#5a4a72', id: 'smithy', chimney: [42, 57] }); // smie
  put(42, 57, { t: 'furnace' }); put(45, 58, { t: 'anvil' }); put(47, 59, { t: 'barrel' });
  building(31, 55, 38, 60, 'wood', T.WOOD, [[34, 55], [35, 55]], { roof: '#d9573a', id: 'kitchen', chimney: [32, 57] }); // kjøkken
  put(32, 57, { t: 'range' }); put(36, 58, { t: 'table' });
  building(24, 44, 29, 49, 'wood', T.WOOD, [[26, 49]], { roof: '#d13b7a', id: 'house', chimney: [28, 45] }); // hus vest
  put(25, 45, { t: 'table' });
  put(42, 50, { t: 'well' });
  put(33, 46, { t: 'lamp' }); put(49, 46, { t: 'lamp' }); put(33, 53, { t: 'lamp' }); put(49, 53, { t: 'lamp' });

  // 7. farm
  fenceRect(15, 62, 22, 68, [[22, 64]]);
  building(24, 64, 32, 70, 'wood', T.WOOD, [[28, 64]], { roof: '#b8402a', id: 'barn' });
  put(25, 69, { t: 'hay' }); put(31, 69, { t: 'crate' });
  put(34, 66, { t: 'hay' }); put(34, 68, { t: 'hay' }); put(22, 79, { t: 'scarecrow' });
  for (let y = 74; y <= 83; y += 2) for (let x = 15; x <= 30; x++) if (getT(x, y) === T.FIELD && !getO(x, y) && R() < 0.85) put(x, y, { t: 'crop' });

  // 8. roads
  road([[49, 50], [66, 50]], 1.0);
  road([[66, 50], [68, 41], [75, 34], [82, 32]], 0.8);
  road([[82, 32], [89, 26], [95, 21], [99, 15], [101, 10]], 0.8);
  road([[66, 50], [67, 56], [71, 60]], 0.8);
  road([[80, 69], [86, 73], [92, 81]], 0.8);
  road([[40, 45], [40, 35]], 1.0);
  road([[40, 37], [34, 36], [31, 29], [28, 19], [25, 10]], 0.8);
  road([[33, 50], [24, 52], [15, 56], [coast[57] + 1, 58]], 0.8);
  road([[39.5, 55], [39.5, 62], [30, 62], [28, 63]], 0.9);
  road([[39, 62], [48, 68], [58, 75]], 0.7);
  road([[66, 50], [61, 50]], 1.0);
  // bridge rails: make sure the bridge spans the river fully
  for (let x = 55; x <= 63; x++) for (let y = 49; y <= 51; y++) if (getT(x, y) === T.WATER || getT(x, y) === T.DEEP) { setT(x, y, T.BRIDGE); WET[idx(x, y)] = 1; }

  // 9. pier
  const pc = coast[58];
  for (let x = 2; x <= pc + 1; x++) for (const y of [58, 59]) { if (IS_WATER(getT(x, y))) WET[idx(x, y)] = 1; setT(x, y, T.BRIDGE); }
  put(pc + 2, 56, { t: 'barrel' }); put(pc + 3, 56, { t: 'crate' });

  // 10. troll camp
  for (let y = 26; y <= 36; y++) for (let x = 78; x <= 88; x++) if (Math.hypot(x - 83, y - 31) < 5.5) { setT(x, y, T.DIRT); put(x, y, null); }
  put(83, 31, { t: 'campfire' }); put(80, 28, { t: 'tent' }); put(86, 28, { t: 'tent' }); put(80, 34, { t: 'tent' });

  // 11. jotun plateau
  for (let y = 3; y <= 14; y++) for (let x = 95; x <= 108; x++) if (Math.hypot(x - 101, y - 8) < 5 && getT(x, y) !== T.CLIFF) setT(x, y, T.SNOW);
  for (let y = 3; y <= 14; y++) for (let x = 95; x <= 108; x++) if (Math.hypot(x - 101, y - 8) < 4.2) { setT(x, y, T.SNOW); put(x, y, null); }

  // 12. graveyard
  for (let y = 76; y <= 87; y++) for (let x = 92; x <= 105; x++) { setT(x, y, T.DIRT); put(x, y, null); }
  fenceRect(92, 76, 105, 87, [[92, 81], [92, 82], [98, 76]]);
  for (let y = 78; y <= 85; y += 2) for (let x = 94; x <= 103; x += 3) if (R() < 0.8) put(x, y, { t: 'grave' });
  road([[98, 76], [98, 72], [95, 69]], 0.5);

  // 13. rocks in the mine
  const rocks = [
    ['kobber', [[68, 60], [69, 62], [67, 64], [70, 65], [71, 61]]],
    ['tinn', [[73, 59], [74, 62], [72, 64], [75, 65], [73, 67]]],
    ['jern', [[77, 60], [78, 63], [76, 66], [79, 67]]],
    ['kull', [[81, 62], [82, 65], [80, 69], [83, 68]]],
    ['gull', [[84, 64], [84, 70]]],
  ];
  for (const [k, list] of rocks) for (const [x, y] of list) { setT(x, y, T.ROCKG); put(x, y, { t: 'rock', k }); }

  // 14. trees
  for (let y = 2; y < MAP_H - 2; y++)
    for (let x = 2; x < MAP_W - 2; x++) {
      const t = getT(x, y);
      if (!NATURAL.has(t) || t === T.SAND) continue;
      // willows along the river banks
      let nearRiver = false;
      if (y < 48 && x > 50 && x < 66) for (let dx = -2; dx <= 2; dx++) if (IS_WATER(getT(x + dx, y))) nearRiver = true;
      if (nearRiver) { if (R() < 0.22 && canPlace(x, y, 1)) put(x, y, { t: 'tree', k: 'selje' }); continue; }
      if (inRect(x, y, [29, 35, 52, 63])) continue; // village
      if (inRect(x, y, [12, 60, 36, 86])) continue; // farm
      let dens = 0.018, kind = 'tre';
      if (inRect(x, y, NWF)) {
        dens = t === T.FOREST ? 0.2 : 0.1;
        if (y < 11 && x >= 16 && x <= 34) { kind = 'barlind'; dens = 0.12; }
        else if (y < 23) kind = R() < 0.55 ? 'eik' : 'tre';
        else kind = R() < 0.18 ? 'eik' : 'tre';
      } else if (inRect(x, y, BOAR)) {
        dens = t === T.FOREST ? 0.16 : 0.08; kind = R() < 0.3 ? 'eik' : 'tre';
        if (Math.hypot(x - 83, y - 31) < 7) dens = 0;
      } else if (t === T.ROCKG || t === T.SNOW) {
        if (!inRect(x, y, [63, 52, 90, 73]) && R() < 0.05 && canPlace(x, y, 1)) put(x, y, { t: R() < 0.6 ? 'pine' : 'boulder', snow: t === T.SNOW });
        continue;
      } else if (t === T.SWAMP) {
        if (inRect(x, y, [91, 75, 106, 88])) continue;
        const r = R();
        if (r < 0.05 && canPlace(x, y, 1)) put(x, y, { t: 'deadtree' });
        else if (r < 0.14 && !getO(x, y)) put(x, y, { t: 'reed' });
        continue;
      } else if (t === T.DIRT) continue;
      if (R() < dens && canPlace(x, y, 1)) put(x, y, { t: 'tree', k: kind });
      else if (R() < 0.012 && canPlace(x, y, 1) && !inRect(x, y, [60, 53, 90, 72])) put(x, y, { t: 'bush' });
    }
  // glowing mushrooms in Sporeskogen and the fractal woods
  for (let y = 3; y < 48; y++) for (let x = 11; x < 90; x++) {
    if (getT(x, y) !== T.FOREST || getO(x, y)) continue;
    const r = R();
    if (r < 0.025 && canPlace(x, y, 1)) put(x, y, { t: 'bigshroom', h: R() });
    else if (r < 0.11 && freeAround(x, y, 0)) put(x, y, { t: 'shroom', h: R() });
  }
  // guarantee a handful of trees near the village for beginners
  for (const [x, y] of [[29, 34], [26, 36], [24, 39], [21, 41], [27, 31], [52, 41], [53, 45], [51, 58]])
    if (canPlace(x, y, 0)) put(x, y, { t: 'tree', k: 'tre' });
  // reeds at lake shore
  for (let y = 72; y < 92; y++) for (let x = 54; x < 86; x++) if (getT(x, y) === T.SAND && !getO(x, y) && R() < 0.12) put(x, y, { t: 'reed' });

  // 15. fishing spots
  for (const [x, y] of [[7, 34], [7, 42], [8, 48]]) placeSpot('garn', x, y);
  placeSpot('garn', 4, 57); placeSpot('garn', 7, 57); placeSpot('agn', 4, 60); placeSpot('agn', 7, 60);
  for (const [x, y] of [[57, 15], [56, 24], [58, 31], [59, 40], [60, 58]]) placeSpot('flue', x, y);
  placeSpot('agn', 64, 78); placeSpot('agn', 74, 77);

  // 16. signs
  put(51, 48, { t: 'sign', id: 'ost' });
  SIGNS.ost = 'Øst: Fløytefruktelva, Molekylgruvene og Fraktalskogen. Nordøst: Stjernefjellet. Sørøst: Myra bak lukkede øyelokk.';
  put(42, 36, { t: 'sign', id: 'nord' });
  SIGNS.nord = 'Nord: Bevissthetsmuseet og Sporeskogen. Evighetstrærne vokser i Botaniske dimensjoner helt i nord.';
  put(31, 51, { t: 'sign', id: 'vest' });
  SIGNS.vest = 'Vest: Brygga ved Havet av salig bevissthet. Sør: Molekylsmia, kjøkkenet og Dorset-gården.';

  // 17. people and monsters
  const N = (id, x, y, r = 0) => SPAWNS.npcs.push({ id, x, y, r });
  N('eldrid', 38, 50, 1); N('sigrun', 34, 40, 1); N('torvald', 45, 40, 1); N('haldor', 46, 57, 1);
  N('kari', 31, 63, 2); N('ola', pc + 2, 59, 1); N('floyte', 55, 54, 1); N('dagny', 95, 71, 1); N('vera', 39, 32, 1); N('borger', 44, 48, 4); N('borger2', 36, 52, 4);
  const M = (k, cx, cy, n, r) => { for (let i = 0; i < n; i++) SPAWNS.mons.push({ k, x: cx + Math.round((R() - 0.5) * r * 1.6), y: cy + Math.round((R() - 0.5) * r * 1.6), r }); };
  M('rotte', 28, 67, 5, 2); M('hone', 18, 65, 6, 2); M('villsvin', 71, 41, 6, 5); M('skogtroll', 83, 31, 5, 3);
  M('varg', 96, 22, 6, 4); M('draug', 98, 81, 6, 3); M('jotun', 101, 8, 1, 2);
  for (const s of SPAWNS.npcs.concat(SPAWNS.mons)) { const [fx, fy] = nearestFree(s.x, s.y); s.x = fx; s.y = fy; }

  // 18. water distance field (for shading)
  WDIST = new Float32Array(MAP_W * MAP_H);
  const q = [];
  for (let i = 0; i < MAP_W * MAP_H; i++) { if (IS_WATER(TILES[i])) WDIST[i] = 99; else { WDIST[i] = 0; q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % MAP_W, cy = (c / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (!inMap(nx, ny)) continue;
      const n = idx(nx, ny);
      if (WDIST[n] > WDIST[c] + 1) { WDIST[n] = WDIST[c] + 1; q.push(n); }
    }
  }
}
