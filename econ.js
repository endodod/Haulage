'use strict';
// ======================= economy & towns =======================
// Saturation and dynamic prices, the Kingsport export market, loans, chained town requests,
// town happiness, pollution and parks, workers, and founding villages.
// sim.js calls into this file through a few small hooks (look for "econ" there).

// ---------------- 14. saturation: flooding a town with one good lowers its price ----------------
const SAT_FLOOR = .4;         // a flooded good still sells for 40% of its price
const SAT_DECAY = .2;         // saturation drops by .2 a day (from full to nothing in 3 days)
const satStep = b => b.kind === 'town' ? 1 / (townCap(b) * 4) : 1 / 64; // per unit delivered
const satOf = (b, g) => (b.sat && b.sat[g]) || 0;
const satFactor = (b, g) => Math.max(SAT_FLOOR, 1 - satOf(b, g));
function addSat(b, g, n) { if (!b.sat) b.sat = {}; b.sat[g] = Math.min(1 - SAT_FLOOR, satOf(b, g) + n * satStep(b)); }
function satTick(dt) {
  const d = SAT_DECAY * dt / DAY;
  for (const b of S.bld) {
    if (!b.sat) continue;
    for (const g in b.sat) { b.sat[g] -= d; if (b.sat[g] <= 0) delete b.sat[g]; }
  }
}

// ---------------- 22. happiness: variety of supplied wants ----------------
// share of a town's wants that are in stock right now (0..1)
function happiness(b) {
  const w = townWantsOpen(b); // point 91: goods you can't make yet don't count
  if (!w.length) return 0;
  return w.filter(g => b.stock[g] > 0).length / w.length;
}
const happyMult = b => .7 + .5 * happiness(b);          // one good alone: ~0.7–0.95, everything: 1.2
const happyFace = h => h >= .8 ? '😀' : h >= .5 ? '🙂' : h >= .25 ? '😐' : '☹️';

// ---------------- 24. pollution and parks ----------------
const POLLUTERS = { smelter: 1, kiln: 1, glassworks: 1, colliery: 1 };
const POLL_R = 12, PARK_R = 5, POLL_HIT = .15;
KINDS.park = { name: 'Tree Belt', cat: 'logi', w: 1, h: 1, cost: 80, deco: 1, roof: '#5f9e4f', desc: `A strip of trees. Smelters, kilns, glassworks and coal mines within ${PARK_R} tiles stop polluting nearby towns.` };
const ctrT = b => [b.x + b.w / 2, b.y + b.h / 2];
const isDeco = k => !!(KINDS[k] && KINDS[k].deco);
let pollCache = { v: -1, m: new Map(), pol: [] };
// polluting buildings that no tree belt covers (rebuilt when buildings change)
function freePolluters() {
  if (pollCache.v !== bldVersion) {
    const parks = S.bld.filter(b => b.kind === 'park').map(ctrT), pol = [];
    for (const b of S.bld) if (POLLUTERS[b.kind]) { const [x, y] = ctrT(b); if (!parks.some(([px, py]) => Math.hypot(px - x, py - y) <= PARK_R)) pol.push(b); }
    pollCache = { v: bldVersion, m: new Map(), pol };
  }
  return pollCache.pol;
}
// polluters near a town that no tree belt covers
function pollutersNear(t) {
  freePolluters();
  let l = pollCache.m.get(t.id);
  if (!l) { const [tx, ty] = ctrT(t); l = pollCache.pol.filter(b => { const [x, y] = ctrT(b); return Math.hypot(x - tx, y - ty) <= POLL_R; }); pollCache.m.set(t.id, l); }
  return l;
}
const pollMult = t => Math.max(.5, 1 - POLL_HIT * pollutersNear(t).length);
// everything that speeds up or slows down a town's growth
const townGrowth = b => happyMult(b) * pollMult(b);
// overlay while placing a polluter or a tree belt
function drawPollution(g) {
  const k = UIS.kind;
  if (!POLLUTERS[k] && k !== 'park') return;
  freePolluters();
  const covered = S.bld.filter(b => POLLUTERS[b.kind] && !pollCache.pol.includes(b));
  g.save(); g.setLineDash([6, 6]); g.lineWidth = 2;
  for (const b of pollCache.pol) { const [x, y] = ctrT(b); g.fillStyle = 'rgba(120,90,70,.13)'; g.strokeStyle = 'rgba(150,80,60,.7)'; g.beginPath(); g.arc(x * TS, y * TS, POLL_R * TS, 0, 7); g.fill(); g.stroke(); }
  for (const b of covered) { const [x, y] = ctrT(b); g.strokeStyle = 'rgba(90,150,80,.6)'; g.beginPath(); g.arc(x * TS, y * TS, POLL_R * TS, 0, 7); g.stroke(); }
  for (const b of S.bld) if (b.kind === 'park') { const [x, y] = ctrT(b); g.fillStyle = 'rgba(110,190,100,.16)'; g.strokeStyle = 'rgba(80,160,70,.8)'; g.beginPath(); g.arc(x * TS, y * TS, PARK_R * TS, 0, 7); g.fill(); g.stroke(); }
  if (UIS.hover) { const r = k === 'park' ? PARK_R : POLL_R; g.strokeStyle = k === 'park' ? 'rgba(80,160,70,.9)' : 'rgba(170,80,60,.9)'; g.beginPath(); g.arc((UIS.hover[0] + .5) * TS + (k === 'park' ? 0 : TS / 2), (UIS.hover[1] + .5) * TS + (k === 'park' ? 0 : TS / 2), r * TS, 0, 7); g.stroke(); }
  g.restore();
}
function drawParkTile(g, x0, y0, t) {
  const tree = (x, y, r, c) => { circ(g, x + 1, y + 2, r, 'rgba(40,60,30,.18)'); circ(g, x, y, r, c); circ(g, x - r * .3, y - r * .3, r * .45, 'rgba(255,255,255,.18)'); };
  tree(x0 + 10, y0 + 12, 7, '#5f9e4f'); tree(x0 + 22, y0 + 10, 6, '#4e8c45'); tree(x0 + 16, y0 + 22, 7.5, '#6aab57');
}

// ---------------- 23. workers ----------------
const WORK_R = 40;
const workersOf = t => b0(t) ? 0 : 6 + 6 * t.lvl;   // a town's workforce
const b0 = t => !!t.site || !townOpen(t); // a town site (camp) gives no workers until it is founded (point 120)
const jobsOf = b => (isGather(b.kind) ? 2 : 3) + (b.lvl - 1) + (typeof condOn === 'function' && condOn('labour') ? 1 : 0);
const needsStaff = b => isGather(b.kind) || isMake(b.kind);
let staffT = 0;
// hand out workers: buildings nearest a town are staffed first
function assignWorkers() {
  const towns = S.bld.filter(t => t.kind === 'town');
  const left = new Map(towns.map(t => [t.id, workersOf(t)]));
  for (const t of towns) t.employed = 0;
  const jobs = [];
  for (const b of S.bld) {
    if (!needsStaff(b)) continue;
    const [x, y] = ctrT(b), near = [];
    for (const t of towns) { if (b0(t)) continue; const [tx, ty] = ctrT(t), d = Math.hypot(tx - x, ty - y); if (d <= WORK_R) near.push([d, t]); }
    near.sort((p, q) => p[0] - q[0]);
    jobs.push({ b, near, d: near.length ? near[0][0] : 1e9 });
  }
  jobs.sort((p, q) => p.d - q.d);
  for (const j of jobs) {
    let need = jobsOf(j.b), got = 0, from = null; const by = {};
    for (const [, t] of j.near) {
      const n = Math.min(need - got, left.get(t.id)); if (n <= 0) continue;
      left.set(t.id, left.get(t.id) - n); t.employed += n; got += n; if (!from) from = TOWNS[t.town].id;
      by[t.id] = n; // point 112: how many come from each town (workers overview)
      if (got >= need) break;
    }
    j.b.staff = got / need; j.b.wfrom = from; j.b.wgot = got; j.b.wneed = need; j.b.wby = by;
  }
}
// unstaffed buildings work at half speed
const staffMult = b => .5 + .5 * (b.staff == null ? 1 : b.staff);

// ---------------- 16. export market at Kingsport ----------------
const MARKET_TOWN = 'kingsport', MARKET_R = 16, MARKET_WEEK = 7;
const MARKET_BASE = { wheat: 6, clay: 5, logs: 6, wool: 8, grapes: 8, ore: 8, sand: 5, milk: 9, salt: 7 };
const marketBase = g => PRICE[g] || MARKET_BASE[g] || 6;
const MARKET_T = TOWNS.find(T => T.id === MARKET_TOWN);
// the harbour within MARKET_R tiles of Kingsport buys any good, once Kingsport's region is open
function isMarket(b) {
  if (!b || b.kind !== 'harbour' || !MARKET_T || !regionOpen(MARKET_T.reg)) return false;
  return Math.hypot(b.x + 1 - (MARKET_T.x + 1), b.y + 1 - (MARKET_T.y + 1)) <= MARKET_R;
}
const marketHarbour = () => S.bld.find(isMarket) || null;
const marketF = g => (S.market && S.market.f[g]) || 1;
// what the market pays per unit right now (before the harbour's own saturation)
const marketPrice = g => Math.round(marketBase(g) * marketF(g) * priceMult());
function marketWeek() {
  const m = S.market, wk = Math.floor((S.day - 1) / MARKET_WEEK);
  if (m.wk === wk) return;
  const first = m.wk < 0; m.wk = wk; m.prev = Object.assign({}, m.f);
  for (const g in GOODS) {
    const f = m.f[g] || 1;
    m.f[g] = first ? +(0.8 + Math.random() * .5).toFixed(2) : +clamp(f * (1 + (Math.random() * 2 - 1) * .25), .6, 1.6).toFixed(2);
  }
  if (!first && marketHarbour()) {
    const best = Object.keys(GOODS).sort((a, b) => marketPrice(b) / marketBase(b) - marketPrice(a) / marketBase(a))[0];
    HOOK.toast(`⚓ <b>New week at the Kingsport market.</b> ${GOODS[best].name} fetches ${Math.round(marketF(best) * 100)}% of its usual price.`, '');
  }
}
// the market harbour takes surplus of anything (lowest priority, like a warehouse)
function marketNeeds(b, o) {
  if (!isMarket(b)) return o;
  const n = 24 - sum(b.resIn);
  if (n >= 1) o.push({ b, g: '*', n: Math.floor(n), prio: 0, fill: 0 });
  return o;
}
// goods delivered to the market harbour: what the far side of its own line asks for is shipped, the rest is sold
function marketSell(b, g, n, tr) {
  const ship = b.link ? Math.max(0, Math.min(n, Math.floor(b.req[g] || 0) - Math.floor(b.sendQ[g] || 0))) : 0, sell = n - ship;
  if (sell > 0) {
    const pay = Math.round(marketPrice(g) * sell * satFactor(b, g));
    addSat(b, g, sell); earn(pay); finSale(g, pay);
    S.stats.exported = (S.stats.exported || 0) + sell; S.stats.exportPay = (S.stats.exportPay || 0) + pay;
    if (pay > 0) { HOOK.float(tr ? tr.x : (b.x + 1) * TS, tr ? tr.y - 10 : b.y * TS, '+' + fmt(pay), '#3f8f4f', 'money'); HOOK.sound('coin'); }
  }
  return ship;
}

// ---------------- 20. loans ----------------
const LOANS = [2000, 5000, 10000], LOAN_MAX = 20000, LOAN_RATE = .01;
function borrow(n) {
  if (typeof condOn === 'function' && condOn('credit')) { HOOK.toast('🏦 <b>Tight credit:</b> the bank gives no new loans this chapter.', 'bad'); return false; }
  if (!LOANS.includes(n) || (S.debt || 0) + n > LOAN_MAX || S.over) return false;
  S.debt = (S.debt || 0) + n; S.money += n;
  HOOK.toast(`Borrowed ${fmt(n)}. Interest is now ${fmt(interestPerDay())} a day (${(loanRateAt(S.debt - 1) * 100).toFixed(1).replace('.0', '')}% on the top part) until you pay it back.`, ''); HOOK.sound('coin');
  return true;
}
function repay(n) {
  n = Math.min(n == null ? S.debt : n, S.debt || 0, Math.max(0, Math.floor(S.money)));
  if (n <= 0) return 0;
  S.debt -= n; S.money -= n;
  HOOK.toast(S.debt ? `Repaid ${fmt(n)}. ${fmt(S.debt)} still owed.` : 'Loan paid off. 🎉', S.debt ? '' : 'goal');
  return n;
}
const interestPerDay = () => loanInterest(S.debt || 0); // steps up the more you owe (finance.js, point 49)

// ---------------- 21. chained town requests ----------------
const STORY_CHAINS = [
  { id: 'mill', town: 'millbrook', name: 'A new mill race', steps: [{ g: 'planks', n: 20, t: 'timber for the sluice gates' }, { g: 'bricks', n: 20, t: 'bricks to line the channel' }, { g: 'bread', n: 30, t: 'bread for the opening feast' }], bonus: 1500 },
  { id: 'school', town: 'ashford', name: 'The village school', steps: [{ g: 'planks', n: 20, t: 'planks for the schoolroom' }, { g: 'bricks', n: 15, t: 'bricks for the chimney' }, { g: 'paper', n: 12, t: 'paper for the first class' }], bonus: 2000 },
  { id: 'guild', town: 'woolhaven', name: 'The weavers’ guild hall', steps: [{ g: 'bricks', n: 25, t: 'bricks for the hall' }, { g: 'tools', n: 10, t: 'tools for the looms' }, { g: 'glass', n: 10, t: 'glass for the tall windows' }], bonus: 2500 },
  { id: 'jetty', town: 'fernwick', name: 'The long jetty', steps: [{ g: 'planks', n: 25, t: 'planks for the jetty' }, { g: 'fish', n: 15, t: 'fish for the fishermen’s supper' }, { g: 'pottery', n: 12, t: 'pottery for the jetty market' }], bonus: 2000 },
  { id: 'lighthouse', town: 'saltmere', name: 'Help build the lighthouse', steps: [{ g: 'bricks', n: 20, t: 'bricks for the tower' }, { g: 'glass', n: 10, t: 'glass for the lantern room' }, { g: 'tools', n: 10, t: 'tools to fit the lamp' }], bonus: 3000 },
  { id: 'sledges', town: 'frostholm', name: 'Sledges for the pass', steps: [{ g: 'planks', n: 20, t: 'planks for the runners' }, { g: 'tools', n: 10, t: 'tools for the smithy' }, { g: 'coal', n: 30, t: 'coal for the waystations' }], bonus: 3000 },
  { id: 'fair', town: 'honeyford', name: 'The summer fair', steps: [{ g: 'cloth', n: 15, t: 'cloth for the tents' }, { g: 'cheese', n: 12, t: 'cheese for the stalls' }, { g: 'furniture', n: 8, t: 'benches for the hall' }], bonus: 3000 },
  { id: 'quay', town: 'kingsport', name: 'The royal quay', steps: [{ g: 'bricks', n: 30, t: 'bricks for the quay wall' }, { g: 'glass', n: 20, t: 'glass for the customs house' }, { g: 'furniture', n: 15, t: 'furniture for the harbour master' }], bonus: 5000 },
];
const chainById = id => STORY_CHAINS.find(c => c.id === id);
const chainBusy = id => S.offers.some(o => o.chain && o.chain.id === id) || S.contracts.some(c => c.chain && c.chain.id === id);
function chainOfferFor(C, step) {
  const s = C.steps[step], last = step === C.steps.length - 1;
  const days = 5 + Math.ceil(s.n / 8);
  return { id: S.nextId++, town: C.town, g: s.g, n: s.n, days, chain: { id: C.id, step },
    reward: r10(PRICE[s.g] * s.n * 1.3 + 150 + (last ? C.bonus : 0)), exp: S.t + DAY * 2, rivalAt: 0 };
}
// sometimes a contract offer is the first step of a story
function chainOffer() {
  const cand = STORY_CHAINS.filter(C => {
    if ((S.chains[C.id] || 0) >= C.steps.length || chainBusy(C.id)) return false;
    const t = townById(C.town);
    return t && townOpen(t) && t.served && (S.stats.made[C.steps[S.chains[C.id] || 0].g] || 0) > 0;
  });
  if (!cand.length) return false;
  const C = cand[(Math.random() * cand.length) | 0], step = S.chains[C.id] || 0;
  S.offers.push(chainOfferFor(C, step));
  HOOK.toast(`📜 <b>${townName(C.town)}: ${C.name}</b> (step ${step + 1} of ${C.steps.length}). ${C.steps[step].t[0].toUpperCase() + C.steps[step].t.slice(1)}: ${C.steps[step].n} ${GOODS[C.steps[step].g].name}.`, 'big');
  HOOK.changed();
  return true;
}
// a finished step offers the next one straight away; the last one pays the story bonus
function chainDone(c) {
  const C = chainById(c.chain.id); if (!C) return;
  const next = c.chain.step + 1;
  S.chains[C.id] = next;
  if (next >= C.steps.length) {
    S.stats.chainsDone = (S.stats.chainsDone || 0) + 1;
    HOOK.toast(`📜 <b>${C.name}</b> is done! ${townName(C.town)} throws a party in your honour.`, 'goal');
    repChange(5, `${C.name} finished`);
    return;
  }
  const s = C.steps[next];
  S.offers.push(chainOfferFor(C, next));
  HOOK.toast(`📜 <b>${townName(C.town)}: ${C.name}</b> (step ${next + 1} of ${C.steps.length}). Next, ${s.t}: ${s.n} ${GOODS[s.g].name}.`, 'big');
  HOOK.changed();
}
const chainLabel = c => { const C = c.chain && chainById(c.chain.id); return C ? `${C.name} · ${c.chain.step + 1}/${C.steps.length}` : ''; };

// ---------------- 19. founding villages ----------------
const BASE_TOWNS = TOWNS.length;
const VILLAGE_FOUND = { bricks: 40, planks: 40, tools: 10 };
const VILLAGE_WANTS = [['bread', 'planks'], ['bread', 'planks', 'bricks', 'pottery'], ['bread', 'planks', 'bricks', 'pottery', 'tools', 'cloth']];
const VILLAGE_SITES = [
  { key: 'pinecrest', name: 'Pinecrest', x: 26, y: 26, pal: ['#7f9f8a', '#c9b58a', '#d98f6a', '#6f8fae'] },
  { key: 'gullrock', name: 'Gullrock', x: 228, y: 138, pal: ['#6fa3c8', '#e9c46a', '#d9826a', '#9fc7b8'] },
  { key: 'oakhollow', name: 'Oak Hollow', x: 118, y: 92, pal: ['#a8c46a', '#e0a35a', '#c97a6a', '#8fb7d9'] },
  { key: 'reedby', name: 'Reedby', x: 36, y: 104, pal: ['#8fc4a8', '#e9c46a', '#d98f8f', '#7fa3c8'] },
  { key: 'tarnfield', name: 'Tarnfield', x: 166, y: 88, pal: ['#c9a06a', '#8fa3c8', '#e88a6a', '#9ac48a'] },
  { key: 'cragmoor', name: 'Cragmoor', x: 200, y: 96, pal: ['#a89a8a', '#d9b45a', '#8f9fc4', '#c9805a'] },
  { key: 'heathend', name: 'Heathend', x: 216, y: 40, pal: ['#e8a6c4', '#e9c46a', '#9ac46a', '#c98fd6'] },
  { key: 'snowcap', name: 'Snowcap', x: 150, y: 22, pal: ['#b0b8d6', '#d9a06a', '#8f8bc4', '#6f9e9a'] },
  { key: 'dunmere', name: 'Dunmere', x: 90, y: 132, pal: ['#5f9fc6', '#f2c063', '#e57f6a', '#8cc7c2'] },
];
const villagesOn = () => isFree() || S.chapter >= 8;
// a clear 6 x 5 patch of land (town square plus its road row) near a site
function siteSpot(V) {
  const clear = (x, y) => {
    for (let yy = y - 1; yy <= y + 3; yy++) for (let xx = x - 2; xx <= x + 3; xx++) {
      if (!inb(xx, yy)) return false;
      const i = idx(xx, yy), t = W.ter[i];
      if (t === WATER || t === MTN || t === CLIFF || !tileOpen(i) || S.occ[i] || S.road[i] || S.rail[i] || W.town[i] >= 0 || W.dep[i]) return false;
    }
    return true;
  };
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    if (clear(V.x + dx, V.y + dy)) return [V.x + dx, V.y + dy];
  }
  return null;
}
function villagePlots(b) {
  const T = TOWNS[b.town], cand = [];
  for (let y = T.y - 4; y <= T.y + 5; y++) for (let x = T.x - 4; x <= T.x + 5; x++) {
    if (!inb(x, y)) continue; const i = idx(x, y);
    if (W.ter[i] === WATER || W.ter[i] === MTN || W.ter[i] === CLIFF || W.reg[i] !== T.reg || W.town[i] >= 0) continue;
    if (x >= T.x && x < T.x + 2 && y >= T.y && y < T.y + 2) continue;
    cand.push({ i, x, y, d: Math.hypot(x + .5 - (T.x + 1), y + .5 - (T.y + 1.6)) + hash2(x, y) * 1.4, c: T.pal[(hash2(y, x) * T.pal.length) | 0], s: hash2(x * 3, y * 7) });
  }
  return cand.sort((p, q) => p.d - q.d);
}
// a new village site: a TOWNS entry made at runtime (kept in S.villages) and a town building marked `site`
function spawnVillageSite(key) {
  const used = new Set(S.villages.map(v => v.key));
  const list = villageSites().filter(V => !used.has(V.key) && (!key || V.key === key));
  for (const V of list) {
    const p = siteSpot(V); if (!p) continue;
    const T = { id: 'v-' + V.key, key: V.key, name: V.name, x: p[0], y: p[1], reg: W.reg[idx(p[0], p[1])], pal: V.pal, wants: VILLAGE_WANTS, village: 1 };
    S.villages.push(T); TOWNS.push(T);
    const b = addBuilding('town', T.x, T.y, 0, true);
    b.town = TOWNS.length - 1; b.lvl = 1; b.pts = 0; b.stock = {}; b.lm = null; b.site = 1; b.found = {};
    const st = []; for (let x = T.x - 2; x <= T.x + 3; x++) { S.road[idx(x, T.y + 3)] = 1; st.push(idx(x, T.y + 3)); }
    linkPath(st); linkPath([b.ent, idx(T.x, T.y + 3)]); roadsChanged();
    b.plots = villagePlots(b); b.houses = 0;
    HOOK.toast(`🏕 <b>A village site at ${T.name}.</b> Deliver ${Object.entries(VILLAGE_FOUND).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ')} and settlers will found a new town.`, 'big');
    HOOK.changed();
    return b;
  }
  return null;
}
// point 119: what a site needs to be founded: a base town's own list (data.js), else the village list
const foundOf = b => TOWNS[b.town].found || VILLAGE_FOUND;
const siteLeft = (b, g) => b.site ? Math.max(0, (foundOf(b)[g] || 0) - (b.found[g] || 0)) : 0;
const siteMissing = b => Object.keys(foundOf(b)).filter(g => siteLeft(b, g) > 0);
const siteName = b => TOWNS[b.town].village ? 'Village site' : 'Town site';
// founding goods come first (prio 3.5, above a short town's 3), so a new region gets going quickly
function siteNeeds(b) { return Object.keys(foundOf(b)).map(g => ({ g, n: siteLeft(b, g), prio: 3.5 })).filter(t => t.n > 0); }
// the settlers pay the usual price for their building materials, and the goods count as delivered (chapter goals, statistics)
function siteDeliver(b, g, n, tr) {
  const k = Math.min(n, siteLeft(b, g)), tid = TOWNS[b.town].id;
  add(b.found, g, k);
  b.served = 1; add(S.stats.town, tid, n); add(S.stats.del, g, k); add(S.stats.tg, tid + ':' + g, k); S.today.del += k; add(S.today.g, g, k); add(S.today.tw, tid, k);
  const pay = Math.round((PRICE[g] || 0) * k * priceMult());
  if (pay > 0) { earn(pay); finSale(g, pay); HOOK.float(tr ? tr.x : (b.x + 1) * TS, tr ? tr.y - 10 : b.y * TS, '+' + fmt(pay), '#3f8f4f', 'money'); HOOK.sound('coin'); }
  if (HOOK.deliver) HOOK.deliver(b, g, k);
  if (Object.keys(foundOf(b)).every(x => siteLeft(b, x) <= 0)) foundVillage(b);
}
// a founded town starts at level 1 with a head start on level 2 (FOUND_PTS of the way), so chapter goals stay in reach
const FOUND_PTS = .5;
function foundVillage(b, quiet) {
  const T = TOWNS[b.town];
  b.site = 0; b.found = null; b.lvl = 1; b.pts = T.village ? 0 : Math.round(lvlPts(1) * FOUND_PTS); b.got = {};
  growHouses(b, quiet ? 0 : 1);
  // the settlers bring supplies: every first want starts half stocked, so a new (cold) town isn't short on day one
  b.stock = {}; for (const g of townWantsAt(T, 1)) b.stock[g] = townCap(b) * .5;
  if (quiet) return;
  if (T.village) S.stats.villages = (S.stats.villages || 0) + 1; else S.stats.founded = (S.stats.founded || 0) + 1;
  HOOK.toast(`🏡 <b>${T.name} is founded!</b> The new ${T.village ? 'village' : 'town'} wants ${townWantsAt(T, 1).map(g => GOODS[g].name).join(' and ')}.`, 'goal'); HOOK.sound('level');
  repChange(3, `${T.name} founded`);
  HOOK.changed();
}
// point 119: at the start of a game every base town but the first one is a site
function makeTownSite(b) { b.site = 1; b.found = {}; b.lvl = 1; b.pts = 0; }
function villageTick() {
  if (!villagesOn() || S.over) return;
  const open = S.bld.filter(b => b.kind === 'town' && b.site && TOWNS[b.town].village).length; // town sites (point 119) don't hold villages back
  if (open || S.villages.length >= villageSites().length) return;
  if (S.day >= (S.nextSite || 0)) { if (spawnVillageSite()) S.nextSite = S.day + 6; else S.nextSite = S.day + 2; }
}
function drawSite(g, b, t) {
  const x0 = b.x * TS, y0 = b.y * TS;
  g.fillStyle = 'rgba(160,130,80,.18)'; rr(g, x0 - 2, y0 - 2, 68, 68, 10); g.fill();
  g.strokeStyle = '#b08a5a'; g.lineWidth = 1.5; g.setLineDash([5, 4]); rr(g, x0 + 2, y0 + 2, 60, 60, 8); g.stroke(); g.setLineDash([]);
  for (const [sx, sy] of [[6, 6], [58, 6], [6, 58], [58, 58]]) { g.fillStyle = '#8a6a4a'; g.fillRect(x0 + sx - 1.5, y0 + sy - 7, 3, 9); }
  // a tent and a little flag
  g.fillStyle = '#f3e6c8'; g.beginPath(); g.moveTo(x0 + 18, y0 + 46); g.lineTo(x0 + 32, y0 + 22); g.lineTo(x0 + 46, y0 + 46); g.fill();
  g.strokeStyle = '#b89a6a'; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = '#8a6a4a'; g.beginPath(); g.moveTo(x0 + 29, y0 + 46); g.lineTo(x0 + 32, y0 + 34); g.lineTo(x0 + 35, y0 + 46); g.fill();
  const T = TOWNS[b.town];
  g.fillStyle = '#7a6656'; g.fillRect(x0 + 50, y0 + 14, 1.5, 22);
  g.fillStyle = T.pal[0]; g.beginPath(); g.moveTo(x0 + 51.5, y0 + 14); g.lineTo(x0 + 61 + Math.sin(t * 3) * 1.5, y0 + 17); g.lineTo(x0 + 51.5, y0 + 20); g.fill();
}

// ---------------- state, ticks, save ----------------
// called at the end of newGame (and before a save is loaded on top)
function econInit() {
  TOWNS.length = BASE_TOWNS;
  S.debt = 0; S.market = { wk: -1, f: {}, prev: {} }; S.chains = {}; S.villages = []; S.nextSite = 0;
}
let econT = 0;
function econTick(dt) {
  satTick(dt);
  staffT -= dt; if (staffT <= 0) { staffT = 2; assignWorkers(); }
  econT -= dt; if (econT <= 0) { econT = 1; villageTick(); }
}
// once a day, right after the day's history entry is written
function econDay() {
  const i = interestPerDay();
  if (i > 0) { S.money -= i; S.spent += i; S.stats.interest = (S.stats.interest || 0) + i; }
  const h = S.hist[S.hist.length - 1];
  if (h) { h.debt = Math.round(S.debt || 0); h.int = i; }
  marketWeek();
}
const ECON_SCALARS = ['debt', 'market', 'chains', 'villages', 'nextSite'];
// extra per-building fields for the save
function econSave(b) { return b.kind === 'town' ? { sat: b.sat || null, site: b.site || 0, found: b.found || null } : b.sat ? { sat: b.sat } : {}; }
// before buildings are rebuilt: put runtime towns back into TOWNS so saved town indexes still match
function econLoadTowns() {
  TOWNS.length = BASE_TOWNS;
  if (!Array.isArray(S.villages)) S.villages = [];
  for (const T of S.villages) TOWNS.push(T);
  if (!S.market || !S.market.f) S.market = { wk: -1, f: {}, prev: {} };
  if (!S.chains) S.chains = {};
  if (!S.debt) S.debt = 0;
}
function econLoad(b, d) {
  if (d.sat) b.sat = d.sat;
  if (b.kind === 'town') { b.site = d.site || 0; b.found = d.found || (d.site ? {} : null); if (TOWNS[b.town] && TOWNS[b.town].village) b.plots = villagePlots(b); }
}

// ---------------- panels (called from ui.js) ----------------
// price cell in a town's wants list: today's price after saturation
function priceCell(b, g) {
  const f = satFactor(b, g), p = Math.round((PRICE[g] || 0) * f);
  return f < .97 ? `<span class="v" title="Flooded: ${Math.round(f * 100)}% of the usual price, recovers over a few days">${fmt(p)}</span>` : `<span class="v">${fmt(p)}</span>`;
}
function econTownHTML(b) {
  if (!townOpen(b)) return '';
  const h = happiness(b), pol = pollutersNear(b), T = TOWNS[b.town];
  let s = `<div class="sec"><h4>Happiness ${happyFace(h)}</h4><div class="row">${bar(h, h >= .5 ? 'g' : '')}<span class="v">${Math.round(h * 100)}%</span></div><p class="muted">Share of its wants in stock (goods you can't make yet don't count). Growth ×${happyMult(b).toFixed(2)}: the more different goods, the faster it grows.</p></div>`;
  if (pol.length) s += `<div class="sec"><h4>Pollution 🏭</h4><p class="muted">${pol.map(o => KINDS[o.kind].name).join(', ')} nearby: growth ×${pollMult(b).toFixed(2)}. A Tree Belt within ${PARK_R} tiles of a smoky building cancels its smoke.</p></div>`;
  s += `<p class="muted">Workers: ${b.employed || 0} of ${workersOf(b)} employed${T.village ? ' · a village founded by your company' : ''}. The green circle is its worker range (${WORK_R} tiles). <a href="#" data-act="workers">Workers overview</a></p>`;
  return s;
}
function siteHTML(b) {
  const T = TOWNS[b.town];
  if (!townOpen(b)) return `<div class="sec"><p class="muted">${REGIONS[T.reg].name} ${opensTxt(T.reg)}. Then settlers wait here for building materials.</p></div>`;
  let s = `<div class="sec"><h4>Found ${T.village ? 'a village' : T.name}</h4><p class="muted" style="margin:0 0 6px">Settlers are waiting. Deliver building materials and ${T.village ? 'a new town' : T.name} is founded here. They pay the usual price for them.</p>`;
  s += Object.entries(foundOf(b)).map(([g, n]) => `<div class="row">${gdot(g)}<span style="width:74px">${GOODS[g].name}</span>${bar((b.found[g] || 0) / n, 'g')}<span class="v">${Math.floor(b.found[g] || 0)}/${n}</span></div>`).join('');
  return s + `<p class="muted">Once founded it wants ${townWantsAt(T, 1).map(g => GOODS[g].name).join(' and ')}, and grows like any town. The camp gives no workers yet: buildings near it that no town reaches work at half speed until it is founded.</p></div>`;
}
function econBuildingHTML(b) {
  let s = '';
  if (needsStaff(b) && b.wneed) s += `<p class="muted">👷 Workers ${b.wgot}/${b.wneed}${b.wfrom ? ' from ' + townName(b.wfrom) : ''}${b.staff < 1 ? ` · works at ${Math.round(staffMult(b) * 100)}% speed. Grow nearby towns (within ${WORK_R} tiles) for more workers.` : ''}</p>`;
  if (isMarket(b)) {
    const m = S.market, gs = Object.keys(GOODS).filter(g => (S.stats.made[g] || 0) > 0);
    s += `<div class="sec"><h4>⚓ Kingsport market · this week</h4><p class="muted" style="margin:0 0 6px">This harbour buys any good your trucks bring (surplus only). Prices change every ${MARKET_WEEK} days.</p>`;
    s += (gs.length ? gs : Object.keys(GOODS)).map(g => { const f = marketF(g), pf = m.prev[g], tr = pf ? (f > pf + .01 ? '▲' : f < pf - .01 ? '▼' : '') : ''; return `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${fmt(marketPrice(g) * satFactor(b, g))} <span class="muted">${Math.round(f * 100)}%${tr}</span></span></div>`; }).join('');
    s += `<p class="muted">${S.stats.exported || 0} goods exported for ${fmt(S.stats.exportPay || 0)}.</p></div>`;
  }
  return s;
}
function loanHTML() {
  const d = S.debt || 0;
  let s = `<div class="lcard"><h4>Loans</h4><div class="kv"><span>Owed</span><b>${fmt(d)}</b></div><div class="kv"><span>Interest</span><b>${fmt(interestPerDay())}/day</b></div><div class="kv"><span>Interest paid so far</span><b>${fmt(S.stats.interest || 0)}</b></div>`;
  s += `<div class="gfilter" style="margin-top:6px">${LOANS.map(n => `<button class="btn ghost" data-act="borrow" data-n="${n}" ${d + n > LOAN_MAX ? 'disabled' : ''}>Borrow ${fmt(n)}</button>`).join('')}</div>`;
  if (d) s += `<div class="gfilter" style="margin-top:6px"><button class="btn" data-act="repay" ${S.money < 1 ? 'disabled' : ''}>Repay ${fmt(Math.min(d, Math.max(0, Math.floor(S.money))))}</button></div>`;
  return s + `<p class="muted" style="margin-top:6px">Borrow up to ${fmt(LOAN_MAX)} in total. Interest is 1% a day on the first ${fmt(5000)}, 1.5% up to ${fmt(10000)} and 2.5% above. Owing ${fmt(CREDITOR_DEBT)} or more with an empty bank costs reputation.</p></div>`;
}
