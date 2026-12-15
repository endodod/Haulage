// point 97: depot levels 4 and 5; one max-level depot keeps 6 max-level farms feeding 3 max-level bakeries
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => window.__game.setSpeed(0));
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  const r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S; S.money = 1e6; S.research.trucks2 = 1;
    S.nextEvent = 1e12;
    const mb = T('millbrook');
    const farms = [], baks = [];
    for (let i = 0; i < 6; i++) farms.push(gat('farm', 'millbrook'));
    baks.push(nearT('bakery', 'millbrook', 5, -4), nearT('bakery', 'millbrook', 8, -4), nearT('bakery', 'millbrook', 11, -4));
    const dep = nearT('depot', 'millbrook', 3, 5);
    const all = [...farms, ...baks, dep]; const rs = all.map(b => b ? road(b, mb) : 'none');
    for (const b of [...farms, ...baks]) while (b.lvl < 3 && G.upgradeBuilding(b));
    const lv = []; G.upgradeBuilding(dep); G.upgradeBuilding(dep); // level 3 first, for comparison
    // workers: the test is about trucks, so staff every building fully
    const staffAll = () => { for (const b of [...farms, ...baks]) b.staff = 1; };
    dep.to = baks.map(b => b.id); dep.from = farms.map(b => b.id); // only the wheat runs
    const wheatIn = () => baks.reduce((a, b) => a + (b.inp.wheat || 0), 0);
    const rate = farms.reduce((a, b) => a + bldRates(b).out, 0), use = baks.reduce((a, b) => a + (bldRates(b).inp || {}).wheat || 0, 0);
    for (let i = 0; i < 120; i++) { staffAll(); run(.5); for (const b of baks) b.out = 0; }
    const measure = () => {
    const st = {}; let vs = 0, vn = 0;
      let fullT = 0, delivered = 0, n = 0; const made0 = S.stats.made.wheat || 0;
      const t0 = S.t;
      for (let i = 0; i < 240; i++) { staffAll(); run(.5); for (const t of S.trucks) if (t.depot === dep.id) { st[t.state] = (st[t.state] || 0) + 1; if (t.state === 'move') { vs += t.v || 0; vn++; } } for (const b of baks) b.out = 0; fullT += farms.filter(f => f.state === 'full').length / 6; n++; }
      const made = (S.stats.made.wheat || 0) - made0, secs = S.t - t0;
      return { hauled: +(made / secs).toFixed(2), full: +(fullT / n).toFixed(2), vavg: +(vs / Math.max(1, vn)).toFixed(1) };
    };
    const L3 = measure(); while (G.upgradeBuilding(dep)) lv.push(dep.lvl); const L5 = measure();
    return { L3, L5, rs, lv, trucks: S.trucks.filter(t => t.depot === dep.id).length, cap: truckCap(dep), prodPerS: +rate.toFixed(2), bakeryUsePerS: +use.toFixed(2), busy: S.trucks.filter(t => t.depot === dep.id && t.state !== 'home').length, bk: baks.map(b => [b.state, JSON.stringify(b.inp), JSON.stringify(b.resIn), b.staff, b.lvl, b.net]), fm: farms.map(f => [f.state, f.out, f.resOut.wheat || 0, f.net]), dist: farms.map(f => baks.map(b => field(b)[f.ent]).join('/')).join(' '), tsp: +truckSpeed().toFixed(1), TS, jobs: S.trucks.filter(t => t.depot === dep.id).map(t => t.state + (t.job ? t.job.n : '')).join(' ') };
  });
  ok(r.lv.join() === '4,5' && r.trucks === 15 && r.cap === 10, 'a depot upgrades to level 5: 15 trucks carrying 4 more each', r);
  ok(r.L5.hauled >= r.L3.hauled * 1.4 && r.L5.hauled >= r.bakeryUsePerS * .7, 'a level 5 depot hauls far more wheat than level 3 and keeps 3 level 3 bakeries mostly busy', { L3: r.L3, L5: r.L5, use: r.bakeryUsePerS, prod: r.prodPerS });
  const u = await pg.evaluate(() => { const w = H.nearT('warehouse', 'millbrook', -6, 6); let n = 0; while (H.G.upgradeBuilding(w)) n++; const f = H.gat('farm', 'millbrook'); let m = 0; while (H.G.upgradeBuilding(f)) m++; return { wh: w.lvl, whCap: whCap(w), farm: f.lvl }; });
  ok(u.wh === 4 && u.whCap === 150 && u.farm === 3, 'warehouses go to level 4 (150), farms stay at 3', u);
  ok(errs.length === 0, 'no page errors', errs);
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
})();
