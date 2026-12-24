'use strict';
// ======================= game state & simulation =======================
let S = null;
const BY = new Map();
let comp = new Int32Array(MW * MH).fill(-1);
let entOf = new Int32Array(MW * MH);
let netsDirty = true, roadVersion = 0, bldVersion = 0;
// distance fields are MW*MH 16-bit ints (75 KB) each. Job search reads the field of every source and sink on the network,
// so the cache holds one per building side (point 140: a cap of 120 made a big late game rebuild them all the time)
const fieldCache = new Map(), fieldMax = () => Math.min(800, Math.max(120, S.bld.length * 2 + 40)), fieldQ = new Int32Array(MW * MH);
const HOOK = { toast() {}, float() {}, sound() {}, changed() {}, gameOver() {}, victory() {}, chapter() {} };
const LANE = 5.5, ACC = 70, BLOCK_T = 2.5, PASS_T = 1.5;
// point 111: every depot has the same colour and every warehouse its own (KINDS roof); they carry numbers (#1, #2 ...) instead
const DEPOT_COLOR = '#5b8fd1';
const NUMBERED = { depot: 1, warehouse: 1 };
// the lowest number no building of this kind uses, so a removed depot's number is reused
function nextNum(kind) { const used = new Set(S.bld.filter(x => x.kind === kind).map(x => x.num)); let n = 1; while (used.has(n)) n++; return n; }
const bNum = b => b && b.num ? ' #' + b.num : '';

const townCap = b => 8 + 4 * b.lvl;
const townCons = b => (.06 + .02 * b.lvl) * curDiff().cons; // towns eat faster in later chapters (point 11)
const isFree = () => S.mode === 'free';
const regionOpen = r => !r || (isFree() ? !!REGIONS[r].ch : regionCh(r) <= S.chapter);
const tileOpen = i => regionOpen(W.reg[i]);
const dayNum = () => Math.floor(S.t / DAY) + 1;
const seasonIdx = () => S.winter ? 3 : Math.floor(S.t / DAY / SEASON_DAYS) % 4; // S.winter: the Endless Winter challenge
const isWinter = () => seasonIdx() === 3;
const priceMult = () => (.9 + S.rep / 500) /* point 12, cozy: ×0.9–1.1 (was ×0.8–1.2), so a reputation dip doesn't also crash income */ * (typeof condOn === 'function' && condOn('lean') ? .85 : 1);
const townOpen = b => regionOpen(TOWNS[b.town].reg);
const prodCap = b => LV.cap[b.lvl - 1];
const inCap = b => [12, 18, 30][b.lvl - 1] || 30; // two truckloads from level 1 (point 12: one load left workshops idle while the next truck drove), more at level 2–3 for long routes (point 97)
const whCap = b => LV.wcap[b.lvl - 1];
const truckCap = d => (S.research.trucks3 ? 8 : S.research.trucks2 ? 6 : 4) + (d && d.kind === 'depot' ? DEP_LV.capAdd[d.lvl - 1] || 0 : 0); // point 97: depot level 4–5 adds load
const truckSpeed = () => TS * 1.8 * (S.research.paving ? 1.4 : 1) * (isWinter() && !S.research.plough ? .7 : 1);
const sum = o => { let s = 0; for (const k in o) s += o[k]; return s; };
const add = (o, k, n) => { o[k] = (o[k] || 0) + n; if (Math.abs(o[k]) < 1e-6) delete o[k]; };
const NO_WANTS = [];
const townWants = b => { if (b.site) return NO_WANTS; const w = townWantsAt(TOWNS[b.town], b.lvl), f = typeof fashionOf === 'function' && fashionOf(b); return f && !w.includes(f) ? w.concat(f) : w; }; // a village site wants nothing yet (econ.js); point 56 adds the in-fashion good
const lmDef = b => (b.lm && b.lm.stage === 2 ? LANDMARKS2 : LANDMARKS)[TOWNS[b.town].id];
const lmBuilding = b => b.lm && b.lm.st === 1;
const lmDone = b => !!(b.lm && (b.lm.st === 2 || b.lm.stage === 2)); // the first landmark stands
const lm2Done = b => !!(b.lm && b.lm.stage === 2 && b.lm.st === 2);
const lmPrice = b => lmDone(b) ? LM_PRICE * (lm2Done(b) ? LM2_PRICE : 1) : 1;
const lmLeft = (b, g) => lmBuilding(b) ? Math.max(0, (lmDef(b).goods[g] || 0) - (b.lm.got[g] || 0)) : 0;
// what a town would take right now, before reservations: [{g, n, prio}]
function townNeedList(b) {
  if (b.site) return siteNeeds(b);
  const out = [], wants = townWants(b), tid = TOWNS[b.town].id;
  // a shelf more than half full waits behind workshop inputs (prio 2), so 2-input workshops near a town aren't starved (point 12)
  for (const g of wants) out.push({ g, n: Math.max(0, townCap(b) - (b.stock[g] || 0)) + lmLeft(b, g), prio: (b.stock[g] || 0) + (b.resIn[g] || 0) >= townCap(b) * .5 && !lmLeft(b, g) ? 1.5 : 3 });
  // contract goods the town doesn't want on its shelves (steps of a chained request)
  for (const c of S.contracts) if (c.town === tid && c.got < c.n && !wants.includes(c.g) && !out.some(o => o.g === c.g)) out.push({ g: c.g, n: c.n - c.got, prio: 3 });
  const lan = lanternNeed(b); if (lan) out.push(lan);
  chainsTownNeed(b, out); // mail (chains.js)
  goalTownNeed(b, out); // chapter goal goods the town doesn't want yet (point 81)
  if (lmBuilding(b)) for (const g in lmDef(b).goods) if (!wants.includes(g)) { const n = lmLeft(b, g); if (n > 0) out.push({ g, n, prio: 2 }); }
  return out;
}
// point 81: a chapter goal asks for goods (bricks, planks in chapter 1) that the chapter's towns only want at a higher level.
// Until the goal is done they take them anyway, so producers don't fill up and the trucks don't sit idle.
function goalTownNeed(b, out) {
  if (isFree() || S.won) return;
  const C = chapDef(); if (!C || !C.goals || (C.reg && TOWNS[b.town].reg !== C.reg)) return;
  C.goals.forEach((G, i) => {
    if (!G.want || S.cdone[i]) return;
    for (const g of G.want) { if (out.some(o => o.g === g)) continue; const n = G.n - del(g); if (n >= 1) out.push({ g, n, prio: 2 }); }
  });
}
// point 91: a good is available once you can build something that makes it (goods with no maker, such as imports, always are).
// Until then a town's want for it is shown locked and doesn't count for happiness, "Waiting for" or the problems list.
const GOOD_MAKERS = {};
const goodMakers = g => GOOD_MAKERS[g] || (GOOD_MAKERS[g] = Object.keys(KINDS).filter(k => KINDS[k].out === g));
const goodOpen = g => { const m = goodMakers(g); return !m.length || m.some(k => !KINDS[k].req || S.research[KINDS[k].req]); };
const goodLockReq = g => { const k = goodMakers(g).find(k => KINDS[k].req); return k && RBYID[KINDS[k].req] ? RBYID[KINDS[k].req].name : null; };
const wantOpen = (b, g) => goodOpen(g) || b.stock[g] > 0 || !!b.got[g];
const townWantsOpen = b => townWants(b).filter(g => wantOpen(b, g));
const townById = id => S.bld.find(b => b.kind === 'town' && TOWNS[b.town].id === id);

// point 95: a mirrored building (mir) has its entrance on the other half of the same side (matters for even sizes, e.g. 2 × 2)
function entrance(x, y, w, h, dir, mir) {
  const ox = mir ? w - 1 - ((w - 1) >> 1) : (w - 1) >> 1, oy = mir ? h - 1 - ((h - 1) >> 1) : (h - 1) >> 1;
  if (dir === 0) return [x + ox, y + h];
  if (dir === 2) return [x + ox, y - 1];
  if (dir === 1) return [x - 1, y + oy];
  return [x + w, y + oy];
}
// point 116: a workshop can have a second entrance (its exit) for collecting outputs, on another side or road.
// Every route to a building goes through entFor(b, side): side 'in' (deliveries) uses b.ent, side 'out'
// (pick-ups) uses the exit when there is one. Without an exit both are the one shared entrance, as before.
const hasExit = b => b.ent2 >= 0;
const canExit = b => !!b && isMake(b.kind);
const entOut = b => hasExit(b) ? b.ent2 : b.ent;
const entFor = (b, side) => side === 'out' ? entOut(b) : b.ent;
const entsOf = b => hasExit(b) ? [b.ent, b.ent2] : [b.ent];
const netFor = (b, side) => side === 'out' ? b.net2 : b.net;
const onNet = (b, n) => n >= 0 && (b.net === n || b.net2 === n);
// the side of the building a tile touches, as a facing (0 S, 1 W, 2 N, 3 E), or -1 (corners don't count)
function sideOf(b, i) {
  const x = i % MW, y = (i / MW) | 0;
  if (x >= b.x && x < b.x + b.w) { if (y === b.y + b.h) return 0; if (y === b.y - 1) return 2; }
  if (y >= b.y && y < b.y + b.h) { if (x === b.x - 1) return 1; if (x === b.x + b.w) return 3; }
  return -1;
}
// why tile i can't be this building's exit ('' when it can)
function exitWhy(b, i) {
  if (!canExit(b)) return 'Only workshops can have a separate exit';
  if (i < 0 || i >= MW * MH) return 'Off the map';
  if (sideOf(b, i) < 0) return 'The exit must touch a side of the building';
  if (i === b.ent) return 'That is the entrance';
  const t = W.ter[i];
  if (S.occ[i] || (entOf[i] && i !== b.ent2) || S.rail[i] || (!S.road[i] && (t === WATER || t === MTN || t === CLIFF)) || !tileOpen(i)) return 'The exit needs free ground or a road';
  return '';
}
function putExit(b, i) { if (!S.road[i]) freeRoad(i); entOf[i] = b.id; b.ent2 = i; b.dir2 = sideOf(b, i); }
// trucks on their way to pick up at b take the new way in (or give up the job)
function exitReroute(b) {
  for (const tr of S.trucks) if (tr.job && tr.job.src === b.id && !tr.job.loaded && tr.state === 'move' && (tr.pending ? tr.pending.goal : tr.goal) === 'src') { if (!rerouteTo(tr, b, 'src', -1)) abortJob(tr); }
}
// returns '' on success, or the reason; 'multi' means several roads touch it and none was joined
function setExit(b, i) {
  const why = exitWhy(b, i); if (why) return why;
  if (hasExit(b)) dropExit(b, true);
  putExit(b, i);
  const n = entAutoLink(b, i); roadsChanged(); exitReroute(b);
  return n > 1 ? 'multi' : '';
}
// back to one shared entrance; a bare tile left with no road joined is cleared again
function dropExit(b, quiet) {
  if (!hasExit(b)) return;
  const i = b.ent2; entOf[i] = 0; b.ent2 = -1; delete b.dir2;
  if (!S.rc[i] && !S.occ[i]) { S.road[i] = 0; if (S.roadFree) delete S.roadFree[i]; }
  if (!quiet) { roadsChanged(); exitReroute(b); }
}
function dims(kind) { return kind === 'town' ? [2, 2] : [KINDS[kind].w, KINDS[kind].h]; }

// ---------------- new game ----------------
function newGame(mode, rival) {
  { const tb = typeof document !== 'undefined' && document.getElementById('toasts'); if (tb) tb.innerHTML = ''; } // old game's toasts don't carry over
  TOWNS.length = BASE_TOWNS; // drop villages founded in an earlier game (econ.js)
  S = { mode: mode || 'campaign', rival: rival ? { on: 1, won: 0 } : null, events: [], nextEvent: DAY * 4, stars: [], chs: { spoil0: 0, failed: 0, missed: 0 },
    hist: [], today: freshToday(), chapSum: [], evlog: [], ow: {},
    money: 3000, t: 0, bld: [], nextId: 1, road: new Uint8Array(MW * MH), rc: new Uint8Array(MW * MH), occ: new Int32Array(MW * MH), rail: new Uint8Array(MW * MH),
    links: [], belts: [], trucks: [], routes: [], research: {}, roadFree: {}, stats: freshStats(), income: [], spent: 0, depotN: 0,
    g1s: 1, chapter: 1, chT0: 0, deadline: CHAPTERS[0].days, cdone: [], rep: 60, contracts: [], offers: [], nextOffer: DAY * 2, day: 1, over: 0, won: 0, upkeepLast: 0, log: [], season: 0 };
  if (S.mode === 'free') { S.chapter = CHAPTERS.length; S.money = 8000; S.deadline = 1e9; }
  BY.clear(); entOf = new Int32Array(MW * MH);
  TOWNS.forEach((T, ti) => {
    const b = addBuilding('town', T.x, T.y, 0, true);
    b.town = ti; b.lvl = 1; b.pts = 0; b.stock = {}; b.lm = null;
    const st = []; for (let x = T.x - 2; x <= T.x + 3; x++) { freeRoad(idx(x, T.y + 3)); st.push(idx(x, T.y + 3)); }
    linkPath(st); linkPath([b.ent, idx(T.x, T.y + 3)]);
    // house plots, nearest first
    const cand = [];
    for (let y = T.y - 5; y <= T.y + 7; y++) for (let x = T.x - 5; x <= T.x + 6; x++) {
      if (!inb(x, y)) continue; const i = idx(x, y);
      if (W.town[i] !== ti || S.road[i] || S.occ[i] || W.ter[i] === WATER) continue;
      const d = Math.hypot(x + .5 - (T.x + 1), y + .5 - (T.y + 1.6)) + hash2(x, y) * 1.4;
      cand.push({ i, x, y, d, c: T.pal[(hash2(y, x) * T.pal.length) | 0], s: hash2(x * 3, y * 7) });
    }
    cand.sort((a, b) => a.d - b.d);
    b.plots = cand; b.houses = 0;
    if (ti > 0) makeTownSite(b); // point 119: only the first town stands; the others are founded with goods (econ.js)
    growHouses(b);
  });
  netsDirty = true; roadVersion++;
  econInit();
  worldInit();
}
// one day of statistics; per-good and per-town counts feed the statistics screen
function freshToday() { return { inc: 0, del: 0, spoil: 0, toll: 0, g: {}, tw: {}, sp: {}, mk: {}, us: {}, rv: {}, lo: {}, jb: {}, jq: {}, tv: [0, 0], tvr: {} }; }
// per-good daily counters for the statistics screen's resource tab (stats.js): made, used by workshops, income, lost
function madeAdd(g, n) { add(S.stats.made, g, n); add(S.today.mk, g, n); }
function lostAdd(g, n) { S.stats.lost = (S.stats.lost || 0) + n; if (g && n > 0) add(S.today.lo, g, n); }
function freshStats() { return { tolls: 0, del: {}, town: {}, made: {}, tg: {}, spoiled: 0, spoilBy: {}, lost: 0, wintersOk: 0, whMax: 0, contractsDone: 0, contractsFailed: 0, events: 0 }; }
// all money the company earns goes through here (feeds the income ticker and the ledger)
// lump = one-off bonus (goal, chapter): counts as earned, but not in the "/ min" rate
function earn(n, lump) { S.money += n; if (!lump) S.income.push([S.t, n]); S.today.inc += n; }
const HOUSES_AT = [9, 16, 24, 32, 40];
// wall-clock seconds, for short draw-only animations (scaffolding, houses popping in)
const nowR = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
function growHouses(b, pop) {
  if (b.site) return;
  const want = housesAt(b.lvl);
  let n = 0;
  for (const p of b.plots) {
    if (n >= want) break;
    if (p.on) { n++; continue; }
    if (S.road[p.i] || S.occ[p.i] || S.rail[p.i]) continue;
    p.on = 1; S.occ[p.i] = -1; n++; if (pop) p.onR = nowR() + n * .25;
  }
}

// ---------------- buildings ----------------
function addBuilding(kind, x, y, dir, free, mir) {
  const [w, h] = dims(kind);
  const [ex, ey] = entrance(x, y, w, h, dir, mir);
  const b = { id: S.nextId++, kind, x, y, w, h, dir, mir: mir ? 1 : 0, lvl: 1, ent: idx(ex, ey), net: -1, out: 0, inp: {}, prog: 0, busy: false,
    ent2: -1, net2: -1, resIn: {}, resOut: {}, store: {}, sendQ: {}, recv: {}, req: {}, link: 0, spent: free ? 0 : KINDS[kind].cost, made: 0, mult: 1, born: S.t, lastSrv: {}, prio: 0, mode: {}, shortT: 0, totT: 0, wShort: 0, wTot: 0, served: 0, got: {}, shortG: {} };
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) S.occ[idx(xx, yy)] = b.id;
  if (noEnt(kind)) b.ent = idx(x, y); // tree belts and survey offices have no entrance
  else { if (!S.road[b.ent]) freeRoad(b.ent); entOf[b.ent] = b.id; }
  if (KINDS[kind] && KINDS[kind].dep && !(KINDS[kind].coastal === 2)) b.mult = depYield(kind, depCount(kind, x, y));
  if (NUMBERED[kind]) b.num = nextNum(kind);
  if (kind === 'depot') { b.color = DEPOT_COLOR; S.depotN++; for (let k = 0; k < LV.trucks[0]; k++) spawnTruck(b); }
  S.bld.push(b); BY.set(b.id, b);
  roadsChanged();
  return b;
}
function depCount(kind, x, y) {
  const K = KINDS[kind]; let n = 0;
  if (K.coastal) {
    for (let yy = y - 1; yy <= y + K.h; yy++) for (let xx = x - 1; xx <= x + K.w; xx++) if (inb(xx, yy) && W.dep[idx(xx, yy)] === 5) n++;
  } else {
    for (let yy = y; yy < y + K.h; yy++) for (let xx = x; xx < x + K.w; xx++) if (inb(xx, yy) && W.dep[idx(xx, yy)] === K.dep) n++;
  }
  return n;
}
// Clean ratios (point 98): every gatherer makes the same on any deposit it can stand on, so
// planning is simple (one farm feeds one bakery). Kept as a function for old saves and the UI.
function depYield(kind, n) { return 1; }
// point 99: how many deposit tiles a gatherer needs under it: 75% of its footprint (3 of 4); fisheries
// need to touch 3 shoal tiles (point 104, was 2). Gatherers already standing in old saves keep working.
function depNeed(kind) { const K = KINDS[kind]; return K.coastal ? 3 : Math.ceil(K.w * K.h * .75); } // point 104: fisheries touch 3 shoal tiles
function isUnlocked(kind) { const r = KINDS[kind].req; return !r || !!S.research[r]; }

function canPlace(kind, x, y, dir, mir) {
  const K = KINDS[kind];
  const res = { ok: false, reason: '', n: 0, tiles: [], ent: null, bad: new Set() };
  for (let yy = y; yy < y + K.h; yy++) for (let xx = x; xx < x + K.w; xx++) {
    const i = idx(xx, yy); res.tiles.push([xx, yy]);
    if (!inb(xx, yy)) { res.bad.add(-1); res.reason = 'Off the map'; continue; }
    const t = W.ter[i];
    if (t === WATER || t === MTN || t === CLIFF) { res.bad.add(i); res.reason = t === WATER ? 'Can’t build on water' : t === CLIFF ? 'Can’t build on cliffs' : 'Can’t build on mountains'; }
    else if (!tileOpen(i)) { res.bad.add(i); res.reason = 'This region ' + opensTxt(W.reg[i]); }
    else if (rockAt(i)) { res.bad.add(i); res.reason = 'Rocks in the way: clear them from the event list'; }
    else if (typeof raBlock === 'function' && raBlock(i)) { res.bad.add(i); res.reason = 'A roundabout needs this space'; }
    else if (K.dep && !seenAt(i)) { res.bad.add(i); res.reason = 'Not surveyed yet: build a Survey Office nearby'; }
    else if (S.occ[i] || S.road[i] || S.rail[i]) { res.bad.add(i); res.reason = 'Something is in the way'; }
    else if (W.town[i] >= 0) { res.bad.add(i); res.reason = 'Town land is kept free for houses'; }
  }
  const [ex, ey] = entrance(x, y, K.w, K.h, dir, mir);
  res.ent = [ex, ey];
  if (noEnt(kind)) res.ent = [-1, -1];
  else if (!inb(ex, ey)) { res.reason = res.reason || 'Entrance is off the map'; res.entBad = true; }
  else {
    const i = idx(ex, ey), t = W.ter[i];
    if (S.occ[i] || entOf[i] || (!S.road[i] && (t === WATER || t === MTN || t === CLIFF)) || !tileOpen(i)) { res.entBad = true; res.reason = res.reason || 'The entrance needs free ground or a road'; }
  }
  if (K.coastal === 2) {
    let n = 0;
    for (let yy = y - 1; yy <= y + K.h; yy++) for (let xx = x - 1; xx <= x + K.w; xx++) if (inb(xx, yy) && W.ter[idx(xx, yy)] === WATER && (!K.river || W.river[idx(xx, yy)])) n++;
    if (!res.reason && n < 3) res.reason = K.river ? 'River docks must be built right on a river or lake bank' : kind === 'lighthouse' ? 'Lighthouses must stand right on the shore' : 'Harbours must be built right on the shore';
  }
  if (K.dep) {
    res.n = inb(x, y) ? depCount(kind, x, y) : 0;
    const need = depNeed(kind); // point 99: land gatherers need 3 of their 4 tiles on the deposit
    if (!res.reason && res.n < need) res.reason = K.coastal ? (res.n ? `Needs to touch ${need} fish shoal tiles (touches ${res.n})` : 'Needs to touch a fish shoal') : res.n ? `Needs ${need} of its ${K.w * K.h} tiles on the ${DEP[K.dep].name.toLowerCase()} (has ${res.n})` : 'Place it on a ' + DEP[K.dep].name.toLowerCase();
  }
  if (!res.reason && !isUnlocked(kind)) res.reason = 'Needs research: ' + RBYID[K.req].name;
  if (!res.reason && S.money < K.cost) res.reason = 'Not enough money';
  res.ok = !res.reason;
  return res;
}
function placeBuilding(kind, x, y, dir, mir) {
  const c = canPlace(kind, x, y, dir, mir);
  if (!c.ok) return null;
  spend(KINDS[kind].cost);
  const b = addBuilding(kind, x, y, dir, false, mir);
  if (entAutoLink(b) > 1) HOOK.toast('Several roads touch the entrance: drag from the entrance to the road it should use', 'big');
  b.bornR = nowR(); // scaffolding for a moment (45.B7, draw only)
  HOOK.sound('place');
  return b;
}
function spend(n) { S.money -= n; S.spent += n; }
// point 121: removing anything gives back all that was paid for it (never more: free things refund nothing)
const REFUND = 1;
// a road tile laid for free (town streets, building entrances and exits): removing it later pays nothing
function freeRoad(i) { if (!S.road[i]) { S.road[i] = 1; (S.roadFree || (S.roadFree = {}))[i] = 1; } }
// what was paid for a road tile: the tile (unless it came free) plus its highway / four-lane / fast-lane upgrades
function roadPaid(i) {
  if (!S.road[i]) return 0;
  return (S.roadFree && S.roadFree[i] ? 0 : tileCost(i)) + (S.road[i] >= 2 ? HW_TILE : 0) + (S.road[i] === 3 ? LANE4_TILE : 0) + (S.fast && S.fast[i] ? FAST_TILE : 0);
}
const refundOf = n => Math.round((n || 0) * REFUND);

function removeBuilding(b) {
  if (!b || b.kind === 'town') return 0;
  let refund = refundOf(b.spent);
  S.money += refund;
  // links (goods still on the line end up at the far station); their refund is counted too
  if (b.link) { const m0 = S.money, L = lineOf(b); if (L && L.stops.length > 2) { if (removeStop(L, b)) removeLink(L); } else removeLink(L); refund += S.money - m0; }
  const lost = isPort(b.kind) ? Math.floor(sum(b.recv) + sum(b.sendQ)) : b.kind === 'warehouse' ? Math.floor(sum(b.store)) : 0;
  if (lost > 0) { for (const m of isPort(b.kind) ? [b.recv, b.sendQ] : [b.store]) for (const g in m || {}) if (m[g] >= 1) add(S.today.lo, g, Math.floor(m[g])); S.stats.lost = (S.stats.lost || 0) + lost; HOOK.toast(`${lost} stored goods were lost with the ${KINDS[b.kind].name.toLowerCase()}`, 'bad'); }
  // trucks of this depot
  for (const tr of S.trucks.slice()) {
    if (tr.depot === b.id) { cancelJob(tr); rtRelease(tr); if (tr.cargo) loseCargo(tr); S.trucks.splice(S.trucks.indexOf(tr), 1); }
  }
  for (const l of beltsOf(b)) refund += removeBelt(l, true);
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) S.occ[idx(xx, yy)] = 0;
  entOf[b.ent] = 0; if (hasExit(b)) entOf[b.ent2] = 0;
  S.bld.splice(S.bld.indexOf(b), 1); BY.delete(b.id);
  roadsChanged();
  // jobs touching this building: loaded trucks look for another buyer
  for (const tr of S.trucks) if (tr.job && (tr.job.src === b.id || tr.job.dst === b.id)) abortJob(tr);
  HOOK.sound('remove');
  return refund;
}
function upgradeBuilding(b, spec) {
  if (b.kind === 'town' || b.lvl >= maxLvl(b.kind) || isDeco(b.kind)) return false;
  const c = upCost(b.kind, b.lvl);
  if (S.money < c || chainsUpBlock(b)) return false;
  spend(c); b.spent += c; b.lvl++; b.upR = nowR(); chainsUpgraded(b, b.lvl - 1, spec);
  if (b.kind === 'depot') while (S.trucks.filter(t => t.depot === b.id).length < LV.trucks[b.lvl - 1]) spawnTruck(b);
  HOOK.sound('upgrade');
  return true;
}

// ---------------- roads ----------------
// ---------------- explicit road connections (point 84) ----------------
// S.rc[i] bit d: road tile i connects to its neighbour in DIRS[d]. Roads only join where the player
// dragged one road into another, so parallel roads side by side stay apart. Building entrances join
// every road next to them.
function nbTile(i, d) { const x = i % MW + DIRS[d][0], y = ((i / MW) | 0) + DIRS[d][1]; return inb(x, y) ? idx(x, y) : -1; }
function roadLink(a, d) {
  const b = nbTile(a, d);
  return b >= 0 && !!S.road[a] && !!S.road[b] && ((S.rc[a] >> d) & 1) === 1;
}
// point 93: building entrances follow the same rule. A new building joins the road next to its
// entrance only when there is exactly one; with several, the player drags from the entrance.
function entAutoLink(b, i = b.ent) {
  if (!entOf[i] || S.rc[i]) return 0;
  const near = []; for (let d = 0; d < 4; d++) { const k = nbTile(i, d); if (k >= 0 && S.road[k] && !S.occ[k]) near.push(k); }
  if (near.length === 1) { linkPath([i, near[0]]); roadsChanged(); }
  return near.length;
}
// a road dragged up beside an entrance that joins no road yet joins it (bug 2026-12-15: a road built to the
// tile next to the entrance left the building on its own, so its depot trucks never left). Entrances that
// already use a road keep it (point 93); the drag ends are tried first, so a road that ends there wins.
function entJoinRoad(tiles) {
  let n = 0; const order = tiles.length > 1 ? [tiles[tiles.length - 1], tiles[0], ...tiles.slice(1, -1)] : tiles;
  for (const t of order) for (let d = 0; d < 4; d++) {
    const e = nbTile(t, d); if (e < 0 || !entOf[e] || S.rc[e] || !S.road[t] || S.occ[t] || entOf[t]) continue;
    n += linkPath([e, t]);
  }
  return n;
}
// a drag from an entrance onto a road it already joins: that road becomes its only connection
function entOnly(i, k) {
  const keep = adjDir(i, k); if (!entOf[i] || keep < 0 || !roadLink(i, keep)) return 0;
  let n = 0;
  for (let d = 0; d < 4; d++) { if (d === keep || !((S.rc[i] >> d) & 1)) continue; S.rc[i] &= ~(1 << d); const o = nbTile(i, d); if (o >= 0) S.rc[o] &= ~(1 << ((d + 2) % 4)); n++; }
  if (n) { roadsChanged(); checkTrucksAfterRoadChange(); HOOK.sound('road'); }
  return n;
}
function adjDir(a, b) { const d = dirOf(a, b); return nbTile(a, d) === b ? d : -1; }
// links each pair of consecutive tiles of a dragged path; returns how many links are new
function linkPath(tiles, dry) {
  let n = 0;
  for (let k = 0; k + 1 < tiles.length; k++) {
    const a = tiles[k], b = tiles[k + 1], d = adjDir(a, b); if (d < 0) continue;
    if (!((S.rc[a] >> d) & 1)) { n++; if (!dry) { S.rc[a] |= 1 << d; S.rc[b] |= 1 << ((d + 2) % 4); } }
  }
  return n;
}
const newLinks = tiles => linkPath(tiles, true);
function unlinkTile(i) {
  for (let d = 0; d < 4; d++) { const b = nbTile(i, d); if (b >= 0) S.rc[b] &= ~(1 << ((d + 2) % 4)); }
  S.rc[i] = 0;
}
// old saves (and test maps): every pair of neighbouring road tiles is connected, as before
function linkAllAdjacent() {
  for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i]) continue;
    for (const d of [0, 3]) { const b = nbTile(i, d); if (b >= 0 && S.road[b]) { S.rc[i] |= 1 << d; S.rc[b] |= 1 << ((d + 2) % 4); } }
  }
}
function roadsChanged() { if (typeof laneClean === 'function') laneClean(); netsDirty = true; roadVersion++; bldVersion++; fieldCache.clear(); if (typeof juncClean === 'function') juncClean(); }
function ensureNets() {
  if (!netsDirty) return;
  comp.fill(-1); let c = 0; const q = [];
  for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i] || comp[i] >= 0) continue;
    comp[i] = c; q.length = 0; q.push(i);
    while (q.length) {
      const j = q.pop(), x = j % MW, y = (j / MW) | 0;
      for (let d = 0; d < 4; d++) {
        if (!roadLink(j, d)) continue;
        const k = nbTile(j, d); if (comp[k] < 0) { comp[k] = c; q.push(k); }
      }
    }
    c++;
  }
  for (const b of S.bld) {
    b.net = S.road[b.ent] && (S.rc[b.ent] || isDeco(b.kind)) ? comp[b.ent] : -1; // an entrance joined to no road is not on any network (shows "Connect the entrance")
    b.net2 = hasExit(b) ? (S.road[b.ent2] && S.rc[b.ent2] ? comp[b.ent2] : -1) : b.net; // point 116: the exit's network
  }
  netsDirty = false; bldVersion++;
}
// distance to building b along the roads, from every tile; side 'out' measures to its exit (point 116)
function field(b, side) {
  ensureNets();
  const out = side === 'out' && hasExit(b), key = out ? -b.id : b.id, e0 = out ? b.ent2 : b.ent;
  let f = fieldCache.get(key);
  if (f) { fieldCache.delete(key); fieldCache.set(key, f); return f; } // most recently used last
  let old = null; while (fieldCache.size >= fieldMax()) { const k0 = fieldCache.keys().next().value; old = fieldCache.get(k0); fieldCache.delete(k0); }
  f = (old || new Int16Array(MW * MH)).fill(-1);
  const q = fieldQ; let h = 0, t = 0;
  if (S.road[e0]) { f[e0] = 0; q[t++] = e0; }
  while (h < t) {
    const j = q[h++], x = j % MW, y = (j / MW) | 0;
    for (let d = 0; d < 4; d++) {
      const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (!inb(xx, yy)) continue;
      const k = idx(xx, yy); if (S.road[k] && f[k] < 0 && canGo(k, j, (d + 2) % 4)) { f[k] = f[j] + 1; q[t++] = k; } // trucks drive k -> j (one-way roads, point 72)
    }
  }
  fieldCache.set(key, f);
  return f;
}
function dirOf(a, b) { const dx = (b % MW) - (a % MW), dy = ((b / MW) | 0) - ((a / MW) | 0); return dx === 1 ? 3 : dx === -1 ? 1 : dy === 1 ? 0 : 2; }
function pathTiles(from, b, side) {
  const f = field(b, side); if (f[from] < 0) return null;
  const out = [from]; let cur = from, pd = -1;
  while (f[cur] > 0) {
    const x = cur % MW, y = (cur / MW) | 0; let nx = -1, nd = -1;
    for (let d = 0; d < 4; d++) {
      const xx = x + DIRS[d][0], yy = y + DIRS[d][1]; if (!inb(xx, yy)) continue;
      const k = idx(xx, yy);
      if (S.road[k] && f[k] === f[cur] - 1 && canGo(cur, k, d)) { if (nx < 0 || d === pd) { nx = k; nd = d; } }
    }
    if (nx < 0) return null;
    out.push(nx); cur = nx; pd = nd;
  }
  return out;
}
const tileCost = (i) => { const t = W.ter[i]; return t === WATER ? 45 : t === MTN ? 90 : 10; };
// A* road planner; returns {tiles, cost, ok, reason}
function planRoad(s, g) {
  const passable = i => {
    if (S.road[i]) return true;
    if (S.occ[i] || rockAt(i)) return false;
    const t = W.ter[i];
    if (t === CLIFF || W.nob[i]) return false;
    if (t === MTN && !S.research.tunnels) return false;
    if (!tileOpen(i)) return false;
    return true;
  };
  if (!passable(s)) return { tiles: [s], ok: false, reason: 'Can’t start here', cost: 0 };
  if (!passable(g)) return { tiles: [s], ok: false, reason: 'Can’t build there', cost: 0 };
  const MAXW = 5, NS = MW * MH * (MAXW + 1);
  const gs = new Float32Array(NS).fill(1e9), from = new Int32Array(NS).fill(-1), closed = new Uint8Array(NS);
  const gx = g % MW, gy = (g / MW) | 0;
  const hfn = i => (Math.abs(i % MW - gx) + Math.abs(((i / MW) | 0) - gy)) * .9; // cheapest step: an existing road (point 84)
  const heap = new Heap();
  const s0 = s * (MAXW + 1) + (W.ter[s] === WATER && !S.road[s] ? 1 : 0);
  gs[s0] = 0; heap.push(s0, hfn(s));
  let found = -1, it = 0;
  while (heap.size && it++ < 160000) {
    const st = heap.pop(); if (closed[st]) continue; closed[st] = 1;
    const i = (st / (MAXW + 1)) | 0, wr = st % (MAXW + 1);
    if (i === g) { found = st; break; }
    const x = i % MW, y = (i / MW) | 0;
    for (const [dx, dy] of DIRS) {
      const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue;
      const k = idx(xx, yy); if (!passable(k)) continue;
      const wet = W.ter[k] === WATER && !S.road[k];
      const nw = wet ? wr + 1 : 0; if (nw > MAXW) continue;
      const t = W.ter[k];
      const c = S.road[k] ? .9 : t === WATER ? 3.2 : t === MTN ? 5 : t === HILL ? 1.25 : 1;
      const ns = k * (MAXW + 1) + nw, ng = gs[st] + c;
      if (ng < gs[ns]) { gs[ns] = ng; from[ns] = st; heap.push(ns, ng + hfn(k)); }
    }
  }
  if (found < 0) return { tiles: [s, g], ok: false, reason: S.research.tunnels ? 'No way through (bridges reach 5 tiles)' : 'No way through (bridges reach 5 tiles, mountains need tunnels)', cost: 0 };
  const tiles = []; let st = found;
  while (st >= 0) { tiles.push((st / (MAXW + 1)) | 0); st = from[st]; }
  tiles.reverse();
  let cost = 0; for (const i of tiles) if (!S.road[i]) cost += tileCost(i);
  const ok = cost <= S.money;
  if (ok && S.roadCap) { const left = roadsLeft(), n = tiles.filter(i => !S.road[i]).length; if (n > left) return { tiles, ok: false, cost, reason: `Road limit: only ${left} more road tiles in this challenge` }; }
  return { tiles, ok, cost, reason: ok ? '' : 'Not enough money' };
}
// ---------------- tolls: long bridges (4+ tiles) and road tunnels charge per crossing ----------------
const TOLL = { bridge: 3, tunnel: 5 }, TOLL_BRIDGE_MIN = 4;
let tollCache = { v: -1, grp: null, fee: [0] };
function tollGroups() {
  if (tollCache.v === roadVersion) return tollCache;
  const grp = new Int32Array(MW * MH), fee = [0], q = [];
  for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i] || grp[i] || entOf[i]) continue;
    const t = W.ter[i]; if (t !== WATER && t !== MTN) continue;
    const id = fee.length, run = [i]; grp[i] = id; q.length = 0; q.push(i);
    while (q.length) {
      const j = q.pop(), x = j % MW, y = (j / MW) | 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue;
        const k = idx(xx, yy); if (!S.road[k] || grp[k] || W.ter[k] !== t || !roadLink(j, dirOf(j, k))) continue;
        grp[k] = id; q.push(k); run.push(k);
      }
    }
    const f = t === MTN ? TOLL.tunnel : run.length >= TOLL_BRIDGE_MIN ? TOLL.bridge : 0;
    if (!f) for (const k of run) grp[k] = -1;
    fee.push(f);
  }
  tollCache = { v: roadVersion, grp, fee };
  return tollCache;
}
// toll gates along a lane path: [{s, fee}] at the entry of each toll bridge or tunnel
function tollMarks(p) {
  const { grp, fee } = tollGroups(), out = [];
  let prev = 0;
  for (let k = 0; k < p.tiles.length; k++) {
    const g = grp[p.tiles[k]];
    if (g > 0 && g !== prev) out.push({ s: p.entryS[k], fee: fee[g] });
    prev = g;
  }
  return out;
}
function payToll(n) { S.money -= n; S.spent += n; S.today.toll = (S.today.toll || 0) + n; S.stats.tolls = (S.stats.tolls || 0) + n; }
function buildRoad(plan) {
  if (!plan.ok) return false;
  let n = 0;
  for (const i of plan.tiles) if (!S.road[i]) { S.road[i] = 1; if (S.roadFree) delete S.roadFree[i]; n++; }
  const nl = linkPath(plan.tiles) + entJoinRoad(plan.tiles);
  if (!n && !nl) return false;
  spend(plan.cost);
  roadsChanged();
  HOOK.sound('road');
  checkTrucksAfterRoadChange();
  return true;
}
function removeRoad(i) {
  if (!S.road[i] || entOf[i]) return 0;
  const ref = refundOf(roadPaid(i));
  S.road[i] = 0; unlinkTile(i); if (S.roadFree) delete S.roadFree[i];
  S.money += ref;
  const m0 = S.money;
  roadsChanged(); // a junction control on a tile that stops being a junction is refunded too (signals.js)
  checkTrucksAfterRoadChange();
  return ref + S.money - m0;
}

class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) {
    const K = this.k, P = this.p; let i = K.length; K.push(k); P.push(p);
    while (i > 0) { const pa = (i - 1) >> 1; if (P[pa] <= p) break; K[i] = K[pa]; P[i] = P[pa]; i = pa; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0], lk = K.pop(), lp = P.pop(), n = K.length;
    if (n) {
      let i = 0;
      while (true) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && P[c + 1] < P[c]) c++;
        if (P[c] >= lp) break;
        K[i] = K[c]; P[i] = P[c]; i = c;
      }
      K[i] = lk; P[i] = lp;
    }
    return top;
  }
}

// ---------------- lane paths (smooth, right-hand traffic) ----------------
const RN = d => [-DIRS[d][1], DIRS[d][0]];
function lanePath(tiles, din, startEdge, endDir) {
  const X = [], Y = [], SL = [], entryIdx = [];
  const push = (x, y, sl) => {
    const n = X.length;
    if (n && Math.abs(X[n - 1] - x) < .01 && Math.abs(Y[n - 1] - y) < .01) return;
    X.push(x); Y.push(y); SL.push(sl);
  };
  const L = LANE, H = TS / 2, n = tiles.length;
  for (let k = 0; k < n; k++) {
    const t = tiles[k], cx = (t % MW + .5) * TS, cy = (((t / MW) | 0) + .5) * TS;
    const di = k === 0 ? din : dirOf(tiles[k - 1], t);
    const dout = k === n - 1 ? endDir : dirOf(t, tiles[k + 1]);
    const edge = k > 0 || startEdge;
    entryIdx.push(Math.max(0, X.length - 1));
    if (di < 0) {
      if (dout < 0) { push(cx, cy, 1); continue; }
      const r = RN(dout), D = DIRS[dout];
      push(cx + r[0] * L, cy + r[1] * L, .6);
      push(cx + D[0] * H + r[0] * L, cy + D[1] * H + r[1] * L, 1);
      continue;
    }
    const ri = RN(di), Di = DIRS[di];
    const Ax = edge ? cx - Di[0] * H + ri[0] * L : cx + ri[0] * L, Ay = edge ? cy - Di[1] * H + ri[1] * L : cy + ri[1] * L;
    push(Ax, Ay, 1);
    if (dout < 0) { push(cx + ri[0] * L, cy + ri[1] * L, 1); continue; }
    const ro = RN(dout), Do = DIRS[dout];
    const Ex = cx + Do[0] * H + ro[0] * L, Ey = cy + Do[1] * H + ro[1] * L;
    if (dout === di) { push(Ex, Ey, 1); }
    else if (dout === (di + 2) % 4) {
      if (edge) push(cx + ri[0] * L, cy + ri[1] * L, .5);
      for (let s = 1; s <= 12; s++) {
        const th = Math.PI * s / 12;
        push(cx + ri[0] * L * Math.cos(th) + Di[0] * L * Math.sin(th), cy + ri[1] * L * Math.cos(th) + Di[1] * L * Math.sin(th), .35);
      }
      push(Ex, Ey, 1);
    } else if (edge) {
      const Cx = cx + ri[0] * L + ro[0] * L, Cy = cy + ri[1] * L + ro[1] * L;
      const right = ro[0] === -Di[0] && ro[1] === -Di[1];
      for (let s = 1; s <= 10; s++) {
        const u = s / 10, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
        push(a * Ax + b * Cx + c * Ex, a * Ay + b * Cy + c * Ey, right ? .5 : .7);
      }
    } else {
      const k1 = 10, P1x = Ax + Di[0] * k1, P1y = Ay + Di[1] * k1, P2x = Ex - Do[0] * k1, P2y = Ey - Do[1] * k1;
      for (let s = 1; s <= 12; s++) {
        const u = s / 12, a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
        push(a * Ax + b * P1x + c * P2x + d * Ex, a * Ay + b * P1y + c * P2y + d * Ey, .45);
      }
    }
  }
  const N = X.length, cum = new Float32Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  const lastDir = n > 1 ? dirOf(tiles[n - 2], tiles[n - 1]) : (din >= 0 ? din : endDir);
  return { X, Y, SL, cum, total: N ? cum[N - 1] : 0, tiles, entryS: entryIdx.map(i => cum[i] || 0), endHeading: endDir >= 0 ? endDir : lastDir };
}

// ---------------- trucks ----------------
function spawnTruck(depot) {
  const tr = { id: S.nextId++, depot: depot.id, state: 'home', x: 0, y: 0, ang: 0, v: 0, s: 0, seg: 0, path: null, goal: null, job: null, cargo: null, timer: 0, hd: depot.dir, tile: depot.ent, wait: 0, pending: null, alpha: 0, born: S.t, broke: 0 };
  S.trucks.push(tr);
  return tr;
}
function offers(b) {
  const o = [];
  if (isGather(b.kind) || isMake(b.kind)) {
    const g = KINDS[b.kind].out, n = b.out - (b.resOut[g] || 0);
    if (n >= 1) o.push({ b, g, n: Math.floor(n), surplus: b.out >= prodCap(b) * .5, prod: true, full: b.out >= prodCap(b) });
  } else if (b.kind === 'warehouse') {
    for (const g in b.store) { const n = b.store[g] - (b.resOut[g] || 0); if (n >= 1) o.push({ b, g, n: Math.floor(n) }); }
  } else if (isPort(b.kind)) {
    for (const g in b.recv) { const n = b.recv[g] - (b.resOut[g] || 0); if (n >= 1) o.push({ b, g, n: Math.floor(n), surplus: true }); }
  }
  chainsOffers(b, o); // by-products, town mail and waste (chains.js)
  return o;
}
function needs(b) {
  const o = [];
  if (isMake(b.kind)) {
    // a workshop about to run dry is as urgent as a short town (point 12): otherwise towns that are short of its product
    // keep every truck busy and the workshop that would fix the shortage never gets its inputs
    for (const g in KINDS[b.kind].inp) { const n = inCap(b) - (b.inp[g] || 0) - (b.resIn[g] || 0); if (n >= 1) o.push({ b, g, n: Math.floor(n), prio: (b.inp[g] || 0) + (b.resIn[g] || 0) < Math.max(2, KINDS[b.kind].inp[g] * 3) ? 3 : 2, fill: 1 - n / inCap(b) }); }
  } else if (b.kind === 'town') {
    if (!townOpen(b)) return o;
    for (const t of townNeedList(b)) { const n = t.n - (b.resIn[t.g] || 0); if (n >= 1) o.push({ b, g: t.g, n: Math.floor(n), prio: t.prio, fill: (b.stock[t.g] || 0) / townCap(b) }); }
  } else if (isPort(b.kind) && b.link) {
    for (const g in b.req) { const n = b.req[g] - (b.resIn[g] || 0); if (n >= 1) o.push({ b, g, n: Math.floor(n), prio: 2, fill: 1 - Math.min(1, n / 16) }); }
    const fn = fuelNeed(b) - (b.req.coal ? 0 : (b.resIn.coal || 0)); if (fn >= 1) o.push({ b, g: 'coal', n: Math.floor(fn), prio: 2, fill: (b.fuel || 0) / FUEL_CAP });
  } else if (b.kind === 'warehouse') {
    const free = whCap(b) - sum(b.store) - sum(b.resIn);
    if (free >= 1) {
      for (const g in b.mode) if (b.mode[g] === 2) {
        const n = Math.min(free, 15 * b.lvl - (b.store[g] || 0) - (b.resIn[g] || 0));
        if (n >= 1) o.push({ b, g, n: Math.floor(n), prio: 1, fill: (b.store[g] || 0) / (15 * b.lvl) });
      }
      hubNeeds(b, o); // transfer hub: stock up for the lines leaving this network (point 50)
      o.push({ b, g: '*', n: Math.floor(free), prio: 0, fill: 0 });
    }
  }
  if (b.kind === 'harbour') marketNeeds(b, o); // the Kingsport export market (econ.js)
  chainsNeeds(b, o); // ice for warehouses (chains.js)
  return o;
}
// buildings grouped by road network, rebuilt only when buildings or roads change
let netCache = { v: -1, map: new Map() };
function netBuildings(net) {
  ensureNets();
  if (netCache.v !== bldVersion) {
    const map = new Map();
    const put = (n, b) => { let l = map.get(n); if (!l) map.set(n, l = []); l.push(b); };
    for (const b of S.bld) { if (b.net >= 0) put(b.net, b); if (b.net2 >= 0 && b.net2 !== b.net) put(b.net2, b); } // a workshop with its exit on other roads is on both (point 116)
    netCache = { v: bldVersion, map };
  }
  return netCache.map.get(net) || [];
}
// a depot's express good: its trucks take those jobs before anything else
const EXPRESS_BONUS = 6000;
function findJob(fromTile, net, dep) {
  if (net < 0) return null;
  const cap = truckCap(dep), srcs = [], byG = new Map(), wild = [], skip = dep && dep.skip, exp = dep && dep.express, only = depOnlySet(dep);
  const list = netBuildings(net);
  for (const b of list) { for (const o of offers(b)) if (!skip || !skip[o.g]) srcs.push(o); }
  if (!srcs.length) return null;
  for (const b of list) for (const k of needs(b)) { if (k.g === '*') wild.push(k); else { let l = byG.get(k.g); if (!l) byG.set(k.g, l = []); l.push(k); } }
  let best = null, bs = -1e9;
  for (const s of srcs) {
    const sinks = byG.get(s.g);
    if (!sinks && !(s.surplus && wild.length)) continue;
    const d1 = field(s.b, 'out')[fromTile]; if (d1 < 0) continue; // pick-ups use the exit (point 116)
    const nA = sinks ? sinks.length : 0, nB = s.surplus ? wild.length : 0;
    for (let ki = 0; ki < nA + nB; ki++) {
      const k = ki < nA ? sinks[ki] : wild[ki - nA];
      if (k.b === s.b) continue;
      if (only && !depAllows(only, s.b.id, k.b.id)) continue; // depot service area: pick-up and delivery lists (points 50, 92)
      if (k.g === '*') { if (!s.surplus || s.b.kind === 'warehouse' || k.b.mode[s.g] === 0) continue; }
      else if (k.g !== s.g) continue;
      const d2 = field(k.b)[entOut(s.b)]; if (d2 < 0) continue;
      const amt = Math.min(cap, s.n, k.n); if (amt < 1) continue;
      if (s.prod && !s.full && amt < Math.min(k.n, Math.ceil(cap / 2))) continue; // wait for a decent load
      // never send a part load where another truck is already bringing the same good: avoids swarms of 1-crate trips
      if (amt < Math.ceil(cap / 2) && k.g !== '*' && (k.b.resIn[s.g] || 0) > 0) continue;
      // waiting sinks climb; a station that has waited ~2 days can outbid even a starving town, so far-off regions aren't starved forever
      const waited = S.t - (k.b.lastSrv[k.g] != null ? k.b.lastSrv[k.g] : k.b.born), port = isPort(k.b.kind);
      const age = k.g === '*' ? 0 : Math.min(port ? 1400 : 500, waited * (port ? 12 : 6));
      if (s.b.kind === 'warehouse' && k.b.kind === 'warehouse') continue;
      const sc = k.prio * 1000 + (k.b.prio || 0) * 700 + (s.b.prio || 0) * 120 + (1 - k.fill) * 350 + age + amt * 18 - (d1 + d2) * 2 + (s.surplus ? 25 : 0) + (exp === s.g ? EXPRESS_BONUS : 0) + hubBonus(s, k);
      if (sc > bs) { bs = sc; best = { src: s.b.id, dst: k.b.id, g: s.g, n: amt }; }
    }
  }
  return best;
}
function reserve(job) {
  const s = BY.get(job.src), d = BY.get(job.dst);
  add(s.resOut, job.g, job.n); add(d.resIn, job.g, job.n);
  d.lastSrv[job.g] = S.t;
}
function cancelJob(tr) {
  const j = tr.job; if (!j) return;
  const s = BY.get(j.src), d = BY.get(j.dst);
  if (!j.loaded && s) add(s.resOut, j.g, -j.n);
  if (d) add(d.resIn, j.g, -j.n);
  tr.job = null;
}
function abortJob(tr) {
  cancelJob(tr);
  if (tr.cargo && redirectCargo(tr)) return;
  if (tr.cargo) loseCargo(tr);
  const dep = BY.get(tr.depot); if (!dep) return;
  if (tr.state === 'move') {
    if (!rerouteTo(tr, dep, 'home', (dep.dir + 2) % 4)) { if (nextTileIndex(tr) < 0) tr.goal = 'abort'; else poof(tr); }
  } else goHome(tr);
}

// a loaded truck lost its destination: find another buyer or a warehouse on the same roads
function redirectCargo(tr) {
  const c = tr.cargo, here = tr.state === 'move' ? (tr.path.tiles[Math.max(0, nextTileIndex(tr))] ?? tr.tile) : tr.tile;
  ensureNets();
  const net = comp[here]; if (net < 0) return false;
  let best = null, bs = -1e9;
  for (const b of S.bld) {
    if (b.net !== net) continue;
    for (const k of needs(b)) {
      if (k.g === '*') { if (b.mode[c.g] === 0) continue; } else if (k.g !== c.g) continue;
      const d = field(b)[here]; if (d < 0) continue;
      const sc = k.prio * 1000 - d * 2 + Math.min(k.n, c.n) * 10;
      if (sc > bs) { bs = sc; best = b; }
    }
  }
  if (!best) return false;
  const job = { src: 0, dst: best.id, g: c.g, n: c.n, loaded: true };
  if (tr.state === 'move') { if (!rerouteTo(tr, best, 'dst', -1)) { const t = pathTiles(tr.tile, best); if (!t || nextTileIndex(tr) >= 0) return false; setPath(tr, lanePath(t, tr.hd, false, -1), 'dst'); } }
  else { const t = pathTiles(tr.tile, best); if (!t) return false; setPath(tr, lanePath(t, tr.hd, false, -1), 'dst'); }
  tr.job = job; add(best.resIn, c.g, c.n);
  return true;
}
function loseCargo(tr) {
  if (!tr.cargo) return;
  lostAdd(tr.cargo.g, tr.cargo.n);
  HOOK.toast(`${tr.cargo.n} ${GOODS[tr.cargo.g].name} lost — the truck had nowhere left to take it`, 'bad');
  tr.cargo = null;
}
function setPath(tr, path, goal) {
  tr.path = path; tr.s = 0; tr.seg = 0; tr.goal = goal; tr.state = 'move'; tr.pending = null; tr.block = 0; tr.toll = 0;
  if (path.X.length) { tr.x = path.X[0]; tr.y = path.Y[0]; }
}
function startJob(tr, job, fromTile, fromDepot) {
  const src = BY.get(job.src);
  const tiles = pathTiles(fromTile, src, 'out'); if (!tiles) return false;
  tr.job = job; reserve(job);
  const dep = BY.get(tr.depot);
  const p = fromDepot ? lanePath(tiles, dep.dir, true, -1) : lanePath(tiles, tr.hd, false, -1);
  setPath(tr, p, 'src');
  if (fromDepot) { tr.ang = Math.atan2(DIRS[dep.dir][1], DIRS[dep.dir][0]); tr.alpha = 0; }
  return true;
}
function goHome(tr) {
  const dep = BY.get(tr.depot);
  if (!dep) return;
  const tiles = pathTiles(tr.tile, dep);
  if (!tiles) { poof(tr); return; }
  setPath(tr, lanePath(tiles, tr.hd, false, (dep.dir + 2) % 4), 'home');
}
function poof(tr) { HOOK.float(tr.x, tr.y, '', null, 'puff'); cancelJob(tr); if (tr.rres) rtRelease(tr); loseCargo(tr); tr.state = 'home'; tr.path = null; const dep = BY.get(tr.depot); if (dep) { tr.tile = dep.ent; tr.hd = dep.dir; } }

function nextTileIndex(tr) {
  const p = tr.path; if (!p) return -1;
  for (let k = 0; k < p.tiles.length; k++) if (p.entryS[k] > tr.s + .5) return k;
  return -1;
}
// re-route a moving truck starting at the entry of its next tile (so the motion stays continuous)
function rerouteTo(tr, target, goal, endDir) {
  const k = nextTileIndex(tr);
  if (k < 1) return false;
  const p = tr.path, t0 = p.tiles[k];
  if (!S.road[t0]) return false;
  const tiles = pathTiles(t0, target, goal === 'src' ? 'out' : goal === 'rt' ? tr.rside : 'in'); if (!tiles) return false; // 'rt': a truck route stop (point 117)
  const np = lanePath(tiles, dirOf(p.tiles[k - 1], t0), true, endDir);
  tr.pending = { path: np, at: p.entryS[k], goal };
  return true;
}
function checkTrucksAfterRoadChange() {
  for (const tr of S.trucks) {
    if (tr.state !== 'move' || !tr.path) continue;
    const p = tr.path; let broken = false;
    for (let k = 0; k < p.tiles.length; k++) if (p.entryS[k] >= tr.s - TS && (!S.road[p.tiles[k]] || (k + 1 < p.tiles.length && p.tiles[k + 1] !== p.tiles[k] && !canGo(p.tiles[k], p.tiles[k + 1], dirOf(p.tiles[k], p.tiles[k + 1]))))) { broken = true; break; }
    if (!broken && !tr.pending) continue;
    let goal = tr.pending ? tr.pending.goal : tr.goal;
    if (goal === 'rt') { const tgt = BY.get(tr.rt); if (tgt && rerouteTo(tr, tgt, 'rt', -1)) continue; if (!broken) continue; tr.goal = 'abort'; } // truck routes (point 117)
    if (!tr.job && goal !== 'home') goal = 'home';
    const home = goal === 'home' || goal === 'abort';
    const tgt = home ? BY.get(tr.depot) : BY.get(goal === 'src' ? tr.job.src : tr.job.dst);
    if (!tgt) { poof(tr); continue; }
    const endDir = home ? (tgt.dir + 2) % 4 : -1;
    if (!rerouteTo(tr, tgt, home ? 'home' : goal, endDir) && broken) { if (nextTileIndex(tr) < 0 && S.road[tr.path.tiles[tr.path.tiles.length - 1]]) continue; poof(tr); }
  }
}

// trucks bucketed by 64 px cells once a tick, so a truck only checks the trucks around it for the one in front
// (it was every truck against every truck: 460 trucks at triple speed made 19 million checks a second).
// tr.by is the truck in front that is latest in S.trucks order (tgn), as the full scan in that order found it.
const TG_CELL = 64; let truckGrid = new Map(), tgN = 0;
function buildTruckGrid() {
  for (const c of truckGrid.values()) c.length = 0; // keep the cell arrays from tick to tick
  tgN = 0;
  S.trucks.forEach((o, n) => {
    if (o.state === 'home') return;
    o.tgn = n; tgN++;
    const k = Math.floor(o.y / TG_CELL) * 4096 + Math.floor(o.x / TG_CELL);
    const c = truckGrid.get(k); if (c) c.push(o); else truckGrid.set(k, [o]);
  });
  if (truckGrid.size > 4 * tgN + 64) for (const [k, c] of truckGrid) if (!c.length) truckGrid.delete(k);
}
const tgOut = [];
function trucksNear(tr) {
  if (!tgN && S.trucks.length) return S.trucks; // called outside a tick
  const cx = Math.floor(tr.x / TG_CELL), cy = Math.floor(tr.y / TG_CELL), out = tgOut; out.length = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = truckGrid.get((cy + dy) * 4096 + cx + dx); if (c) for (let i = 0; i < c.length; i++) out.push(c[i]); }
  return out; // shared array: read it before the next call
}
function updateTruck(tr, dt) {
  if (tr.state === 'home') return;
  if (tr.state === 'load' || tr.state === 'unload') {
    tr.timer -= dt; if (tr.timer > 0) return;
    if (tr.goal === 'rt') rtAct(tr); // truck routes (point 117, routes.js)
    else if (tr.state === 'load') doLoad(tr); else doUnload(tr);
    return;
  }
  // move
  if (tr.broke > S.t) { tr.v = 0; return; }
  const p = tr.path;
  if (tr.pending && tr.s >= tr.pending.at - .01) {
    const extra = tr.s - tr.pending.at;
    tr.path = tr.pending.path; tr.goal = tr.pending.goal; tr.pending = null; tr.s = Math.max(0, extra); tr.seg = 0; tr.toll = 0;
    return updateTruck(tr, 0);
  }
  const N = p.X.length;
  if (N < 2) return arrive(tr);
  const dep0 = BY.get(tr.depot); let vmax = truckSpeed() * (dep0 ? DEP_LV.speed[dep0.lvl - 1] || 1 : 1);
  let sl = 1; for (let k = tr.seg; k < Math.min(N, tr.seg + 4); k++) sl = Math.min(sl, p.SL[k]);
  const tm = congestMult(tr) * junctionMult(tr); // traffic: busy roads and junctions (points 28, 69)
  vmax *= sl * truckEnvMult(tr) * tm * (typeof laneMult === 'function' ? laneMult(tr) : 1) * (typeof streetMult === 'function' ? streetMult(tr) : 1) * (typeof heavyMult === 'function' ? heavyMult(tr) * wearMult(tr) : 1);
  const end = tr.pending ? 1e9 : p.total - tr.s;
  const vbrake = Math.sqrt(2 * ACC * Math.max(0, end)) + 3, vfree = Math.min(vmax / tm, vbrake); // the speed with no other trucks around
  vmax = Math.min(vmax, vbrake);
  // keep distance to the truck in front
  // A truck held up for BLOCK_T seconds drives on through the others for PASS_T seconds (point 65):
  // trucks meeting at a corner or junction can each wait for the other, and before this the way out
  // lasted one frame, so they crept forward a fraction of a pixel every few seconds and looked stuck.
  const hx = Math.cos(tr.ang), hy = Math.sin(tr.ang);
  // Two trucks that wait for each other are a deadlock straight away: the older one goes first.
  tr.by = 0; let byN = -1, on = 0;
  if ((tr.pass || 0) > 0) tr.pass -= dt;
  else for (const o of trucksNear(tr)) {
    const oN = tgN ? o.tgn : on++;
    if (o === tr || o.state === 'home') continue;
    const dx = o.x - tr.x, dy = o.y - tr.y, ahead = dx * hx + dy * hy;
    if (ahead <= 0 || ahead > 26) continue;
    if (Math.abs(dx * hy - dy * hx) > 4.5) continue;
    if (Math.cos(o.ang - tr.ang) < .3) continue;
    if (o.by === tr.id && tr.id < o.id) continue;
    const lim = Math.max(0, (ahead - 17) * 4);
    if (lim < 1 && oN > byN) { tr.by = o.id; byN = oN; }
    vmax = Math.min(vmax, lim);
  }
  if (vfree > 1) trafStat(tr, Math.min(1, vmax / vfree), dt); // road score (point 73)
  if (vmax < 1 && !(tr.pass > 0)) { tr.block = (tr.block || 0) + dt; if (tr.block > BLOCK_T) { tr.block = 0; tr.pass = PASS_T; } } else tr.block = 0;
  if (typeof lightLimit === 'function') vmax = Math.min(vmax, lightLimit(tr)); // red lights (point 70)
  if (tr.v < vmax) tr.v = Math.min(vmax, tr.v + ACC * dt); else tr.v = Math.max(vmax, tr.v - ACC * 2.5 * dt);
  tr.s = Math.min(tr.pending ? tr.pending.at : p.total, tr.s + tr.v * dt);
  while (tr.seg < N - 2 && p.cum[tr.seg + 1] <= tr.s) tr.seg++;
  if (!p.tolls) p.tolls = tollMarks(p);
  while ((tr.toll || 0) < p.tolls.length && p.tolls[tr.toll || 0].s <= tr.s) { payToll(p.tolls[tr.toll || 0].fee); tr.toll = (tr.toll || 0) + 1; }
  const a = tr.seg, b = a + 1, segL = p.cum[b] - p.cum[a] || 1, u = clamp((tr.s - p.cum[a]) / segL, 0, 1);
  tr.x = p.X[a] + (p.X[b] - p.X[a]) * u; tr.y = p.Y[a] + (p.Y[b] - p.Y[a]) * u;
  if (segL > .3) {
    const ta = Math.atan2(p.Y[b] - p.Y[a], p.X[b] - p.X[a]);
    let d = ta - tr.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    tr.ang += d * Math.min(1, dt * 14);
    // body roll for drawing (45.C2): leans out of the turn, more at speed
    tr.lean = lerp(tr.lean || 0, clamp(d * Math.min(1, dt * 14) / Math.max(dt, 1e-3) * tr.v * .004, -1, 1), Math.min(1, dt * 10));
  } else tr.lean = lerp(tr.lean || 0, 0, Math.min(1, dt * 10));
  if (tr.goal === 'home') tr.alpha = Math.max(0, Math.min(tr.alpha, (p.total - tr.s) / 10));
  else tr.alpha = Math.min(1, tr.alpha + dt * 4);
  if (!tr.pending && tr.s >= p.total - .01) arrive(tr);
}
function arrive(tr) {
  const p = tr.path;
  tr.tile = p.tiles[p.tiles.length - 1]; tr.hd = p.endHeading; tr.v = 0;
  if (tr.goal === 'home') { tr.state = 'home'; tr.path = null; return; }
  if (tr.goal === 'rt') return rtArrive(tr); // truck routes (point 117)
  if (tr.goal === 'abort' || !tr.job) { cancelJob(tr); if (tr.rres) rtRelease(tr); if (tr.cargo && redirectCargo(tr)) return; loseCargo(tr); goHome(tr); return; }
  const b = BY.get(tr.goal === 'src' ? tr.job.src : tr.job.dst);
  if (!b) { abortJob(tr); return; }
  tr.state = tr.goal === 'src' ? 'load' : 'unload'; { const d = BY.get(tr.depot); tr.timer = .7 * (d ? DEP_LV.load[d.lvl - 1] || 1 : 1); }
}
function doLoad(tr) {
  const j = tr.job, s = BY.get(j.src), d = BY.get(j.dst);
  if (!s || !d) return abortJob(tr);
  const ch = chainsHave(s, j.g);
  let have;
  if (ch !== null) have = ch; else if (isGather(s.kind) || isMake(s.kind)) have = s.out; else if (s.kind === 'warehouse') have = s.store[j.g] || 0; else have = s.recv[j.g] || 0;
  const n = Math.min(j.n, Math.floor(have));
  add(s.resOut, j.g, -j.n); j.loaded = true;
  if (n < j.n) add(d.resIn, j.g, -(j.n - n));
  j.n = n;
  if (n <= 0) { tr.job = null; return afterDrop(tr); }
  if (ch !== null) chainsTake(s, j.g, n); else if (isGather(s.kind) || isMake(s.kind)) s.out -= n; else if (s.kind === 'warehouse') add(s.store, j.g, -n); else add(s.recv, j.g, -n);
  tr.cargo = { g: j.g, n }; fineLoad(s, tr); // goods from 'fine' producers sell for more (chains.js)
  HOOK.float(tr.x, tr.y, '', GOODS[j.g].c, 'crate', s);
  const tiles = pathTiles(tr.tile, d);
  if (!tiles) return abortJob(tr);
  setPath(tr, lanePath(tiles, tr.hd, false, -1), 'dst');
}
function doUnload(tr) {
  const j = tr.job, d = BY.get(j.dst);
  if (d && tr.cargo) {
    add(d.resIn, j.g, -j.n);
    deliver(d, j.g, tr.cargo.n, tr);
  }
  tr.cargo = null; tr.job = null;
  afterDrop(tr);
}
function afterDrop(tr) {
  if (rtWant(tr)) return; // a route of this depot is short of trucks (point 117)
  const dep = BY.get(tr.depot);
  const job = dep ? findJob(tr.tile, comp[tr.tile], dep) : null;
  if (job && dep && comp[tr.tile] === dep.net && startJob(tr, job, tr.tile, false)) return;
  goHome(tr);
}
function deliver(b, g, n, tr) {
  if (isMake(b.kind) && tr && tr.cargo && tr.cargo.fine) b.fineIn = (b.fineIn || 0) + Math.min(n, tr.cargo.fine);
  if (chainsDeliver(b, g, n, tr)) return; // rope, tar, peat, remedies (chains.js)
  if (isMake(b.kind)) add(b.inp, g, n);
  else if (b.kind === 'warehouse') add(b.store, g, n);
  else if (isPort(b.kind)) { if (g === 'coal') n -= fuelTake(b, n); const ship = n > 0 ? (isMarket(b) ? marketSell(b, g, n, tr) : n) : 0; if (ship > 0) add(b.sendQ, g, ship); }
  else if (b.kind === 'town' && b.site) siteDeliver(b, g, n, tr);
  else if (b.kind === 'town') {
    const tid = TOWNS[b.town].id, wanted = townWants(b).includes(g);
    if (g === 'lanterns') b.litDay = S.day;
    // landmark goods: keep the town's own shelves at least half full first
    let toLm = 0;
    if (lmLeft(b, g) > 0) {
      const first = wanted ? Math.max(0, Math.min(n, Math.ceil(townCap(b) * .5 - (b.stock[g] || 0)))) : 0;
      toLm = Math.min(lmLeft(b, g), n - first);
      add(b.lm.got, g, toLm);
    }
    const sold = n - toLm;
    if (sold > 0 && wanted) add(b.stock, g, sold);
    const pay = Math.round((PRICE[g] || 0) * sold * priceMult() * lmPrice(b) * eventPrice(tid, g) * satFactor(b, g) * fineMult(tr, n) * (typeof fashMult === 'function' ? fashMult(b, g) : 1) * (typeof specMult === 'function' ? specMult(b, g) * exhMult(b) : 1));
    if (sold > 0) addSat(b, g, sold);
    if (pay > 0) { earn(pay); finSale(g, pay); }
    b.pts += (PTS[g] || 0) * n * (lmDone(b) ? LM_GROWTH : 1) * townGrowth(b) * sickMult(b) * (typeof fashGrow === 'function' ? fashGrow(b, g) : 1); b.served = 1; if (wanted) b.got[g] = 1;
    add(S.stats.del, g, n); add(S.stats.town, tid, n); add(S.stats.tg, tid + ':' + g, n); S.today.del += n; add(S.today.g, g, n); add(S.today.tw, tid, n);
    for (const c of S.contracts) if (c.town === tid && c.g === g && c.got < c.n) c.got = Math.min(c.n, c.got + n);
    if (pay > 0) { HOOK.float(tr ? tr.x : (b.x + 1) * TS, tr ? tr.y - 10 : b.y * TS, '+' + fmt(pay), '#3f8f4f', 'money'); HOOK.sound('coin'); }
    if (HOOK.deliver) HOOK.deliver(b, g, n);
    if (typeof exhDeliver === 'function') exhDeliver(b, g, n); // point 61 (late.js)
    if (lmBuilding(b) && Object.keys(lmDef(b).goods).every(x => lmLeft(b, x) <= 0)) finishLandmark(b);
    const T = TOWNS[b.town];
    while (b.lvl < townMaxLvl(b) && b.pts >= lvlPts(b.lvl)) {
      if (!growReady(b)) { // point 105: growth waits for more different goods
        b.pts = lvlPts(b.lvl);
        if (b.gateTold !== b.lvl) { b.gateTold = b.lvl; HOOK.toast(`<b>${T.name}</b> is ready for level ${b.lvl + 1} but wants more variety: ${growNeed(b)} different goods on its shelves (now ${growHave(b)}).`); }
        break;
      }
      b.lvl++; growHouses(b, 1);
      const nw = townWantsAt(T, b.lvl).filter(x => !townWantsAt(T, b.lvl - 1).includes(x)).map(x => GOODS[x].name);
      HOOK.toast(`<b>${T.name}</b> grew to level ${b.lvl}!` + (nw.length ? ` Now also wants ${nw.join(', ')}.` : ''), 'big');
      HOOK.sound('level');
    }
  }
}

// ---------------- landmarks ----------------
function landmarkState(b) {
  const L = LANDMARKS[TOWNS[b.town].id];
  if (!L || !townOpen(b)) return { st: 'none' };
  if (lmDone(b)) return { st: 'done' };
  if (lmBuilding(b)) return { st: 'building' };
  if (b.lvl < L.lvl) return { st: 'locked', why: `${TOWNS[b.town].name} level ${L.lvl}` };
  if (S.money < L.cost) return { st: 'poor' };
  return { st: 'ready' };
}
// the second landmark (level 4) once the first one stands
function landmark2State(b) {
  const L = LANDMARKS2[TOWNS[b.town].id];
  if (!L || !townOpen(b) || !lmDone(b)) return { st: 'none' };
  if (lm2Done(b)) return { st: 'done' };
  if (lmBuilding(b)) return { st: 'building' };
  if (b.lvl < L.lvl) return { st: 'locked', why: `${TOWNS[b.town].name} level ${L.lvl}` };
  if (S.money < L.cost) return { st: 'poor' };
  return { st: 'ready' };
}
function startLandmark(b) {
  const second = landmarkState(b).st === 'done' && landmark2State(b).st === 'ready';
  if (landmarkState(b).st !== 'ready' && !second) return false;
  b.lm = second ? { st: 1, got: {}, stage: 2 } : { st: 1, got: {} };
  const L = lmDef(b); spend(L.cost);
  HOOK.toast(`Work starts on <b>${L.name}</b> in ${TOWNS[b.town].name}. Trucks will bring the materials.`, 'big'); HOOK.sound('upgrade');
  return true;
}
function finishLandmark(b) {
  b.lm.st = 2; const L = lmDef(b);
  if (b.lm.stage === 2) {
    HOOK.toast(`<b>${L.name}</b> is finished! ${TOWNS[b.town].name} pays another ${Math.round((LM2_PRICE - 1) * 100)}% more.`, 'goal'); HOOK.sound('level');
    repChange(LM2_REP, `${L.name} opened`); if (typeof mayorLetter === 'function') mayorLetter(b, 'lm2');
    return;
  }
  if (typeof mayorLetter === 'function') mayorLetter(b, 'lm');
  HOOK.toast(`<b>${L.name}</b> is finished! ${TOWNS[b.town].name} pays ${Math.round((LM_PRICE - 1) * 100)}% more and grows faster.`, 'goal'); HOOK.sound('level');
  repChange(LM_REP, `${L.name} opened`);
}

// ---------------- links: rail, sea, cable, air ----------------
function stationTile(b) { return idx(b.x + (b.w >> 1), b.y + (b.h >> 1)); }
const ctrOf = b => [(b.x + b.w / 2) * TS, (b.y + b.h / 2) * TS];
const LINK_NAMES = { pipe: 'Pipeline', rail: 'Rail line', airship: 'Airship route', river: 'Barge line', sea: 'Ferry route', cable: 'Cable car line', air: 'Flight route' };
function planLink(type, a, b) {
  if (a === b) return { ok: false, reason: 'Pick a different one', cost: 0 };
  if (KINDS[a.kind].link !== type || KINDS[b.kind].link !== type) return { ok: false, reason: 'Both ends must be the same kind', cost: 0 };
  if (b.link) return { ok: false, reason: 'That one already has a line', cost: 0 };
  return planLeg(type, a, b);
}
function planLeg(type, a, b) {
  const p = type === 'pipe' ? planPipe(a, b) : type === 'rail' ? planRail(a, b) : type === 'sea' ? planSea(a, b) : type === 'river' ? planSea(a, b, true) : type === 'cable' ? planCable(a, b) : type === 'airship' ? planAirship(a, b) : planAir(a, b);
  if (p.ok && p.cost > S.money) { p.ok = false; p.reason = 'Not enough money'; }
  return p;
}
// ---------------- multi-stop lines ----------------
// A line has stops [ids] joined by legs; one vehicle runs back and forth along all of them.
// At each stop it drops what is addressed there and loads what stops further along need.
const MULTI_TYPES = ['rail', 'river', 'sea', 'airship', 'air', 'pipe']; // pipes since point 77
const linkStops = L => L.stops.map(id => BY.get(id));
// which way the vehicle faces (true: toward the last stop), and how far it is from the nearest stop
const vehFwd = v => v.face != null ? v.face > 0 : (v.state === 'go' ? v.end === 0 : v.end === 1);
const stopDist = L => Math.min(...(L.stopS || [0, L.poly.total]).map((x, k, a) => Math.abs(L.veh.s - (k === 0 ? 0 : k === a.length - 1 ? L.poly.total : x))));
const lineOf = b => b && b.link ? S.links.find(l => l.id === b.link) : null;
const isLineEnd = (L, b) => L.stops[0] === b.id || L.stops[L.stops.length - 1] === b.id;
// the stop the vehicle is at (or last left), and the one it is heading for
const linkAt = L => BY.get(L.stops[clamp(L.veh.at || 0, 0, L.stops.length - 1)]);
const linkNext = L => BY.get(L.stops[L.loop ? ((L.veh.at || 0) + 1) % L.stops.length : clamp((L.veh.at || 0) + (L.veh.end ? -1 : 1), 0, L.stops.length - 1)]);
// loop lines: ferries, planes and airships with 3+ stops can run last stop -> first stop instead of back and forth
const LOOP_TYPES = ['sea', 'air', 'airship'];
const canLoop = L => !!L && LOOP_TYPES.includes(L.type) && L.stops.length >= 3;
function setLoop(L, on, free) {
  const v = L.veh;
  const restart = () => { v.at = clamp(v.at || 0, 0, L.stops.length - 1); v.state = 'wait'; v.timer = 1; v.v = 0; v.s = L.stopS[v.at]; v.end = L.loop ? 0 : v.at === L.stops.length - 1 ? 1 : 0; v.face = undefined; };
  if (!on) { if (!L.loop) return ''; linkRefund(L, L.loopLeg ? L.loopLeg.cost : 0); L.loop = false; L.loopLeg = null; linkGeom(L); restart(); return ''; }
  if (L.loop) return '';
  if (!canLoop(L)) return 'A loop needs a ferry, plane or airship line with 3 or more stops';
  const a = BY.get(L.stops[L.stops.length - 1]), b = BY.get(L.stops[0]);
  const m = S.money; S.money = 1e12; const plan = planLeg(L.type, a, b); S.money = m;
  if (!plan.ok || !plan.poly) return 'Can’t close the loop: ' + (plan.reason || 'no route');
  if (!free) { if (plan.cost > S.money) return 'Not enough money to close the loop (' + fmt(plan.cost) + ')'; spend(plan.cost); L.cost += plan.cost; L.paid = (L.paid || 0) + plan.cost; }
  L.loop = true; L.loopLeg = { tiles: [], poly: plan.poly, cost: plan.cost };
  linkGeom(L); restart();
  return '';
}
function planExtend(L, end, c) {
  const no = reason => ({ ok: false, reason, cost: 0 });
  if (!L || !isLineEnd(L, end)) return no('Add stops at either end of the line');
  if (!S.research.multistop) return no('Research Multi-stop Lines to add more stops');
  if (!MULTI_TYPES.includes(L.type)) return no('Cable cars run between two stations only');
  if (!c || c === end || KINDS[c.kind].link !== L.type) return no('Pick another ' + (LINK_NAMES[L.type] || 'stop').toLowerCase().replace(/ (line|route)$/, '') + ' stop');
  if (c.link) return no(c.link === L.id ? 'That stop is already on this line' : 'That one already has a line');
  return planLeg(L.type, end, c);
}
// recompute the line's path from its legs: one polyline through all stops
function linkGeom(L) {
  const X = [], Y = [], at = [], legs = L.loop && L.loopLeg ? L.legs.concat([L.loopLeg]) : L.legs;
  legs.forEach((lg, k) => { const p = lg.poly; for (let i = k ? 1 : 0; i < p.X.length; i++) { X.push(p.X[i]); Y.push(p.Y[i]); } at.push(X.length - 1); });
  L.poly = mkPoly(X.map((x, i) => [x, Y[i]]));
  const n = L.stops.length, sS = [0];
  for (const i of at) sS.push(L.poly.cum[i]);
  // a loop's path ends back at the first stop (stopS[n]); its stops sit right on the harbours, no end offsets
  if (!(L.loop && L.loopLeg)) { const off0 = Math.min(sS[1] / 2, LINK_OFF[L.type]), off1 = Math.min((sS[n - 1] - sS[n - 2]) / 2, LINK_OFF[L.type]); sS[0] = off0; sS[n - 1] -= off1; }
  L.stopS = sS;
  L.tiles = [].concat(...L.legs.map(lg => lg.tiles || []));
  L.a = L.stops[0]; L.b = L.stops[n - 1];
  delete L.rp; delete L.sp;
}
function extendLink(L, end, c, plan, free) {
  if (!plan || !plan.ok || !plan.poly || c.link) return false;
  if (L.loop) setLoop(L, false, true);
  if (!free) { spend(plan.cost); L.paid = (L.paid || 0) + plan.cost; }
  const atFront = L.stops[0] === end.id && L.stops[L.stops.length - 1] !== end.id;
  if (L.type === 'rail') for (const i of plan.tiles || []) S.rail[i]++;
  const v = L.veh;
  if (atFront) {
    // the new leg runs c -> end: reverse the planned path
    const P = plan.poly, rev = mkPoly(P.X.map((x, i) => [x, P.Y[i]]).reverse());
    L.legs.unshift({ tiles: plan.tiles || [], poly: rev, cost: plan.cost });
    L.stops.unshift(c.id);
    const old = v.s;
    linkGeom(L);
    // keep the vehicle where it is: shift by the new leg's length, and its stop indices by one
    v.s = old + L.stopS[1];
    if (v.state === 'wait' && v.at === 0) v.s = L.stopS[1];
    v.at = (v.at || 0) + 1;
    const d = {}; for (const j in v.dest || {}) d[+j + 1] = v.dest[j]; v.dest = d;
  } else {
    L.legs.push({ tiles: plan.tiles || [], poly: plan.poly, cost: plan.cost });
    L.stops.push(c.id);
    linkGeom(L);
    // a vehicle waiting at the old end now sits in the middle of the line
    if (v.state === 'wait' && v.at === L.stops.length - 2) v.s = L.stopS[v.at];
  }
  L.cost += plan.cost;
  c.link = L.id;
  if (!free) HOOK.sound('upgrade');
  return true;
}
// drop a stop: an end stop just loses its leg; a middle stop needs a new leg between its neighbours
function removeStop(L, b) {
  const k = L.stops.indexOf(b.id);
  if (k < 0) return 'Not on this line';
  if (L.stops.length <= 2) { removeLink(L); return ''; }
  const n = L.stops.length, v = L.veh;
  let plan = null;
  if (k > 0 && k < n - 1) {
    const m = S.money; S.money = Math.max(S.money, 1e12); plan = planLeg(L.type, BY.get(L.stops[k - 1]), BY.get(L.stops[k + 1])); S.money = m;
    if (!plan.ok) return 'Can’t join its neighbours: ' + plan.reason;
    if (plan.cost > S.money + Math.min(L.paid || 0, L.legs[k - 1].cost + L.legs[k].cost)) return 'Not enough money to join its neighbours (' + fmt(plan.cost) + ')';
  }
  if (L.loop) setLoop(L, false, true);
  // point 121: the dropped legs are paid back, the new leg between the neighbours is paid for
  linkRefund(L, k === 0 ? L.legs[0].cost : k === n - 1 ? L.legs[n - 2].cost : L.legs[k - 1].cost + L.legs[k].cost);
  if (plan) { spend(plan.cost); L.paid = (L.paid || 0) + plan.cost; }
  // cargo addressed to this stop and goods queued here stay here
  const D = (v.dest || {})[k] || {};
  for (const g in D) { add(b.recv, g, D[g]); add(v.cargo, g, -D[g]); }
  for (const g in b.sendQ) add(b.recv, g, b.sendQ[g]);
  b.sendQ = {}; b.link = 0; b.req = {};
  const drop = k === 0 ? [0] : k === n - 1 ? [n - 2] : [k - 1, k];
  for (const j of drop) for (const i of L.legs[j].tiles || []) if (S.rail[i]) S.rail[i]--;
  if (plan) { if (L.type === 'rail') for (const i of plan.tiles || []) S.rail[i]++; L.legs.splice(k - 1, 2, { tiles: plan.tiles || [], poly: plan.poly, cost: plan.cost }); L.cost += plan.cost; }
  else L.legs.splice(drop[0], 1);
  L.stops.splice(k, 1);
  const d = {}; for (const j in v.dest || {}) { const jj = +j; if (jj === k) continue; d[jj > k ? jj - 1 : jj] = v.dest[j]; } v.dest = d;
  if ((v.at || 0) > k || ((v.at || 0) === k && k === L.stops.length)) v.at = (v.at || 0) - 1;
  v.at = clamp(v.at || 0, 0, L.stops.length - 1);
  linkGeom(L);
  // the vehicle restarts from its current stop
  v.state = 'wait'; v.timer = 1; v.v = 0; v.s = L.stopS[v.at];
  if (v.at === 0) v.end = 0; else if (v.at === L.stops.length - 1) v.end = 1;
  return '';
}
function planRail(a, b) {
  const s = stationTile(a), g = stationTile(b);
  const pass = i => {
    const o = S.occ[i];
    if (o === a.id || o === b.id) return true;
    if (o) return false;
    if (W.ter[i] === CLIFF || W.nob[i] || !tileOpen(i)) return false;
    return true;
  };
  const N = MW * MH, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), wr = new Uint8Array(N);
  const gx = g % MW, gy = (g / MW) | 0, heap = new Heap();
  const hf = i => Math.hypot(i % MW - gx, ((i / MW) | 0) - gy);
  gs[s] = 0; heap.push(s, hf(s));
  let it = 0;
  while (heap.size && it++ < 250000) {
    const i = heap.pop(); if (closed[i]) continue; closed[i] = 1;
    if (i === g) break;
    const x = i % MW, y = (i / MW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue;
      const k = idx(xx, yy); if (!pass(k)) continue;
      if (dx && dy && (!pass(idx(x + dx, y)) || !pass(idx(x, y + dy)))) continue;
      const t = W.ter[k], nw = t === WATER ? wr[i] + 1 : 0;
      if (nw > 4) continue;
      let c = t === WATER ? 4 : t === MTN ? 2.2 : t === HILL ? 1.3 : 1;
      if (S.road[k]) c += .6;
      if (W.town[k] >= 0) c += 1.5;
      const ng = gs[i] + c * (dx && dy ? 1.414 : 1);
      if (ng < gs[k]) { gs[k] = ng; from[k] = i; wr[k] = nw; heap.push(k, ng + hf(k)); }
    }
  }
  if (gs[g] >= 1e9) return { ok: false, reason: 'No route — rails can’t climb cliffs or cross open sea', tiles: [], cost: 0 };
  const tiles = []; let c = g; while (c >= 0) { tiles.push(c); c = from[c]; } tiles.reverse();
  let cost = 0;
  for (const i of tiles) { if (S.occ[i]) continue; const t = W.ter[i]; cost += t === WATER ? 60 : t === MTN ? 55 : 22; }
  cost = r10(cost);
  const pts = [ctrOf(a)];
  for (let k = 1; k < tiles.length - 1; k++) pts.push([(tiles[k] % MW + .5) * TS, (((tiles[k] / MW) | 0) + .5) * TS]);
  pts.push(ctrOf(b));
  return { ok: true, reason: '', tiles, cost, poly: mkPoly(chaikin(pts, 3)) };
}
function shoreWater(b, river) {
  const out = [];
  for (let yy = b.y - 1; yy <= b.y + b.h; yy++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) if (inb(xx, yy) && W.ter[idx(xx, yy)] === WATER && (!river || W.river[idx(xx, yy)])) out.push(idx(xx, yy));
  return out;
}
// ferries sail any water; barges (river = true) only rivers and lakes, under bridges too
function planSea(a, b, river) {
  const S0 = shoreWater(a, river), G = new Set(shoreWater(b, river));
  if (!S0.length || !G.size) return { ok: false, reason: river ? 'Docks need river water' : 'Harbours need open water', cost: 0 };
  const N = MW * MH, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const [bx, by] = [b.x + b.w / 2, b.y + b.h / 2], heap = new Heap();
  const hf = i => Math.hypot(i % MW + .5 - bx, ((i / MW) | 0) + .5 - by) * .95;
  const wet = (x, y) => inb(x, y) && W.ter[idx(x, y)] === WATER && (!river || W.river[idx(x, y)]);
  for (const i of S0) { gs[i] = 0; heap.push(i, hf(i)); }
  let found = -1, it = 0;
  while (heap.size && it++ < 250000) {
    const i = heap.pop(); if (closed[i]) continue; closed[i] = 1;
    if (G.has(i)) { found = i; break; }
    const x = i % MW, y = (i / MW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx, yy = y + dy; if (!wet(xx, yy)) continue;
      if (dx && dy && (!wet(x + dx, y) || !wet(x, y + dy))) continue;
      // keep a little off the coast where possible
      let near = 0; for (const [ex, ey] of DIRS) if (!wet(xx + ex, yy + ey)) near++;
      const k = idx(xx, yy), ng = gs[i] + (dx && dy ? 1.414 : 1) * (1 + near * .35);
      if (ng < gs[k]) { gs[k] = ng; from[k] = i; heap.push(k, ng + hf(k)); }
    }
  }
  if (found < 0) return { ok: false, reason: river ? 'No river or lake joins these docks' : 'No sea route between these harbours', cost: 0 };
  const tiles = []; let c = found; while (c >= 0) { tiles.push(c); c = from[c]; } tiles.reverse();
  const pts = [ctrOf(a)];
  for (const t of tiles) pts.push([(t % MW + .5) * TS, (((t / MW) | 0) + .5) * TS]);
  pts.push(ctrOf(b));
  const cost = r10(river ? 200 + tiles.length * 4 : 300 + tiles.length * 5);
  return { ok: true, reason: '', tiles: [], sea: tiles, cost, poly: mkPoly(chaikin(pts, 3)) };
}
// does the straight line between two buildings pass over a gorge?
function crossesGorge(A, B) {
  const n = Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1]) / TS * 3);
  for (let k = 0; k <= n; k++) { const x = Math.floor(lerp(A[0], B[0], k / n) / TS), y = Math.floor(lerp(A[1], B[1], k / n) / TS); if (inb(x, y) && W.gorge[idx(x, y)]) return true; }
  return false;
}
function planCable(a, b) {
  const A = ctrOf(a), B = ctrOf(b), d = Math.hypot(A[0] - B[0], A[1] - B[1]) / TS;
  if (d > 16.5) return { ok: false, reason: `Too far (${Math.round(d)} tiles) — cable cars span 16`, cost: 0 };
  if (crossesGorge(A, B)) return { ok: false, reason: 'The gorge is too wide and windy for a cable — airships cross it', cost: 0 };
  return { ok: true, reason: '', cost: r10(200 + d * 30), poly: mkPoly([A, B]), dist: d };
}
const AIRSHIP_RANGE = 40;
function planAirship(a, b) {
  const A = ctrOf(a), B = ctrOf(b), d = Math.hypot(A[0] - B[0], A[1] - B[1]) / TS;
  if (d > AIRSHIP_RANGE + .5) return { ok: false, reason: `Too far (${Math.round(d)} tiles) — airships fly ${AIRSHIP_RANGE}`, cost: 0 };
  return { ok: true, reason: '', cost: r10(300 + d * 8), poly: mkPoly([A, B]), dist: d };
}
function planAir(a, b) {
  const A = ctrOf(a), B = ctrOf(b), d = Math.hypot(A[0] - B[0], A[1] - B[1]) / TS;
  return { ok: true, reason: '', cost: r10(400 + d * 10), poly: mkPoly([A, B]) };
}
function chaikin(pts, it) {
  for (let r = 0; r < it; r++) {
    const o = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      o.push([ax * .75 + bx * .25, ay * .75 + by * .25], [ax * .25 + bx * .75, ay * .25 + by * .75]);
    }
    o.push(pts[pts.length - 1]); pts = o;
  }
  return pts;
}
function mkPoly(pts) {
  const X = pts.map(p => p[0]), Y = pts.map(p => p[1]), cum = new Float32Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  return { X, Y, cum, total: cum[pts.length - 1] };
}
function polyAt(p, s) {
  s = clamp(s, 0, p.total);
  let lo = 0, hi = p.X.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.cum[m] <= s) lo = m; else hi = m; }
  const L = p.cum[hi] - p.cum[lo] || 1, u = (s - p.cum[lo]) / L;
  return [p.X[lo] + (p.X[hi] - p.X[lo]) * u, p.Y[lo] + (p.Y[hi] - p.Y[lo]) * u, Math.atan2(p.Y[hi] - p.Y[lo], p.X[hi] - p.X[lo])];
}
function buildLink(type, a, b, plan, free) {
  if (!plan || !plan.ok || !plan.poly || a.link || b.link || a === b) return null;
  if (!free) spend(plan.cost);
  const L = { id: S.nextId++, type, a: a.id, b: b.id, stops: [a.id, b.id], legs: [{ tiles: plan.tiles || [], poly: plan.poly, cost: plan.cost }], tiles: [], poly: null, cost: plan.cost, paid: free ? 0 : plan.cost,
    veh: { s: 0, end: 0, at: 0, state: 'wait', timer: 1, cargo: {}, dest: {}, v: 0, born: S.t, broke: 0 } };
  linkGeom(L);
  L.veh.s = L.stopS[0];
  if (type === 'rail') for (const i of L.tiles) S.rail[i]++;
  a.link = L.id; b.link = L.id;
  S.links.push(L);
  if (!free) HOOK.sound('upgrade');
  return L;
}
// pay back up to what is left of what the line cost (leg costs are re-planned on load, so cap at what was paid)
function linkRefund(L, n) { const r = refundOf(Math.min(L.paid || 0, n || 0)); L.paid = Math.max(0, (L.paid || 0) - r); S.money += r; return r; }
function removeLink(L) {
  if (!L) return 0;
  const ref = linkRefund(L, L.paid || 0);
  // nothing vanishes: cargo on board arrives where it was heading, queued goods become pick-ups
  const P = linkStops(L), v = L.veh, D = vehDest(L);
  for (const j in D) { const p = P[j]; if (p) for (const g in D[j]) add(p.recv, g, D[j][g]); }
  v.cargo = {}; v.dest = {};
  for (const p of P) if (p) { for (const g in p.sendQ) add(p.recv, g, p.sendQ[g]); p.sendQ = {}; }
  for (const i of L.tiles) if (S.rail[i]) S.rail[i]--;
  for (const p of P) if (p) { p.link = 0; p.req = {}; }
  S.links.splice(S.links.indexOf(L), 1);
  return ref;
}
// where the cargo on board is going: {stopIndex: {g: n}}; cargo without an address goes to the end of the line ahead
function vehDest(L) {
  const v = L.veh, D = {}, n = L.stops.length;
  let left = Object.assign({}, v.cargo);
  for (const j in v.dest || {}) for (const g in v.dest[j]) { const k = Math.min(v.dest[j][g], left[g] || 0); if (k > 0) { D[j] = D[j] || {}; add(D[j], g, k); add(left, g, -k); } }
  const last = L.loop ? ((v.at || 0) - 1 + n) % n : v.end ? 0 : n - 1;
  for (const g in left) if (left[g] > 0) { D[last] = D[last] || {}; add(D[last], g, left[g]); }
  return D;
}
const LINK_OFF = { pipe: 0, rail: 26, river: 34, sea: 44, cable: 0, airship: 0, air: 0 };
const linkStop = (L, end) => L.stopS ? (end ? L.stopS[L.stopS.length - 1] : L.stopS[0]) : 0;
const railStop = linkStop;
const LINK_CAP = { pipe: 0, rail: 12, air: 8, airship: 10, river: 24, sea: 30, cable: 6 };
function linkCap(L) {
  const lv = Math.min(...linkStops(L).map(b => b ? b.lvl : 1));
  const m = L.type === 'rail' && S.research.express ? 1.5 : L.type === 'air' && S.research.jets ? 2 : 1;
  return Math.round(LINK_CAP[L.type] * LV.vcap[lv - 1] * m);
}
// point 103: trains run faster once every stop on the line is a level 4 / 5 station
const STEEL_SPEED = 1.25;
function staSpeed(L) { const lv = Math.min(...linkStops(L).map(b => b ? b.lvl : 1)); return STA_LV.speed[lv - 1] || 1; }
const staLoad = b => b && b.kind === 'station' ? STA_LV.load[b.lvl - 1] || 1 : 1; // a level 4 / 5 station loads quicker
function linkSpeed(L) {
  const t = L.type;
  return TS * (t === 'rail' ? 3 * (S.research.express ? 1.5 : 1) * (S.research.steelrails ? STEEL_SPEED : 1) * staSpeed(L) : t === 'air' ? 5 : t === 'sea' ? 1.4 * (S.research.bigships ? 1.6 : 1) : t === 'river' ? 1.1 : t === 'airship' ? 3 : 2.5) * tarMult(L) * (typeof lhSpeed === 'function' ? lhSpeed(L) : 1);
}
// load at the stop the vehicle is at: first what stops ahead need, then goods nobody behind wants go to the end of the line
function loadLink(L, P, here, room) {
  const v = L.veh, n = P.length, d = v.end ? -1 : 1, need = L.need || [];
  if (!v.dest) v.dest = {};
  const ahead = [], behind = [];
  if (L.loop) for (let k = 1; k < n; k++) ahead.push((v.at + k) % n);
  else { for (let j = v.at + d; j >= 0 && j < n; j += d) ahead.push(j); for (let j = v.at - d; j >= 0 && j < n; j -= d) behind.push(j); }
  if (!ahead.length) return;
  const give = (j, g, k) => { add(v.cargo, g, k); v.dest[j] = v.dest[j] || {}; add(v.dest[j], g, k); add(here.sendQ, g, -k); room -= k; if (need[j] && need[j][g]) need[j][g] -= k; };
  for (const g in here.sendQ) {
    for (const j of ahead) {
      const av = Math.floor(here.sendQ[g] || 0), w = Math.floor((need[j] && need[j][g]) || 0), k = Math.min(room, av, w);
      if (k > 0) give(j, g, k);
    }
    const av = Math.floor(here.sendQ[g] || 0);
    if (av > 0 && room > 0 && !behind.some(j => need[j] && need[j][g] >= 1)) give(ahead[ahead.length - 1], g, Math.min(room, av));
  }
}
function updateLink(L, dt) {
  if (L.type === 'pipe') return pipeFlow(L, dt);
  const v = L.veh, P = linkStops(L), n = P.length;
  if (P.some(p => !p)) return;
  if (v.at == null) v.at = v.end ? n - 1 : 0;
  if (v.state === 'wait') {
    v.timer -= dt; if (v.timer > 0) return;
    if (L.type === 'sea' && eventOn('storm') && !(typeof lhNear === 'function' && lhNear(P[v.at]))) { v.timer = 1; return; }
    if (linkHalted(L)) { v.timer = 1; return; }
    if (L.loop) v.end = 0;
    else if (v.at + (v.end ? -1 : 1) < 0 || v.at + (v.end ? -1 : 1) >= n) v.end = 1 - v.end;
    const here = P[v.at];
    trainFuelOk(L, here);
    loadLink(L, P, here, Math.floor(linkCap(L) * linkLoadMult(L, here)) - sum(v.cargo));
    if (sum(v.cargo) > 0 || P.some((p, j) => j !== v.at && sum(p.sendQ) >= 1)) { v.state = 'go'; v.v = 0; v.face = v.end ? -1 : 1; chainsDepart(L, here); burnFuel(L); HOOK.sound(L.type === 'air' || L.type === 'airship' ? 'plane' : L.type === 'sea' || L.type === 'river' ? 'ship' : 'train'); }
    else v.timer = 1;
    return;
  }
  if (v.broke > S.t) return;
  const nxt = L.loop ? Math.min(v.at + 1, n) : clamp(v.at + (v.end ? -1 : 1), 0, n - 1), target = L.stopS[nxt];
  const dir = Math.sign(target - v.s), rem = Math.abs(target - v.s);
  const acc = L.type === 'sea' || L.type === 'river' ? 10 : L.type === 'cable' || L.type === 'airship' ? 20 : L.type === 'rail' ? 30 : 40;
  const vmax = Math.min(linkSpeed(L) * (v.nofuel ? NOFUEL_SPEED : 1), Math.sqrt(2 * acc * rem) + 4);
  v.v = v.v < vmax ? Math.min(vmax, v.v + acc * dt) : vmax;
  v.s += dir * Math.min(rem, v.v * dt);
  if (Math.abs(target - v.s) < .05) {
    // on a loop, reaching the end of the path (index n) means being back at the first stop
    const real = L.loop ? nxt % n : nxt;
    v.s = L.loop && nxt === n ? L.stopS[0] : target; v.at = real; v.state = 'wait'; v.timer = (L.type === 'sea' || L.type === 'river' ? 2.5 : 1.5) * staLoad(P[real]); v.v = 0;
    const D = vehDest(L), there = P[real], endStop = !L.loop && (real === 0 || real === n - 1);
    // unload what is addressed here (and everything, at the end of the line)
    for (const j in D) if (+j === real || endStop) for (const g in D[j]) { add(there.recv, g, D[j][g]); add(v.cargo, g, -D[j][g]); }
    v.dest = {}; for (const j in D) if (!(+j === real || endStop)) v.dest[j] = D[j];
    if (endStop) { v.cargo = {}; v.dest = {}; v.end = nxt === 0 ? 0 : 1; }
  }
}
function linkFar(b) {
  const L = lineOf(b);
  return L ? BY.get(L.a === b.id ? L.b : L.a) : null;
}
function linkDemand() {
  ensureNets();
  for (const L of S.links) {
    const P = linkStops(L); if (P.some(p => !p)) continue;
    const nets = new Set(P.map(p => p.net)), seen = new Set(), D = vehDest(L);
    // what each stop's road network still needs from the line (one stop per network)
    L.need = P.map((Y, j) => {
      const out = {};
      if (Y.net < 0 || seen.has(Y.net)) return out;
      seen.add(Y.net);
      const need = {}, sup = {};
      for (const b of S.bld) {
        if (b.net !== Y.net) continue;
        if (b.kind === 'town') { if (townOpen(b)) for (const t of townNeedList(b)) add(need, t.g, Math.max(0, t.n - (b.resIn[t.g] || 0))); }
        else if (isMake(b.kind)) for (const g in KINDS[b.kind].inp) add(need, g, Math.max(0, inCap(b) - (b.inp[g] || 0) - (b.resIn[g] || 0)));
        else if (b.kind === 'warehouse') for (const g in b.mode) if (b.mode[g] === 2) add(need, g, Math.max(0, 15 * b.lvl - (b.store[g] || 0) - (b.resIn[g] || 0)));
        if (isGather(b.kind) || isMake(b.kind)) add(sup, KINDS[b.kind].out, Math.max(0, b.out - (b.resOut[KINDS[b.kind].out] || 0)));
        else if (b.kind === 'warehouse') for (const g in b.store) add(sup, g, b.store[g] - (b.resOut[g] || 0));
        else if (isPort(b.kind) && !L.stops.includes(b.id)) for (const g in b.recv) add(sup, g, b.recv[g] - (b.resOut[g] || 0));
      }
      // a port also forwards what its own onward line asks for (chains like rail → ferry)
      // (skip lines that come back to this line's networks: that would ship goods out and straight back)
      for (const b of S.bld) {
        if (L.stops.includes(b.id) || b.net !== Y.net || !isPort(b.kind) || !b.link) continue;
        const M = lineOf(b);
        if (M && M.stops.some(id => { const o = BY.get(id); return o && o !== b && nets.has(o.net); })) continue;
        for (const g in b.req) add(need, g, b.req[g]);
      }
      for (const p of P) if (p.net === Y.net) for (const g in p.recv) add(sup, g, p.recv[g]);
      for (let k = 0; k < P.length; k++) if (P[k].net === Y.net && D[k]) for (const g in D[k]) add(sup, g, D[k][g]);
      for (const g in need) { const x = need[g] - (sup[g] || 0); if (x >= 1) out[g] = x; }
      return out;
    });
    const cap = L.type === 'sea' ? 40 : L.type === 'river' ? 32 : 24;
    P.forEach((X, i) => {
      X.req = {};
      if (X.net < 0) return;
      const tot = {};
      L.need.forEach((o, j) => { if (j !== i && P[j].net !== X.net) for (const g in o) add(tot, g, o[g]); });
      for (const g in tot) { if (L.type === 'pipe' && !(GOODS[g] && GOODS[g].liquid)) continue; const x = tot[g] - (X.sendQ[g] || 0); if (x >= 1) X.req[g] = Math.min(cap, Math.floor(x)); }
    });
  }
}

// ---------------- production & towns ----------------
function seasonMult(b) {
  const K = KINDS[b.kind];
  if (caveIn(b) || hazardStop(b)) return 0;
  const h = K.seasonal && b.kind !== 'dairy' && eventOn('harvest') ? 1.5 : 1;
  if (K.season) return K.season.includes(seasonIdx()) ? h : 0; // orchards: summer and autumn only
  if (!K.seasonal || !isWinter() || S.research.greenhouse) return h;
  return b.kind === 'dairy' ? 0 : .5 * h;
}
function updateBuilding(b, dt) {
  const K = KINDS[b.kind];
  if (isGather(b.kind)) {
    if (b.out >= prodCap(b)) { b.state = 'full'; return; }
    const sm = seasonMult(b);
    b.state = sm ? 'work' : caveIn(b) ? 'cavein' : hazardStop(b) ? 'fire' : 'frozen';
    b.prog += dt / K.time * LV.speed[b.lvl - 1] * (S.research.tools ? TOOL_BONUS : 1) * sm * staffMult(b) * chainsSpeed(b);
    if (b.prog >= 1) { b.prog = 0; b.out++; b.made++; madeAdd(K.out, 1); chainsMade(b); }
  } else if (isMake(b.kind)) {
    if (!b.busy) {
      let ok = true; for (const g in K.inp) if ((b.inp[g] || 0) < K.inp[g]) ok = false;
      if (!ok) { b.state = 'idle'; return; }
      if (hazardStop(b)) { b.state = 'fire'; return; }
      if (b.out >= prodCap(b)) { b.state = 'full'; return; }
      chainsConsume(b); finUse(b); // takes the recipe's inputs; 'efficient' workshops save one every 3rd craft (chains.js)
      b.busy = true; b.prog = 0;
    }
    if (hazardStop(b)) { b.state = 'fire'; return; }
    b.state = 'work';
    b.prog += dt / K.time * LV.speed[b.lvl - 1] * (S.research.machinery ? TOOL_BONUS : 1) * staffMult(b) * chainsSpeed(b);
    if (b.prog >= 1) {
      if (b.out >= prodCap(b)) { b.prog = 1; b.state = 'full'; return; }
      b.prog = 0; b.busy = false; b.made++;
      if (!chainsCraft(b)) { b.out++; madeAdd(K.out, 1); if (b.fineUse) { b.fineOut = (b.fineOut || 0) + 1; b.fineUse = 0; } } // a weaver with dye makes fine cloth (chains.js)
      chainsMade(b);
    }
  } else if (b.kind === 'town') {
    if (!townOpen(b)) return;
    const T = TOWNS[b.town], c = townCons(b) * dt, w = isWinter();
    for (const g of townWants(b)) {
      const cg = (T.cold && g === 'coal' && w ? c * 2.5 * curDiff().coal : c) * (festival(T.id, g) ? 3 : 1);
      if (b.stock[g] > 0) { b.stock[g] = Math.max(0, b.stock[g] - cg); if (b.stock[g] === 0) delete b.stock[g]; }
      if (b.got[g]) { b.totT += dt; if (!(b.stock[g] > 0)) { b.shortT += dt; b.shortG[g] = (b.shortG[g] || 0) + dt; } }
    }
    if (T.cold && w && b.served && !b.site) { b.wTot += dt; if (!(b.stock.coal > 0)) b.wShort += dt; }
    chainsTown(b, dt); // mail and waste (chains.js)
  }
}
// Point 67: a building's rates per second right now (level, yield, specialisation, research, staffing, season).
// Gatherers: {out, g}. Workshops: {out, g, inp: {g: per s}, crafts}. Same factors as updateBuilding.
function bldRates(b) {
  const K = KINDS[b.kind];
  if (isGather(b.kind)) {
    const out = LV.speed[b.lvl - 1] * (S.research.tools ? TOOL_BONUS : 1) * seasonMult(b) * staffMult(b) * chainsSpeed(b) / K.time;
    return { g: K.out, out };
  }
  if (!isMake(b.kind)) return null;
  const crafts = LV.speed[b.lvl - 1] * (S.research.machinery ? TOOL_BONUS : 1) * staffMult(b) * chainsSpeed(b) / K.time;
  const big = Object.keys(K.inp).sort((x, y) => K.inp[y] - K.inp[x])[0], inp = {};
  for (const g in K.inp) inp[g] = crafts * (K.inp[g] - (b.spec === 'eff' && g === big ? 1 / 3 : 0));
  return { g: K.out, out: crafts, crafts, inp };
}
// what one level-1 gatherer of good g makes per second on an average deposit (for "how many farms feed this")
function baseGatherRate(g) {
  for (const k in KINDS) if (isGather(k) && KINDS[k].out === g && KINDS[k].time) return { kind: k, r: LV.speed[0] * (S.research.tools ? TOOL_BONUS : 1) / KINDS[k].time };
  return null;
}
function spoiled(b, g) { S.stats.spoiled++; S.today.spoil++; if (g) add(S.today.sp, g, 1); if (b) b.spoilT = S.t; const k = !b ? 'trucks' : isPort(b.kind) ? 'stations' : b.kind === 'warehouse' ? 'warehouses' : 'producers'; S.stats.spoilBy[k] = (S.stats.spoilBy[k] || 0) + 1; }
// a depot refitted with refrigerated trucks: their perishable cargo never spoils
function refitReefer(b) {
  if (!b || b.kind !== 'depot' || b.reefer || !S.research.reefer || S.money < REEFER_COST) return false;
  spend(REEFER_COST); b.spent += REEFER_COST; b.reefer = 1; HOOK.changed(); return true;
}
// ---------------- vehicle age: old trucks and line vehicles break down now and then ----------------
const AGE_OLD = 30, BREAK_LEN = DAY / 24 * 3, RENEW_TRUCK = 60;
const RENEW_LINK = { rail: 300, river: 250, sea: 400, cable: 200, airship: 350, air: 500, pipe: 0 };
const vehAge = o => Math.max(0, (S.t - (o.born || 0)) / DAY);
// age breakdowns start at (10 days sooner with the Worn fleet hardship); they reach their top rate BREAK_SPAN days later
const breakFrom = () => AGE_OLD - (typeof condOn === 'function' && condOn('worn') ? 10 : 0), BREAK_SPAN = 40;
// breakdowns per day of driving: none before 30 days, then slowly more often
const breakRate = age => { const old = breakFrom(); return age < old ? 0 : Math.min(2, .4 + .04 * (age - old)); };
function ageTick() {
  if (S.research.servicing) { // point 128: serviced vehicles stay new and never break down
    for (const tr of S.trucks) { tr.born = S.t; if (tr.broke > S.t) tr.broke = 0; }
    for (const L of S.links) if (L.veh) { L.veh.born = S.t; if (L.veh.broke > S.t) L.veh.broke = 0; }
    return;
  }
  for (const tr of S.trucks) {
    if (tr.state !== 'move' || tr.broke > S.t) continue;
    const r = breakRate(vehAge(tr));
    if (r && Math.random() < r / DAY) { tr.broke = S.t + BREAK_LEN; S.stats.breakdowns = (S.stats.breakdowns || 0) + 1; HOOK.float(tr.x, tr.y - 12, 'Breakdown!', '#c0392b', 'money'); breakToast(tr.x / TS, tr.y / TS, BY.get(tr.depot), 'truck'); }
  }
  for (const L of S.links) {
    const v = L.veh; if (v.state !== 'go' || v.broke > S.t || !RENEW_LINK[L.type]) continue;
    const r = breakRate(vehAge(v));
    if (r && Math.random() < r / DAY) { v.broke = S.t + BREAK_LEN; S.stats.breakdowns = (S.stats.breakdowns || 0) + 1; const st = linkStops(L)[0]; breakToast(st ? st.x + st.w / 2 : 0, st ? st.y + st.h / 2 : 0, st, (typeof LINK_VEH === 'object' && LINK_VEH[L.type] || 'vehicle').toLowerCase()); }
  }
}
// point 110: a breakdown is an important warning: a toast (logged under Losses, jumps to the spot), at most one every 6 game hours
let breakToastT = -1e9;
function breakToast(x, y, b, what) {
  if (S.t >= breakToastT && S.t - breakToastT < DAY / 4) return;
  breakToastT = S.t; if (HOOK.toastAt) HOOK.toastAt(x, y, b ? b.id : 0); HOOK.sound('hazard');
  HOOK.toast(`🔧 <b>A ${what}${b && typeof bName === 'function' ? ' from ' + bName(b) : ''} broke down.</b> Vehicles older than ${AGE_OLD} days break down now and then: ${what === 'truck' ? 'repair them in the fleet panel (F) or the depot panel' : 'renew them in the station panel'}.`, 'bad');
}
// point 127: a vehicle's health, 1 when new. It falls to 0.5 by the age breakdowns start (none above half),
// then to 0 when breakdowns are at their most often. Shown in the fleet panel with a Repair button (= renew).
const vehHealth = o => { if (S.research.servicing) return 1; const a = vehAge(o), old = breakFrom(); return a < old ? 1 - .5 * a / old : Math.max(0, .5 - .5 * (a - old) / BREAK_SPAN); };
const depotHealth = b => { const t = S.trucks.filter(x => x.depot === b.id); return t.length ? t.reduce((a, x) => a + vehHealth(x), 0) / t.length : 1; };
// repairing pays for the wear only: a worn-out truck costs RENEW_TRUCK, a half-worn one half that, a new one nothing
const renewTruckCost = b => Math.round(RENEW_TRUCK * S.trucks.filter(t => t.depot === b.id).reduce((a, t) => a + 1 - vehHealth(t), 0));
function renewTrucks(b) {
  const c = renewTruckCost(b); if (!b || b.kind !== 'depot' || c <= 0 || S.money < c) return false;
  spend(c); for (const t of S.trucks) if (t.depot === b.id) { t.born = S.t; t.broke = 0; }
  return true;
}
function renewLinkVeh(L) {
  const c = RENEW_LINK[L.type]; if (!L || !c || S.money < c) return false;
  spend(c); L.veh.born = S.t; L.veh.broke = 0; return true;
}
function spoilTick() {
  const cold = !!S.research.coldstore, P = 1 / 25;
  let whSum = 0;
  const hit = (b, o, g, res) => {
    if (!GOODS[g] || !GOODS[g].perish) return;
    if ((o[g] || 0) - (res ? (res[g] || 0) : 0) >= 1 && Math.random() < (isPort(b.kind) ? P * .5 : P)) { add(o, g, -1); spoiled(b, g); }
  };
  for (const b of S.bld) {
    if (b.kind === 'town') continue;
    if (b.kind === 'warehouse') whSum += sum(b.store);
    if (isGather(b.kind) || isMake(b.kind)) {
      const g = KINDS[b.kind].out;
      if (GOODS[g].perish && b.out - (b.resOut[g] || 0) >= 1 && Math.random() < P * .5) { b.out--; spoiled(b, g); }
      for (const g2 in b.inp) hit(b, b.inp, g2);
    } else if (b.kind === 'warehouse') { if (!cold && !iced(b)) for (const g in b.store) hit(b, b.store, g, b.resOut); }
    else if (isPort(b.kind) && !cold) { for (const g in b.sendQ) hit(b, b.sendQ, g); for (const g in b.recv) hit(b, b.recv, g, b.resOut); }
  }
  // perishables on ordinary trucks can spoil on the road (less often than standing around)
  for (const tr of S.trucks) {
    const c = tr.cargo;
    if (!c || !GOODS[c.g].perish || c.n < 1) continue;
    const d = BY.get(tr.depot); if (d && d.reefer) continue;
    if (Math.random() < P * .3) { c.n--; spoiled(null, c.g); } // the job keeps its reservation; unloading releases all of it
  }
  S.stats.whMax = Math.max(S.stats.whMax, whSum);
}
function upkeepPerDay() {
  let u = 0;
  for (const b of S.bld) if (b.kind !== 'town') u += upkeepOf(b.kind) * (1 + .5 * (b.lvl - 1));
  u += S.trucks.length * UPKEEP.truck;
  for (const L of S.links) u += (UPKEEP[L.type] || 0) * (L.stops.length - 1);
  u += (S.belts || []).length * UPKEEP.belt;
  return Math.round(u * curDiff().upkeep * netUpkeepMult()); // bigger networks cost more than linear (point 49)
}
function buildingStatus(b) {
  ensureNets();
  const hasDepot = S.bld.some(o => o.kind === 'depot' && (onNet(b, o.net))); // either entrance (point 116)
  if (isDeco(b.kind)) { const n = S.bld.filter(o => POLLUTERS[o.kind] && Math.hypot(o.x + 1 - b.x - .5, o.y + 1 - b.y - .5) <= PARK_R).length; return { t: 'ok', msg: n ? `Soaks up the smoke of ${n} building${n > 1 ? 's' : ''}` : 'No smoky buildings nearby' }; }
  if (b.kind === 'town') {
    if (!townOpen(b)) return { t: 'lock', msg: `${REGIONS[TOWNS[b.town].reg].name} ${opensTxt(TOWNS[b.town].reg)}` };
    if (b.site) return { t: 'warn', msg: siteName(b) + ': waiting for ' + siteMissing(b).map(g => GOODS[g].name).join(', '), icon: 'want', g: siteMissing(b) };
    const miss = townWants(b).filter(g => !(b.stock[g] > 0) && wantOpen(b, g)); // point 91: locked goods aren't waited for
    return miss.length ? { t: 'warn', msg: 'Waiting for ' + miss.map(g => GOODS[g].name).join(', '), icon: 'want', g: miss } : { t: 'ok', msg: 'Well supplied' };
  }
  if (b.kind === 'survey') return surveyStatus(b);
  if (b.kind === 'roadcrew') return crewStatus(b);
  if (b.kind === 'watch') return watchStatus(b);
  if (b.kind === 'lighthouse') return lighthouseStatus(b);
  if (b.state === 'fire') return { t: 'bad', msg: 'On fire! Work stops until it burns out', icon: 'fire' };
  if (b.kind === 'depot') {
    const mine = S.trucks.filter(t => t.depot === b.id), n = mine.filter(t => t.state !== 'home').length;
    if (b.net < 0) return { t: 'bad', msg: 'Connect the entrance to a road', icon: 'link' };
    { const nb = mine.filter(t => t.broke > S.t).length; if (nb) return { t: 'warn', msg: `${nb > 1 ? nb + ' trucks' : 'A truck'} broke down. Trucks older than ${AGE_OLD} days break down now and then: renew them here.`, icon: 'broke' }; } // point 110
    if (n === mine.length && n > 0) {
      const waiting = S.bld.some(o => onNet(o, b.net) && (isGather(o.kind) || isMake(o.kind)) && o.out >= prodCap(o));
      if (waiting) return { t: 'warn', msg: 'All trucks busy — goods are piling up. Upgrade this depot or build another.', icon: 'busy' };
    }
    return { t: 'ok', msg: n ? `${n} of ${mine.length} trucks out on jobs` : 'All trucks parked' };
  }
  if (isPort(b.kind)) {
    const hz = S.links.find(L => L.id === b.link), he = hz && linkHalted(hz);
    if (he) return { t: 'bad', msg: `${EVENT_INFO[he.type].name}: the line is shut until it passes`, icon: 'snow' };
    if (hz && linkLoadMult(hz, b) < 1) return { t: 'warn', msg: 'Spring tides: loading at half speed' };
    if (!b.link) return { t: 'warn', msg: { rail: 'Not linked — build a rail line', sea: 'No ferry route yet', cable: 'No cable line yet', air: 'No flight route yet' }[KINDS[b.kind].link] || `No ${LINK_NAMES[KINDS[b.kind].link].toLowerCase()} yet`, icon: 'link' };
    if (!hasDepot) return { t: 'bad', msg: 'No truck depot on this road network', icon: 'truck' };
    { const L = S.links.find(l => l.id === b.link); if (L && L.veh.nofuel) return { t: 'bad', msg: 'The train is out of coal and crawls at less than half speed. Bring coal to a station on this line.', icon: 'want', g: ['coal'] }; }
    { const L = S.links.find(l => l.id === b.link); if (L && L.veh.broke > S.t) return { t: 'warn', msg: 'Broken down! Old vehicles break down now and then: renew it here.', icon: 'broke' }; }
    if (b.spoilT && S.t - b.spoilT < 4) return { t: 'warn', msg: 'Goods are spoiling while they wait here', icon: 'spoil' };
    const starve = Object.keys(b.req).filter(g => b.req[g] >= 4 && !(b.sendQ[g] >= 1) && S.t - (b.lastSrv[g] != null ? b.lastSrv[g] : b.born) > DAY * .75);
    if (starve.length) return { t: 'warn', msg: 'The other side is waiting for ' + starve.slice(0, 3).map(g => GOODS[g].name).join(', ') + ' — nothing here to send', icon: 'want', g: starve.slice(0, 3) };
    return { t: 'ok', msg: 'Linked and running' };
  }
  if (hasExit(b) && b.net2 < 0) return { t: 'bad', msg: 'Connect the exit to a road: outputs are collected there', icon: 'link' }; // point 116
  if (hasExit(b) && b.net < 0) return { t: 'bad', msg: 'Connect the entrance to a road: inputs are delivered there', icon: 'link' };
  if (!hasDepot && !beltsOf(b).length) return { t: 'bad', msg: 'No truck depot on this road network', icon: 'truck' };
  if (b.kind === 'warehouse') {
    if (b.spoilT && S.t - b.spoilT < 4) return { t: 'warn', msg: 'Fish/milk spoils in here — research Cold Storage', icon: 'spoil' };
    return { t: 'ok', msg: `${Math.round(sum(b.store))} / ${whCap(b)} stored` };
  }
  if (b.state === 'cavein') return { t: 'bad', msg: 'Cave-in! The crew is digging out — back to work soon', icon: 'cave' };
  if (b.state === 'frozen' && KINDS[b.kind].season) return { t: 'warn', msg: 'Resting until summer: apples grow in summer and autumn', icon: 'snow' };
  if (b.state === 'frozen') return { t: 'warn', msg: 'Frozen for the winter', icon: 'snow' };
  if (b.spoilT && S.t - b.spoilT < 4) return { t: 'warn', msg: 'Spoiling! Get it to a buyer faster', icon: 'spoil' };
  if (b.state === 'full') return { t: 'warn', msg: 'Storage full — nobody needs this yet', icon: 'full' };
  if (isMake(b.kind) && (b.state === 'idle' || !b.state)) { // a workshop built while paused has no state yet: it is waiting, not working
    const K = KINDS[b.kind], miss = Object.keys(K.inp).filter(g => (b.inp[g] || 0) < K.inp[g]);
    if (!miss.length) return { t: 'ok', msg: 'Inputs arrived: starting the next batch' }; // delivered since its last update
    return { t: 'warn', msg: 'Waiting for ' + miss.map(g => GOODS[g].name).join(' & '), icon: 'want', g: miss };
  }
  if (KINDS[b.kind].seasonal && isWinter() && !S.research.greenhouse) return { t: 'ok', msg: 'Working at half speed (winter)' };
  return { t: 'ok', msg: 'Working' };
}

// ---------------- research ----------------
function researchState(r) {
  if (S.research[r.id]) return { st: 'done' };
  if (r.ch > S.chapter && !isFree()) return { st: 'locked', why: 'Chapter ' + r.ch };
  if (r.needs && !S.research[r.needs]) return { st: 'locked', why: 'Needs ' + RBYID[r.needs].name };
  if (r.town) { const t = townById(r.town[0]); if (t.lvl < r.town[1]) return { st: 'locked', why: `${TOWNS[t.town].name} level ${r.town[1]}` }; }
  if (S.money < r.cost) return { st: 'poor' };
  return { st: 'ready' };
}
function doResearch(id) {
  const r = RBYID[id]; if (researchState(r).st !== 'ready') return false;
  spend(r.cost); S.research[id] = 1;
  HOOK.toast(`Research done: <b>${r.name}</b>`, 'big'); HOOK.sound('research');
  return true;
}

// ---------------- events ----------------
const EVENT_INFO = {
  festival: { name: 'Festival', icon: '🎉' },
  storm: { name: 'Storm at sea', icon: '🌧' },
  harvest: { name: 'Bumper harvest', icon: '🌾' },
  cavein: { name: 'Cave-in', icon: '⛏' },
};
// point 128: research that ends a recurring event for good (see RESEARCH in data.js)
const CURE = { cavein: 'shoring', flood: 'levees', rockfall: 'mtndef', avalanche: 'mtndef', blizzard: 'mtndef', wildfire: 'firewatch', storm: 'weather', tides: 'weather' };
const cured = type => !!(CURE[type] && S.research[CURE[type]]);
const eventOn = type => S.events.some(e => e.type === type);
// point 85: how much of a wanted good a town eats per game day right now (same factors as the town update)
const townEatDay = (b, g) => { const T = TOWNS[b.town]; return townCons(b) * DAY * (T.cold && g === 'coal' && isWinter() ? 2.5 * curDiff().coal : 1) * (festival(T.id, g) ? 3 : 1); };
const festival = (tid, g) => S.events.some(e => e.type === 'festival' && e.town === tid && e.g === g);
const eventPrice = (tid, g) => festival(tid, g) ? 1.5 : 1;
const caveIn = b => S.events.some(e => e.type === 'cavein' && e.x === b.x && e.y === b.y);
function eventText(e) {
  if (e.type === 'festival') return `${townName(e.town)} holds a festival: it burns through ${GOODS[e.g].name.toLowerCase()} three times as fast and pays 50% more for it`;
  if (e.type === 'storm') return 'A storm keeps ferries in port, except where a lighthouse guides them';
  if (e.type === 'harvest') return 'Bumper harvest: farms, sheep and vines work 50% faster';
  if (HZ[e.type]) return hazardText(e);
  const b = BY.get(S.occ[idx(e.x, e.y)]);
  return `Cave-in at the ${b ? KINDS[b.kind].name : 'mine'}: no digging for half a day`;
}
function makeEvent(force) {
  const cand = hazardCands();
  const towns = S.bld.filter(b => b.kind === 'town' && townOpen(b) && b.served);
  for (const b of towns) for (const g of townWants(b)) if (S.stats.made[g] > 0) cand.push({ type: 'festival', town: TOWNS[b.town].id, g, len: 1 });
  if (S.links.some(L => L.type === 'sea')) cand.push({ type: 'storm', len: .6 }, { type: 'storm', len: .6 });
  if (!isWinter() && S.bld.some(b => KINDS[b.kind] && KINDS[b.kind].seasonal && b.kind !== 'dairy')) cand.push({ type: 'harvest', len: 1 }, { type: 'harvest', len: 1 });
  for (const b of S.bld) if (['mine', 'colliery', 'quarry', 'claypit', 'saltworks'].includes(b.kind)) cand.push({ type: 'cavein', x: b.x, y: b.y, len: .5 });
  const pick = cand.filter(c => !cured(c.type) && !S.events.some(e => e.type === c.type) && (!force || c.type === force));
  if (!pick.length) return null;
  const e = pick[(Math.random() * pick.length) | 0];
  e.until = S.t + DAY * e.len; delete e.len;
  S.events.push(e); S.stats.events++;
  if (HZ[e.type]) hazardStart(e);
  HOOK.toast(`${EVENT_INFO[e.type].icon} <b>${EVENT_INFO[e.type].name}.</b> ${eventText(e)}.`, e.type === 'cavein' || e.type === 'storm' || HZ[e.type] ? 'bad' : 'big');
  HOOK.sound(e.type === 'cavein' || e.type === 'storm' || HZ[e.type] ? 'hazard' : 'event');
  return e;
}
function eventTick() {
  for (let i = S.events.length - 1; i >= 0; i--) {
    const e = S.events[i];
    if (cured(e.type)) { if (e.type === 'rockfall' && inb(e.i % MW, (e.i / MW) | 0)) { S.road[e.i] = 1; roadsChanged(); } S.events.splice(i, 1); continue; } // point 128
    if (S.t >= e.until) S.events.splice(i, 1);
  }
  if (S.t >= S.nextEvent) { S.nextEvent = S.t + DAY * (2.5 + Math.random() * 2.5) / curDiff().events * (typeof condOn === 'function' && condOn('restless') ? .5 : 1); if (S.bld.some(b => b.kind === 'town' && b.served)) makeEvent(); }
}

// ---------------- reputation ----------------
function repChange(n, why) {
  if (S.over || S.won || !n) return;
  S.rep = clamp(S.rep + n, 0, 100);
  S.log.unshift({ d: S.day, n, why }); if (S.log.length > 8) S.log.length = 8;
  if (Math.abs(n) >= 4) HOOK.toast(`Reputation ${n > 0 ? '+' : '−'}${Math.abs(n)}: ${why}`, n > 0 ? 'goal' : 'bad');
  if (S.rep <= 0) { S.over = 1; HOOK.sound('fail'); HOOK.gameOver(why); }
}
const HIST_MAX = 400;
// goods you hold right now, per good: at producers and workshops, in warehouses and stations, on trucks and line vehicles
function stockNow() {
  const o = {}, put = (g, n) => { if (g && n > 0) add(o, g, n); }, all = m => { for (const g in m || {}) put(g, m[g]); };
  for (const b of S.bld) {
    if (b.kind === 'town') continue;
    const K = KINDS[b.kind]; if (K && K.out && typeof b.out === 'number') put(K.out, b.out);
    all(b.by); all(b.inp); all(b.store); all(b.sendQ); all(b.recv);
  }
  for (const tr of S.trucks) if (tr.cargo) put(tr.cargo.g, tr.cargo.n);
  for (const L of S.links) if (L.veh) all(L.veh.cargo);
  for (const g in o) { o[g] = Math.round(o[g]); if (!o[g]) delete o[g]; }
  return o;
}
// fleet and network size, recorded once a day for the statistics screen
function fleetNow() {
  const f = { tr: S.trucks.length, idle: 0, ln: S.links.length, bld: 0, v: {} };
  for (const tr of S.trucks) { const d = BY.get(tr.depot); if (tr.state === 'home' && d && d.net >= 0) f.idle++; }
  for (const b of S.bld) if (b.kind !== 'town') f.bld++;
  for (const L of S.links) f.v[L.type] = (f.v[L.type] || 0) + 1;
  return f;
}
function dayTick() {
  const u = upkeepPerDay(); S.money -= u; S.spent += u; S.upkeepLast = u;
  const T0 = S.today;
  S.hist.push({ d: S.day - 1, ch: isFree() ? 0 : S.chapter, inc: Math.round(T0.inc), upk: u, del: T0.del, spoil: T0.spoil, rep: Math.round(S.rep), toll: T0.toll || 0, m: Math.round(S.money), g: T0.g || {}, tw: T0.tw || {}, sp: T0.sp || {}, mk: T0.mk || {}, us: T0.us || {}, rv: T0.rv || {}, lo: T0.lo || {}, st: stockNow(), fl: fleetNow(), ...roadDay(T0) });
  if (S.hist.length > HIST_MAX) S.hist.shift();
  roadGoalDay(); // point 73 (roads.js)
  econDay(); // loan interest, market prices (econ.js)
  finDay(u, (S.hist[S.hist.length - 1] || {}).int || 0); creditorsDay(); // quarter report, creditors (finance.js)
  chainsDay(); // ice, waste, imports (chains.js)
  if (typeof fashionDay === 'function') fashionDay(); // point 56 (harder.js)
  S.today = freshToday();
  const bad = [];
  let good = 0, pen = 0;
  for (const b of S.bld) {
    if (b.kind !== 'town' || b.site || !townOpen(b) || !b.served || b.totT < 5) { if (b.kind === 'town') { b.shortT = 0; b.totT = 0; } continue; }
    const f = b.shortT / b.totT, worst = Object.keys(b.shortG).sort((x, y) => b.shortG[y] - b.shortG[x])[0];
    b.shortT = 0; b.totT = 0; b.shortG = {};
    if (typeof townNeglect === 'function') townNeglect(b, f); // point 54 (harder.js)
    if (f > .65) { bad.push(TOWNS[b.town].name + (worst ? ' (' + GOODS[worst].name.toLowerCase() + ')' : '')); pen += f > .9 ? 2 : 1; } else if (f < .3) good++;
  }
  if (bad.length) repChange(-Math.min(curDiff().penCap, pen), `${bad.join(', ')} ran short`);
  else if (good) repChange(1, 'All towns well supplied');
  if (good >= 2) repChange(1, 'Happy towns');
  if (S.money < 0) repChange(-1, 'You are in debt'); // gentle (point 12, cozy): debt costs interest and worries creditors past $12k, not a fast slide
  // point 125: campaign chapters have no time limit (S.deadline is only the Early star's par time); challenges keep theirs
  if (!S.won && S.chal && (S.t - S.chT0) / DAY >= S.deadline) { S.over = 1; HOOK.sound('fail'); HOOK.gameOver('the challenge ran out of time'); }
  if (seasonIdx() === 2 && (S.day - 1) % SEASON_DAYS === SEASON_DAYS - 1) winterWarning();
}
// towns marked `cold` in TOWNS burn extra coal in winter
const coldTowns = () => S.bld.filter(b => b.kind === 'town' && !b.site && TOWNS[b.town].cold && townOpen(b));
// coal a cold town can count on: its own stock plus warehouses and stations on its roads
function frostReserve(f) {
  if (f === undefined) f = coldTowns()[0];
  if (!f || !TOWNS[f.town].cold || !townOpen(f)) return null;
  ensureNets();
  let have = f.stock.coal || 0;
  if (f.net >= 0) for (const b of S.bld) if (b.net === f.net) have += b.kind === 'warehouse' ? (b.store.coal || 0) : isPort(b.kind) ? (b.recv.coal || 0) : 0;
  const need = townCons(f) * 2.5 * DAY * SEASON_DAYS;
  return { have: Math.floor(have), need: Math.round(need), f };
}
function winterWarning() {
  const rs = coldTowns().map(frostReserve).filter(r => r && r.f.served);
  if (!rs.length) { HOOK.toast('❄ <b>Winter starts tomorrow.</b> Farms slow down and trucks crawl.', ''); return; }
  const low = rs.filter(r => r.have < r.need * .6), nm = r => TOWNS[r.f.town].name;
  if (low.length) HOOK.toast(`❄ <b>Winter starts tomorrow.</b> ${low.map(r => `${nm(r)} has only ${r.have} coal in reserve and burns about ${r.need}`).join('; ')} over the winter. Stockpile coal in a warehouse up there!`, 'bad');
  else HOOK.toast(`❄ <b>Winter starts tomorrow.</b> ${rs.map(r => `${nm(r)} has ${r.have} coal in reserve (needs about ${r.need})`).join('; ')}. Looking good.`, 'big');
}
function seasonChange(from, to) {
  if (to === 3) HOOK.toast('<b>Winter is here.</b> Farms, sheep and vines slow down, dairies stop, trucks crawl and cold towns burn extra coal.', 'big');
  if (to === 0) HOOK.toast('<b>Spring!</b> Everything is back to full speed.', '');
  if (from === 3) for (const f of S.bld) {
    if (f.kind !== 'town' || !TOWNS[f.town].cold) continue;
    const nm = TOWNS[f.town].name;
    if (townOpen(f) && f.served && f.wTot > 10) {
      const ok = f.wShort / f.wTot < .35;
      if (ok) { S.stats.wintersOk++; HOOK.toast(`<b>${nm}</b> got through the winter warm and cozy.`, 'goal'); }
      else repChange(-8, `${nm} ran out of coal in winter`);
    }
    f.wShort = 0; f.wTot = 0;
  }
}

// ---------------- contracts ----------------
function contractTick() {
  if (S.t >= S.nextOffer) { S.nextOffer = S.t + DAY * (1.1 + Math.random() * .8); makeOffer(); }
  for (let i = S.offers.length - 1; i >= 0; i--) {
    const o = S.offers[i];
    if (S.t > o.exp) S.offers.splice(i, 1);
    else if (S.rival && o.rivalAt && S.t > o.rivalAt) { S.offers.splice(i, 1); S.rival.won++; HOOK.toast(`${RIVAL} snapped up the ${GOODS[o.g].name.toLowerCase()} contract for ${townName(o.town)}`, ''); HOOK.changed(); }
  }
  for (let i = S.contracts.length - 1; i >= 0; i--) {
    const c = S.contracts[i];
    if (c.got >= c.n) {
      S.contracts.splice(i, 1); earn(c.reward); S.stats.contractsDone++;
      HOOK.toast(`Contract done: <b>${c.n} ${GOODS[c.g].name}</b> for ${townName(c.town)} <span class="rw">+${fmt(c.reward)}</span>`, 'goal'); HOOK.sound('contract');
      repChange(c.relief ? RELIEF_REP : 5, c.relief ? 'Relief delivered' : 'Contract fulfilled');
      if (c.chain) chainDone(c);
    } else if (S.t > c.due) {
      S.contracts.splice(i, 1); S.stats.contractsFailed++; S.chs.failed++;
      HOOK.sound('lost');
      repChange(c.relief ? -RELIEF_FAIL : -7, c.relief ? `Relief for ${townName(c.town)} came too late` : `Contract for ${townName(c.town)} failed`);
    } else if (S.rival && c.rvRate) {
      c.rv = Math.min(c.n, (c.rv || 0) + c.rvRate);
      if (c.rv >= c.n) {
        S.contracts.splice(i, 1); S.rival.won++;
        repChange(-3, `${RIVAL} delivered to ${townName(c.town)} first`);
        HOOK.toast(`${RIVAL} beat you to the ${GOODS[c.g].name.toLowerCase()} contract for ${townName(c.town)}`, 'bad');
      }
    }
  }
}
const townName = id => TOWNS.find(T => T.id === id).name;
const RIVAL = 'Bramble & Sons';
function makeOffer() {
  if (S.over || S.offers.length >= 2 || S.offers.length + S.contracts.length >= 4) return;
  if (Math.random() < .3 && chainOffer()) return; // sometimes the first step of a story (econ.js)
  const cand = [];
  for (const b of S.bld) {
    if (b.kind !== 'town' || !townOpen(b) || !b.served) continue;
    const id = TOWNS[b.town].id;
    for (const g of townWants(b)) {
      if (!(S.stats.made[g] > 0)) continue;
      if (S.contracts.some(c => c.town === id && c.g === g) || S.offers.some(c => c.town === id && c.g === g)) continue;
      cand.push([id, g]);
    }
  }
  if (!cand.length) return;
  const [town, g] = cand[(Math.random() * cand.length) | 0];
  const n = 8 + ((Math.random() * 6) | 0) + S.chapter * 2, days = 4 + ((Math.random() * 3) | 0);
  S.offers.push({ id: S.nextId++, town, g, n, days, reward: r10(PRICE[g] * n * (S.rival ? 1.5 : 1.2) + 100), exp: S.t + DAY * 1.2, rivalAt: S.rival ? S.t + DAY * (.45 + Math.random() * .4) : 0 });
  HOOK.toast(`New contract offer from <b>${townName(town)}</b>: ${n} ${GOODS[g].name}`, '');
  HOOK.changed();
}
function acceptOffer(id) {
  const i = S.offers.findIndex(o => o.id === id); if (i < 0) return false;
  const o = S.offers[i]; S.offers.splice(i, 1);
  S.contracts.push({ id: o.id, town: o.town, g: o.g, n: o.n, got: 0, due: S.t + o.days * DAY, reward: o.reward, days: o.days,
    chain: o.chain || null, rv: 0, rvRate: S.rival && !o.chain ? o.n / (o.days * DAY) / (.75 + Math.random() * .45) : 0 });
  HOOK.sound('place');
  return true;
}
function declineOffer(id) { const i = S.offers.findIndex(o => o.id === id); if (i >= 0) S.offers.splice(i, 1); }

// ---------------- chapters ----------------
const cnt = k => S.bld.filter(b => b.kind === k).length;
const del = g => S.stats.del[g] || 0;
const tl = id => { const t = townById(id); return t ? t.lvl : 0; };
const tg = (t, g) => S.stats.tg[t + ':' + g] || 0;
const tgo = t => S.stats.town[t] || 0;
const made = g => S.stats.made[g] || 0;
const res = id => S.research[id] ? 1 : 0;
// point 48: other regions reached by a link with a stop in region r, and how many transport types reach r
const linkStopsReg = L => L.stops.map(id => BY.get(id)).filter(Boolean).map(b => W.reg[idx(b.x, b.y)]);
const linkedRegions = r => { const o = new Set(); S.links.forEach(L => { const rs = linkStopsReg(L); if (rs.includes(r)) rs.forEach(x => { if (x && x !== r) o.add(x); }); }); return o.size; };
const linkTypesInto = r => new Set(S.links.filter(L => linkStopsReg(L).includes(r)).map(L => L.type)).size;
const linkInto = (type, r) => S.links.some(L => L.type === type && L.stops.some(id => { const b = BY.get(id); return b && W.reg[idx(b.x, b.y)] === r; })) ? 1 : 0;
const CHAPTERS = [
  { name: 'The Valley', days: 30, reg: 1,
    intro: 'Millbrook and Ashford sit in a green river valley, but nobody has hauled anything here for years. Start small: a farm, a bakery and a depot full of trucks. Grow Millbrook to level 3 within 30 days.',
    goals: [
      { t: 'Build a Farm', h: 'Open <b>Gather</b> in the dock and place a farm on a golden wheat field near Millbrook.', p: () => cnt('farm'), n: 1 },
      { t: 'Build a Bakery', h: 'Bakeries turn 2 wheat into bread. It’s under <b>Produce</b>.', p: () => cnt('bakery'), n: 1 },
      { t: 'Build a Truck Depot', h: 'Trucks serve every building on the depot’s road network. Press <b>Q</b> and drag to build roads.', p: () => cnt('depot'), n: 1 },
      { t: 'Deliver 20 bread to Millbrook', h: 'Connect farm, bakery, depot and Millbrook’s street with roads.', p: () => tg('millbrook', 'bread'), n: 20 },
      { t: 'Deliver 15 bricks', h: 'Clay lies on the river banks. A Brick Kiln fires 2 clay into bricks.', p: () => del('bricks'), n: 15, want: ['bricks'] },
      { t: 'Deliver 15 planks', h: 'Forests grow to the north and west. A Sawmill saws 2 logs into planks.', p: () => del('planks'), n: 15, want: ['planks'] },
      { t: 'Supply Ashford with 20 goods', h: 'Ashford lies across the river and is only a town site yet: its planks and bricks count. Bridges span up to 5 tiles.', p: () => tgo('ashford'), n: 20 },
      { t: 'Grow Millbrook to level 3', h: 'Towns grow from steady deliveries. Keep everything they want in stock.', p: () => tl('millbrook') >= 3 ? 1 : 0, n: 1 },
    ] },
  { name: 'Over the Ridge', days: 28, reg: 2,
    intro: 'Beyond the mountain ridge lies Eastmoor: iron, coal and the wool town of Woolhaven. Roads can’t cross the peaks, but rails tunnel straight through. Forge iron and tools for the east.',
    goals: [
      { t: 'Research Railways', h: 'Open <b>Research</b> (U).', p: () => res('rail'), n: 1 },
      { t: 'Run a rail line into Eastmoor', h: 'Build a Train Station on each side of the ridge, then link them from the station’s panel.', p: () => linkInto('rail', 2), n: 1 },
      { t: 'Deliver 25 goods to Woolhaven', h: 'Eastmoor needs its own depot. Trains forward whatever the far side asks for.', p: () => tgo('woolhaven'), n: 25 },
      { t: 'Smelt 20 iron', h: 'Research Metallurgy. Smelters need 2 ore and 1 coal.', p: () => made('iron'), n: 20 },
      { t: 'Deliver 15 tools', h: 'Toolsmiths need iron and planks.', p: () => del('tools'), n: 15, want: ['tools'] },
      { t: 'Grow Woolhaven to level 3', h: 'Keep bread, bricks, planks and tools coming.', p: () => tl('woolhaven') >= 3 ? 1 : 0, n: 1 },
    ] },
  { name: 'The Lakelands', days: 30, reg: 3,
    intro: 'West of the valley, a chain of lakes cuts off the Lakelands and the mill town of Fernwick. No bridge reaches across — but river barges can sail the lakes and rivers. They are slow, cheap to run and carry a lot.',
    goals: [
      { t: 'Research River Barges', h: 'Open <b>Research</b> (U).', p: () => res('barges'), n: 1 },
      { t: 'Run a barge line into the Lakelands', h: 'River Docks go on a river or lake bank. Link two of them from the dock’s panel.', p: () => linkInto('river', 3), n: 1 },
      { t: 'Deliver 25 goods to Fernwick', h: 'The Lakelands need their own depot. Barges forward whatever the far bank asks for.', p: () => tgo('fernwick'), n: 25 },
      { t: 'Deliver 15 pottery to Fernwick', h: 'Potteries turn 2 clay into pots. There’s clay by the lakes.', p: () => tg('fernwick', 'pottery'), n: 15 },
      { t: 'Grow Fernwick to level 3', h: 'Keep bread, planks, fish and pottery coming.', p: () => tl('fernwick') >= 3 ? 1 : 0, n: 1 },
    ] },
  { name: 'The Harbour Coast', days: 30, reg: 4,
    intro: 'South across the strait lies the Harbour Coast and the fishing town of Saltmere. No bridge can span that water — you’ll need harbours and ferries. Sand from the dunes makes glass, but glassworks burn coal from far away.',
    goals: [
      { t: 'Research Shipping', h: 'Open <b>Research</b> (U).', p: () => res('shipping'), n: 1 },
      { t: 'Open a ferry route to the coast', h: 'Harbours go right on the shore. Link two of them from the harbour’s panel.', p: () => linkInto('sea', 4), n: 1 },
      { t: 'Make 20 glass', h: 'Research Glassmaking. Glassworks need 2 sand and 1 coal.', p: () => made('glass'), n: 20 },
      { t: 'Hold 40 goods in warehouses', h: 'Warehouses buffer surplus. Set a good to <b>stockpile</b> in a warehouse’s panel.', p: () => Math.floor(S.stats.whMax), n: 40 },
      { t: 'Deliver 20 fish pies', h: 'Pie kitchens need fish and bread. Fish spoils — keep the trips short.', p: () => del('pie'), n: 20, want: ['pie'] },
      { t: 'Grow Saltmere to level 3', h: 'Saltmere wants bread, fish, bricks and glass.', p: () => tl('saltmere') >= 3 ? 1 : 0, n: 1 },
    ] },
  { name: 'The Frost Uplands', days: 32, reg: 5,
    intro: 'High above the cliffs, Frostholm shivers. Nothing with wheels climbs those cliffs — build cable cars. Up here winter bites hard: keep Frostholm stocked with coal or it will freeze.',
    goals: [
      { t: 'Research Cable Cars', h: 'Open <b>Research</b> (U).', p: () => res('cable'), n: 1 },
      { t: 'Run a cable car up the cliffs', h: 'Place one cable car below the cliffs and one on top, at most 16 tiles apart.', p: () => linkInto('cable', 5), n: 1 },
      { t: 'Deliver 40 coal to Frostholm', h: 'There’s a coal seam in the uplands too.', p: () => tg('frostholm', 'coal'), n: 40 },
      { t: 'Make 20 cheese', h: 'Research Dairy Farming. Milk spoils fast; cheese keeps forever.', p: () => made('cheese'), n: 20 },
      { t: 'Get Frostholm through a winter', h: 'Winter is every 4th season. Stockpile coal in a warehouse beforehand.', p: () => S.stats.wintersOk, n: 1 },
      { t: 'Grow Frostholm to level 3', h: 'Bread and planks have to come up by cable car.', p: () => tl('frostholm') >= 3 ? 1 : 0, n: 1 },
    ] },
  { name: 'The Quarry Hills', days: 32, reg: 6,
    intro: 'Past a second ridge lie the Quarry Hills, rocky badlands around the mason town of Stonebridge. Its builders want bricks, tools and iron by the trainload.',
    goals: [
      { t: 'Run a rail line into the Quarry Hills', h: 'Rails tunnel through the ridge east of Woolhaven.', p: () => linkInto('rail', 6), n: 1 },
      { t: 'Deliver 30 goods to Stonebridge', h: 'The hills need their own depot.', p: () => tgo('stonebridge'), n: 30 },
      { t: 'Deliver 20 tools to Stonebridge', h: 'There’s ore and coal in the hills to smelt iron locally.', p: () => tg('stonebridge', 'tools'), n: 20 },
      { t: 'Deliver 15 iron to Stonebridge', h: 'Smelters need 2 ore and 1 coal.', p: () => tg('stonebridge', 'iron'), n: 15 },
      { t: 'Grow Stonebridge to level 3', h: 'Keep bread, bricks, planks and tools in stock.', p: () => tl('stonebridge') >= 3 ? 1 : 0, n: 1 },
      { t: 'Make 15 lanterns', h: 'A Lampworks needs glass and iron: sand and coal for one, ore and coal for the other. Research Lamp Making.', p: () => made('lanterns'), n: 15 },
    ] },
  { name: 'Bramble Heath', days: 32, reg: 7,
    intro: 'North of the hills, Bramble Heath is meadows and flowers as far as you can see. Honeyford wants cloth and cheese for its summer fair.',
    goals: [
      { t: 'Deliver 30 goods to Honeyford', h: 'A road crosses the little river from the Quarry Hills.', p: () => tgo('honeyford'), n: 30 },
      { t: 'Deliver 20 cloth to Honeyford', h: 'Sheep graze the heath meadows.', p: () => tg('honeyford', 'cloth'), n: 20 },
      { t: 'Deliver 15 cheese to Honeyford', h: 'There’s pasture in the heath for a dairy.', p: () => tg('honeyford', 'cheese'), n: 15 },
      { t: 'Grow Honeyford to level 3', h: 'Keep bread, cloth, planks and cheese in stock.', p: () => tl('honeyford') >= 3 ? 1 : 0, n: 1 },
      { t: 'Deliver 15 furniture to Honeyford', h: 'Honeyford wants furniture from level 3. A Furniture Shop needs planks and cloth from a weaver.', p: () => tg('honeyford', 'furniture'), n: 15 },
    ] },
  { name: 'The Silver Peaks', days: 34, reg: 8,
    intro: 'Across a deep gorge north of the Lakelands, Silverdale clings to the Silver Peaks. The gorge is too wide and windy for cables: only airships cross it. It’s the coldest place in the realm, so keep it in coal through the winter.',
    goals: [
      { t: 'Research Airships', h: 'Open <b>Research</b> (U).', p: () => res('airships'), n: 1 },
      { t: 'Fly an airship over the gorge', h: 'Place an airship mast on each side, at most 40 tiles apart, and link them from the mast’s panel.', p: () => linkInto('airship', 8), n: 1 },
      { t: 'Deliver 40 coal to Silverdale', h: 'There’s a coal seam in the peaks.', p: () => tg('silverdale', 'coal'), n: 40 },
      { t: 'Deliver 40 goods to Silverdale', h: 'Bread and planks have to come over the gorge.', p: () => tgo('silverdale'), n: 40 },
      { t: 'Grow Silverdale to level 3', h: 'Keep coal, bread, planks and tools in stock.', p: () => tl('silverdale') >= 3 ? 1 : 0, n: 1 },
      { t: 'Bind 10 books', h: 'Research Tanning and Bookbinding. A Bookbinder needs paper and leather; dairies give hides for the tannery.', p: () => made('books'), n: 10 },
    ] },
  { name: 'The Archipelago', days: 36, reg: 9,
    intro: 'Out in the southern sea lies the vine island of Vinerest. Ships are slow, planes are fast but pricey. Make the island’s wine famous.',
    goals: [
      { t: 'Research Aviation', h: 'Open <b>Research</b> (U).', p: () => res('aviation'), n: 1 },
      { t: 'Deliver 20 goods to Vinerest', h: 'Ferry or fly goods out to the island.', p: () => tgo('vinerest'), n: 20 },
      { t: 'Make 25 wine', h: 'Research Viticulture. Vineyards grow on Vinerest’s purple slopes.', p: () => made('wine'), n: 25 },
      { t: 'Grow Vinerest to level 3', h: 'Vinerest wants bread, cloth, bricks and furniture.', p: () => tl('vinerest') >= 3 ? 1 : 0, n: 1 },
      { t: 'Reach Vinerest by two kinds of transport', h: 'Link the island by ferry and by air, so one line can’t cut it off.', p: () => linkTypesInto(9), n: 2 },
      { t: 'Make 10 clocks', h: 'Research Clockmaking. A Clockmaker needs iron, glass and tools all at once.', p: () => made('clocks'), n: 10 },
    ] },
  { name: 'The Crown Coast', days: 40, reg: 10,
    intro: 'Far to the south-east, Kingsport, the capital, waits on the Crown Coast. Make it the grandest town on the map, and bring every town in the realm up to level 3.',
    goals: [
      { t: 'Open a route to the Crown Coast', h: 'Ferries or planes: the coast is across the sea.', p: () => Math.max(linkInto('sea', 10), linkInto('air', 10)), n: 1 },
      { t: 'Deliver 60 goods to Kingsport', h: 'The capital wants almost everything.', p: () => tgo('kingsport'), n: 60 },
      { t: 'Grow Kingsport to level 4', h: 'Keep every good it wants in stock.', p: () => tl('kingsport') >= 4 ? 1 : 0, n: 1 },
      { t: 'Every town at level 3', h: `All ${TOWNS.length} towns must reach level 3.`, p: () => S.bld.filter(b => b.kind === 'town' && b.lvl >= 3).length, n: TOWNS.length },
      { t: 'Link the Crown Coast to 3 regions', h: 'Ferry, air and airship routes from Kingsport’s coast to three other regions.', p: () => linkedRegions(10), n: 3 },
      { t: 'Deliver 20 furniture to Kingsport', h: 'The capital wants furniture from level 3.', p: () => tg('kingsport', 'furniture'), n: 20 },
    ] },
];
// point 119: each chapter's new towns start as town sites; the intro says what founding them takes
const foundTxt = T => Object.entries(T.found).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
// and its timer gets FOUND_DAYS more days for the founding (keeps the cozy pace of the chapter)
const FOUND_DAYS = 6;
CHAPTERS.forEach(C => { for (const T of TOWNS) if (T.found && T.reg === C.reg) { C.intro += ` ${T.name} is only a town site so far: deliver ${foundTxt(T)} and settlers found it.`; C.days += C.reg === TOWNS[0].reg ? Math.round(FOUND_DAYS / 2) : FOUND_DAYS; } }); // the first chapter's site (Ashford) is close by: half the extra time
// from chapter 5 on, trains burn coal (point 29)
CHAPTERS.forEach((C, ci) => { if (ci >= 4) C.fuel = 1; });
CHAPTERS.forEach((C, ci) => C.goals.forEach(G => { G.r = 150 + 100 * (ci + 1); }));
// difficulty (point 11): every chapter carries a diff table, filled from its number unless the chapter sets its own values
function defaultDiff(ch, days) {
  const k = ch - 1;
  return { cons: 1 + .06 * k, upkeep: 1 + .03 * k, events: 1 + .06 * k, penCap: 3 + Math.floor(k / 4), coal: 1 + .04 * k,
    early: Math.max(3, Math.round((days || 30) / 6)), goals: 1 + .03 * k };
}
const scaleGoalN = (n, f) => n >= 10 && f > 1 ? Math.round(n * f / 5) * 5 : n;
CHAPTERS.forEach((C, ci) => {
  C.diff = Object.assign(defaultDiff(ci + 1, C.days), C.diff || {});
  // count goals (deliver 20 bread...) grow a little; the number in the title follows
  C.goals.forEach(G => {
    const n2 = scaleGoalN(G.n, C.diff.goals);
    if (n2 === G.n || !new RegExp('\\b' + G.n + '\\b').test(G.t)) return;
    G.t = G.t.replace(new RegExp('\\b' + G.n + '\\b', 'g'), n2); G.n = n2;
  });
});
const FREE_DIFF = defaultDiff(5, 30);
function curDiff() {
  if (typeof S === 'undefined' || !S || isFree()) return FREE_DIFF;
  const C = chapDef();
  if (C && C.diff) return C.diff;
  return C ? (C.diff = defaultDiff(C.chapter || S.chapter || 1, C.days)) : FREE_DIFF;
}
// free play: no chapters, just a realm to finish
const FREE_GOALS = [
  { t: 'Every town grown big', h: 'Level 4 for most towns, level 5 for Kingsport. They can keep growing much higher after that.', p: () => S.bld.filter(b => b.kind === 'town' && !TOWNS[b.town].village && b.lvl >= TOWNS[b.town].wants.length).length, n: TOWNS.length },
  { t: `Build all ${TOWNS.length} landmarks`, h: 'Open a town that reached level 3 and start its landmark.', p: () => S.bld.filter(b => b.kind === 'town' && lmDone(b)).length, n: TOWNS.length },
  { t: 'Fulfil 25 contracts', h: 'Contracts pay well and build reputation.', p: () => S.stats.contractsDone, n: 25 },
  { t: 'Hold the Grand Exhibition', h: 'Deliver 5 of each of 12 different goods to Kingsport.', p: () => S.exhDone ? 1 : 0, n: 1 },
];
FREE_GOALS.forEach(G => { G.r = 2000; });
// the chapter being played, or the challenge scenario (extras.js)
const chapDef = () => S.chal && typeof CHALLENGE_BY !== 'undefined' && CHALLENGE_BY[S.chal] ? CHALLENGE_BY[S.chal] : CHAPTERS[Math.max(1, Math.min(S.chapter, CHAPTERS.length)) - 1]; // tests and old saves can hold a chapter past the last
const curGoals = () => isFree() ? FREE_GOALS : chapDef().goals;
function checkGoals() {
  if (S.over) return;
  if (isFree()) {
    if (S.won) return;
    FREE_GOALS.forEach((G, i) => {
      if (S.cdone[i] || G.p() < G.n) return;
      S.cdone[i] = 1; earn(G.r, 1);
      HOOK.toast(`Goal complete: <b>${G.t}</b> <span class="rw">+${fmt(G.r)}</span>`, 'goal'); HOOK.sound('goal');
    });
    if (FREE_GOALS.every((_, i) => S.cdone[i])) { S.won = 1; HOOK.sound('level'); HOOK.victory(); saveGame(); }
    return;
  }
  if (S.won) return;
  const C = chapDef();
  C.goals.forEach((G, i) => {
    if (S.cdone[i] || G.p() < G.n) return;
    S.cdone[i] = 1; earn(G.r, 1);
    HOOK.toast(`Goal complete: <b>${G.t}</b> <span class="rw">+${fmt(G.r)}</span>`, 'goal'); HOOK.sound('goal');
  });
  if (C.goals.every((_, i) => S.cdone[i])) { if (S.chal) challengeWon(); else completeChapter(); }
}
// three stars per chapter: early (days to spare on the par time, point 125), no failed contracts, little spoilage
const STAR_NAMES = ['Early: finished well within the par time', 'Reliable: no failed contracts', 'Fresh: spoilage under 3% of deliveries'];
const totalDel = () => Object.values(S.stats.del).reduce((a, b) => a + b, 0);
function chapterStars() {
  const spoilt = S.stats.spoiled - S.chs.spoil0, deliv = totalDel() - (S.chs.del0 || 0);
  return [chapterDaysLeft() >= curDiff().early, S.chs.failed === 0, spoilt <= Math.max(20, deliv * .03)].map(x => x ? 1 : 0);
}
function completeChapter() {
  const stars = chapterStars(), nst = stars.reduce((a, b) => a + b, 0);
  const prev = S.stars[S.chapter - 1];
  if (!prev || prev.reduce((a, b) => a + b, 0) <= nst) S.stars[S.chapter - 1] = stars;
  const bonus = 1000 * S.chapter + 500 * nst;
  earn(bonus, 1); S.rep = Math.min(100, S.rep + 15);
  S.chapSum = S.chapSum || [];
  S.chapSum.push({ ch: S.chapter, days: Math.round((S.t - S.chT0) / DAY * 10) / 10, money: Math.round(S.money), stars: stars, del: totalDel() - (S.chs.del0 || 0), rep: Math.round(S.rep), spoil: S.stats.spoiled - (S.chs.spoil0 || 0) });
  if (S.chapter >= CHAPTERS.length) { S.won = 1; HOOK.sound('level'); HOOK.victory(); saveGame(); return; }
  S.chapter++; S.chT0 = S.t; S.deadline = CHAPTERS[S.chapter - 1].days; S.cdone = [];
  if (typeof condRoll === 'function') condRoll(); // point 55 (harder.js)
  S.chs = { spoil0: S.stats.spoiled, del0: totalDel(), failed: 0, missed: 0 };
  roadsChanged();
  HOOK.sound('level'); HOOK.chapter(S.chapter, bonus, stars);
  saveCheckpoint();
}
// after the campaign: keep the same map and carry on without deadlines
function enterFreePlay(rival) {
  S.mode = 'free'; S.won = 0; S.cdone = []; S.deadline = 1e9;
  if (rival && !S.rival) S.rival = { on: 1, won: 0 };
  roadsChanged(); saveGame();
}
const chapterDaysLeft = () => isFree() ? Infinity : S.deadline - (S.t - S.chT0) / DAY;

// ---------------- main tick ----------------
let dispatchT = 0, demandT = 0, goalT = 0, spoilT = 1;
function tick(dt) {
  if (S.over) return;
  S.t += dt;
  ensureNets();
  for (const b of S.bld) updateBuilding(b, dt);
  if (typeof wearTick === 'function') { wearTick(dt); banditTick(dt); } // points 58, 59 (harder.js)
  demandT -= dt; if (demandT <= 0) { demandT = 1; linkDemand(); }
  spoilT -= dt; if (spoilT <= 0) { spoilT = 1; spoilTick(); ageTick(); contractTick(); eventTick(); worldTick(); }
  dispatchT -= dt;
  if (dispatchT <= 0) {
    dispatchT = .35;
    rtTick(); // truck routes take their trucks first (point 117, routes.js)
    for (const b of S.bld) {
      if (b.kind !== 'depot' || b.net < 0) continue;
      for (const tr of S.trucks) {
        if (tr.depot !== b.id || tr.state !== 'home' || tr.route) continue;
        const job = findJob(b.ent, b.net, b);
        if (!job) break;
        tr.tile = b.ent; tr.hd = b.dir;
        if (!startJob(tr, job, b.ent, true)) break;
      }
    }
    for (const tr of S.trucks) {
      if (tr.state !== 'move' || tr.goal !== 'home' || tr.pending || tr.route) continue;
      const k = nextTileIndex(tr); if (k < 1) continue;
      const t0 = tr.path.tiles[k]; const dep = BY.get(tr.depot);
      if (!dep || comp[t0] !== dep.net) continue;
      const job = findJob(t0, comp[t0], dep); if (!job) continue;
      const src = BY.get(job.src);
      if (rerouteTo(tr, src, 'src', -1)) { tr.job = job; reserve(job); }
    }
  }
  owCheck(); congestTick(); juncTick(dt);
  buildTruckGrid();
  for (const tr of S.trucks) updateTruck(tr, dt);
  for (const L of S.links) updateLink(L, dt);
  beltTick(dt); fuelTick(); logisticsTick(dt);
  econTick(dt);
  const d = dayNum(); if (d !== S.day) { S.day = d; dayTick(); }
  const se = seasonIdx(); if (se !== S.season) { const f = S.season; S.season = se; seasonChange(f, se); }
  goalT -= dt; if (goalT <= 0) { goalT = .5; checkGoals(); achTick(); }
  while (S.income.length && S.income[0][0] < S.t - 60) S.income.shift();
}
const incomePerMin = () => S.income.reduce((a, b) => a + b[1], 0) * (S.t < 60 ? 60 / Math.max(10, S.t) : 1);

// ---------------- save / load ----------------
// v4: the 240 x 160 map. Older saves are for a different map and can't be loaded.
const SAVE_V = 4, SAVE_KEY = 'little-haulage-v4', CKPT_KEY = 'little-haulage-v4-ckpt', OLD_SAVE_KEYS = ['little-haulage-v3', 'little-haulage-v3-ckpt'];
// true once per old save: the welcome screen says the map is new, then the old save is dropped
function oldSaveFound() {
  try {
    const had = OLD_SAVE_KEYS.some(k => localStorage.getItem(k) !== null);
    if (had) for (const k of OLD_SAVE_KEYS) localStorage.removeItem(k);
    return had;
  } catch (e) { return false; }
}
const SCALARS = ['g1s', 'money', 't', 'research', 'spent', 'chapter', 'chT0', 'deadline', 'cdone', 'rep', 'contracts', 'offers', 'nextOffer', 'day', 'season', 'over', 'won', 'upkeepLast', 'log', 'evlog', 'ow', 'roadGoal',
  'mode', 'rival', 'events', 'nextEvent', 'stars', 'chs', 'hist', 'today', 'chapSum', 'fuelNote', 'fin', 'debt', 'market', 'chains', 'villages', 'nextSite', 'nextImport', 'chal', 'winter', 'roadCap', 'gid', 'cond', 'condOpts', 'fashSe', 'heavyNote', 'wear', 'wearNote', 'banditNote', 'fast', 'junc', 'roadFree'];
function serialize() {
  const roads = []; for (let i = 0; i < MW * MH; i++) if (S.road[i]) roads.push(i);
  const hw = []; for (let i = 0; i < MW * MH; i++) if (S.road[i] >= 2) hw.push(i);
  const hw4 = []; for (let i = 0; i < MW * MH; i++) if (S.road[i] === 3) hw4.push(i);
  const data = { v: SAVE_V, seed: WSEED, stats: S.stats, roads, rc: roads.map(i => S.rc[i]), rcv: 2, hw, hw4,
    bld: S.bld.map(b => ({ id: b.id, kind: b.kind, x: b.x, y: b.y, dir: b.dir, mir: b.mir || 0, lvl: b.lvl, out: b.out, inp: b.inp, store: b.store, sendQ: b.sendQ, recv: b.recv, stock: b.stock, pts: b.pts, spent: b.spent, made: b.made, town: b.town, prog: b.prog, busy: b.busy, prio: b.prio, mode: b.mode, served: b.served, got: b.got, wShort: b.wShort, wTot: b.wTot, lm: b.lm, skip: b.skip, reefer: b.reefer || 0, express: b.express || null, fuel: b.fuel || 0, from: b.from || null, to: b.to || null, hub: b.hub || 0, num: b.num || 0, ent2: hasExit(b) ? b.ent2 : undefined, tb: b.kind === 'depot' ? S.trucks.filter(t => t.depot === b.id).map(t => Math.round(t.born || 0)) : undefined, ...econSave(b), ...chainsSave(b), ...(typeof harderSave === 'function' ? harderSave(b) : {}) })),
    links: S.links.map(L => ({ type: L.type, a: L.a, b: L.b, stops: L.stops, loop: L.loop ? 1 : 0, cost: L.cost, paid: L.paid || 0, cargo: L.veh.cargo, veh: { s: L.veh.s, end: L.veh.end, at: L.veh.at || 0, tank: L.veh.tank, dest: L.veh.dest || {}, state: L.veh.state, timer: L.veh.timer, born: L.veh.born || 0 } })) };
  for (const k of SCALARS) data[k] = S[k];
  data.routes = (S.routes || []).map(({ _plan, _planT, _planV, ...r }) => r); // point 117
  worldSave(data); beltSave(data); if (typeof lateSave === 'function') lateSave(data);
  return data;
}
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); return true; } catch (e) { return false; } }
function saveCheckpoint() { try { localStorage.setItem(CKPT_KEY, JSON.stringify(serialize())); } catch (e) { /* ignore */ } }
// point 124: a save that can't be loaded is kept here instead of being overwritten by the next autosave
// (Menu -> Open rescued save tries it again after an update). If two saves fail, the longer game is kept.
const RESCUE_KEY = 'little-haulage-rescue';
const rescueGet = () => { try { return localStorage.getItem(RESCUE_KEY); } catch (e) { return null; } };
function rescueKeep(raw) {
  const age = r => { try { return +JSON.parse(r).t || 0; } catch (e) { return -1; } };
  const old = rescueGet();
  try { if (!old || age(raw) >= age(old)) localStorage.setItem(RESCUE_KEY, raw); return true; } catch (e) { return false; }
}
// swaps the rescued save with the current game, so neither is lost; false if it still can't be loaded
function rescueOpen() {
  let data = null; const cur = JSON.stringify(serialize());
  try { data = JSON.parse(rescueGet() || 'null'); } catch (e) { data = null; }
  if (!data || data.v !== SAVE_V) return false;
  if (!deserialize(data)) { deserialize(JSON.parse(cur)); return false; }
  try { localStorage.setItem(RESCUE_KEY, cur); } catch (e) { /* ignore */ }
  saveGame(); saveCheckpoint(); // the old checkpoint belongs to the other game
  return true;
}
function clearSaves() { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(CKPT_KEY); } catch (e) { /* ignore */ } }
function deserialize(data) {
  // point 141: a save made on another map needs that map: keep it as the current save and reload
  if ((data.seed | 0) !== WSEED) {
    if (typeof location === 'undefined') return false;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { return false; }
    location.reload(); return true;
  }
  try {
    newGame(data.mode);
    S.bld.length = 0; BY.clear(); S.occ.fill(0); S.road.fill(0); S.rc.fill(0); entOf.fill(0); S.trucks.length = 0; S.depotN = 0;
    for (const k of SCALARS) if (data[k] !== undefined) S[k] = data[k];
    S.stats = Object.assign(freshStats(), data.stats || {});
    // point 88: chapter 1's "bricks and planks" goal became two goals (index 4 and 5): shift ticks of older saves
    if (!data.g1s && S.chapter === 1 && !S.chal && Array.isArray(S.cdone) && S.cdone.length > 4) { const c = S.cdone; S.cdone = [...c.slice(0, 5), c[4], ...c.slice(5)]; }
    S.g1s = 1;
    if (!S.mode) S.mode = 'campaign';
    if (!S.chs) S.chs = { spoil0: S.stats.spoiled, failed: 0, missed: 0 };
    S.today = Object.assign(freshToday(), S.today || {}); if (!S.chapSum) S.chapSum = [];
    econLoadTowns();
    for (const i of data.roads) S.road[i] = 1;
    if (data.rc) data.roads.forEach((i, k) => { S.rc[i] = data.rc[k] || 0; }); else linkAllAdjacent(); // point 84: old saves keep their connections
    for (const i of data.hw || []) if (S.road[i]) S.road[i] = 2;
    for (const i of data.hw4 || []) if (S.road[i]) S.road[i] = 3;
    const idmap = new Map();
    for (const d of data.bld) {
      const b = addBuilding(d.kind, d.x, d.y, d.dir, true, d.mir);
      idmap.set(d.id, b);
      Object.assign(b, { lvl: d.lvl, out: d.out || 0, inp: d.inp || {}, store: d.store || {}, sendQ: d.sendQ || {}, recv: d.recv || {}, spent: d.spent || 0, made: d.made || 0, prog: d.prog || 0, busy: !!d.busy,
        prio: d.prio || 0, mode: d.mode || {}, served: d.served || 0, got: d.got || {}, wShort: d.wShort || 0, wTot: d.wTot || 0, lm: d.lm || null, skip: d.skip || null, reefer: d.reefer || 0, express: d.express || null, fuel: d.fuel || 0, from: d.from || d.only || null, to: d.to || d.only || null, hub: d.hub || 0 });
      if (d.kind === 'town') {
        const T = TOWNS[d.town]; b.town = d.town; b.pts = d.pts || 0; b.stock = d.stock || {};
        b.plots = [];
        for (let y = T.y - 5; y <= T.y + 7; y++) for (let x = T.x - 5; x <= T.x + 6; x++) {
          if (!inb(x, y)) continue; const i = idx(x, y);
          if (W.town[i] !== d.town || W.ter[i] === WATER || (x >= T.x && x < T.x + 2 && y >= T.y && y < T.y + 2)) continue;
          b.plots.push({ i, x, y, d: Math.hypot(x + .5 - (T.x + 1), y + .5 - (T.y + 1.6)) + hash2(x, y) * 1.4, c: T.pal[(hash2(y, x) * T.pal.length) | 0], s: hash2(x * 3, y * 7) });
        }
        b.plots.sort((a, c) => a.d - c.d);
      }
      if (d.num) b.num = d.num;
      if (d.ent2 >= 0 && !entOf[d.ent2] && !S.occ[d.ent2]) putExit(b, d.ent2); // point 116
      econLoad(b, d); chainsLoad(b, d); if (typeof harderLoad === 'function') harderLoad(b, d);
      if (d.kind === 'depot') while (S.trucks.filter(t => t.depot === b.id).length < LV.trucks[b.lvl - 1]) spawnTruck(b);
      if (d.kind === 'depot' && d.tb) S.trucks.filter(t => t.depot === b.id).forEach((t, k) => { if (d.tb[k] != null) t.born = d.tb[k]; });
    }
    // point 121: older saves don't know which road tiles came free; town streets and entrances did
    if (data.roadFree === undefined) {
      const F = S.roadFree = {}, mark = i => { if (i >= 0 && S.road[i]) F[i] = 1; };
      for (const b of S.bld) { if (b.kind === 'town') for (let x = b.x - 2; x <= b.x + 3; x++) mark(idx(x, b.y + 3)); if (!noEnt(b.kind)) mark(b.ent); if (hasExit(b)) mark(b.ent2); }
    }
    for (const L of data.links) {
      const st = (L.stops || [L.a, L.b]).map(id => idmap.get(id));
      if (st.length < 2 || st.slice(0, 2).some(x => !x)) continue;
      const m = S.money; S.money = 1e12;
      const l = buildLink(L.type, st[0], st[1], planLink(L.type, st[0], st[1]), true);
      if (l) for (let k = 2; k < st.length; k++) if (st[k]) extendLink(l, st[k - 1], st[k], planLeg(L.type, st[k - 1], st[k]), true);
      S.money = m;
      if (l && L.loop) setLoop(l, true, true);
      if (l) {
        const n = l.stops.length;
        l.cost = L.cost; l.paid = L.paid != null ? L.paid : L.cost; l.veh.cargo = L.cargo || {};
        if (L.veh) {
          l.veh.end = L.veh.end ? 1 : 0; l.veh.state = L.veh.state === 'go' ? 'go' : 'wait'; l.veh.timer = L.veh.timer || 1; l.veh.s = clamp(+L.veh.s || 0, 0, l.poly.total); if (L.veh.born != null) l.veh.born = L.veh.born;
          l.veh.at = L.veh.at != null ? clamp(L.veh.at, 0, n - 1) : (l.veh.end ? n - 1 : 0);
          l.veh.dest = L.veh.dest || {}; if (L.veh.tank != null) l.veh.tank = L.veh.tank;
          l.veh.face = l.veh.state === 'go' ? (l.veh.end ? -1 : 1) : undefined;
        }
      }
    }
    S.routes = (data.routes || []).map(r => ({ ...r, log: r.log || [], empty: {}, dep: (idmap.get(r.dep) || {}).id || 0, // point 117: building ids change on load
      stops: (r.stops || []).map(s => s.t === 'b' ? { ...s, ids: s.ids.map(id => idmap.get(id)).filter(Boolean).map(b => b.id) } : s).filter(s => s.t !== 'b' || s.ids.length) }));
    for (const r of S.routes) S.nextId = Math.max(S.nextId, r.id + 1);
    beltLoad(data, idmap); if (typeof lateLoad === 'function') lateLoad(data);
    for (const b of S.bld) if (b.kind === 'town') growHouses(b);
    // offers/contracts keep their saved ids; make sure new ones can't collide with them
    for (const o of [...(S.offers || []), ...(S.contracts || [])]) S.nextId = Math.max(S.nextId, o.id + 1);
    worldLoad(data);
    if (data.rc && !data.rcv) for (const b of S.bld) if (entOf[b.ent]) for (let d = 0; d < 4; d++) { const k = nbTile(b.ent, d); if (k >= 0 && S.road[k]) linkPath([b.ent, k]); } // point 93: saves from point 84 joined entrances to every road next to them
    for (const b of S.bld) for (const e of entsOf(b)) if (entOf[e] && !S.rc[e]) { const nb = []; for (let d = 0; d < 4; d++) { const k = nbTile(e, d); if (k >= 0 && S.road[k] && !S.occ[k] && !entOf[k]) nb.push(k); } if (nb.length === 1) linkPath([e, nb[0]]); } // bug 2026-12-15: buildings left unjoined by a road dragged beside them join it on load
    roadsChanged();
    return true;
  } catch (e) { console.warn('load failed', e); newGame(); return false; }
}
let loadFailed = false; // this start found a save it couldn't load
function loadGame() {
  let data = null, raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); data = JSON.parse(raw || 'null'); } catch (e) { data = null; }
  if (data && data.v === SAVE_V && deserialize(data)) return true;
  if (raw) { rescueKeep(raw); loadFailed = true; }
  return false;
}
function retryChapter() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(CKPT_KEY) || 'null'); } catch (e) { data = null; }
  const cur = JSON.stringify(serialize());
  if (!data || data.v !== SAVE_V) { rescueKeep(cur); newGame(); return 1; }
  if (!deserialize(data)) { rescueKeep(cur); return S.chapter; }
  S.rep = Math.max(S.rep, 40); S.over = 0;
  return S.chapter;
}
