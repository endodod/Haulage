// Point 71: multi-lane roads and fast lanes.
// Road tiles: S.road = 1 road, 2 highway (two lanes), 3 four-lane road. S.fast = {tile: 1} marks express highway tiles.
// - On a road, every truck on the 3 x 3 tiles around counts for congestion (network.js).
// - On a highway only trucks going the same way count: oncoming traffic has its own lane.
// - A four-lane road takes twice as many trucks going the same way before they slow down.
// - A fast lane (on a highway or four-lane road): trucks carrying their depot's express good or a perishable
//   good drive +30% there and skip congestion; everyone else uses the normal lanes.
const LANE4_TILE = 60, FAST_TILE = 15, FAST_MULT = 1.3, LANE4_FREE_MULT = 2;
let congestD = null, congestDList = [];
const isHw = i => S.road[i] >= 2;
// heading as a DIRS index (0 S, 1 W, 2 N, 3 E)
const headDir = a => [3, 0, 1, 2][((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4];
// per-direction counts, filled next to congestTick
function laneTick() {
  if (!congestD) congestD = new Uint8Array(MW * MH * 4);
  for (const k of congestDList) congestD[k] = 0;
  congestDList.length = 0;
  for (const tr of S.trucks) {
    if (tr.state !== 'move') continue;
    const i = truckTile(tr); if (i < 0 || !isHw(i)) continue;
    const k = i * 4 + headDir(tr.ang);
    if (!congestD[k]) congestDList.push(k);
    if (congestD[k] < 255) congestD[k]++;
  }
}
const fastOn = i => !!(S.fast && S.fast[i]) && isHw(i);
// a truck that may use the fast lane: express good of its depot, or anything that spoils
function fastCargo(tr) {
  if (!tr.cargo) return false;
  const g = tr.cargo.g, dep = BY.get(tr.depot);
  return (dep && dep.express === g) || !!(GOODS[g] && GOODS[g].perish);
}
// congestion on a highway or four-lane tile: same-direction trucks only
function laneCongest(tr, i) {
  if (fastOn(i) && fastCargo(tr)) return 1;
  if (!congestD) return 1;
  const x = i % MW, y = (i / MW) | 0, d = headDir(tr.ang); let n = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy)) n += congestD[(i + dx + dy * MW) * 4 + d];
  if (typeof rushAt === 'function') n += rushAt(i); // point 80
  let free = CONGEST_FREE - (typeof condOn === 'function' && condOn('roads') ? 1 : 0);
  if (S.road[i] === 3) free *= LANE4_FREE_MULT;
  return n <= free ? 1 : Math.max(CONGEST_MIN, 1 - CONGEST_STEP * (n - free));
}
function laneMult(tr) {
  const i = truckTile(tr);
  return i >= 0 && fastOn(i) && fastCargo(tr) ? FAST_MULT : 1;
}
// plans: a four-lane upgrade (like planHighway) and express marking
function planLanes(s, g, kind) {
  const p = planRoad(s, g); p.hw = true; p.kind = kind;
  if (kind === 'lane4' && !S.research.lanes4) { p.ok = false; p.reason = 'Needs research: Four-lane Roads'; return p; }
  if (kind === 'fast' && !S.research.highways) { p.ok = false; p.reason = 'Needs research: Highways'; return p; }
  if (!p.tiles.length || (p.reason && p.reason !== 'Not enough money')) return p;
  if (typeof streetBlocks === 'function' && streetBlocks(p)) { p.ok = false; p.reason = STREET_WHY; return p; } // point 78
  if (kind === 'lane4') {
    const up = p.tiles.filter(i => S.road[i] !== 3 && !entOf[i]);
    p.cost += up.reduce((c, i) => c + (S.road[i] === 2 ? LANE4_TILE : LANE4_TILE + HW_TILE), 0); p.up = up.length;
  } else {
    // express: every tile becomes at least a highway; marking costs FAST_TILE a tile (unmarking is free)
    const mark = p.tiles.filter(i => !entOf[i]), allOn = mark.length && mark.every(i => S.fast && S.fast[i]);
    p.unmark = allOn;
    if (!allOn) p.cost += mark.reduce((c, i) => c + (S.fast && S.fast[i] ? 0 : FAST_TILE) + (isHw(i) ? 0 : HW_TILE), 0);
    p.up = mark.length;
  }
  p.ok = p.cost <= S.money; p.reason = p.ok ? '' : 'Not enough money';
  return p;
}
function buildLanes(plan) {
  if (!plan || !plan.ok) return false;
  let n = 0;
  if (!S.fast) S.fast = {};
  for (const i of plan.tiles) {
    if (entOf[i]) { if (!S.road[i]) S.road[i] = 1; continue; }
    if (!S.road[i]) { S.road[i] = 1; if (S.roadFree) delete S.roadFree[i]; }
    if (plan.kind === 'lane4') { if (S.road[i] !== 3) { S.road[i] = 3; n++; } }
    else if (plan.unmark) { if (S.fast[i]) { delete S.fast[i]; n++; } }
    else { if (!isHw(i)) S.road[i] = 2; if (!S.fast[i]) { S.fast[i] = 1; n++; } }
  }
  const nl = linkPath(plan.tiles) + entJoinRoad(plan.tiles); // unjoined entrances beside the new road join it (as buildRoad)
  if (!n && !nl) return false;
  spend(plan.cost);
  roadsChanged(); HOOK.sound('road');
  checkTrucksAfterRoadChange();
  return true;
}
// fast-lane marks on roads that were removed or downgraded go away
function laneClean() {
  if (!S.fast) return;
  for (const k in S.fast) if (!isHw(+k)) delete S.fast[k];
}
const laneName = i => S.road[i] === 3 ? '4-lane road' : S.road[i] === 2 ? (fastOn(i) ? 'Highway with fast lane' : 'Highway') : 'Road';

