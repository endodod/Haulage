// Point 48: late-chapter goals built on combined chains, multi-region links and two transport types.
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
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const r = await pg.evaluate(() => {
    const G = window.__game; G.newGame(); const S = G.S;
    const C = G.CHAPTERS, has = (ci, re) => C[ci].goals.some(g => re.test(g.t));
    const town = id => S.bld.find(b => b.kind === 'town' && TOWNS[b.town].id === id);
    const goal = (ci, re) => C[ci].goals.find(g => re.test(g.t));
    const out = { ch6: has(5, /lanterns/), ch7: has(6, /furniture to Honeyford/), ch8: has(7, /books/), ch9a: has(8, /clocks/), ch9b: has(8, /two kinds/), ch10a: has(9, /3 regions/), ch10b: has(9, /furniture to Kingsport/) };
    const two = goal(8, /two kinds/), three = goal(9, /3 regions/);
    const vr = town('vinerest'), sm = town('saltmere'), ks = town('kingsport'), sd = town('silverdale'), fw = town('fernwick');
    const keep = S.links; S.links = [];
    out.p0 = [two.p(), three.p()];
    S.links.push({ type: 'sea', stops: [sm.id, vr.id] });
    out.p1 = [two.p(), three.p()];
    S.links.push({ type: 'air', stops: [vr.id, ks.id, sd.id] });
    S.links.push({ type: 'sea', stops: [ks.id, sm.id] });
    S.links.push({ type: 'sea', stops: [sm.id, fw.id] }); // does not touch the coast: must not count
    out.p2 = [two.p(), three.p()];
    S.links = keep;
    return out;
  });
  check('chapters 6-10 carry the new combined-chain goals', r.ch6 && r.ch7 && r.ch8 && r.ch9a && r.ch9b && r.ch10a && r.ch10b, r);
  check('two-transport and linked-region goals count correctly', r.p0.join() === '0,0' && r.p1.join() === '1,0' && r.p2.join() === '2,3', r);
  check('no page errors', !errs.length, errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
