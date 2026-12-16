'use strict';
// ======================= road traffic and network design (points 69, 72, 73) =======================
// 69: a road tile with 3 or 4 road neighbours is a junction. Trucks slow down crossing it, more so
// when other trucks are on it at the same time (they take turns), so a busy junction queues.
const JUNC_SLOW = .85, JUNC_EACH = .85, JUNC_MIN = .5, JUNC_BUSY = 4, JUNC_PROB_S = 30;
let juncCache = { v: -1, a: null, list: [] };
const roadT = i => S.road[i] && !entOf[i]; // building entrances don't make a junction
function juncMap() {
  if (juncCache.v === roadVersion && juncCache.a) return juncCache;
  const a = new Uint8Array(MW * MH), list = [];
  for (let i = 0; i < MW * MH; i++) {
    if (!roadT(i)) continue;
    const x = i % MW, y = (i / MW) | 0; let n = 0;
    for (let d = 0; d < 4; d++) if (roadLink(i, d) && roadT(nbTile(i, d))) n++;
    if (n >= 3) { a[i] = 1; list.push(i); }
  }
  juncCache = { v: roadVersion, a, list };
  return juncCache;
}
const isJunc = i => i >= 0 && juncMap().a[i] === 1;
function junctionMult(tr) {
  const i = truckTile(tr); if (i < 0 || !isJunc(i)) return 1;
  if (typeof juncCtl === 'function') { const m = juncCtl(i, tr); if (m) return m; } // roundabouts and lights (point 70, signals.js)
  const others = Math.max(0, congestAt(i) - 1);
  return Math.max(JUNC_MIN, JUNC_SLOW * Math.pow(JUNC_EACH, others));
}
// queue at each junction right now: moving trucks on it and on the four tiles next to it
const JQ = new Map();
function juncTick(dt) {
  JQ.clear();
  if (!congestList.length) return;
  const J = juncMap().a, T = S.today;
  if (!T.jb) T.jb = {}; if (!T.jq) T.jq = {};
  for (const i of congestList) {
    const x = i % MW, y = (i / MW) | 0;
    for (let d = -1; d < 4; d++) {
      const xx = d < 0 ? x : x + DIRS[d][0], yy = d < 0 ? y : y + DIRS[d][1]; if (!inb(xx, yy)) continue;
      const j = idx(xx, yy); if (!J[j] || JQ.has(j)) continue;
      let q = congestAt(j); for (const [dx, dy] of DIRS) if (inb(xx + dx, yy + dy)) q += congestAt(idx(xx + dx, yy + dy));
      JQ.set(j, q);
      if (q > (T.jq[j] || 0)) T.jq[j] = q;
      if (q >= JUNC_BUSY) T.jb[j] = (T.jb[j] || 0) + dt;
    }
  }
}
// seconds each junction spent with a queue of JUNC_BUSY+ trucks, today and yesterday
function juncBusy() {
  const o = {}, last = S.hist[S.hist.length - 1];
  for (const src of [S.today.jb, last && last.jb]) for (const k in src || {}) o[k] = (o[k] || 0) + src[k];
  return o;
}
function nearestBld(i) {
  const x = i % MW, y = (i / MW) | 0; let best = null, bd = 1e9;
  for (const b of S.bld) { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
  return best;
}
const regName = i => { const r = W.reg[i]; return REGIONS[r] ? REGIONS[r].name : 'region ' + r; };
function roadProblems() {
  const out = [], J = juncMap().a, jb = juncBusy();
  const busy = Object.keys(jb).map(Number).filter(i => J[i] && jb[i] >= JUNC_PROB_S).sort((a, b) => jb[b] - jb[a]).slice(0, 3);
  for (const i of busy) {
    const b = nearestBld(i); if (!b) continue;
    out.push({ id: b.id, sev: 1, ico: '🚦', t: `Busy junction · ${regName(i)}`, m: `Trucks queued ${Math.round(jb[i])} s here today and yesterday. A second road or a highway around it helps.`, tile: i });
  }
  return out;
}
// traffic view: a marker on every junction, red with the queue when it is busy
function drawJunctions(g) {
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH), jb = juncBusy();
  g.save(); g.lineWidth = 2.5; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 13px Nunito, sans-serif';
  for (const i of juncMap().list) {
    const x = (i % MW) * TS + TS / 2, y = ((i / MW) | 0) * TS + TS / 2;
    if (x < wx0 - TS || x > wx1 + TS || y < wy0 - TS || y > wy1 + TS) continue;
    const q = JQ.get(i) || 0, busy = q >= JUNC_BUSY || (jb[i] || 0) >= JUNC_PROB_S;
    g.fillStyle = busy ? '#e0765a' : 'rgba(255,255,255,.85)'; g.strokeStyle = busy ? '#fff' : 'rgba(60,50,40,.7)';
    g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); g.fill(); g.stroke();
    if (q >= 2) { g.fillStyle = busy ? '#fff' : '#3d342c'; g.fillText(q, x, y + .5); }
  }
  g.restore();
}
// how much traffic (congestion, junctions, trucks ahead) slows trucks: sum of speed ratio × time, per region
function trafStat(tr, ratio, dt) {
  const T = S.today; if (!T.tv) T.tv = [0, 0]; if (!T.tvr) T.tvr = {};
  T.tv[0] += ratio * dt; T.tv[1] += dt;
  const i = truckTile(tr); if (i < 0) return;
  const r = W.reg[i]; const o = T.tvr[r] || (T.tvr[r] = [0, 0]); o[0] += ratio * dt; o[1] += dt;
}
// the day's traffic numbers for S.hist: average speed share, truck-seconds lost, the busiest junctions
function roadDay(T) {
  const jb = {}; Object.keys(T.jb || {}).sort((a, b) => T.jb[b] - T.jb[a]).slice(0, 6).forEach(k => { jb[k] = Math.round(T.jb[k]); });
  const tv = T.tv || [0, 0], tvr = {};
  for (const r in T.tvr || {}) if (T.tvr[r][1] > 5) tvr[r] = Math.round(T.tvr[r][0] / T.tvr[r][1] * 100);
  return { jb, tsp: tv[1] > 5 ? Math.round(tv[0] / tv[1] * 100) : null, tlost: Math.round(tv[1] - tv[0]), tmv: Math.round(tv[1]), tvr };
}

// ---------------- 72. one-way roads ----------------
// S.ow = { tile: dir } (DIRS index). A one-way tile can't be driven against its direction, and a
// truck can't enter it going backwards; turning off or onto it sideways at a junction is fine.
// Every road network must stay strongly connected (every tile reaches every other), so the
// distance-field route finder and the components in ensureNets stay valid.
const OPP = d => (d + 2) % 4;
let owCache = { ref: null, ver: -1, a: null, n: 0 }, owVer = 0;
function owArr() {
  const O = S.ow || (S.ow = {});
  if (owCache.ref === O && owCache.ver === owVer) return owCache;
  const a = new Int8Array(MW * MH); let n = 0;
  for (const k in O) { a[+k] = O[k] + 1; n++; }
  owCache = { ref: O, ver: owVer, a, n };
  return owCache;
}
function canGo(a, b, d) { // d: the direction from tile a to tile b
  if (!roadLink(a, d)) return false; // point 84: only connected road tiles
  const c = owArr(); if (!c.n) return true;
  const o = OPP(d) + 1;
  return c.a[a] !== o && c.a[b] !== o;
}
// can every road tile of component c reach every other, both ways?
function strongOk(c) {
  ensureNets();
  const tiles = []; for (let i = 0; i < MW * MH; i++) if (comp[i] === c && S.road[i]) tiles.push(i);
  if (tiles.length < 2) return true;
  for (const back of [false, true]) {
    const seen = new Uint8Array(MW * MH), q = [tiles[0]]; seen[tiles[0]] = 1; let n = 1;
    while (q.length) {
      const j = q.pop(), x = j % MW, y = (j / MW) | 0;
      for (let d = 0; d < 4; d++) {
        const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (!inb(xx, yy)) continue;
        const k = idx(xx, yy); if (!S.road[k] || seen[k]) continue;
        if (back ? !canGo(k, j, OPP(d)) : !canGo(j, k, d)) continue;
        seen[k] = 1; n++; q.push(k);
      }
    }
    if (n < tiles.length) return false;
  }
  return true;
}
// Alt-drag in road mode: mark the dragged road one-way in the drag direction (again over the same
// one-way road in the same direction: back to two-way). Junction tiles and entrances stay two-way.
function setOneWay(tiles) {
  if (!tiles || tiles.length < 2) return 'Drag along a road to make it one-way';
  const O = S.ow || (S.ow = {}), old = {}, mark = [];
  for (let k = 0; k < tiles.length - 1; k++) {
    const a = tiles[k], b = tiles[k + 1];
    if (!S.road[a] || !S.road[b] || entOf[a] || isJunc(a)) continue;
    mark.push([a, dirOf(a, b)]);
  }
  if (!mark.length) return 'Drag along a road to make it one-way';
  const clear = mark.every(([a, d]) => O[a] === d);
  for (const [a, d] of mark) { old[a] = O[a]; if (clear) delete O[a]; else O[a] = d; }
  owVer++;
  ensureNets();
  if (!clear && !strongOk(comp[tiles[0]])) {
    for (const a in old) { if (old[a] == null) delete O[a]; else O[a] = old[a]; }
    owVer++;
    return 'That would cut off part of the road network: one-way roads need a way back, so dead ends and single roads to a building must stay two-way';
  }
  fieldCache.clear(); bldVersion++;
  checkTrucksAfterRoadChange();
  HOOK.sound('road');
  HOOK.toast(clear ? `Road is two-way again (${mark.length} tile${mark.length > 1 ? 's' : ''})` : `One-way road · ${mark.length} tile${mark.length > 1 ? 's' : ''}`, 'big');
  return '';
}
// after roads are built or removed: drop marks on tiles that are no longer road, and if a network
// lost its way back, make its one-way roads two-way again
let owChecked = -1;
function owCheck() {
  if (owChecked === roadVersion) return; owChecked = roadVersion;
  const O = S.ow; if (!O) return;
  let ch = false;
  for (const k in O) if (!S.road[+k] || entOf[+k]) { delete O[k]; ch = true; }
  if (ch) owVer++;
  if (!owArr().n) return;
  ensureNets();
  const comps = new Set(Object.keys(O).map(k => comp[+k]));
  for (const c of comps) {
    if (strongOk(c)) continue;
    let n = 0; for (const k in O) if (comp[+k] === c) { delete O[k]; n++; }
    owVer++; fieldCache.clear(); bldVersion++;
    HOOK.toast(`${n} one-way road tile${n > 1 ? 's' : ''} turned two-way: the road change left no way back`, 'bad');
  }
}
// arrows on one-way tiles
function drawOneWay(g) {
  const c = owArr(); if (!c.n || cam.z < .25) return;
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH);
  g.save(); g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const k in S.ow) {
    const i = +k, x = (i % MW) * TS + TS / 2, y = ((i / MW) | 0) * TS + TS / 2;
    if (x < wx0 - TS || x > wx1 + TS || y < wy0 - TS || y > wy1 + TS) continue;
    const [dx, dy] = DIRS[S.ow[k]], px = -dy, py = dx;
    for (const [col, w] of [['rgba(60,50,40,.45)', 5.5], ['rgba(255,255,255,.92)', 3]]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      g.moveTo(x - dx * 2 + px * 5, y - dy * 2 + py * 5); g.lineTo(x + dx * 5, y + dy * 5); g.lineTo(x - dx * 2 - px * 5, y - dy * 2 - py * 5);
      g.stroke();
    }
  }
  g.restore();
}

// ---------------- 73. traffic goals and a road score ----------------
// From chapter 3 each chapter has a bonus road goal (not needed to finish the chapter): keep traffic
// flowing for 3 days in a row. It cycles through three kinds and gets a little stricter.
const RG_DAYS = 3, RG_MIN_MOVE = 120; // a day only counts with at least 2 truck-minutes on the road
function roadGoalDef(ch) {
  const k = (ch - 3) % 3, thr = Math.min(90, 75 + Math.floor((ch - 3) / 3) * 5);
  const r = chapterRegions(ch)[0], rn = REGIONS[r] ? REGIONS[r].name : 'the new region';
  if (k === 0) return { type: 'flow', thr, t: `Trucks drive at ${thr}%+ of full speed for ${RG_DAYS} days`, h: 'Average over all your trucks while they drive (statistics screen, Road score). Junctions, busy roads and trucks bunching up slow them down.' };
  if (k === 1) return { type: 'nojam', t: `No junction jams for ${RG_DAYS} days`, h: `No junction may have a queue of ${JUNC_BUSY}+ trucks for more than 10 seconds a day. The traffic view (M) shows junctions; a second road, a one-way loop or a highway around a busy one helps.` };
  return { type: 'town', thr, r, t: `Trucks in ${rn} at ${thr}%+ speed for ${RG_DAYS} days`, h: `Only counts trucks driving in ${rn}.` };
}
function roadGoal() {
  if (isFree() || S.chal || S.won || S.chapter < 3) return null;
  if (!S.roadGoal || S.roadGoal.ch !== S.chapter) S.roadGoal = { ch: S.chapter, streak: 0, done: 0 };
  return Object.assign({}, roadGoalDef(S.chapter), S.roadGoal);
}
function roadDayOk(G, h) {
  if (!h || !(h.tmv >= RG_MIN_MOVE)) return false;
  if (G.type === 'flow') return h.tsp != null && h.tsp >= G.thr;
  if (G.type === 'nojam') return Object.values(h.jb || {}).every(v => v <= 10);
  return (h.tvr || {})[G.r] >= G.thr;
}
function roadGoalDay() {
  const G = roadGoal(); if (!G || G.done) return;
  const h = S.hist[S.hist.length - 1];
  S.roadGoal.streak = roadDayOk(G, h) ? S.roadGoal.streak + 1 : 0;
  if (S.roadGoal.streak >= RG_DAYS) {
    S.roadGoal.done = 1;
    const r = 400 * S.chapter; earn(r, 1); repChange(3, 'smooth traffic');
    HOOK.toast(`Road goal done: <b>${G.t}</b> <span class="rw">+${fmt(r)}</span>`, 'goal'); HOOK.sound('goal');
  }
}
function roadGoalHTML() {
  const G = roadGoal(); if (!G || goalCollapsed) return '';
  return `<div class="gl rgoal"><div class="gi ${G.done ? 'done' : ''}" title="${G.h}"><i></i><span class="gt">🛣 Bonus: ${G.t}</span>${G.done ? '' : `<span class="gp">${G.streak}/${RG_DAYS}</span>`}</div></div>`;
}
// road score card for the statistics screen (Overview)
function roadScoreHTML(D) {
  const mv = D.filter(d => d.tmv > 5), tot = mv.reduce((a, d) => a + d.tmv, 0);
  const avg = tot ? Math.round(mv.reduce((a, d) => a + (d.tsp || 0) * d.tmv, 0) / tot) : null;
  const mvd = mv.filter(d => !d.live), lost = mvd.length ? mvd.reduce((a, d) => a + d.tlost, 0) / mvd.length : 0; // whole days only (today so far is partial)
  const jb = {}; for (const d of D) for (const k in d.jb || {}) jb[k] = (jb[k] || 0) + d.jb[k];
  const worst = Object.keys(jb).filter(k => jb[k] >= 1).sort((a, b) => jb[b] - jb[a]).slice(0, 4);
  const sp = D.filter(d => d.tsp != null);
  let h = `<div class="lcard"><h4>Road score</h4>`;
  h += `<div class="kv"><span>Average truck speed</span><b>${avg == null ? '—' : avg + '%'}</b></div>`;
  h += `<div class="kv"><span>Time lost to traffic per day</span><b>${Math.round(lost / 60)} truck-min</b></div>`;
  const G = roadGoal(); if (G) h += `<div class="kv"><span>Road goal</span><b>${G.done ? 'done' : G.streak + '/' + RG_DAYS + ' days'}</b></div>`;
  h += sp.length > 1 ? svgChart(sp, [{ v: sp.map(d => d.tsp), c: '#4fb0b8', name: 'truck speed %' }], null, { w: 260, h: 70, max: 100, label: 'Average truck speed per day' }) : '';
  h += `<div style="margin-top:6px;font-size:12px;font-weight:800;color:var(--muted)">Worst junctions</div>`;
  h += worst.length ? worst.map(k => `<div class="kv"><span>${regName(+k)} · ${(+k % MW)},${((+k / MW) | 0)}</span><b>${Math.round(jb[k])} s queued</b></div>`).join('') : '<p class="muted" style="margin:2px 0">No queues at junctions.</p>';
  return h + `</div>`;
}
