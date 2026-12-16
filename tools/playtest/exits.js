// Point 116: workshops can have a separate exit: inputs arrive at the entrance, goods leave from the exit. Prints PASS/FAIL lines.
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
    const { G } = H; G.setSpeed(0); G.S.money = 50000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed(); H.openAll(); G.S.mode = 'free'; // no chapter 99 goals to check while ticking
    let x0 = -1, y0 = -1;
    outer: for (let y = 2; y < MH - 16; y++) for (let x = 2; x < MW - 22; x++) {
      let good = true;
      for (let yy = y; yy < y + 14 && good; yy++) for (let xx = x; xx < x + 20 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { x0 = x; y0 = y; break outer; }
    }
    if (x0 < 0) return { none: true };
    const o = {};
    const drag = (a, b) => { const p = G.planRoad(idx(a[0], a[1]), idx(b[0], b[1])); return p.ok && G.buildRoad(p); };
    drag([x0, y0 + 3], [x0 + 16, y0 + 3]); // road A: inputs
    drag([x0, y0 + 8], [x0 + 16, y0 + 8]); // road B: goods
    const saw = G.placeBuilding('sawmill', x0 + 8, y0 + 5, 2); // entrance north, on road A
    const d1 = G.placeBuilding('depot', x0 + 2, y0, 0), w1 = G.placeBuilding('warehouse', x0 + 12, y0, 0);
    const d2 = G.placeBuilding('depot', x0 + 2, y0 + 10, 2), w2 = G.placeBuilding('warehouse', x0 + 12, y0 + 10, 2);
    o.placed = !!(saw && d1 && w1 && d2 && w2);
    ensureNets();
    o.twoNets = saw.net === d1.net && d2.net === w2.net && d1.net !== d2.net;
    o.noExitYet = !hasExit(saw) && entOut(saw) === saw.ent && saw.net2 === saw.net;
    // where an exit can go
    o.whyCorner = exitWhy(saw, idx(x0 + 7, y0 + 4)) !== '';
    o.whyEnt = exitWhy(saw, saw.ent) !== '';
    o.whyOther = exitWhy(d1, idx(d1.x, d1.y + 2)) !== ''; // only workshops
    const E2 = idx(x0 + 9, y0 + 7);
    o.whyOk = exitWhy(saw, E2) === '';
    // UI: the panel button starts exit mode, a click on the tile places it
    G.UIS.sel = null; select(saw.id); renderInspector(true);
    const btn = document.querySelector('#insp [data-act="exit"]'); o.btn = !!btn && /exit/i.test(btn.textContent);
    btn && btn.click();
    o.mode = G.UIS.mode === 'exit' && G.UIS.exitFor === saw.id;
    clickTile(x0 + 7, y0 + 4); // a corner: refused
    o.cornerRefused = !hasExit(saw) && G.UIS.mode === 'exit';
    clickTile(x0 + 9, y0 + 7);
    o.placedExit = saw.ent2 === E2 && G.UIS.mode === 'select' && entOf[E2] === saw.id && roadLink(E2, 0);
    ensureNets();
    o.exitNet = saw.net === d1.net && saw.net2 === d2.net;
    o.inBoth = netBuildings(d1.net).includes(saw) && netBuildings(d2.net).includes(saw);
    o.panel = /Move exit/.test(document.getElementById('insp').innerHTML);
    // goods: logs in warehouse 1 (road A), planks to warehouse 2 (road B)
    w1.store.logs = 30; w2.mode = { planks: 2 };
    saw.out = prodCap(saw);
    let srcEnd = 0, srcWrong = 0, dstEnd = 0, dstWrong = 0;
    for (let k = 0; k < 30 * 80; k++) {
      G.tick(1 / 30);
      for (const tr of S.trucks) if (tr.state === 'move' && tr.path && tr.job && !tr.pending) {
        const last = tr.path.tiles[tr.path.tiles.length - 1];
        if (tr.goal === 'src' && tr.job.src === saw.id) { if (last === E2) srcEnd++; else srcWrong++; }
        if (tr.goal === 'dst' && tr.job.dst === saw.id) { if (last === saw.ent) dstEnd++; else dstWrong++; }
      }
    }
    o.inputsIn = (saw.inp.logs || 0) + saw.made > 0 || (w1.store.logs || 0) < 30;
    o.planksOut = (w2.store.planks || 0) > 0;
    o.routes = { srcEnd, srcWrong, dstEnd, dstWrong };
    o.statusOk = buildingStatus(saw).t !== 'bad';
    // save and load keep the exit
    const sv = serialize(); deserialize(JSON.parse(JSON.stringify(sv))); ensureNets();
    const s2 = S.bld.find(b => b.kind === 'sawmill');
    o.loadKeeps = !!s2 && s2.ent2 === E2 && entOf[E2] === s2.id && s2.net2 !== s2.net && s2.net2 >= 0;
    // move the exit to a tile with no road: warns until it joins one
    const E3 = idx(x0 + 10, y0 + 6);
    o.moveOk = setExit(s2, E3) === '' && s2.ent2 === E3 && entOf[E2] === 0;
    ensureNets();
    o.unjoinedWarn = s2.net2 < 0 && /exit/i.test(buildingStatus(s2).msg);
    // back to one shared entrance: the bare exit tile goes away, goods leave by the entrance again
    dropExit(s2); ensureNets();
    o.dropped = !hasExit(s2) && !S.road[E3] && entOf[E3] === 0 && s2.net2 === s2.net && entOut(s2) === s2.ent;
    return o;
  });
  for (const k in r) ok(r[k] === true || (k === 'routes' && r.routes.srcEnd > 0 && r.routes.dstEnd > 0 && !r.routes.srcWrong && !r.routes.dstWrong), k, r[k] === true ? undefined : r[k]);
  await pg.evaluate(() => { const { G } = H; const s = G.S.bld.find(b => b.kind === 'sawmill'); select(s.id); setExit(s, s.ent + MW * 3 + 1); G.cam.x = G.cam.tx = (s.x + 1) * TS; G.cam.y = (s.y + 1) * TS; G.cam.z = G.cam.tz = 1.6; });
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: __dirname + '/../../v_exits.png' });
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
