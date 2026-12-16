// Workstream A (transport and network): conveyor belts, multi-stop lines, pipelines, congestion and
// highways, train fuel, vehicle age and breakdowns, tolls, express goods.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  // random events (a rockfall in the Quarry Hills, a storm) would make the checks flaky: switch them off
  const fresh = () => pg.evaluate(() => { const G = window.__game; G.newGame(); H.foundAll(); G.S.money = 1e6; G.S.nextEvent = 1e12; });

  // ---- 32. express goods per depot
  await fresh();
  let r = await pg.evaluate(() => {
    const { G, nearT, gat, road, T } = H, S = G.S;
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 4);
    const farm = gat('farm', 'millbrook'), lum = gat('lumber', 'millbrook');
    const bak = nearT('bakery', 'millbrook', 4, -3), saw = nearT('sawmill', 'millbrook', -4, -3);
    for (const b of [dep, farm, lum, bak, saw]) road(b, mb);
    farm.out = 6; lum.out = 6;
    G.ensureNets();
    const pick = () => { const j = G.findJob(dep.ent, dep.net, dep); return j && j.g; };
    dep.express = 'logs'; const a = pick();
    dep.express = 'wheat'; const b = pick();
    G.saveGame(); G.loadGame();
    const d2 = G.S.bld.find(x => x.kind === 'depot');
    return { a, b, saved: d2.express };
  });
  check('express good: depot trucks take the express good first, and it is saved', r.a === 'logs' && r.b === 'wheat' && r.saved === 'wheat', r);

  // ---- 31. tolls on long bridges and tunnels
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn, road, run } = H, S = G.S;
    S.chapter = 2; S.research = { tunnels: 1 };
    // a road tunnel through the ridge between the valley and Eastmoor
    const farm = nearIn('farm', 120, 58, 1), dep = nearIn('depot', 118, 64, 1);
    // farms need a wheat field: use a bakery fed from a farm across the ridge instead
    const f = H.gat('farm', [124, 60], 1), bak = nearIn('bakery', 140, 60, 2);
    const ok = [road(dep, f), road(f, bak)];
    const tunnels = [...G.planRoad(f.ent, bak.ent).tiles].filter(i => W.ter[i] === MTN).length;
    const t0 = S.stats.tolls || 0;
    run(120);
    const grp = tollGroups();
    // a 4-tile bridge charges, a 3-tile one doesn't
    const water = []; for (let i = 0; i < MW * MH && water.length < 1; i++) {
      const x = i % MW, y = (i / MW) | 0;
      let ok4 = true; for (let k = 0; k < 4; k++) { const j = idx(x + k, y); if (x + k >= MW || W.ter[j] !== WATER || S.road[j]) ok4 = false; }
      if (ok4 && W.ter[idx(x - 1, y)] !== WATER && W.ter[idx(x + 4, y)] !== WATER) water.push(i);
    }
    let long = null, short = null;
    if (water.length) {
      const i = water[0];
      for (let k = 0; k < 4; k++) S.road[i + k] = 1; linkAllAdjacent(); roadsChanged();
      long = tollGroups().fee[tollGroups().grp[i]] || 0;
      S.road[i + 3] = 0; roadsChanged();
      short = tollGroups().grp[i] > 0 ? tollGroups().fee[tollGroups().grp[i]] : 0;
    }
    return { ok, tunnels, tolls: (S.stats.tolls || 0) - t0, today: S.today.toll + S.hist.reduce((a, d) => a + (d.toll || 0), 0), long, short };
  });
  check('tolls: trucks pay at tunnels, a 4-tile bridge charges and a 3-tile one does not', r.tunnels > 0 && r.tolls > 0 && r.today === r.tolls && (r.long === null || (r.long > 0 && r.short === 0)), r);

  // ---- 30. vehicle age and breakdowns
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, gat, road, run, T } = H, S = G.S;
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 4), farm = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3);
    for (const b of [dep, farm, bak]) road(b, mb);
    run(30);
    const young = S.stats.breakdowns || 0;
    for (const t of S.trucks) t.born = S.t - DAY * 80;   // very old trucks
    run(240);
    const old = (S.stats.breakdowns || 0) - young, st = G.buildingStatus(dep).t;
    G.saveGame(); G.loadGame();
    const d2 = G.S.bld.find(b => b.kind === 'depot'), ageLoaded = Math.max(...G.S.trucks.map(vehAge));
    const m0 = G.S.money, ok = renewTrucks(d2), cost = m0 - G.S.money, ageNew = Math.max(...G.S.trucks.map(vehAge));
    return { young, old, ageLoaded: Math.round(ageLoaded), ok, cost, ageNew, st };
  });
  check('breakdowns: new trucks never break down, old ones do; age is saved; renewing resets it', r.young === 0 && r.old > 0 && r.ageLoaded >= 80 && r.ok && r.cost === 3 * 60 && r.ageNew === 0, r);
  r = await pg.evaluate(() => {
    const { G, nearIn, run } = H, S = G.S;
    S.chapter = 2; S.research = { rail: 1 };
    const a = nearIn('station', 120, 58, 1), b = nearIn('station', 140, 58, 2);
    const L = G.buildLink('rail', a, b, G.planLink('rail', a, b));
    L.veh.born = S.t - DAY * 80; L.veh.state = 'go'; L.veh.end = 0;
    let broke = 0; for (let k = 0; k < 400 && !broke; k++) { ageTick(); if (L.veh.broke > S.t) broke = 1; }
    const s0 = L.veh.s; run(1); const stuck = L.veh.s === s0;
    const ok = renewLinkVeh(L);
    return { broke, stuck, ok, age: vehAge(L.veh), broken: L.veh.broke > S.t };
  });
  check('breakdowns: an old train breaks down and stops; renewing fixes it', r.broke && r.stuck && r.ok && r.age === 0 && !r.broken, r);

  // ---- 7. conveyor belts
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, run, T } = H, S = G.S;
    const farm = gat('farm', 'millbrook');
    const noRes = planBelt(farm, farm).reason;
    S.research.conveyors = 1;
    // a bakery 2-4 tiles from the farm
    let bak = null;
    for (let r = 3; r <= 5 && !bak; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { if (bak) break; for (let d = 0; d < 4 && !bak; d++) if (G.canPlace('bakery', farm.x + dx, farm.y + dy, d).ok) bak = G.placeBuilding('bakery', farm.x + dx, farm.y + dy, d); }
    const plan = planBelt(farm, bak);
    const far = planBelt(farm, T('ashford'));
    const L = buildBelt(farm, bak, plan);
    run(60);
    const fed = { wheatIn: bak.inp.wheat || 0, bread: bak.out, made: S.stats.made.bread || 0 };
    const st = G.buildingStatus(farm).msg;
    G.saveGame(); G.loadGame();
    const S2 = G.S, l2 = S2.belts[0], occ = l2 && l2.tiles.every(i => S2.occ[i] === BELT_OCC);
    const f2 = S2.bld.find(b => b.kind === 'farm');
    const m0 = S2.money; G.removeBuilding(f2);
    return { noRes, ok: plan.ok, len: plan.tiles.length, far: far.reason, fed, st, saved: !!l2 && occ, after: S2.belts.length, freed: l2.tiles.every(i => S2.occ[i] === 0) };
  });
  check('belts: a farm feeds a bakery with no trucks; saved; removed with the building', r.noRes.includes('research') && r.ok && r.len <= 6 && !!r.far && (r.fed.made + r.fed.bread + r.fed.wheatIn) > 2 && !r.st.includes('depot') && r.saved && r.after === 0 && r.freed, r);

  r = await pg.evaluate(() => ({ l1: Math.round(DAY / beltTime({ lvl: 1 })), l3: Math.round(DAY / beltTime({ lvl: 3 })) }));
  check('belts keep up with an upgraded source: 24 a day at level 1, 48 at level 3', r.l1 === 24 && r.l3 === 48, r);

  // ---- 8. multi-stop lines
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn, nearT, gat, road, run, T } = H, S = G.S;
    S.chapter = 6; S.research = { rail: 1 };
    const mb = T('millbrook'), wh = T('woolhaven'), sb = T('stonebridge');
    const A = nearIn('station', 120, 60, 1), B = nearIn('station', 150, 70, 2), C = nearIn('station', 196, 76, 6);
    road(A, mb); road(B, wh); road(C, sb);
    road(nearT('depot', 'millbrook', 2, 4), mb); road(nearT('depot', 'woolhaven', -6, 4), wh); road(nearT('depot', 'stonebridge', -6, 4), sb);
    road(gat('farm', 'millbrook'), mb); road(gat('farm', 'millbrook'), mb); road(nearT('bakery', 'millbrook', 4, -3), mb); road(nearT('bakery', 'millbrook', -4, -3), mb);
    const L = G.buildLink('rail', A, B, G.planLink('rail', A, B));
    const noRes = planExtend(L, B, C).reason;
    S.research.multistop = 1;
    const p = planExtend(L, B, C), up0 = G.upkeepPerDay();
    const ok = extendLink(L, B, C, p);
    const up1 = G.upkeepPerDay();
    A.sendQ.bread = 40; for (const x of [A, B, C]) x.fuel = 999; // chapter 6: trains burn coal
    let seenMid = 0;
    for (let k = 0; k < 300; k++) { run(1); if (L.veh.state === 'wait' && L.veh.at === 1) seenMid++; }
    const got = { wh: S.stats.tg['woolhaven:bread'] || 0, sb: S.stats.tg['stonebridge:bread'] || 0 };
    G.saveGame(); G.loadGame();
    const S2 = G.S, L2 = S2.links[0];
    const loaded = { stops: L2.stops.length, stopS: L2.stopS.map(Math.round), poly: Math.round(L2.poly.total) };
    // remove the middle stop: the line joins its neighbours
    const B2 = S2.bld.find(b => b.id === L2.stops[1]);
    const why = removeStop(L2, B2);
    const afterRm = { stops: L2.stops.length, bLinked: B2.link };
    // add a stop in front of the first one
    const D = nearIn('station', 112, 56, 1); road(D, H.T('millbrook'));
    const A2 = S2.bld.find(b => b.id === L2.stops[0]);
    const okF = extendLink(L2, A2, D, planExtend(L2, A2, D));
    const sb0 = S2.stats.tg['stonebridge:bread'] || 0;
    D.sendQ.bread = 30; D.fuel = 999;
    run(300);
    return { noRes, ok, upkeep: [up0, up1], seenMid, got, loaded, why, afterRm, okF, front: L2.stops[0] === D.id, sbMore: (S2.stats.tg['stonebridge:bread'] || 0) - sb0, s: Math.round(L2.veh.s), total: Math.round(L2.poly.total) };
  });
  check('multi-stop: needs research; a 3-stop line serves both far towns and stops in the middle', r.noRes.includes('Multi-stop') && r.ok && r.upkeep[1] > r.upkeep[0] && r.seenMid > 0 && r.got.wh > 0 && r.got.sb > 0, r);
  check('multi-stop: saved with all stops; removing a middle stop and adding one at the front keep it running', r.loaded.stops === 3 && r.why === '' && r.afterRm.stops === 2 && !r.afterRm.bLinked && r.okF && r.front && r.sbMore > 0 && r.s >= 0 && r.s <= r.total, r);

  // ---- 28. road congestion and highways
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, T } = H, S = G.S;
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 6); road(dep, mb);
    const trs = S.trucks.filter(t => t.depot === dep.id);
    // park all trucks on one road tile next to the town and pretend they are driving
    const i = idx(TOWNS[mb.town].x - 2, TOWNS[mb.town].y + 3), x = (i % MW + .5) * TS, y = (((i / MW) | 0) + .5) * TS;
    for (const t of trs) { t.state = 'move'; t.x = x; t.y = y; t.ang = 0; }
    while (S.trucks.filter(t => t.depot === dep.id).length < 6) { const t = G.S.trucks[G.S.trucks.push({ ...trs[0], id: 9999 + G.S.trucks.length }) - 1]; }
    congestTick();
    const slow = congestMult(trs[0]);
    const noRes = planHighway(mb.ent, dep.ent).reason;
    S.research.highways = 1;
    const p = planHighway(i, i + 3), m0 = S.money, built = buildHighway(p), paid = m0 - S.money;
    // point 71: on a highway oncoming trucks have their own lane: half of them drive the other way
    S.trucks.filter(t => t.depot === dep.id).forEach((t, k) => { t.ang = k % 2 ? Math.PI : 0; });
    congestTick();
    const fast = congestMult(trs[0]);
    G.saveGame(); G.loadGame();
    return { reason: p.reason, slow, noRes, built, paid, up: p.up, fast, kept: G.S.road[i] === 2, road: G.S.road[i + 3] };
  });
  check('congestion: a crowded road tile slows trucks, a highway with oncoming traffic does not; needs research; saved', r.slow < 1 && r.noRes.includes('Highways') && r.built && r.paid > 0 && r.fast === 1 && r.kept, r);

  // ---- 71. four-lane roads and fast lanes
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, T } = H, S = G.S;
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 6); road(dep, mb);
    S.research.highways = 1;
    const i = idx(TOWNS[mb.town].x - 2, TOWNS[mb.town].y + 3), x = (i % MW + .5) * TS, y = (((i / MW) | 0) + .5) * TS;
    buildHighway(planHighway(i, i + 3));
    const base = S.trucks.find(t => t.depot === dep.id);
    S.trucks.length = 0;
    for (let k = 0; k < 6; k++) S.trucks.push({ ...base, id: 5000 + k, state: 'move', x, y, ang: 0, cargo: null });
    congestTick(); const hwSame = congestMult(S.trucks[0]);
    const noRes = planLanes(i, i + 3, 'lane4').reason;
    S.research.lanes4 = 1;
    const p4 = planLanes(i, i + 3, 'lane4'), m0 = S.money, b4 = buildLanes(p4), paid4 = m0 - S.money;
    congestTick(); const l4 = congestMult(S.trucks[0]);
    // 13 trucks one way jam even a four-lane road
    for (let k = 6; k < 13; k++) S.trucks.push({ ...base, id: 5000 + k, state: 'move', x, y, ang: 0, cargo: null });
    congestTick(); const l4full = congestMult(S.trucks[0]);
    // fast lane: perishable cargo drives faster and skips the queue; empty trucks don't
    const pf = planLanes(i, i + 3, 'fast'), bf = buildLanes(pf);
    S.trucks[0].cargo = { g: 'fish', n: 4 }; congestTick();
    const fastC = congestMult(S.trucks[0]), fastM = laneMult(S.trucks[0]), slowM = laneMult(S.trucks[1]), slowC = congestMult(S.trucks[1]);
    const un = planLanes(i, i + 3, 'fast');
    G.saveGame(); G.loadGame();
    return { hwSame, noRes, b4, paid4, l4, l4full, bf, fastC, fastM, slowM, slowC, unmark: un.unmark, kept: G.S.road[i] === 3, fastKept: !!(G.S.fast && G.S.fast[i]) };
  });
  check('four-lane roads and fast lanes: one-way crowds slow a highway, a 4-lane road takes twice as many; fast lane speeds express/perishable trucks; saved',
    r.hwSame < 1 && r.noRes.includes('Four-lane') && r.b4 && r.paid4 > 0 && r.l4 === 1 && r.l4full < 1 && r.bf && r.fastC === 1 && r.fastM > 1.2 && r.slowM === 1 && r.slowC < 1 && r.unmark && r.kept && r.fastKept, r);

  // ---- 9. pipelines
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn, run } = H, S = G.S;
    S.chapter = 10; S.research = { pipelines: 1, coldstore: 1 };
    const A = nearIn('pump', 100, 80, 1), B = nearIn('pump', 112, 84, 1);
    const p = G.planLink('pipe', A, B), L = G.buildLink('pipe', A, B, p);
    const railFree = L.tiles.every(i => !S.rail[i]);
    A.sendQ = { milk: 10, bread: 5 }; B.sendQ = { wine: 6 };
    run(30);
    const st = { milkAtB: B.recv.milk || 0, wineAtA: A.recv.wine || 0, breadLeft: A.sendQ.bread || 0, state: L.veh.state };
    G.saveGame(); G.loadGame();
    const L2 = G.S.links[0];
    return { ok: p.ok, cost: p.cost, railFree, st, saved: L2 && L2.type === 'pipe', status: G.buildingStatus(G.S.bld.find(b => b.kind === 'pump')).msg, ext: planExtend(L2, BY.get(L2.b), A).reason };
  });
  check('pipelines: liquids flow both ways without a vehicle, other goods stay, saved', r.ok && r.railFree && r.st.milkAtB >= 10 && r.st.wineAtA >= 6 && r.st.breadLeft === 5 && r.saved, r);

  // ---- 77. pipelines with more than two pumps
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn } = H, S = G.S;
    S.chapter = 10; S.research = { pipelines: 1, coldstore: 1 };
    const A = nearIn('pump', 100, 80, 1), B = nearIn('pump', 112, 84, 1), C = nearIn('pump', 106, 92, 1);
    const L = G.buildLink('pipe', A, B, G.planLink('pipe', A, B));
    const noRes = planExtend(L, B, C).reason;
    S.research.multistop = 1;
    const pl = planExtend(L, B, C), ext = pl.ok && extendLink(L, B, C, pl);
    // nobody asks: milk from the first pump runs to the far end
    A.sendQ = { milk: 6 }; pipeFlow(L, 30);
    const toEnd = C.recv.milk || 0;
    // the middle pump's side asks for wine: wine from the end goes there, not back to the start
    C.sendQ = { wine: 5 }; L.need = [{}, { wine: 5 }, {}]; pipeFlow(L, 30);
    const r1 = { toEnd, wineAtB: B.recv.wine || 0, wineAtA: A.recv.wine || 0, stops: L.stops.length, noRes };
    G.saveGame(); G.loadGame();
    r1.savedStops = G.S.links[0].stops.length;
    r1.panel = (G.select ? 1 : 0);
    return r1;
  });
  check('pipelines: a third pump joins with Multi-stop Lines; liquids go where they are needed, else to the far end; saved', r.noRes.includes('Multi-stop') && r.stops === 3 && r.toEnd === 6 && r.wineAtB === 5 && r.wineAtA === 0 && r.savedStops === 3, r);

  // ---- 29. train fuel
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn, nearT, gat, road, run, T } = H, S = G.S;
    S.chapter = 2; S.research = { rail: 1, metallurgy: 1 };
    const wh = T('woolhaven'), mb = T('millbrook');
    const A = nearIn('station', 120, 60, 1), B = nearIn('station', 140, 60, 2);
    road(A, mb); road(B, wh); road(nearT('depot', 'woolhaven', -6, 4), wh); road(nearT('depot', 'millbrook', 2, 4), mb);
    const L = G.buildLink('rail', A, B, G.planLink('rail', A, B));
    A.sendQ = { bread: 30 };
    run(20);
    const offRuns = L.veh.state === 'go' || sum(B.recv) > 0, offNeed = G.S.bld.includes(B) && needs(B).some(k => k.g === 'coal');
    // chapter 5: fuel on; empty tender, no coal anywhere -> the train crawls instead of stalling
    S.chapter = 5; L.veh.tank = 0; L.veh.state = 'wait'; L.veh.timer = 0; A.sendQ = { bread: 30 }; B.sendQ = {};
    const s0 = L.veh.s; let vtop = 0; for (let i = 0; i < 40; i++) { run(.25); vtop = Math.max(vtop, L.veh.v); }
    const stuck = L.veh.s !== s0 && L.veh.nofuel === 1 && vtop <= linkSpeed(L) * NOFUEL_SPEED + .01 && G.buildingStatus(A).msg.includes('coal');
    const wantsCoal = needs(A).some(k => k.g === 'coal');
    // a coal mine on Woolhaven's side: trucks bring coal to B; give A some directly
    road(H.gat('colliery', 'woolhaven'), wh);
    deliver(A, 'coal', 3, null);
    const aFuel = A.fuel;
    run(240);
    G.saveGame(); G.loadGame();
    const B2 = G.S.bld.find(b => b.kind === 'station' && b.x === B.x && b.y === B.y);
    return { offRuns, offNeed, stuck, wantsCoal, aFuel, moved: L.veh.s !== s0, bFuel: Math.round(B.fuel || 0), tank: L.veh.tank, savedFuel: Math.round(B2.fuel || 0), note: G.S.fuelNote };
  });
  check('train fuel: off before chapter 5; then an empty train crawls at reduced speed, stations ask for it, coal gets it going, saved', r.offRuns && !r.offNeed && r.stuck && r.wantsCoal && r.aFuel === 3 && r.moved && r.bFuel > 0 && r.savedFuel === r.bFuel && r.note === 1, r);

  // ---- 39. endless free play
  r = await pg.evaluate(() => {
    const G = window.__game; G.newGame('free'); H.foundAll(); const S = G.S; S.nextEvent = 1e12;
    const mb = G.townById('millbrook'), T = TOWNS[mb.town], top = T.wants.length;
    mb.lvl = top; mb.pts = 1e6; growHouses(mb); for (const g in GOODS) mb.stock[g] = 5; // point 105: growth needs variety
    deliver(mb, 'bread', 1, null);
    const lvl = mb.lvl, extra = townWants(mb).filter(g => !T.wants[top - 1].includes(g));
    // point 105: a campaign town in chapter 9 grows past its old top too, up to TOWN_MAX
    G.newGame(); H.foundAll(); const c = G.townById('millbrook'); G.S.chapter = 9; G.S.nextEvent = 1e12; c.lvl = top; c.pts = 1e6; for (const g in GOODS) c.stock[g] = 5; deliver(c, 'bread', 1, null);
    const campLvl = c.lvl, campMax = townMaxLvl(c);
    // free play: village sites keep coming after the first nine
    G.newGame('free'); H.foundAll(); G.S.nextEvent = 1e12;
    const keys = [];
    for (let k = 0; k < 14; k++) { const b = spawnVillageSite(); if (!b) break; keys.push(TOWNS[b.town].key); foundVillage(b); }
    const v0 = G.townById('v-' + keys[0]);
    G.saveGame(); G.loadGame();
    return { top, lvl, extra, campLvl, campMax, TOWN_MAX, sites: keys.length, endlessSite: keys.some(k => ENDLESS_SITES.some(e => e.key === k)), saved: G.S.villages.length, pts: [lvlPts(4), lvlPts(5), lvlPts(6)] };
  });
  check('endless free play: towns grow past their top level with new wants; more village sites; campaign towns go to TOWN_MAX', r.lvl > r.top && r.extra.length === r.lvl - r.top && r.campLvl === r.TOWN_MAX && r.campMax === r.TOWN_MAX && r.sites > 9 && r.endlessSite && r.saved === r.sites && r.pts[2] > r.pts[1], r);

  // ---- 45.C vehicle graphics: reefer/long trucks, wagons by cargo, train smoke, night lights
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn, nearT, gat, road, run, T } = H, S = G.S;
    S.chapter = 2; S.research = { rail: 1, reefer: 1, trucks2: 1, trucks3: 1, coldstore: 1 };
    const mb = T('millbrook');
    const A = nearIn('station', 120, 60, 1), B = nearIn('station', 140, 60, 2);
    road(A, mb);
    const L = G.buildLink('rail', A, B, G.planLink('rail', A, B));
    const dep = nearT('depot', 'millbrook', 2, 4); road(dep, mb); road(gat('farm', 'millbrook'), mb);
    dep.reefer = 1;
    run(3);
    L.veh.cargo = { coal: 4, milk: 4, bread: 3 }; L.veh.state = 'go'; L.veh.v = 5;
    L.veh.s = L.stopS[0] + 90; while (L.veh.s < L.stopS[1] && [0, 20, 40, 60].some(d => inMtn(...polyAt(L.poly, L.veh.s - d)))) L.veh.s += 8;
    const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = '';
    const kinds = trainWagons(L.veh).map(wagonKind);
    let puffs = 0; const fx0 = FX.length; for (let i = 0; i < 12; i++) { smokeT = 0; emitSmoke(.3); } puffs = FX.length - fx0;
    const [x, y] = polyAt(L.poly, L.veh.s);
    G.cam.x = x; G.cam.y = y; G.cam.z = G.cam.tz = 3;
    return { kinds, puffs, tl: truckLong(), tx: (dep.x + 1) * 32, ty: (dep.y + 1) * 32 };
  });
  await pg.waitForTimeout(400); await pg.screenshot({ path: 'v_train_day.png', clip: { x: 520, y: 300, width: 400, height: 300 } });
  await pg.evaluate(() => { const S = H.G.S; S.t = S.t - (S.t % DAY) + DAY * .85; });
  await pg.waitForTimeout(400); await pg.screenshot({ path: 'v_train_night.png', clip: { x: 520, y: 300, width: 400, height: 300 } });
  await pg.evaluate(([x, y]) => {
    const G = H.G, S = G.S; S.t = S.t - (S.t % DAY) + DAY * .3; G.cam.x = x; G.cam.y = y + 60; G.cam.z = G.cam.tz = 2;
    // pose two trucks on the road below the depot: a reefer one with milk, a plain one with wheat
    const dep = S.bld.find(b => b.kind === 'depot'), [a, b] = S.trucks.filter(t => t.depot === dep.id);
    Object.assign(a, { state: 'move', x: x - 40, y: y + 90, ang: 0, alpha: 1, cargo: { g: 'milk', n: 6 } });
    if (b) { b.depot0 = b.depot; Object.assign(b, { depot: -1, state: 'move', x: x + 40, y: y + 90, ang: Math.PI, alpha: 1, cargo: { g: 'wheat', n: 8 } }); }
    dep.reefer = 1;
  }, [r.tx, r.ty]);
  await pg.waitForTimeout(400); await pg.screenshot({ path: 'v_trucks.png', clip: { x: 420, y: 250, width: 600, height: 400 } });
  check('vehicle graphics: wagons by cargo (open, tank, van), train smoke, long trucks; draws without errors', r.kinds.join() === 'open,tank,van' && r.puffs > 0 && r.tl === 5 && !errs.length, r);

  // ---- 45.C2 truck lean and dust, 45.B3-B7 building graphics
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, gat, road, run, T } = H, S = G.S;
    const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = '';
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 4), farm = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3);
    for (const b of [dep, farm, bak]) road(b, mb);
    let lean = 0; for (let i = 0; i < 120; i++) { run(.25); for (const tr of S.trucks) lean = Math.max(lean, Math.abs(tr.lean || 0)); }
    // a stalled bakery next to an upgraded one
    const bak2 = nearT('bakery', 'millbrook', -5, -4); road(bak2, mb);
    G.upgradeBuilding(farm); G.upgradeBuilding(farm); G.upgradeBuilding(dep);
    bak2.inp = {}; bak2.state = 'idle';
    const shapes = new Set(); for (const p of mb.plots) shapes.add(houseShape(p, 1));
    const tallLow = mb.plots.filter(p => houseShape(p, 1) === 'tall').length, tallHigh = mb.plots.filter(p => houseShape(p, 3) === 'tall').length;
    // the town levels up: new houses pop in
    const on0 = mb.plots.filter(p => p.on).length; mb.lvl = 2; growHouses(mb, 1);
    const popping = mb.plots.filter(p => p.onR).length;
    G.cam.x = (mb.x + 1) * 32; G.cam.y = (mb.y + 1) * 32; G.cam.z = G.cam.tz = 2.2;
    for (const el of document.querySelectorAll('#goal, #toasts')) el.style.display = 'none';
    return { lean, shapes: [...shapes], tallLow, tallHigh, popping, farmLvl: farm.lvl, scaffold: !!farm.upR, stalled: stalledNow(bak2), working: stalledNow(farm) };
  });
  await pg.waitForTimeout(250); await pg.screenshot({ path: 'v_buildings_pop.png' });
  await pg.waitForTimeout(2200); await pg.screenshot({ path: 'v_buildings.png' });
  await pg.evaluate(() => { const G = H.G, S = G.S, f = S.bld.find(b => b.kind === 'farm'); G.cam.x = (f.x + 4) * 32; G.cam.y = (f.y + 3) * 32; }); await pg.waitForTimeout(250); await pg.screenshot({ path: 'v_buildings2.png' });
  const r2 = await pg.evaluate(() => ({ left: H.G.S.bld.filter(b => b.bornR || b.upR).length }));
  check('truck lean, house shapes, pop-in, level extras, stalled look and scaffolding', r.lean > .05 && r.shapes.length >= 5 && r.tallHigh > r.tallLow && r.popping > 0 && r.farmLvl === 3 && r.scaffold && r.stalled && !r.working && r2.left === 0 && !errs.length, { ...r, ...r2 });

  // ---- 45.E4-E6 previews and highlights, 45.F2-F5 map views
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, gat, road, run, T } = H, S = G.S;
    const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = '';
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 4), farm = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3);
    for (const b of [dep, farm, bak]) road(b, mb);
    run(30);
    const heat = TRAFFIC.size;
    // camera glide: focusOn eases instead of jumping
    G.cam.x = 0; G.cam.y = 0; focusOn(farm); const firstX = G.cam.x;
    for (let i = 0; i < 120; i++) stepCam(1 / 60);
    const glided = firstX === 0 && Math.abs(G.cam.x - (farm.x + farm.w / 2) * 32) < 2;
    G.UIS.sel = dep.id; G.UIS.hover = [bak.x, bak.y];
    G.cam.x = (dep.x + 1) * 32; G.cam.y = (dep.y + 1) * 32; G.cam.z = G.cam.tz = 1;
    return { heat, glided, border: !!lockBorder, iconZ: ICON_Z, hoverB: !!hoverRouteBld() === false };
  });
  await pg.waitForTimeout(300); await pg.screenshot({ path: 'v_select.png', clip: { x: 520, y: 250, width: 400, height: 400 } });
  await pg.keyboard.press('m'); await pg.waitForTimeout(150);
  const ov1 = await pg.evaluate(() => H.G.UIS.overlay);
  await pg.evaluate(() => { const G = H.G; G.cam.z = G.cam.tz = .5; }); await pg.waitForTimeout(300); await pg.screenshot({ path: 'v_traffic.png' });
  await pg.keyboard.press('m'); await pg.waitForTimeout(150);
  const ov2 = await pg.evaluate(() => H.G.UIS.overlay);
  await pg.evaluate(() => { const G = H.G; G.cam.z = G.cam.tz = .25; }); await pg.waitForTimeout(500); await pg.screenshot({ path: 'v_regions.png' });
  await pg.keyboard.press('m'); await pg.waitForTimeout(150);
  const ov3 = await pg.evaluate(() => H.G.UIS.overlay);
  await pg.waitForTimeout(300); await pg.screenshot({ path: 'v_icons.png' });
  // road drag preview, blocked
  const rp = await pg.evaluate(() => { const G = H.G, S = G.S, mb = H.T('millbrook'); G.cam.x = (mb.x + 1) * 32; G.cam.y = (mb.y + 1) * 32; G.cam.z = G.cam.tz = 1; G.UIS.mode = 'road'; const s = idx(mb.x - 3, mb.y + 4), farm = S.bld.find(b => b.kind === 'farm'), g = idx(farm.x, farm.y); G.UIS.plan = G.planRoad(s, g); G.UIS.plan._g = g; return { ok: G.UIS.plan.ok, g }; });
  await pg.waitForTimeout(300); await pg.screenshot({ path: 'v_roadplan.png' });
  await pg.evaluate(() => { H.G.UIS.mode = 'select'; H.G.UIS.plan = null; });
  check('route hover, glide, traffic/region views, icons, road preview draw without errors', r.heat > 0 && r.glided && r.border && rp.ok === false && ov1 === 'traffic' && ov2 === 'regions' && ov3 === null && !errs.length, { ...r, ov1, ov2, ov3, rp });

  // ---- 45.G1-G5 goods icons, money tick-up, tool cursors, themes
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, T } = H, S = G.S;
    const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = '';
    const bak = nearT('bakery', 'millbrook', 4, -3); road(bak, T('millbrook')); bak.inp = { wheat: 2 };
    const icons = Object.keys(GOODS).filter(g => goodIcon(g, 32).getContext('2d').getImageData(0, 0, 32, 32).data.some((v, i) => i % 4 === 3 && v > 0)).length;
    const css = !!document.getElementById('goodIcons');
    G.UIS.mode = 'road'; const cur = toolCursor('road'); G.UIS.mode = 'select';
    const m0 = Math.round(MONEY.shown); S.money += 5000; renderTop(); const m1 = MONEY.shown;
    select(bak.id); renderInspector();
    return { icons, total: Object.keys(GOODS).length, css, cur: !!cur, m0, ticking: m1 < S.money - 1, dots: document.querySelectorAll('#insp .gd[data-g]').length };
  });
  await pg.waitForTimeout(1200);
  const mon = await pg.evaluate(() => ({ shown: Math.round(MONEY.shown), money: Math.round(H.G.S.money), flash: document.getElementById('money').className }));
  await pg.screenshot({ path: 'v_icons_panel.png', clip: { x: 1090, y: 70, width: 350, height: 560 } });
  await pg.click('#btnMenu'); await pg.waitForTimeout(250); await pg.click('#mTheme'); await pg.waitForTimeout(300);
  const th = await pg.evaluate(() => ({ dark: document.body.classList.contains('dark'), saved: localStorage.getItem('lh_theme') }));
  await pg.screenshot({ path: 'v_dark.png' });
  await pg.click('#mTheme'); await pg.waitForTimeout(100); await pg.click('#mTheme'); await pg.waitForTimeout(100);
  const th2 = await pg.evaluate(() => document.body.className);
  await pg.keyboard.press('Escape');
  check('goods icons in panels and badges, money tick-up, tool cursors, dark/contrast themes', r.icons === r.total && r.css && r.cur && r.ticking && r.dots > 0 && mon.shown === mon.money && th.dark && th.saved === 'dark' && !/dark|contrast/.test(th2) && !errs.length, { ...r, mon, th, th2 });

  // ---- 45.G6 research tech tree
  await fresh();
  await pg.evaluate(() => { const S = H.G.S; S.chapter = 4; S.research = { trucks2: 1, rail: 1 }; S.money = 2600; const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = ''; openResearch(); });
  await pg.waitForTimeout(400);
  const rt = await pg.evaluate(() => ({ cols: document.querySelectorAll('#modal .rtree .era').length, cards: document.querySelectorAll('#modal .rc').length, lines: document.querySelectorAll('#modal .rlines path').length, icons: document.querySelectorAll('#modal .rc .rico img, #modal .rc .rico .gd').length, ready: document.querySelectorAll('#modal .rc.ready').length }));
  await pg.screenshot({ path: 'v_research.png' });
  const rid = await pg.evaluate(() => { const b = document.querySelector('#modal .rc.ready [data-r]'); return b && b.dataset.r; });
  if (rid) await pg.click(`#modal [data-r="${rid}"]`);
  await pg.waitForTimeout(150);
  const rj = await pg.evaluate(rid => ({ done: !!H.G.S.research[rid], just: !!document.querySelector('#modal .rc.just') }), rid);
  await pg.evaluate(() => closeModal && closeModal());
  check('research tree: chapter columns, icons, lines between researches, unlock pop', rt.cols >= 9 && rt.cards === await pg.evaluate(() => RESEARCH.length) && rt.lines >= 3 && rt.icons > 20 && rt.ready > 0 && rj.done && rj.just && !errs.length, { ...rt, rid, ...rj });

  // ---- 50. depot service areas, transfer hubs, fleet panel
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, nearIn, gat, road, run, T } = H, S = G.S;
    const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = '';
    S.chapter = 2; S.research = { rail: 1 };
    const mb = T('millbrook'), wh = T('woolhaven');
    const dep = nearT('depot', 'millbrook', 2, 4), f1 = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3), lum = gat('lumber', 'millbrook');
    for (const b of [dep, f1, bak, lum]) road(b, mb);
    // service area (point 92): pick up only at the farm, deliver only to the bakery
    toggleServe(dep, f1, 'from'); toggleServe(dep, bak, 'to');
    const seen = new Set(); for (let i = 0; i < 160; i++) { run(.5); for (const tr of S.trucks) if (tr.depot === dep.id && tr.job) seen.add(tr.job.src + '>' + tr.job.dst); }
    const ok = new Set([f1.id, bak.id]), onlyOk = [...seen].every(p => p === f1.id + '>' + bak.id) && seen.has(f1.id + '>' + bak.id);
    const logsMoved = (S.stats.made.logs || 0) > 0 && lum.out >= 1;
    // a transfer hub on a road network with a line that asks for bread
    const A = nearIn('station', 120, 60, 1), B = nearIn('station', 140, 60, 2);
    road(A, mb); road(B, wh); road(nearT('depot', 'woolhaven', -6, 4), wh);
    const L = G.buildLink('rail', A, B, G.planLink('rail', A, B)); A.fuel = B.fuel = 999;
    const w = nearT('warehouse', 'millbrook', -5, 6); road(w, mb); G.ensureNets(); G.linkDemand();
    const before = needs(w).filter(k => k.g !== '*').length;
    w.hub = 1; const hubN = needs(w).filter(k => k.g !== '*' && A.req[k.g]).map(k => k.g);
    G.saveGame(); G.loadGame();
    const d2 = G.S.bld.find(b => b.kind === 'depot' && b.x === dep.x && b.y === dep.y), w2 = G.S.bld.find(b => b.kind === 'warehouse');
    run(30);
    const rows = fleetRows();
    return { onlyOk, seen: seen.size, logsMoved, req: Object.keys(A.req), before, hubN, savedOnly: (d2.from || []).length + (d2.to || []).length, savedHub: w2.hub, rows: rows.map(x => [x.n, x.st, Math.round(x.u * 100)]) };
  });
  await pg.keyboard.press('f'); await pg.waitForTimeout(300);
  const fl = await pg.evaluate(() => ({ kind: document.getElementById('modal').dataset.kind, trs: document.querySelectorAll('#modal table.fleet tr').length }));
  // live refresh must not re-create the sheet (that replayed its pop-in animation several times a second)
  fl.keep = await pg.evaluate(async () => { const m = document.getElementById('modal'), sh = m.firstElementChild; m._h = 'stale'; await new Promise(r => setTimeout(r, 700)); return m.firstElementChild === sh && m._h !== 'stale'; });
  await pg.screenshot({ path: 'v_fleet.png' });
  await pg.keyboard.press('Escape');
  check('depot service area, transfer hub stocks what lines ask for, fleet panel', r.onlyOk && r.seen >= 1 && (r.req.length === 0 || r.hubN.length > 0) && r.savedOnly === 2 && r.savedHub === 1 && r.rows.length >= 2 && fl.kind === 'fleet' && fl.trs >= 3 && fl.keep && !errs.length, { ...r, fl });

  console.log(errs.length ? errs.join('\n') : 'no errors');
  console.log(fails ? fails + ' FAILED' : 'all passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
