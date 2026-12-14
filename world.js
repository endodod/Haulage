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

// ---------- world ----------
const W = { ter: null, dep: null, town: null, reg: null, trees: [], nob: null };
const ybound = (fx) => 21 + 1.6 * Math.sin(fx * .13) + 1.1 * Math.sin(fx * .31 + 1);
const ridgeX = (fy, nn) => 67 + 1.5 * Math.sin(fy * .2) + (nn || 0) * 1.2;

function genWorld() {
  const N1 = makeNoise(11), N2 = makeNoise(23), N3 = makeNoise(37);
  const N = MW * MH;
  const ter = new Uint8Array(N), dep = new Uint8Array(N), town = new Int8Array(N).fill(-1), reg = new Uint8Array(N);
  const riv = [[26, 20], [25, 32], [22, 42], [23.5, 52], [20, 62], [21, 72], [20, 80]];
  const isles = [[93, 86, 9, 6.2], [134, 50, 12, 20], [116, 84, 2.6, 2.2], [126, 90, 3.4, 2.6], [108, 95, 2.2, 1.8]];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const fx = x + .5, fy = y + .5, nn = fbm(N1, fx * .09, fy * .09, 4) - .5;
    const yb = ybound(fx);
    let isle = -1;
    for (let k = 0; k < isles.length; k++) { const [cx, cy, rx, ry] = isles[k]; if (Math.hypot((fx - cx) / rx, (fy - cy) / ry) - 1 + nn * .4 < 0) isle = k; }
    const north = sdRR(fx, fy, 5, 3, 110, 30, 8) + nn * 5 < 0;
    const valley = sdRR(fx, fy, 5, 20, 66, 74, 9) + nn * 3 < 0;
    const east = sdRR(fx, fy, 64, 20, 110, 67, 8) + nn * 4 < 0;
    const harb = sdRR(fx, fy, 8, 85, 70, 97, 7) + nn * 3 < 0;
    let land = north || valley || east || harb || isle >= 0;
    if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) land = false;
    let t = land ? LAND : WATER, r = 0;
    if (land) {
      const main = north || valley || east;
      if (isle >= 0 && !main && !harb) r = 5;
      else if (harb && !main) r = 3;
      else if (fy < yb) r = 4;
      else r = fx < ridgeX(fy, nn) ? 1 : 2;
      if (r === 4) {
        if (fy >= yb - 1.9) t = CLIFF;
        else if (fbm(N2, fx * .17, fy * .17, 3) > .58) t = HILL;
      } else if (r === 1 || r === 2) {
        let rd = 1e9;
        for (let k = 0; k < riv.length - 1; k++) rd = Math.min(rd, distSeg(fx, fy, riv[k][0], riv[k][1], riv[k + 1][0], riv[k + 1][1]));
        if (rd < 1.05 + nn * .6) t = WATER;
        if (Math.hypot(fx - 50, fy - 57) < 2.4 + nn * 2.5) t = WATER;
        if (t === LAND) {
          const d = Math.abs(fx - ridgeX(fy, nn));
          if (d < 3) t = MTN; else if (d < 4.6) t = HILL;
        }
        if (t === LAND && fbm(N2, fx * .15, fy * .15, 3) > .64) t = HILL;
      } else if (r === 5 && t === LAND) {
        if (Math.hypot((fx - 97) / 5, (fy - 86) / 3.5) < 1 || fbm(N2, fx * .2, fy * .2, 3) > .66) t = HILL;
      } else if (r === 3 && t === LAND && fbm(N2, fx * .15 + 9, fy * .15, 3) > .66) t = HILL;
    }
    if (t === WATER) r = 0;
    ter[idx(x, y)] = t; reg[idx(x, y)] = r;
  }
  // towns: clear ground
  TOWNS.forEach((T, ti) => {
    for (let y = T.y - 6; y <= T.y + 7; y++) for (let x = T.x - 6; x <= T.x + 7; x++) {
      if (!inb(x, y)) continue;
      const d = Math.hypot(x + .5 - (T.x + 1), y + .5 - (T.y + 1));
      const i = idx(x, y);
      if (d < 3.2 || (d < 5 && ter[i] !== WATER && ter[i] !== CLIFF && ter[i] !== MTN)) { ter[i] = LAND; town[i] = ti; reg[i] = T.reg; }
    }
  });
  const blob = (cx, cy, r, t, water) => {
    for (let y = Math.floor(cy - r - 3); y <= cy + r + 3; y++) for (let x = Math.floor(cx - r - 3); x <= cx + r + 3; x++) {
      if (!inb(x, y)) continue;
      const i = idx(x, y), d = Math.hypot(x + .5 - cx, y + .5 - cy) + (fbm(N3, x * .35, y * .35, 2) - .5) * 2.4;
      if (d > r || town[i] >= 0) continue;
      const tt = ter[i];
      if (water ? tt !== WATER : (tt === WATER || tt === MTN || tt === CLIFF)) continue;
      if (t === 6 || t === 7) ter[i] = HILL;
      dep[i] = t;
    }
  };
  // valley
  blob(47, 38, 3.3, 1); blob(31, 60, 3, 1); blob(52, 66, 2.5, 1);
  blob(28.5, 34, 2.4, 2); blob(25, 64, 2.3, 2);
  blob(11, 33, 4.5, 3); blob(50, 28, 3.5, 3); blob(8, 67, 2.8, 3);
  blob(50, 57, 2.2, 5, 1); blob(40, 78, 3.4, 5, 1);
  // eastmoor
  blob(84, 54, 3.4, 4); blob(100, 47, 2.8, 4);
  blob(75, 30, 2.4, 7); blob(77, 58, 2.3, 7); blob(74, 45, 2.4, 8); blob(103, 30, 2.3, 8);
  blob(104, 60, 3.5, 3); blob(97, 27, 2, 2); blob(112, 40, 2.6, 5, 1);
  // harbour coast
  blob(20, 92, 3, 9); blob(60, 92, 2.6, 9); blob(30, 82, 3, 5, 1); blob(62, 82, 2.6, 5, 1);
  blob(16, 87, 2.2, 2); blob(55, 88, 2.5, 1); blob(66, 94, 2.4, 3);
  blob(49, 94.5, 2.4, 11); blob(11.5, 92, 2.2, 11);
  // uplands
  blob(36, 12, 3.4, 10); blob(88, 12, 3, 10); blob(73, 8, 2.4, 8); blob(20, 10, 3.5, 3); blob(102, 8, 3, 3); blob(48, 6, 2, 7);
  // archipelago
  blob(95, 83, 2.4, 6); blob(99, 88, 2, 6); blob(86, 82, 2, 3); blob(93, 94, 3, 5, 1);
  blob(139, 36, 3.5, 3); blob(127, 60, 2.4, 2); blob(141, 63, 2.5, 9); blob(128, 39, 3, 1); blob(120, 50, 2.6, 5, 1);
  W.ter = ter; W.dep = dep; W.town = town; W.reg = reg;
  // water that must not be bridged: along the cliff line and around the ridge's southern tip
  const nob = new Uint8Array(N);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y); if (ter[i] !== WATER) continue;
    const fx = x + .5, fy = y + .5;
    if (x < 124 && Math.abs(fy - (ybound(fx) - 1)) < 3.2) nob[i] = 1;
    if (fy > 50 && fy < 80 && Math.abs(fx - ridgeX(fy, 0)) < 5) nob[i] = 1;
  }
  W.nob = nob;
  // trees (visual)
  const trees = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y), h = hash2(x, y), t = ter[i];
    if (t === WATER || t === MTN || t === CLIFF || town[i] >= 0) continue;
    let n = 0;
    if (dep[i] === 3) n = 3;
    else if (dep[i] === 0 && h < (t === HILL ? .16 : reg[i] === 4 ? .08 : .045)) n = 1 + (h < .02 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = hash2(x * 7 + k, y * 13 - k), b = hash2(x * 3 - k, y * 5 + k * 9);
      trees.push({ i, x: (x + .2 + a * .6) * TS, y: (y + .2 + b * .6) * TS, r: 7 + hash2(x + k, y) * 4, s: hash2(y + k, x), pine: reg[i] === 4 || (reg[i] === 2 && hash2(x, y + 3) < .5) });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  W.trees = trees;
}

// ---------- terrain rendering (once, to an offscreen canvas) ----------
const PXT = 20; // terrain px per tile
function renderTerrain() {
  const cw = MW * PXT, ch = MH * PXT;
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d');
  const img = g.createImageData(cw, ch), D = img.data;
  const N = MW * MH, landV = new Float32Array(N), hillV = new Float32Array(N), mtnV = new Float32Array(N), clV = new Float32Array(N), upV = new Float32Array(N);
  const depV = []; for (let t = 0; t <= 11; t++) depV.push(new Float32Array(N));
  for (let i = 0; i < N; i++) {
    const t = W.ter[i];
    landV[i] = t === WATER ? 0 : 1; hillV[i] = t === HILL || t === MTN ? 1 : 0; mtnV[i] = t === MTN ? 1 : 0; clV[i] = t === CLIFF ? 1 : 0;
    upV[i] = W.reg[i] === 4 ? 1 : 0;
    if (W.dep[i]) depV[W.dep[i]][i] = 1;
  }
  const S = (arr, u, v) => {
    u -= .5; v -= .5;
    let x0 = Math.floor(u), y0 = Math.floor(v); let fx = u - x0, fy = v - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x1 = clamp(x0 + 1, 0, MW - 1), y1 = clamp(y0 + 1, 0, MH - 1); x0 = clamp(x0, 0, MW - 1); y0 = clamp(y0, 0, MH - 1);
    const a = arr[y0 * MW + x0], b = arr[y0 * MW + x1], cc = arr[y1 * MW + x0], d = arr[y1 * MW + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + d * fx) * fy;
  };
  const N3 = makeNoise(51), N4 = makeNoise(77);
  for (let py = 0; py < ch; py++) {
    const v = (py + .5) / PXT;
    for (let px = 0; px < cw; px++) {
      const u = (px + .5) / PXT;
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
        }
        const fo = smooth(.43, .5, L);
        r = lerp(r, 232, fo * .85); gg = lerp(gg, 246, fo * .85); b = lerp(b, 244, fo * .85);
      } else {
        const gn = fbm(N4, u * .35, v * .35, 2);
        r = lerp(190, 214, gn); gg = lerp(219, 234, gn); b = lerp(144, 168, gn);
        const U = S(upV, u, v);
        if (U > .01) { r = lerp(r, 214 + gn * 14, U); gg = lerp(gg, 228 + gn * 10, U); b = lerp(b, 206 + gn * 12, U); if (U > .5 && hash2(px >> 1, py >> 1) < .03) { r = 250; gg = 252; b = 252; } }
        const H = S(hillV, uu, vv), hv = smooth(.45, .6, H) * .55;
        r = lerp(r, 176, hv); gg = lerp(gg, 208, hv); b = lerp(b, 134 + U * 50, hv);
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
          else if (dt === 2) { cr = 216; cg = 158; cb = 112; if (h < .1) { cr = 192; cg = 128; cb = 88; } }
          else if (dt === 3) { cr = 158; cg = 196; cb = 118; }
          else if (dt === 4) { cr = 210; cg = 234; cb = 160; if (h < .025) { cr = 255; cg = 250; cb = 240; } else if (h < .04) { cr = 245; cg = 170; cb = 196; } }
          else if (dt === 6) { const row = (py % 8) < 3, dot = (px % 6) < 3; cr = 192; cg = 208; cb = 130; if (row && dot) { cr = 150; cg = 104; cb = 176; } }
          else if (dt === 7) { cr = 168; cg = 150; cb = 150; if (h < .12) { cr = 132; cg = 96; cb = 90; } else if (h < .2) { cr = 196; cg = 184; cb = 180; } }
          else if (dt === 8) { cr = 120; cg = 116; cb = 112; if (h < .2) { cr = 70; cg = 66; cb = 66; } }
          else if (dt === 11) { const pan = ((px >> 3) + (py >> 3)) % 2 === 0, edge = (px % 8) < 1 || (py % 8) < 1; cr = pan ? 238 : 228; cg = pan ? 242 : 236; cb = pan ? 246 : 240; if (edge) { cr = 200; cg = 196; cb = 186; } }
          else if (dt === 9) { const s = Math.sin(px * .25 + Math.sin(py * .15) * 3) > .6; cr = s ? 232 : 244; cg = s ? 210 : 226; cb = s ? 160 : 182; }
          else { cr = 196; cg = 230; cb = 170; if (h < .03) { cr = 255; cg = 236; cb = 120; } else if (h < .045) { cr = 255; cg = 255; cb = 255; } }
          if (F < .56) { cr *= .9; cg *= .9; cb *= .9; }
          r = lerp(r, cr, k); gg = lerp(gg, cg, k); b = lerp(b, cb, k);
        }
        const sand = 1 - smooth(.5, .58, L);
        r = lerp(r, 240, sand); gg = lerp(gg, 226, sand); b = lerp(b, 182, sand);
      }
      const o = (py * cw + px) * 4;
      D[o] = r; D[o + 1] = gg; D[o + 2] = b; D[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // low-poly mountain peaks
  const peaks = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (W.ter[idx(x, y)] === MTN) {
    let full = 0;
    for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy; if (inb(xx, yy) && W.ter[idx(xx, yy)] === MTN) full++; }
    if (full < 2) continue;
    const h = hash2(x, y);
    peaks.push({ x: (x + .5 + (h - .5) * .5) * PXT, y: (y + .9) * PXT, w: PXT * (1.25 + hash2(y, x) * .5), h: PXT * (1.1 + h * .7) });
  }
  peaks.sort((a, b) => a.y - b.y);
  for (const p of peaks) {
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
  return c;
}
// soft land mask (for winter snow) and region lock overlay
function landMask(alphaFn) {
  const c = document.createElement('canvas'); c.width = MW; c.height = MH;
  const g = c.getContext('2d'), im = g.createImageData(MW, MH);
  for (let i = 0; i < MW * MH; i++) { const [r, gg, b, a] = alphaFn(i); im.data[i * 4] = r; im.data[i * 4 + 1] = gg; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = a; }
  g.putImageData(im, 0, 0);
  return c;
}
