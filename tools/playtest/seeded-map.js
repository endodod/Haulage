// point 141: seeded maps. A seed makes a free-play game on a generated map; the same seed gives the same map,
// another seed a different one, towns stand on open ground in their region, a save keeps its map, and the
// campaign returns to the hand-made map.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  const ready = () => pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.goto('http://localhost:8765/index.html'); await ready();
  const sum = () => pg.evaluate(() => {
    let h = 0; for (let i = 0; i < W.ter.length; i++) h = (Math.imul(h, 31) + W.ter[i] * 7 + W.dep[i]) | 0;
    const towns = TOWNS.slice(0, BASE_TOWNS).map(T => {
      let bad = 0; for (let y = T.y; y < T.y + 2; y++) for (let x = T.x; x < T.x + 2; x++) if (W.ter[idx(x, y)] !== LAND || W.reg[idx(x, y)] !== T.reg) bad++;
      return [T.x, T.y, bad];
    });
    const deps = new Set(); for (let i = 0; i < W.dep.length; i++) if (W.dep[i]) deps.add(W.dep[i]);
    return { seed: WSEED, h, towns, kinds: deps.size, mode: __game.S.mode, saved: JSON.parse(localStorage.getItem(SAVE_KEY)).seed };
  });
  const base = await sum();
  ok(base.seed === 0, 'a first game is on the hand-made map', base.seed);
  const startSeed = async (seed, rival) => { await pg.evaluate(([s, r]) => startNew('free', r, s), [seed, rival]); await pg.waitForTimeout(500); await ready(); };
  await startSeed(4242, false);
  const a = await sum();
  ok(a.seed === 4242 && a.mode === 'free' && a.saved === 4242, 'a seeded free game starts and is saved with its seed', { seed: a.seed, mode: a.mode, saved: a.saved });
  ok(a.h !== base.h, 'the generated map differs from the hand-made one');
  ok(a.towns.every(t => !t[2]), 'every town stands on open ground in its own region', a.towns);
  ok(a.kinds === base.kinds, 'every kind of deposit is still on the map', [a.kinds, base.kinds]);
  ok(a.towns.some((t, k) => t[0] !== base.towns[k][0] || t[1] !== base.towns[k][1]), 'towns moved');
  // a reload keeps the same map
  await pg.evaluate(() => { __game.S.money = 12345; saveGame(); }); await pg.reload(); await ready();
  const a2 = await sum();
  ok(a2.h === a.h && a2.seed === 4242 && Math.round(await pg.evaluate(() => __game.S.money)) === 12345, 'a reload loads the save on the same map');
  await startSeed(777, true);
  const b = await sum();
  ok(b.h !== a.h && b.towns.every(t => !t[2]), 'another seed gives another valid map');
  await startSeed(4242, false);
  ok((await sum()).h === a.h, 'the same seed gives the same map again');
  ok(await pg.evaluate(() => seedOf('hello') === seedOf('hello') && seedOf('hello') > 0 && seedOf('17') === 17 && seedOf('') === 0), 'words and numbers both work as seeds');
  // the free-play sheet offers the seed
  await pg.evaluate(() => openFreeMenu());
  ok(await pg.evaluate(() => !!document.getElementById('seedIn') && document.getElementById('seedIn').value === '4242'), 'the free play screen has a seed box with this game’s seed');
  await pg.evaluate(() => closeModal());
  // the campaign goes back to the hand-made map
  await pg.evaluate(() => startNew()); await pg.waitForTimeout(500); await ready();
  const c = await sum();
  ok(c.seed === 0 && c.h === base.h && c.mode === 'campaign', 'a new campaign is on the hand-made map again', { seed: c.seed, mode: c.mode });
  ok(!errs.length, 'no page errors', errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
