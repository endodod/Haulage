'use strict';
// ---------- noise ----------
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makeNoise(seed) {
  const r = rng(seed), P = new Float32Array(65536);
  for (let i = 0; i < P.length; i++) P[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    const a = P[y0 | x0], b = P[y0 | x1], c = P[y1 | x0], d = P[y1 | x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(nz, x, y, o) { let a = .5, f = 1, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * nz(x * f, y * f); n += a; a *= .5; f *= 2.03; } return s / n; }
const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function sdRR(px, py, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
  const qx = Math.abs(px - cx) - hx, qy = Math.abs(py - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

// ---------- world ----------
const W = { ter: null, dep: null, town: null, reg: null, trees: [], nob: null, river: null, gorge: null };
function distPoly(px, py, pts) {
  let d = 1e9;
  for (let k = 0; k < pts.length - 1; k++) d = Math.min(d, distSeg(px, py, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]));
  return d;
}
// signed distance to a region's own shapes (negative inside); `nn` adds the coast noise
function regionSd(R, fx, fy) {
  let d = 1e9;
  if (R.rr) for (const [x0, y0, x1, y1, r] of R.rr) d = Math.min(d, sdRR(fx, fy, x0, y0, x1, y1, r));
  if (R.el) for (const [cx, cy, rx, ry] of R.el) d = Math.min(d, (Math.hypot((fx - cx) / rx, (fy - cy) / ry) - 1) * Math.min(rx, ry));
  return d;
}
const REGION_DEF = {};

// ---------- point 141: seeded maps ----------
// WSEED 0 is the hand-made campaign map. Any other seed keeps the same regions, ridges, cliffs and sea
// channels (so every barrier and link still works), but gives new coasts, hills, rivers, lakes, and
// moves every town and deposit to a random spot in its own region. The same seed always gives the same map.
let WSEED = 0;
const MAP0 = JSON.parse(JSON.stringify({ rivers: MAP.rivers, lakes: MAP.lakes, deposits: MAP.deposits, hill: MAP.regions.map(R => R.hill) }));
const TOWNS0 = TOWNS.map(T => [T.x, T.y]);
// a seed from what the player typed: a number stays that number, words are hashed
function seedOf(v) {
  v = String(v == null ? '' : v).trim(); if (!v) return 0;
  if (/^\d{1,9}$/.test(v)) return +v;
  let h = 2166136261; for (const c of v) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 999999999 + 1;
}
const randomSeed = () => 1 + Math.floor(Math.random() * 999999);
// the seed of the saved game, so the right map is made before it loads
function savedSeed() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return d && d.seed | 0 || 0; } catch (e) { return 0; } }
function seedMap(seed) {
  WSEED = seed | 0;
  MAP.rivers = JSON.parse(JSON.stringify(MAP0.rivers)); MAP.lakes = JSON.parse(JSON.stringify(MAP0.lakes)); MAP.deposits = JSON.parse(JSON.stringify(MAP0.deposits));
  MAP.regions.forEach((R, k) => { R.hill = MAP0.hill[k]; });
  TOWNS0.forEach(([x, y], k) => { TOWNS[k].x = x; TOWNS[k].y = y; });
  if (!WSEED) return;
  const r = rng(WSEED * 7919 + 13), j = a => (r() - .5) * 2 * a;
  // rivers that are region borders (nob) stay; the others wander. Lakes on a border stay too.
  for (const R of MAP.rivers) if (!R.nob) R.pts = R.pts.map(([x, y], k) => k === 0 ? [x, y] : [x + j(6), y + j(3)]);
  MAP.lakes = MAP.lakes.map(L => L[3] ? L : [L[0] + j(8), L[1] + j(8), Math.max(2, L[2] + j(1.5)), 0]);
  MAP.regions.forEach(R => { R.hill = clamp(R.hill + j(.05), .48, .74); });
}
// a random spot in region `reg` where test(i) holds, at least `gap` tiles from every point in `away`
function seedSpot(r, reg, test, away, gap) {
  const R = REGION_DEF[reg], box = R.rr ? R.rr[0] : [R.el[0][0] - R.el[0][2], R.el[0][1] - R.el[0][3], R.el[0][0] + R.el[0][2], R.el[0][1] + R.el[0][3]];
  for (let k = 0; k < 400; k++) {
    const x = Math.floor(box[0] + r() * (box[2] - box[0])), y = Math.floor(box[1] + r() * (box[3] - box[1]));
    if (x < 6 || y < 6 || x >= MW - 8 || y >= MH - 8) continue;
    const g = k < 300 ? gap : gap * .6;
    if (away.some(([ax, ay]) => Math.hypot(ax - x, ay - y) < g)) continue;
    if (test(x, y)) return [x, y];
  }
  return null;
}
function genWorld() {
  const sd = WSEED * 101;
  const N1 = makeNoise(11 + sd), N2 = makeNoise(23 + sd), N3 = makeNoise(37 + sd);
  const N = MW * MH;
  const ter = new Uint8Array(N), dep = new Uint8Array(N), town = new Int8Array(N).fill(-1), reg = new Uint8Array(N);
  const river = new Uint8Array(N), nob = new Uint8Array(N), gorge = new Uint8Array(N), WX = new Float32Array(N), WY = new Float32Array(N);
  for (const R of MAP.regions) REGION_DEF[R.id] = R;
  const N5 = makeNoise(91 + sd), N6 = makeNoise(57 + sd);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    // Shapes and barriers are laid out in a gently warped space, so straight lines in MAP
    // come out as wavy borders, and each barrier still sits exactly on its border.
    const x0 = x + .5, y0 = y + .5, i = idx(x, y);
    const fx = x0 + (fbm(N5, x0 * .022, y0 * .022, 3) - .5) * 2 * MAP.warp, fy = y0 + (fbm(N5, x0 * .022 + 50, y0 * .022 + 50, 3) - .5) * 2 * MAP.warp;
    WX[i] = fx; WY[i] = fy;
    const nn = fbm(N1, x0 * .09, y0 * .09, 4) - .5, coast = (fbm(N6, x0 * .04, y0 * .04, 3) - .5) * MAP.coast;
    // land and region
    let best = 1e9, r = 0, land = false, inside = 0;
    for (const R of MAP.regions) {
      const d = regionSd(R, fx, fy);
      if (R.isle ? d + nn * 1.2 < 0 : d + nn * R.n + coast < 0) land = true;
      if (d < -1) inside++;
      if (d < best) { best = d; r = R.id; }
    }
    if (inside > 1) land = true; // where two regions overlap is a border inland, never sea
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) land = false;
    let t = land ? LAND : WATER;
    if (land) {
      const R = REGION_DEF[r];
      if (fbm(N2, fx * .15 + (R.isle ? 0 : r * 9), fy * .15, 3) > R.hill) t = HILL;
      for (const G of MAP.ridges) {
        const d = distPoly(fx - G.wob * Math.sin(fy * .2) - nn * 1.2, fy, G.pts);
        if (d < G.w) t = MTN; else if (d < G.hw && t === LAND) t = HILL;
      }
      for (const C of MAP.cliffs) {
        const d = distPoly(fx, fy - .7 * Math.sin(fx * .13) - .5 * Math.sin(fx * .31 + 1), C.pts);
        if (d < C.w) t = CLIFF;
      }
      for (const R of MAP.rivers) if (distPoly(fx, fy, R.pts) < R.w + nn * .6) { t = WATER; river[i] = 1; if (R.nob) nob[i] = 1; }
      for (const [cx, cy, rr, nb] of MAP.lakes) if (Math.hypot(fx - cx, fy - cy) < rr + nn * 2.5) { t = WATER; river[i] = 1; if (nb) nob[i] = 1; }
      for (const G of MAP.gorges) {
        const d = distPoly(fx, fy, G.pts) + nn * .6;
        if (d < G.w) { t = WATER; nob[i] = 1; gorge[i] = 1; } else if (d < G.cw) { t = CLIFF; gorge[i] = 1; }
      }
    }
    for (const Z of MAP.channels) if (distPoly(fx, fy, Z.pts) < Z.w + nn) { t = WATER; nob[i] = 1; }
    if (t === WATER) { r = 0; for (const Z of MAP.nob) if (distPoly(fx, fy, Z.pts) < Z.w) nob[i] = 1; }
    ter[i] = t; reg[i] = r;
  }
  if (WSEED) seedPlace(ter, reg);
  // towns: clear ground
  TOWNS.forEach((T, ti) => {
    for (let y = T.y - 6; y <= T.y + 7; y++) for (let x = T.x - 6; x <= T.x + 7; x++) {
      if (!inb(x, y)) continue;
      const d = Math.hypot(x + .5 - (T.x + 1), y + .5 - (T.y + 1));
      const i = idx(x, y);
      if (d < 3.2 || (d < 5 && ter[i] !== WATER && ter[i] !== CLIFF && ter[i] !== MTN)) { ter[i] = LAND; town[i] = ti; reg[i] = T.reg; river[i] = 0; nob[i] = 0; }
    }
  });
  // deposits are placed in the same warped space as the shapes, so a shoal stays in its lake
  const blob = (cx, cy, r, t, water) => {
    const m = r + 3 + MAP.warp;
    for (let y = Math.floor(cy - m); y <= cy + m; y++) for (let x = Math.floor(cx - m); x <= cx + m; x++) {
      if (!inb(x, y)) continue;
      const i = idx(x, y), d = Math.hypot(WX[i] - cx, WY[i] - cy) + (fbm(N3, x * .35, y * .35, 2) - .5) * 2.4;
      if (d > r || town[i] >= 0) continue;
      const tt = ter[i];
      if (water ? tt !== WATER : (tt === WATER || tt === MTN || tt === CLIFF)) continue;
      if (t === 6 || t === 7 || t === 14 || t === 16) ter[i] = HILL;
      dep[i] = t;
    }
  };
  // point 106: shoals are 1.6 tiles wider, so every one has shore spots that touch the 3 shoal tiles a fishery needs
  for (const [x, y, r, t, wet] of MAP.deposits) blob(x, y, t === 5 ? r + 1.6 : r, t, wet);
  W.ter = ter; W.dep = dep; W.town = town; W.reg = reg; W.nob = nob; W.river = river; W.gorge = gorge;
  // trees (visual)
  const trees = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y), h = hash2(x, y), t = ter[i];
    if (t === WATER || t === MTN || t === CLIFF || town[i] >= 0) continue;
    const R = REGION_DEF[reg[i]] || {};
    let n = 0;
    if (dep[i] === 3) n = 3;
    else if (dep[i] === 0 && h < (t === HILL ? .16 : R.snow ? .08 : .045)) n = 1 + (h < .02 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = hash2(x * 7 + k, y * 13 - k), b = hash2(x * 3 - k, y * 5 + k * 9);
      trees.push({ i, x: (x + .2 + a * .6) * TS, y: (y + .2 + b * .6) * TS, r: 7 + hash2(x + k, y) * 4, s: hash2(y + k, x), pine: hash2(x, y + 3) < (R.pine || 0), snowy: !!R.snow });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  W.trees = trees;
}

// seeded maps: towns to firm open ground in their region, deposits near but not on them
function seedPlace(ter, reg) {
  const r = rng(WSEED * 31 + 7), dry = i => ter[i] === LAND || ter[i] === HILL;
  const placed = [];
  for (const T of TOWNS.slice(0, BASE_TOWNS_W)) {
    const p = seedSpot(r, T.reg, (x, y) => {
      let n = 0, m = 0; for (let yy = y - 5; yy <= y + 7; yy++) for (let xx = x - 5; xx <= x + 7; xx++) { m++; const i = idx(xx, yy); if (dry(i) && reg[i] === T.reg) n++; }
      return n / m > .9;
    }, placed, 26);
    if (p) { T.x = p[0]; T.y = p[1]; }
    placed.push([T.x + 1, T.y + 1]);
  }
  const towns = TOWNS.slice(0, BASE_TOWNS_W).map(T => [T.x + 1, T.y + 1]), deps = [];
  MAP.deposits = MAP.deposits.map(D => {
    const [ox, oy, rad, t, wet] = D;
    let best = 1e9, rg = 0; for (const R of MAP.regions) { const d = regionSd(R, ox, oy); if (d < best) { best = d; rg = R.id; } }
    const near = (x, y, f) => { for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (inb(xx, yy) && f(idx(xx, yy))) return true; return false; };
    const p = seedSpot(r, rg, wet
      ? (x, y) => ter[idx(x, y)] === WATER && near(x, y, i => dry(i) && reg[i] === rg)
      : (x, y) => dry(idx(x, y)) && reg[idx(x, y)] === rg && !near(x, y, i => ter[i] === WATER), towns.concat(deps).map((q, k) => q), 0);
    const ok = p && !towns.some(([a, b]) => Math.hypot(a - p[0], b - p[1]) < rad + 9) && !deps.some(([a, b]) => Math.hypot(a - p[0], b - p[1]) < rad + 4);
    let q = ok ? p : null;
    for (let k = 0; !q && k < 30; k++) { const c = seedSpot(r, rg, wet ? (x, y) => ter[idx(x, y)] === WATER && near(x, y, i => dry(i) && reg[i] === rg) : (x, y) => dry(idx(x, y)) && reg[idx(x, y)] === rg, [], 0); if (c && !towns.some(([a, b]) => Math.hypot(a - c[0], b - c[1]) < rad + 9) && !deps.some(([a, b]) => Math.hypot(a - c[0], b - c[1]) < rad + 4)) q = c; }
    q = q || [ox, oy];
    deps.push(q);
    return [q[0] + .5, q[1] + .5, rad, t, wet];
  });
}
const BASE_TOWNS_W = TOWNS.length;

// ---------- terrain rendering ----------
// The terrain is painted at PXT px per tile into chunks of CHUNK x CHUNK tiles, lazily, as they
// come into view (a 240 x 160 map would be a 15-megapixel canvas in one piece). Until a chunk is
// painted, a 1-px-per-tile version of the same shading stands in for it.
const PXT = 20, CHUNK = 40;
function makeTerrain() {
  const N = MW * MH, landV = new Float32Array(N), hillV = new Float32Array(N), mtnV = new Float32Array(N), clV = new Float32Array(N), upV = new Float32Array(N);
  const depV = []; for (let t = 0; t <= 24; t++) depV.push(new Float32Array(N));
  for (let i = 0; i < N; i++) {
    const t = W.ter[i];
    landV[i] = t === WATER ? 0 : 1; hillV[i] = t === HILL || t === MTN ? 1 : 0; mtnV[i] = t === MTN ? 1 : 0; clV[i] = t === CLIFF ? 1 : 0;
    if (W.dep[i]) depV[W.dep[i]][i] = 1;
  }
  // upland tint: snowy regions, spread a tile onto the shore so the coast stays light
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    let up = 0;
    for (let oy = -1; oy <= 1 && !up; oy++) for (let ox = -1; ox <= 1; ox++) { const xx = x + ox, yy = y + oy; if (inb(xx, yy) && (REGION_DEF[W.reg[idx(xx, yy)]] || {}).snow) { up = 1; break; } }
    upV[idx(x, y)] = up && (W.ter[idx(x, y)] === WATER ? 0 : 1);
  }
  const S = (arr, u, v) => {
    u -= .5; v -= .5;
    let x0 = Math.floor(u), y0 = Math.floor(v); let fx = u - x0, fy = v - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x1 = clamp(x0 + 1, 0, MW - 1), y1 = clamp(y0 + 1, 0, MH - 1); x0 = clamp(x0, 0, MW - 1); y0 = clamp(y0, 0, MH - 1);
    const a = arr[y0 * MW + x0], b = arr[y0 * MW + x1], cc = arr[y1 * MW + x0], d = arr[y1 * MW + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy;
  };
  const N3 = makeNoise(51), N4 = makeNoise(77), N5 = makeNoise(203);
  // 118.1: how wooded each tile is, so the ground under forests can be darker and cooler
  const treeV = new Float32Array(N);
  for (const tr of W.trees || []) if (tr.i >= 0 && tr.i < N) treeV[tr.i] = Math.min(1, treeV[tr.i] + .5);
  // per tile: how much of the richer green (mwV), the golden grass (mgV) and the forest floor (treeV) to mix in;
  // one shared bilinear lookup per pixel (S3) keeps painting cheap
  const mwV = new Float32Array(N), mgV = new Float32Array(N);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; mwV[i] = smooth(.32, .68, N5((x + .5) * .09, (y + .5) * .09)) * .55; mgV[i] = smooth(.56, .74, N5((x + .5) * .17 + 70, (y + .5) * .17 + 70)) * .45; treeV[i] = treeV[i] > .05 ? smooth(.05, .8, treeV[i]) * .5 : 0; }
  const M3 = [0, 0, 0];
  const S3 = (u, v) => {
    u -= .5; v -= .5;
    let x0 = Math.floor(u), y0 = Math.floor(v); let fx = u - x0, fy = v - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x1 = clamp(x0 + 1, 0, MW - 1), y1 = clamp(y0 + 1, 0, MH - 1); x0 = clamp(x0, 0, MW - 1); y0 = clamp(y0, 0, MH - 1);
    const a = y0 * MW + x0, b = y0 * MW + x1, c = y1 * MW + x0, d = y1 * MW + x1, wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
    M3[0] = mwV[a] * wa + mwV[b] * wb + mwV[c] * wc + mwV[d] * wd;
    M3[1] = mgV[a] * wa + mgV[b] * wb + mgV[c] * wc + mgV[d] * wd;
    M3[2] = treeV[a] * wa + treeV[b] * wb + treeV[c] * wc + treeV[d] * wd;
    return M3;
  };
  const OUT = [0, 0, 0];
  // colour of terrain pixel (px, py), in PXT units
  function shadePx(px, py) {
    const v = (py + .5) / PXT, u = (px + .5) / PXT;
    const wn = N3(u * .8, v * .8) - .5, wn2 = N3(u * .8 + 40, v * .8 + 40) - .5;
    const uu = u + wn * .6, vv = v + wn2 * .6;
    const L = S(landV, uu, vv);
    const tx = clamp(Math.floor(u), 0, MW - 1), ty = clamp(Math.floor(v), 0, MH - 1);
    let dt = 0;
    for (let oy = -1; oy <= 1 && !dt; oy++) for (let ox = -1; ox <= 1; ox++) {
      const xx = tx + ox, yy = ty + oy; if (!inb(xx, yy)) continue;
      const d0 = W.dep[idx(xx, yy)]; if (d0) { dt = d0; break; }
    }
    const F = dt ? S(depV[dt], u + wn * .35, v + wn2 * .35) : 0;
    let r, gg, b;
    if (L < .5) {
      const dp = smooth(0, .5, L);
      r = lerp(112, 160, dp); gg = lerp(190, 219, dp); b = lerp(214, 230, dp);
      if (dt === 5 && F > .45) {
        const k = smooth(.45, .6, F);
        r = lerp(r, 92, k); gg = lerp(gg, 170, k); b = lerp(b, 200, k);
        const rip = Math.sin(px * .5 + Math.sin(py * .22) * 2) * Math.sin(py * .55);
        if (rip > .82) { r += 40; gg += 30; b += 25; }
        // 45.A5: small fish shadows in the shoal
        const fx = Math.floor(px / 9), fy = Math.floor(py / 9);
        if (hash2(fx + 31, fy + 7) < .16) { const dx = px - fx * 9 - 4.5, dy = py - fy * 9 - 4.5; if (dx * dx / 10 + dy * dy / 2.2 < 1) { r -= 28; gg -= 22; b -= 16; } }
      }
      const fo = smooth(.43, .5, L);
      r = lerp(r, 232, fo * .85); gg = lerp(gg, 246, fo * .85); b = lerp(b, 244, fo * .85);
    } else {
      const gn = fbm(N4, u * .35, v * .35, 2);
      r = lerp(190, 214, gn); gg = lerp(219, 234, gn); b = lerp(144, 168, gn);
      // 118.1: slow meadow patches, richer green in some, warm golden grass in others, a cooler floor under forests
      const [mw, mg, fk] = S3(u, v);
      r = lerp(r, 168, mw); gg = lerp(gg, 212, mw); b = lerp(b, 118, mw);
      r = lerp(r, 226, mg); gg = lerp(gg, 226, mg); b = lerp(b, 142, mg);
      if (fk > .001) { r = lerp(r, 140, fk); gg = lerp(gg, 186, fk); b = lerp(b, 112, fk); }
      const U = S(upV, u, v);
      if (U > .01) { r = lerp(r, 214 + gn * 14, U); gg = lerp(gg, 228 + gn * 10, U); b = lerp(b, 206 + gn * 12, U); if (U > .5 && hash2(px >> 1, py >> 1) < .03) { r = 250; gg = 252; b = 252; } }
      const H = S(hillV, uu, vv), hv = smooth(.45, .6, H) * .55;
      r = lerp(r, 176, hv); gg = lerp(gg, 208, hv); b = lerp(b, 134 + U * 50, hv);
      // 45.A7: hill slopes lit from the north-west, shaded on the far side, so height reads at a glance
      if (H > .3 && H < .98) { const hs = clamp((S(hillV, uu - .5, vv - .5) - S(hillV, uu + .5, vv + .5)) * 1.2, -1, 1), m = 1 + hs * .035 * smooth(.3, .6, H); r *= m; gg *= m; b *= m; }
      if (Math.abs(H - .52) < .018) { r *= .97; gg *= .975; b *= .965; }
      const M = S(mtnV, uu, vv);
      if (M > .35) {
        const k = smooth(.35, .55, M);
        const sh = (S(mtnV, uu - .25, vv - .25) - S(mtnV, uu + .25, vv + .25));
        const base = 186 + sh * 30;
        r = lerp(r, base + 6, k); gg = lerp(gg, base - 4, k); b = lerp(b, base - 16, k);
      }
      const C = S(clV, u + wn * .25, v);
      if (C > .3) {
        const k = smooth(.3, .5, C), fv = (v % 1);
        const stripe = Math.sin(px * .55 + Math.sin(py * .3) * 1.5) * .5 + .5;
        const shadeC = .78 + .22 * (1 - smooth(.3, .9, C)) + stripe * .08;
        r = lerp(r, 178 * shadeC, k); gg = lerp(gg, 160 * shadeC, k); b = lerp(b, 146 * shadeC, k);
        void fv;
      }
      if (dt && dt !== 5 && F > .5) {
        const k = smooth(.5, .58, F), h = hash2(px >> 1, py >> 1);
        let cr, cg, cb;
        if (dt === 1) { const s = Math.sin((px + py) * .6) > 0; cr = s ? 236 : 245; cg = s ? 199 : 216; cb = s ? 92 : 128; }
        else if (dt === 2) { cr = 216; cg = 158; cb = 112; if (h < .1) { cr = 192; cg = 128; cb = 88; } if (Math.abs(Math.sin(px * .31 + Math.sin(py * .17) * 2.2) * Math.sin(py * .29 + Math.sin(px * .13) * 2)) < .05) { cr = 176; cg = 112; cb = 76; } }
        else if (dt === 3) { cr = 158; cg = 196; cb = 118; }
        else if (dt === 4) { cr = 210; cg = 234; cb = 160; if (h < .025) { cr = 255; cg = 250; cb = 240; } else if (h < .04) { cr = 245; cg = 170; cb = 196; } }
        else if (dt === 6) { const row = (py % 8) < 3, dot = (px % 6) < 3; cr = 192; cg = 208; cb = 130; if (row && dot) { cr = 150; cg = 104; cb = 176; } }
        else if (dt === 7) { cr = 168; cg = 150; cb = 150; if (h < .12) { cr = 132; cg = 96; cb = 90; } else if (h < .2) { cr = 196; cg = 184; cb = 180; } }
        else if (dt === 8) { cr = 120; cg = 116; cb = 112; if (h < .2) { cr = 70; cg = 66; cb = 66; } }
        else if (dt === 11) { const pan = ((px >> 3) + (py >> 3)) % 2 === 0, edge = (px % 8) < 1 || (py % 8) < 1; cr = pan ? 238 : 228; cg = pan ? 242 : 236; cb = pan ? 246 : 240; if (edge) { cr = 200; cg = 196; cb = 186; } }
        else if (dt === 9) { const s = Math.sin(px * .25 + Math.sin(py * .15) * 3) > .6; cr = s ? 232 : 244; cg = s ? 210 : 226; cb = s ? 160 : 182; }
        else if (dt === 12) { const tree = ((px >> 3) + (py >> 3)) % 2 === 0 && (px % 8) > 1 && (py % 8) > 1; cr = tree ? 112 : 186; cg = tree ? 168 : 214; cb = tree ? 84 : 140; if (tree && h < .18) { cr = 222; cg = 80; cb = 64; } }
        else if (dt === 13) { cr = 214; cg = 238; cb = 246; if (h < .1) { cr = 246; cg = 252; cb = 255; } else if (h < .16) { cr = 170; cg = 210; cb = 228; } }
        else if (dt === 14) { cr = 176; cg = 170; cb = 160; if (h < .15) { cr = 140; cg = 134; cb = 126; } else if (h < .25) { cr = 206; cg = 202; cb = 194; } }
        else if (dt === 15) { cr = 200; cg = 222; cb = 150; if (h < .06) { cr = 198; cg = 120; cb = 214; } else if (h < .1) { cr = 246; cg = 196; cb = 72; } else if (h < .13) { cr = 236; cg = 120; cb = 160; } }
        else if (dt === 17) { const row = (py % 6) < 3; cr = row ? 150 : 176; cg = row ? 196 : 212; cb = row ? 120 : 140; if (h < .08) { cr = 120; cg = 150; cb = 220; } }
        else if (dt === 18) { cr = 120; cg = 104; cb = 80; if (h < .14) { cr = 92; cg = 76; cb = 60; } else if (h < .22) { cr = 110; cg = 140; cb = 90; } }
        else if (dt === 16) { cr = 160; cg = 158; cb = 168; if (h < .08) { cr = 236; cg = 240; cb = 248; } else if (h < .2) { cr = 120; cg = 118; cb = 128; } }
        else { cr = 196; cg = 230; cb = 170; if (h < .03) { cr = 255; cg = 236; cb = 120; } else if (h < .045) { cr = 255; cg = 255; cb = 255; } }
        if (F < .56) { cr *= .9; cg *= .9; cb *= .9; }
        r = lerp(r, cr, k); gg = lerp(gg, cg, k); b = lerp(b, cb, k);
      }
      const sand = 1 - smooth(.5, .58, L);
      r = lerp(r, 240, sand); gg = lerp(gg, 226, sand); b = lerp(b, 182, sand);
      // 45.A6: tufts and the odd flower on open grass
      if (!(dt && F > .5) && M < .3 && C < .3 && sand < .05 && U < .5 && hv < .3) {
        const hh = hash2(Math.floor(px / 2) + 913, Math.floor(py / 2) + 71);
        if (hh < .0035) { const fc = hash2(Math.floor(px / 2), Math.floor(py / 2)); if (fc < .4) { r = 255; gg = 252; b = 240; } else if (fc < .7) { r = 250; gg = 214; b = 90; } else { r = 240; gg = 160; b = 190; } }
        else if (hh < .04) { r *= .9; gg *= .95; b *= .86; }
      }
    }
    OUT[0] = r; OUT[1] = gg; OUT[2] = b;
    return OUT;
  }
  // low-poly mountain peaks, in terrain px
  const peaks = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (W.ter[idx(x, y)] === MTN) {
    let full = 0;
    for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy; if (inb(xx, yy) && W.ter[idx(xx, yy)] === MTN) full++; }
    if (full < 2) continue;
    const h = hash2(x, y);
    peaks.push({ x: (x + .5 + (h - .5) * .5) * PXT, y: (y + .9) * PXT, w: PXT * (1.25 + hash2(y, x) * .5), h: PXT * (1.1 + h * .7) });
  }
  peaks.sort((a, b) => a.y - b.y);
  function drawPeak(g, p) {
    const L = p.x - p.w / 2, R = p.x + p.w / 2, T = p.y - p.h;
    g.fillStyle = 'rgba(90,80,60,.12)';
    g.beginPath(); g.ellipse(p.x + 3, p.y, p.w * .55, p.w * .16, 0, 0, 7); g.fill();
    g.fillStyle = '#d9d0c4';
    g.beginPath(); g.moveTo(L, p.y); g.lineTo(p.x - 2, T + 3); g.quadraticCurveTo(p.x, T, p.x + 2, T + 3); g.lineTo(p.x + p.w * .08, p.y); g.closePath(); g.fill();
    g.fillStyle = '#b9ac9c';
    g.beginPath(); g.moveTo(p.x + p.w * .08, p.y); g.lineTo(p.x + 2, T + 3); g.lineTo(R, p.y); g.closePath(); g.fill();
    const sy = T + p.h * .32;
    g.fillStyle = '#fbf8f2';
    g.beginPath(); g.moveTo(p.x - p.w * .17, sy); g.lineTo(p.x - 2, T + 3); g.quadraticCurveTo(p.x, T, p.x + 2, T + 3); g.lineTo(p.x + p.w * .17, sy);
    g.lineTo(p.x + p.w * .06, sy - 3); g.lineTo(p.x - p.w * .02, sy + 2); g.lineTo(p.x - p.w * .1, sy - 2); g.closePath(); g.fill();
  }
  // 1 px per tile stand-in (also the minimap's base)
  const low = document.createElement('canvas'); low.width = MW; low.height = MH;
  {
    const g = low.getContext('2d'), im = g.createImageData(MW, MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const c = shadePx(x * PXT + PXT / 2, y * PXT + PXT / 2), o = (y * MW + x) * 4;
      im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  // chunks are painted at three resolutions (px per tile): zoomed-out views use the small ones, which
  // also paint ~10x faster, so zooming out over unpainted land doesn't stall the frame
  const cols = Math.ceil(MW / CHUNK), rows = Math.ceil(MH / CHUNK), NK = cols * rows;
  const RES = [5, 10, PXT];
  const lv = RES.map(res => ({ res, chunks: new Array(NK).fill(null), work: new Map() }));
  const chunks = lv[2].chunks;
  // paint chunk k at level l a band of pixel rows at a time until `until` (performance.now() ms); true when done
  function paint(k, until, l = 2) {
    const L = lv[l];
    if (L.chunks[k]) return true;
    const cx = k % cols, cy = (k / cols) | 0, x0 = cx * CHUNK, y0 = cy * CHUNK, f = PXT / L.res;
    const tw = Math.min(CHUNK, MW - x0), th = Math.min(CHUNK, MH - y0), cw = tw * L.res, ch = th * L.res, ox = x0 * PXT, oy = y0 * PXT;
    let w = L.work.get(k);
    if (!w) {
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const g = c.getContext('2d');
      w = { c, g, img: g.createImageData(cw, ch), row: 0 }; L.work.set(k, w);
    }
    const D = w.img.data;
    while (w.row < ch) {
      const py = w.row++, sy = oy + (py + .5) * f - .5;
      for (let px = 0; px < cw; px++) {
        const col = shadePx(ox + (px + .5) * f - .5, sy), o = (py * cw + px) * 4;
        D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
      }
      if (until && (py & 7) === 7 && performance.now() > until) return false;
    }
    const g = w.g;
    g.putImageData(w.img, 0, 0);
    g.scale(1 / f, 1 / f); g.translate(-ox, -oy);
    for (const p of peaks) if (p.x + p.w > ox && p.x - p.w < ox + tw * PXT && p.y + p.w * .2 > oy && p.y - p.h - 2 < oy + th * PXT) drawPeak(g, p);
    L.chunks[k] = w.c; L.work.delete(k);
    return true;
  }
  const levelFor = pxPerTile => !pxPerTile ? 2 : pxPerTile <= RES[0] * 1.6 ? 0 : pxPerTile <= RES[1] * 1.6 ? 1 : 2;
  // draw the chunks overlapping tiles [tx0, tx1] x [ty0, ty1] in world units, painting missing
  // ones for at most `budget` ms (no limit when omitted); unfinished ones show the best smaller
  // level that is ready, else the 1 px per tile stand-in
  // `deco(k, level, img)` may return a decorated copy of a chunk image to draw instead
  function draw(g, tx0, ty0, tx1, ty1, budget, pxPerTile, deco) {
    const want = levelFor(pxPerTile);
    const until = budget == null ? 0 : performance.now() + budget, cx0 = clamp(Math.floor(tx0 / CHUNK), 0, cols - 1), cx1 = clamp(Math.floor(tx1 / CHUNK), 0, cols - 1);
    const cy0 = clamp(Math.floor(ty0 / CHUNK), 0, rows - 1), cy1 = clamp(Math.floor(ty1 / CHUNK), 0, rows - 1);
    const q = g.imageSmoothingQuality; g.imageSmoothingQuality = 'low';
    for (let pass = 0; pass < 2; pass++) for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const k = cy * cols + cx;
      // pass 0 makes sure every visible chunk has at least its smallest level
      if (pass === 0) { if (!lv[0].chunks[k] && (!until || performance.now() < until)) paint(k, until, 0); continue; }
      if (!lv[want].chunks[k] && (!until || performance.now() < until)) paint(k, until, want);
      const x0 = cx * CHUNK, y0 = cy * CHUNK, tw = Math.min(CHUNK, MW - x0), th = Math.min(CHUNK, MH - y0);
      let img = null, il = 0; for (let l = want; l >= 0 && !img; l--) { img = lv[l].chunks[k]; il = l; }
      if (!img) for (let l = want + 1; l < 3 && !img; l++) { img = lv[l].chunks[k]; il = l; }
      if (img && deco) img = deco(k, il, img);
      if (img) g.drawImage(img, x0 * TS, y0 * TS, tw * TS, th * TS);
      else g.drawImage(low, x0, y0, tw, th, x0 * TS, y0 * TS, tw * TS, th * TS);
    }
    g.imageSmoothingQuality = q;
  }
  // paint off-screen chunks in spare time: every chunk's smallest level first, then the
  // others, nearest to (tx, ty) first
  function idle(tx, ty, budget) {
    const until = performance.now() + budget;
    while (performance.now() < until) {
      let best = -1, bl = 0, bd = 1e9;
      for (let l = 0; l < 3 && best < 0; l++) for (let k = 0; k < NK; k++) if (!lv[l].chunks[k]) { const d = Math.hypot((k % cols + .5) * CHUNK - tx, (((k / cols) | 0) + .5) * CHUNK - ty); if (d < bd) { bd = d; best = k; bl = l; } }
      if (best < 0 || !paint(best, until, bl)) return;
    }
  }
  const done = () => lv.every(L => L.chunks.every(c => c));
  // 45.A2: shore foam as vector lines that follow the painted coast. The land value L is sampled at
  // SHORE_RES points per tile around the coast (a few rows per call, true when finished), then
  // marching squares trace two contours just off the shore, one Path2D per block of tiles for culling.
  const SHORE_RES = 4, SB = 8, shore = { L: null, row: 0, done: false, blocks: null, bw: Math.ceil(MW / SB) };
  function shoreStep(budget) {
    if (shore.done) return true;
    const w = MW * SHORE_RES, h = MH * SHORE_RES;
    if (!shore.L) shore.L = new Float32Array(w * h);
    const until = performance.now() + budget, Lg = shore.L;
    const wetT = (x, y) => inb(x, y) && W.ter[idx(x, y)] === WATER;
    while (shore.row < h) {
      const py = shore.row++, v = (py + .5) / SHORE_RES;
      for (let px = 0; px < w; px++) {
        const tx = (px / SHORE_RES) | 0, ty = (py / SHORE_RES) | 0, wet = wetT(tx, ty);
        let near = false; for (let oy = -1; oy <= 1 && !near; oy++) for (let ox = -1; ox <= 1; ox++) if (inb(tx + ox, ty + oy) && wetT(tx + ox, ty + oy) !== wet) { near = true; break; }
        if (!near) { Lg[py * w + px] = wet ? 0 : 1; continue; }
        const u = (px + .5) / SHORE_RES, uu = u + (N3(u * .8, v * .8) - .5) * .6, vv = v + (N3(u * .8 + 40, v * .8 + 40) - .5) * .6;
        Lg[py * w + px] = S(landV, uu, vv);
      }
      if ((py & 3) === 3 && performance.now() > until) return false;
    }
    // trace contours
    shore.blocks = new Map();
    const lines = [.41, .33];
    for (let li = 0; li < 2; li++) {
      const th = lines[li];
      for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
        const a = Lg[y * w + x], b = Lg[y * w + x + 1], c = Lg[(y + 1) * w + x + 1], d = Lg[(y + 1) * w + x];
        const k = (a > th ? 8 : 0) | (b > th ? 4 : 0) | (c > th ? 2 : 0) | (d > th ? 1 : 0);
        if (k === 0 || k === 15) continue;
        // edge points in tile units (sample centres sit at +.5)
        const X = (x + .5) / SHORE_RES, Y = (y + .5) / SHORE_RES, s = 1 / SHORE_RES, t = (p, q) => (th - p) / (q - p);
        const top = [X + s * t(a, b), Y], right = [X + s, Y + s * t(b, c)], bot = [X + s * t(d, c), Y + s], left = [X, Y + s * t(a, d)];
        const segs = { 1: [[left, bot]], 2: [[bot, right]], 3: [[left, right]], 4: [[top, right]], 5: [[left, top], [bot, right]], 6: [[top, bot]], 7: [[left, top]], 8: [[left, top]], 9: [[top, bot]], 10: [[top, right], [left, bot]], 11: [[top, right]], 12: [[left, right]], 13: [[bot, right]], 14: [[left, bot]] }[k];
        const key = ((Y / SB) | 0) * shore.bw + ((X / SB) | 0);
        let e = shore.blocks.get(key); if (!e) { e = [new Path2D(), new Path2D()]; shore.blocks.set(key, e); }
        for (const [p, q] of segs) { e[li].moveTo(p[0] * TS, p[1] * TS); e[li].lineTo(q[0] * TS, q[1] * TS); }
      }
    }
    shore.L = null; shore.done = true;
    return true;
  }
  return { low, draw, paint, idle, done, cols, rows, chunks, levels: lv, shoreStep, shore, SHORE_RES };
}

// soft land mask (for winter snow) and region lock overlay
const MASKB = 8;
function landMask(alphaFn) {
  const c = document.createElement('canvas'); c.width = MW; c.height = MH;
  const g = c.getContext('2d'), im = g.createImageData(MW, MH);
  // blocks of MASKB x MASKB tiles that have any alpha, so drawMask() can skip empty parts
  const bw = Math.ceil(MW / MASKB), blk = new Uint8Array(bw * Math.ceil(MH / MASKB));
  for (let i = 0; i < MW * MH; i++) {
    const [r, gg, b, a] = alphaFn(i); im.data[i * 4] = r; im.data[i * 4 + 1] = gg; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = a;
    if (a) blk[((i / MW / MASKB) | 0) * bw + ((i % MW) / MASKB | 0)] = 1;
  }
  g.putImageData(im, 0, 0);
  c.blk = blk; c.bw = bw;
  return c;
}
