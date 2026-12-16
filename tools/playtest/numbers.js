// point 111: depots share one colour, warehouses another; each carries a number (#1, #2 ...) shown on the map and in panels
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
    const { G, nearT } = H, S = G.S; S.money = 1e6; S.nextEvent = 1e12;
    const d1 = nearT('depot', 'millbrook', 3, 5), d2 = nearT('depot', 'millbrook', 7, 5), d3 = nearT('depot', 'millbrook', 11, 5);
    const w1 = nearT('warehouse', 'millbrook', 3, 9), w2 = nearT('warehouse', 'millbrook', 7, 9);
    const out = { cols: [d1, d2, d3].map(d => d.color), nums: [d1, d2, d3].map(d => d.num), wnums: [w1, w2].map(w => w.num) };
    G.removeBuilding(d2);
    const d4 = nearT('depot', 'millbrook', 7, 5); out.reuse = d4 && d4.num;
    const tc = new Set(S.trucks.map(t => (G.BY.get(t.depot) || {}).color)); out.truckCols = [...tc];
    select(d3.id); const n = document.querySelector('#insp .ih .n'); out.title = n ? n.textContent : ''; select(null);
    G.saveGame(); G.loadGame();
    out.after = S.bld.filter(b => b.kind === 'depot' || b.kind === 'warehouse').map(b => b.kind[0] + b.num).sort();
    out.afterCol = [...new Set(S.bld.filter(b => b.kind === 'depot').map(b => b.color))];
    return out;
  });
  ok(r.cols.every(c => c === r.cols[0]), 'all depots share one colour', r.cols);
  ok(r.nums.join() === '1,2,3', 'depots numbered 1, 2, 3', r.nums);
  ok(r.wnums.join() === '1,2', 'warehouses numbered on their own', r.wnums);
  ok(r.reuse === 2, 'a new depot takes the freed number', r.reuse);
  ok(r.truckCols.length === 1, 'trucks share the depot colour', r.truckCols);
  ok(r.after.join() === 'd1,d2,d3,w1,w2', 'numbers survive save and load', r.after);
  ok(r.afterCol.length === 1, 'one depot colour after load', r.afterCol);
  ok(/Truck Depot #3/.test(r.title), 'panel title shows the number', r.title);
  ok(!errs.length, 'no page errors', errs);
  await br.close();
  process.exit(fails ? 1 : 0);
})();
