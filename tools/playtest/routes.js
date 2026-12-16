// Point 117: truck routes. A loop of stops (one building, a group, or an area box of one building kind);
// trucks drop what a stop takes (to the neediest member) and pick up what a later stop takes. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const r = await pg.evaluate(() => {
    const { G } = H; G.setSpeed(0); G.S.money = 50000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed(); H.openAll(); G.S.mode = 'free';
    let x0 = -1, y0 = -1;
    outer: for (let y = 2; y < MH - 16; y++) for (let x = 2; x < MW - 28; x++) {
      let good = true;
      for (let yy = y; yy < y + 9 && good; yy++) for (let xx = x; xx < x + 26 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { x0 = x; y0 = y; break outer; }
    }
    if (x0 < 0) return { none: true };
    const o = {};
    const p = G.planRoad(idx(x0, y0 + 5), idx(x0 + 25, y0 + 5)); G.buildRoad(p);
    // north of the road: depot, warehouse 1 (wheat), two bakeries; south: warehouse 2, a third bakery outside the area
    const dep = G.placeBuilding('depot', x0 + 1, y0 + 3, 0);
    const w1 = G.placeBuilding('warehouse', x0 + 5, y0 + 3, 0);
    const bA = G.placeBuilding('bakery', x0 + 11, y0 + 3, 0), bB = G.placeBuilding('bakery', x0 + 14, y0 + 3, 0);
    const w2 = G.placeBuilding('warehouse', x0 + 20, y0 + 6, 2);
    const bC = G.placeBuilding('bakery', x0 + 23, y0 + 3, 0);
    o.placed = !!(dep && w1 && bA && bB && w2 && bC);
    ensureNets();
    o.oneNet = [w1, bA, bB, w2, bC].every(b => b.net === dep.net);
    w1.store.wheat = 60; w1.mode = { wheat: 1 }; w2.mode = { wheat: 0 }; // w2 must not take wheat
    bA.inp.wheat = inCap(bA) - 2; bB.inp.wheat = 0; // B needs wheat far more
    // UI: a new route from the depot panel, stops by clicking, an area by dragging
    select(dep.id); renderInspector(true);
    const nb = document.querySelector('#insp [data-act="rtnew"]'); o.depBtn = !!nb; nb && nb.click();
    const R = S.routes[0];
    o.created = !!R && R.dep === dep.id && G.UIS.mode === 'route' && G.UIS.veh && G.UIS.veh.k === 'route';
    clickTile(w1.x, w1.y);
    rtMapBox(x0 + 10, y0 + 2, x0 + 16, y0 + 4); // covers bakeries A and B, not C
    clickTile(w2.x, w2.y);
    o.stops = R.stops.length === 3 && R.stops[1].t === 'a' && R.stops[1].k === 'bakery';
    o.areaMembers = rtMembers(R.stops[1]).map(b => b.id).sort().join() === [bA.id, bB.id].sort().join();
    const P = rtPlan(R);
    o.plan = { d0: P[0].drop, l0: P[0].load, d1: P[1].drop, l1: P[1].load, d2: P[2].drop, l2: P[2].load };
    o.planOk = P[0].load.includes('wheat') && P[1].drop.includes('wheat') && P[1].load.includes('bread') && P[2].drop.includes('bread') && !P[2].drop.includes('wheat');
    // shift+click a building adds it to the last stop (a group)
    G.UIS.shift = true; clickTile(bC.x, bC.y); G.UIS.shift = false;
    o.group = R.stops.length === 3 && R.stops[2].ids.includes(bC.id) && R.stops[2].ids.length === 2;
    G.UIS.shift = true; clickTile(bC.x, bC.y); G.UIS.shift = false; // and again takes it off
    o.ungroup = R.stops[2].ids.length === 1;
    renderInspector(true);
    const ih = document.getElementById('insp').innerHTML;
    o.panel = /Stops/.test(ih) && /Bakery in an area · 2/.test(ih) && /⬇/.test(ih) && /⬆/.test(ih);
    // every truck of the depot on the route, so free jobs don't muddy the result
    o.maxDefault = !!R.max && rtTrucksFor(R) === S.trucks.filter(t => t.depot === dep.id).length;
    let firstDrop = null, used = 0, enteredOnce = 0;
    for (let k = 0; k < 30 * 150; k++) {
      G.tick(1 / 30);
      for (const t of S.trucks) if (t.route === R.id && t.state === 'unload' && t.rg === null && t.cargo && t.cargo.g === 'wheat' && firstDrop == null) firstDrop = t.rt;
      if (!firstDrop) { const t = S.trucks.find(t => t.route === R.id && t.state === 'unload' && t.cargo && t.cargo.g === 'wheat'); if (t) firstDrop = t.rt; }
      if (S.trucks.some(t => t.route === R.id && t.state === 'move')) enteredOnce = 1;
    }
    o.onRoute = S.trucks.filter(t => t.route === R.id).length;
    o.moved = enteredOnce;
    o.firstDropB = firstDrop === bB.id;
    o.bCgotNone = (bC.inp.wheat || 0) === 0 && (bC.made || 0) === 0;
    o.w2bread = Math.floor(w2.store.bread || 0);
    o.w2noWheat = !(w2.store.wheat >= 1);
    const per = rtPerDay(R); o.per = per;
    o.perOk = per.wheat > 0 && per.bread > 0;
    o.text = S.trucks.filter(t => t.route === R.id).map(rtTruckText).filter(Boolean).length > 0;
    // reservations: nothing left over after the trucks finish
    // switching a good off: no more bread drops at stop 3
    R.stops[2].noDrop = { bread: 1 }; R._plan = null;
    o.offPlan = !rtPlan(R)[2].drop.includes('bread') && rtPlan(R)[2].rawDrop.includes('bread');
    delete R.stops[2].noDrop; R._plan = null;
    // fewer trucks: the extras go back to free jobs
    // the depot grows: an All route takes the new trucks too
    G.upgradeBuilding(dep); H.run(5);
    o.grows = S.trucks.filter(t => t.depot === dep.id).length === LV.trucks[1] && S.trucks.filter(t => t.route === R.id && !t.rquit).length === LV.trucks[1];
    // two All routes on one depot share its trucks
    const Rb = newRoute(dep); Rb.stops = [{ t: 'b', ids: [w1.id] }, { t: 'b', ids: [w2.id] }];
    o.shared = rtTrucksFor(R) + rtTrucksFor(Rb) === LV.trucks[1] && Math.abs(rtTrucksFor(R) - rtTrucksFor(Rb)) <= 1;
    deleteRoute(Rb);
    R.max = 0; R.n = 1; H.run(10);
    o.trimmed = S.trucks.filter(t => t.route === R.id && !t.rquit).length === 1;
    // the routes list
    openRoutes(); const mh = document.getElementById('modal').innerHTML;
    o.list = /Truck routes/.test(mh) && new RegExp(R.name).test(mh);
    closeModal();
    // save / load keeps the route, with building ids mapped
    const data = JSON.parse(JSON.stringify(serialize()));
    o.saved = Array.isArray(data.routes) && data.routes.length === 1 && !('_plan' in data.routes[0]);
    deserialize(data);
    const R2 = S.routes[0], d2 = S.bld.find(b => b.kind === 'depot');
    o.loaded = !!R2 && R2.dep === d2.id && R2.stops.length === 3 && R2.stops[1].t === 'a' && rtMembers(R2.stops[1]).length === 2 && BY.get(R2.stops[0].ids[0]) && BY.get(R2.stops[0].ids[0]).kind === 'warehouse';
    for (let k = 0; k < 30 * 20; k++) G.tick(1 / 30);
    o.runsAfterLoad = S.trucks.some(t => t.route === R2.id);
    // deleting the route frees its trucks
    deleteRoute(R2); H.run(5);
    o.deleted = !S.routes.length && !S.trucks.some(t => t.route);
    o.resClean = S.bld.every(b => Object.values(b.resIn || {}).every(v => v >= -1e-6));
    // leave an example route on screen for the screenshot
    const R3 = newRoute(d2); const ws = S.bld.filter(b => b.kind === 'warehouse'); rtAddStop(R3, ws[0]); rtAddArea(R3, x0 + 10, y0 + 2, x0 + 16, y0 + 4); rtAddStop(R3, ws[1]); R3.n = 2;
    for (let k = 0; k < 30 * 20; k++) G.tick(1 / 30);
    openRouteEditor(R3, true);
    G.cam.x = (x0 + 13) * TS; G.cam.y = (y0 + 5) * TS; G.cam.z = G.cam.tz = 1.1;
    return o;
  });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: __dirname + '/../../v_routes.png' });
  console.log(JSON.stringify(r));
  if (r.none) { ok(false, 'found space'); }
  else {
    ok(r.placed && r.oneNet, 'buildings placed on one road');
    ok(r.depBtn && r.created, 'depot panel starts a new route in edit mode');
    ok(r.stops && r.areaMembers, 'click and drag-box stops; the area covers bakeries A and B only');
    ok(r.planOk, 'plan: wheat picked up at 1, dropped at the bakeries, bread to 3', r.plan);
    ok(r.group && r.ungroup, 'shift+click adds to and takes off the last stop');
    ok(r.panel, 'route panel shows stops, area and drop / pick-up chips');
    ok(r.onRoute > 0 && r.moved, 'trucks drive the route');
    ok(r.firstDropB, 'first wheat goes to the bakery that needs it most');
    ok(r.bCgotNone, 'the bakery outside the area gets nothing');
    ok(r.w2bread > 0 && r.w2noWheat, 'bread reaches the last stop, wheat does not', r.w2bread);
    ok(r.perOk, 'throughput per day counted', r.per);
    ok(r.text, 'route trucks describe what they do');
    ok(r.offPlan, 'switching a drop off changes the plan');
    ok(r.maxDefault && r.grows && r.shared, 'routes use all the depot trucks by default, follow its growth, share between All routes', [r.maxDefault, r.grows, r.shared]);
    ok(r.trimmed, 'fewer trucks: the rest go back to free jobs');
    ok(r.list, 'routes list (G)');
    ok(r.saved && r.loaded && r.runsAfterLoad, 'save and load keep the route');
    ok(r.deleted && r.resClean, 'deleting frees trucks, no reservations left');
  }
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
