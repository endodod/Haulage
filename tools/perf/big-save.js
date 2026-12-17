// Perf pass (FEATURES.md): builds a big free-play game (11 towns, ~150 buildings, ~150 trucks) and writes its save to big.json.
// node big-save.js 3 builds every chain and depot pair 3 times (a late game, ~400 buildings) and writes huge.json.
// Run from tools/perf with the game served on :8765.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message + ' ' + (e.stack||'').split('\n')[1]));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => document.querySelector('#modal [data-act="close"]').click());
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/../playtest/lib.js', 'utf8') });
  const N = +process.argv[2] || 1;
  const r = await pg.evaluate(N => {
    const { G, gat, nearT, road, run, T } = H; G.enterFreePlay(1); const S = G.S; S.money = 5e6; H.surveyed();
    for (const id in RBYID) S.research[id] = 1;
    const towns = S.bld.filter(b => b.kind === 'town');
    const chains = [['farm', 'bakery'], ['claypit', 'kiln'], ['lumber', 'sawmill'], ['fishery', null], ['sheep', 'weaver']];
    for (let rep = 0; rep < N; rep++) for (const t of towns) {
      const id = TOWNS[t.town].id;
      const d = nearT('depot', id, 4 + rep * 3, 4 - rep * 2), d2 = nearT('depot', id, -5 - rep * 3, -4 + rep * 2); if (d) road(d, t); if (d2) road(d2, t);
      for (const [gk, mk] of chains) { if (!KINDS[gk]) continue; const g1 = gat(gk, id), g2 = gat(gk, id); const m = mk && KINDS[mk] ? nearT(mk, id, (Math.random() * 12 - 6) | 0, (Math.random() * 12 - 6) | 0) : null; for (const x of [g1, g2, m]) if (x && d) road(x, d); }
      nearT('warehouse', id, 6, -5) && road(S.bld[S.bld.length - 1], t);
    }
    // roads between neighbouring towns
    for (let i = 1; i < towns.length; i++) road(towns[i - 1], towns[i]);
    for (let k = 0; k < 6; k++) { run(DAY); H.upAll(); }
    G.saveGame();
    return { towns: towns.length, bld: S.bld.length, trucks: S.trucks.length, links: S.links.length, roads: S.road.reduce((a, b) => a + (b ? 1 : 0), 0), day: S.day };
  }, N);
  fs.writeFileSync(N > 1 ? 'huge.json' : 'big.json', await pg.evaluate(() => localStorage.getItem(SAVE_KEY)));
  console.log(JSON.stringify(r), 'errors', JSON.stringify(errs.slice(0, 3)));
  await br.close();
})();
