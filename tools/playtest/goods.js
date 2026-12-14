// Workstream B: production and goods (FEATURES.md points 10, 17, 25, 26, 27).
// Each block sets up a small scene in a fresh game and checks one chain or mechanic.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  // a fresh free-play game with every region open and lots of money
  const fresh = () => pg.evaluate(() => { const G = H.G; G.newGame('free'); H.openAll(); G.S.money = 1e6; for (const r of RESEARCH) G.S.research[r.id] = 1; return true; });

  // ---- 10f. water wells
  await fresh();
  let r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H, S = G.S;
    const ks = T('kingsport'); ks.lvl = 3; ks.pts = LVL_PTS[1];
    const w = nearT('well', 'kingsport', -6, -2), d = nearT('depot', 'kingsport', 3, 4);
    const rs = [road(w, ks), road(d, ks)];
    run(60 * 2);
    return { rs, ok: !!w, made: S.stats.made.water || 0, del: S.stats.tg['kingsport:water'] || 0 };
  });
  check('10f: a well pumps water and Kingsport buys it', r.ok && r.made > 5 && r.del > 0, r);

  // ---- 9 hand-off: liquids are tagged for pipelines
  r = await pg.evaluate(() => ['water', 'milk', 'wine'].every(g => GOODS[g].liquid));
  check('10f: water, milk and wine are liquid goods', r);

  // save/load still works with the new goods
  r = await pg.evaluate(() => { const G = H.G; const ok = G.saveGame(); const l = G.loadGame(); return { ok, l: !!l, wells: G.S.bld.filter(b => b.kind === 'well').length }; });
  check('save and load keep the new buildings', r.ok && r.wells === 1, r);

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
