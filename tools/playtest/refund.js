// Point 120: removing anything pays back exactly what was paid for it, and free things pay nothing. Prints PASS/FAIL lines.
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
    const { G } = H; G.setSpeed(0); G.S.money = 100000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed(); H.openAll(); G.S.mode = 'free';
    for (const k of ['highways', 'lanes', 'traffic', 'conveyors', 'rail', 'multistop']) G.S.research[k] = 1;
    let x0 = -1, y0 = -1;
    outer: for (let y = 2; y < MH - 16; y++) for (let x = 2; x < MW - 32; x++) {
      let good = true;
      for (let yy = y; yy < y + 12 && good; yy++) for (let xx = x; xx < x + 28 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || (W.ter[i] !== LAND && W.ter[i] !== HILL) || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { x0 = x; y0 = y; break outer; }
    }
    if (x0 < 0) return { none: true };
    const o = {};
    const net = f => { const m = S.money; const v = f(); return [Math.round(S.money - m), v]; };
    // a road: build then remove every tile, money back to where it was
    const m0 = S.money;
    const p = G.planRoad(idx(x0, y0 + 3), idx(x0 + 10, y0 + 3)); G.buildRoad(p);
    let back = 0; for (const i of p.tiles) back += removeRoad(i);
    o.road = { cost: p.cost, back, same: Math.round(S.money) === Math.round(m0) };
    // highway upgrade comes back too
    const ph = planHighway(idx(x0, y0 + 3), idx(x0 + 6, y0 + 3)); const mh = S.money; buildHighway(ph);
    back = 0; for (const i of ph.tiles) back += removeRoad(i);
    o.hw = { cost: ph.cost, back, same: Math.round(S.money) === Math.round(mh) };
    // a building with an upgrade: full spent back, its entrance stub stays and pays nothing
    G.buildRoad(G.planRoad(idx(x0, y0 + 8), idx(x0 + 20, y0 + 8)));
    const mb = S.money, dep = G.placeBuilding('warehouse', x0 + 20, y0 + 5, 0);
    G.upgradeBuilding(dep);
    const paidB = mb - S.money, ent = dep.ent, entWasRoad = !!S.road[ent];
    const rb = G.removeBuilding(dep);
    o.bld = { paid: Math.round(paidB), spent: dep.spent, back: rb, same: Math.round(S.money) === Math.round(mb) };
    o.stub = { road: !!S.road[ent], free: !!(S.roadFree && S.roadFree[ent]), back: S.road[ent] ? net(() => removeRoad(ent))[0] : -1, entWasRoad };
    // a free town street pays nothing
    const town = S.bld.find(b => b.kind === 'town' && !b.site), st = idx(town.x - 2, town.y + 3);
    o.street = { free: !!(S.roadFree && S.roadFree[st]), back: S.road[st] && !entOf[st] ? net(() => removeRoad(st))[0] : 'skip' };
    // belts: full cost back
    const A = G.placeBuilding('warehouse', x0 + 2, y0 + 9, 2), B = G.placeBuilding('warehouse', x0 + 6, y0 + 9, 2);
    const bp = planBelt(A, B);
    if (bp.ok) { const mm = S.money, l = buildBelt(A, B, bp); const rr = removeBelt(l, true); o.belt = { cost: bp.cost, back: rr, same: Math.round(S.money) === Math.round(mm) }; } else o.belt = { why: bp.reason };
    // a rail line: link cost back when removed, also through removing a station
    const s1 = G.placeBuilding('station', x0 + 2, y0, 0), s2 = G.placeBuilding('station', x0 + 24, y0, 0);
    if (s1 && s2) {
      const lp = G.planLink('rail', s1, s2);
      if (lp.ok) {
        const mm = S.money, L = G.buildLink('rail', s1, s2, lp);
        const rr = removeLink(L); o.rail = { cost: lp.cost, back: rr, same: Math.round(S.money) === Math.round(mm) };
        const mm2 = S.money; G.buildLink('rail', s1, s2, G.planLink('rail', s1, s2));
        const rb2 = G.removeBuilding(s2); o.railBld = { back: rb2, same: Math.round(S.money) === Math.round(mm2 + KINDS.station.cost), links: S.links.length };
        // save/load keeps what a line paid
        const s3 = G.placeBuilding('station', x0 + 24, y0, 0); const L2 = G.buildLink('rail', s1, s3, G.planLink('rail', s1, s3));
        const paid = L2.paid; G.saveGame(); G.loadGame();
        const L3 = G.S.links[0]; o.save = { paid, after: L3 && L3.paid, roadFree: !!G.S.roadFree };
        // multi-stop: add a middle stop, drop it again, then the whole line: what is left matches what was spent on rails
        const a = BY.get(L3.stops[0]), c = BY.get(L3.stops[1]), mid = G.placeBuilding('station', x0 + 13, y0 + 9, 0);
        if (mid) {
          removeLink(G.S.links[0]);
          const mm = S.money; // rebuild as a -> mid -> c
          const L4 = G.buildLink('rail', a, mid, G.planLink('rail', a, mid)); const pe = planExtend(L4, mid, c); extendLink(L4, mid, c, pe);
          const err = removeStop(L4, mid), back = removeLink(G.S.links[0]);
          o.multi = { err, same: Math.round(S.money) === Math.round(mm), links: G.S.links.length, back };
        } else o.multi = { skip: 1 };
      } else o.rail = { why: lp.reason };
    } else o.rail = { noStations: true };
    // junction control: price back
    const S2 = G.S, cx = x0 + 14, cy = y0 + 3;
    G.buildRoad(G.planRoad(idx(cx - 3, cy), idx(cx + 3, cy))); G.buildRoad(G.planRoad(idx(cx, cy - 2), idx(cx, cy + 2)));
    const J = idx(cx, cy), mj = S2.money, why = buildJuncCtl(J, 'tl');
    o.junc = why ? { why } : { back: removeJuncCtl(J), same: Math.round(S2.money) === Math.round(mj) };
    // UI text
    o.wiki = typeof WBYID === 'object' && !!WBYID.removing && /100%/.test(WBYID.removing.body());
    return o;
  });
  console.log(JSON.stringify(r));
  ok(!r.none, 'found free land');
  ok(r.road && r.road.back === r.road.cost && r.road.same, 'removing a road gives back its whole cost', r.road);
  ok(r.hw && r.hw.back === r.hw.cost && r.hw.same, 'removing a highway gives back road + upgrade', r.hw);
  ok(r.bld && r.bld.back === r.bld.paid && r.bld.same, 'demolishing gives back price + upgrade', r.bld);
  ok(r.stub && r.stub.free && r.stub.back === 0, 'the entrance stub left behind pays nothing', r.stub);
  ok(r.multi && (r.multi.skip || (r.multi.err === '' && r.multi.links === 0 && r.multi.same)), 'multi-stop line: dropping a middle stop and the line leaves no money gained', r.multi);
  ok(r.street && (r.street.back === 0 || r.street.back === 'skip') && r.street.free, 'free town street pays nothing', r.street);
  ok(r.belt && r.belt.back === r.belt.cost && r.belt.same, 'removing a belt gives back its cost', r.belt);
  ok(r.rail && r.rail.back === r.rail.cost && r.rail.same, 'removing a line gives back its cost', r.rail);
  ok(r.railBld && r.railBld.same && r.railBld.links === 0, 'removing a station gives back station + line', r.railBld);
  ok(r.save && r.save.paid > 0 && r.save.after === r.save.paid && r.save.roadFree, 'save/load keeps what a line paid', r.save);
  ok(r.junc && r.junc.same && r.junc.back > 0, 'removing traffic lights gives back their price', r.junc);
  ok(r.wiki, 'wiki has the Removing and refunds page with 100%');
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
