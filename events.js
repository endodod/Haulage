'use strict';
// ======================= world: hazards, survey, day & night, rival =======================
// Loaded after sim.js. sim.js calls into this file through a few small hooks:
// hazardCands / hazardText (events), hazardStop (production), linkHalted / linkLoadMult (links),
// truckEnvMult (truck speed), rockAt (roads), seenAt (placing gatherers), worldInit / worldSave /
// worldLoad (new game and saves) and worldTick (once a second).

// ---------------- region hazards (point 15) ----------------
const HZ = {
  flood: { name: 'Spring flood', icon: '🌊', reg: [3], len: 1 },
  rockfall: { name: 'Rockfall', icon: '🪨', reg: [6], len: 0 },
  wildfire: { name: 'Wildfire', icon: '🔥', reg: [7], len: .6 },
  avalanche: { name: 'Avalanche', icon: '🏔', reg: [8], len: .5 },
  blizzard: { name: 'Blizzard', icon: '🌨', reg: [5], len: .5 },
  tides: { name: 'Spring tides', icon: '🌊', reg: [10], len: .6 },
};
Object.assign(EVENT_INFO, Object.fromEntries(Object.entries(HZ).map(([k, v]) => [k, { name: v.name, icon: v.icon }])));
const ROCK_COST = 120, FOREVER = 1e12;
const hzOn = (type, reg) => S.events.some(e => e.type === type && (reg === undefined || e.reg === reg));
const bReg = b => W.reg[idx(b.x, b.y)];
const evTileAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return inb(tx, ty) ? idx(tx, ty) : -1; };
// candidate hazard events for the picker in makeEvent(); each needs its region open and something there to hit
function hazardCands() {
  const c = [], se = seasonIdx();
  const linkIn = (type, reg) => S.links.some(L => L.type === type && linkStops(L).some(b => b && bReg(b) === reg));
  if (regionOpen(3) && se === 0 && linkIn('river', 3)) c.push({ type: 'flood', reg: 3, len: HZ.flood.len });
  if (regionOpen(6)) {
    const roads = [];
    for (let i = 0; i < MW * MH; i++) if (S.road[i] && W.reg[i] === 6 && !entOf[i] && !S.occ[i] && W.town[i] < 0 && W.ter[i] !== WATER) roads.push(i);
    if (roads.length) c.push({ type: 'rockfall', reg: 6, i: roads[(Math.random() * roads.length) | 0], len: 0 });
  }
  if (regionOpen(7) && se === 1) for (const b of S.bld) if (isGather(b.kind) && bReg(b) === 7) c.push({ type: 'wildfire', reg: 7, x: b.x, y: b.y, len: HZ.wildfire.len });
  if (regionOpen(8) && se !== 1 && (linkIn('cable', 8) || S.bld.some(b => b.kind === 'depot' && bReg(b) === 8))) c.push({ type: 'avalanche', reg: 8, len: HZ.avalanche.len });
  if (regionOpen(5) && se === 3 && (linkIn('cable', 5) || S.bld.some(b => b.kind === 'depot' && bReg(b) === 5))) c.push({ type: 'blizzard', reg: 5, len: HZ.blizzard.len });
  if (regionOpen(10) && linkIn('sea', 10)) c.push({ type: 'tides', reg: 10, len: HZ.tides.len });
  return c;
}
// called by makeEvent once the event is in S.events
function hazardStart(e) {
  if (e.type === 'rockfall') {
    e.until = FOREVER; S.road[e.i] = 0; roadsChanged(); checkTrucksAfterRoadChange();
  } else if (e.type === 'wildfire') e.spreadAt = S.t + DAY * .25;
  if (typeof reliefStart === 'function') reliefStart(e); // point 63 (late.js)
}
function hazardText(e) {
  if (e.type === 'flood') return 'The Lakelands are flooded: river docks there stop for a day';
  if (e.type === 'rockfall') return `Rocks block a road in the Quarry Hills. Clear them for ${fmt(ROCK_COST)}`;
  if (e.type === 'wildfire') { const b = BY.get(S.occ[idx(e.x, e.y)]); return `Wildfire at the ${b ? KINDS[b.kind].name : 'heath'}: it stops, and the fire jumps to buildings less than 2 tiles away`; }
  if (e.type === 'avalanche') return 'An avalanche in the Silver Peaks: mountain roads and cable cars there stop';
  if (e.type === 'blizzard') return 'A blizzard in the Frost Uplands: mountain roads and cable cars there stop';
  if (e.type === 'tides') return 'Spring tides on the Crown Coast: harbours there load at half speed';
  return '';
}
// a building that a hazard keeps from working
const burning = b => S.events.some(e => e.type === 'wildfire' && e.x === b.x && e.y === b.y);
const hazardStop = b => (isGather(b.kind) || isMake(b.kind)) && burning(b);
// river/cable links into a flooded or snowed-in region don't run; returns the event or null
function linkHalted(L) {
  const ends = linkStops(L);
  for (const e of S.events) {
    if (e.type === 'flood' && L.type === 'river' && ends.some(b => b && bReg(b) === e.reg)) return e;
    if ((e.type === 'avalanche' || e.type === 'blizzard') && L.type === 'cable' && ends.some(b => b && bReg(b) === e.reg)) return e;
  }
  return null;
}
const linkLoadMult = (L, here) => L.type === 'sea' && here && hzOn('tides', bReg(here)) ? .5 : 1;
// trucks: stop on hill and mountain roads in a snowed-in region, slower at night without lanterns
function truckEnvMult(tr) {
  let m = 1;
  if (S.events.length) {
    const i = evTileAt(tr.x, tr.y);
    if (i >= 0 && (W.ter[i] === HILL || W.ter[i] === MTN)) for (const e of S.events) if ((e.type === 'avalanche' || e.type === 'blizzard') && W.reg[i] === e.reg) return 0;
  }
  if (isNight() && !truckLit(tr)) m *= NIGHT_SLOW;
  return m;
}
const rockAt = i => S.events.some(e => e.type === 'rockfall' && e.i === i);
function clearRock(e) {
  if (S.money < ROCK_COST) { HOOK.toast(`Clearing the rocks costs ${fmt(ROCK_COST)}`, 'bad'); return false; }
  spend(ROCK_COST); S.road[e.i] = 1;
  S.events.splice(S.events.indexOf(e), 1);
  roadsChanged(); HOOK.toast('Rocks cleared, the road is open again'); HOOK.sound('build'); HOOK.changed();
  return true;
}
// the wildfire jumps to producers less than 2 tiles away; two empty tiles are a firebreak
function fireSpread(e) {
  const src = BY.get(S.occ[idx(e.x, e.y)]); if (!src) return;
  for (const b of S.bld) {
    if (b === src || !(isGather(b.kind) || isMake(b.kind)) || bReg(b) !== e.reg || burning(b)) continue;
    const gx = Math.max(0, b.x - (src.x + src.w), src.x - (b.x + b.w)), gy = Math.max(0, b.y - (src.y + src.h), src.y - (b.y + b.h));
    if (Math.max(gx, gy) >= 2) continue;
    S.events.push({ type: 'wildfire', reg: e.reg, x: b.x, y: b.y, until: S.t + DAY * HZ.wildfire.len, spreadAt: S.t + DAY * .25 });
    HOOK.toast(`🔥 <b>The fire spread</b> to the ${KINDS[b.kind].name}. Keep 2 empty tiles between heath buildings.`, 'bad');
    return;
  }
}
// the chip shown in the goal panel's event strip
function eventChip(e) {
  const I = EVENT_INFO[e.type], left = e.until >= FOREVER ? '' : ` · ${Math.max(1, Math.round((e.until - S.t) / DAY * 24))} h`;
  const name = e.type === 'festival' ? 'Festival in ' + townName(e.town) : I.name;
  if (e.type === 'rockfall') return `<button class="ev" data-rock="${e.i}" title="${hazardText(e)}">${I.icon} ${name} · clear ${fmt(ROCK_COST)}</button>`;
  return `<span class="ev" title="${eventText(e).replace(/"/g, '')}">${I.icon} ${name}${left}</span>`;
}
function worldClick(ev) {
  const r = ev.target.closest('[data-rock]'); if (!r) return false;
  const e = S.events.find(x => x.type === 'rockfall' && x.i === +r.dataset.rock);
  if (e) { cam.x = (e.i % MW + .5) * TS; cam.y = (((e.i / MW) | 0) + .5) * TS; clampCam(); clearRock(e); }
  return true;
}

// ---------------- survey and fog of war (point 18) ----------------
const SURVEY_R = 12;
// point 101: upgrades only change how far (12 / 16 / 20 tiles) and how fast it surveys. b.prog is the surveyed
// radius in units of SURVEY_R (1 = done at level 1), so old saves keep their progress.
const SURVEY_RS = [12, 16, 20];
const surveyR = b => SURVEY_RS[b.lvl - 1] || SURVEY_R;
const surveyDone = b => (b.prog || 0) >= surveyR(b) / SURVEY_R - 1e-9;
let seenV = 0;
const seenAt = i => !S.seen || !!S.seen[i];
function revealDisc(cx, cy, r) {
  let n = 0;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (!inb(x, y) || Math.hypot(x + .5 - cx, y + .5 - cy) > r) continue;
    const i = idx(x, y); if (!S.seen[i]) { S.seen[i] = 1; n++; }
  }
  if (n) seenV++;
  return n;
}
function revealRegion(r) { for (let i = 0; i < MW * MH; i++) if (W.reg[i] === r) S.seen[i] = 1; seenV++; }
function surveyTick() {
  for (const b of S.bld) {
    if (b.kind !== 'survey' || surveyDone(b)) continue;
    const R = surveyR(b), end = R / SURVEY_R;
    b.prog = Math.min(end, (b.prog || 0) + LV.speed[b.lvl - 1] / DAY);
    revealDisc(b.x + 1, b.y + 1, SURVEY_R * b.prog);
    if (b.prog >= end) {
      let found = new Set();
      for (let y = b.y - R; y <= b.y + R; y++) for (let x = b.x - R; x <= b.x + R; x++) if (inb(x, y) && W.dep[idx(x, y)] && Math.hypot(x - b.x - .5, y - b.y - .5) <= R) found.add(DEP[W.dep[idx(x, y)]].name);
      HOOK.toast(`<b>Survey done.</b> ${found.size ? 'Found: ' + [...found].join(', ') : 'Nothing worth digging around here'}.`, found.size ? 'big' : '');
    }
  }
}
function surveyStatus(b) {
  const R = surveyR(b), r = SURVEY_R * (b.prog || 0);
  return surveyDone(b) ? { t: 'ok', msg: `Survey done: deposits within ${R} tiles are on the map` } : { t: 'ok', msg: `Surveying… ${Math.round(r / R * 100)}% (radius ${Math.round(r)} of ${R} tiles)` };
}
// the region of chapter 1 starts surveyed; in free play the Valley does
function surveyStart() {
  S.seen = new Uint8Array(MW * MH);
  revealRegion(1);
}
// run-length encoding of S.seen for saves: [value of first run, run lengths...]
function rle(a) { const out = [a[0]]; let run = 1; for (let i = 1; i < a.length; i++) { if (a[i] === a[i - 1]) run++; else { out.push(run); run = 1; } } out.push(run); return out; }
function unrle(r, n) { const a = new Uint8Array(n); let v = r[0], p = 0; for (let k = 1; k < r.length; k++) { a.fill(v, p, Math.min(n, p + r[k])); p += r[k]; v = 1 - v; } return a; }
function drawSurvey(g, b, t, x0, y0) {
  g.fillStyle = '#e3dcc6'; rr(g, x0 + 6, y0 + 40, 52, 16, 4); g.fill();
  block(g, x0 + 10, y0 + 12, 34, 28, 12, KINDS.survey.roof, '#f6efde');
  door(g, x0 + 22, y0 + 31, 9, 9);
  // tripod and theodolite
  const tx = x0 + 50, ty = y0 + 34;
  g.strokeStyle = '#7d6a58'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(tx, ty - 10); g.lineTo(tx - 6, ty + 10); g.moveTo(tx, ty - 10); g.lineTo(tx + 6, ty + 10); g.moveTo(tx, ty - 10); g.lineTo(tx, ty + 11); g.stroke();
  g.fillStyle = '#d9a441'; rr(g, tx - 5, ty - 15, 10, 6, 2); g.fill();
  if (!surveyDone(b)) { const a = t * 1.2; g.strokeStyle = 'rgba(217,164,65,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tx, ty - 12); g.lineTo(tx + Math.cos(a) * 22, ty - 12 + Math.sin(a) * 22); g.stroke(); }
  g.fillStyle = '#c75b4a'; g.beginPath(); g.moveTo(x0 + 12, y0 + 6); g.lineTo(x0 + 12, y0 + 18); g.lineTo(x0 + 13.5, y0 + 18); g.lineTo(x0 + 13.5, y0 + 6); g.fill();
  g.beginPath(); g.moveTo(x0 + 13.5, y0 + 6); g.lineTo(x0 + 22, y0 + 9); g.lineTo(x0 + 13.5, y0 + 12); g.fill();
}
// haze over open land that hasn't been surveyed (deposits under it can't be built on)
let fogMask = null, fogV = -1;
function updateFogMask() {
  if (!S.seen) { fogMask = null; fogV = -1; return; }
  const v = seenV * 1000 + S.chapter + (isFree() ? 500 : 0);
  if (fogV !== v) {
    fogV = v;
    fogMask = landMask(i => W.reg[i] && regionOpen(W.reg[i]) && !S.seen[i] && W.town[i] < 0 ? [226, 219, 200, W.ter[i] === WATER ? 120 : 205] : [0, 0, 0, 0]);
  }
}
function drawFog(g) {
  if (!S.seen || compOn) return; // zoomed out, it is part of the terrain composites
  updateFogMask();
  drawMask(g, fogMask);
}

// ---------------- day and night (point 33) ----------------
const NIGHT_SLOW = .8;
const dayPhase = () => (S.t % DAY) / DAY;
const nightAmt = () => { const p = dayPhase(); return smooth(.72, .8, p) * (1 - smooth(.95, 1, p)); };
const isNight = () => nightAmt() > .5;
// a town is lit tonight once lanterns were delivered to it today
const townLit = b => b && b.litDay === S.day;
let litCache = { v: -1, m: new Map() };
// the town a depot's trucks set out from: the nearest open town on the same road network
function depotTown(dep) {
  if (litCache.v !== bldVersion) litCache = { v: bldVersion, m: new Map() };
  if (litCache.m.has(dep.id)) return litCache.m.get(dep.id);
  let best = null, bd = 1e9;
  for (const b of S.bld) if (b.kind === 'town' && b.net === dep.net && townOpen(b)) { const d = Math.hypot(b.x - dep.x, b.y - dep.y); if (d < bd) { bd = d; best = b; } }
  litCache.m.set(dep.id, best);
  return best;
}
function truckLit(tr) { const dep = BY.get(tr.depot); return !!dep && townLit(depotTown(dep)); }
// level 3+ towns buy a few lanterns each day for their street lamps (on top of their wants)
function lanternNeed(b) {
  if (b.lvl < 3 || !S.research.lamps || townWants(b).includes('lanterns') || b.litDay === S.day) return null;
  return { g: 'lanterns', n: 2, prio: 1 };
}
// soft warm light sprite for night glows
let glowImg = null;
function glow(g, x, y, r, a) {
  if (!glowImg) { glowImg = document.createElement('canvas'); glowImg.width = glowImg.height = 64; const gg = glowImg.getContext('2d'), gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,130,1)'); gr.addColorStop(.35, 'rgba(255,190,100,.55)'); gr.addColorStop(1, 'rgba(255,170,80,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64); }
  g.globalAlpha = Math.min(1, a); g.drawImage(glowImg, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}
function drawNight(g, tx0, ty0, tx1, ty1, t) {
  const n = nightAmt(); if (n <= 0) return;
  // 45.D1: a multiplied blue keeps colours rich instead of greying them out
  g.save(); g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgba(70,84,150,${.62 * n})`;
  g.fillRect(tx0 * TS, ty0 * TS, (tx1 - tx0) * TS, (ty1 - ty0) * TS);
  g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(18,26,64,${.12 * n})`;
  g.fillRect(tx0 * TS, ty0 * TS, (tx1 - tx0) * TS, (ty1 - ty0) * TS);
  g.globalCompositeOperation = 'lighter';
  // lit windows on buildings that are working, and street lamps along roads in towns
  for (const b of S.bld) {
    if (b.kind === 'town' || b.state !== 'work' || b.x + b.w < tx0 || b.x > tx1 || b.y + b.h < ty0 || b.y > ty1) continue;
    const x0 = b.x * TS, y0 = b.y * TS, f = .8 + .2 * Math.sin(t * 3 + b.id);
    for (const [wx, wy] of isMake(b.kind) && !['kiln', 'sawmill'].includes(b.kind) ? [[16.5, 39], [46.5, 39]] : [[b.w * TS / 2, b.h * TS * .45]]) {
      glow(g, x0 + wx, y0 + wy, 14, .7 * n * f);
      g.fillStyle = `rgba(255,226,150,${.7 * n})`; g.fillRect(x0 + wx - 2.5, y0 + wy - 2, 5, 4);
    }
  }
  if (cam.z > .4) for (let y = Math.max(0, ty0 | 0); y <= Math.min(MH - 1, ty1); y++) for (let x = Math.max(0, tx0 | 0); x <= Math.min(MW - 1, tx1); x++) {
    const i = idx(x, y); if (!S.road[i] || W.town[i] < 0 || (x + y) % 2) continue;
    const lx = x * TS + 5, ly = y * TS + 5;
    glow(g, lx, ly, 18, .55 * n);
    g.fillStyle = `rgba(255,240,190,${.9 * n})`; g.beginPath(); g.arc(lx, ly, 1.8, 0, 7); g.fill();
  }
  for (const b of S.bld) {
    if (b.kind !== 'town' || !townOpen(b) || b.x < tx0 - 8 || b.x > tx1 + 8 || b.y < ty0 - 8 || b.y > ty1 + 8) continue;
    const lit = townLit(b);
    for (const p of b.plots) {
      if (!p.on) continue;
      const x = (p.x + .5) * TS, y = (p.y + .55) * TS, f = .6 + .4 * Math.sin(t * 2 + p.s * 9);
      glow(g, x, y, TS * .7, .5 * n * f);
      // 118.4: warm lit windows on every house front
      if (cam.z > .45) {
        const w = 18 + p.s * 5, wy = (p.y + .5) * TS + (17 + p.s * 3) / 2 - 7, on = hash2(p.x + S.day, p.y) < .8;
        g.fillStyle = `rgba(255,196,110,${.85 * n * (.85 + .15 * f)})`;
        if (on) { g.fillRect(x - w / 2 + 2.5, wy, 5, 4); g.fillRect(x + w / 2 - 7.5, wy, 5, 4); }
      }
    }
    if (lit) for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2, x = (b.x + 1 + Math.cos(a) * 3.2) * TS, y = (b.y + 1.5 + Math.sin(a) * 3.2) * TS;
      glow(g, x, y, TS * 1.1, .6 * n);
    }
  }
  for (const tr of S.trucks) {
    if (tr.state === 'home' || tr.x < tx0 * TS || tr.x > tx1 * TS || tr.y < ty0 * TS || tr.y > ty1 * TS) continue;
    g.fillStyle = `rgba(255,236,170,${.3 * n * tr.alpha})`; g.beginPath(); g.arc(tr.x + Math.cos(tr.ang) * 12, tr.y + Math.sin(tr.ang) * 12, 7, 0, 7); g.fill();
  }
  // train headlamps and plane wing lights (45.C6)
  for (const L of S.links) {
    if (!L.poly || L.poly.length < 2) continue;
    const [x, y, a] = polyAt(L.poly, L.veh.s);
    if (x < tx0 * TS || x > tx1 * TS || y < ty0 * TS || y > ty1 * TS) continue;
    const ang = a + (vehFwd(L.veh) ? 0 : Math.PI), cx = Math.cos(ang), cy = Math.sin(ang);
    if (L.type === 'rail' && !inMtn(x, y)) {
      const grd = g.createRadialGradient(x + cx * 10, y + cy * 10, 1, x + cx * 18, y + cy * 18, 14);
      grd.addColorStop(0, `rgba(255,236,170,${.45 * n})`); grd.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x + cx * 18, y + cy * 18, 14, 0, 7); g.fill();
    } else if (L.type === 'air' && L.veh.state === 'go' && Math.sin(t * 6 + L.id) > .3) {
      const sc = .9 + smooth(0, 120, stopDist(L)) * .45;
      g.fillStyle = `rgba(255,80,70,${.8 * n})`; g.beginPath(); g.arc(x + (-6 * cx + 15 * cy) * sc, y + (-6 * cy - 15 * cx) * sc, 1.8, 0, 7); g.fill();
      g.fillStyle = `rgba(90,255,130,${.8 * n})`; g.beginPath(); g.arc(x + (-6 * cx - 15 * cy) * sc, y + (-6 * cy + 15 * cx) * sc, 1.8, 0, 7); g.fill();
    }
  }
  g.restore();
}

// ---------------- the rival on the map (point 34) ----------------
const RIVAL_COLOR = '#7a4a8c', RIVAL_MAX = 4;
const rivalDeps = () => (S.rival && S.rival.deps) || [];
const rivalAt = tid => rivalDeps().find(d => d.town === tid);
// loads a day the rival brings to a town
const rivalRate = b => 3 + 1.5 * b.lvl;
function rivalOcc(d, v) { for (let y = d.y; y < d.y + 2; y++) for (let x = d.x; x < d.x + 2; x++) S.occ[idx(x, y)] = v; roadsChanged(); }
function rivalBuild() {
  const R = S.rival;
  if (R.deps.length >= RIVAL_MAX) return;
  R.gone = R.gone || {};
  const towns = S.bld.filter(b => b.kind === 'town' && !b.site && townOpen(b) && b.served && !rivalAt(TOWNS[b.town].id) && !(S.t < (R.gone[TOWNS[b.town].id] || 0)));
  if (!towns.length) return;
  const b = towns[(Math.random() * towns.length) | 0], T = TOWNS[b.town];
  const m = S.money; S.money = 1e12;
  let spot = null;
  for (let r = 6; r < 12 && !spot; r++) for (let k = 0; k < 24 && !spot; k++) {
    const a = k / 24 * Math.PI * 2 + r, x = Math.round(T.x + .5 + Math.cos(a) * r), y = Math.round(T.y + 1 + Math.sin(a) * r);
    for (let d = 0; d < 4 && !spot; d++) { const c = canPlace('depot', x, y, d); if (c.ok) spot = { x, y, dir: d }; }
  }
  S.money = m;
  if (!spot) return;
  const d = { town: T.id, x: spot.x, y: spot.y, dir: spot.dir, me: [], rv: [], me0: S.stats.town[T.id] || 0, rvT: 0 };
  R.deps.push(d); rivalOcc(d, -2);
  HOOK.toast(`🏚 <b>${RIVAL}</b> opened a depot at ${T.name} and now supplies part of what it needs. Out-deliver them for a week to push them out.`, 'bad');
  HOOK.changed();
}
function rivalLeave(d, why) {
  const R = S.rival;
  R.deps.splice(R.deps.indexOf(d), 1); rivalOcc(d, 0);
  R.gone = R.gone || {}; R.gone[d.town] = S.t + DAY * 10; R.pushed = (R.pushed || 0) + 1;
  HOOK.toast(`🎉 <b>${RIVAL}</b> closed their depot at ${townName(d.town)}: ${why}.`, 'goal');
  repChange(3, `Pushed ${RIVAL} out of ${townName(d.town)}`);
  HOOK.changed();
}
// once a second: the rival tops up the town's shelves; each new day, compare the week's deliveries
function rivalTick() {
  const R = S.rival; if (!R) return;
  if (!R.deps) R.deps = [];
  if (R.next === undefined) R.next = S.t + DAY * 3;
  if (S.t >= R.next) { R.next = S.t + DAY * (3 + Math.random() * 2); rivalBuild(); }
  const newDay = R.day !== S.day; R.day = S.day;
  for (const d of R.deps.slice()) {
    const b = townById(d.town); if (!b) continue;
    let left = rivalRate(b) / DAY;
    const wants = townWants(b).slice().sort((x, y) => (b.stock[x] || 0) - (b.stock[y] || 0));
    for (const g of wants) { const room = townCap(b) * .6 - (b.stock[g] || 0); if (room <= 0) continue; const n = Math.min(room, left); add(b.stock, g, n); d.rvT += n; left -= n; if (left <= 0) break; }
    if (newDay) {
      const me = (S.stats.town[d.town] || 0) - d.me0; d.me0 = S.stats.town[d.town] || 0;
      d.me.push(Math.round(me)); d.rv.push(Math.round(d.rvT)); d.rvT = 0;
      if (d.me.length > 7) { d.me.shift(); d.rv.shift(); }
      const sm = d.me.reduce((a, x) => a + x, 0), sr = d.rv.reduce((a, x) => a + x, 0);
      if (d.me.length >= 7 && sm > sr) rivalLeave(d, `you delivered ${sm} loads this week to their ${sr}`);
    }
  }
}
// a line for the town panel
function rivalTownHtml(b) {
  const d = rivalAt(TOWNS[b.town].id); if (!d) return '';
  const sm = d.me.reduce((a, x) => a + x, 0), sr = d.rv.reduce((a, x) => a + x, 0);
  return `<div class="sec evbox">🏚 <b>${RIVAL}</b> has a depot here and fills part of the shelves (~${Math.round(rivalRate(b))} loads a day). Last ${d.me.length} day${d.me.length === 1 ? '' : 's'}: you ${sm}, them ${sr}. Out-deliver them over 7 days to push them out.</div>`;
}
function drawRival(g, t, vis) {
  for (const d of rivalDeps()) {
    if (!vis(d.x, d.y, 2, 2)) continue;
    drawBuilding(g, { kind: 'depot', x: d.x, y: d.y, w: 2, h: 2, dir: d.dir, lvl: 1, color: RIVAL_COLOR, id: -1, state: 'idle' }, t, true);
    const x = d.x * TS + 50, y = d.y * TS + 4;
    g.fillStyle = '#5b4636'; g.fillRect(x, y, 1.6, 18);
    g.fillStyle = RIVAL_COLOR; g.beginPath(); g.moveTo(x + 1.6, y); g.lineTo(x + 12, y + 3.5); g.lineTo(x + 1.6, y + 7); g.fill();
  }
}

// ---------------- endless free play (point 39) ----------------
// (filled in once village founding (point 19) has landed)

// ---------------- hooks from sim.js ----------------
function worldInit() {
  surveyStart();
  if (S.rival) Object.assign(S.rival, { deps: [], next: S.t + DAY * 3 });
}
function worldSave(data) { data.seen = S.seen ? rle(S.seen) : null; }
function worldLoad(data) {
  S.seen = data.seen ? unrle(data.seen, MW * MH) : new Uint8Array(MW * MH).fill(1); // older saves: everything surveyed
  seenV++;
  for (const d of rivalDeps()) rivalOcc(d, -2);
  for (const e of S.events) if (e.type === 'rockfall') S.road[e.i] = 0;
}
function worldTick() {
  surveyTick();
  for (const e of S.events.slice()) if (e.type === 'wildfire' && e.spreadAt && S.t >= e.spreadAt) { e.spreadAt = 0; fireSpread(e); }
  rivalTick();
}
