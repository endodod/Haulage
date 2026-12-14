// Region barriers on the big map: which crossings roads, rails, barges, ferries, cable cars, airships and planes can and can't make.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => window.__game.setSpeed(0));
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  const r = await pg.evaluate(() => {
    const { G, nearIn, openAll } = H, S = G.S, out = [];
    S.money = 1e9; openAll();
    const check = (name, got, want) => out.push({ ok: got === want, name, got });
    // a road tile in each region, as close to its centre as possible
    const spot = reg => { const R = REGIONS[reg]; let best = -1, bd = 1e9; for (let i = 0; i < MW * MH; i++) if (W.reg[i] === reg && W.ter[i] === LAND && W.town[i] < 0) { const d = Math.hypot(i % MW - R.cx, ((i / MW) | 0) - R.cy); if (d < bd) { bd = d; best = i; } } return best; };
    const road = (a, b) => G.planRoad(spot(a), spot(b)).tiles.length > 2 && !G.planRoad(spot(a), spot(b)).reason.startsWith('No way');
    // [a, b, road without tunnels, road with tunnels]
    const pairs = [[1, 2, false, true], [1, 3, false, false], [1, 4, false, false], [1, 5, false, false], [2, 5, false, false], [2, 6, false, true], [6, 7, true, true],
      [3, 8, false, false], [5, 8, false, false], [5, 7, false, false], [2, 10, false, false], [6, 10, false, false], [4, 9, false, false], [9, 10, false, false], [3, 4, false, false]];
    for (const [a, b, w0, w1] of pairs) { S.research.tunnels = 0; check(`road ${a}-${b}`, road(a, b), w0); S.research.tunnels = 1; check(`road ${a}-${b} (tunnels)`, road(a, b), w1); }
    S.research = { rail: 1, shipping: 1, cable: 1, aviation: 1 };
    const st = reg => nearIn('station', REGIONS[reg].cx, REGIONS[reg].cy, reg, 30);
    const s = {}; for (const reg of [1, 2, 3, 4, 5, 6, 8, 10]) s[reg] = st(reg);
    const rail = (a, b) => G.planRail(s[a], s[b]).ok;
    for (const [a, b, want] of [[1, 2, true], [2, 6, true], [1, 5, false], [1, 4, false], [1, 3, false], [3, 8, false], [6, 10, false]]) check(`rail ${a}-${b}`, rail(a, b), want);
    // ferries: valley south coast to the harbour coast; cable car up the cliffs north of Millbrook
    const h1 = nearIn('harbour', 96, 108, 1, 20), h2 = nearIn('harbour', 90, 126, 4, 20);
    check('harbours placed', !!(h1 && h2), true);
    if (h1 && h2) check('ferry valley-coast', G.planSea(h1, h2).ok, true);
    const c1 = nearIn('cablecar', 100, 43, 1, 12), c2 = nearIn('cablecar', 100, 31, 5, 12);
    check('cable cars placed', !!(c1 && c2), true);
    if (c1 && c2) check('cable valley-uplands', G.planCable(c1, c2).ok, true);
    // barges: docks on either bank of the lake chain between the valley and the Lakelands
    S.research.barges = 1;
    const d1 = nearIn('dock', 70, 70, 1, 14), d2 = nearIn('dock', 58, 70, 3, 14), d3 = nearIn('dock', 88, 70, 1, 12);
    check('docks placed', !!(d1 && d2 && d3), true);
    if (d1 && d2) check('barge valley-lakelands', G.planSea(d1, d2, true).ok, true);
    if (d2 && d3) check('barge lakelands-valley river (no water link)', G.planSea(d2, d3, true).ok, false);
    if (h1 && d1) check('no dock on the sea coast', G.canPlace('dock', h1.x, h1.y - 3, 0).reason !== '', true);
    // the Silver Peaks gorge: cable cars can't cross it, airships can (up to 40 tiles)
    S.research.airships = 1;
    const g1 = nearIn('cablecar', 30, 47, 3, 12), g2 = nearIn('cablecar', 30, 34, 8, 12);
    check('gorge cable cars placed', !!(g1 && g2), true);
    if (g1 && g2) check('no cable car over the gorge', G.planCable(g1, g2).ok, false);
    const m1 = nearIn('mast', 30, 50, 3, 12), m2 = nearIn('mast', 30, 30, 8, 12), m3 = nearIn('mast', 110, 74, 1, 12);
    check('masts placed', !!(m1 && m2 && m3), true);
    if (m1 && m2) check('airship over the gorge', G.planLink('airship', m1, m2).ok, true);
    if (m2 && m3) check('airship range is capped', G.planLink('airship', m2, m3).ok, false);
    // the Archipelago and the Crown Coast lie across the sea: planes reach both, ferries reach the Crown Coast
    const tw = id => TOWNS.find(T => T.id === id);
    const ap = (id, rad) => { const T = tw(id); return nearIn('airport', T.x, T.y, T.reg, rad || 16); };
    const a1 = ap('millbrook'), a9 = ap('vinerest'), a10 = ap('kingsport');
    check('airfields placed', !!(a1 && a9 && a10), true);
    if (a1 && a9) check('plane valley-archipelago', G.planAir(a1, a9).ok, true);
    if (a9 && a10) check('plane archipelago-crown coast', G.planAir(a9, a10).ok, true);
    const k = tw('kingsport'), h10 = nearIn('harbour', k.x, k.y, 10, 24);
    check('crown coast harbour placed', !!h10, true);
    if (h2 && h10) check('ferry harbour coast-crown coast', G.planSea(h2, h10).ok, true);
    // every town sits in its own region
    for (const T of TOWNS) check(`${T.id} in region ${T.reg}`, W.reg[idx(T.x, T.y)], T.reg);
    return out;
  });
  let bad = 0;
  for (const c of r) { if (!c.ok) bad++; console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.ok ? '' : ' · got ' + c.got)); }
  console.log(errs.join('\n') || 'no errors');
  console.log(bad ? bad + ' failed' : 'all passed');
  await br.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
