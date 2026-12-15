// Point 84: roads only join where the player drags one road into another. Prints PASS/FAIL lines.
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
    const { G } = H; G.setSpeed(0); G.S.money = 50000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed(); H.openAll();
    const T = H.T('millbrook');
    // find an open 8 x 6 patch of land
    let x0 = -1, y0 = -1;
    outer: for (let y = 2; y < MH - 16; y++) for (let x = 2; x < MW - 22; x++) {
      let good = true;
      for (let yy = y; yy < y + 14 && good; yy++) for (let xx = x; xx < x + 20 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { x0 = x; y0 = y; break outer; }
    }
    if (x0 < 0) return { none: true };
    const o = {};
    const drag = (a, b) => { const p = G.planRoad(idx(a[0], a[1]), idx(b[0], b[1])); return p.ok && G.buildRoad(p); };
    // two parallel roads, side by side
    drag([x0, y0 + 1], [x0 + 7, y0 + 1]); drag([x0, y0 + 2], [x0 + 7, y0 + 2]);
    ensureNets();
    o.apart = comp[idx(x0, y0 + 1)] !== comp[idx(x0, y0 + 2)];
    o.noJunc = !isJunc(idx(x0 + 3, y0 + 1)) && !isJunc(idx(x0 + 3, y0 + 2));
    o.noRoute = !canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0);
    // a road dragged next to the end of another one stays apart too
    drag([x0, y0 + 4], [x0 + 3, y0 + 4]);
    // now a road dragged from the top road down across the second road: both join there, and only there
    drag([x0 + 5, y0], [x0 + 5, y0 + 4]);
    ensureNets();
    o.joined = comp[idx(x0, y0 + 1)] === comp[idx(x0, y0 + 2)];
    o.juncAt = isJunc(idx(x0 + 5, y0 + 1)) && isJunc(idx(x0 + 5, y0 + 2));
    o.stillApart = !canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0);
    o.stubApart = !canGo(idx(x0 + 3, y0 + 4), idx(x0 + 3, y0 + 3), 2);
    // dragging over existing roads (no new tiles) links them for free
    const m0 = S.money;
    const p = G.planRoad(idx(x0 + 1, y0 + 1), idx(x0 + 1, y0 + 2)); o.freeLink = p.cost === 0 && newLinks(p.tiles) === 1 && G.buildRoad(p) && S.money === m0 && canGo(idx(x0 + 1, y0 + 1), idx(x0 + 1, y0 + 2), 0);
    // bulldozing drops the links, a road rebuilt there doesn't rejoin by itself
    removeRoad(idx(x0 + 5, y0 + 3));
    o.unlinked = !((S.rc[idx(x0 + 5, y0 + 2)] >> 0) & 1) && !((S.rc[idx(x0 + 5, y0 + 4)] >> 2) & 1);
    // point 92: a building whose entrance touches two roads joins neither; a drag from the entrance picks one
    {
      const K = KINDS.depot, bx = x0 + 1, by = y0 + 6, ex = bx + ((K.w - 1) >> 1), ey = by + K.h, E = idx(ex, ey);
      drag([ex - 2, ey], [ex - 1, ey]); drag([ex + 1, ey], [ex + 2, ey]);
      const b = G.placeBuilding('depot', bx, by, 0);
      o.entPlaced = !!b && b.ent === E;
      o.entNone = !!b && !roadLink(E, 1) && !roadLink(E, 3);
      drag([ex, ey], [ex + 1, ey]); drag([ex, ey], [ex - 1, ey]);
      o.entBoth = roadLink(E, 1) && roadLink(E, 3);
      o.entOnly = entOnly(E, idx(ex + 1, ey)) === 1 && roadLink(E, 3) && !roadLink(E, 1) && !roadLink(idx(ex - 1, ey), 3);
      // one road next to the entrance: joined straight away
      const b2x = bx + K.w + 4, e2x = b2x + ((K.w - 1) >> 1);
      drag([e2x, ey + 1], [e2x, ey + 3]);
      const b2 = G.placeBuilding('depot', b2x, by, 0);
      o.entAuto = !!b2 && roadLink(b2.ent, 0);
    }
    // bug 2026-12-15: a building on its own shows as not connected, and a road dragged up beside its entrance joins it
    {
      const K = KINDS.depot, bx = x0 + 12, by = y0 + 6, b3 = G.placeBuilding('depot', bx, by, 0);
      ensureNets(); o.loneNoNet = !!b3 && b3.net < 0 && buildingStatus(b3).icon === 'link';
      const ex = b3.ent % MW, ey = (b3.ent / MW) | 0;
      drag([ex + 4, ey + 1], [ex, ey + 1]); ensureNets();
      o.besideJoins = roadLink(b3.ent, 0) && b3.net >= 0 && b3.net === comp[idx(ex + 4, ey + 1)];
      // a save where the road was dragged beside the entrance before the fix: joined on load
      const sv = serialize(); const E3 = b3.ent; S.rc[E3] = 0; S.rc[idx(ex, ey + 1)] &= ~(1 << 2); const sv2 = serialize(); deserialize(JSON.parse(JSON.stringify(sv2)));
      o.loadJoins = roadLink(E3, 0); deserialize(JSON.parse(JSON.stringify(sv)));
    }
    // save and load keep the links; old saves without links connect neighbours as before
    const d = serialize();
    deserialize(JSON.parse(JSON.stringify(d))); ensureNets();
    o.saveKeeps = !canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0) && canGo(idx(x0 + 5, y0 + 1), idx(x0 + 5, y0 + 2), 0);
    // a save from point 84 (links, no rcv): entrances join every road next to them, as they did then
    const d84 = JSON.parse(JSON.stringify(d)); delete d84.rcv; deserialize(d84);
    { const K = KINDS.depot, E = idx(x0 + 1 + ((K.w - 1) >> 1), y0 + 6 + K.h); o.save84 = roadLink(E, 1) && roadLink(E, 3); }
    deserialize(JSON.parse(JSON.stringify(d)));
    { const K = KINDS.depot, E = idx(x0 + 1 + ((K.w - 1) >> 1), y0 + 6 + K.h); o.saveEnt = !roadLink(E, 1) && roadLink(E, 3); }
    delete d.rc; deserialize(JSON.parse(JSON.stringify(d))); ensureNets();
    o.oldSave = canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0);
    // town streets are connected from the start
    const tb = S.bld.find(b => b.kind === 'town');
    o.town = tb.net >= 0 && roadLink(tb.ent, 0) && canGo(idx(TOWNS[tb.town].x - 2, TOWNS[tb.town].y + 3), idx(TOWNS[tb.town].x - 1, TOWNS[tb.town].y + 3), 3);
    return o;
  });
  ok(!r.none, 'found open land', r);
  for (const k of ['apart', 'noJunc', 'noRoute', 'joined', 'juncAt', 'stillApart', 'stubApart', 'freeLink', 'unlinked', 'saveKeeps', 'oldSave', 'town', 'entPlaced', 'entNone', 'entBoth', 'entOnly', 'entAuto', 'save84', 'saveEnt', 'loneNoNet', 'besideJoins', 'loadJoins']) ok(r[k], k);
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
