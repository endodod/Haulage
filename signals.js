'use strict';
// ======================= 70. roundabouts and traffic lights =======================
// Two upgrades for a junction (point 69), bought from the junction's panel (click a junction tile;
// research Traffic Control, chapter 3). S.junc = { tile: { t: 'ra' | 'tl', fav: 0 | 1 | 2 } }.
// - Roundabout: trucks never queue there and cross at 90% speed, but it takes the 4 corner tiles around
//   the junction: they must be empty and stay free of buildings.
// - Traffic lights: the two directions take turns (green / red). Trucks wait at red, but a green junction
//   doesn't slow down with traffic. A light can favour one direction (longer green for the main road).
const RA_COST = 120, TL_COST = 80, RA_MULT = .9, TL_MULT = .85, TL_GREEN = 5, TL_MAIN = 7, TL_SIDE = 3, TL_LOOK = 60;
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const juncCtlAt = i => { const c = S.junc && S.junc[i]; return c && isJunc(i) ? c : null; };
// called from junctionMult (roads.js): a controlled junction has a flat speed and no queue
// point 79: at a priority sign main-road trucks cross at full speed, side-road trucks at PR_SIDE
function juncCtl(i, tr) {
  const c = juncCtlAt(i); if (!c) return 0;
  if (c.t === 'pr') return tr && truckAxis(tr) === (c.main || 0) ? 1 : PR_SIDE;
  return c.t === 'ra' ? RA_MULT : TL_MULT;
}
const PR_COST = 20, PR_SIDE = .5, PR_WAIT = 4;
const truckAxis = tr => [3, 0, 1, 2][((Math.round(tr.ang / (Math.PI / 2)) % 4) + 4) % 4] % 2; // 0 north-south, 1 east-west
// a main-road truck on the junction or about to enter it
function mainBusy(t, axis, me) {
  const x = t % MW, y = (t / MW) | 0, near = [t];
  for (const d of axis ? [1, 3] : [0, 2]) { const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (inb(xx, yy)) near.push(idx(xx, yy)); }
  for (const o of S.trucks) {
    if (o === me || o.state !== 'move' || o.v < 3 || truckAxis(o) !== axis) continue; // a main-road truck that is standing still doesn't hold the side road up
    const j = truckTile(o); if (!near.includes(j)) continue;
    if (j === t) return true;
    // only trucks heading towards the junction
    const dx = (t % MW) - (j % MW), dy = ((t / MW) | 0) - ((j / MW) | 0);
    if (dx * Math.cos(o.ang) + dy * Math.sin(o.ang) > 0) return true;
  }
  return false;
}
// the 4 corner tiles of a roundabout can't take a building
function raBlock(i) {
  if (!S.junc) return false;
  const x = i % MW, y = (i / MW) | 0;
  for (const [dx, dy] of CORNERS) { const xx = x - dx, yy = y - dy; if (!inb(xx, yy)) continue; const c = S.junc[idx(xx, yy)]; if (c && c.t === 'ra') return true; }
  return false;
}
// green time of each axis: [north-south, east-west]
function tlGreens(c) { return c.fav === 1 ? [TL_SIDE, TL_MAIN] : c.fav === 2 ? [TL_MAIN, TL_SIDE] : [TL_GREEN, TL_GREEN]; }
// which axis is green at tile i: 0 north-south, 1 east-west (each junction runs a little out of step)
function tlGreen(i, c) {
  const [a, b] = tlGreens(c), t = (S.t + (i * 7.31) % (a + b)) % (a + b);
  return t < a ? 0 : 1;
}
// how fast a truck may go so it stops before a red light ahead (Infinity when nothing stops it)
function lightLimit(tr) {
  if (!S.junc || !tr.path) return Infinity;
  const p = tr.path;
  if (tr.nkp !== p) { tr.nkp = p; tr.nk = 0; }
  while (tr.nk < p.tiles.length && p.entryS[tr.nk] <= tr.s + 1.5) tr.nk++;
  const k = tr.nk; if (k < 1 || k >= p.tiles.length) return Infinity;
  const t = p.tiles[k], c = S.junc[t]; if (!c || (c.t !== 'tl' && c.t !== 'pr') || !isJunc(t)) return Infinity;
  const dist = p.entryS[k] - tr.s; if (dist > TL_LOOK) return Infinity;
  const axis = dirOf(p.tiles[k - 1], t) % 2; // DIRS: 0 S, 2 N → 0; 1 W, 3 E → 1
  if (c.t === 'pr') {
    if (axis === (c.main || 0) || dist > 24 || (tr.forceT || 0) > S.t || !mainBusy(t, c.main || 0, tr)) return Infinity;
    // a side-road truck that has waited PR_WAIT seconds noses out into the next gap anyway
    if (tr.yieldT !== S.t - 1 / 30 && tr.yieldT0 && S.t - tr.yieldT > 1) tr.yieldT0 = 0;
    if (!tr.yieldT0) tr.yieldT0 = S.t;
    tr.yieldT = S.t;
    if (S.t - tr.yieldT0 > PR_WAIT) { tr.forceT = S.t + 2; tr.yieldT0 = 0; return Infinity; }
    return Math.max(0, (dist - 5) * 4);
  }
  if (tlGreen(t, c) === axis) return Infinity;
  tr.redT = S.t;
  return Math.max(0, (dist - 5) * 4);
}
function canRoundabout(i) {
  if (!isJunc(i)) return 'Not a junction';
  const x = i % MW, y = (i / MW) | 0;
  for (const [dx, dy] of CORNERS) {
    const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) return 'Too close to the map edge';
    const j = idx(xx, yy);
    if (S.occ[j] || S.road[j] || S.rail[j] || W.ter[j] === WATER || W.ter[j] === MTN || W.ter[j] === CLIFF || W.town[j] >= 0) return 'A roundabout needs the 4 corner tiles around the junction free';
  }
  return '';
}
function buildJuncCtl(i, t) {
  if (!S.research.traffic) return 'Needs research: Traffic Control';
  if (!isJunc(i)) return 'Not a junction';
  const cost = t === 'ra' ? RA_COST : t === 'pr' ? PR_COST : TL_COST;
  if (t === 'ra') { const why = canRoundabout(i); if (why) return why; }
  if (S.money < cost) return 'Not enough money';
  if (!S.junc) S.junc = {};
  spend(cost); S.junc[i] = { t, paid: cost, fav: 0, main: t === 'pr' ? mainGuess(i) : 0 };
  HOOK.sound('build'); HOOK.changed();
  return '';
}
// the busier axis by the traffic heat (45.F3), or east-west
function mainGuess(i) {
  const x = i % MW, y = (i / MW) | 0, h = d => { const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; return inb(xx, yy) ? TRAFFIC.get(idx(xx, yy)) || 0 : 0; };
  return h(0) + h(2) > h(1) + h(3) ? 0 : 1;
}
// point 120: a removed control pays back what it cost (older saves: its price)
const juncPaid = j => j.paid != null ? j.paid : j.t === 'ra' ? RA_COST : j.t === 'pr' ? PR_COST : TL_COST;
function removeJuncCtl(i) { if (S.junc && S.junc[i]) { const r = refundOf(juncPaid(S.junc[i])); S.money += r; delete S.junc[i]; HOOK.sound('remove'); HOOK.changed(); return r; } return 0; }
// controls on tiles that are no longer junctions go away (roads.js keeps the junction map)
function juncClean() { if (S.junc) for (const k in S.junc) if (!isJunc(+k)) { S.money += refundOf(juncPaid(S.junc[k])); delete S.junc[k]; } }

// ---------------- drawing ----------------
function drawJuncCtl(g, t) {
  if (!S.junc) return;
  for (const k in S.junc) {
    const i = +k, c = S.junc[k]; if (!isJunc(i)) continue;
    const x = i % MW, y = (i / MW) | 0;
    if (x < VIS.tx0 - 2 || x > VIS.tx1 + 2 || y < VIS.ty0 - 2 || y > VIS.ty1 + 2) continue;
    const cx = (x + .5) * TS, cy = (y + .5) * TS;
    if (c.t === 'ra') {
      g.fillStyle = S.research.paving ? '#c4b8a2' : '#c9ad82'; g.beginPath(); g.arc(cx, cy, 27, 0, 7); g.fill();
      g.fillStyle = S.research.paving ? '#f3ebdc' : '#e9d6ab'; g.beginPath(); g.arc(cx, cy, 24.5, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 6.5, 0, 7); g.fill();
      g.fillStyle = '#7cbf6a'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      if (cam.z > .5) { g.strokeStyle = 'rgba(160,150,130,.8)'; g.lineWidth = 1.2; g.setLineDash([4, 5]); g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.stroke(); g.setLineDash([]); }
    } else if (c.t === 'pr') {
      // a yellow diamond on the main road, a give-way triangle on each side road
      const m = c.main || 0;
      for (const d of [0, 1, 2, 3]) {
        const ax = d % 2, px = cx + DIRS[d][0] * 14 + DIRS[d][1] * 11, py = cy + DIRS[d][1] * 14 - DIRS[d][0] * 11;
        if (!roadLink(i, d) || !roadT(nbTile(i, d))) continue;
        g.save(); g.translate(px, py);
        if (ax === m) { g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-4.5, -4.5, 9, 9); g.fillStyle = '#f2c230'; g.fillRect(-3, -3, 6, 6); }
        else { g.fillStyle = '#d9483b'; g.beginPath(); g.moveTo(-5, -4); g.lineTo(5, -4); g.lineTo(0, 5); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-2.6, -2.4); g.lineTo(2.6, -2.4); g.lineTo(0, 2.2); g.closePath(); g.fill(); }
        g.restore();
      }
    } else {
      const green = tlGreen(i, c);
      // one light per corner: the near-side light of each approach shows its axis
      for (const [dx, dy, ax] of [[-1, -1, 1], [1, 1, 1], [1, -1, 0], [-1, 1, 0]]) {
        const px = cx + dx * 13, py = cy + dy * 13;
        g.fillStyle = '#4a4440'; rr(g, px - 4.5, py - 4.5, 9, 9, 3); g.fill();
        g.fillStyle = green === ax ? '#5fd16a' : '#e5574a'; g.beginPath(); g.arc(px, py, 3.2, 0, 7); g.fill();
      }
      if (cam.z > .6) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.beginPath(); g.moveTo(cx + dx * 15 + dy * 9, cy + dy * 15 + dx * 9); g.lineTo(cx + dx * 15 - dy * 9, cy + dy * 15 - dx * 9); g.stroke(); } } // stop lines
    }
  }
}

// ---------------- panel ----------------
function openJunc(i) { if (typeof select === 'function') { select(null); closeSidePanels(); } UIS.veh = { k: 'junc', id: i }; const el = $('insp'); el.classList.remove('hidden'); el._h = ''; renderVehInsp(); HOOK.sound('click'); }
function renderJuncInsp(el) {
  const i = UIS.veh.id;
  if (!isJunc(i)) { UIS.veh = null; el.classList.add('hidden'); el._h = ''; return; }
  const c = juncCtlAt(i), q = (typeof JQ !== 'undefined' && JQ.get(i)) || 0;
  let h = `<div class="ih"><div><div class="n">${c ? (c.t === 'ra' ? 'Roundabout' : c.t === 'pr' ? 'Priority sign' : 'Traffic lights') : 'Junction'}</div><span class="l">${typeof regName === 'function' ? regName(i) : ''}</span></div><button class="x" data-jact="close" title="Close (Esc)">×</button></div>`;
  h += `<div class="st ${q >= 4 && !c ? 'warn' : 'ok'}"><i></i>${q ? q + ' truck' + (q > 1 ? 's' : '') + ' here right now' : 'Quiet right now'}</div>`;
  if (!c) {
    h += `<div class="sec"><p class="muted">Trucks slow down crossing a junction and queue when several arrive at once.</p>`;
    if (!S.research.traffic) h += `<p class="muted">Research <b>Traffic Control</b> (chapter 3) to build roundabouts and traffic lights here.</p>`;
    else {
      const why = canRoundabout(i);
      h += `<button class="btn" data-jact="ra" ${why ? 'disabled' : ''}>Roundabout · ${fmt(RA_COST)}</button><p class="muted">${why || 'No waiting: trucks flow through at 90% speed. Takes the 4 corner tiles.'}</p>`;
      h += `<button class="btn" data-jact="tl">Traffic lights · ${fmt(TL_COST)}</button><p class="muted">Directions take turns. No jams, but trucks may wait at red.</p>`;
      h += `<button class="btn" data-jact="pr">Priority sign · ${fmt(PR_COST)}</button><p class="muted">The main road crosses at full speed; side-road trucks slow to half and give way.</p>`;
    }
    h += `</div>`;
  } else if (c.t === 'tl') {
    const [a, b] = tlGreens(c);
    h += `<div class="sec"><h4>Green time · north–south ${a}s · east–west ${b}s</h4><div class="seg3">${['Equal', 'East–west main', 'North–south main'].map((n, k) => `<button class="${c.fav === k ? 'on' : ''}" data-jact="fav" data-k="${k}">${n}</button>`).join('')}</div><p class="muted">The main road gets the longer green.</p></div>`;
    h += `<div class="sec"><button class="btn ghost" data-jact="rm">Remove traffic lights</button></div>`;
  } else if (c.t === 'pr') {
    h += `<div class="sec"><h4>Main road</h4><div class="seg3">${['North–south', 'East–west'].map((n, k) => `<button class="${(c.main || 0) === k ? 'on' : ''}" data-jact="main" data-k="${k}">${n}</button>`).join('')}</div><p class="muted">Main-road trucks cross at full speed. Side-road trucks cross at ${PR_SIDE * 100}% and wait while main-road trucks pass.</p></div>`;
    h += `<div class="sec"><button class="btn ghost" data-jact="rm">Remove priority sign</button></div>`;
  } else h += `<div class="sec"><p class="muted">Trucks never queue here and cross at ${Math.round(RA_MULT * 100)}% speed.</p><button class="btn ghost" data-jact="rm">Remove roundabout</button></div>`;
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
$('insp').addEventListener('click', e => {
  const a = e.target.closest('[data-jact]'); if (!a || !UIS.veh || UIS.veh.k !== 'junc') return;
  const i = UIS.veh.id, act = a.dataset.jact;
  if (act === 'close') { UIS.veh = null; $('insp').classList.add('hidden'); return; }
  if (act === 'ra' || act === 'tl' || act === 'pr') { const why = buildJuncCtl(i, act); if (why) err(why); else HOOK.toast(`${act === 'ra' ? 'Roundabout' : act === 'pr' ? 'Priority sign' : 'Traffic lights'} built · ${fmt(act === 'ra' ? RA_COST : act === 'pr' ? PR_COST : TL_COST)}`); }
  else if (act === 'main') { const c = juncCtlAt(i); if (c) c.main = +a.dataset.k; }
  else if (act === 'fav') { const c = juncCtlAt(i); if (c) c.fav = +a.dataset.k; }
  else if (act === 'rm') { const r = removeJuncCtl(i); HOOK.toast(`Removed · +${fmt(r)}`); }
  $('insp')._h = ''; renderVehInsp();
});

// ======================= 78. town streets =======================
// From chapter 3 (and in free play), road tiles on or next to town land are town streets: trucks drive them
// at STREET_MULT, and highways / four-lane roads can't be built there. Passing a town costs time: build bypasses.
const STREET_MULT = .9, STREET_CH = 3;
const streetsOn = () => isFree() || S.chapter >= STREET_CH;
let streetMap = null; // town index + 1 of the town whose land a street tile is on or next to
function streetOf(i) {
  if (!streetMap) {
    streetMap = new Int16Array(MW * MH);
    for (let j = 0; j < MW * MH; j++) {
      if (W.town[j] < 0) continue;
      const x = j % MW, y = (j / MW) | 0;
      streetMap[j] = W.town[j] + 1;
      for (const [dx, dy] of DIRS) if (inb(x + dx, y + dy) && !streetMap[idx(x + dx, y + dy)]) streetMap[idx(x + dx, y + dy)] = W.town[j] + 1;
    }
  }
  return streetMap[i];
}
const isStreet = i => streetOf(i) > 0;
// only through-traffic is slowed: a truck delivering to (or loading at) this town drives its streets normally
function streetMult(tr) {
  if (!streetsOn()) return 1;
  const i = truckTile(tr); if (i < 0 || !S.road[i]) return 1;
  const t = streetOf(i); if (!t) return 1;
  const j = tr.job, b = j && BY.get(tr.goal === 'src' ? j.src : j.dst);
  if (b && b.kind === 'town' && b.town === t - 1) return 1;
  return STREET_MULT;
}
// a highway or four-lane plan through town streets is refused (the plan's tiles that would be upgraded)
function streetBlocks(p) { return streetsOn() && p.tiles.some(i => !entOf[i] && isStreet(i)); }
const STREET_WHY = 'Highways can’t run through town streets: build a bypass round the town';
function drawStreets(g) {
  if (!streetsOn()) return;
  g.fillStyle = 'rgba(255,190,90,.35)';
  for (let y = Math.max(0, VIS.ty0); y <= Math.min(MH - 1, VIS.ty1); y++) for (let x = Math.max(0, VIS.tx0); x <= Math.min(MW - 1, VIS.tx1); x++) {
    const i = idx(x, y); if (S.road[i] && isStreet(i)) g.fillRect(x * TS + 9, y * TS + 9, TS - 18, TS - 18);
  }
}

// ======================= 80. rush hour =======================
// Mornings and evenings, towns of level 3+ fill the roads on and within RUSH_R tiles of their land with local
// carts: those tiles count extra trucks for congestion (town level − 1, at most RUSH_MAX = 2; was 5, softened in point 12). From chapter 3, like streets.
const RUSH_R = 3, RUSH_MAX = 2, RUSH = [[.06, .2], [.58, .72]];
const rushNow = () => streetsOn() && RUSH.some(([a, b]) => { const p = dayPhase(); return p >= a && p < b; });
let rushCache = { k: '', a: null, t: -1 };
function rushMap() {
  if (rushCache.t === S.t && rushCache.a) return rushCache.a; // checked once per tick
  rushCache.t = S.t;
  const towns = S.bld.filter(b => b.kind === 'town' && !b.site && b.lvl >= 2);
  const k = roadVersion + ':' + towns.map(b => b.id + '.' + b.lvl).join(',');
  if (rushCache.k === k && rushCache.a) return rushCache.a;
  rushCache.t = S.t;
  const a = new Uint8Array(MW * MH), lvl = new Map(towns.filter(b => b.lvl >= 3).map(b => [b.town, Math.min(RUSH_MAX, b.lvl - 1)]));
  if (lvl.size) for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i]) continue;
    const x = i % MW, y = (i / MW) | 0; let m = 0;
    for (let dy = -RUSH_R; dy <= RUSH_R; dy++) for (let dx = -RUSH_R; dx <= RUSH_R; dx++) {
      if (!inb(x + dx, y + dy)) continue; const t = W.town[idx(x + dx, y + dy)]; if (t >= 0 && lvl.has(t)) m = Math.max(m, lvl.get(t));
    }
    a[i] = m;
  }
  rushCache = { k, a, t: S.t };
  return a;
}
// extra 'trucks' on tile i right now
const rushAt = i => rushNow() ? rushMap()[i] : 0;
function drawRush(g) {
  if (!rushNow()) return;
  const a = rushMap();
  g.fillStyle = 'rgba(200,90,200,.35)';
  for (let y = Math.max(0, VIS.ty0); y <= Math.min(MH - 1, VIS.ty1); y++) for (let x = Math.max(0, VIS.tx0); x <= Math.min(MW - 1, VIS.tx1); x++) {
    const i = idx(x, y); if (a[i]) { g.beginPath(); g.arc((x + .5) * TS, (y + .5) * TS, 3 + a[i], 0, 7); g.fill(); }
  }
}
