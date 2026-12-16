'use strict';
// ======================= 117. Truck routes =======================
// A route is an ordered loop of stops that some of one depot's trucks drive round and round.
// A stop is one building, a hand-picked group ({ t: 'b', ids }) or an area box with an optional
// building kind ({ t: 'a', x0, y0, x1, y1, k }), which also covers buildings built there later.
// At each stop a truck first drops what the stop takes (to the member that needs it most), then
// picks up what a later stop takes (where most is ready, waiting a little for a decent load).
// Drops go to the entrance and pick-ups to the exit of workshops with a separate exit (point 116).
// Trucks not on a route keep the free job logic (findJob in sim.js).
// S.routes = [{ id, name, col, dep, n, stops, log: [[t, n, g]], t0, empty: { stopIndex: t } }]
// A route truck carries tr.route, tr.ri (stop index), tr.rph ('drop' | 'load' | 'next'), tr.rt / tr.rside /
// tr.rg (where it is heading, which door, which good), tr.rres (its reservation) and tr.rvis (members done here).
const RT_WAIT = 12, RT_IDLE = 4;
const RT_COLORS = ['#e07a3f', '#8a63d2', '#2f9f8f', '#d0517a', '#c9a227', '#4f86c6', '#6aa84f', '#b5651d'];
const rtList = () => S.routes || (S.routes = []);
const rtById = id => rtList().find(r => r.id === id);
const rtCenter = b => b.kind === 'town' ? [b.x + 1, b.y + 1] : [b.x + b.w / 2, b.y + b.h / 2];
const rtCargoBld = b => b.kind === 'town' ? !b.site : isGather(b.kind) || isMake(b.kind) || b.kind === 'warehouse' || isPort(b.kind);
const rtBName = b => b.kind === 'town' ? TOWNS[b.town].name : KINDS[b.kind].name + bNum(b);
const rtKName = k => k === 'town' ? 'Town' : KINDS[k].name;

function newRoute(dep) {
  const L = rtList(), used = new Set(L.map(r => r.col));
  const R = { id: S.nextId++, name: 'Route ' + (L.reduce((m, r) => Math.max(m, +(/\d+$/.exec(r.name) || [0])[0]), 0) + 1), col: RT_COLORS.find(c => !used.has(c)) || RT_COLORS[L.length % RT_COLORS.length],
    dep: dep ? dep.id : 0, n: dep ? 1 : 0, max: 1, stops: [], log: [], t0: S.t, empty: {} };
  L.push(R);
  return R;
}
function deleteRoute(R) {
  const L = rtList(), i = L.indexOf(R); if (i < 0) return;
  L.splice(i, 1);
  for (const tr of S.trucks) if (tr.route === R.id) rtLeave(tr);
}

// ---- stops and members
function rtMembers(st) {
  if (st.t === 'a') {
    const out = [];
    for (const b of S.bld) {
      if (!rtCargoBld(b) || (st.k && b.kind !== st.k)) continue;
      const [cx, cy] = rtCenter(b);
      if (cx >= st.x0 && cx <= st.x1 + 1 && cy >= st.y0 && cy <= st.y1 + 1) out.push(b);
    }
    return out;
  }
  return st.ids.map(id => BY.get(id)).filter(Boolean);
}
function rtStopName(st) {
  const m = rtMembers(st);
  if (st.t === 'a') return `${st.k ? rtKName(st.k) : 'Buildings'} in an area · ${m.length}`;
  if (st.ids.length === 1) return m[0] ? rtBName(m[0]) : 'Removed building';
  const ks = new Set(m.map(b => b.kind));
  return ks.size === 1 ? `${rtKName(m[0].kind)} ×${m.length}` : `Group of ${m.length}`;
}
// the kinds of cargo buildings in a box, most common first
function rtKindsIn(x0, y0, x1, y1) {
  const c = {};
  for (const b of rtMembers({ t: 'a', x0, y0, x1, y1, k: null })) c[b.kind] = (c[b.kind] || 0) + 1;
  return Object.keys(c).sort((a, b) => (c[b] - c[a]) || (a === 'town') - (b === 'town'));
}
function rtAddStop(R, b, group) {
  const last = R.stops[R.stops.length - 1];
  if (group && last && last.t === 'b') {
    const i = last.ids.indexOf(b.id);
    if (i >= 0) { last.ids.splice(i, 1); if (!last.ids.length) R.stops.pop(); return 'off'; }
    last.ids.push(b.id); return 'group';
  }
  R.stops.push({ t: 'b', ids: [b.id] });
  if (!BY.get(R.dep)) rtAutoDepot(R, b);
  return 'stop';
}
function rtAddArea(R, x0, y0, x1, y1) {
  [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)]; [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
  const ks = rtKindsIn(x0, y0, x1, y1), k = ks.find(x => x !== 'town') || ks[0] || null;
  const st = { t: 'a', x0, y0, x1, y1, k };
  R.stops.push(st);
  const m = rtMembers(st); if (m[0] && !BY.get(R.dep)) rtAutoDepot(R, m[0]);
  return st;
}
// a new route with no depot yet takes the nearest depot on the first stop's roads
function rtAutoDepot(R, b) {
  ensureNets();
  let best = null, bd = 1e9;
  for (const d of S.bld) {
    if (d.kind !== 'depot' || d.net < 0 || !(onNet(b, d.net))) continue;
    const dist = Math.hypot(d.x - b.x, d.y - b.y); if (dist < bd) { bd = dist; best = d; }
  }
  if (best) { R.dep = best.id; if (!R.n) R.n = 1; }
}
const rtDepTrucks = R => S.trucks.filter(t => t.depot === R.dep).length;
// how many trucks a route gets: R.max (the default) = every truck of its depot, following the depot as it grows;
// routes on the same depot set to max share what the fixed-number routes leave over
function rtTrucksFor(R) {
  const all = rtDepTrucks(R); if (!R.max) return Math.min(R.n, all);
  const same = rtList().filter(r => r.dep === R.dep && r.stops.length >= 2), fixed = same.filter(r => !r.max).reduce((a, r) => a + r.n, 0);
  const mx = same.filter(r => r.max), left = Math.max(0, all - fixed), k = mx.indexOf(R);
  return k < 0 ? left : Math.floor(left / mx.length) + (k < left % mx.length ? 1 : 0);
}

// ---- what a building takes and gives
function rtTakes(b, g) {
  if (isMake(b.kind)) return KINDS[b.kind].inp[g] != null;
  if (b.kind === 'town') return !b.site && townOpen(b) && (townWants(b).includes(g) || lmLeft(b, g) > 0 || g === 'coal' && TOWNS[b.town].cold);
  if (b.kind === 'warehouse') return b.mode[g] !== 0;
  if (isPort(b.kind)) return !!b.link && ((b.req[g] || 0) > 0 || (g === 'coal' && fuelNeed(b) > 0));
  return false;
}
function rtGives(b) {
  if (isGather(b.kind) || isMake(b.kind)) return [KINDS[b.kind].out];
  if (b.kind === 'warehouse') return Object.keys(b.store).filter(g => b.store[g] >= 1);
  if (isPort(b.kind)) return Object.keys(b.recv).filter(g => b.recv[g] >= 1);
  return [];
}
// what b would take of g right now: a needs() entry { n, prio, fill } or null
function rtNeed(b, g) {
  let best = null;
  for (const k of needs(b)) if (k.g === g || (k.g === '*' && b.kind === 'warehouse' && b.mode[g] !== 0)) { if (!best || k.n > best.n || (k.g === g && best.g === '*')) best = k; }
  return best;
}
function rtAvail(s, g) {
  const ch = chainsHave(s, g);
  const have = ch !== null ? ch : (isGather(s.kind) || isMake(s.kind)) ? (KINDS[s.kind].out === g ? s.out : 0) : s.kind === 'warehouse' ? s.store[g] || 0 : isPort(s.kind) ? s.recv[g] || 0 : 0;
  return Math.floor(have - (s.resOut[g] || 0));
}
function rtTake(s, g, n) {
  if (chainsHave(s, g) !== null) chainsTake(s, g, n); else if (isGather(s.kind) || isMake(s.kind)) s.out -= n; else if (s.kind === 'warehouse') add(s.store, g, -n); else add(s.recv, g, -n);
}
const rtProducer = (b, g) => (isGather(b.kind) || isMake(b.kind)) && KINDS[b.kind].out === g;

// per stop: which goods are dropped and picked up there. raw* lists ignore the stop's switches (for the panel).
function rtPlan(R) {
  if (R._plan && R._planT === S.t && R._planV === R.stops.length) return R._plan;
  const n = R.stops.length, M = R.stops.map(rtMembers);
  const takes = (i, g) => M[i].some(b => rtTakes(b, g));
  const rawLoad = M.map((ms, i) => { const s = new Set(); for (const b of ms) for (const g of rtGives(b)) { for (let j = 0; j < n; j++) if (j !== i && takes(j, g)) { s.add(g); break; } } return s; });
  let load = rawLoad.map((s, i) => new Set([...s].filter(g => !(R.stops[i].noLoad || {})[g])));
  const dropsFrom = (ld, i) => { const s = new Set(); for (let j = 0; j < n; j++) if (j !== i) for (const g of ld[j]) if (takes(i, g)) s.add(g); return s; };
  let rawDrop = M.map((ms, i) => dropsFrom(load, i));
  // a stop doesn't pick up what the route brings it (a warehouse stop would load its own deliveries back)
  for (let i = 0; i < n; i++) for (const g of rawDrop[i]) if (!(R.stops[i].noDrop || {})[g]) { load[i].delete(g); rawLoad[i].delete(g); }
  rawDrop = M.map((ms, i) => dropsFrom(load, i));
  const drop = rawDrop.map((s, i) => new Set([...s].filter(g => !(R.stops[i].noDrop || {})[g])));
  const P = R.stops.map((st, i) => ({ m: M[i], drop: [...drop[i]], load: [...load[i]], rawDrop: [...rawDrop[i]], rawLoad: [...rawLoad[i]] }));
  R._plan = P; R._planT = S.t; R._planV = n;
  return P;
}
// how much of g the stops after i (round the loop) would take right now
function rtDemand(R, P, i, g) {
  let n = 0;
  for (let j = 0; j < P.length; j++) if (j !== i && P[j].drop.includes(g)) for (const b of P[j].m) { const k = rtNeed(b, g); if (k) n += k.n; }
  return n;
}

// ---- the truck side
function rtRelease(tr) {
  const r = tr.rres; if (!r) return;
  const b = BY.get(r.id); if (b) add(b.resIn, r.g, -r.n);
  tr.rres = null;
}
function rtJoin(tr, R) { tr.route = R.id; tr.ri = 0; tr.rph = 'drop'; tr.rvis = null; tr.ridle = -1e9; tr.rquit = 0; }
function rtLeave(tr) {
  rtRelease(tr);
  tr.route = null; tr.rquit = 0; tr.rt = null; tr.rvis = null;
  if (tr.state === 'home') { if (tr.cargo) { const dep = BY.get(tr.depot); if (dep) tr.tile = dep.ent; if (!redirectCargo(tr)) { lostAdd(tr.cargo.g, tr.cargo.n); tr.cargo = null; } } return; }
  if (tr.goal === 'rt' || tr.state === 'load' || tr.state === 'unload') {
    if (tr.state === 'move') { const dep = BY.get(tr.depot); tr.goal = 'abort'; if (dep && rerouteTo(tr, dep, 'home', (dep.dir + 2) % 4)) return; return; }
    if (tr.cargo && redirectCargo(tr)) return;
    afterDrop(tr);
  }
}
function rtStart(tr, R) {
  const dep = BY.get(tr.depot); if (!dep || dep.net < 0) return;
  tr.tile = dep.ent; tr.hd = dep.dir;
  rtStep(tr);
}
function rtDropAt(R, P, i, tr) {
  const g = tr.cargo.g; let best = null, bs = -1e9;
  for (const b of P[i].m) {
    if (tr.rvis && tr.rvis.has(b.id)) continue;
    const k = rtNeed(b, g); if (!k || k.n < 1) continue;
    const d = field(b, 'in')[tr.tile]; if (d < 0) continue;
    const sc = k.prio * 1000 + (1 - k.fill) * 350 - d * 2;
    if (sc > bs) { bs = sc; best = { b, n: Math.min(tr.cargo.n, k.n) }; }
  }
  return best;
}
function rtLoadAt(R, P, i, tr, room) {
  const again = tr.rvis && tr.rvis.size > 0;
  let best = null, bs = -1e9;
  for (const g of P[i].load) {
    if (tr.cargo && tr.cargo.g !== g) continue;
    if (rtDemand(R, P, i, g) < 1) continue; // nobody further on wants it right now
    for (const b of P[i].m) {
      if (tr.rvis && tr.rvis.has(b.id)) continue;
      const av = rtAvail(b, g);
      if (av < 1 && (again || !rtProducer(b, g))) continue; // only a producer is worth waiting at
      const d = field(b, 'out')[tr.tile]; if (d < 0) continue;
      const sc = av >= 1 ? Math.min(av, room) * 40 - d * 2 : -1e6 - d;
      if (sc > bs) { bs = sc; best = { b, g }; }
    }
  }
  return best;
}
function rtGo(tr, b, side, g, n) {
  const dep = BY.get(tr.depot);
  tr.rt = b.id; tr.rside = side; tr.rg = g;
  if (side === 'in') { add(b.resIn, g, n); tr.rres = { id: b.id, g, n }; b.lastSrv[g] = S.t; }
  const e = entFor(b, side);
  if (tr.state !== 'home' && tr.tile === e) { tr.goal = 'rt'; rtArrive(tr); return true; }
  const tiles = pathTiles(tr.tile, b, side);
  if (!tiles || tiles.length < 2) { rtRelease(tr); return false; }
  if (tr.state === 'home' && dep) { setPath(tr, lanePath(tiles, dep.dir, true, -1), 'rt'); tr.ang = Math.atan2(DIRS[dep.dir][1], DIRS[dep.dir][0]); tr.alpha = 0; }
  else setPath(tr, lanePath(tiles, tr.hd, false, -1), 'rt');
  return true;
}
// decide the next thing to do: drop here, load here, or move on to the next stop
function rtStep(tr) {
  const R = rtById(tr.route);
  if (!R || tr.rquit) return rtLeave(tr);
  const n = R.stops.length;
  if (n < 2) return rtIdle(tr);
  const P = rtPlan(R), cap = truckCap(BY.get(tr.depot));
  for (let guard = 0; guard <= n; guard++) {
    const i = (tr.ri || 0) % n;
    if (tr.rph === 'drop') {
      if (tr.cargo && P[i].drop.includes(tr.cargo.g)) { const c = rtDropAt(R, P, i, tr); if (c && rtGo(tr, c.b, 'in', tr.cargo.g, c.n)) return; }
      tr.rph = 'load'; tr.rvis = null;
    }
    if (tr.rph === 'load') {
      const room = cap - (tr.cargo ? tr.cargo.n : 0);
      if (room >= 1) { const c = rtLoadAt(R, P, i, tr, room); if (c && rtGo(tr, c.b, 'out', c.g, 0)) return; }
      tr.rph = 'next';
    }
    tr.ri = (i + 1) % n; tr.rph = 'drop'; tr.rvis = null;
  }
  rtIdle(tr);
}
// nothing to do anywhere on the route: back to the depot, try again in a few seconds
function rtIdle(tr) {
  tr.ridle = S.t;
  if (tr.state === 'home') return;
  tr.goal = 'home'; goHome(tr);
}
function rtArrive(tr) {
  tr.state = tr.rside === 'in' ? 'unload' : 'load'; tr.rwait = 0;
  const d = BY.get(tr.depot); tr.timer = .7 * (d ? DEP_LV.load[d.lvl - 1] || 1 : 1);
}
// the load / unload timer ran out
function rtAct(tr) {
  const R = rtById(tr.route), b = BY.get(tr.rt);
  rtRelease(tr);
  if (!R || !b) return rtStep(tr);
  const i = (tr.ri || 0) % Math.max(1, R.stops.length);
  (tr.rvis || (tr.rvis = new Set())).add(b.id);
  if (tr.state === 'unload') {
    const c = tr.cargo;
    if (c) {
      const k = rtNeed(b, c.g), n = k ? Math.min(c.n, Math.floor(k.n)) : 0;
      if (n > 0) {
        deliver(b, c.g, n, tr);
        if (tr.cargo) { tr.cargo.n -= n; if (tr.cargo.fine) tr.cargo.fine = Math.min(tr.cargo.fine, tr.cargo.n); if (tr.cargo.n <= 0) tr.cargo = null; }
        R.log.push([S.t, n, c.g]);
      }
    }
    tr.rph = 'drop'; // more of the load may go to another member of this stop
    return rtStep(tr);
  }
  // load: wait a little at a producer for a decent load
  const g = tr.rg, cap = truckCap(BY.get(tr.depot)), room = cap - (tr.cargo ? tr.cargo.n : 0), av = rtAvail(b, g);
  if (av < Math.min(room, Math.ceil(cap / 2)) && (tr.rwait || 0) < RT_WAIT && rtProducer(b, g) && tr.rvis.size === 1) { tr.rwait = (tr.rwait || 0) + .5; tr.timer = .5; return; }
  const n = Math.min(room, Math.max(0, av));
  if (n > 0) {
    rtTake(b, g, n);
    if (tr.cargo) tr.cargo.n += n; else { tr.cargo = { g, n }; fineLoad(b, tr); }
    HOOK.float(tr.x, tr.y, '', GOODS[g].c, 'crate', b);
    delete R.empty[i];
  } else if (tr.rvis.size === 1) R.empty[i] = S.t;
  tr.rph = tr.cargo && tr.cargo.n >= cap ? 'next' : 'load'; // top up at another member of a group
  if (tr.rph === 'next') { tr.ri = (i + 1) % R.stops.length; tr.rph = 'drop'; tr.rvis = null; }
  rtStep(tr);
}
// a free truck that just finished a job: join a route of its depot that is short of trucks
function rtWant(tr) {
  for (const R of rtList()) {
    if (R.dep !== tr.depot || R.stops.length < 2) continue;
    if (S.trucks.filter(t => t.route === R.id && !t.rquit).length >= rtTrucksFor(R)) continue;
    rtJoin(tr, R); rtStep(tr); return true;
  }
  return false;
}
function rtTick() {
  const L = rtList(); if (!L.length) return;
  for (const R of L) {
    const dep = BY.get(R.dep);
    const mine = S.trucks.filter(t => t.route === R.id).sort((a, b) => a.id - b.id);
    const want = dep && R.stops.length >= 2 ? rtTrucksFor(R) : 0;
    if (R.max) R.n = want;
    mine.forEach((t, k) => { t.rquit = k >= want ? 1 : 0; if (t.rquit && t.state === 'home') rtLeave(t); });
    let have = Math.min(want, mine.length);
    if (dep) for (const t of S.trucks) { if (have >= want) break; if (t.depot !== dep.id || t.route || t.state !== 'home') continue; rtJoin(t, R); have++; }
    if (dep && dep.net >= 0) for (const t of S.trucks) if (t.route === R.id && !t.rquit && t.state === 'home' && S.t - (t.ridle || -1e9) > RT_IDLE) rtStart(t, R);
    while (R.log.length && R.log[0][0] < S.t - DAY) R.log.shift();
  }
}

// ---- numbers for the panels
function rtPerDay(R) {
  const age = S.t - (R.t0 || 0), f = age < DAY ? DAY / Math.max(age, 20) : 1, o = {};
  for (const [, n, g] of R.log) o[g] = (o[g] || 0) + n * f;
  return o;
}
// per stop: a warning line or ''. starving = a member short of what the route brings, or a pick-up with nothing ready
function rtWarns(R) {
  const dep = BY.get(R.dep), P = rtPlan(R);
  return P.map((p, i) => {
    if (!p.m.length) return R.stops[i].t === 'a' ? 'No matching buildings in this area yet' : 'This building was removed';
    if (dep && dep.net >= 0 && !p.m.some(b => onNet(b, dep.net))) return 'Not on the depot’s roads';
    if (!p.drop.length && !p.load.length) return 'Nothing to drop or pick up here';
    for (const g of p.drop) for (const b of p.m) {
      const k = rtNeed(b, g); if (!k) continue;
      if ((isMake(b.kind) && k.prio >= 3) || (b.kind === 'town' && k.fill < .25)) return `Starving: ${p.m.length > 1 ? rtBName(b) + ' is ' : ''}short of ${GOODS[g].name.toLowerCase()}`;
    }
    if (R.empty[i] != null && S.t - R.empty[i] < DAY / 2) return 'Starving: trucks waited here and found nothing to pick up';
    return '';
  });
}
function rtTruckText(tr) {
  const R = tr.route && rtById(tr.route); if (!R) return null;
  const b = BY.get(tr.rt), c = tr.cargo, cs = c ? `${c.n} ${GOODS[c.g].name}` : 'empty';
  if (tr.state === 'home') return `${R.name}: waiting for work`;
  if (tr.goal === 'home') return `${R.name}: nothing to do, back to the depot (${cs})`;
  if (!b) return `${R.name} (${cs})`;
  if (tr.state === 'load') return `${R.name}: loading ${GOODS[tr.rg].name} at ${rtBName(b)}${tr.rwait ? ' (waiting for goods)' : ''}`;
  if (tr.state === 'unload') return `${R.name}: dropping ${cs} at ${rtBName(b)}`;
  return tr.rside === 'in' ? `${R.name}: taking ${cs} to ${rtBName(b)}` : `${R.name}: to ${rtBName(b)} for ${GOODS[tr.rg].name}${c ? ' (has ' + cs + ')' : ''}`;
}

// ======================= UI =======================
const RTUI = { arm: 0 };
const rtEditing = () => UIS.mode === 'route' && UIS.veh && UIS.veh.k === 'route';
function openRouteEditor(R, edit) {
  closeModal(); select(null); closeSidePanels();
  if (edit) setMode('route'); else if (UIS.mode === 'route') setMode('select');
  UIS.veh = { k: 'route', id: R.id };
  const el = $('insp'); el.classList.remove('hidden'); el._h = '';
  rtInsp(el); updateHint();
}
function rtChip(act, g, on, i, arrow) { return `<button data-ract="${act}" data-i="${i}" data-g="${g}" class="${on ? 'on' : 'off'}" title="Click to switch ${on ? 'off' : 'on'}">${arrow}${gdot(g)}${GOODS[g].name}</button>`; }
function rtInsp(el) {
  const R = rtById(UIS.veh.id);
  if (!R) { UIS.veh = null; if (UIS.mode === 'route') setMode('select'); el.classList.add('hidden'); el._h = ''; return; }
  const dep = BY.get(R.dep), edit = rtEditing(), P = rtPlan(R), W2 = rtWarns(R), per = rtPerDay(R);
  const nT = S.trucks.filter(t => t.route === R.id && !t.rquit).length, tot = Object.values(per).reduce((a, b) => a + b, 0);
  let h = `<div class="ih"><div><div class="n"><i class="rsw" style="background:${R.col}"></i>${R.name}</div><span class="l">Truck route · ${R.stops.length} stop${R.stops.length === 1 ? '' : 's'}</span></div><button class="x" data-ract="close" title="Close (Esc)">×</button></div>`;
  const starving = W2.some(w => /^Starving/.test(w));
  const st = R.stops.length < 2 ? ['warn', 'Add at least two stops'] : !dep ? ['warn', 'Click a depot to send its trucks'] : !rtTrucksFor(R) ? ['warn', 'No trucks on this route yet'] : starving ? ['warn', `≈ ${Math.round(tot)} goods a day · a stop is starving`] : ['ok', `≈ ${Math.round(tot)} goods a day`];
  h += `<div class="st ${st[0]}"><i></i>${st[1]}</div>`;
  if (edit) h += `<div class="sec rhelp"><b>Click</b> a building: next stop. <b>Shift+click</b>: add it to the last stop (a group). <b>Drag a box</b>: an area stop for every building of one kind inside it, also ones built there later. <b>Click a depot</b>: its trucks drive this route.</div>`;
  h += `<div class="sec"><h4>Trucks</h4>${dep ? `<div class="row rtn"><button class="btn ghost" data-ract="n-" ${rtTrucksFor(R) <= 0 ? 'disabled' : ''}>−</button><b>${rtTrucksFor(R)}</b><button class="btn ghost" data-ract="n+" ${R.max ? 'disabled' : ''}>+</button><button class="btn${R.max ? '' : ' ghost'}" data-ract="nmax" title="Every truck of the depot, also new ones when it grows">All</button><span class="muted">of ${rtDepTrucks(R)} at <a href="#" data-ract="dep">Depot${bNum(dep)}</a></span></div><p class="muted" style="margin:4px 0 0">${nT} driving it now, ${truckCap(dep)} crates each. ${R.max ? 'Uses all the depot’s trucks and takes new ones when the depot is upgraded' + (rtList().filter(r => r.dep === R.dep && r.max && r.stops.length >= 2).length > 1 ? ', shared evenly with its other routes set to All' : '') + '. Press − to set a number.' : 'The depot’s other trucks keep taking jobs on their own.'}</p>` : `<p class="muted">No depot yet. ${edit ? 'Click a depot on the map.' : 'Edit the stops and click a depot.'}</p>`}</div>`;
  h += `<div class="sec"><h4>Stops · loops back to 1</h4>`;
  if (!R.stops.length) h += `<p class="muted">No stops yet.${edit ? '' : ' Press <b>Edit stops</b>.'}</p>`;
  R.stops.forEach((s, i) => {
    const p = P[i], w = W2[i];
    h += `<div class="rstop"><div class="rhd"><span class="rno" style="background:${R.col}">${i + 1}</span><b>${rtStopName(s)}</b>${edit ? `<span class="rbtns"><button data-ract="up" data-i="${i}" ${i ? '' : 'disabled'} title="Move up">↑</button><button data-ract="down" data-i="${i}" ${i < R.stops.length - 1 ? '' : 'disabled'} title="Move down">↓</button><button data-ract="del" data-i="${i}" title="Remove stop">✕</button></span>` : ''}</div>`;
    if (s.t === 'a' && edit) { const ks = rtKindsIn(s.x0, s.y0, s.x1, s.y1); if (s.k && !ks.includes(s.k)) ks.unshift(s.k); h += `<div class="gfilter xp rk">${ks.map(k => `<button data-ract="kind" data-i="${i}" data-k="${k}" class="${s.k === k ? 'sel' : ''}">${rtKName(k)}</button>`).join('')}<button data-ract="kind" data-i="${i}" data-k="" class="${s.k ? '' : 'sel'}">Any</button></div>`; }
    if (p.rawDrop.length || p.rawLoad.length) h += `<div class="gfilter rg">${p.rawDrop.map(g => rtChip('nodrop', g, !(s.noDrop || {})[g], i, '⬇')).join('')}${p.rawLoad.map(g => rtChip('noload', g, !(s.noLoad || {})[g], i, '⬆')).join('')}</div>`;
    if (w) h += `<div class="rw${/^Starving/.test(w) ? ' bad' : ''}">⚠ ${w}</div>`;
    h += `</div>`;
  });
  h += `<p class="muted" style="margin:6px 0 0">⬇ dropped here · ⬆ picked up here. Click one to switch it off.</p></div>`;
  const gs = Object.keys(per).filter(g => per[g] >= .5);
  h += `<div class="sec"><h4>Delivered per day</h4>${gs.length ? gs.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.round(per[g])}</span></div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>`;
  h += `<div class="sec row" style="gap:6px;flex-wrap:wrap"><button class="btn${edit ? '' : ' ghost'}" data-ract="edit">${edit ? 'Done editing' : 'Edit stops'}</button><button class="btn ghost" data-ract="list">All routes</button><button class="btn ghost" data-ract="remove">${RTUI.arm === R.id ? 'Click again to delete' : 'Delete route'}</button></div>`;
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function rtClick(e) {
  const a = e.target.closest('[data-ract]'); if (!a || !UIS.veh || UIS.veh.k !== 'route') return;
  e.preventDefault();
  const R = rtById(UIS.veh.id); if (!R) return;
  const act = a.dataset.ract, i = +a.dataset.i, s = R.stops[i];
  if (act === 'close') { if (UIS.mode === 'route') setMode('select'); UIS.veh = null; $('insp').classList.add('hidden'); $('insp')._h = ''; return; }
  if (act === 'n+') { R.n = Math.min(rtDepTrucks(R), R.n + 1); if (R.n >= rtDepTrucks(R)) R.max = 1; }
  else if (act === 'n-') { R.n = Math.max(0, rtTrucksFor(R) - 1); R.max = 0; }
  else if (act === 'nmax') { R.max = R.max ? 0 : 1; R.n = rtTrucksFor(R); }
  else if (act === 'dep') { const d = BY.get(R.dep); if (d) { if (UIS.mode === 'route') setMode('select'); focusOn(d); select(d.id); return; } }
  else if (act === 'up' && i > 0) { [R.stops[i - 1], R.stops[i]] = [R.stops[i], R.stops[i - 1]]; }
  else if (act === 'down' && i < R.stops.length - 1) { [R.stops[i + 1], R.stops[i]] = [R.stops[i], R.stops[i + 1]]; }
  else if (act === 'del' && s) { R.stops.splice(i, 1); R.empty = {}; }
  else if (act === 'kind' && s) s.k = a.dataset.k || null;
  else if ((act === 'nodrop' || act === 'noload') && s) { const key = act === 'nodrop' ? 'noDrop' : 'noLoad', o = s[key] || (s[key] = {}); if (o[a.dataset.g]) delete o[a.dataset.g]; else o[a.dataset.g] = 1; if (!Object.keys(o).length) delete s[key]; }
  else if (act === 'edit') { if (UIS.mode === 'route') setMode('select'); else setMode('route'); UIS.veh = { k: 'route', id: R.id }; $('insp').classList.remove('hidden'); updateHint(); }
  else if (act === 'list') { openRoutes(); return; }
  else if (act === 'remove') {
    if (RTUI.arm !== R.id) { RTUI.arm = R.id; setTimeout(() => { RTUI.arm = 0; }, 2500); }
    else { deleteRoute(R); RTUI.arm = 0; HOOK.toast(`${R.name} deleted: its trucks went back to free jobs`); HOOK.sound('remove'); if (UIS.mode === 'route') setMode('select'); UIS.veh = null; $('insp').classList.add('hidden'); $('insp')._h = ''; return; }
  }
  R._plan = null; HOOK.sound('click');
  $('insp')._h = ''; rtInsp($('insp'));
}
// a click on the map while editing a route
function rtMapClick(b, shift) {
  const R = UIS.veh && UIS.veh.k === 'route' && rtById(UIS.veh.id);
  if (!R) { setMode('select'); return; }
  if (!b) return;
  if (b.kind === 'depot') {
    R.dep = b.id; R.n = R.max ? rtTrucksFor(R) : Math.max(1, Math.min(R.n || 1, rtDepTrucks(R)));
    for (const t of S.trucks) if (t.route === R.id && t.depot !== b.id) rtLeave(t);
    HOOK.toast(`Depot${bNum(b)} now runs ${R.name}`); HOOK.sound('click');
  } else if (!rtCargoBld(b)) { err('Trucks have nothing to drop or pick up there'); return; }
  else {
    const r = rtAddStop(R, b, shift);
    HOOK.toast(r === 'group' ? `${rtBName(b)} added to stop ${R.stops.length}` : r === 'off' ? `${rtBName(b)} taken off the stop` : `Stop ${R.stops.length}: ${rtBName(b)}`); HOOK.sound('click');
  }
  R._plan = null; $('insp')._h = '';
}
function rtMapBox(x0, y0, x1, y1) {
  const R = UIS.veh && UIS.veh.k === 'route' && rtById(UIS.veh.id); if (!R) return;
  const st = rtAddArea(R, x0, y0, x1, y1), n = rtMembers(st).length;
  HOOK.toast(n ? `Stop ${R.stops.length}: every ${st.k ? rtKName(st.k).toLowerCase() : 'building'} in this area (${n} now)` : `Stop ${R.stops.length}: an area with no buildings yet; buildings you put there join it`); HOOK.sound('click');
  R._plan = null; $('insp')._h = '';
}
// the routes list (key G)
function openRoutes() {
  const m = $('modal'); if (isBlocking()) return;
  if (UIS.mode === 'route') setMode('select');
  m.classList.remove('hidden'); m.dataset.kind = 'routes'; m._h = ''; renderRoutesList();
}
function renderRoutesList() {
  const m = $('modal'); if (m.classList.contains('hidden') || m.dataset.kind !== 'routes') return;
  const L = rtList();
  let h = `<div class="ih"><div><h2>Truck routes</h2><div class="sub">A route sends some of a depot’s trucks round a loop of stops, for example Farm → Bakeries → Warehouse. At each stop they drop what it takes and pick up what a later stop takes. A stop can be one building, a group, or an area with every building of one kind in it.</div></div><button class="x" data-act="close">×</button></div>`;
  if (!L.length) h += '<p class="muted">No routes yet.</p>';
  else h += `<table class="fleet"><tr><th></th><th>Route</th><th>Stops</th><th>Trucks</th><th>Per day</th><th></th><th></th></tr>` + L.map(R => {
    const W2 = rtWarns(R), per = rtPerDay(R), tot = Math.round(Object.values(per).reduce((a, b) => a + b, 0)), dep = BY.get(R.dep), bad = W2.filter(w => /^Starving/.test(w)).length;
    return `<tr><td><i class="fsw" style="background:${R.col}"></i></td><td><b>${R.name}</b>${dep ? `<br><small class="muted">Depot${bNum(dep)} near ${nearTown(dep)}</small>` : '<br><small class="muted">no depot</small>'}</td><td>${R.stops.map(rtStopName).join(' → ') || '<span class="muted">none</span>'}</td><td>${S.trucks.filter(t => t.route === R.id && !t.rquit).length} / ${rtTrucksFor(R)}${R.max ? ' (all)' : ''}</td><td>${tot}</td><td>${bad ? `<span class="fst over">${bad} starving</span>` : W2.some(Boolean) ? '<span class="fst idle">Check</span>' : '<span class="fst ok">OK</span>'}</td><td><button class="btn ghost" data-act="rgo" data-id="${R.id}">Open</button></td></tr>`;
  }).join('') + '</table>';
  h += `<div class="row" style="margin-top:10px"><button class="btn" data-act="rnew">New route</button></div>`;
  if (m._h === h) return;
  const sh = m.firstElementChild;
  if (m._h && sh && sh.classList.contains('routesSheet')) sh.innerHTML = h; else m.innerHTML = `<div class="sheet panel fleetSheet routesSheet">${h}</div>`;
  m._h = h;
}
function startNewRoute(dep) {
  const R = newRoute(dep);
  openRouteEditor(R, true);
  HOOK.toast(`${R.name}: click the buildings in the order trucks should visit them`);
  return R;
}
function rtDraw(g, t) {
  const R = UIS.veh && UIS.veh.k === 'route' && rtById(UIS.veh.id);
  if (UIS.mode === 'route' && UIS.rbox) {
    const [a, b, c, d] = UIS.rbox, x0 = Math.min(a, c), y0 = Math.min(b, d), x1 = Math.max(a, c), y1 = Math.max(b, d);
    g.save(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS);
    g.strokeStyle = R ? R.col : '#fff'; g.lineWidth = 3; g.setLineDash([10, 6]); g.strokeRect(x0 * TS, y0 * TS, (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS); g.restore();
    const ks = rtKindsIn(x0, y0, x1, y1); if (ks.length) for (const m of rtMembers({ t: 'a', x0, y0, x1, y1, k: ks.find(k => k !== 'town') || ks[0] })) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(m.x * TS - 2, m.y * TS - 2, m.w * TS + 4, m.h * TS + 4); }
  }
  if (!R) return;
  const P = rtPlan(R), C = [];
  g.save();
  R.stops.forEach((s, i) => {
    const ms = P[i].m;
    if (s.t === 'a') {
      g.fillStyle = R.col + '22'; g.fillRect(s.x0 * TS, s.y0 * TS, (s.x1 - s.x0 + 1) * TS, (s.y1 - s.y0 + 1) * TS);
      g.strokeStyle = R.col; g.lineWidth = 3; g.setLineDash([10, 6]); g.lineDashOffset = -t * 15; g.strokeRect(s.x0 * TS, s.y0 * TS, (s.x1 - s.x0 + 1) * TS, (s.y1 - s.y0 + 1) * TS); g.setLineDash([]);
    }
    g.strokeStyle = R.col; g.lineWidth = 3;
    for (const b of ms) { const [x, y, w, hh] = b.kind === 'town' ? [b.x - 1, b.y - 1, 4, 4] : [b.x, b.y, b.w, b.h]; rr(g, x * TS - 3, y * TS - 3, w * TS + 6, hh * TS + 6, 10); g.stroke(); }
    if (s.t === 'a') C.push([(s.x0 + s.x1 + 1) / 2 * TS, (s.y0 + s.y1 + 1) / 2 * TS]);
    else if (ms.length) { let x = 0, y = 0; for (const b of ms) { const c = rtCenter(b); x += c[0]; y += c[1]; } C.push([x / ms.length * TS, y / ms.length * TS]); }
    else C.push(null);
  });
  // legs between stops, round the loop
  const pts = C.map((c, i) => [c, i]).filter(x => x[0]);
  if (pts.length >= 2) {
    g.strokeStyle = R.col; g.lineWidth = 4; g.setLineDash([12, 8]); g.lineDashOffset = -t * 25;
    for (let k = 0; k < pts.length; k++) {
      const [a] = pts[k], [b] = pts[(k + 1) % pts.length]; if (pts.length === 2 && k === 1) break;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      g.save(); g.setLineDash([]); g.fillStyle = R.col; g.translate(mx, my); g.rotate(ang); g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, -8); g.lineTo(-7, 8); g.closePath(); g.fill(); g.restore();
    }
    g.setLineDash([]);
  }
  C.forEach((c, i) => {
    if (!c) return;
    g.fillStyle = R.col; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(c[0], c[1], 15, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = '900 16px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), c[0], c[1] + 1);
  });
  // its trucks get a ring
  for (const tr of S.trucks) if (tr.route === R.id && tr.state !== 'home') { g.strokeStyle = R.col; g.lineWidth = 3; g.beginPath(); g.arc(tr.x, tr.y, 12, 0, 7); g.stroke(); }
  g.restore();
}
function initRoutes() {
  $('insp').addEventListener('click', rtClick);
  $('modal').addEventListener('click', e => {
    const a = e.target.closest('[data-act="rgo"],[data-act="rnew"]'); if (!a) return;
    if (a.dataset.act === 'rnew') { const d = BY.get(UIS.sel); startNewRoute(d && d.kind === 'depot' ? d : null); return; }
    const R = rtById(+a.dataset.id); if (R) openRouteEditor(R, false);
  });
  const st = document.createElement('style');
  st.textContent = `.rsw{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px;vertical-align:middle}
.rstop{background:var(--panel2);border-radius:10px;padding:6px 8px;margin:0 0 6px}.rhd{display:flex;align-items:center;gap:6px}.rhd b{flex:1;font-size:12.5px}
.rno{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;border-radius:50%;color:#fff;font-weight:900;font-size:11.5px}
.rbtns button{padding:1px 6px;border-radius:6px;font-weight:900;background:var(--panel);color:var(--ink);margin-left:2px}.rbtns button:disabled{opacity:.35}
.rstop .gfilter{margin-top:5px}.rw{font-size:11.5px;margin-top:4px;color:var(--muted)}.rw.bad{color:#c0503a;font-weight:800}
.rtn{gap:8px;align-items:center}.rtn .btn{flex:0 0 auto;width:auto;min-width:0;padding:2px 12px}.rtn b{font-size:15px}.rhelp{font-size:12px;line-height:1.45}`;
  document.head.appendChild(st);
}
