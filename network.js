'use strict';
// ======================= transport network extras =======================
// 7. Conveyor belts: a short building-to-building link with no vehicle.
// 28. Road congestion and highways.
// 9. Pipelines: a link type ('pipe') between two Pipeline Pumps with no vehicle.
// 29. Train fuel: from chapter 5 trains burn coal.
// sim.js calls into this file through a few small hooks (look for "belt" there).

// ---------------- 7. conveyor belts ----------------
const BELT_MAX = 6;           // tiles
const BELT_TIME = 2.5;        // seconds per good at level 1 (24 goods a day)
// a belt keeps up with the building feeding it: 24 / 36 / 48 goods a day for a level 1 / 2 / 3 source (point 12)
const beltTime = A => BELT_TIME / (A && A.lvl ? LV.speed[A.lvl - 1] || 1 : 1);
const BELT_COST = 80, BELT_TILE = 25;
const BELT_OCC = -2;          // S.occ value of a belt tile
const beltSrcOk = b => b && (isGather(b.kind) || isMake(b.kind) || b.kind === 'warehouse');
const beltDstOk = b => b && (isMake(b.kind) || b.kind === 'warehouse' || (b.kind === 'town' && !b.site) || (isPort(b.kind) && !!b.link));
const beltsOf = b => (S.belts || []).filter(l => l.a === b.id || l.b === b.id);
const beltAt = i => (S.belts || []).find(l => l.tiles.includes(i));
const beltFree = i => {
  const t = W.ter[i];
  return t !== WATER && t !== MTN && t !== CLIFF && tileOpen(i) && !S.occ[i] && !S.road[i] && !S.rail[i];
};
// tiles right next to a building (not its entrance)
function beltEdge(b) {
  const out = [];
  for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) {
    const inX = x >= b.x && x < b.x + b.w, inY = y >= b.y && y < b.y + b.h;
    if (inX === inY || !inb(x, y)) continue; // inside, or a corner
    const i = idx(x, y); if (i !== b.ent) out.push(i);
  }
  return out;
}
function beltLine(x0, y0, x1, y1) {
  const out = [], dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
  let x = x0, y = y0; out.push(idx(x, y));
  while (x !== x1 || y !== y1) { if (x !== x1) x += dx; else y += dy; out.push(idx(x, y)); }
  return out;
}
// straight or L-shaped, at most BELT_MAX tiles, on free ground
function planBelt(a, b) {
  const no = reason => ({ ok: false, reason, cost: 0, tiles: [] });
  if (!S.research.conveyors) return no('Needs research: Conveyor Belts');
  if (!beltSrcOk(a)) return no('Belts start at a producer or a warehouse');
  if (!b || a === b) return no('Click the building the belt should feed');
  if (!beltDstOk(b)) return no(b.kind === 'town' && b.site ? 'Village sites take trucks only' : isPort(b.kind) ? 'Link this station first' : 'Belts feed workshops, warehouses, towns and stations');
  if (S.belts.some(l => l.a === a.id && l.b === b.id)) return no('These two are already joined by a belt');
  const E = beltEdge(b);
  let best = null;
  for (const s of beltEdge(a)) {
    const sx = s % MW, sy = (s / MW) | 0;
    for (const e of E) {
      const ex = e % MW, ey = (e / MW) | 0;
      if (Math.abs(sx - ex) + Math.abs(sy - ey) + 1 > BELT_MAX) continue;
      const opts = sx === ex || sy === ey ? [beltLine(sx, sy, ex, ey)]
        : [beltLine(sx, sy, ex, sy).concat(beltLine(ex, sy, ex, ey).slice(1)), beltLine(sx, sy, sx, ey).concat(beltLine(sx, ey, ex, ey).slice(1))];
      for (const t of opts) {
        if (best && t.length >= best.length) continue;
        if (t.every(beltFree)) best = t;
      }
    }
  }
  if (!best) return no(`No free straight or L-shaped path of up to ${BELT_MAX} tiles`);
  const cost = BELT_COST + BELT_TILE * best.length;
  if (S.money < cost) return { ok: false, reason: 'Not enough money', cost, tiles: best };
  return { ok: true, reason: '', cost, tiles: best };
}
function buildBelt(a, b, plan, free) {
  if (!plan || !plan.ok) return null;
  if (!free) spend(plan.cost);
  const l = { id: S.nextId++, a: a.id, b: b.id, tiles: plan.tiles.slice(), cost: plan.cost, paid: free ? 0 : plan.cost, prog: 0, moved: -99, g: null };
  for (const i of l.tiles) S.occ[i] = BELT_OCC;
  S.belts.push(l);
  if (!free) HOOK.sound('road');
  return l;
}
function removeBelt(l, refund) {
  if (!l) return 0;
  for (const i of l.tiles) if (S.occ[i] === BELT_OCC) S.occ[i] = 0;
  S.belts.splice(S.belts.indexOf(l), 1);
  const r = refund ? refundOf(l.paid) : 0;
  S.money += r;
  return r;
}
// what the source can put on the belt right now
function beltGood(l, A, B) {
  const takes = g => needs(B).some(k => (k.g === g || (k.g === '*' && B.mode[g] !== 0 && A.kind !== 'warehouse')) && k.n >= 1);
  if (isGather(A.kind) || isMake(A.kind)) {
    const g = KINDS[A.kind].out;
    return A.out - (A.resOut[g] || 0) >= 1 && takes(g) ? g : null;
  }
  for (const g in A.store) if (A.store[g] - (A.resOut[g] || 0) >= 1 && takes(g)) return g;
  return null;
}
function beltTick(dt) {
  if (!S.belts) S.belts = [];
  for (const l of S.belts) {
    const A = BY.get(l.a), B = BY.get(l.b); if (!A || !B) continue;
    l.prog = Math.min(1, l.prog + dt / beltTime(A));
    if (l.prog < 1) continue;
    const g = beltGood(l, A, B);
    if (!g) continue;
    l.prog = 0; l.g = g; l.moved = S.t;
    if (A.kind === 'warehouse') add(A.store, g, -1); else A.out--;
    deliver(B, g, 1, null);
  }
}
const beltRunning = l => S.t - l.moved < beltTime(BY.get(l.a)) * 1.5;
function beltSave(data) { data.belts = (S.belts || []).map(l => ({ a: l.a, b: l.b, tiles: l.tiles, cost: l.cost, paid: l.paid || 0 })); }
function beltLoad(data, idmap) {
  S.belts = [];
  for (const d of data.belts || []) {
    const a = idmap.get(d.a), b = idmap.get(d.b); if (!a || !b) continue;
    const l = buildBelt(a, b, { ok: true, tiles: d.tiles, cost: d.cost || 0 }, true);
    if (l) l.paid = d.paid != null ? d.paid : d.cost || 0; // point 121: older saves paid the full cost
  }
}

// ---------------- 28. road congestion and highways ----------------
// Trucks slow down on a road tile shared with many other trucks; highway tiles (S.road = 2) never jam.
// point 12: trucks on one tile almost never overlapped in real play (a busy 42-truck valley: 0% slowed),
// so congestion now counts moving trucks on the 3 x 3 tiles around a truck: more than 3 slows them 10% each
const CONGEST_FREE = 4, CONGEST_STEP = .06, CONGEST_MIN = .6, HW_TILE = 25;
let congest = null, congestList = [];
const truckTile = tr => { const x = Math.floor(tr.x / TS), y = Math.floor(tr.y / TS); return inb(x, y) ? idx(x, y) : -1; };
function congestTick() {
  if (!congest) congest = new Uint8Array(MW * MH);
  for (const i of congestList) congest[i] = 0;
  congestList.length = 0;
  for (const tr of S.trucks) {
    if (tr.state !== 'move') continue;
    const i = truckTile(tr); if (i < 0) continue;
    if (!congest[i]) congestList.push(i);
    if (congest[i] < 255) congest[i]++;
    TRAFFIC.set(i, (TRAFFIC.get(i) || 0) + 1);
  }
  if (typeof laneTick === 'function') laneTick();
  // traffic heat for the map view (45.F3): fades slowly, so it shows the busy roads of the last minutes
  if (++trafficN % 30 === 0) for (const [i, v] of TRAFFIC) { const n = v * .97; if (n < .5) TRAFFIC.delete(i); else TRAFFIC.set(i, n); }
}
const TRAFFIC = new Map(); let trafficN = 0;
const congestAt = i => congest && i >= 0 ? congest[i] : 0;
function congestMult(tr) {
  const i = truckTile(tr); if (i < 0 || entOf[i]) return 1;
  if (S.road[i] >= 2) return typeof laneCongest === 'function' ? laneCongest(tr, i) : 1; // point 71 (lanes.js)
  const x = i % MW, y = (i / MW) | 0; let n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy)) n += congestAt(i + dx + dy * MW);
  if (owArr().a[i]) n = Math.ceil(n / 2); // one-way roads have no oncoming traffic (point 72)
  if (typeof rushAt === 'function') n += rushAt(i); // point 80: rush hour near towns
  const free = CONGEST_FREE - (typeof condOn === 'function' && condOn('roads') ? 1 : 0); // point 55: Busy roads
  return n <= free ? 1 : Math.max(CONGEST_MIN, 1 - CONGEST_STEP * (n - free));
}
// a highway plan: the road plan plus the upgrade of every tile that isn't a highway yet
function planHighway(s, g) {
  const p = planRoad(s, g); p.hw = true;
  if (!S.research.highways) { p.ok = false; p.reason = 'Needs research: Highways'; return p; }
  if (!p.tiles.length || (p.reason && p.reason !== 'Not enough money')) return p;
  if (typeof streetBlocks === 'function' && streetBlocks(p)) { p.ok = false; p.reason = STREET_WHY; return p; } // point 78
  const up = p.tiles.filter(i => S.road[i] < 2 && !entOf[i]).length;
  p.cost += up * HW_TILE; p.up = up;
  p.ok = p.cost <= S.money; p.reason = p.ok ? '' : 'Not enough money';
  return p;
}
function buildHighway(plan) {
  if (!plan || !plan.ok) return false;
  let n = 0;
  for (const i of plan.tiles) { if (entOf[i]) { if (!S.road[i]) S.road[i] = 1; continue; } if (!S.road[i] && S.roadFree) delete S.roadFree[i]; if (S.road[i] < 2) { S.road[i] = 2; n++; } }
  const nl = linkPath(plan.tiles) + entJoinRoad(plan.tiles); // unjoined entrances beside the new road join it (as buildRoad)
  if (!n && !nl) return false;
  spend(plan.cost);
  roadsChanged(); HOOK.sound('road');
  checkTrucksAfterRoadChange();
  return true;
}

// ---------------- 9. pipelines ----------------
// Laid like rails (same route finder, but underground: they don't block anything), liquids only.
// Goods flow from each pump's send queue to the other pump continuously, both ways at once.
const PIPE_TIME = 1.5;        // seconds per unit, each direction (40 a day)
const isLiquid = g => !!(GOODS[g] && GOODS[g].liquid);
const liquids = () => Object.keys(GOODS).filter(isLiquid);
function planPipe(a, b) {
  const p = planRail(a, b);
  if (!p.ok) return Object.assign(p, { reason: 'No route — pipes can’t cross cliffs or open sea' });
  p.cost = r10(p.cost * .7);
  return p;
}
// Point 77: a pipeline can have more than two pumps (Multi-stop Lines). Each pump pushes its queued
// liquid at the line's rate to the pump whose side needs it most (with two pumps: to the other one).
function pipeFlow(L, dt) {
  const v = L.veh, P = L.stops.map(id => BY.get(id)); if (P.some(x => !x)) return;
  const n = P.length, rate = LV.vcap[Math.min(...P.map(x => x.lvl)) - 1] / PIPE_TIME;
  if (!v.pf || v.pf.length !== n) v.pf = P.map(() => 0);
  if (!v.flow) v.flow = {};
  P.forEach((X, k) => {
    let g = null; for (const x in X.sendQ) if (X.sendQ[x] >= 1 && isLiquid(x)) { g = x; break; }
    if (!g) { v.pf[k] = 0; return; }
    let to = -1, best = 0;
    for (let j = 0; j < n; j++) { if (j === k || P[j].net === X.net && X.net >= 0) continue; const nd = (L.need && L.need[j] && L.need[j][g]) || 0; if (nd > best) { best = nd; to = j; } }
    if (to < 0) to = n === 2 ? 1 - k : k < n - 1 ? n - 1 : 0; // nobody asks any more: on to the far end
    const Y = P[to];
    v.pf[k] += dt * rate;
    while (v.pf[k] >= 1 && X.sendQ[g] >= 1) { v.pf[k]--; add(X.sendQ, g, -1); add(Y.recv, g, 1); v.flow[k] = { g, t: S.t, to }; }
  });
  v.state = Object.values(v.flow).some(f => f && S.t - f.t < 3) ? 'go' : 'wait';
}

// ---------------- 29. train fuel ----------------
// From chapter 5 (CHAPTERS[].fuel) and in free play, each train trip burns 1 coal. Trains carry a small
// tender (TANK trips) and fill it at any stop that has coal; rail stations ask trucks for coal.
// A train with an empty tender does not stall (that deadlocked lines with no coal nearby); it burns
// wood and crawls at NOFUEL_SPEED until it finds coal again.
const FUEL_CAP = 8, TANK = 4, NOFUEL_SPEED = 0.4;
const fuelOn = () => isFree() || !!(CHAPTERS[S.chapter - 1] && CHAPTERS[S.chapter - 1].fuel);
const burnsFuel = b => b && b.link && KINDS[b.kind].link === 'rail' && fuelOn();
const fuelNeed = b => burnsFuel(b) ? Math.max(0, FUEL_CAP - (b.fuel || 0)) : 0;
// coal delivered to a station tops up its fuel first; returns how much was used
function fuelTake(b, n) { const f = Math.min(n, fuelNeed(b)); if (f > 0) b.fuel = (b.fuel || 0) + f; return f; }
const trainTank = v => v.tank == null ? TANK : v.tank;
function trainFuelOk(L, here) {
  const v = L.veh;
  if (L.type !== 'rail' || !fuelOn()) { v.nofuel = 0; return true; }
  const t = trainTank(v), f = Math.min(TANK - t, Math.floor(here.fuel || 0));
  if (f > 0) { here.fuel -= f; v.tank = t + f; }
  v.nofuel = trainTank(v) < 1 ? 1 : 0;
  return true;
}
function burnFuel(L) { if (L.type === 'rail' && fuelOn()) L.veh.tank = Math.max(0, trainTank(L.veh) - 1 - (typeof condOn === 'function' && condOn('fuel') && Math.random() < .5 ? 1 : 0)); }
function fuelTick() {
  if (!fuelOn() || S.fuelNote) return;
  S.fuelNote = 1;
  if (S.links.some(L => L.type === 'rail') && !tipsOn()) HOOK.toast('🚂 <b>Trains now burn coal.</b> Each trip takes 1 coal; trains fill up at stations that have some. Trucks bring coal to your stations. Without coal, trains crawl along at less than half speed.', 'big');
}
