'use strict';
// ======================= rendering =======================
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d', { alpha: false }); // every frame paints the whole canvas, so the page needn't blend it
let VW = 0, VH = 0, DPR = 1;
const cam = { x: 39 * TS, y: 50 * TS, z: 1.1, tz: 1.1, ax: null, ay: null, sx: 0, sy: 0 };
let TERRAIN = null;
const FX = []; // particles
const UIS = { linkType: null, mode: 'select', kind: null, dir: 0, hover: null, plan: null, sel: null, linkFrom: null, linkPlan: null, dozeTiles: null, hoverB: null };

// point 130: low performance mode (menu toggle, kept in localStorage lh_lowfx). It draws at one canvas pixel per
// screen pixel, redraws at most 30 times a second, bakes terrain, roads and trees into the chunk composites at every
// zoom, draws buildings from sprites, and leaves out the purely decorative effects (water glints, shore foam, cloud
// shadows, mist, critters, gardens, building shadows, falling snow, leaves and rain, dust and smoke)
let LOWFX = (() => { try { return localStorage.getItem('lh_lowfx') === '1'; } catch (e) { return false; } })();
const compZ = () => LOWFX ? 9 : COMP_Z;
// low performance mode keeps the drawn ground (terrain with its baked roads and trees) in a screen-sized picture and
// copies it while the camera stands still; it is redrawn when the camera, roads, buildings or seasons change, while
// pieces are still missing, and at least once a second (building states, towns growing over trees)
const terrBuf = { c: null, key: '', age: 0 };
// every visible chunk is painted at the level TERRAIN.draw wants for this zoom (else it shows a stand-in this frame)
function terrainReady(tx0, ty0, tx1, ty1, ppt) {
  const L = TERRAIN.levels, want = ppt <= L[0].res * 1.6 ? 0 : ppt <= L[1].res * 1.6 ? 1 : 2, C = L[want].chunks, cols = TERRAIN.cols;
  const cx0 = clamp(Math.floor(tx0 / CHUNK), 0, cols - 1), cx1 = clamp(Math.floor(tx1 / CHUNK), 0, cols - 1), cy0 = clamp(Math.floor(ty0 / CHUNK), 0, TERRAIN.rows - 1), cy1 = clamp(Math.floor(ty1 / CHUNK), 0, TERRAIN.rows - 1);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!C[cy * cols + cx]) return false;
  return true;
}
function drawTerrainCached(tx0, ty0, tx1, ty1, z, t, vis) {
  let bh = S.bld.length;
  for (const b of S.bld) { bh = (bh * 31 + (b.lvl | 0) * 977 + (b.dir | 0) * 13 + (b.mir ? 7 : 0) + (b.plots ? b.plots.reduce((n, p) => n + (p.on ? 1 : 0), 0) * 7919 : 0) + (b.lm ? 3 : 0)) | 0; }
  const key = [bh, cam.x, cam.y, cam.z, cv.width, cv.height, typeof roadVersion !== 'undefined' ? roadVersion : 0, S.bld.length, compSnow, compSeason, treeAutumn, lockCh, typeof fogV === 'number' ? fogV : 0, S.research.paving ? 1 : 0, S.research.stonebridge ? 1 : 0].join();
  const b = terrBuf;
  if (!b.c) b.c = document.createElement('canvas');
  if (b.key !== key || ++b.age > 30 || JUICE.born.size || !terrainReady(tx0, ty0, tx1, ty1, z * TS)) {
    if (b.c.width !== cv.width || b.c.height !== cv.height) { b.c.width = cv.width; b.c.height = cv.height; }
    const g = b.c.getContext('2d'); g.setTransform(ctx.getTransform());
    g.fillStyle = '#70bed6'; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, b.c.width, b.c.height); g.restore();
    g.imageSmoothingEnabled = true;
    TERRAIN.draw(g, tx0, ty0, tx1, ty1, cam.z !== cam.tz ? 4 : 10, z * TS, compositeChunk);
    g.lineCap = 'round'; g.lineJoin = 'round'; drawBuildingsLayer(g, t, vis);
    // a chunk still waiting for its composite: draw again next frame
    b.key = compMissing.size || compBuilds ? '' : key; b.age = 0;
  }
  const m = ctx.getTransform(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(b.c, 0, 0); ctx.setTransform(m);
}
// point 139: normal mode keeps the still ground (terrain, overlays, fog, shore foam, rails, roads, potholes, building
// shadows and trees) in a picture a margin larger than the screen. Panning shifts the picture and paints only the
// strips that came into view; zooming stretches it for a few frames; it is repainted whole when what it shows changes
// (groundKey) and every 10 s; while terrain chunks are still being painted it shows their stand-ins and is repainted
// whenever another chunk is done. Anything new drawn under the buildings must go into groundKey or wait up to 10 s.
const gBuf = { c: null, c2: null, key: '', part: false, s: 0, ox: 0, oy: 0, n: 0, at: 0 }, GB_M = 192;
function groundKey() {
  let h = S.bld.length;
  for (const b of S.bld) if (b.plots) for (const p of b.plots) if (p.on) h = (h * 31 + p.i) | 0;
  let ws = 0; if (typeof wornSet !== 'undefined' && S.wear) for (const i of wornSet) ws = (ws * 31 + i * 7 + Math.min(5, (S.wear[i] || 0) / WEAR_MAX * 5 | 0)) | 0;
  return [h, roadVersion, bldVersion, S.links.length, lockCh, typeof fogV === 'number' ? fogV : 0, S.seen ? 1 : 0, compOn ? 1 : 0, compSnow, compSeason, treeAutumn ? 1 : 0, Math.round(winterAmt() * 16), S.research.paving ? 1 : 0, S.research.stonebridge ? 1 : 0, ws, TERRAIN.shore && TERRAIN.shore.done ? 1 : 0, gBuf.part ? TERRAIN.levels.reduce((n, L) => n + L.chunks.reduce((m, c) => m + (c ? 1 : 0), 0), 0) : 0, cv.width, cv.height].join();
}
// paint the ground layers into g (its transform maps world to the picture) for world tiles [tx0, tx1] x [ty0, ty1]
function paintGround(g, tx0, ty0, tx1, ty1, ppt, budget) {
  const sv = [VIS.tx0, VIS.ty0, VIS.tx1, VIS.ty1]; VIS.tx0 = tx0; VIS.ty0 = ty0; VIS.tx1 = tx1; VIS.ty1 = ty1;
  const vis = (x, y, w, h) => x + w >= tx0 && y + h >= ty0 && x <= tx1 && y <= ty1;
  g.imageSmoothingEnabled = true;
  TERRAIN.draw(g, tx0, ty0, tx1, ty1, budget, ppt, compositeChunk);
  drawOverlays(g); drawFog(g);
  drawShoreFoam(g, 0);
  drawRails(g); drawRoads(g);
  if (typeof drawWear === 'function') drawWear(g);
  if (cam.z >= ICON_Z) drawBuildingShadows(g, vis);
  if (compOn || cam.z >= .26) drawTrees(g, tx0, ty0, tx1, ty1, winterAmt() > .5);
  g.lineCap = 'round'; g.lineJoin = 'round';
  [VIS.tx0, VIS.ty0, VIS.tx1, VIS.ty1] = sv;
}
// paint the picture region [px0, px1) x [py0, py1) (picture pixels); false when some of it is still missing
function paintGroundRect(c, px0, py0, px1, py1) {
  const g = c.getContext('2d'), s = gBuf.s, ox = gBuf.ox, oy = gBuf.oy;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(px0, py0, px1 - px0, py1 - py0); g.clip();
  g.fillStyle = '#70bed6'; g.fillRect(px0, py0, px1 - px0, py1 - py0);
  g.setTransform(s, 0, 0, s, -ox * s, -oy * s);
  const tx0 = Math.floor((ox + px0 / s) / TS) - 2, ty0 = Math.floor((oy + py0 / s) / TS) - 2, tx1 = Math.ceil((ox + px1 / s) / TS) + 2, ty1 = Math.ceil((oy + py1 / s) / TS) + 2;
  compMissing.clear();
  paintGround(g, tx0, ty0, tx1, ty1, s * TS, cam.z !== cam.tz ? 4 : 10);
  g.restore();
  return !compMissing.size && terrainReady(tx0, ty0, tx1, ty1, s * TS);
}
function drawGroundCached(t) {
  const B = gBuf, W0 = cv.width, H0 = cv.height, BW = W0 + 2 * GB_M, BH = H0 + 2 * GB_M, s = cam.z * DPR;
  if (!B.c) { B.c = document.createElement('canvas'); B.c2 = document.createElement('canvas'); }
  const key = groundKey(), now = performance.now();
  // where the picture's top-left pixel lands on the canvas at its own zoom
  const dx = (B.ox - cam.x) * B.s + W0 / 2, dy = (B.oy - cam.y) * B.s + H0 / 2;
  let full = B.key !== key || B.c.width !== BW || B.c.height !== BH || now - B.at > 1e4;
  if (!full && B.s !== s) {
    // zooming: stretch the picture while it still covers the screen, repaint every 8th frame and once the camera settles
    const r = s / B.s, sx0 = (cam.x - W0 / 2 / s), sy0 = (cam.y - H0 / 2 / s), sx1 = sx0 + W0 / s, sy1 = sy0 + H0 / s;
    const cover = sx0 >= B.ox && sy0 >= B.oy && sx1 <= B.ox + BW / B.s && sy1 <= B.oy + BH / B.s;
    if (cam.z === cam.tz || !cover || ++B.n > 8 || r < .8 || r > 1.25) full = true;
    else { ctx.drawImage(B.c, B.ox, B.oy, BW / B.s, BH / B.s); return; }
  }
  if (full) {
    if (B.c.width !== BW || B.c.height !== BH) { B.c.width = BW; B.c.height = BH; }
    B.s = s; B.ox = cam.x - (W0 / 2 + GB_M) / s; B.oy = cam.y - (H0 / 2 + GB_M) / s; B.n = 0; B.at = now;
    B.key = key; B.part = !paintGroundRect(B.c, 0, 0, BW, BH);
  } else if (dx > 0 || dy > 0 || dx + BW < W0 || dy + BH < H0) {
    // panned past the margin: shift by whole pixels into the spare picture and paint the uncovered strips
    const kx = Math.round(-GB_M - dx), ky = Math.round(-GB_M - dy);
    if (Math.abs(kx) >= BW || Math.abs(ky) >= BH) { B.key = ''; return drawGroundCached(t); }
    const c = B.c2; if (c.width !== BW || c.height !== BH) { c.width = BW; c.height = BH; }
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(B.c, -kx, -ky);
    B.ox += kx / s; B.oy += ky / s; B.c2 = B.c; B.c = c;
    let ok = true;
    if (kx > 0) ok = paintGroundRect(c, BW - kx, 0, BW, BH) && ok; else if (kx < 0) ok = paintGroundRect(c, 0, 0, -kx, BH) && ok;
    if (ky > 0) ok = paintGroundRect(c, 0, BH - ky, BW, BH) && ok; else if (ky < 0) ok = paintGroundRect(c, 0, 0, BW, -ky) && ok;
    if (!ok) B.part = true;
  }
  const m = ctx.getTransform(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(B.c, Math.round((B.ox - cam.x) * s + W0 / 2), Math.round((B.oy - cam.y) * s + H0 / 2)); ctx.setTransform(m);
}
function setLowFx(on) {
  LOWFX = !!on;
  try { localStorage.setItem('lh_lowfx', LOWFX ? '1' : '0'); } catch (e) { /* private mode */ }
  resize(); bSpr.clear(); FX.length = 0; terrBuf.c = null; gBuf.c = null;
  if (drawVignette.el) drawVignette.el.style.display = LOWFX ? 'none' : '';
  const b = document.getElementById('mLowFx'); if (b) b.innerHTML = `Low performance mode: ${LOWFX ? 'On' : 'Off'}`;
}
function resize() {
  DPR = LOWFX ? 1 : Math.min(1.5, window.devicePixelRatio || 1); // point 139: at most 1.5 canvas pixels per screen pixel (2 cost 78% more pixel work)
  VW = window.innerWidth; VH = window.innerHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
}
const s2w = (sx, sy) => [cam.x + (sx - VW / 2) / cam.z, cam.y + (sy - VH / 2) / cam.z];
const w2s = (wx, wy) => [(wx - cam.x) * cam.z + VW / 2, (wy - cam.y) * cam.z + VH / 2];

function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// memoised: buildings, houses and trees ask for the same few shades thousands of times a frame
const shadeMemo = new Map();
function shade(hex, k) {
  const key = hex + k; let v = shadeMemo.get(key);
  if (v === undefined) { if (shadeMemo.size > 4000) shadeMemo.clear(); shadeMemo.set(key, v = shade0(hex, k)); }
  return v;
}
function shade0(hex, k) {
  let r, g, b;
  if (hex[0] === '#') { const n = parseInt(hex.slice(1), 16); r = n >> 16; g = (n >> 8) & 255; b = n & 255; }
  else { [r, g, b] = hex.match(/[\d.]+/g).map(Number); }
  if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
// a cute box: footprint x,y,w,d ; H = visible wall height
function block(g, x, y, w, d, H, roof, wall, gable) {
  g.fillStyle = 'rgba(70,55,35,.18)'; rr(g, FLIPX ? x - 3 : x + 2, y + 4, w + 1, d, 6); g.fill();
  g.fillStyle = wall; rr(g, x, y + d - H - 4, w, H + 4, 5); g.fill();
  g.fillStyle = shade(wall, -.12); rr(g, x, y + d - 3, w, 3, 2); g.fill();
  const rh = d - H;
  g.fillStyle = roof; rr(g, x - 1.5, y, w + 3, rh, 6); g.fill();
  if (gable !== false) {
    g.fillStyle = shade(roof, .18); rr(g, x - 1.5, y, w + 3, rh * .5, 6); g.fill();
    g.fillRect(x - 1.5, y + rh * .3, w + 3, rh * .2);
    g.strokeStyle = shade(roof, -.15); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 2, y + rh * .5); g.lineTo(x + w - 2, y + rh * .5); g.stroke();
  }
  g.fillStyle = shade(roof, -.18); rr(g, x - 1.5, y + rh - 3, w + 3, 3, 2); g.fill();
}
function door(g, x, y, w, h, c) { g.fillStyle = c || '#8a6a52'; rr(g, x, y, w, h, 2); g.fill(); }
function win(g, x, y) { g.fillStyle = '#9fd0e4'; rr(g, x, y, 5, 4, 1.5); g.fill(); if (cam.z > .8) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 1, y + .8, 1.4, 1.6); } }
// 118.7: a house window, with a flower box under it when zoomed in
const BOX_FLOWERS = ['#f07a8a', '#f4c64e', '#e9e3f7', '#ef9a5a'];
function hwin(g, x, y, seed) {
  win(g, x, y);
  if (cam.z < .75) return;
  g.fillStyle = '#9c7350'; g.fillRect(x - .6, y + 4, 6.2, 1.6);
  g.fillStyle = '#7fb466'; g.fillRect(x - .2, y + 3.2, 5.4, 1);
  g.fillStyle = BOX_FLOWERS[(seed * 4) | 0]; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + .6 + k * 1.9, y + 3.4, .8, 0, 7); g.fill(); }
}
// a tiny worker, seen from above (45.B1 work animations)
function worker(g, x, y, c) { g.fillStyle = 'rgba(60,45,30,.2)'; g.beginPath(); g.ellipse(x + 1, y + 3.5, 3, 1.5, 0, 0, 7); g.fill(); g.fillStyle = c || '#6f8fb8'; rr(g, x - 2.5, y - 2, 5, 6, 2.5); g.fill(); g.fillStyle = '#f2cfa8'; g.beginPath(); g.arc(x, y - 3.2, 2.2, 0, 7); g.fill(); }
function circ(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

// ---------------- buildings ----------------
// gatherers without a drawing of their own: a shed, a yard and a pile of what they make
function drawGatherer(g, b, x0, y0, K, roof, wall, working, t) {
  const c = GOODS[K.out].c;
  if (b.kind === 'well') {
    circ(g, x0 + 42, y0 + 40, 11, '#9a8f84'); circ(g, x0 + 42, y0 + 40, 8, '#4f8fc0'); circ(g, x0 + 40, y0 + 38, 3, '#9fd0f2');
    g.fillStyle = '#7d6a58'; g.fillRect(x0 + 31, y0 + 26, 2, 14); g.fillRect(x0 + 51, y0 + 26, 2, 14);
    g.fillStyle = roof; rr(g, x0 + 28, y0 + 22, 28, 6, 2); g.fill();
    const bob = working ? Math.sin(t * 2) * 3 : 0; g.fillStyle = '#5b5f66'; g.fillRect(x0 + 41.5, y0 + 28, 1, 6 + bob); rr(g, x0 + 39, y0 + 33 + bob, 6, 5, 1.5); g.fill();
    block(g, x0 + 7, y0 + 7, 20, 18, 7, roof, wall);
    return;
  }
  block(g, x0 + 7, y0 + 7, 24, 20, 8, roof, wall);
  door(g, x0 + 15, y0 + 20, 7, 7);
  g.strokeStyle = '#b48f66'; g.lineWidth = 1.6; rr(g, x0 + 34, y0 + 10, 22, 44, 6); g.stroke();
  for (let k = 0; k < 6; k++) { const px = x0 + 40 + (k % 2) * 10, py = y0 + 18 + ((k / 2) | 0) * 12; circ(g, px, py, 4, shade(c, (k % 3) * .1)); }
  for (let k = 0; k < 3; k++) circ(g, x0 + 12 + k * 7, y0 + 50, 3.4, k % 2 ? shade(c, .15) : c);
}
// point 95: a mirrored building is drawn flipped left to right when its entrance faces north or south, so the
// door side follows the entrance. 122: never top to bottom (that turned roofs upside down under their walls);
// with an east or west entrance the mirror only moves the entrance and the drawing stays as it is.
// FLIPX tells block() to keep its drop shadow on the same side as on unflipped buildings.
let FLIPX = false;
function drawBuilding(g, b, t, ghost) {
  if (!b.mir || b.kind === 'town' || b.dir === 1 || b.dir === 3) return drawBuilding0(g, b, t, ghost);
  const cx = (b.x + b.w / 2) * TS;
  g.save(); g.translate(cx, 0); g.scale(-1, 1); g.translate(-cx, 0); FLIPX = true;
  try { return drawBuilding0(g, b, t, ghost); } finally { FLIPX = false; g.restore(); }
}
function drawBuilding0(g, b, t, ghost) {
  const x0 = b.x * TS, y0 = b.y * TS, W0 = b.w * TS, H0 = b.h * TS;
  const K = KINDS[b.kind], roof = b.kind === 'depot' ? (b.color || K.roof) : b.kind === 'town' ? TOWNS[b.town].pal[0] : K.roof;
  const wall = '#fbf3e4';
  // lot
  if (b.kind !== 'town') drawLot(g, b, x0, y0, W0, H0);
  const working = !ghost && b.state === 'work';
  switch (b.kind) {
    case 'farm': {
      g.fillStyle = '#e8c55a';
      for (let k = 0; k < 4; k++) { rr(g, x0 + 8, y0 + 40 + k * 4.5, 30, 2.6, 1.3); g.fill(); }
      block(g, x0 + 8, y0 + 7, 30, 30, 11, roof, wall);
      door(g, x0 + 18, y0 + 28, 10, 9, '#b9543f');
      g.strokeStyle = '#f6e7d4'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 18, y0 + 28); g.lineTo(x0 + 28, y0 + 37); g.moveTo(x0 + 28, y0 + 28); g.lineTo(x0 + 18, y0 + 37); g.stroke();
      g.fillStyle = 'rgba(70,55,35,.18)'; rr(g, x0 + 44, y0 + 16, 14, 26, 7); g.fill();
      g.fillStyle = '#eef2f4'; rr(g, x0 + 42, y0 + 14, 14, 26, 6); g.fill();
      circ(g, x0 + 49, y0 + 17, 7, '#a9c4d6'); circ(g, x0 + 47, y0 + 15, 3, '#cfe0ea');
      circ(g, x0 + 50, y0 + 50, 5, '#e9c96a'); circ(g, x0 + 44, y0 + 53, 4.5, '#efd27a');
      if (working) {
        const u = (t * .25) % 2, row = (t * .125 | 0) % 4, dir = u < 1 ? 1 : -1, tx = x0 + 9 + (u < 1 ? u : 2 - u) * 26, ty = y0 + 40 + row * 4.5;
        g.fillStyle = '#c8473a'; rr(g, tx - 4, ty - 2.5, 8, 5.5, 1.5); g.fill(); g.fillStyle = '#cfe8f4'; rr(g, tx + dir * 1.2 - 1.2, ty - 1.8, 2.4, 3.2, .8); g.fill();
        g.fillStyle = '#3d362f'; rr(g, tx - 5, ty + 1.5, 3, 2.5, 1); g.fill(); rr(g, tx + 2, ty + 1.5, 3, 2.5, 1); g.fill();
      }
      break;
    }
    case 'claypit': {
      g.fillStyle = '#c98a62'; g.beginPath(); g.ellipse(x0 + 41, y0 + 39, 17, 13, 0, 0, 7); g.fill();
      g.fillStyle = '#a7653f'; g.beginPath(); g.ellipse(x0 + 41, y0 + 41, 12, 8.5, 0, 0, 7); g.fill();
      g.fillStyle = '#8f5233'; g.beginPath(); g.ellipse(x0 + 41, y0 + 43, 7, 4.5, 0, 0, 7); g.fill();
      block(g, x0 + 7, y0 + 7, 22, 20, 7, roof, wall);
      door(g, x0 + 15, y0 + 20, 6, 7);
      g.fillStyle = '#b97a54'; g.beginPath(); g.moveTo(x0 + 8, y0 + 55); g.quadraticCurveTo(x0 + 16, y0 + 38, x0 + 26, y0 + 55); g.fill();
      if (working) { const d = Math.max(0, Math.sin(t * 4)); worker(g, x0 + 41, y0 + 40 + d * 1.5, '#8a6a4a'); g.strokeStyle = '#6b5a4a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0 + 43, y0 + 38 + d); g.lineTo(x0 + 47, y0 + 42 + d * 2.5); g.stroke(); }
      break;
    }
    case 'lumber': {
      block(g, x0 + 7, y0 + 8, 30, 26, 9, roof, '#ead2ae');
      door(g, x0 + 18, y0 + 25, 8, 9);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) {
        const lx = x0 + 38 + k * 7 + r * 3.5, ly = y0 + 52 - r * 6;
        g.fillStyle = '#9b6a44'; rr(g, lx - 3, ly - 12, 6.5, 14, 3); g.fill();
        circ(g, lx + .2, ly + 1, 3.2, '#d9b48a'); circ(g, lx + .2, ly + 1, 1.3, '#b98d62');
      }
      // chopping stump
      circ(g, x0 + 15, y0 + 48, 5, '#a37550'); circ(g, x0 + 15, y0 + 48, 3.4, '#dcb98f');
      if (working) {
        worker(g, x0 + 24, y0 + 47, '#7f9c5a');
        const a = -1.9 + Math.pow(Math.abs(Math.sin(t * 2.4)), 3) * 1.5;
        g.save(); g.translate(x0 + 22, y0 + 45); g.rotate(a); g.strokeStyle = '#8a6a4a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -9); g.stroke(); g.fillStyle = '#9aa4aa'; rr(g, -1, -11, 4, 3.5, .8); g.fill(); g.restore();
      }
      break;
    }
    case 'fishery': {
      block(g, x0 + 8, y0 + 8, 30, 24, 9, roof, wall);
      door(g, x0 + 19, y0 + 23, 8, 9);
      g.strokeStyle = '#9a7a5c'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x0 + 42, y0 + 14); g.lineTo(x0 + 42, y0 + 50); g.moveTo(x0 + 56, y0 + 14); g.lineTo(x0 + 56, y0 + 50); g.moveTo(x0 + 41, y0 + 20); g.lineTo(x0 + 57, y0 + 20); g.stroke();
      for (let k = 0; k < 3; k++) { g.fillStyle = GOODS.fish.c; g.beginPath(); g.ellipse(x0 + 45 + k * 4.5, y0 + 27, 1.8, 4.5, working ? Math.sin(t * 1.7 + k) * .25 : 0, 0, 7); g.fill(); }
      g.fillStyle = '#e9e1cf'; rr(g, x0 + 10, y0 + 44, 26, 10, 5); g.fill();
      g.strokeStyle = '#b9ad95'; g.lineWidth = 1; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x0 + 13 + k * 6, y0 + 45); g.lineTo(x0 + 13 + k * 6, y0 + 53); g.stroke(); }
      break;
    }
    case 'sheep': {
      g.strokeStyle = '#b48f66'; g.lineWidth = 2; rr(g, x0 + 7, y0 + 24, W0 - 14, H0 - 31, 8); g.stroke();
      block(g, x0 + 9, y0 + 6, 24, 18, 7, roof, wall);
      for (let k = 0; k < 4; k++) {
        const sx = x0 + 18 + k * 9 + Math.sin(t * .6 + k * 2) * 2, sy = y0 + 36 + (k % 2) * 9 + Math.cos(t * .5 + k) * 1.5;
        g.fillStyle = 'rgba(70,55,35,.15)'; g.beginPath(); g.ellipse(sx + 1, sy + 3, 5, 3, 0, 0, 7); g.fill();
        circ(g, sx, sy, 4.6, '#fbf8f1'); circ(g, sx - 2.5, sy - 1, 3, '#fbf8f1'); circ(g, sx + 4, sy - .5, 2, '#5b4b42');
      }
      break;
    }
    case 'vineyard': {
      for (let r = 0; r < 4; r++) {
        g.strokeStyle = '#86a35a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x0 + 10, y0 + 30 + r * 7); g.lineTo(x0 + 54, y0 + 30 + r * 7); g.stroke();
        for (let k = 0; k < 6; k++) circ(g, x0 + 13 + k * 7.5, y0 + 31 + r * 7, 1.9, GOODS.grapes.c);
      }
      block(g, x0 + 30, y0 + 6, 24, 18, 7, roof, wall);
      if (working) { const u = (t * .12) % 2, row = (t * .06 | 0) % 3; worker(g, x0 + 12 + (u < 1 ? u : 2 - u) * 40, y0 + 34 + row * 7, '#a56c8f'); }
      break;
    }
    case 'mine': case 'colliery': {
      const ore = b.kind === 'mine' ? '#9a7f78' : '#3b3838';
      g.fillStyle = '#b8a48e'; g.beginPath(); g.moveTo(x0 + 6, y0 + 40); g.quadraticCurveTo(x0 + 24, y0 + 2, x0 + 44, y0 + 40); g.closePath(); g.fill();
      g.fillStyle = '#a28e78'; g.beginPath(); g.moveTo(x0 + 26, y0 + 40); g.quadraticCurveTo(x0 + 34, y0 + 14, x0 + 44, y0 + 40); g.closePath(); g.fill();
      g.fillStyle = '#5c4a3a'; rr(g, x0 + 16, y0 + 24, 16, 16, 7); g.fill();
      g.fillStyle = '#2f2722'; rr(g, x0 + 19, y0 + 27, 10, 13, 5); g.fill();
      g.fillStyle = '#8a6a4a'; g.fillRect(x0 + 15, y0 + 23, 18, 3);
      g.strokeStyle = '#7d6a58'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 + 21, y0 + 40); g.lineTo(x0 + 21, y0 + 58); g.moveTo(x0 + 27, y0 + 40); g.lineTo(x0 + 27, y0 + 58); g.stroke();
      const cy = y0 + 46 + (working ? Math.sin(t * 1.5) * 4 : 0);
      g.fillStyle = '#6b6f76'; rr(g, x0 + 17.5, cy, 13, 8, 2); g.fill(); circ(g, x0 + 21, cy + 2, 2.4, ore); circ(g, x0 + 26, cy + 1.5, 2.6, ore);
      for (let k = 0; k < 5; k++) circ(g, x0 + 44 + (k % 3) * 5, y0 + 52 - ((k / 3) | 0) * 4, 3.4, k % 2 ? shade(ore, .15) : ore);
      break;
    }
    case 'quarry': {
      g.fillStyle = '#ecd7a6'; g.beginPath(); g.ellipse(x0 + 40, y0 + 42, 18, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#e1c48a'; g.beginPath(); g.moveTo(x0 + 26, y0 + 48); g.quadraticCurveTo(x0 + 38, y0 + 26, x0 + 52, y0 + 48); g.fill();
      block(g, x0 + 7, y0 + 7, 22, 20, 7, roof, wall);
      door(g, x0 + 15, y0 + 20, 6, 7);
      g.strokeStyle = '#8a6a4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 12, y0 + 54); g.lineTo(x0 + 22, y0 + 40); g.stroke();
      g.fillStyle = '#7d8a96'; rr(g, x0 + 20, y0 + 36, 6, 5, 1.5); g.fill();
      if (working) {
        worker(g, x0 + 44, y0 + 44, '#c9a060');
        const a = -.6 + Math.pow(Math.abs(Math.sin(t * 2)), 4) * 1.6;
        g.save(); g.translate(x0 + 41, y0 + 42); g.rotate(-a); g.strokeStyle = '#8a6a4a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, -3); g.stroke(); g.strokeStyle = '#7d8a96'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-9.5, -6); g.quadraticCurveTo(-8, -3, -6.5, .5); g.stroke(); g.restore();
      }
      break;
    }
    case 'saltworks': {
      // shallow evaporation pans with white crusts
      for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) {
        const px = x0 + 30 + k * 14, py = y0 + 30 + r * 13;
        g.fillStyle = '#b9d3de'; rr(g, px, py, 12, 10, 3); g.fill();
        g.fillStyle = 'rgba(255,255,255,.85)'; rr(g, px + 2, py + 2, 8 - ((r + k) % 2) * 3, 6, 2); g.fill();
      }
      block(g, x0 + 7, y0 + 7, 20, 18, 7, roof, wall);
      door(g, x0 + 14, y0 + 18, 6, 7);
      g.fillStyle = '#fbfbf8'; g.beginPath(); g.moveTo(x0 + 8, y0 + 56); g.quadraticCurveTo(x0 + 17, y0 + 36, x0 + 27, y0 + 56); g.fill();
      g.strokeStyle = '#d7dde0'; g.lineWidth = 1; g.stroke();
      g.strokeStyle = '#8a6a4a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0 + 34, y0 + 26); g.lineTo(x0 + 44, y0 + 12); g.stroke();
      g.fillStyle = '#8a6a4a'; rr(g, x0 + 40, y0 + 9, 9, 3, 1); g.fill();
      if (working) { const u = (Math.sin(t * .9) + 1) / 2, wx = x0 + 32 + u * 22, wy = y0 + 41.5; worker(g, wx, wy - 3, '#7fa6b8'); g.strokeStyle = '#8a6a4a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(wx, wy - 2); g.lineTo(wx + 5, wy + 4); g.stroke(); g.beginPath(); g.moveTo(wx + 3, wy + 5); g.lineTo(wx + 7, wy + 3); g.stroke(); }
      break;
    }
    case 'dairy': {
      g.strokeStyle = '#b48f66'; g.lineWidth = 2; rr(g, x0 + 7, y0 + 26, W0 - 14, H0 - 33, 8); g.stroke();
      block(g, x0 + 8, y0 + 4, 28, 22, 8, roof, '#f3e6e0');
      door(g, x0 + 18, y0 + 18, 8, 8, '#a0473d');
      g.fillStyle = '#eef2f4'; rr(g, x0 + 42, y0 + 6, 11, 20, 5); g.fill(); circ(g, x0 + 47.5, y0 + 8, 5.5, '#a9c4d6');
      for (let k = 0; k < 3; k++) {
        const sx = x0 + 18 + k * 12 + Math.sin(t * .4 + k * 2) * 2, sy = y0 + 40 + (k % 2) * 8;
        g.fillStyle = 'rgba(70,55,35,.15)'; g.beginPath(); g.ellipse(sx + 1, sy + 3, 6, 3, 0, 0, 7); g.fill();
        g.fillStyle = '#fbf8f1'; rr(g, sx - 6, sy - 3.5, 11, 7, 3.5); g.fill();
        circ(g, sx - 2, sy - 1, 1.8, '#4b3f3a'); circ(g, sx + 2, sy + 1.2, 1.5, '#4b3f3a');
        circ(g, sx + 6, sy - 1, 2.5, '#e9b6a8');
      }
      break;
    }
    case 'dock':
    case 'harbour': {
      const D = DIRS[b.dir];
      g.fillStyle = '#b48d68'; rr(g, x0 + 2, y0 + 2, W0 - 4, H0 - 4, 8); g.fill();
      g.strokeStyle = '#9b7554'; g.lineWidth = 1;
      for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(x0 + 2 + k * 7.5, y0 + 3); g.lineTo(x0 + 2 + k * 7.5, y0 + H0 - 3); g.stroke(); }
      block(g, x0 + 8, y0 + 8, 26, 22, 8, roof, wall);
      door(g, x0 + 17, y0 + 22, 8, 8);
      g.strokeStyle = '#d9a441'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0 + 46, y0 + 54); g.lineTo(x0 + 46, y0 + 16); g.lineTo(x0 + 58 - D[0] * 2, y0 + 12); g.stroke();
      g.lineWidth = 1; g.strokeStyle = '#6b5a4a'; g.beginPath(); g.moveTo(x0 + 57, y0 + 12); g.lineTo(x0 + 57, y0 + 24 + Math.sin(t) * 2); g.stroke();
      g.fillStyle = '#c8473a'; rr(g, x0 + 54, y0 + 24 + Math.sin(t) * 2, 6, 5, 1); g.fill();
      for (let k = 0; k < 3; k++) circ(g, x0 + 12 + k * 7, y0 + 50, 3, '#7d6a58');
      break;
    }
    case 'mast': {
      g.fillStyle = '#d6d0c3'; rr(g, x0 + 3, y0 + 3, W0 - 6, H0 - 6, 10); g.fill();
      g.strokeStyle = '#f4f1ea'; g.lineWidth = 2; g.beginPath(); g.arc(x0 + W0 / 2, y0 + H0 / 2 + 6, 17, 0, 7); g.stroke();
      block(g, x0 + 6, y0 + 36, 18, 18, 6, roof, wall);
      g.fillStyle = '#7d6a58'; rr(g, x0 + 38, y0 + 8, 5, 44, 2); g.fill();
      g.fillStyle = '#5b4b3c'; circ(g, x0 + 40.5, y0 + 8, 4, '#5b4b3c');
      g.fillStyle = '#c8473a'; g.beginPath(); g.moveTo(x0 + 43, y0 + 10); g.lineTo(x0 + 52 + Math.sin(t * 2) * 1.5, y0 + 13); g.lineTo(x0 + 43, y0 + 16); g.fill();
      break;
    }
    case 'pump': {
      g.fillStyle = '#d6d0c3'; rr(g, x0 + 3, y0 + 3, W0 - 6, H0 - 6, 9); g.fill();
      block(g, x0 + 6, y0 + 26, 24, 22, 8, roof, wall);
      // round tank with bands
      g.fillStyle = 'rgba(40,35,25,.18)'; g.beginPath(); g.ellipse(x0 + 46, y0 + 46, 14, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#9fb3c2'; rr(g, x0 + 33, y0 + 14, 26, 32, 7); g.fill();
      g.fillStyle = '#b9cad6'; g.beginPath(); g.ellipse(x0 + 46, y0 + 15, 13, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#7f93a3'; g.fillRect(x0 + 33, y0 + 26, 26, 2.5); g.fillRect(x0 + 33, y0 + 36, 26, 2.5);
      // valve wheel, turning while liquid flows
      const on = b.link && S.links.find(l => l.id === b.link)?.veh.state === 'go';
      g.save(); g.translate(x0 + 18, y0 + 16); g.rotate(on ? t * 2 : 0);
      g.strokeStyle = '#c8473a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.moveTo(0, -6); g.lineTo(0, 6); g.stroke();
      g.restore();
      break;
    }
    case 'cablecar': {
      g.fillStyle = '#d9d2c4'; rr(g, x0 + 4, y0 + 4, W0 - 8, H0 - 8, 8); g.fill();
      block(g, x0 + 8, y0 + 20, 48, 30, 11, roof, wall);
      door(g, x0 + 28, y0 + 41, 8, 9);
      g.fillStyle = '#7d6a58'; g.fillRect(x0 + 30, y0 + 2, 4, 24);
      g.save(); g.translate(x0 + 32, y0 + 8); g.rotate(working || (b.link && S.links.find(l => l.id === b.link)?.veh.state === 'go') ? t * 3 : 0);
      circ(g, 0, 0, 7, '#5b5f66'); circ(g, 0, 0, 4.5, '#d9d2c4'); g.fillStyle = '#5b5f66'; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.fillRect(-.8, 0, 1.6, 6); }
      g.restore();
      break;
    }
    case 'bakery': case 'kitchen': case 'weaver': case 'workshop': case 'winery': case 'smelter': case 'toolsmith': case 'glassworks': case 'creamery':
    case 'pottery': case 'papermill': case 'curing': case 'lampworks': default: {
      if (isGather(b.kind)) { drawGatherer(g, b, x0, y0, K, roof, wall, working, t); break; }
      block(g, x0 + 7, y0 + 9, 50, 36, 13, roof, wall);
      // chimney
      g.fillStyle = '#c9b9a5'; rr(g, x0 + 44, y0 + 4, 7, 12, 2); g.fill(); g.fillStyle = '#a9998a'; rr(g, x0 + 43, y0 + 3, 9, 3, 1.5); g.fill();
      door(g, x0 + 28, y0 + 35, 9, 10);
      win(g, x0 + 14, y0 + 37); win(g, x0 + 44, y0 + 37);
      if (working && (b.kind === 'bakery' || b.kind === 'kitchen' || b.kind === 'smelter' || b.kind === 'glassworks')) { g.fillStyle = `rgba(255,190,90,${.45 + Math.sin(t * 6 + b.y) * .15})`; rr(g, x0 + 14, y0 + 37, 5, 4, 1.5); g.fill(); rr(g, x0 + 44, y0 + 37, 5, 4, 1.5); g.fill(); }
      // awning
      if (b.kind === 'bakery' || b.kind === 'kitchen') {
        for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#fbf3e4' : roof; rr(g, x0 + 9 + k * 9.2, y0 + 31, 9.2, 4, 1.5); g.fill(); }
      }
      // sign with product color
      g.fillStyle = 'rgba(70,55,35,.18)'; g.beginPath(); g.arc(x0 + 17, y0 + 54, 5.5, 0, 7); g.fill();
      circ(g, x0 + 16, y0 + 52, 5.5, '#fff'); circ(g, x0 + 16, y0 + 52, 3.6, GOODS[K.out].c);
      if (b.kind === 'winery') { for (let k = 0; k < 2; k++) { circ(g, x0 + 44 + k * 9, y0 + 54, 4.2, '#8b5e3c'); circ(g, x0 + 44 + k * 9, y0 + 54, 2.4, '#a77650'); } }
      if (b.kind === 'weaver') { circ(g, x0 + 46, y0 + 54, 3.5, GOODS.cloth.c); circ(g, x0 + 53, y0 + 54, 3.5, '#f4c7d8'); if (working) { g.fillStyle = '#8a6a4a'; rr(g, x0 + 22, y0 + 47, 1.5, 10, .6); g.fill(); rr(g, x0 + 33, y0 + 47, 1.5, 10, .6); g.fill(); g.fillStyle = shade(GOODS.cloth.c, .1); g.fillRect(x0 + 23.5, y0 + 51, 9.5, 5); circ(g, x0 + 24.5 + (Math.sin(t * 5) + 1) * 4, y0 + 50, 1.3, '#b9543f'); } }
      if (b.kind === 'smelter' || b.kind === 'glassworks') {
        g.fillStyle = b.kind === 'smelter' ? '#6b6f76' : '#7fc9c0'; rr(g, x0 + 36, y0 + 44, 18, 12, 6); g.fill();
        g.fillStyle = working ? `rgb(255,${160 + Math.sin(t * 8 + b.x) * 25 | 0},80)` : '#4a4040'; rr(g, x0 + 41, y0 + 49, 8, 5, 2.5); g.fill();
      }
      if (b.kind === 'toolsmith') {
        g.fillStyle = '#5b5f66'; rr(g, x0 + 40, y0 + 50, 14, 4, 1.5); g.fill(); rr(g, x0 + 44, y0 + 53, 6, 4, 1); g.fill();
        if (working) {
          const ph = (t * 2.2) % 1, up = ph < .7 ? ph / .7 : 1 - (ph - .7) / .3;
          g.fillStyle = '#3d362f'; rr(g, x0 + 45, y0 + 41 - up * 6, 5, 3, 1); g.fill(); g.fillStyle = '#8a6a4a'; g.fillRect(x0 + 49.5, y0 + 42 - up * 6, 5, 1.2);
          if (ph > .95 || ph < .1) for (let k = 0; k < 4; k++) { g.fillStyle = '#ffc861'; g.fillRect(x0 + 47 + Math.cos(k * 1.7) * 5 * (ph < .1 ? ph * 10 : .2), y0 + 49 - Math.abs(Math.sin(k * 1.7)) * 5 * (ph < .1 ? ph * 10 : .2), 1.2, 1.2); }
        }
      }
      if (b.kind === 'pottery' && working) { circ(g, x0 + 27, y0 + 52, 4, '#9a7a5c'); g.save(); g.translate(x0 + 27, y0 + 52); g.rotate(t * 8); g.fillStyle = GOODS.pottery.c; g.fillRect(-1, -3.2, 2, 2.4); g.restore(); }
      if (b.kind === 'pottery') for (let k = 0; k < 3; k++) { const px = x0 + 40 + k * 6.5; g.fillStyle = shade(GOODS.pottery.c, k * .12); g.beginPath(); g.ellipse(px, y0 + 54, 3, 4, 0, 0, 7); g.fill(); g.fillRect(px - 1.5, y0 + 48.5, 3, 2); }
      if (b.kind === 'papermill') { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#ece4cc' : '#fbf7ea'; rr(g, x0 + 38, y0 + 56 - k * 2.4, 16, 2.6, .8); g.fill(); } g.save(); g.translate(x0 + 8, y0 + 42); g.rotate(working ? t * 2 : 0); g.fillStyle = '#7d6a58'; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.fillRect(-1, 0, 2, 7); } g.restore(); }
      if (b.kind === 'curing') { g.strokeStyle = '#8a6a4a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0 + 38, y0 + 47); g.lineTo(x0 + 56, y0 + 47); g.stroke(); for (let k = 0; k < 4; k++) { g.fillStyle = GOODS.saltfish.c; g.beginPath(); g.ellipse(x0 + 40.5 + k * 4.5, y0 + 52, 1.7, 4.2, 0, 0, 7); g.fill(); } }
      if (b.kind === 'lampworks') for (let k = 0; k < 2; k++) { const lx = x0 + 44 + k * 9, ly = y0 + 52; g.fillStyle = '#5b5f66'; rr(g, lx - 3.5, ly - 6, 7, 2, 1); g.fill(); g.fillStyle = working ? '#ffd36a' : GOODS.lanterns.c; rr(g, lx - 3, ly - 4, 6, 7, 2); g.fill(); g.fillStyle = '#5b5f66'; g.fillRect(lx - 3.5, ly + 3, 7, 1.5); }
      if (b.kind === 'creamery') for (let k = 0; k < 2; k++) { circ(g, x0 + 44 + k * 9, y0 + 54, 4.2, '#ffdd55'); g.fillStyle = '#f0c63a'; g.beginPath(); g.moveTo(x0 + 44 + k * 9, y0 + 54); g.arc(x0 + 44 + k * 9, y0 + 54, 4.2, -.3, .5); g.fill(); }
      break;
    }
    case 'kiln': {
      block(g, x0 + 6, y0 + 8, 24, 22, 8, roof, wall);
      g.fillStyle = 'rgba(70,55,35,.18)'; g.beginPath(); g.arc(x0 + 43, y0 + 36, 15, 0, 7); g.fill();
      circ(g, x0 + 42, y0 + 33, 15, '#c9694c'); circ(g, x0 + 39, y0 + 29, 9, '#d98466');
      g.fillStyle = working ? `rgb(255,${150 + Math.sin(t * 9) * 20 + Math.sin(t * 13.7) * 15 | 0},70)` : '#6f3b2c'; g.beginPath(); g.arc(x0 + 42, y0 + 44, 5, Math.PI, 0); g.lineTo(x0 + 47, y0 + 47); g.lineTo(x0 + 37, y0 + 47); g.fill();
      for (let k = 0; k < 3; k++) { g.fillStyle = GOODS.bricks.c; rr(g, x0 + 9 + k * 7, y0 + 46, 6, 4, 1); g.fill(); rr(g, x0 + 12 + k * 7, y0 + 41, 6, 4, 1); g.fill(); }
      break;
    }
    case 'sawmill': {
      block(g, x0 + 6, y0 + 9, 52, 28, 10, roof, '#f1dfc4');
      const a = working ? t * 6 : 0;
      g.save(); g.translate(x0 + 21, y0 + 46); g.rotate(a);
      circ(g, 0, 0, 7, '#b9c2c8'); g.fillStyle = '#8a959c'; for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillRect(6, -1, 2.5, 2); }
      circ(g, 0, 0, 2, '#6c767c'); g.restore();
      for (let k = 0; k < 3; k++) { g.fillStyle = GOODS.planks.c; rr(g, x0 + 34, y0 + 42 + k * 4, 20, 3.2, 1); g.fill(); }
      break;
    }
    case 'depot': {
      g.fillStyle = '#ddd5c4'; rr(g, x0 + 6, y0 + 42, 52, 16, 4); g.fill();
      block(g, x0 + 6, y0 + 6, 52, 38, 14, roof, '#eef0f3', false);
      g.strokeStyle = shade(roof, .25); g.lineWidth = 1.2;
      for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x0 + 6 + k * 8.7, y0 + 8); g.lineTo(x0 + 6 + k * 8.7, y0 + 22); g.stroke(); }
      const n = LV.trucks[b.lvl - 1], dw = Math.min(14, 44 / n - 3);
      for (let k = 0; k < Math.min(n, 3); k++) {
        const dx = x0 + 12 + k * (dw + 4) * (3 / Math.min(n, 3)) * .9;
        g.fillStyle = '#c3c9d0'; rr(g, dx, y0 + 31, 12, 12, 2); g.fill();
        g.strokeStyle = '#a7aeb6'; g.lineWidth = .8; for (let r = 1; r < 4; r++) { g.beginPath(); g.moveTo(dx + 1, y0 + 31 + r * 3); g.lineTo(dx + 11, y0 + 31 + r * 3); g.stroke(); }
      }
      // parked trucks peek
      const home = ghost ? 0 : S.trucks.filter(tr => tr.depot === b.id && tr.state === 'home').length;
      for (let k = 0; k < Math.min(home, 4); k++) drawTruckShape(g, x0 + 14 + k * 11, y0 + 52, -Math.PI / 2, roof, null, .9, .8, { reefer: b.reefer });
      break;
    }
    case 'survey': drawSurvey(g, b, t, x0, y0); break;
    case 'roadcrew': drawRoadCrew(g, b, t, x0, y0); break;
    case 'watch': drawWatch(g, b, t, x0, y0); break;
    case 'lighthouse': drawLighthouse(g, b, t, x0, y0); break;
    case 'warehouse': {
      block(g, x0 + 5, y0 + 7, 54, 40, 15, roof, '#eef3ef', false);
      g.strokeStyle = shade(roof, .22); g.lineWidth = 1.4;
      for (let k = 1; k < 7; k++) { g.beginPath(); g.moveTo(x0 + 5 + k * 7.7, y0 + 9); g.lineTo(x0 + 5 + k * 7.7, y0 + 30); g.stroke(); }
      door(g, x0 + 22, y0 + 36, 20, 11, '#b8c4c0');
      break;
    }
    case 'station': {
      g.fillStyle = '#d9d2c4'; rr(g, x0 + 4, y0 + 4, W0 - 8, H0 - 8, 8); g.fill();
      g.fillStyle = '#e9e3d6'; rr(g, x0 + 8, y0 + 40, W0 - 16, 12, 3); g.fill();
      block(g, x0 + 10, y0 + 8, 44, 22, 9, roof, wall);
      door(g, x0 + 28, y0 + 22, 8, 8);
      win(g, x0 + 15, y0 + 23); win(g, x0 + 44, y0 + 23);
      g.fillStyle = '#7d6a58'; g.fillRect(x0 + 52, y0 + 36, 2, 12); circ(g, x0 + 53, y0 + 35, 4, '#fff'); g.strokeStyle = '#7d6a58'; g.lineWidth = 1; g.beginPath(); g.arc(x0 + 53, y0 + 35, 4, 0, 7); g.stroke();
      break;
    }
    case 'airport': {
      g.fillStyle = '#d6d0c3'; rr(g, x0 + 4, y0 + 4, W0 - 8, H0 - 8, 10); g.fill();
      g.fillStyle = '#8d8f96'; rr(g, x0 + 8, y0 + 56, W0 - 16, 20, 8); g.fill();
      g.strokeStyle = '#f4f1ea'; g.lineWidth = 2; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(x0 + 16, y0 + 66); g.lineTo(x0 + W0 - 16, y0 + 66); g.stroke(); g.setLineDash([]);
      block(g, x0 + 10, y0 + 10, 44, 34, 13, roof, '#eef0f4', false);
      g.strokeStyle = shade(roof, .25); g.lineWidth = 1.2; g.beginPath(); g.arc(x0 + 32, y0 + 33, 14, Math.PI, 0); g.stroke();
      block(g, x0 + 66, y0 + 14, 16, 30, 18, '#e9e4da', '#f7f3ec', false);
      circ(g, x0 + 74, y0 + 18, 8, '#7fb5d6'); circ(g, x0 + 72, y0 + 16, 3, '#bfe0f0');
      break;
    }
    case 'park': drawParkTile(g, x0, y0, t); break;
    case 'town': {
      if (b.site) { drawSite(g, b, t); break; }
      const T = TOWNS[b.town];
      g.fillStyle = '#ede3cc'; rr(g, x0 - 2, y0 - 2, W0 + 4, H0 + 4, 10); g.fill();
      block(g, x0 + 6, y0 + 12, 52, 40, 15, T.pal[0], wall);
      block(g, x0 + 24, y0 + 2, 16, 26, 10, shade(T.pal[0], -.1), wall);
      circ(g, x0 + 32, y0 + 21, 4.2, '#fff'); g.strokeStyle = '#7a6656'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 32, y0 + 21); g.lineTo(x0 + 32, y0 + 18.5); g.moveTo(x0 + 32, y0 + 21); g.lineTo(x0 + 34, y0 + 21); g.stroke();
      door(g, x0 + 27, y0 + 42, 10, 10);
      win(g, x0 + 12, y0 + 44); win(g, x0 + 47, y0 + 44);
      g.fillStyle = '#7a6656'; g.fillRect(x0 + 49, y0 - 8, 1.5, 22);
      g.fillStyle = T.pal[1]; g.beginPath(); g.moveTo(x0 + 50.5, y0 - 8); g.lineTo(x0 + 50.5 + 10 + Math.sin(t * 3) * 1.5, y0 - 5); g.lineTo(x0 + 50.5, y0 - 2); g.fill();
      break;
    }
  }
  if (ghost || b.kind === 'town') return;
  drawLevelExtras(g, b, x0, y0, W0, H0, t);
  drawStalled(g, b, x0, y0, W0, H0);
  drawScaffold(g, b, x0, y0, W0, H0, t);
  // level pips
  for (let k = 1; k < b.lvl; k++) { circ(g, x0 + 9 + (k - 1) * 7, y0 + H0 - 8, 3, '#fff'); circ(g, x0 + 9 + (k - 1) * 7, y0 + H0 - 8, 2, '#f0b429'); }
  // stock crates near entrance
  const crates = [];
  if (isGather(b.kind) || isMake(b.kind)) for (let k = 0; k < Math.min(b.out, 18); k++) crates.push(GOODS[K.out].c); // 45.B2: a second layer stacks on top as the store fills
  else if (b.kind === 'warehouse') for (const gname in b.store) for (let k = 0; k < Math.min(Math.round(b.store[gname]), 12) && crates.length < 15; k++) crates.push(GOODS[gname].c);
  else if (isPort(b.kind)) { for (const o of [b.sendQ, b.recv]) for (const gname in o) for (let k = 0; k < Math.floor(o[gname]) && crates.length < 12; k++) crates.push(GOODS[gname].c); }
  if (crates.length) {
    // the pile sits on the building's own free yard (found once per look by crateSpot), not over its drawing
    const sp = crateSpot(b), n = sp.c * sp.r, bx = x0 + sp.x, by = y0 + sp.y + (sp.l - 1) * 3.2;
    // the front row fills first, so a small stock sits on the ground at the front; drawn back to front
    for (let layer = 0; layer * n < crates.length; layer++) for (let row = 0; row < sp.r; row++) for (let col = 0; col < sp.c; col++) {
      const k = layer * n + (sp.r - 1 - row) * sp.c + col; if (k >= crates.length) continue;
      const cx = bx + 3 + col * 6.5 + layer * 1.2, cy = by + 3 + row * 6.5 - layer * 3.2;
      g.fillStyle = 'rgba(60,45,30,.25)'; rr(g, cx - 2.5, cy - 1.5, 6, 6, 1.5); g.fill();
      g.fillStyle = crates[k]; rr(g, cx - 3, cy - 3, 6, 6, 1.5); g.fill();
      if (crates[k] === GOODS.wool.c) { g.strokeStyle = '#cfc6b5'; g.lineWidth = .8; g.stroke(); }
    }
  }
}
function drawLot(g, b, x0, y0, W0, H0) {
  g.fillStyle = 'rgba(80,70,40,.10)'; rr(g, x0 + 3, y0 + 5, W0 - 6, H0 - 6, 10); g.fill();
  g.fillStyle = b.kind === 'farm' || b.kind === 'sheep' || b.kind === 'vineyard' || b.kind === 'dairy' ? '#e6e3bf' : b.kind === 'mine' || b.kind === 'colliery' ? '#ddd3c2' : b.kind === 'saltworks' ? '#e8ecee' : '#efe7d3';
  rr(g, x0 + 3, y0 + 3, W0 - 6, H0 - 6, 10); g.fill();
  g.strokeStyle = '#d8cbad'; g.lineWidth = 1.5; g.stroke();
}
// where a building's stock pile goes (bug fix, point 115): the drawing is painted once (with level 3 pips) next
// to its bare lot, and the pile goes where it covers the least of the drawing (pixels that aren't bare
// lot, plus three for an edge, so flat roof or wall costs less than a door or window); it tries a few pile shapes (3 × 3, 4 × 2, 3 × 2, 2 × 3; full stock stacks in layers) so a
// cramped workshop still finds its strip of yard. Ties go to the spot nearest the entrance. Cached per kind / size /
// facing (docks draw their crane by facing). Result: top-left corner in pixels from the building's corner,
// columns, rows and the most layers (for 18 crates).
const CRATE_SHAPES = [[3, 3], [4, 2], [3, 2], [2, 3], [5, 2], [6, 2], [4, 3]], crateSpots = new Map();
const crateBox = (c, r) => { const l = Math.ceil(18 / (c * r)); return { l, w: Math.ceil(c * 6.5 + .5 + (l - 1) * 1.2), h: Math.ceil(r * 6.5 + 1 + (l - 1) * 3.2) }; };
function crateSpot(b) {
  const key = b.kind + b.w + 'x' + b.h + 'd' + b.dir;
  let sp = crateSpots.get(key);
  if (!sp) { try { sp = findCrateSpot(b); } catch (e) { sp = null; } if (!sp) { const B = crateBox(3, 3); sp = { x: b.w * TS - B.w - 6, y: b.h * TS - B.h - 6, c: 3, r: 3, l: B.l }; } crateSpots.set(key, sp); }
  return sp;
}
function findCrateSpot(b0) {
  const W0 = b0.w * TS, H0 = b0.h * TS, K = KINDS[b0.kind];
  const b = { kind: b0.kind, x: 0, y: 0, w: b0.w, h: b0.h, dir: b0.dir, lvl: 3, state: 'idle', id: 0, color: b0.color || K.roof, out: 0, inp: {}, store: {}, sendQ: {}, recv: {} };
  const mk = () => { const c = document.createElement('canvas'); c.width = W0; c.height = H0; return c.getContext('2d', { willReadFrequently: true }); };
  const ga = mk(), gl = mk();
  drawBuilding0(ga, b, 0, true); // level extras (fence, flower bed) are decoration a pile may stand on
  for (let k = 1; k < b.lvl; k++) circ(ga, 9 + (k - 1) * 7, H0 - 8, 3, '#fff');
  drawLot(gl, b, 0, 0, W0, H0);
  const A = ga.getImageData(0, 0, W0, H0).data, L = gl.getImageData(0, 0, W0, H0).data;
  // cost per pixel: 1 if it isn't bare lot, +1 if it is an edge in the drawing; summed-area table for quick boxes
  const sc = new Float64Array((W0 + 1) * (H0 + 1)), v = (x, y) => (y * W0 + x) * 4;
  for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
    const i = v(x, y); let p = 0;
    if (!(L[i + 3] === 255 && A[i] === L[i] && A[i + 1] === L[i + 1] && A[i + 2] === L[i + 2])) p++;
    for (const j of [x + 1 < W0 ? v(x + 1, y) : -1, y + 1 < H0 ? v(x, y + 1) : -1]) if (j >= 0 && Math.abs(A[i] - A[j]) + Math.abs(A[i + 1] - A[j + 1]) + Math.abs(A[i + 2] - A[j + 2]) > 40) { p++; break; }
    sc[(y + 1) * (W0 + 1) + x + 1] = p + sc[y * (W0 + 1) + x + 1] + sc[(y + 1) * (W0 + 1) + x] - sc[y * (W0 + 1) + x];
  }
  const sum = (x, y, w, h) => sc[(y + h) * (W0 + 1) + x + w] - sc[y * (W0 + 1) + x + w] - sc[(y + h) * (W0 + 1) + x] + sc[y * (W0 + 1) + x];
  const [ex, ey] = entrance(0, 0, b.w, b.h, b.dir, false), fx = (ex + .5) * TS, fy = (ey + .5) * TS;
  let best = null, bc = Infinity;
  for (const [c, r] of CRATE_SHAPES) {
    const B = crateBox(c, r);
    for (let y = 5; y + B.h <= H0 - 4; y++) for (let x = 5; x + B.w <= W0 - 5; x++) {
      const top = (B.l - 1) * 3.2 | 0; // the upper layers only show near full stock: what they cover counts a quarter
      const cost = sum(x, y + top, B.w, B.h - top) + sum(x, y, B.w, top) * .25 + (B.l - 2) * 4 + Math.hypot(x + B.w / 2 - fx, y + B.h / 2 - fy) * .02;
      if (cost < bc) { bc = cost; best = { x, y, c, r, l: B.l }; }
    }
  }
  return best;
}
// house shapes (45.B4): picked from the plot seed; level 3+ towns build taller houses more often
function houseShape(p, lvl) {
  const h = hash2(p.x * 5 + 1, p.y * 11 + 3);
  if (lvl >= 3 && h < .3) return 'tall';
  return h < .35 ? 'plain' : h < .55 ? 'ell' : h < .72 ? 'cottage' : h < .86 ? 'shop' : 'tall';
}
function drawHouse(g, p, t, lvl) {
  const cx = (p.x + .5) * TS, cy = (p.y + .5) * TS, w = 18 + p.s * 5, d = 17 + p.s * 3;
  // pop-in (45.B5): grows with a little bounce and a dust puff
  let sc = 1;
  if (p.onR) {
    const u = (t - p.onR) / .45;
    if (u < 0) return;
    if (u < 1) sc = 1 + Math.sin(u * Math.PI) * .18 - (1 - u) * (1 - u) * .9;
    else { if (!p.puffed) { p.puffed = 1; for (let k = 0; k < 5; k++) addFX({ type: 'dust', x: cx + (Math.random() - .5) * w, y: cy + d / 2 - 2, vx: (Math.random() - .5) * 14, vy: -4 - Math.random() * 4, r: 2.4, life: .8 }); } p.onR = 0; }
  }
  if (sc !== 1) { g.save(); g.translate(cx, cy + d / 2); g.scale(sc, sc); g.translate(-cx, -cy - d / 2); }
  const kind = houseShape(p, lvl || 1), wall = '#fbf3e4';
  // zoomed out to the icon view a house is a few pixels: shadow, wall and roof as three plain rectangles
  if (cam.z < ICON_Z && sc === 1) {
    const tall = kind === 'tall', ww = kind === 'cottage' ? w * .8 : tall ? w * .82 : w, dd = d + (tall ? 4 : 0), top = cy - d / 2 - (tall ? 4 : 0), H = tall ? 11 : 6;
    g.fillStyle = 'rgba(70,55,35,.18)'; g.fillRect(cx - ww / 2 + 2, top + 4, ww + 1, dd);
    g.fillStyle = wall; g.fillRect(cx - ww / 2, top + dd - H - 4, ww, H + 4);
    g.fillStyle = p.c; g.fillRect(cx - ww / 2 - 1.5, top, ww + 3, dd - H);
    return;
  }
  if (kind === 'ell') {
    block(g, cx - w / 2, cy - d / 2, w * .62, d, 6, p.c, wall);
    block(g, cx - w / 2 + w * .5, cy - d / 2 + d * .35, w * .5, d * .65, 5, shade(p.c, -.08), wall);
    door(g, cx - w / 2 + 4, cy + d / 2 - 6, 4, 5); hwin(g, cx + w * .12, cy + d / 2 - 7, p.s);
  } else if (kind === 'cottage') {
    const ww = w * .8;
    g.fillStyle = '#a9cf86'; rr(g, cx - w / 2 - 1, cy + d / 2 - 3, w + 2, 6, 3); g.fill();
    circ(g, cx - w / 2 + 2, cy + d / 2, 1.6, '#f2a6b8'); circ(g, cx + w / 2 - 2, cy + d / 2 + 1, 1.6, '#f4d36a');
    block(g, cx - ww / 2, cy - d / 2, ww, d - 2, 5, p.c, wall);
    door(g, cx - 2, cy + d / 2 - 8, 4, 5); if (cam.z > .75) hwin(g, cx + ww / 2 - 6.5, cy + d / 2 - 9, p.s);
  } else if (kind === 'shop') {
    block(g, cx - w / 2, cy - d / 2, w, d, 7, p.c, wall);
    const aw = shade(p.c, -.18);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#fbf3e4' : aw; g.fillRect(cx - w / 2 + 1 + k * (w - 2) / 4, cy + d / 2 - 9, (w - 2) / 4, 3); }
    win(g, cx - w / 2 + 3, cy + d / 2 - 5.5); door(g, cx + 2, cy + d / 2 - 6, 4, 5);
  } else if (kind === 'tall') {
    const ww = w * .82;
    block(g, cx - ww / 2, cy - d / 2 - 4, ww, d + 4, 11, p.c, wall);
    win(g, cx - ww / 2 + 2.5, cy + d / 2 - 10); win(g, cx + ww / 2 - 7.5, cy + d / 2 - 10);
    door(g, cx - 2, cy + d / 2 - 5, 4, 5);
  } else {
    block(g, cx - w / 2, cy - d / 2, w, d, 6, p.c, wall);
    door(g, cx - 2, cy + d / 2 - 6, 4, 5); hwin(g, cx - w / 2 + 2.5, cy + d / 2 - 7, p.s); hwin(g, cx + w / 2 - 7.5, cy + d / 2 - 7, (p.s * 7) % 1);
  }
  if (p.s > .6 && kind !== 'shop') {
    const chx = cx + w / 2 - 5, chy = cy - d / 2 - 2 - (kind === 'tall' ? 4 : 0);
    g.fillStyle = '#c9b9a5'; rr(g, chx - 2, chy, 4, 6, 1); g.fill();
    // 118.4: a lazy curl of chimney smoke, drawn from the clock (no particles)
    if (cam.z > .6 && sc === 1) for (let k = 0; k < 3; k++) {
      const u = (t * .35 + p.s * 5 + k / 3) % 1;
      g.fillStyle = `rgba(250,248,244,${.55 * (1 - u) * smooth(0, .12, u)})`;
      g.beginPath(); g.arc(chx + u * 7 + Math.sin(u * 6 + p.s * 9) * 1.5, chy - 1 - u * 15, 1.8 + u * 3, 0, 7); g.fill();
    }
  }
  if (sc !== 1) g.restore();
}
// 118.2: fuller trees. One description of a tree's shapes, used live (drawn per tree, back to front) and
// batched for the zoomed-out composites. `E(layer, colour, kind, a..)` gets each shape: kind 'c' circle
// (x, y, r), 'e' ellipse (x, y, rx, ry), 'p' pine tier (x, y, w, r), 'r' rect (x, y, w, h)
const LEAF = [['#76ad62', '#86ba6c', '#6ba35c'], ['#d9893e', '#e2ad48', '#c9663c']];
function treeShapes(tr, snow, E) {
  const r = tr.r, x = tr.x, y = tr.y;
  E(0, 'rgba(60,80,40,.2)', 'e', x + 2.5, y + r * .72, r * 1.05, r * .5);
  if (tr.pine) {
    const c = tr.s < .5 ? '#4f8f6a' : '#5c9a72', R = r * 1.05;
    E(1, '#7a5a3e', 'r', x - 1.2, y + R * .3, 2.4, R * .45);
    for (let k = 0; k < 3; k++) {
      const yy = y + R * .1 - k * R * .42, ww = R * (1.02 - k * .26);
      E(2 + k, k === 0 ? shade(c, -.1) : k === 1 ? c : shade(c, .13), 'p', x, yy, ww, R * .78);
      if (snow) E(5, 'rgba(255,255,255,.85)', 's', x, yy, ww, R * .78);
    }
    return;
  }
  const c = LEAF[treeAutumn && !snow ? 1 : 0][tr.s < .33 ? 0 : tr.s < .66 ? 1 : 2], cy = y - r * .2, f = tr.s * 6.28;
  E(1, '#8a6748', 'r', x - 1.3, y + r * .2, 2.6, r * .5);
  E(2, shade(c, -.14), 'c', x, cy + r * .12, r * .95);
  E(3, c, 'c', x - r * .42, cy - r * .02, r * .6);
  E(3, c, 'c', x + r * .4 + Math.cos(f) * r * .06, cy + r * .02, r * .58);
  E(3, c, 'c', x + Math.sin(f) * r * .08, cy - r * .42, r * .64);
  E(4, snow ? '#f4f6f6' : shade(c, .2), 'c', x - r * .28, cy - r * .55, r * .34);
  if (!snow && cam.z > .7 && tr.s > .82) E(5, tr.s > .91 ? '#f07a6a' : '#fbe7a8', 'c', x + r * .3, cy - r * .2, 1.3); // the odd apple or blossom
}
function shapeTo(p, k, a, b, c, d) {
  if (k === 'c') { p.moveTo(a + c, b); p.arc(a, b, c, 0, 7); }
  else if (k === 'e') { p.moveTo(a + c, b); p.ellipse(a, b, c, d, 0, 0, 7); }
  else if (k === 'r') p.rect(a, b, c, d);
  else if (k === 'p') { p.moveTo(a - c, b + d * .45); p.quadraticCurveTo(a, b + d * .7, a + c, b + d * .45); p.lineTo(a, b - d * .9); p.closePath(); }
  else if (k === 's') { p.moveTo(a - c * .35, b - d * .3); p.lineTo(a, b - d * .9); p.lineTo(a + c * .35, b - d * .3); p.closePath(); }
}
// 118.4: town plots that have no house yet are gardens: a vegetable patch, a lawn with a hedge and a fruit tree, or a flower bed
function drawGarden(g, p) {
  const h = hash2(p.x * 3 + 7, p.y * 5 + 1); if (h > .7) return;
  const x = p.x * TS, y = p.y * TS, snow = winterAmt() > .5, ox = (hash2(p.y, p.x * 9) - .5) * 8, oy = (hash2(p.x * 9, p.y) - .5) * 8;
  if (h < .25) { // vegetable patch: soil with rows of greens
    const vx = x + 10 + ox, vy = y + 11 + oy;
    g.fillStyle = 'rgba(70,55,35,.12)'; rr(g, vx + 1, vy + 2, 20, 16, 4); g.fill();
    g.fillStyle = snow ? '#ebe8e3' : '#c4a079'; rr(g, vx, vy, 20, 16, 4); g.fill();
    if (!snow) for (let k = 0; k < 3; k++) { g.fillStyle = k % 2 ? '#8cbc68' : '#76a85a'; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(vx + 3.5 + j * 4.3, vy + 3.5 + k * 4.5, 1.6, 0, 7); g.fill(); } }
  } else if (h < .5) { // a fruit tree with a bit of hedge
    if (!snow) { g.fillStyle = '#82b366'; rr(g, x + 6 + ox, y + TS - 11 + oy * .3, 18, 5, 2.5); g.fill(); g.fillStyle = '#95c378'; rr(g, x + 6 + ox, y + TS - 11 + oy * .3, 18, 2.4, 1.2); g.fill(); }
    drawTree(g, { x: x + TS * .55 + ox, y: y + TS * .42 + oy * .5, r: 6, s: .83 + h * .3, pine: false }, snow);
  } else { // flower bed
    g.fillStyle = snow ? '#eceeee' : '#a3c682'; g.beginPath(); g.ellipse(x + TS / 2 + ox, y + TS / 2 + oy, 8, 5.5, 0, 0, 7); g.fill();
    if (!snow) for (let k = 0; k < 8; k++) { const a = k * 2.4 + h * 9, r0 = 1.5 + (k % 3) * 2; g.fillStyle = BOX_FLOWERS[k % 4]; g.beginPath(); g.arc(x + TS / 2 + ox + Math.cos(a) * r0 * 1.3, y + TS / 2 + oy + Math.sin(a) * r0 * .75, 1.3, 0, 7); g.fill(); }
  }
}
function drawTree(g, tr, snow) {
  treeShapes(tr, snow, (l, col, k, a, b, c, d) => { g.fillStyle = col; g.beginPath(); shapeTo(g, k, a, b, c, d); g.fill(); });
}

// the same trees as drawTree, batched into one path per layer and colour (a handful of fills instead of
// several per tree); used for the zoomed-out composites, where a tree is a few pixels and the paint order
// between neighbouring crowns doesn't show
function drawTreesBatched(g, trees, snowAll) {
  const L = [0, 1, 2, 3, 4, 5].map(() => new Map());
  const E = (l, c, k, a, b, cc, d) => { let p = L[l].get(c); if (!p) L[l].set(c, p = new Path2D()); shapeTo(p, k, a, b, cc, d); };
  for (const tr of trees) treeShapes(tr, snowAll || (tr.pine && tr.snowy), E);
  for (const m of L) for (const [c, p] of m) { g.fillStyle = c; g.fill(p); }
}
// upgrade level shows on the lot (45.B3): level 2 adds a fence and a flower bed, level 3 a flagpole
// and a white-painted fence
function drawLevelExtras(g, b, x0, y0, W0, H0, t) {
  if (b.lvl < 2 || isDeco(b.kind)) return;
  g.strokeStyle = b.lvl >= 3 ? '#fbf7ee' : '#b89870'; g.lineWidth = b.lvl >= 3 ? 1.3 : 1;
  g.beginPath();
  for (let k = 0; k <= 6; k++) { const x = x0 + 5 + k * (W0 - 10) / 6; g.moveTo(x, y0 + 4); g.lineTo(x, y0 + 8); }
  g.moveTo(x0 + 5, y0 + 5.5); g.lineTo(x0 + W0 - 5, y0 + 5.5); g.stroke();
  g.fillStyle = '#c9e0a6'; rr(g, x0 + W0 - 17, y0 + H0 - 9, 12, 4, 2); g.fill();
  circ(g, x0 + W0 - 14, y0 + H0 - 7, 1.4, '#ef8a9a'); circ(g, x0 + W0 - 10, y0 + H0 - 7.5, 1.4, '#f4d36a'); circ(g, x0 + W0 - 7, y0 + H0 - 7, 1.4, '#e6edf2');
  if (b.lvl < 3) return;
  g.fillStyle = '#7a6656'; g.fillRect(x0 + W0 - 7, y0 - 6, 1.5, 16);
  g.fillStyle = '#e07b39'; g.beginPath(); g.moveTo(x0 + W0 - 5.5, y0 - 6); g.lineTo(x0 + W0 + 3 + Math.sin(t * 3 + b.id) * 1.2, y0 - 3.5); g.lineTo(x0 + W0 - 5.5, y0 - 1); g.fill();
}
// stalled buildings look washed out, so it shows when zoomed out (45.B6)
function stalledNow(b) {
  if (b.state === 'work' || !(isGather(b.kind) || isMake(b.kind))) return false;
  if (b._stR == null || nowR() - b._stR > .5) { b._stR = nowR(); const st = buildingStatus(b); b._stl = st.t === 'bad' || st.t === 'warn'; }
  return b._stl;
}
function drawStalled(g, b, x0, y0, W0, H0) {
  if (!stalledNow(b)) return;
  g.save(); g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.75)'; rr(g, x0 + 2, y0 + 2, W0 - 4, H0 - 4, 10); g.fill(); g.restore();
  g.fillStyle = 'rgba(235,232,225,.18)'; rr(g, x0 + 2, y0 + 2, W0 - 4, H0 - 4, 10); g.fill();
}
// scaffolding for a moment after building or upgrading (45.B7); it rises, then comes down with a puff
const SCAFFOLD_T = 1.4;
function drawScaffold(g, b, x0, y0, W0, H0, t) {
  const r0 = Math.max(b.bornR || 0, b.upR || 0); if (!r0) return;
  const u = (t - r0) / SCAFFOLD_T;
  if (u < 0 || u >= 1) { if (u >= 1) { b.bornR = b.upR = 0; for (let k = 0; k < 6; k++) addFX({ type: 'dust', x: x0 + 6 + Math.random() * (W0 - 12), y: y0 + H0 - 6, vx: (Math.random() - .5) * 16, vy: -5 - Math.random() * 5, r: 3, life: .9 }); } return; }
  const fresh = b.bornR >= (b.upR || 0), h = (H0 - 8) * Math.min(1, u * 2.2);
  if (fresh) { g.fillStyle = `rgba(239,231,211,${.85 * (1 - smooth(.4, 1, u))})`; rr(g, x0 + 3, y0 + 3, W0 - 6, (H0 - 6) * (1 - u), 8); g.fill(); }
  g.strokeStyle = '#a07a52'; g.lineWidth = 1.4;
  const bot = y0 + H0 - 4, cols = Math.max(2, b.w * 2);
  g.beginPath();
  for (let k = 0; k <= cols; k++) { const x = x0 + 4 + k * (W0 - 8) / cols; g.moveTo(x, bot); g.lineTo(x, bot - h); }
  for (let y = bot; y >= bot - h; y -= 10) { g.moveTo(x0 + 2, y); g.lineTo(x0 + W0 - 2, y); }
  g.moveTo(x0 + 4, bot); g.lineTo(x0 + W0 - 4, bot - h); g.stroke();
  g.fillStyle = '#d9b48a'; for (let y = bot - 10; y >= bot - h; y -= 20) { g.fillRect(x0 + 2, y - 1.5, W0 - 4, 3); }
}

// zoomed far out, buildings become clean flat icons (45.F2): a rounded tile in the roof colour with
// a white rim; towns are drawn as before, their labels carry the names
const ICON_Z = .34;
function drawBuildingIcons(g, vis) {
  const lw = 2.2 / cam.z;
  for (const b of S.bld) {
    if (!vis(b.x, b.y, b.w, b.h)) continue;
    if (b.kind === 'town') { drawBuilding(g, b, 0, false); continue; }
    const K = KINDS[b.kind], c = b.kind === 'depot' ? (b.color || K.roof) : K.roof, x = b.x * TS, y = b.y * TS, w = b.w * TS, h = b.h * TS;
    g.fillStyle = 'rgba(60,45,30,.25)'; rr(g, x + 4, y + 7, w - 6, h - 6, 12); g.fill();
    g.fillStyle = c; rr(g, x + 3, y + 3, w - 6, h - 6, 12); g.fill();
    g.strokeStyle = '#fffaf0'; g.lineWidth = lw; g.stroke();
    const st = (isGather(b.kind) || isMake(b.kind)) && stalledNow(b);
    const mark = K.out ? GOODS[K.out].c : isPort(b.kind) ? '#fffaf0' : b.kind === 'depot' ? '#fffaf0' : null;
    if (mark) { g.fillStyle = mark; g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * .2, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = lw * .6; g.stroke(); }
    if (st) { g.fillStyle = 'rgba(200,190,180,.6)'; rr(g, x + 3, y + 3, w - 6, h - 6, 12); g.fill(); }
  }
}

// ---------------- vehicles ----------------
// opt.reefer: white insulated box with a blue stripe (45.C1); opt.long: extra box length for bigger trucks
function drawTruckShape(g, x, y, ang, col, cargo, sc, alpha, opt) {
  if (LOWFX) { // low performance mode: three plain rectangles, no shadow or lean
    const ln = opt && opt.long || 0, bx = -8.5 - ln, bw = 11.5 + ln, s = sc || 1, c = Math.cos(ang) * s, sn = Math.sin(ang) * s, m = g.getTransform(), ga = g.globalAlpha;
    g.transform(c, sn, -sn, c, x, y); if (alpha != null) g.globalAlpha = alpha;
    g.fillStyle = opt && opt.reefer ? '#fdfdfb' : '#f6f1e7'; g.fillRect(bx, -4.5, bw, 9);
    if (cargo && GOODS[cargo.g]) { g.fillStyle = GOODS[cargo.g].c; g.fillRect(bx + 1, -3.5, bw - 2, 7); }
    g.fillStyle = col; g.fillRect(3, -4.5, 6, 9);
    g.setTransform(m); g.globalAlpha = ga; return;
  }
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(sc || 1, sc || 1);
  if (alpha != null) g.globalAlpha = alpha;
  const ln = opt && opt.long || 0, bx = -8.5 - ln, bw = 11.5 + ln;
  g.fillStyle = 'rgba(40,35,25,.22)'; rr(g, -7 - ln, -3.5, 17 + ln, 9, 3); g.fill();
  // lean (45.C2): the body rolls toward the outside of a turn over its shadow
  if (opt && opt.lean) { g.translate(0, -opt.lean * 1.6); g.transform(1, 0, -opt.lean * .12, 1, 0, 0); }
  if (opt && opt.reefer) {
    g.fillStyle = '#fdfdfb'; rr(g, bx, -4.8, bw, 9.6, 2); g.fill();
    g.strokeStyle = 'rgba(90,110,130,.45)'; g.lineWidth = .6; g.stroke();
    g.fillStyle = '#4f8fd6'; g.fillRect(bx + .6, -.9, bw - 1.2, 1.8);
    g.fillStyle = '#9fc9ee'; rr(g, bx + 1.2, -3.8, 2.4, 2, .6); g.fill();
  } else {
    g.fillStyle = '#f6f1e7'; rr(g, bx, -4.5, bw, 9, 2.5); g.fill();
    if (cargo) {
      g.fillStyle = GOODS[cargo.g].c;
      const n = Math.min(4 + (ln > 0 ? 2 : 0), Math.ceil(cargo.n / 2)), cols = ln > 0 ? 3 : 2, cw = (bw - 2) / cols;
      for (let k = 0; k < n; k++) { rr(g, bx + 1 + (k % cols) * cw, -3.5 + ((k / cols) | 0) * 3.6, cw - .6, 3.2, 1); g.fill(); }
      if (cargo.g === 'wool') { g.strokeStyle = '#cbbfae'; g.lineWidth = .6; g.strokeRect(bx + 1, -3.5, bw - 2, 6.8); }
    }
  }
  g.fillStyle = col; rr(g, 3, -4.5, 6, 9, 3); g.fill();
  g.fillStyle = '#cfe8f4'; rr(g, 6.6, -3.3, 1.8, 6.6, .9); g.fill();
  g.restore();
}
// how long the truck box is, by truck research tier (45.C1)
const truckLong = () => S.research.trucks3 ? 5 : S.research.trucks2 ? 2.5 : 0;
// wagon look by cargo (45.C4): open hoppers for bulk, round tanks for liquids, covered vans for the rest
const BULK = new Set(['coal', 'ore', 'sand', 'clay', 'stone', 'salt', 'peat', 'logs', 'waste']);
const wagonKind = gs => !gs.length ? 'van' : gs.every(g => isLiquid(g)) ? 'tank' : BULK.has(gs[0]) ? 'open' : 'van';
function trainWagons(v) {
  const list = []; for (const gname in v.cargo) for (let k = 0; k < v.cargo[gname]; k++) list.push(gname);
  const W = [[], [], []]; list.forEach((gname, i) => { const w = (i / 4) | 0; if (w < 3) W[w].push(gname); });
  return W;
}
function drawTrain(g, L, t) {
  const v = L.veh, p = L.poly;
  const movingFwd = vehFwd(v); // facing toward B?
  const sgn = movingFwd ? 1 : -1;
  const W = trainWagons(v);
  for (let k = 3; k >= 0; k--) {
    const [x, y, a] = polyAt(p, v.s - sgn * k * 17);
    if (inMtn(x, y)) continue;
    const ang = a + (sgn < 0 ? Math.PI : 0);
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = 'rgba(40,35,25,.22)'; rr(g, -7, -3, 16, 9, 3); g.fill();
    if (k === 0) {
      g.fillStyle = '#d65b4c'; rr(g, -8, -5, 17, 10, 3.5); g.fill();
      g.fillStyle = '#3f4a56'; rr(g, -7, -3.5, 6, 7, 2); g.fill();
      g.fillStyle = '#2f3438'; circ(g, 3.5, 0, 2.2, '#2f3438');
      g.fillStyle = '#f4c35a'; rr(g, 6, -2.5, 2.5, 5, 1); g.fill();
    } else {
      const gs = W[k - 1], kind = wagonKind(gs);
      if (kind === 'tank') {
        const c = GOODS[gs[0]].c;
        g.fillStyle = '#4a4f57'; rr(g, -7.5, -4, 15, 8, 2); g.fill();
        g.fillStyle = c; rr(g, -7, -4.6, 14, 9.2, 4.6); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, -5.5, -3.6, 11, 2, 1); g.fill();
        g.fillStyle = 'rgba(0,0,0,.25)'; circ(g, 0, 0, 1.4, 'rgba(0,0,0,.25)');
      } else if (kind === 'open') {
        g.fillStyle = '#8a6d52'; rr(g, -7.5, -4.5, 15, 9, 1.5); g.fill();
        g.fillStyle = '#a88a6c'; g.fillRect(-7.5, -.4, 15, .8);
        g.fillStyle = '#5a4838'; rr(g, -6.3, -3.3, 12.6, 6.6, 1); g.fill();
        if (gs.length) { // a heap of lumps, bigger with more load
          const c = GOODS[gs[0]].c, hi = shade(c, .35), m = Math.min(gs.length, 4);
          for (let j = 0; j < 3 + m * 2; j++) { const lx = -5 + ((j * 37) % 11), ly = -2.2 + ((j * 23) % 5) * .9; circ(g, lx, ly, 1.5, c); }
          for (let j = 0; j < m + 1; j++) circ(g, -4 + j * 2.4, -1.2 + (j % 2) * 1.6, .7, hi);
        }
      } else {
        g.fillStyle = '#5f7f9b'; rr(g, -7.5, -4.5, 15, 9, 2.5); g.fill();
        g.fillStyle = '#efe8da'; rr(g, -6.3, -3.3, 12.6, 6.6, 1.5); g.fill();
        for (let c = 0; c < gs.length; c++) { g.fillStyle = GOODS[gs[c]].c; rr(g, -6 + (c % 2) * 6.2, -3 + ((c / 2) | 0) * 3.2, 5.6, 2.8, .8); g.fill(); }
      }
    }
    g.restore();
  }
}
function drawPlane(g, L, t) {
  const v = L.veh, p = L.poly;
  const [x, y, a] = polyAt(p, v.s);
  const goingB = vehFwd(v);
  const ang = a + (goingB ? 0 : Math.PI);
  const edge = stopDist(L);
  const alt = v.state === 'go' ? smooth(0, 120, edge) : 0;
  const sc = .9 + alt * .45;
  g.save(); g.translate(x + 10 * alt, y + 14 * alt); g.rotate(ang); g.scale(sc, sc);
  g.fillStyle = 'rgba(40,35,25,.18)'; planeShape(g); g.restore();
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(sc, sc);
  g.fillStyle = '#fbfaf6'; planeShape(g);
  g.fillStyle = '#7f8fd6'; rr(g, -11, -1.2, 18, 2.4, 1.2); g.fill();
  g.fillStyle = '#cfe8f4'; rr(g, 8, -1.6, 3, 3.2, 1.4); g.fill();
  g.restore();
}
// a plump airship with a gondola; it rises slowly and drifts
function drawAirship(g, L, t) {
  const v = L.veh, p = L.poly;
  const [x, y, a] = polyAt(p, v.s);
  const goingB = vehFwd(v);
  const flip = goingB ? 1 : -1;
  const edge = stopDist(L);
  const alt = v.state === 'go' ? smooth(0, 90, edge) : 0, bob = Math.sin(t * 1.3 + L.id) * 1.5 * alt;
  const ang = Math.atan2(Math.sin(a), Math.cos(a)) * .15 * flip;
  g.fillStyle = `rgba(40,35,25,${.2 - .08 * alt})`; g.beginPath(); g.ellipse(x + 14 * alt, y + 20 * alt, 18 - 3 * alt, 6 - alt, 0, 0, 7); g.fill();
  const asc = .9 + alt * .25; // bigger as it climbs, like planes (45.C5)
  g.save(); g.translate(x, y - 10 * alt + bob); g.rotate(ang); g.scale((flip * Math.sign(Math.cos(a)) || 1) * asc, asc);
  g.fillStyle = '#5b4b3c'; rr(g, -6, 7, 12, 5, 2); g.fill();
  g.strokeStyle = 'rgba(60,50,45,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-4, 7); g.lineTo(-6, 3); g.moveTo(4, 7); g.lineTo(6, 3); g.stroke();
  g.fillStyle = '#b07fc0'; g.beginPath(); g.ellipse(0, -2, 18, 8, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-3, -5, 11, 3, 0, 0, 7); g.fill();
  g.fillStyle = '#8a5aa0'; g.beginPath(); g.moveTo(-15, -2); g.lineTo(-22, -9); g.lineTo(-21, -2); g.lineTo(-22, 5); g.closePath(); g.fill();
  let k = 0; for (const gname in v.cargo) { g.fillStyle = GOODS[gname].c; rr(g, -5 + k * 3.6, 8, 3, 3, .8); g.fill(); if (++k > 2) break; }
  g.restore();
}
// V-shaped wake trailing a boat (45.C3): two arms spreading out behind the stern, fading with distance
function drawWake(g, p, s, dir, len, w0, t) {
  const arms = [[], []];
  for (let d = 0; d <= len; d += 5) {
    const [x, y, a] = polyAt(p, s - dir * d); const nx = -Math.sin(a), ny = Math.cos(a), spread = w0 + d * .32 + Math.sin(t * 5 - d * .35) * .8;
    arms[0].push([x + nx * spread, y + ny * spread]); arms[1].push([x - nx * spread, y - ny * spread]);
  }
  g.lineCap = 'round';
  for (const arm of arms) for (let i = 1; i < arm.length; i++) {
    const u = i / arm.length;
    g.strokeStyle = `rgba(255,255,255,${.55 * (1 - u)})`; g.lineWidth = 2.2 * (1 - u * .5);
    g.beginPath(); g.moveTo(arm[i - 1][0], arm[i - 1][1]); g.lineTo(arm[i][0], arm[i][1]); g.stroke();
  }
  // churned water right behind the stern
  const [sx, sy] = polyAt(p, s - dir * 4);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(sx, sy, 4 + Math.sin(t * 7) * .8, 0, 7); g.fill();
}
function drawShip(g, L, t) {
  if (L.type === 'river') { drawBarge(g, L, t); return; }
  const v = L.veh, p = L.poly;
  const [x, y, a] = polyAt(p, v.s);
  const goingB = vehFwd(v);
  const ang = a + (goingB ? 0 : Math.PI), bob = Math.sin(t * 2 + L.id) * .06;
  if (v.state === 'go') drawWake(g, p, v.s - (goingB ? 1 : -1) * 14, goingB ? 1 : -1, 70, 5, t);
  g.save(); g.translate(x, y); g.rotate(ang + bob);
  g.fillStyle = 'rgba(30,60,80,.2)'; g.beginPath(); g.ellipse(2, 3, 20, 8, 0, 0, 7); g.fill();
  g.fillStyle = '#c8473a'; g.beginPath(); g.moveTo(-17, -7); g.lineTo(11, -7); g.quadraticCurveTo(21, 0, 11, 7); g.lineTo(-17, 7); g.quadraticCurveTo(-20, 0, -17, -7); g.fill();
  g.fillStyle = '#fbf3e4'; g.beginPath(); g.moveTo(-15, -5); g.lineTo(10, -5); g.quadraticCurveTo(17, 0, 10, 5); g.lineTo(-15, 5); g.closePath(); g.fill();
  const list = []; for (const gname in v.cargo) for (let k = 0; k < Math.ceil(v.cargo[gname] / 3); k++) list.push(GOODS[gname].c);
  for (let k = 0; k < Math.min(10, list.length); k++) { g.fillStyle = list[k]; rr(g, -4 + (k >> 1) * 4.2 - 6, -4 + (k & 1) * 4.2, 3.8, 3.8, 1); g.fill(); }
  g.fillStyle = '#5f7f9b'; rr(g, -15, -4, 8, 8, 2); g.fill(); g.fillStyle = '#cfe8f4'; rr(g, -9, -2.5, 1.6, 5, .8); g.fill();
  g.fillStyle = '#3d362f'; rr(g, -13.5, -2, 4, 4, 2); g.fill();
  g.restore();
  if (v.state === 'go' && Math.random() < .08) addFX({ type: 'smoke', x: x - Math.cos(ang) * 12, y: y - Math.sin(ang) * 12 - 4, vx: 2, vy: -7, r: 2.4, life: 1.6 });
}
// a long, flat barge with a little wheelhouse at the stern
function drawBarge(g, L, t) {
  const v = L.veh, p = L.poly;
  const [x, y, a] = polyAt(p, v.s);
  const goingB = vehFwd(v);
  const ang = a + (goingB ? 0 : Math.PI), bob = Math.sin(t * 1.6 + L.id) * .03;
  if (v.state === 'go') drawWake(g, p, v.s - (goingB ? 1 : -1) * 15, goingB ? 1 : -1, 40, 4, t);
  g.save(); g.translate(x, y); g.rotate(ang + bob);
  g.fillStyle = 'rgba(30,60,80,.2)'; g.beginPath(); g.ellipse(2, 3, 19, 7, 0, 0, 7); g.fill();
  g.fillStyle = '#6b4b3a'; rr(g, -17, -6, 34, 12, 5); g.fill();
  g.fillStyle = '#8f6a4e'; rr(g, -15, -4.5, 30, 9, 4); g.fill();
  const list = []; for (const gname in v.cargo) for (let k = 0; k < Math.ceil(v.cargo[gname] / 3); k++) list.push(GOODS[gname].c);
  for (let k = 0; k < Math.min(10, list.length); k++) { g.fillStyle = list[k]; rr(g, -7 + (k >> 1) * 4.2, -4 + (k & 1) * 4.2, 3.8, 3.8, 1); g.fill(); }
  g.fillStyle = '#5f9a6a'; rr(g, -15, -3.5, 7, 7, 2); g.fill(); g.fillStyle = '#e9f2df'; rr(g, -10, -2, 1.5, 4, .7); g.fill();
  g.restore();
}
function drawCable(g, L, t) {
  const p = L.poly, ax = p.X[0], ay = p.Y[0], bx = p.X[p.X.length - 1], by = p.Y[p.Y.length - 1];
  const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.floor(len / (TS * 5)));
  const sag = (u) => Math.sin(u * Math.PI * n) * 0 + Math.sin(Math.PI * ((u * n) % 1)) * 6;
  // pylons
  for (let k = 1; k < n; k++) {
    const u = k / n, x = lerp(ax, bx, u), y = lerp(ay, by, u);
    g.fillStyle = 'rgba(60,50,40,.2)'; g.beginPath(); g.ellipse(x + 3, y + 3, 6, 3, 0, 0, 7); g.fill();
    g.fillStyle = '#7d6a58'; rr(g, x - 2.5, y - 18, 5, 20, 2); g.fill();
    g.fillStyle = '#5b4b3c'; rr(g, x - 7, y - 20, 14, 3, 1.5); g.fill();
  }
  g.strokeStyle = 'rgba(60,50,45,.85)'; g.lineWidth = 1.4;
  for (const off of [-3, 3]) {
    g.beginPath();
    for (let s = 0; s <= 60; s++) { const u = s / 60, x = lerp(ax, bx, u) + off * (by - ay) / len, y = lerp(ay, by, u) - off * (bx - ax) / len - 18 * (1 - Math.abs(u * 2 - 1) ** 8) + sag(u); s ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  // gondola
  const v = L.veh, u = clamp(v.s / L.poly.total, 0, 1), gx = lerp(ax, bx, u) + 3 * (by - ay) / len, gy = lerp(ay, by, u) - 3 * (bx - ax) / len - 18 * (1 - Math.abs(u * 2 - 1) ** 8) + sag(u);
  const sw = Math.sin(t * 2.2) * (v.state === 'go' ? .12 : .03);
  g.save(); g.translate(gx, gy); g.rotate(sw);
  g.strokeStyle = '#3d362f'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 7); g.stroke();
  g.fillStyle = 'rgba(40,35,25,.2)'; rr(g, -7, 9, 16, 12, 4); g.fill();
  g.fillStyle = '#c75b4a'; rr(g, -8, 7, 16, 13, 4); g.fill();
  g.fillStyle = '#cfe8f4'; rr(g, -6, 9, 12, 5, 2); g.fill();
  let k = 0; for (const gname in v.cargo) { g.fillStyle = GOODS[gname].c; rr(g, -6 + k * 4.2, 15, 3.6, 3.6, 1); g.fill(); if (++k > 2) break; }
  g.restore();
}
// is link L's route (plus a margin for vehicles and cables) inside the visible tile window?
function linkVis(L) {
  const p = L.poly; if (!p) return true;
  if (!L._bb || L._bb.p !== p) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < p.X.length; i++) { const x = p.X[i], y = p.Y[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    L._bb = { p, x0: x0 / TS - 3, y0: y0 / TS - 3, x1: x1 / TS + 3, y1: y1 / TS + 3 };
  }
  const b = L._bb; return b.x1 >= VIS.tx0 && b.y1 >= VIS.ty0 && b.x0 <= VIS.tx1 && b.y0 <= VIS.ty1;
}
// pipelines: a buried pipe shows as a steel line with little joints; a pulse runs along while liquid flows
function drawPipes(g, t) {
  for (const L of S.links) {
    if (L.type !== 'pipe' || !linkVis(L)) continue;
    if (!L.sp) { L.sp = new Path2D(); L.poly.X.forEach((x, i) => i ? L.sp.lineTo(x, L.poly.Y[i]) : L.sp.moveTo(x, L.poly.Y[i])); }
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(60,70,80,.25)'; g.lineWidth = 9; g.stroke(L.sp);
    g.strokeStyle = '#8ea3b3'; g.lineWidth = 6; g.stroke(L.sp);
    g.strokeStyle = '#6f8597'; g.lineWidth = 8; g.setLineDash([2, 22]); g.stroke(L.sp); g.setLineDash([]);
    const v = L.veh;
    for (const k in v.flow || {}) {
      const f = v.flow[k]; if (!f || S.t - f.t > 3) continue;
      const fwd = f.to != null ? f.to > +k : +k === 0;
      g.strokeStyle = GOODS[f.g].c; g.globalAlpha = .9; g.lineWidth = 2.6; g.setLineDash([6, 18]); g.lineDashOffset = (fwd ? -1 : 1) * t * 30; g.stroke(L.sp);
    }
    g.restore();
  }
}
function drawSeaRoutes(g, t) {
  for (const L of S.links) {
    if (L.type !== 'sea' && L.type !== 'river' || !linkVis(L)) continue;
    if (!L.sp) { L.sp = new Path2D(); L.poly.X.forEach((x, i) => i ? L.sp.lineTo(x, L.poly.Y[i]) : L.sp.moveTo(x, L.poly.Y[i])); }
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.setLineDash([3, 9]); g.lineCap = 'round'; g.lineDashOffset = -t * 6; g.stroke(L.sp); g.setLineDash([]); g.lineDashOffset = 0;
  }
}
function planeShape(g) {
  rr(g, -13, -3, 26, 6, 3); g.fill();
  g.beginPath(); g.moveTo(1, -2); g.lineTo(-4, -15); g.lineTo(-8, -15); g.lineTo(-5, -2); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(1, 2); g.lineTo(-4, 15); g.lineTo(-8, 15); g.lineTo(-5, 2); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-9, -1); g.lineTo(-13, -7); g.lineTo(-15, -7); g.lineTo(-13, 0); g.lineTo(-15, 7); g.lineTo(-13, 7); g.lineTo(-9, 1); g.closePath(); g.fill();
}

// ---------------- roads & rails ----------------
// roads are cached as one set of paths per terrain chunk (CHUNK x CHUNK tiles): drawRoads strokes only the
// visible chunks, and zoomed out (below COMP_Z) they are baked into the terrain composites instead
let roadCache = { v: -1, ch: new Map(), sig: null };
function roadConns(i) {
  const x = i % MW, y = (i / MW) | 0, c = [];
  for (let d = 0; d < 4; d++) {
    const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (!inb(xx, yy)) continue;
    const k = idx(xx, yy);
    if (roadLink(i, d)) c.push(d);
    else if (entOf[i] && S.occ[k] === entOf[i]) c.push(d);
  }
  return c;
}
function buildRoadCache() {
  const ch = new Map(), cols = Math.ceil(MW / CHUNK), rows = Math.ceil(MH / CHUNK);
  const get = i => { const k = (((i / MW) | 0) / CHUNK | 0) * cols + ((i % MW) / CHUNK | 0); let e = ch.get(k); if (!e) { e = { path: new Path2D(), hw: null, l4: null, fast: null, bridges: [], tunnels: [] }; ch.set(k, e); } return e; };
  for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i]) continue;
    const x = i % MW, y = (i / MW) | 0, cx = (x + .5) * TS, cy = (y + .5) * TS, H = TS / 2;
    const c = roadConns(i), e = get(i), p = e.path;
    if (S.road[i] >= 2) {
      // point 71: four-lane roads (3) and fast lanes (S.fast) get their own paths; arms only towards other multi-lane tiles
      const q = S.road[i] === 3 ? (e.l4 || (e.l4 = new Path2D())) : (e.hw || (e.hw = new Path2D())), cc = c.filter(d => S.road[i + DIRS[d][0] + DIRS[d][1] * MW] >= 2 || entOf[i + DIRS[d][0] + DIRS[d][1] * MW]);
      const seg = (path, cs) => { if (!cs.length) { path.moveTo(cx - .5, cy); path.lineTo(cx + .5, cy); } for (const d of cs) { path.moveTo(cx, cy); path.lineTo(cx + DIRS[d][0] * H, cy + DIRS[d][1] * H); } };
      seg(q, c);
      if (S.fast && S.fast[i]) seg(e.fast || (e.fast = new Path2D()), cc.filter(d => S.fast[i + DIRS[d][0] + DIRS[d][1] * MW]));
    }
    if (W.ter[i] === WATER) e.bridges.push([i, c]);
    if (W.ter[i] === MTN) e.tunnels.push([i, c]);
    if (!c.length) { p.moveTo(cx - .5, cy); p.lineTo(cx + .5, cy); continue; }
    if (c.length === 2 && (c[0] + c[1]) % 2 === 1) {
      const a = DIRS[c[0]], b = DIRS[c[1]];
      p.moveTo(cx + a[0] * H, cy + a[1] * H); p.quadraticCurveTo(cx, cy, cx + b[0] * H, cy + b[1] * H);
      continue;
    }
    for (const d of c) { p.moveTo(cx, cy); p.lineTo(cx + DIRS[d][0] * H, cy + DIRS[d][1] * H); }
  }
  // a signature per chunk of the roads in it and a tile around it, so a composite is only rebuilt where roads changed
  const sig = new Int32Array(cols * rows);
  for (let k = 0; k < cols * rows; k++) {
    const x0 = (k % cols) * CHUNK - 1, y0 = ((k / cols) | 0) * CHUNK - 1; let h = 0;
    for (let y = Math.max(0, y0); y < Math.min(MH, y0 + CHUNK + 2); y++) for (let x = Math.max(0, x0); x < Math.min(MW, x0 + CHUNK + 2); x++) {
      const i = y * MW + x; if (!S.road[i]) continue;
      h = (h * 31 + i * 8 + S.road[i] * 2 + (S.fast && S.fast[i] ? 1 : 0)) | 0; h = (h * 17 + roadConns(i).reduce((m, d) => m | 1 << d, 0)) | 0;
    }
    sig[k] = h;
  }
  roadCache = { v: roadVersion, ch, sig };
}
// ---------------- point 94: bridges ----------------
// point 57: long bridges are wooden until Stone Bridges; short and researched ones are stone
let roadZ = 1; // detail zoom for the road drawing below
const bridgeStone = i => S.research.stonebridge || (typeof isWeakBridge === 'function' && !isWeakBridge(i));
const isWet = (x, y) => inb(x, y) && W.ter[idx(x, y)] === WATER;
// the deck runs along one axis (horizontal unless the road only goes north/south); a junction on water is a square platform
function bridgeAxis(c) { const h = c.includes(1) || c.includes(3), v = c.includes(0) || c.includes(2); return h && v ? 2 : v ? 1 : 0; }
// in local coordinates the deck runs along +x from 0 to TS, y is across (-13..13)
function bridgeFrame(g, i, ax, f) {
  const x = (i % MW) * TS, y = ((i / MW) | 0) * TS;
  g.save(); g.translate(x + TS / 2, y + TS / 2); if (ax === 1) g.rotate(Math.PI / 2); g.translate(-TS / 2, 0); f(); g.restore();
}
function bridgeUnder(g, i, c) {
  const ax = bridgeAxis(c), x = (i % MW) * TS, y = ((i / MW) | 0) * TS, tx = i % MW, ty = (i / MW) | 0;
  // shadow on the water, offset down-right like the buildings
  g.fillStyle = 'rgba(20,55,80,.22)';
  if (ax === 2) { rr(g, x + 4, y + 7, TS, TS, 4); g.fill(); }
  else if (ax === 0) g.fillRect(x, y + TS / 2 - 6, TS, 28);
  else g.fillRect(x + TS / 2 - 6, y + 6, 26, TS);
  // a pier every other tile, with a ripple ring
  if ((tx + ty) % 2 === 0) {
    const stone = bridgeStone(i), px = ax === 1 ? x + TS / 2 + 17 : x + TS / 2 + 3, py = ax === 1 ? y + TS / 2 + 4 : y + TS / 2 + 18;
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(px, py + 3, 9, 3.5, 0, 0, 7); g.stroke();
    g.fillStyle = stone ? '#8d857a' : '#7a5c42'; rr(g, px - 5, py - 6, 10, 9, 2); g.fill();
  }
}
function bridgeDeck(g, i, c) {
  const ax = bridgeAxis(c), stone = bridgeStone(i), base = stone ? '#c9c2b5' : '#c39a70', edge = stone ? '#9c9487' : '#94704f', line = stone ? 'rgba(120,112,100,.55)' : 'rgba(110,78,50,.5)';
  const tx = i % MW, ty = (i / MW) | 0;
  if (ax === 2) { const x = tx * TS, y = ty * TS; g.fillStyle = edge; rr(g, x + 1, y + 1, TS - 2, TS - 2, 4); g.fill(); g.fillStyle = base; rr(g, x + 3, y + 3, TS - 6, TS - 6, 3); g.fill(); return; }
  bridgeFrame(g, i, ax, () => {
    g.fillStyle = edge; g.fillRect(-.5, -14, TS + 1, 28);
    g.fillStyle = base; g.fillRect(-.5, -12, TS + 1, 24);
    if (roadZ > .5) {
      g.strokeStyle = line; g.lineWidth = 1;
      g.beginPath();
      if (stone) { g.moveTo(0, 0); g.lineTo(TS, 0); for (const k of [0, 16]) { g.moveTo(k + 4, -12); g.lineTo(k + 4, 0); g.moveTo(k + 12, 0); g.lineTo(k + 12, 12); } } // stone slabs in a running bond
      else { for (let k = 0; k < TS; k += 5.33) { g.moveTo(k, -12); g.lineTo(k, 12); } g.stroke(); g.beginPath(); g.fillStyle = 'rgba(255,240,210,.18)'; for (let k = 0; k < TS; k += 10.67) g.fillRect(k + .6, -12, 4.2, 24); } // planks across the deck
      g.stroke();
    }
  });
}
function bridgeRails(g, i, c) {
  const ax = bridgeAxis(c); if (ax === 2) return;
  const stone = bridgeStone(i), tx = i % MW, ty = (i / MW) | 0;
  const prev = ax === 0 ? isWet(tx - 1, ty) : isWet(tx, ty - 1), next = ax === 0 ? isWet(tx + 1, ty) : isWet(tx, ty + 1);
  bridgeFrame(g, i, ax, () => {
    const rail = stone ? '#e9e4da' : '#7d5a3c', post = stone ? '#a79f92' : '#5e4330';
    for (const s of [-1, 1]) {
      const yy = s * 14.5;
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, yy + 1.5); g.lineTo(TS, yy + 1.5); g.stroke();
      g.strokeStyle = rail; g.lineWidth = stone ? 3.4 : 2.4; g.beginPath(); g.moveTo(0, yy); g.lineTo(TS, yy); g.stroke();
      if (roadZ > .45) { g.fillStyle = post; for (const k of [0, 16]) { g.beginPath(); g.arc(k, yy, stone ? 2 : 1.6, 0, 7); g.fill(); } }
      // abutments where the bridge meets the bank
      g.fillStyle = post;
      if (!prev) { g.beginPath(); g.arc(1, yy, 3, 0, 7); g.fill(); }
      if (!next) { g.beginPath(); g.arc(TS - 1, yy, 3, 0, 7); g.fill(); }
    }
  });
}
function drawRoads(g) {
  g.lineCap = 'round'; g.lineJoin = 'round'; // later drawing relies on these
  if (roadCache.v !== roadVersion) buildRoadCache();
  const cols = Math.ceil(MW / CHUNK), m = 1; // strokes reach a little past their tile
  // zoomed out, roads are baked into the terrain composites; chunks whose composite isn't built yet draw them live
  if (compOn) {
    const ks = new Set(); for (const k of compMissing) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = k % cols + dx, y = ((k / cols) | 0) + dy; if (x >= 0 && y >= 0 && x < cols && y < TERRAIN.rows) ks.add(y * cols + x); }
    drawRoadChunks(g, [...ks].map(k => roadCache.ch.get(k)).filter(Boolean), cam.z);
    return;
  }
  const cx0 = Math.max(0, Math.floor((VIS.tx0 - m) / CHUNK)), cx1 = Math.floor((VIS.tx1 + m) / CHUNK), cy0 = Math.max(0, Math.floor((VIS.ty0 - m) / CHUNK)), cy1 = Math.floor((VIS.ty1 + m) / CHUNK);
  const es = []; for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1 && cx < cols; cx++) { const e = roadCache.ch.get(cy * cols + cx); if (e) es.push(e); }
  drawRoadChunks(g, es, cam.z);
}
// one chunk's roads; cz is the zoom that picks the level of detail (the composite's own scale when baked)
function drawRoadChunks(g, es, cz) {
  roadZ = cz;
  // each layer across all the chunks before the next, so the outline of one chunk never covers the fill of its neighbour
  const st = k => { for (const e of es) if (e[k]) g.stroke(e[k]); }, any = k => es.some(e => e[k]);
  const each = (k, f) => { for (const e of es) for (const [i, c] of e[k]) f(g, i, c); };
  const paved = S.research.paving;
  // bridges underneath
  each('bridges', bridgeUnder);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // 118.3: a soft verge where the road meets the grass, warm stone paving, wheel ruts on dirt
  g.strokeStyle = 'rgba(70,96,46,.14)'; g.lineWidth = 31; st('path');
  g.strokeStyle = paved ? '#c4b8a2' : '#c9ad82'; g.lineWidth = 24; st('path');
  g.strokeStyle = paved ? '#f3ebdc' : '#e9d6ab'; g.lineWidth = 19.5; st('path');
  if (paved && cz > .55) { g.strokeStyle = 'rgba(196,180,150,.65)'; g.lineWidth = 1.2; g.setLineDash([5, 6]); st('path'); g.setLineDash([]); }
  else if (!paved && cz > .55) { g.strokeStyle = 'rgba(176,146,104,.35)'; g.lineWidth = 12; st('path'); g.strokeStyle = '#e9d6ab'; g.lineWidth = 9; st('path'); }
  each('bridges', bridgeDeck); // point 94: bridges get their own deck over the road
  // highways: wider, darker asphalt with a double centre line
  if (any('hw')) {
    g.strokeStyle = '#8f8a82'; g.lineWidth = 30; st('hw');
    g.strokeStyle = '#a9a49b'; g.lineWidth = 26; st('hw');
    if (cz > .45) { g.strokeStyle = '#f2d16b'; g.lineWidth = 3.4; st('hw'); g.strokeStyle = '#a9a49b'; g.lineWidth = 1.2; st('hw'); }
  }
  // point 71: four-lane roads: wider still, with dashed lane lines either side of the double centre line
  if (any('l4')) {
    g.strokeStyle = '#7f7a72'; g.lineWidth = 36; st('l4');
    g.strokeStyle = '#9d988f'; g.lineWidth = 32; st('l4');
    if (cz > .45) {
      g.strokeStyle = '#f4f1ea'; g.lineWidth = 17; g.setLineDash([6, 7]); st('l4'); g.setLineDash([]);
      g.strokeStyle = '#9d988f'; g.lineWidth = 14.5; st('l4');
      g.strokeStyle = '#f2d16b'; g.lineWidth = 3.4; st('l4'); g.strokeStyle = '#9d988f'; g.lineWidth = 1.2; st('l4');
    }
  }
  // fast lanes: a green-blue band with chevrons
  if (any('fast')) {
    g.strokeStyle = 'rgba(70,170,190,.38)'; g.lineWidth = 22; st('fast');
    if (cz > .45) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.setLineDash([3, 9]); st('fast'); g.setLineDash([]); }
  }
  each('bridges', bridgeRails);
  // tunnels: shade the road where it runs under the mountain
  for (const e of es) for (const [i, c] of e.tunnels) {
    const x = (i % MW) * TS, y = ((i / MW) | 0) * TS;
    g.fillStyle = 'rgba(110,95,80,.55)'; rr(g, x + 1, y + 1, TS - 2, TS - 2, 8); g.fill();
    for (const d of c) {
      const xx = (i % MW) + DIRS[d][0], yy = ((i / MW) | 0) + DIRS[d][1];
      if (W.ter[idx(xx, yy)] === MTN) continue;
      const px = (i % MW + .5 + DIRS[d][0] * .45) * TS, py = (((i / MW) | 0) + .5 + DIRS[d][1] * .45) * TS;
      g.fillStyle = '#6f6358'; g.beginPath(); g.arc(px, py, 9, 0, 7); g.fill();
      g.fillStyle = '#3d362f'; g.beginPath(); g.arc(px, py, 6, 0, 7); g.fill();
    }
  }
}
const inMtn = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return inb(tx, ty) && W.ter[idx(tx, ty)] === MTN; };
function railPath(poly) {
  const p = new Path2D(), portals = [];
  let prev = null;
  for (let i = 0; i < poly.X.length; i++) {
    const m = inMtn(poly.X[i], poly.Y[i]);
    if (!m) { if (prev === false) p.lineTo(poly.X[i], poly.Y[i]); else p.moveTo(poly.X[i], poly.Y[i]); }
    if (prev !== null && m !== prev) {
      const j = m ? i : i - 1, k = m ? i - 1 : i;
      portals.push([poly.X[k], poly.Y[k], Math.atan2(poly.Y[j] - poly.Y[k], poly.X[j] - poly.X[k])]);
    }
    prev = m;
  }
  return { p, portals };
}
function drawPortal(g, x, y, a) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = '#8c7f72'; rr(g, -2, -11, 8, 22, 4); g.fill();
  g.fillStyle = '#3d362f'; rr(g, 0, -7, 6, 14, 3); g.fill();
  g.restore();
}
function drawRails(g) {
  for (const L of S.links) {
    if (L.type !== 'rail' || !linkVis(L)) continue;
    if (!L.rp) L.rp = railPath(L.poly);
    strokeRail(g, L.rp.p, 1);
    for (const [x, y, a] of L.rp.portals) drawPortal(g, x, y, a);
  }
}
function strokeRail(g, p, a) {
  g.save(); g.globalAlpha = a; g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = '#d3c6ae'; g.lineWidth = 15; g.stroke(p);
  g.strokeStyle = '#94735a'; g.lineWidth = 11; g.setLineDash([2.5, 4]); g.stroke(p); g.setLineDash([]);
  g.strokeStyle = '#6e6862'; g.lineWidth = 8; g.globalCompositeOperation = 'source-over'; g.stroke(p);
  g.strokeStyle = '#94735a'; g.lineWidth = 5.5; g.setLineDash([2.5, 4]); g.stroke(p); g.setLineDash([]);
  g.restore();
}
function drawAirRoutes(g, t) {
  for (const L of S.links) {
    if (L.type !== 'air' && L.type !== 'airship' || !linkVis(L)) continue;
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5 / Math.max(.6, cam.z); g.setLineDash([10, 10]); g.lineDashOffset = -t * 12;
    g.beginPath(); L.poly.X.forEach((x, i) => i ? g.lineTo(x, L.poly.Y[i]) : g.moveTo(x, L.poly.Y[i])); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  }
}

// ---------------- particles ----------------
function addFX(o) { FX.push(Object.assign({ age: 0, life: 1 }, o)); }
HOOK.float = (x, y, text, color, type, b) => {
  if (type === 'money') addFX({ type, x, y, text, color, life: 1.6 });
  else if (type === 'crate') addFX({ type, x, y, color, life: .6, fx: b ? (b.x + b.w / 2) * TS : x, fy: b ? (b.y + b.h / 2) * TS : y });
  else if (type === 'puff') for (let k = 0; k < 6; k++) addFX({ type: 'smoke', x: x + (Math.random() - .5) * 10, y: y + (Math.random() - .5) * 10, vx: (Math.random() - .5) * 10, vy: -8 - Math.random() * 6, r: 4, life: .8 });
};
function updateFX(dt) {
  for (let i = FX.length - 1; i >= 0; i--) {
    const f = FX[i]; f.age += dt;
    if (f.age >= f.life) { FX.splice(i, 1); continue; }
    if (f.vx != null) { if (f.gy) f.vy += f.gy * dt; if (f.drag) { f.vx *= Math.exp(-f.drag * dt); f.vy *= Math.exp(-f.drag * dt); } f.x += f.vx * dt; f.y += f.vy * dt; }
  }
}
function drawFX(g) {
  for (const f of FX) {
    const u = f.age / f.life;
    if (f.type === 'smoke') {
      g.fillStyle = `rgba(250,248,244,${.75 * (1 - u)})`; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + u * 1.4), 0, 7); g.fill();
    } else if (f.type === 'dust') {
      g.fillStyle = `rgba(200,176,132,${.55 * (1 - u)})`; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + u * 1.8), 0, 7); g.fill();
    } else if (f.type === 'crate') {
      const x = lerp(f.fx, f.x, u), y = lerp(f.fy, f.y, u) - Math.sin(u * Math.PI) * 14;
      g.fillStyle = f.color; rr(g, x - 3, y - 3, 6, 6, 1.5); g.fill();
    } else if (f.type === 'ring') { // dust ring when a building lands
      g.strokeStyle = `rgba(214,196,160,${.7 * (1 - u)})`; g.lineWidth = 5 * (1 - u) + 1;
      g.beginPath(); g.ellipse(f.x, f.y, f.r * (.6 + u * .7), f.r * (.6 + u * .7) * .75, 0, 0, 7); g.stroke();
    } else if (f.type === 'spark') { // delivery sparkle: a little four-point star
      const s = f.r * (1 - u * .6);
      g.globalAlpha = 1 - smooth(.5, 1, u); g.fillStyle = f.color;
      g.beginPath(); g.moveTo(f.x, f.y - s); g.lineTo(f.x + s * .3, f.y - s * .3); g.lineTo(f.x + s, f.y); g.lineTo(f.x + s * .3, f.y + s * .3); g.lineTo(f.x, f.y + s); g.lineTo(f.x - s * .3, f.y + s * .3); g.lineTo(f.x - s, f.y); g.lineTo(f.x - s * .3, f.y - s * .3); g.closePath(); g.fill();
      g.globalAlpha = 1;
    } else if (f.type === 'confetti') {
      g.save(); g.translate(f.x, f.y); g.rotate(f.rot + f.age * f.spin); g.globalAlpha = 1 - smooth(.7, 1, u);
      g.fillStyle = f.color; g.fillRect(-2.5, -1.5 * Math.abs(Math.cos(f.age * 6 + f.rot)), 5, 3 * Math.abs(Math.cos(f.age * 6 + f.rot)) + .4); g.restore();
    } else if (f.type === 'pulse') { // ring pulse around a town that levelled up
      g.strokeStyle = `rgba(240,180,41,${.8 * (1 - u)})`; g.lineWidth = 4 * (1 - u) + 1;
      g.beginPath(); g.arc(f.x, f.y, f.r * (.3 + u), 0, 7); g.stroke();
    } else if (f.type === 'debris') {
      g.globalAlpha = 1 - smooth(.6, 1, u); g.fillStyle = f.color; rr(g, f.x - 2, f.y - 2, 4, 4, 1); g.fill(); g.globalAlpha = 1;
    }
  }
}
// ---------------- building juice (45.E1), delivery sparkle (45.E2), level-up (45.E3) ----------------
// watched from the renderer: a building id that shows up is new (bounce + dust ring), one that disappears
// was demolished (debris); a town whose level goes up gets confetti. Many changes at once (load, new
// game, retry) count as a reset and make no effects.
const JUICE = { born: new Map(), known: new Map(), lvl: new Map(), init: false };
function watchBuildings(t) {
  const seen = new Set(); let added = [], gone = [];
  for (const b of S.bld) { seen.add(b.id); if (!JUICE.known.has(b.id)) added.push(b); }
  for (const [id, r] of JUICE.known) if (!seen.has(id)) gone.push(r);
  const reset = !JUICE.init || added.length + gone.length > 3;
  for (const b of added) {
    JUICE.known.set(b.id, { x: b.x, y: b.y, w: b.w, h: b.h, c: (KINDS[b.kind] || {}).roof || '#c9b9a5' });
    if (reset || b.kind === 'town') continue;
    JUICE.born.set(b.id, t);
    addFX({ type: 'ring', x: (b.x + b.w / 2) * TS, y: (b.y + b.h / 2 + .2) * TS, r: Math.max(b.w, b.h) * TS * .62, life: .55 });
  }
  for (const r of gone) {
    for (const [id, rr0] of JUICE.known) if (rr0 === r) JUICE.known.delete(id);
    if (reset) continue;
    const cx = (r.x + r.w / 2) * TS, cy = (r.y + r.h / 2) * TS;
    for (let k = 0; k < 10; k++) addFX({ type: 'debris', x: cx + (Math.random() - .5) * r.w * TS * .6, y: cy + (Math.random() - .5) * r.h * TS * .6, vx: (Math.random() - .5) * 70, vy: -30 - Math.random() * 40, gy: 160, drag: 1.5, color: k % 3 ? '#b8a68c' : r.c, life: .7 });
    for (let k = 0; k < 6; k++) addFX({ type: 'smoke', x: cx + (Math.random() - .5) * 20, y: cy + (Math.random() - .5) * 20, vx: (Math.random() - .5) * 16, vy: -10 - Math.random() * 8, r: 6, life: 1 });
  }
  for (const b of S.bld) {
    if (b.kind !== 'town') continue;
    const was = JUICE.lvl.get(b.id); JUICE.lvl.set(b.id, b.lvl);
    if (reset || was == null || b.lvl <= was) continue;
    const cx = (b.x + 1) * TS, cy = (b.y + 1) * TS, cols = ['#f0b429', '#e8735a', '#6fb7d8', '#8cc66b', '#c98ad6', '#fff'];
    addFX({ type: 'pulse', x: cx, y: cy, r: TS * 5, life: 1.2 }); addFX({ type: 'pulse', x: cx, y: cy, r: TS * 3.5, life: .9 });
    for (let k = 0; k < 46; k++) { const a = Math.random() * 6.28, sp = 60 + Math.random() * 110; addFX({ type: 'confetti', x: cx, y: cy - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .6 - 90, gy: 140, drag: 1.8, color: cols[k % cols.length], rot: Math.random() * 6, spin: (Math.random() - .5) * 10, life: 1.6 + Math.random() * .6 }); }
  }
  JUICE.init = true;
}
// scale for a building that was just placed: drops in, squashes, settles
function bounceAt(b, t) {
  const t0 = JUICE.born.get(b.id); if (t0 == null) return null;
  const u = (t - t0) / .45; if (u >= 1 || u < 0) { JUICE.born.delete(b.id); return null; }
  return u < .45 ? [.6 + u / .45 * .5, .6 + u / .45 * .55] : [1 + Math.sin((u - .45) / .55 * Math.PI) * .07 * (1 - u), 1 - Math.sin((u - .45) / .55 * Math.PI) * .1 * (1 - u)];
}
function drawBuildingAnim(g, b, t) {
  const s = bounceAt(b, t);
  if (!s && b.id != null) { drawBuildingSprite(g, b, t); return; } // point 139: sprites at every zoom
  if (!s) { drawBuilding(g, b, t, false); return; }
  const cx = (b.x + b.w / 2) * TS, by = (b.y + b.h) * TS;
  g.save(); g.translate(cx, by); g.scale(s[0], s[1]); g.translate(-cx, -by); drawBuilding(g, b, t, false); g.restore();
}
// zoomed out between the icon view and COMP_Z, each building is drawn from a sprite that is
// repainted every 6th frame (staggered across buildings), so its little animations still run but the
// detailed drawing costs a sixth; a change of shape, level, colour or state repaints it at once
const bSpr = new Map(); let bSprNew = 0;
function drawBuildingSprite(g, b, t) {
  const zd = cam.z * DPR, sc = zd <= .5 ? .5 : zd <= 1 ? 1 : zd <= 1.5 ? 1.5 : 2, M = TS * .75, x0 = b.x * TS - M, y0 = b.y * TS - M, w = b.w * TS + 2 * M, h = b.h * TS + 2 * M;
  const key = b.kind + b.x + ',' + b.y + ',' + b.w + ',' + b.h + ',' + b.dir + (b.mir ? 'm' : '') + b.lvl + (b.color || '') + b.state + (b.lm ? 'L' : '') + sc;
  let e = bSpr.get(b.id);
  if (!e && bSprNew++ > 12) { drawBuilding(g, b, t, false); return; } // a dozen new sprites a frame; the rest draw live until their turn
  if (!e || e.key !== key || (compFrame + b.id) % (LOWFX ? 30 : 6) === 0) {
    if (!e) { if (bSpr.size > S.bld.length * 2 + 20) bSpr.clear(); e = { c: document.createElement('canvas'), key: '' }; bSpr.set(b.id, e); }
    const cw = Math.ceil(w * sc), ch = Math.ceil(h * sc), gg = e.c.getContext('2d');
    if (e.c.width !== cw || e.c.height !== ch) { e.c.width = cw; e.c.height = ch; } else { gg.setTransform(1, 0, 0, 1, 0, 0); gg.clearRect(0, 0, cw, ch); }
    gg.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc); gg.lineCap = 'round'; gg.lineJoin = 'round';
    drawBuilding(gg, b, t, false); e.key = key;
  }
  g.drawImage(e.c, x0, y0, w, h);
}
HOOK.deliver = (b, g, n) => {
  const c = GOODS[g] ? GOODS[g].c : '#fff', cx = (b.x + 1) * TS, cy = (b.y + .5) * TS;
  for (let k = 0; k < Math.min(8, 3 + n); k++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.2, sp = 30 + Math.random() * 40; addFX({ type: 'spark', x: cx + (Math.random() - .5) * 20, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.5, r: 3 + Math.random() * 2.5, color: k % 3 === 2 ? '#fff6c8' : c, life: .7 + Math.random() * .3 }); }
};
function drawFXText() {
  for (const f of FX) {
    if (f.type !== 'money') continue;
    const u = f.age / f.life;
    const [sx, sy] = w2s(f.x, f.y);
    ctx.globalAlpha = 1 - smooth(.6, 1, u);
    ctx.font = '800 13px Nunito, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(f.text, sx, sy - u * 26);
    ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy - u * 26);
    ctx.globalAlpha = 1;
  }
}
let smokeT = 0;
function emitSmoke(dt) {
  if (LOWFX) return;
  smokeT -= dt; if (smokeT > 0) return; smokeT = .25;
  for (const b of S.bld) {
    if (b.state !== 'work') continue;
    let x, y;
    if (isMake(b.kind) && !['kiln', 'sawmill'].includes(b.kind)) { x = b.x * TS + 47.5; y = b.y * TS + 2; }
    else if (b.kind === 'kiln') { x = b.x * TS + 42; y = b.y * TS + 18; }
    else continue;
    if (Math.random() < .5) addFX({ type: 'smoke', x, y, vx: 3 + Math.random() * 3, vy: -9 - Math.random() * 4, r: 2.6 + Math.random(), life: 2 });
  }
  // steam puffs from moving trains (45.C4); a train out of coal puffs thin and grey-brown
  for (const L of S.links) {
    if (L.type !== 'rail' || L.veh.state !== 'go' || !linkVis(L) || Math.random() < .35) continue;
    const [x, y, a] = polyAt(L.poly, L.veh.s); if (inMtn(x, y)) continue;
    const f = vehFwd(L.veh) ? 1 : -1;
    addFX({ type: 'smoke', x: x + Math.cos(a) * 3.5 * f, y: y + Math.sin(a) * 3.5 * f - 5, vx: -Math.cos(a) * 6 * f, vy: -10 - Math.random() * 4, r: L.veh.nofuel ? 1.8 : 3 + Math.random(), life: 1.6 });
  }
}

// ---------------- badges (status icons above buildings) ----------------
function drawBadge(b, st, t) {
  const [sx, sy] = w2s((b.x + b.w / 2) * TS, b.y * TS);
  const bob = Math.sin(t * 3 + b.id) * 1.5;
  const y = sy - 10 + bob;
  let w = 26;
  if (st.icon === 'want') w = 12 + st.g.length * 11;
  ctx.save();
  ctx.shadowColor = 'rgba(60,45,30,.25)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#fffdf8'; rr(ctx, sx - w / 2, y - 10, w, 20, 10); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.translate(sx, y);
  if (st.icon === 'truck') {
    drawTruckShape(ctx, 0, 0, 0, '#9aa3ad', null, 1);
    ctx.strokeStyle = '#e05a4a'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(7, -6); ctx.stroke();
  } else if (st.icon === 'full') {
    ctx.fillStyle = '#f0a13a'; rr(ctx, -6, -3, 12, 9, 2); ctx.fill();
    ctx.fillStyle = '#f0a13a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(5, -4); ctx.lineTo(-5, -4); ctx.fill();
  } else if (st.icon === 'want') {
    st.g.forEach((gname, k) => { const x = -w / 2 + 11 + k * 11; ctx.drawImage(goodIcon(gname, 32), x - 5.5, -5.5, 11, 11); });
  } else if (st.icon === 'busy') {
    drawTruckShape(ctx, -3, 0, 0, '#5b8fd1', null, 1);
    ctx.fillStyle = '#e9a23b'; ctx.font = '900 11px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 9, 0); ctx.textBaseline = 'alphabetic';
  } else if (st.icon === 'spoil') {
    ctx.fillStyle = '#7da34a'; ctx.beginPath(); ctx.ellipse(-2, 0, 7, 4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(9, -4); ctx.lineTo(9, 4); ctx.fill();
    circ(ctx, -5, -1, 1.2, '#2f3a22');
    ctx.strokeStyle = '#7da34a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(-2, -9, -5, -12); ctx.stroke();
  } else if (st.icon === 'fire') {
    ctx.fillStyle = '#e8743a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.quadraticCurveTo(8, -1, 5, 5); ctx.quadraticCurveTo(0, 9, -5, 5); ctx.quadraticCurveTo(-8, -1, 0, -9); ctx.fill();
    ctx.fillStyle = '#f7c64a'; ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(4, 2, 2, 5); ctx.quadraticCurveTo(0, 7, -2, 5); ctx.quadraticCurveTo(-4, 2, 0, -3); ctx.fill();
  } else if (st.icon === 'cave') {
    ctx.fillStyle = '#8a7d70'; ctx.beginPath(); ctx.arc(0, 4, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#3d362f'; ctx.beginPath(); ctx.arc(0, 4, 4.5, Math.PI, 0); ctx.fill();
    circ(ctx, -4, 3, 2, '#b8a48e'); circ(ctx, 2, 2, 2.4, '#a28e78'); circ(ctx, 5, 4, 1.6, '#b8a48e');
  } else if (st.icon === 'snow') {
    ctx.strokeStyle = '#6aa0c8'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); ctx.lineTo(-Math.cos(a) * 7, -Math.sin(a) * 7); ctx.stroke(); }
  } else if (st.icon === 'link') {
    ctx.strokeStyle = '#8a7d70'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke(); ctx.setLineDash([]);
    circ(ctx, -7, 0, 2.5, '#8a7d70'); circ(ctx, 7, 0, 2.5, '#8a7d70');
  }
  ctx.restore();
}

// ---------------- labels ----------------
// point 111: a small "#N" tag on the bottom-left corner of each depot and warehouse
function drawNumTags(vis) {
  if (cam.z < .2) return;
  ctx.font = '900 10px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const b of S.bld) {
    if (!b.num || !vis(b.x, b.y, b.w, b.h)) continue;
    const [sx, sy] = w2s(b.x * TS + 6, (b.y + b.h) * TS - 6), t = '#' + b.num, w = ctx.measureText(t).width + 10;
    ctx.fillStyle = b.kind === 'depot' ? DEPOT_COLOR : KINDS[b.kind].roof; rr(ctx, sx, sy - 14, w, 14, 7); ctx.fill();
    ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(t, sx + w / 2, sy - 6.5);
  }
  ctx.textBaseline = 'alphabetic';
}
// point 83: one locked-chapter marker for town and region labels: a grey pill with a padlock and "Chapter N"
function lockPillW(ch) { ctx.font = '900 10px Nunito, sans-serif'; return ctx.measureText(ch ? 'Chapter ' + ch : 'Coming later').width + 30; }
function drawLockPill(ch, x, cy) {
  const t = ch ? 'Chapter ' + ch : 'Coming later', w = lockPillW(ch);
  ctx.fillStyle = '#a09486'; rr(ctx, x, cy - 8, w, 16, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x + 12, cy - 1.5, 2.6, Math.PI, 0); ctx.stroke(); // shackle
  rr(ctx, x + 8, cy - 1.5, 8, 6, 1.5); ctx.fill(); // body
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, x + 21, cy + .5);
  return w;
}
function drawTownLabels() {
  for (const b of S.bld) {
    if (b.kind !== 'town') continue;
    const T = TOWNS[b.town];
    const [sx, sy] = w2s((b.x + 1) * TS, (b.y - .4) * TS);
    if (sx < -200 || sy < -100 || sx > VW + 200 || sy > VH + 100) continue;
    const locked = !townOpen(b);
    const wants = locked ? [] : townWantsOpen(b); // point 94: no circles for goods you can't make yet
    const con = locked ? 0 : S.contracts.filter(c => c.town === T.id).length;
    ctx.font = '800 14px Nunito, sans-serif';
    const tw = ctx.measureText(T.name).width;
    const star = !locked && lmDone(b) ? 16 : 0;
    const lch = locked ? REGIONS[T.reg].ch : 0, pw = locked ? lockPillW(lch) : 0;
    ctx.font = '800 14px Nunito, sans-serif';
    const w = locked ? tw + 28 + pw : Math.max(tw + 44 + star, wants.length * 14 + 20 + (con ? 22 : 0)), h = locked ? 26 : 40, x = sx - w / 2, y = sy - h - 14;
    ctx.globalAlpha = locked ? .75 : 1;
    ctx.save(); ctx.shadowColor = 'rgba(60,45,30,.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255,252,245,.96)'; rr(ctx, x, y, w, h, 12); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#4b4038'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(T.name, x + 10, y + 12);
    if (locked) { drawLockPill(lch, x + w - pw - 8, y + 12.5); ctx.textAlign = 'center'; }
    else { ctx.fillStyle = '#f0b429'; rr(ctx, x + w - 28, y + 5, 20, 14, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 10px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(b.site ? '⛺' : 'L' + b.lvl, x + w - 18, y + 12.5); }
    if (con) { ctx.fillStyle = '#7f62c9'; rr(ctx, x + w - 26, y + 22, 18, 13, 4); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText('✉' + (con > 1 ? con : ''), x + w - 17, y + 29); }
    if (star) { ctx.fillStyle = '#f0b429'; ctx.font = '900 13px Nunito, sans-serif'; ctx.fillText('★', x + w - 39, y + 12.5); }
    if (!locked && S.events.some(e => e.type === 'festival' && e.town === T.id)) { ctx.font = '13px sans-serif'; ctx.fillText('🎉', x - 2, y - 2); }
    wants.forEach((gname, k) => {
      const cx = x + 13 + k * 14, cy = y + 29, has = (b.stock[gname] || 0) / townCap(b);
      ctx.fillStyle = '#eee5d3'; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, 7); ctx.fill();
      ctx.fillStyle = GOODS[gname].c; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 5.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.0001, has)); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOODS[gname].c === GOODS.wool.c ? '#c9bfae' : GOODS[gname].c; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, 7); ctx.stroke();
    });
    // little pointer
    ctx.fillStyle = 'rgba(255,252,245,.96)'; ctx.beginPath(); ctx.moveTo(sx - 6, y + h); ctx.lineTo(sx + 6, y + h); ctx.lineTo(sx, y + h + 6); ctx.fill();
    ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1;
  }
}
function drawRegionLabels() {
  for (const r in REGIONS) {
    const locked = !regionOpen(+r);
    const a = locked ? Math.max(.25, smooth(1.3, .5, cam.z)) : smooth(.6, .4, cam.z) * .8;
    if (a <= .01) continue;
    const [x, y] = REGIONS[r].lab, [sx, sy] = w2s(x * TS, y * TS);
    if (sx < -300 || sy < -100 || sx > VW + 300 || sy > VH + 100) continue;
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = '900 18px Nunito, sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.strokeText(REGIONS[r].name, sx, sy);
    ctx.fillStyle = locked ? '#5f5a66' : '#5d6b55'; ctx.fillText(REGIONS[r].name, sx, sy);
    if (locked) {
      const pw = lockPillW(REGIONS[r].ch); drawLockPill(REGIONS[r].ch, sx - pw / 2, sy + 16); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    }
    ctx.globalAlpha = 1;
  }
}
// ---------------- overlays: locked regions & winter ----------------
let lockMask = null, lockCh = -1, snowMask = null;
// visible tile window of the current frame (set by render())
const VIS = { tx0: 0, ty0: 0, tx1: 0, ty1: 0 };
// draw a landMask() canvas over the world, only the part that is on screen and not empty
function drawMask(g, m) {
  const B = MASKB, bx0 = Math.max(0, Math.floor(VIS.tx0 / B)), by0 = Math.max(0, Math.floor(VIS.ty0 / B));
  const bx1 = Math.min(m.bw - 1, Math.floor(VIS.tx1 / B)), by1 = Math.min(m.blk.length / m.bw - 1, Math.floor(VIS.ty1 / B));
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) if (m.blk[by * m.bw + bx]) { if (bx < x0) x0 = bx; if (bx > x1) x1 = bx; if (by < y0) y0 = by; if (by > y1) y1 = by; }
  if (x1 < 0) return;
  // a tile of margin so the soft edge isn't cut off
  const sx = Math.max(0, x0 * B - 1), sy = Math.max(0, y0 * B - 1), ex = Math.min(MW, (x1 + 1) * B + 1), ey = Math.min(MH, (y1 + 1) * B + 1);
  g.imageSmoothingEnabled = true;
  g.drawImage(m, sx, sy, ex - sx, ey - sy, sx * TS, sy * TS, (ex - sx) * TS, (ey - sy) * TS);
}

// zoomed out (below COMP_Z), each terrain chunk is drawn from a composite image that already holds
// its trees and the region-lock and survey-fog overlays: one image per chunk instead of thousands
// of tree paths and two map-sized overlays a frame. A composite is rebuilt when a tree in or next
// to its chunk gets covered or freed, the overlays change, or the season turns to winter.
const COMP_Z = .6, COMP_MAX_PX = 16e6; // soft cap: images used this frame are never evicted
const comps = new Map(); // `${k}:${level}` -> { c, sig, src, px }
let compBuilds = 0, compBudget = 2, compMissing = new Set(); // rebuilds this frame, the cap, chunks still waiting
let compPx = 0, treesByChunk = null, compOn = false, compSnow = 0, compFrame = 0, compSeason = 0;
function treeBlocked(tr) { return S.occ[tr.i] || S.road[tr.i] || S.rail[tr.i]; }
function chunkTrees(k) {
  if (!treesByChunk) {
    treesByChunk = new Map();
    for (const tr of W.trees) { const kk = ((tr.y / TS / CHUNK) | 0) * TERRAIN.cols + ((tr.x / TS / CHUNK) | 0); if (!treesByChunk.has(kk)) treesByChunk.set(kk, []); treesByChunk.get(kk).push(tr); }
  }
  // own trees plus the neighbours' trees within a tile of the edge, whose crowns reach in
  const cx = k % TERRAIN.cols, cy = (k / TERRAIN.cols) | 0, x0 = (cx * CHUNK - 1) * TS, y0 = (cy * CHUNK - 1) * TS, x1 = ((cx + 1) * CHUNK + 1) * TS, y1 = ((cy + 1) * CHUNK + 1) * TS, out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= TERRAIN.cols || ny >= TERRAIN.rows) continue;
    const list = treesByChunk.get(ny * TERRAIN.cols + nx); if (!list) continue;
    if (!dx && !dy) { for (const tr of list) out.push(tr); continue; }
    for (const tr of list) if (tr.x > x0 && tr.x < x1 && tr.y > y0 && tr.y < y1) out.push(tr);
  }
  return out;
}
// 45.H4: at any zoom, a full autumn/spring tint and full snow are baked in too, so those seasons
// cost no screen-sized overlay; the tint is applied per pixel, so it follows the painted coast
function compositeChunk(k, l, img) {
  if (!compOn && !compSeason && compSnow !== 2) return img;
  const key = k + ':' + l + (compOn ? 't' : ''), trees = compOn ? chunkTrees(k) : [];
  let sig = ((compOn ? lockCh * 7919 + (typeof fogV === 'number' ? fogV : 0) : 0) * 6 + compSnow + (treeAutumn ? 3 : 0)) * 32 + compSeason;
  for (const tr of trees) if (treeBlocked(tr)) sig = (sig * 31 + tr.i) | 0;
  if (compOn) { if (roadCache.v !== roadVersion) buildRoadCache(); sig = (sig * 31 + roadCache.sig[k] * 4 + (S.research.paving ? 1 : 0) + (S.research.stonebridge ? 2 : 0)) | 0; }
  let e = comps.get(key);
  if (e && e.sig === sig && e.src === img) { e.f = compFrame; comps.delete(key); comps.set(key, e); return e.c; } // keep in LRU order
  // a few rebuilds a frame at most (zooming out across a level asks for every visible chunk at once):
  // until its turn, a chunk shows its old composite or one of another level, else its roads and trees are drawn live
  if (compOn && compBuilds >= compBudget) {
    let alt = e && e.src === img ? e : null;
    for (let d = 1; d < 3 && !alt; d++) for (const ll of [l - d, l + d]) { const a = comps.get(k + ':' + ll + 't'); if (a && !alt) alt = a; }
    if (alt) { alt.f = compFrame; return alt.c; }
    compMissing.add(k); return img;
  }
  compBuilds++;
  const cx = k % TERRAIN.cols, cy = (k / TERRAIN.cols) | 0, x0 = cx * CHUNK, y0 = cy * CHUNK;
  const tw = Math.min(CHUNK, MW - x0), th = Math.min(CHUNK, MH - y0), res = img.width / tw; // px per tile
  const c = e ? e.c : document.createElement('canvas');
  if (e) compPx -= e.px;
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  // tint strength in quarter steps, so a season fading in rebuilds the composites four times instead of drawing an overlay
  if (compSeason) { const st = (compSeason % 10) / 4; tintPixels(g, c.width, c.height, compSeason < 20 ? [236, 168, 72, .24 * st] : [150, 222, 110, .2 * st]); }
  g.imageSmoothingEnabled = true;
  // snow goes under the trees, as it does when drawn live
  if (compSnow === 2) { if (!snowMask) snowMask = makeSnowMask(); g.drawImage(snowMask, x0 - 1, y0 - 1, tw + 2, th + 2, -res, -res, (tw + 2) * res, (th + 2) * res); }
  if (compOn) for (const m of [lockMask, typeof fogMask !== 'undefined' ? fogMask : null]) if (m) g.drawImage(m, x0 - 1, y0 - 1, tw + 2, th + 2, -res, -res, (tw + 2) * res, (th + 2) * res);
  g.setTransform(res / TS, 0, 0, res / TS, -x0 * res, -y0 * res);
  // roads of this chunk and its neighbours (their strokes reach over the edge), at the composite's own scale
  if (compOn) {
    const es = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= TERRAIN.cols || ny >= TERRAIN.rows) continue;
      const re = roadCache.ch.get(ny * TERRAIN.cols + nx); if (re) es.push(re);
    }
    drawRoadChunks(g, es, res / TS);
  }
  drawTreesBatched(g, trees.filter(tr => !treeBlocked(tr)), compSnow > 0);
  e = { c, sig, src: img, px: c.width * c.height, f: compFrame }; comps.delete(key); comps.set(key, e); compPx += e.px;
  for (const [kk, ee] of comps) { if (compPx <= COMP_MAX_PX || ee.f === compFrame) break; comps.delete(kk); compPx -= ee.px; }
  return c;
}
function drawTrees(g, tx0, ty0, tx1, ty1, snowy) {
  if (compOn) { for (const k of compMissing) drawTreesBatched(g, chunkTrees(k).filter(tr => !treeBlocked(tr)), snowy); return; } // the rest is in the terrain composites
  const list = [];
  for (const tr of W.trees) {
    const x = tr.x / TS, y = tr.y / TS;
    if (x < tx0 || x > tx1 || y < ty0 || y > ty1) continue;
    if (!treeBlocked(tr)) list.push(tr);
  }
  // up close each tree is drawn on its own, back to front; further out they are batched by layer (a few fills in all)
  if (cam.z >= 1) for (const tr of list) drawTree(g, tr, snowy || (tr.pine && tr.snowy));
  else drawTreesBatched(g, list, snowy);
}

const makeSnowMask = () => landMask(i => W.ter[i] === WATER ? [255, 255, 255, 0] : [250, 252, 255, W.ter[i] === MTN ? 200 : 150]);
function updateLockMask() {
  const lk = S.chapter + (isFree() ? 100 : 0);
  if (lockCh !== lk) {
    lockCh = lk;
    // soft parchment fog with a little mottling (45.F5)
    lockMask = landMask(i => W.ter[i] !== WATER && W.reg[i] && !regionOpen(W.reg[i]) ? [232 - hash2(i, 7) * 18 | 0, 220 - hash2(i, 7) * 18 | 0, 192 - hash2(i, 7) * 14 | 0, 150 + hash2(i % MW >> 1, (i / MW | 0) >> 1) * 40 | 0] : [232, 220, 192, 0]);
    lockBorder = regionBorders(0);
  }
}
let lockBorder = null;
// border lines between regions as one Path2D; open = 0: only where open land meets locked land; -1: all regions
function regionBorders(open) {
  const P = new Path2D(), land = i => W.ter[i] !== WATER && W.reg[i];
  const edge = (a, b) => land(a) && land(b) && W.reg[a] !== W.reg[b] && (open < 0 || regionOpen(W.reg[a]) !== regionOpen(W.reg[b]));
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y);
    if (x + 1 < MW && edge(i, i + 1)) { P.moveTo((x + 1) * TS, y * TS); P.lineTo((x + 1) * TS, (y + 1) * TS); }
    if (y + 1 < MH && edge(i, i + MW)) { P.moveTo(x * TS, (y + 1) * TS); P.lineTo((x + 1) * TS, (y + 1) * TS); }
  }
  return P;
}
let allBorders = null;
function drawLockBorder(g, t) {
  if (!lockBorder) return;
  g.save(); g.strokeStyle = 'rgba(120,100,80,.55)'; g.lineWidth = Math.max(2, 2.5 / cam.z); g.setLineDash([TS * .5, TS * .5]); g.lineDashOffset = -TS * .25; g.stroke(lockBorder); g.restore();
}
function drawOverlays(g) {
  drawSeasonTint(g);
  if (!compOn) drawMask(g, lockMask);
  drawLockBorder(g);
  const w = winterAmt();
  if (w > 0 && compSnow !== 2) {
    if (!snowMask) snowMask = makeSnowMask();
    g.globalAlpha = w; drawMask(g, snowMask); g.globalAlpha = 1;
  }
}
// autumn and spring tints (45.A3): golden land and orange trees in autumn, fresh green early in spring
let treeAutumn = false, autumnMask = null, springMask = null;
function seasonPh() { const sd = DAY * SEASON_DAYS; return (S.t % (sd * 4)) / sd; }
function autumnAmt() { if (S.winter) return 0; const ph = seasonPh(); return smooth(1.8, 2.1, ph) * (1 - smooth(2.8, 3, ph)); }
function springAmt() { if (S.winter) return 0; const ph = seasonPh(); return smooth(0, .15, ph) * (1 - smooth(.55, .9, ph)); }
// blend a tint into the grassy pixels of an image (not water, rock, snow or sand)
function tintPixels(g, w, h, [tr, tg, tb, k]) {
  const im = g.getImageData(0, 0, w, h), D = im.data;
  for (let o = 0; o < D.length; o += 4) {
    const r = D[o], gg = D[o + 1], b = D[o + 2];
    if (gg - b < 30 || b > r + 20) continue;
    const kk = k * Math.min(1, (gg - b - 30) / 25);
    D[o] = r + (tr - r) * kk; D[o + 1] = gg + (tg - gg) * kk; D[o + 2] = b + (tb - b) * kk;
  }
  g.putImageData(im, 0, 0);
}
function drawSeasonTint(g) {
  let a = autumnAmt(), s = springAmt();
  a = 0; s = 0; // baked into the terrain composites in quarter steps (compositeChunk)
  // skip tiles next to water: the painted coast is wavy, the 1 px per tile mask isn't
  const wet = i => W.ter[i] === WATER, x = i => i % MW;
  const land = (r, gg, b, al) => i => wet(i) || W.ter[i] === MTN || (x(i) > 0 && wet(i - 1)) || (x(i) < MW - 1 && wet(i + 1)) || (i >= MW && wet(i - MW)) || (i < MW * (MH - 1) && wet(i + MW)) ? [r, gg, b, 0] : [r, gg, b, al];
  if (a > 0) { if (!autumnMask) autumnMask = landMask(land(236, 168, 72, 62)); g.globalAlpha = a; drawMask(g, autumnMask); g.globalAlpha = 1; }
  if (s > 0) { if (!springMask) springMask = landMask(land(150, 222, 110, 50)); g.globalAlpha = s; drawMask(g, springMask); g.globalAlpha = 1; }
}
function winterAmt() {
  if (S.winter) return 1; // Endless Winter challenge: snow all game
  const sd = DAY * SEASON_DAYS, ph = (S.t % (sd * 4)) / sd; // 0..4
  return smooth(2.85, 3.05, ph) * (1 - smooth(3.9, 4, ph));
}
let flakes = null;
function drawSnowfall(t) {
  const w = winterAmt(); if (w <= 0) return;
  if (!flakes) { flakes = []; for (let k = 0; k < 90; k++) flakes.push({ x: Math.random(), y: Math.random(), s: .5 + Math.random(), p: Math.random() * 6 }); }
  ctx.fillStyle = `rgba(255,255,255,${.75 * w})`;
  for (const f of flakes) {
    const x = ((f.x * VW + Math.sin(t * .8 + f.p) * 20) % VW + VW) % VW, y = ((f.y * VH + t * 28 * f.s) % VH);
    ctx.beginPath(); ctx.arc(x, y, 1.2 + f.s * 1.3, 0, 7); ctx.fill();
  }
}

let rain = null;
function drawStorm(t) {
  if (!eventOn('storm')) return;
  if (!rain) { rain = []; for (let k = 0; k < 140; k++) rain.push({ x: Math.random(), y: Math.random(), s: .7 + Math.random() * .6 }); }
  ctx.fillStyle = 'rgba(60,80,110,.10)'; ctx.fillRect(0, 0, VW, VH);
  ctx.strokeStyle = 'rgba(220,235,250,.45)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const r of rain) { const x = ((r.x * VW - t * 90 * r.s) % VW + VW) % VW, y = (r.y * VH + t * 420 * r.s) % VH; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12); }
  ctx.stroke();
  // 45.D4: lightning every few seconds, a double flash with a bolt
  if (!bolt.next || t > bolt.next + 5) bolt.next = t + 2 + Math.random() * 3;
  if (t >= bolt.next) {
    bolt.at = t; bolt.next = t + 4 + Math.random() * 6; bolt.pts = [];
    let x = VW * (.15 + Math.random() * .7), y = 0; while (y < VH * .55) { bolt.pts.push([x, y]); x += (Math.random() - .5) * 60; y += 20 + Math.random() * 35; }
  }
  const u = t - bolt.at;
  if (u >= 0 && u < .45) {
    const a = u < .08 ? 1 : u < .14 ? .3 : u < .22 ? .8 : 1 - smooth(.22, .45, u);
    ctx.fillStyle = `rgba(235,240,255,${.35 * a})`; ctx.fillRect(0, 0, VW, VH);
    if (u < .22) { ctx.strokeStyle = `rgba(255,255,255,${.9 * a})`; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.beginPath(); bolt.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
  }
}
const bolt = { next: 0, at: -9, pts: [] };
// ---------------- landmarks ----------------
// the second landmark: a tall tower beside the first, scaffolded while it's being built
function drawLandmark2(g, b, t) {
  if (!b.lm || b.lm.stage !== 2) return;
  const L = LANDMARKS2[TOWNS[b.town].id], x0 = (b.x + 2) * TS + 38, y0 = (b.y - 1) * TS - 6, pal = TOWNS[b.town].pal;
  g.fillStyle = 'rgba(70,55,35,.2)'; g.beginPath(); g.ellipse(x0 + 8, y0 + 56, 11, 4, 0, 0, 7); g.fill();
  if (b.lm.st !== 2) {
    const need = Object.values(L.goods).reduce((a, c) => a + c, 0), got = Object.values(b.lm.got).reduce((a, c) => a + c, 0), u = clamp(got / need, 0, 1);
    g.fillStyle = '#e4d6bd'; rr(g, x0, y0 + 54 - 48 * u, 16, 48 * u + 2, 3); g.fill();
    g.strokeStyle = '#a07a52'; g.lineWidth = 1.2;
    for (let k = 0; k <= 1; k++) { g.beginPath(); g.moveTo(x0 + k * 16, y0 + 56); g.lineTo(x0 + k * 16, y0 + 4); g.stroke(); }
    for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(x0 - 2, y0 + 54 - k * 12); g.lineTo(x0 + 18, y0 + 54 - k * 12); g.stroke(); }
    return;
  }
  block(g, x0, y0 + 18, 16, 38, 10, shade(pal[0], -.15), '#fbf3e4');
  g.fillStyle = '#e9c45a'; g.beginPath(); g.moveTo(x0 - 1, y0 + 20); g.lineTo(x0 + 8, y0 - 2); g.lineTo(x0 + 17, y0 + 20); g.closePath(); g.fill();
  circ(g, x0 + 8, y0 + 30, 4, '#fff'); g.strokeStyle = '#7a6656'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 8, y0 + 30); g.lineTo(x0 + 8 + Math.cos(t) * 3, y0 + 30 + Math.sin(t) * 3); g.stroke();
  g.fillStyle = '#7a6656'; g.fillRect(x0 + 7.5, y0 - 12, 1.2, 11);
  g.fillStyle = pal[1]; g.beginPath(); g.moveTo(x0 + 8.7, y0 - 12); g.lineTo(x0 + 16 + Math.sin(t * 3) * 1.2, y0 - 9.5); g.lineTo(x0 + 8.7, y0 - 7); g.fill();
}
function drawLandmark(g, b, t) {
  const L = lmDef(b), id = TOWNS[b.town].id, x0 = (b.x + 2) * TS + 6, y0 = (b.y - 1) * TS + 6, pal = TOWNS[b.town].pal;
  g.fillStyle = 'rgba(70,55,35,.2)'; g.beginPath(); g.ellipse(x0 + 14, y0 + 44, 18, 6, 0, 0, 7); g.fill();
  if (!lmDone(b)) {
    // scaffolding + progress
    const need = Object.values(L.goods).reduce((a, c) => a + c, 0), got = Object.values(b.lm.got).reduce((a, c) => a + c, 0), u = clamp(got / need, 0, 1);
    g.fillStyle = '#e4d6bd'; rr(g, x0, y0 + 40 - 36 * u, 28, 36 * u + 4, 3); g.fill();
    g.strokeStyle = '#a07a52'; g.lineWidth = 1.4;
    for (let k = 0; k <= 2; k++) { g.beginPath(); g.moveTo(x0 + k * 14, y0 + 44); g.lineTo(x0 + k * 14, y0 + 2); g.stroke(); }
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x0 - 2, y0 + 42 - k * 12); g.lineTo(x0 + 30, y0 + 42 - k * 12); g.stroke(); }
    g.beginPath(); g.moveTo(x0, y0 + 42); g.lineTo(x0 + 28, y0 + 6); g.stroke();
    return;
  }
  if (id === 'millbrook') {
    block(g, x0 + 4, y0 + 18, 20, 26, 16, '#c9694c', '#fbf3e4');
    g.save(); g.translate(x0 + 14, y0 + 16); g.rotate(t * .8); g.fillStyle = '#f6efe0'; g.strokeStyle = '#8a6a4a'; g.lineWidth = 1;
    for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); rr(g, -2.5, 2, 5, 18, 1.5); g.fill(); g.stroke(); } g.restore();
    circ(g, x0 + 14, y0 + 16, 2.5, '#8a6a4a');
  } else if (id === 'ashford') {
    block(g, x0 - 4, y0 + 14, 36, 30, 12, pal[0], '#fbf3e4');
    for (let k = 0; k < 3; k++) { g.fillStyle = '#8a6a52'; g.beginPath(); g.arc(x0 + 3 + k * 11, y0 + 44, 3.5, Math.PI, 0); g.fill(); }
  } else if (id === 'woolhaven' || id === 'vinerest') {
    block(g, x0 + 6, y0 + 2, 16, 42, 30, pal[0], '#f4ecdc');
    if (id === 'woolhaven') { circ(g, x0 + 14, y0 + 20, 5, '#fff'); g.strokeStyle = '#4b4038'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 14, y0 + 20); g.lineTo(x0 + 14 + Math.cos(t * .2) * 3.5, y0 + 20 + Math.sin(t * .2) * 3.5); g.stroke(); }
    else { g.fillStyle = '#d9a441'; g.beginPath(); g.arc(x0 + 14, y0 + 22, 4, Math.PI, 0); g.lineTo(x0 + 18, y0 + 25); g.lineTo(x0 + 10, y0 + 25); g.fill(); }
  } else if (id === 'saltmere') {
    for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#c8473a' : '#fbf8f1'; g.beginPath(); const w0 = 12 - k * 1.2, w1 = 12 - (k + 1) * 1.2; g.moveTo(x0 + 14 - w0 / 2, y0 + 44 - k * 8); g.lineTo(x0 + 14 + w0 / 2, y0 + 44 - k * 8); g.lineTo(x0 + 14 + w1 / 2, y0 + 36 - k * 8); g.lineTo(x0 + 14 - w1 / 2, y0 + 36 - k * 8); g.fill(); }
    const a = (Math.sin(t * 1.5) + 1) / 2; g.fillStyle = `rgba(255,220,120,${.5 + a * .5})`; rr(g, x0 + 9, y0 - 4, 10, 8, 3); g.fill();
    g.fillStyle = 'rgba(255,230,150,.18)'; g.beginPath(); g.moveTo(x0 + 14, y0); g.lineTo(x0 + 14 + Math.cos(t) * 60, y0 + Math.sin(t) * 18 - 6); g.lineTo(x0 + 14 + Math.cos(t) * 60, y0 + Math.sin(t) * 18 + 6); g.fill();
  } else if (id === 'frostholm') {
    g.fillStyle = '#8fc9d8'; g.beginPath(); g.ellipse(x0 + 14, y0 + 36, 16, 8, 0, 0, 7); g.fill();
    g.fillStyle = '#bfe5ee'; g.beginPath(); g.ellipse(x0 + 14, y0 + 35, 11, 5, 0, 0, 7); g.fill();
    block(g, x0 + 2, y0 + 6, 24, 20, 8, pal[0], '#f6eadf');
    for (let k = 0; k < 3; k++) { const u = (t * .4 + k / 3) % 1; g.fillStyle = `rgba(255,255,255,${.6 * (1 - u)})`; circ(g, x0 + 8 + k * 7, y0 + 32 - u * 20, 3 + u * 4, g.fillStyle); }
  } else if (id === 'kingsport') {
    block(g, x0 - 10, y0 + 14, 48, 30, 12, '#7f8fd6', '#fbf6ec');
    block(g, x0 + 7, y0 - 2, 14, 30, 18, '#d9a441', '#fbf6ec');
    for (const dx of [-8, 30]) block(g, x0 + dx, y0 + 4, 8, 24, 14, '#7f8fd6', '#fbf6ec');
    g.fillStyle = '#c8605a'; g.beginPath(); g.moveTo(x0 + 14, y0 - 16); g.lineTo(x0 + 14 + 9 + Math.sin(t * 3) * 1.5, y0 - 13); g.lineTo(x0 + 14, y0 - 10); g.fill();
    g.fillStyle = '#7a6656'; g.fillRect(x0 + 13.3, y0 - 16, 1.4, 14);
  }
}
// ---------------- ghosts ----------------
function tileRect(g, i, fill, stroke) {
  const x = (i % MW) * TS, y = ((i / MW) | 0) * TS;
  g.fillStyle = fill; rr(g, x + 2, y + 2, TS - 4, TS - 4, 7); g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); }
}
// a set of tiles as one merged shape: filled without gaps, outlined only along its outer edges (point 89)
function tileRegion(g, tiles, fill, stroke) {
  const set = tiles instanceof Set ? tiles : new Set(tiles); if (!set.size) return;
  const f = new Path2D(), e = new Path2D();
  for (const i of set) {
    const tx = i % MW, ty = (i / MW) | 0, x = tx * TS, y = ty * TS;
    f.rect(x, y, TS, TS);
    const has = (dx, dy) => inb(tx + dx, ty + dy) && set.has(idx(tx + dx, ty + dy));
    if (!has(0, -1)) { e.moveTo(x, y); e.lineTo(x + TS, y); }
    if (!has(0, 1)) { e.moveTo(x, y + TS); e.lineTo(x + TS, y + TS); }
    if (!has(-1, 0)) { e.moveTo(x, y); e.lineTo(x, y + TS); }
    if (!has(1, 0)) { e.moveTo(x + TS, y); e.lineTo(x + TS, y + TS); }
  }
  g.save(); g.fillStyle = fill; g.fill(f);
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2.5; g.lineCap = 'round'; g.stroke(e); }
  g.restore();
}
function drawArrow(g, ex, ey, dir, col) {
  const cx = (ex + .5) * TS, cy = (ey + .5) * TS, D = DIRS[dir];
  g.save(); g.translate(cx, cy); g.rotate(Math.atan2(D[1], D[0]));
  g.fillStyle = col; g.beginPath(); g.moveTo(9, 0); g.lineTo(-3, -8); g.lineTo(-3, -3.5); g.lineTo(-9, -3.5); g.lineTo(-9, 3.5); g.lineTo(-3, 3.5); g.lineTo(-3, 8); g.closePath(); g.fill();
  g.restore();
}
// conveyor belts: a dark rubber band with rollers, crates riding on it while it runs
function beltPts(l) {
  if (l.pts) return l.pts;
  const c = i => [(i % MW + .5) * TS, (((i / MW) | 0) + .5) * TS], A = BY.get(l.a), B = BY.get(l.b);
  const P = l.tiles.map(c);
  const toward = (p, b) => { const cx = (b.x + b.w / 2) * TS, cy = (b.y + b.h / 2) * TS, dx = cx - p[0], dy = cy - p[1]; return Math.abs(dx) > Math.abs(dy) ? [p[0] + Math.sign(dx) * TS * .5, p[1]] : [p[0], p[1] + Math.sign(dy) * TS * .5]; };
  if (A) P.unshift(toward(P[0], A)); if (B) P.push(toward(P[P.length - 1], B));
  return (l.pts = mkPoly(P));
}
function strokeBelt(g, P, ok) {
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round';
  g.beginPath(); P.X.forEach((x, k) => k ? g.lineTo(x, P.Y[k]) : g.moveTo(x, P.Y[k]));
  g.strokeStyle = ok === false ? 'rgba(224,122,110,.7)' : ok ? 'rgba(127,191,122,.7)' : '#8d8478'; g.lineWidth = 16; g.stroke();
  if (ok == null) { g.strokeStyle = '#4a4540'; g.lineWidth = 11; g.stroke(); g.strokeStyle = '#6a635b'; g.lineWidth = 11; g.setLineDash([1.5, 5]); g.stroke(); g.setLineDash([]); }
  g.restore();
}
function drawBelts(g, t) {
  for (const l of S.belts || []) {
    const P = beltPts(l);
    strokeBelt(g, P);
    if (!beltRunning(l) || !l.g) continue;
    const sp = TS * .8, off = (t * sp) % 16;
    g.fillStyle = GOODS[l.g].c;
    for (let s = off; s < P.total; s += 16) { const [x, y] = polyAt(P, s); rr(g, x - 3, y - 3, 6, 6, 1.5); g.fill(); }
  }
  if (UIS.mode === 'belt' && UIS.beltPlan && UIS.beltPlan.tiles.length) {
    const c = i => [(i % MW + .5) * TS, (((i / MW) | 0) + .5) * TS];
    strokeBelt(g, mkPoly(UIS.beltPlan.tiles.length > 1 ? UIS.beltPlan.tiles.map(c) : [c(UIS.beltPlan.tiles[0]), c(UIS.beltPlan.tiles[0]).map(v => v + .1)]), UIS.beltPlan.ok);
  }
}
// point 46: while placing a building, town land (kept free for houses) is tinted red with an outline,
// so you see where you can't build before trying
function drawTownLand(g) {
  const x0 = Math.max(0, Math.floor(VIS.tx0)), y0 = Math.max(0, Math.floor(VIS.ty0)), x1 = Math.min(MW - 1, Math.ceil(VIS.tx1)), y1 = Math.min(MH - 1, Math.ceil(VIS.ty1));
  const town = (x, y) => inb(x, y) && W.town[idx(x, y)] >= 0 && W.ter[idx(x, y)] !== WATER;
  if (!drawTownLand.pat) {
    const p = document.createElement('canvas'); p.width = p.height = 16; const pg = p.getContext('2d');
    pg.fillStyle = 'rgba(238,78,66,.16)'; pg.fillRect(0, 0, 16, 16);
    pg.strokeStyle = 'rgba(214,60,50,.45)'; pg.lineWidth = 3; pg.beginPath(); for (const o of [-16, 0, 16]) { pg.moveTo(o, 16); pg.lineTo(o + 16, 0); } pg.stroke();
    drawTownLand.pat = g.createPattern(p, 'repeat');
  }
  g.fillStyle = drawTownLand.pat;
  g.beginPath();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (town(x, y)) g.rect(x * TS, y * TS, TS, TS);
  g.fill();
  g.strokeStyle = 'rgba(205,70,60,.75)'; g.lineWidth = 2 / Math.max(.5, cam.z); g.setLineDash([6, 5]);
  g.beginPath();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!town(x, y)) continue;
    const X = x * TS, Y = y * TS;
    if (!town(x, y - 1)) { g.moveTo(X, Y); g.lineTo(X + TS, Y); }
    if (!town(x, y + 1)) { g.moveTo(X, Y + TS); g.lineTo(X + TS, Y + TS); }
    if (!town(x - 1, y)) { g.moveTo(X, Y); g.lineTo(X, Y + TS); }
    if (!town(x + 1, y)) { g.moveTo(X + TS, Y); g.lineTo(X + TS, Y + TS); }
  }
  g.stroke(); g.setLineDash([]);
}
function drawGhosts(g, t) {
  const m = UIS.mode;
  if (m === 'build' && UIS.hover) {
    const K = KINDS[UIS.kind];
    const x = UIS.hover[0] - ((K.w - 1) >> 1), y = UIS.hover[1] - ((K.h - 1) >> 1);
    const c = canPlace(UIS.kind, x, y, UIS.dir, UIS.mir);
    UIS.place = { x, y, c };
    // deposit highlights for gatherers
    if (K.coastal === 2) for (let yy = y - 1; yy <= y + K.h; yy++) for (let xx = x - 1; xx <= x + K.w; xx++) if (inb(xx, yy) && W.ter[idx(xx, yy)] === WATER) tileRect(g, idx(xx, yy), 'rgba(255,255,255,.3)', 'rgba(255,255,255,.8)');
    if (K.dep) {
      const x0 = x - (K.coastal ? 1 : 0), y0 = y - (K.coastal ? 1 : 0), x1 = x + K.w + (K.coastal ? 1 : 0), y1 = y + K.h + (K.coastal ? 1 : 0);
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) if (inb(xx, yy) && W.dep[idx(xx, yy)] === K.dep && seenAt(idx(xx, yy))) tileRect(g, idx(xx, yy), 'rgba(255,214,90,.35)', 'rgba(220,160,30,.8)');
    }
    drawPollution(g);
    drawTownLand(g);
    for (const [xx, yy] of c.tiles) if (inb(xx, yy)) { const i = idx(xx, yy); tileRect(g, i, c.bad.has(i) ? 'rgba(230,90,80,.35)' : 'rgba(110,190,120,.25)'); }
    g.save(); g.globalAlpha = .82;
    drawBuilding(g, { kind: UIS.kind, x, y, w: K.w, h: K.h, dir: UIS.dir, mir: UIS.mir, lvl: 1, color: DEPOT_COLOR }, t, true);
    g.restore();
    const [ex, ey] = c.ent;
    if (inb(ex, ey)) { tileRect(g, idx(ex, ey), c.entBad ? 'rgba(230,90,80,.35)' : 'rgba(255,255,255,.55)'); drawArrow(g, ex, ey, UIS.dir, c.entBad ? '#d9534f' : '#4d8f5a'); }
  }
  if (typeof drawRangeRings === 'function') drawRangeRings(g, t, m === 'build' && UIS.hover && UIS.place ? { kind: UIS.kind, x: UIS.place.x, y: UIS.place.y } : null); // point 107 (harder.js)
  if (typeof drawWorkerRings === 'function') drawWorkerRings(g, t, m === 'build' && UIS.hover && UIS.place ? { kind: UIS.kind, x: UIS.place.x, y: UIS.place.y } : null); // point 112 (workers.js)
  if (m === 'road' && UIS.plan) {
    const p = UIS.plan;
    g.save(); g.globalAlpha = .75; g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = p.ok ? '#7fbf7a' : '#e07a6e'; g.lineWidth = 17;
    g.beginPath();
    p.tiles.forEach((i, k) => { const x = (i % MW + .5) * TS, y = (((i / MW) | 0) + .5) * TS; k ? g.lineTo(x, y) : g.moveTo(x, y); });
    if (p.tiles.length === 1) { const i = p.tiles[0]; g.lineTo((i % MW + .5) * TS + .1, (((i / MW) | 0) + .5) * TS); }
    g.stroke();
    // marching dashes along the drag path (45.E4); a blocked plan shows a red dashed line to the cursor
    g.globalAlpha = .9; g.lineWidth = 3; g.strokeStyle = '#fffdf6'; g.setLineDash([7, 9]); g.lineDashOffset = -t * 40;
    g.beginPath(); p.tiles.forEach((i, k) => { const x = (i % MW + .5) * TS, y = (((i / MW) | 0) + .5) * TS; k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    if (!p.ok && p._g != null && p.tiles.length) {
      const a = p.tiles[0], b = p._g;
      g.strokeStyle = '#d9534f'; g.lineWidth = 4; g.setLineDash([6, 7]);
      g.beginPath(); g.moveTo((a % MW + .5) * TS, (((a / MW) | 0) + .5) * TS); g.lineTo((b % MW + .5) * TS, (((b / MW) | 0) + .5) * TS); g.stroke();
      g.setLineDash([]); tileRect(g, b, 'rgba(230,90,80,.45)', 'rgba(200,60,50,.95)');
    }
    g.setLineDash([]); g.restore();
    for (const i of p.tiles) if (W.ter[i] === WATER && !S.road[i]) tileRect(g, i, 'rgba(255,255,255,.25)', 'rgba(255,255,255,.7)');
    // point 71: the ghost says what the drag builds
    const street = typeof streetsOn === 'function' && streetsOn() && p.tiles.some(i => isStreet(i));
    if ((p.hw || street) && p.tiles.length) {
      const e = p.tiles[p.tiles.length - 1], lbl = p.hw ? (p.kind === 'lane4' ? '4 lanes' : p.kind === 'fast' ? (p.unmark ? 'remove fast lane' : 'fast lane') : '2 lanes') + (street ? ' · not in town' : '') : 'town street · ' + Math.round(STREET_MULT * 100) + '% speed';
      const x = (e % MW + .5) * TS, y = (((e / MW) | 0) - .2) * TS;
      g.save(); g.font = '800 13px Nunito, system-ui, sans-serif'; g.textAlign = 'center'; const w = g.measureText(lbl).width + 14;
      g.fillStyle = 'rgba(75,64,56,.92)'; rr(g, x - w / 2, y - 11, w, 20, 10); g.fill(); g.fillStyle = '#ffd28a'; g.fillText(lbl, x, y + 4); g.restore();
    }
  } else if (m === 'road' && UIS.hover) {
    const [x, y] = UIS.hover; if (inb(x, y)) tileRect(g, idx(x, y), 'rgba(255,255,255,.35)', 'rgba(255,255,255,.9)');
  }
  if (m === 'jctl') { // point 95: every junction marked, the one under the cursor highlighted
    if (typeof drawJunctions === 'function') drawJunctions(g);
    if (UIS.hover) { const [x, y] = UIS.hover; if (inb(x, y)) { const i = idx(x, y), ok = isJunc(i); tileRect(g, i, ok ? 'rgba(120,200,110,.35)' : 'rgba(230,90,80,.25)', ok ? 'rgba(80,160,70,.95)' : 'rgba(200,60,50,.6)'); } }
  }
  if (m === 'doze') {
    if (UIS.dozeSel) { // point 126: the remove box and everything that goes with it
      const D = UIS.dozeSel, [x0, y0, x1, y1] = D.box, W0 = (x1 - x0 + 1) * TS, H0 = (y1 - y0 + 1) * TS;
      g.save(); g.fillStyle = 'rgba(230,90,80,.12)'; g.fillRect(x0 * TS, y0 * TS, W0, H0);
      g.strokeStyle = 'rgba(200,60,50,.95)'; g.lineWidth = 3; g.setLineDash([10, 6]); g.strokeRect(x0 * TS, y0 * TS, W0, H0); g.restore();
      if (D.roads.length) tileRegion(g, D.roads, 'rgba(230,90,80,.4)', 'rgba(200,60,50,.95)');
      for (const l of D.belts) tileRegion(g, l.tiles, 'rgba(230,90,80,.4)', 'rgba(200,60,50,.95)');
      for (const b of D.bs) { g.fillStyle = 'rgba(230,90,80,.4)'; rr(g, b.x * TS + 2, b.y * TS + 2, b.w * TS - 4, b.h * TS - 4, 10); g.fill(); g.strokeStyle = 'rgba(200,60,50,.95)'; g.lineWidth = 2.5; g.stroke(); }
      const n = D.bs.length + D.belts.length + D.roads.length;
      const txt = n ? `${D.bs.length ? D.bs.length + ' bldg · ' : ''}${D.belts.length ? D.belts.length + ' belt · ' : ''}${D.roads.length ? D.roads.length + ' road · ' : ''}+${fmt(D.est)}` : (D.only ? 'No roads here' : 'Nothing to remove');
      const fs = 14 / cam.z; g.save(); g.font = `800 ${fs}px Nunito, system-ui, sans-serif`;
      const tw = g.measureText(txt).width + fs, tx0 = x0 * TS, ty0 = y0 * TS - fs * 1.9;
      g.fillStyle = 'rgba(40,20,20,.85)'; rr(g, tx0, ty0, tw, fs * 1.6, fs * .4); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, tx0 + fs / 2, ty0 + fs * .8); g.restore();
    }
    else if (UIS.dozeTiles) tileRegion(g, UIS.dozeTiles, 'rgba(230,90,80,.4)', 'rgba(200,60,50,.95)');
    else if (UIS.hover) {
      const [x, y] = UIS.hover;
      if (inb(x, y)) {
        const i = idx(x, y), o = S.occ[i];
        const b = o > 0 ? BY.get(o) : entOf[i] ? BY.get(entOf[i]) : null;
        if (b && b.kind !== 'town') { g.fillStyle = 'rgba(230,90,80,.35)'; rr(g, b.x * TS + 2, b.y * TS + 2, b.w * TS - 4, b.h * TS - 4, 10); g.fill(); }
        else if (o === BELT_OCC) { const l = beltAt(i); if (l) tileRegion(g, l.tiles, 'rgba(230,90,80,.4)', 'rgba(200,60,50,.95)'); }
        else if (S.road[i]) tileRect(g, i, 'rgba(230,90,80,.45)', 'rgba(200,60,50,.9)');
      }
    }
  }
  if (m === 'link' && UIS.linkFrom) {
    const lt = UIS.linkType;
    const a = BY.get(UIS.linkFrom);
    if (a) { g.strokeStyle = '#f0b429'; g.lineWidth = 3; rr(g, a.x * TS + 1, a.y * TS + 1, a.w * TS - 2, a.h * TS - 2, 10); g.stroke(); }
    const lp = UIS.linkPlan;
    if (lp && lp.poly) {
      if (lt === 'rail') { if (!lp.rp) lp.rp = railPath(lp.poly); strokeRail(g, lp.rp.p, .6); for (const [x, y, a] of lp.rp.portals) drawPortal(g, x, y, a); }
      else if (lt === 'sea' || lt === 'river') { g.strokeStyle = lp.ok ? 'rgba(255,255,255,.9)' : 'rgba(230,90,80,.9)'; g.lineWidth = 3; g.setLineDash([4, 8]); g.lineCap = 'round'; g.beginPath(); lp.poly.X.forEach((x, i) => i ? g.lineTo(x, lp.poly.Y[i]) : g.moveTo(x, lp.poly.Y[i])); g.stroke(); g.setLineDash([]); }
      else { g.strokeStyle = lp.ok ? 'rgba(255,255,255,.9)' : 'rgba(230,90,80,.9)'; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(lp.poly.X[0], lp.poly.Y[0]); g.lineTo(lp.poly.X[1], lp.poly.Y[1]); g.stroke(); g.setLineDash([]); }
    }
    if (lt === 'airship' && a) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.arc((a.x + a.w / 2) * TS, (a.y + a.h / 2) * TS, AIRSHIP_RANGE * TS, 0, 7); g.stroke(); g.setLineDash([]); }
    if (lt === 'cable' && a) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.arc((a.x + a.w / 2) * TS, (a.y + a.h / 2) * TS, 16 * TS, 0, 7); g.stroke(); g.setLineDash([]); }
    for (const b of S.bld) if (isPort(b.kind) && KINDS[b.kind].link === lt && b.id !== UIS.linkFrom && !b.link) {
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.setLineDash([6, 5]); rr(g, b.x * TS + 1, b.y * TS + 1, b.w * TS - 2, b.h * TS - 2, 10); g.stroke(); g.setLineDash([]);
    }
  }
  // a depot's service area (point 50): its chosen buildings get a dashed outline in the depot colour
  { const d = BY.get(UIS.mode === 'assign' ? UIS.assignDep : UIS.sel);
    if (d && d.kind === 'depot' && (d.from || d.to || UIS.mode === 'assign')) {
      // point 92: pick-up buildings get a solid outline, delivery buildings a dashed one just outside it
      g.save(); g.strokeStyle = d.color || '#5b8fd1'; g.lineWidth = 3;
      for (const [sd, pad] of [['from', 3], ['to', 8]]) {
        if (sd === 'to') { g.setLineDash([8, 6]); g.lineDashOffset = -t * 20; } else g.setLineDash([]);
        for (const id of d[sd] || []) { const b = BY.get(id); if (!b) continue; const [x, y, w, h] = b.kind === 'town' ? [b.x - 1, b.y - 1, 4, 4] : [b.x, b.y, b.w, b.h]; rr(g, x * TS - pad, y * TS - pad, w * TS + pad * 2, h * TS + pad * 2, 12); g.stroke(); }
      }
      g.restore();
    } }
  rtDraw(g, t); // truck routes (point 117)
  // point 116: entrance (in) and exit (out) arrows on workshops with a separate exit, and where an exit can go
  if (cam.z >= .45) for (const b of S.bld) if (hasExit(b) && (UIS.sel === b.id || cam.z >= .8)) {
    g.save(); g.globalAlpha = UIS.sel === b.id ? .95 : .6;
    const [ex, ey] = [b.ent % MW, (b.ent / MW) | 0]; drawArrow(g, ex, ey, (b.dir + 2) % 4, '#4d8f5a');
    drawArrow(g, b.ent2 % MW, (b.ent2 / MW) | 0, b.dir2, '#d08a2c');
    g.restore();
  }
  if (UIS.mode === 'exit') {
    const b = BY.get(UIS.exitFor), h = UIS.hover;
    if (b) {
      for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) {
        if (!inb(x, y)) continue; const i = idx(x, y); if (sideOf(b, i) < 0 || i === b.ent) continue;
        const ok = !exitWhy(b, i) || i === b.ent2, hv = h && h[0] === x && h[1] === y;
        tileRect(g, i, ok ? (hv ? 'rgba(255,255,255,.6)' : 'rgba(110,190,120,.3)') : 'rgba(230,90,80,.25)');
        if (hv && ok) drawArrow(g, x, y, sideOf(b, i), '#d08a2c');
      }
      drawArrow(g, b.ent % MW, (b.ent / MW) | 0, (b.dir + 2) % 4, '#4d8f5a');
    }
  }
  // selection outline (soft, rounded)
  const sb = UIS.sel && BY.get(UIS.sel);
  if (sb) { // soft pulsing glow (45.E5)
    const pu = .5 + .5 * Math.sin(t * 3.2);
    g.save();
    g.shadowColor = `rgba(255,196,60,${.75 + .25 * pu})`; g.shadowBlur = (10 + pu * 10) * cam.z * DPR;
    g.strokeStyle = `rgba(255,214,110,${.55 + .35 * pu})`; g.lineWidth = 3 + pu * 1.5; rr(g, sb.x * TS - 3, sb.y * TS - 3, sb.w * TS + 6, sb.h * TS + 6, 13); g.stroke();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; rr(g, sb.x * TS - 1, sb.y * TS - 1, sb.w * TS + 2, sb.h * TS + 2, 11); g.stroke();
    g.restore();
  }
}

// ---------------- frame ----------------
// ---------------- water glints (45.A1) and cloud shadows (45.D2) ----------------
let glints = null;
function drawWaterGlints(g, t, tx0, ty0, tx1, ty1) {
  if (cam.z < .3) return;
  if (!glints) {
    glints = [];
    const wet = (x, y) => !inb(x, y) || W.ter[idx(x, y)] === WATER;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (!wet(x, y) || !wet(x - 1, y) || !wet(x + 1, y) || !wet(x, y - 1) || !wet(x, y + 1) || hash2(x * 7 + 1, y * 13 + 5) > .45) continue;
      glints.push({ x: (x + .2 + hash2(x, y * 3) * .6) * TS, y: (y + .2 + hash2(y, x * 5) * .6) * TS, p: hash2(x + 9, y + 4) * 6.28, s: .5 + hash2(x + 2, y + 8) * .7, l: 4 + hash2(x + 5, y + 1) * 5 });
    }
  }
  const X0 = tx0 * TS, Y0 = ty0 * TS, X1 = tx1 * TS, Y1 = ty1 * TS, fade = smooth(.3, .45, cam.z);
  g.lineCap = 'round'; g.lineWidth = 1.6;
  for (let bk = 1; bk <= 3; bk++) {
    g.strokeStyle = `rgba(255,255,255,${bk * .22 * fade})`; g.beginPath();
    for (const q of glints) {
      if (q.x < X0 || q.x > X1 || q.y < Y0 || q.y > Y1) continue;
      const v = Math.sin(t * q.s + q.p); if (v < .25) continue;
      if (Math.min(3, 1 + ((v - .25) / .25 | 0)) !== bk) continue;
      const dx = Math.sin(t * .3 + q.p) * 2, l = q.l * (.6 + v * .4);
      g.moveTo(q.x - l / 2 + dx, q.y); g.lineTo(q.x + l / 2 + dx, q.y);
    }
    g.stroke();
  }
}
let clouds = null, cloudImg = null;
function drawCloudShadows(g, t, tx0, ty0, tx1, ty1) {
  if (!cloudImg) {
    cloudImg = document.createElement('canvas'); cloudImg.width = 256; cloudImg.height = 160;
    const cg = cloudImg.getContext('2d');
    for (const [x, y, r] of [[80, 90, 50], [130, 70, 60], [180, 92, 45], [110, 105, 40], [160, 110, 38]]) {
      const gr = cg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(40,52,80,.5)'); gr.addColorStop(.6, 'rgba(40,52,80,.32)'); gr.addColorStop(1, 'rgba(40,52,80,0)');
      cg.fillStyle = gr; cg.beginPath(); cg.arc(x, y, r, 0, 7); cg.fill();
    }
    clouds = []; const r = rng(77);
    for (let k = 0; k < 22; k++) clouds.push({ x: r() * MW * TS, y: r() * MH * TS, s: 9 + r() * 9, v: 10 + r() * 8 });
  }
  const span = MW * TS + 40 * TS, X0 = tx0 * TS, Y0 = ty0 * TS, X1 = tx1 * TS, Y1 = ty1 * TS;
  g.globalAlpha = .3;
  for (const c of clouds) {
    const w = c.s * TS, h = w * .625, x = ((c.x + t * c.v) % span + span) % span - 20 * TS, y = c.y + Math.sin(t * .02 + c.s) * TS;
    if (x + w < X0 || x > X1 || y + h < Y0 || y > Y1) continue;
    g.drawImage(cloudImg, x, y, w, h);
  }
  g.globalAlpha = 1;
}
// ---------------- shore foam (45.A2), building shadows (45.A4), mist (45.D3), leaves (45.D5), vignette (45.D6) ----------------
function drawShoreFoam(g, t) {
  if (cam.z < .4 || !TERRAIN.shoreStep) return;
  if (!TERRAIN.shoreStep(2)) return;
  const sh = TERRAIN.shore, B = 8, fade = smooth(.4, .55, cam.z);
  const bx0 = Math.max(0, Math.floor(VIS.tx0 / B)), by0 = Math.max(0, Math.floor(VIS.ty0 / B)), bx1 = Math.min(sh.bw - 1, Math.floor(VIS.tx1 / B)), by1 = Math.floor(VIS.ty1 / B);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // the inner line hugs the shore, the outer one breathes out of step, so the foam seems to lap
  for (let li = 0; li < 2; li++) {
    const ph = Math.sin(t * 1.1 + li * Math.PI);
    g.strokeStyle = `rgba(255,255,255,${(li ? .22 + .2 * ph : .45 + .15 * ph) * fade})`;
    g.lineWidth = li ? 2 + ph : 3 + ph * .8;
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) { const e = sh.blocks.get(by * sh.bw + bx); if (e) g.stroke(e[li]); }
  }
}
let bldShadow = null;
function drawBuildingShadows(g, vis) {
  if (!bldShadow) {
    bldShadow = document.createElement('canvas'); bldShadow.width = bldShadow.height = 128;
    const sg = bldShadow.getContext('2d');
    sg.shadowColor = 'rgba(60,45,25,.42)'; sg.shadowBlur = 16; sg.shadowOffsetX = 1000;
    sg.fillStyle = '#000'; rr(sg, 24 - 1000, 24, 80, 80, 18); sg.fill();
  }
  for (const b of S.bld) {
    if (b.kind === 'town' || b.kind === 'park' || !vis(b.x, b.y, b.w, b.h)) continue;
    const x0 = b.x * TS, y0 = b.y * TS, W0 = b.w * TS, H0 = b.h * TS;
    g.drawImage(bldShadow, x0 - W0 * .25 + 3, y0 - H0 * .25 + 5, W0 * 1.5, H0 * 1.5);
  }
}
// morning mist: soft white banks over water and low land just after dawn
// 118.6: a little life: butterflies over the meadows and flocks of birds overhead, from the clock alone
const BFLY = ['#f6e27a', '#fbfbf4', '#f2a0b8', '#a9c8f2', '#f4a65a'];
function drawCritters(g, t, tx0, ty0, tx1, ty1) {
  const night = typeof nightAmt === 'function' ? nightAmt() : 0;
  if (night > .4 || S.winter) return;
  const C = 6;
  if (cam.z > .7) for (let cy = Math.floor(ty0 / C); cy <= ty1 / C; cy++) for (let cx = Math.floor(tx0 / C); cx <= tx1 / C; cx++) {
    const h = hash2(cx * 13 + 5, cy * 7 + 3); if (h > .45) continue;
    const ph = t * (.25 + h * .3) + h * 40, bx = (cx + .5 + Math.sin(ph) * 1.6 + Math.sin(ph * 2.3) * .5) * TS, by = (cy + .5 + Math.cos(ph * .8) * 1.4) * TS;
    const tx = Math.floor(bx / TS), ty = Math.floor(by / TS); if (!inb(tx, ty) || W.ter[idx(tx, ty)] !== LAND || S.occ[idx(tx, ty)] || S.road[idx(tx, ty)]) continue;
    const f = Math.abs(Math.sin(t * 14 + h * 50)), c = BFLY[(h * 11 | 0) % 5];
    g.fillStyle = 'rgba(60,70,40,.15)'; g.beginPath(); g.arc(bx + 4, by + 9, 1.6, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.ellipse(bx - 1.6 * f, by, 1.8 * f + .3, 1.5, 0, 0, 7); g.ellipse(bx + 1.6 * f, by, 1.8 * f + .3, 1.5, 0, 0, 7); g.fill();
  }
  if (cam.z > .35) for (let k = 0; k < 3; k++) {
    const span = 2400 + k * 500, sp = 34 + k * 7, a = .3 + k * .9, ca = Math.cos(a), sa = Math.sin(a);
    const u = ((t * sp + k * 977) % span) - span / 2, v = (hash2(k, Math.floor((t * sp + k * 977) / span)) - .5) * 900;
    const fx = cam.x + ca * u - sa * v, fy = cam.y + sa * u + ca * v;
    for (let j = 0; j < 5; j++) {
      const side = j % 2 ? 1 : -1, row = (j + 1) >> 1, x = fx - ca * row * 14 - sa * side * row * 11, y = fy - sa * row * 14 + ca * side * row * 11;
      const fl = Math.sin(t * 9 + j * 1.3) * 2.2;
      g.fillStyle = 'rgba(50,60,40,.12)'; g.beginPath(); g.arc(x + 26, y + 40, 2.2, 0, 7); g.fill();
      g.strokeStyle = 'rgba(80,72,66,.55)'; g.lineWidth = 1.3; g.beginPath();
      g.moveTo(x - sa * 4 - ca * 2, y + ca * 4 - sa * 2 - fl); g.lineTo(x, y); g.lineTo(x + sa * 4 - ca * 2, y - ca * 4 - sa * 2 - fl); g.stroke();
    }
  }
}
// 118.5: golden morning light and a peach-pink sunset that runs into the night's blue
function sunTint() {
  if (typeof dayPhase !== 'function') return null;
  const p = dayPhase(), m = 1 - smooth(.01, .16, p), e = smooth(.56, .7, p) * (1 - smooth(.8, .9, p));
  if (m > .01) return { a: m * .5, c: [255, 214, 150] };
  if (e > .01) return { a: e * .62, c: [255, lerp(204, 184, smooth(.66, .76, p)), lerp(150, 162, smooth(.66, .76, p))] };
  return null;
}
function drawSunTint(g, tx0, ty0, tx1, ty1) {
  const s = sunTint(); if (!s) return;
  const [r, gg, b] = s.c, x = tx0 * TS, y = ty0 * TS, w = (tx1 - tx0) * TS, h = (ty1 - ty0) * TS;
  g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(${r},${gg | 0},${b | 0},${.55 * s.a})`; g.fillRect(x, y, w, h);
  g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(255,170,110,${.07 * s.a})`; g.fillRect(x, y, w, h); g.restore();
}
let mists = null, mistImg = null;
function mistAmt() { if (typeof dayPhase !== 'function') return 0; const p = dayPhase(); return p < .5 ? 1 - smooth(.03, .2, p) : smooth(.96, 1, p); }
function drawMist(g, t, tx0, ty0, tx1, ty1) {
  const m = mistAmt() * (1 - (typeof nightAmt === 'function' ? nightAmt() * .6 : 0)); if (m <= .01) return;
  if (!mistImg) {
    mistImg = document.createElement('canvas'); mistImg.width = 256; mistImg.height = 128;
    const mg = mistImg.getContext('2d');
    for (const [x, y, r] of [[70, 64, 46], [128, 56, 56], [186, 66, 44], [110, 78, 40], [156, 80, 36]]) { const gr = mg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(250,250,252,.8)'); gr.addColorStop(1, 'rgba(250,250,252,0)'); mg.fillStyle = gr; mg.beginPath(); mg.arc(x, y, r, 0, 7); mg.fill(); }
    mists = []; const r = rng(311);
    for (let k = 0; k < 400 && mists.length < 110; k++) { const x = (r() * MW) | 0, y = (r() * MH) | 0; if (W.ter[idx(x, y)] === WATER || W.ter[idx(x, y)] === MTN || r() < .3) continue; mists.push({ x: x * TS, y: y * TS, s: 5 + r() * 6, v: 3 + r() * 4, p: r() * 6 }); }
  }
  const X0 = tx0 * TS, Y0 = ty0 * TS, X1 = tx1 * TS, Y1 = ty1 * TS;
  for (const q of mists) {
    const w = q.s * TS, h = w / 2, x = q.x + Math.sin(t * .03 + q.p) * 3 * TS, y = q.y + Math.cos(t * .02 + q.p) * TS * .5;
    if (x + w < X0 || x - w > X1 || y + h < Y0 || y - h > Y1) continue;
    g.globalAlpha = Math.min(1, .9 * m * (.75 + .25 * Math.sin(t * .3 + q.p))); g.drawImage(mistImg, x - w / 2, y - h / 2, w, h);
  }
  g.globalAlpha = 1;
}
// falling leaves in autumn, petals in spring (screen space, like the snowfall)
let leaves = null;
function drawLeaves(t) {
  const a = autumnAmt(), s = springAmt(), amt = Math.max(a, s) * smooth(.25, .4, cam.z); if (amt <= .01) return;
  if (!leaves) { leaves = []; for (let k = 0; k < 40; k++) leaves.push({ x: Math.random(), y: Math.random(), s: .5 + Math.random() * .7, p: Math.random() * 6, c: k % 4 }); }
  const cols = a > s ? ['#d9893e', '#c9663c', '#e2ad48', '#b8573a'] : ['#f7c6d6', '#fff4f7', '#f2a9c2', '#fde3ec'];
  ctx.globalAlpha = .85 * amt;
  for (const l of leaves) {
    const x = ((l.x * VW + Math.sin(t * .9 + l.p) * 30 + t * 14 * l.s) % VW + VW) % VW, y = (l.y * VH + t * 24 * l.s) % VH;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.7 + l.p) * 1.2 + l.p); ctx.scale(1, .4 + .6 * Math.abs(Math.cos(t * 2 + l.p)));
    ctx.fillStyle = cols[l.c]; ctx.beginPath(); ctx.ellipse(0, 0, 4 * l.s + 1.5, 2.2 * l.s + 1, 0, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
// a CSS overlay above the map canvas and below the UI: the browser composites it for free
function drawVignette() {
  if (drawVignette.el) return;
  const el = document.createElement('div'); el.id = 'vignette';
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, rgba(50,38,25,0) 58%, rgba(50,38,25,.2) 100%)';
  cv.insertAdjacentElement('afterend', el); drawVignette.el = el; if (LOWFX) el.style.display = 'none';
}
// debug readout (F3): frame rate, time spent in render(), zoom
const PERF = { on: false, fps: 60, ms: 0 };
window.addEventListener('keydown', e => { if (e.key === 'F3') { PERF.on = !PERF.on; e.preventDefault(); } });
function drawPerf(rdt, ms) {
  PERF.fps = lerp(PERF.fps, 1 / Math.max(rdt, 1e-3), .08); PERF.ms = lerp(PERF.ms, ms, .08);
  if (!PERF.on) return;
  const txt = `${PERF.fps.toFixed(0)} fps · render ${PERF.ms.toFixed(1)} ms · zoom ${cam.z.toFixed(2)} · ${comps.size} composites`;
  ctx.font = '800 12px Nunito, sans-serif'; ctx.textAlign = 'left';
  const w = ctx.measureText(txt).width + 16;
  ctx.fillStyle = 'rgba(40,35,30,.72)'; rr(ctx, VW - w - 12, VH - 34, w, 22, 8); ctx.fill();
  ctx.fillStyle = PERF.fps < 40 ? '#ffb4a0' : '#e9f5d8'; ctx.fillText(txt, VW - w - 4, VH - 19);
}
// buildings, town houses and landmarks; in low performance mode they are baked into the ground picture
function drawBuildingsLayer(g, t, vis) {
  if (cam.z < ICON_Z) drawBuildingIcons(g, vis); else for (const b of S.bld) if (vis(b.x, b.y, b.w, b.h)) drawBuildingAnim(g, b, t);
  for (const b of S.bld) if (b.kind === 'town' && vis(b.x - 6, b.y - 6, 13, 14)) {
    // 118.4: the next free plots past the last house (the town's edge) are gardens
    let gl = cam.z >= ICON_Z && !LOWFX && townOpen(b) ? 10 : 0;
    for (const p of b.plots) {
      if (S.road[p.i] || (b.lm && p.x >= b.x + 2 && p.x <= b.x + 3 && p.y >= b.y - 1 && p.y <= b.y + 1)) continue;
      if (p.on) { if (S.occ[p.i] === -1) drawHouse(g, p, t, b.lvl); }
      else if (gl > 0) { gl--; if (!S.occ[p.i] && !S.rail[p.i]) drawGarden(g, p); }
    }
  }
  for (const b of S.bld) if (b.kind === 'town' && b.lm && vis(b.x - 2, b.y - 3, 6, 6)) { drawLandmark(g, b, t); drawLandmark2(g, b, t); }
}
function render(t, rdt) {
  const perfT0 = performance.now();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!LOWFX) { ctx.fillStyle = '#70bed6'; ctx.fillRect(0, 0, cv.width, cv.height); }
  const z = cam.z * DPR;
  ctx.setTransform(z, 0, 0, z, (VW / 2 - cam.x * cam.z) * DPR, (VH / 2 - cam.y * cam.z) * DPR);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; // point 139: plain bilinear; 'high' cost a lot on big maps
  // visible tile window
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH);
  const tx0 = Math.floor(wx0 / TS) - 2, ty0 = Math.floor(wy0 / TS) - 2, tx1 = Math.ceil(wx1 / TS) + 2, ty1 = Math.ceil(wy1 / TS) + 2;
  VIS.tx0 = tx0; VIS.ty0 = ty0; VIS.tx1 = tx1; VIS.ty1 = ty1;
  // while zooming, paint less per frame: smaller levels stand in until the camera settles
  updateLockMask(); if (typeof updateFogMask === 'function') updateFogMask();
  { const w = winterAmt(); compOn = cam.z < compZ(); compFrame++; compBuilds = 0; bSprNew = 0; compBudget = cam.z !== cam.tz ? 1 : 2; compMissing.clear(); compSnow = w > .99 ? 2 : w > .5 ? 1 : 0; treeAutumn = w < .5 && autumnAmt() > .5; { const a = autumnAmt(), s = springAmt(), q = v => Math.round(v * 4); compSeason = q(a) ? 10 + q(a) : q(s) ? 20 + q(s) : 0; } }
  const vis = (x, y, w, h) => x + w >= tx0 && y + h >= ty0 && x <= tx1 && y <= ty1;
  watchBuildings(t);
  // point 139: in normal mode the ground, roads, rails, shadows and trees come from the ground picture (drawGroundCached)
  if (LOWFX) drawTerrainCached(tx0, ty0, tx1, ty1, z, t, vis);
  else drawGroundCached(t);
  if (!TERRAIN.done()) TERRAIN.idle(cam.x / TS, cam.y / TS, 4);
  if (LOWFX) { drawOverlays(ctx); drawFog(ctx); }
  else drawWaterGlints(ctx, t, tx0, ty0, tx1, ty1);
  drawSeaRoutes(ctx, t);
  drawPipes(ctx, t);
  for (const L of S.links) if ((L.type === 'sea' || L.type === 'river') && linkVis(L)) drawShip(ctx, L, t);
  if (LOWFX) { drawRails(ctx); drawRoads(ctx); }
  drawOneWay(ctx); // one-way arrows (point 72, roads.js)
  if (typeof drawJuncCtl === 'function') drawJuncCtl(ctx, t);
  if (LOWFX && typeof drawWear === 'function') drawWear(ctx); // point 58
  drawBelts(ctx, t);
  if (!LOWFX) drawBuildingsLayer(ctx, t, vis);
  drawRival(ctx, t, vis);
  // trees are specks below this zoom; the big map has thousands of them
  if (LOWFX && (compOn || cam.z >= .26)) drawTrees(ctx, tx0, ty0, tx1, ty1, winterAmt() > .5);
  for (const tr of S.trucks) {
    if (tr.state === 'home' || tr.x < tx0 * TS || tr.x > tx1 * TS || tr.y < ty0 * TS || tr.y > ty1 * TS) continue;
    const dep = BY.get(tr.depot);
    drawTruckShape(ctx, tr.x, tr.y, tr.ang, dep ? dep.color : '#888', tr.cargo, 1.15, tr.alpha, { reefer: dep && dep.reefer, long: truckLong(), lean: tr.lean });
    // a dust puff when pulling away on a dirt road, not on highways (45.C2)
    if (!LOWFX && (tr.pv || 0) < 2 && tr.v >= 2 && tr.alpha > .5) { const i = idx(Math.floor(tr.x / TS), Math.floor(tr.y / TS)); if (S.road[i] === 1 && !isWinter()) for (let k = 0; k < 3; k++) addFX({ type: 'dust', x: tr.x - Math.cos(tr.ang) * 9 + (Math.random() - .5) * 4, y: tr.y - Math.sin(tr.ang) * 9 + (Math.random() - .5) * 4, vx: -Math.cos(tr.ang) * 6 + (Math.random() - .5) * 4, vy: -Math.sin(tr.ang) * 6 - 3, r: 2 + Math.random(), life: .9 }); }
    tr.pv = tr.v;
    if (tr.broke > S.t && !LOWFX && Math.random() < .12) addFX({ type: 'smoke', x: tr.x, y: tr.y - 6, vx: 1, vy: -9, r: 2.6, life: 1.4 });
  }
  for (const L of S.links) if (L.type === 'rail' && linkVis(L)) drawTrain(ctx, L, t);
  drawFX(ctx);
  if (UIS.overlay === 'supply') drawSupplyWorld(ctx);
  else if (UIS.overlay === 'traffic') drawTrafficWorld(ctx);
  else if (UIS.overlay === 'regions') drawRegionsWorld(ctx);
  drawRoutes(ctx, t);
  if (!LOWFX) { drawCritters(ctx, t, tx0, ty0, tx1, ty1); drawCloudShadows(ctx, t, tx0, ty0, tx1, ty1); drawMist(ctx, t, tx0, ty0, tx1, ty1); }
  drawGhosts(ctx, t);
  drawAirRoutes(ctx, t);
  for (const L of S.links) if (L.type === 'cable' && linkVis(L)) drawCable(ctx, L, t);
  for (const L of S.links) if (!linkVis(L)) continue; else if (L.type === 'air') drawPlane(ctx, L, t); else if (L.type === 'airship') drawAirship(ctx, L, t);
  if (!LOWFX) drawSunTint(ctx, tx0, ty0, tx1, ty1);
  drawNight(ctx, tx0, ty0, tx1, ty1, t);
  // screen-space overlays
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (cam.z > .45) for (const b of S.bld) {
    if (b.kind === 'town' || !vis(b.x, b.y, b.w, b.h)) continue;
    const st = buildingStatus(b);
    if (st.icon) drawBadge(b, st, t);
  }
  drawNumTags(vis);
  if (!LOWFX) { drawSnowfall(t); drawLeaves(t); drawStorm(t); }
  drawVignette();
  drawTownLabels();
  if (UIS.overlay === 'supply') drawSupplyScreen();
  drawRegionLabels();
  drawFXText();
  drawPerf(rdt || 1 / 60, performance.now() - perfT0);
}
