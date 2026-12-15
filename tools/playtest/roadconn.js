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
    const { G } = H; G.setSpeed(0); G.S.money = 50000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed();
    const T = H.T('millbrook');
    // find an open 8 x 6 patch of land
    let x0 = -1, y0 = -1;
    outer: for (let y = T.y + 6; y < T.y + 30; y++) for (let x = T.x - 20; x < T.x + 20; x++) {
      let good = true;
      for (let yy = y; yy < y + 6 && good; yy++) for (let xx = x; xx < x + 8 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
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
    // save and load keep the links; old saves without links connect neighbours as before
    const d = serialize();
    deserialize(JSON.parse(JSON.stringify(d))); ensureNets();
    o.saveKeeps = !canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0) && canGo(idx(x0 + 5, y0 + 1), idx(x0 + 5, y0 + 2), 0);
    delete d.rc; deserialize(JSON.parse(JSON.stringify(d))); ensureNets();
    o.oldSave = canGo(idx(x0 + 3, y0 + 1), idx(x0 + 3, y0 + 2), 0);
    // town streets are connected from the start
    const tb = S.bld.find(b => b.kind === 'town');
    o.town = tb.net >= 0 && canGo(idx(TOWNS[tb.town].x - 2, TOWNS[tb.town].y + 3), idx(TOWNS[tb.town].x - 1, TOWNS[tb.town].y + 3), 3);
    return o;
  });
  ok(!r.none, 'found open land', r);
  for (const k of ['apart', 'noJunc', 'noRoute', 'joined', 'juncAt', 'stillApart', 'stubApart', 'freeLink', 'unlinked', 'saveKeeps', 'oldSave', 'town']) ok(r[k], k);
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
