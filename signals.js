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
function juncCtl(i) { const c = juncCtlAt(i); return c ? (c.t === 'ra' ? RA_MULT : TL_MULT) : 0; }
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
  const t = p.tiles[k], c = S.junc[t]; if (!c || c.t !== 'tl' || !isJunc(t)) return Infinity;
  const dist = p.entryS[k] - tr.s; if (dist > TL_LOOK) return Infinity;
  const axis = dirOf(p.tiles[k - 1], t) % 2; // DIRS: 0 S, 2 N → 0; 1 W, 3 E → 1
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
  const cost = t === 'ra' ? RA_COST : TL_COST;
  if (t === 'ra') { const why = canRoundabout(i); if (why) return why; }
  if (S.money < cost) return 'Not enough money';
  if (!S.junc) S.junc = {};
  spend(cost); S.junc[i] = { t, fav: 0 };
  HOOK.sound('build'); HOOK.changed();
  return '';
}
function removeJuncCtl(i) { if (S.junc && S.junc[i]) { delete S.junc[i]; HOOK.sound('remove'); HOOK.changed(); } }
// controls on tiles that are no longer junctions go away (roads.js keeps the junction map)
function juncClean() { if (S.junc) for (const k in S.junc) if (!isJunc(+k)) delete S.junc[k]; }

// ---------------- drawing ----------------
function drawJuncCtl(g, t) {
  if (!S.junc) return;
  for (const k in S.junc) {
    const i = +k, c = S.junc[k]; if (!isJunc(i)) continue;
    const x = i % MW, y = (i / MW) | 0;
    if (x < VIS.tx0 - 2 || x > VIS.tx1 + 2 || y < VIS.ty0 - 2 || y > VIS.ty1 + 2) continue;
    const cx = (x + .5) * TS, cy = (y + .5) * TS;
    if (c.t === 'ra') {
      g.fillStyle = S.research.paving ? '#b9b3a7' : '#cdb38a'; g.beginPath(); g.arc(cx, cy, 27, 0, 7); g.fill();
      g.fillStyle = S.research.paving ? '#f6f3ec' : '#ecdcb6'; g.beginPath(); g.arc(cx, cy, 24.5, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 6.5, 0, 7); g.fill();
      g.fillStyle = '#7cbf6a'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill();
      if (cam.z > .5) { g.strokeStyle = 'rgba(160,150,130,.8)'; g.lineWidth = 1.2; g.setLineDash([4, 5]); g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.stroke(); g.setLineDash([]); }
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
function openJunc(i) { if (typeof select === 'function') select(null); UIS.veh = { k: 'junc', id: i }; const el = $('insp'); el.classList.remove('hidden'); el._h = ''; renderVehInsp(); HOOK.sound('click'); }
function renderJuncInsp(el) {
  const i = UIS.veh.id;
  if (!isJunc(i)) { UIS.veh = null; el.classList.add('hidden'); el._h = ''; return; }
  const c = juncCtlAt(i), q = (typeof JQ !== 'undefined' && JQ.get(i)) || 0;
  let h = `<div class="ih"><div><div class="n">${c ? (c.t === 'ra' ? 'Roundabout' : 'Traffic lights') : 'Junction'}</div><span class="l">${typeof regName === 'function' ? regName(i) : ''}</span></div><button class="x" data-jact="close" title="Close (Esc)">×</button></div>`;
  h += `<div class="st ${q >= 4 && !c ? 'warn' : 'ok'}"><i></i>${q ? q + ' truck' + (q > 1 ? 's' : '') + ' here right now' : 'Quiet right now'}</div>`;
  if (!c) {
    h += `<div class="sec"><p class="muted">Trucks slow down crossing a junction and queue when several arrive at once.</p>`;
    if (!S.research.traffic) h += `<p class="muted">Research <b>Traffic Control</b> (chapter 3) to build roundabouts and traffic lights here.</p>`;
    else {
      const why = canRoundabout(i);
      h += `<button class="btn" data-jact="ra" ${why ? 'disabled' : ''}>Roundabout · ${fmt(RA_COST)}</button><p class="muted">${why || 'No waiting: trucks flow through at 90% speed. Takes the 4 corner tiles.'}</p>`;
      h += `<button class="btn" data-jact="tl">Traffic lights · ${fmt(TL_COST)}</button><p class="muted">Directions take turns. No jams, but trucks may wait at red.</p>`;
    }
    h += `</div>`;
  } else if (c.t === 'tl') {
    const [a, b] = tlGreens(c);
    h += `<div class="sec"><h4>Green time · north–south ${a}s · east–west ${b}s</h4><div class="seg3">${['Equal', 'East–west main', 'North–south main'].map((n, k) => `<button class="${c.fav === k ? 'on' : ''}" data-jact="fav" data-k="${k}">${n}</button>`).join('')}</div><p class="muted">The main road gets the longer green.</p></div>`;
    h += `<div class="sec"><button class="btn ghost" data-jact="rm">Remove traffic lights</button></div>`;
  } else h += `<div class="sec"><p class="muted">Trucks never queue here and cross at ${Math.round(RA_MULT * 100)}% speed.</p><button class="btn ghost" data-jact="rm">Remove roundabout</button></div>`;
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
$('insp').addEventListener('click', e => {
  const a = e.target.closest('[data-jact]'); if (!a || !UIS.veh || UIS.veh.k !== 'junc') return;
  const i = UIS.veh.id, act = a.dataset.jact;
  if (act === 'close') { UIS.veh = null; $('insp').classList.add('hidden'); return; }
  if (act === 'ra' || act === 'tl') { const why = buildJuncCtl(i, act); if (why) err(why); else HOOK.toast(`${act === 'ra' ? 'Roundabout' : 'Traffic lights'} built · ${fmt(act === 'ra' ? RA_COST : TL_COST)}`); }
  else if (act === 'fav') { const c = juncCtlAt(i); if (c) c.fav = +a.dataset.k; }
  else if (act === 'rm') removeJuncCtl(i);
  $('insp')._h = ''; renderVehInsp();
});
