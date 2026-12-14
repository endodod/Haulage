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

  // ---- new deposits sit in their regions
  r = await pg.evaluate(() => {
    const want = { 12: 3, 13: 5, 14: 6, 15: 7, 16: 8 }, out = {};
    for (const d in want) { let n = 0; for (let i = 0; i < MW * MH; i++) if (W.dep[i] === +d && W.reg[i] === want[d]) n++; out[d] = n; }
    return out;
  });
  check('new deposits: orchards, ponds, rock, flowers, silver in their regions', Object.values(r).every(n => n >= 12), r);

  // a small chain near a town: gatherer -> (workshop) -> town, with a depot; returns what the town got
  const chain = (town, lvl, gk, mk, good, secs, setup) => pg.evaluate(([town, lvl, gk, mk, good, secs, setup]) => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const t = T(town); t.lvl = lvl; t.pts = lvl > 1 ? LVL_PTS[lvl - 2] : 0;
    if (setup) (new Function('S', setup))(S);
    const g = gat(gk, town), m = mk ? nearT(mk, town, 4, -4) : null, d = nearT('depot', town, 3, 4);
    const rs = [g, m, d].filter(Boolean).map(b => road(b, t));
    run(secs);
    return { ok: !!g && (!mk || !!m) && !!d, rs, made: S.stats.made, got: S.stats.tg[TOWNS[t.town].id + ':' + good] || 0, gstate: g && g.state, by: g && g.by };
  }, [town, lvl, gk, mk, good, secs, setup || '']);

  // ---- 10a. orchards and cider (summer only)
  await fresh();
  r = await pg.evaluate(() => { const { G, gat, run } = H, S = G.S; const o = gat('orchard', 'fernwick'); S.t = 1; run(2); const spring = o.state; S.t = DAY * SEASON_DAYS + 1; run(2); return { spring, summer: o.state }; });
  check('10a: orchards rest in spring and work in summer', r.spring === 'frozen' && r.summer === 'work', r);
  await fresh();
  await pg.evaluate(() => { H.G.S.t = DAY * SEASON_DAYS + 1; });
  r = await chain('fernwick', 3, 'orchard', 'cidery', 'cider', 120);
  check('10a: orchard -> cider press -> Fernwick buys cider', r.ok && (r.made.fruit || 0) > 4 && r.got > 0, { got: r.got, fruit: r.made.fruit, cider: r.made.cider, rs: r.rs });

  // ---- 10b. ice keeps a warehouse cold
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT } = H, S = G.S; S.research.coldstore = 0;
    const a = nearT('warehouse', 'millbrook', 6, 6), b = nearT('warehouse', 'millbrook', -8, 6);
    a.store = { fish: 20, ice: 6 }; b.store = { fish: 20 };
    for (let k = 0; k < 150; k++) G.spoilTick();
    const need = G.needs ? null : null;
    return { iced: a.store.fish || 0, plain: b.store.fish || 0, ice: a.store.ice };
  });
  check('10b: a warehouse with ice keeps its fish, one without loses some', r.iced === 20 && r.plain < 20, r);
  await fresh();
  r = await chain('frostholm', 2, 'icehouse', null, 'ice', 60, '');
  check('10b: the ice house cuts ice on a frozen pond', r.ok && (r.made.ice || 0) > 3, { ice: r.made.ice, rs: r.rs });

  // ---- 10c. stone -> stonework for Stonebridge
  await fresh();
  r = await chain('stonebridge', 3, 'stonequarry', 'mason', 'stonework', 150);
  check('10c: stone quarry -> mason -> Stonebridge buys stonework', r.ok && r.got > 0, { got: r.got, stone: r.made.stone, rs: r.rs });
  r = await pg.evaluate(() => ['stonebridge', 'silverdale', 'kingsport'].every(t => LANDMARKS[t].goods.stonework > 0));
  check('10c: later landmarks need stonework', r);

  // ---- 10d. beehives make honey and wax; candles for Honeyford
  await fresh();
  r = await chain('honeyford', 3, 'beehive', 'chandler', 'candles', 200);
  check('10d: beehives make honey and wax, the candle maker sells candles to Honeyford', r.ok && (r.made.wax || 0) > 2 && r.got > 0 && (r.made.honey || 0) > 4, { got: r.got, honey: r.made.honey, wax: r.made.wax, rs: r.rs });
  r = await pg.evaluate(() => H.G.S.stats.tg['honeyford:honey'] || 0);
  check('10d: Honeyford also buys the honey', r > 0, r);

  // ---- 10e. silver -> jewellery for Silverdale
  await fresh();
  r = await chain('silverdale', 4, 'silvermine', 'jeweller', 'jewellery', 240);
  check('10e: silver mine -> jeweller -> Silverdale buys jewellery', r.ok && r.got > 0, { got: r.got, silver: r.made.silver, rs: r.rs });

  // ---- 10g. mail between towns
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H, S = G.S;
    const mb = T('millbrook'), af = T('ashford');
    for (const t of [mb, af]) { t.lvl = 2; t.served = 1; }
    const rs = [road(mb, af), road(nearT('depot', 'millbrook', 3, 4), mb)];
    run(60 * 3);
    return { rs, mb: S.stats.tg['millbrook:mail'] || 0, af: S.stats.tg['ashford:mail'] || 0, left: [mb.mail, af.mail] };
  });
  check('10g: towns send mail to each other and each letter pays', r.mb > 0 && r.af > 0, r);
  r = await pg.evaluate(() => { const S = H.G.S; S.research.post = 0; const mb = H.T('millbrook'); mb.mail = 0; H.run(60); return mb.mail; });
  check('10g: no mail before the Post Office research', r === 0, r);

  // ---- 10h. waste -> recycling plant -> bricks
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H, S = G.S;
    const ks = T('kingsport'); ks.lvl = 3; ks.served = 1;
    const rc = nearT('recycler', 'kingsport', 4, -4), d = nearT('depot', 'kingsport', 3, 4);
    const rs = [road(rc, ks), road(d, ks)];
    run(60 * 6);
    return { rs, made: rc.made, waste: ks.waste, bricks: S.stats.tg['kingsport:bricks'] || 0 };
  });
  check('10h: Kingsport makes waste, the recycling plant turns it into bricks', r.made > 0 && r.bricks > 0, r);
  r = await pg.evaluate(() => { const G = H.G, S = G.S, ks = H.T('kingsport'); ks.waste = 30; const rep = S.rep; G.dayTick(); return { before: rep, after: S.rep }; });
  check('10h: a town buried in waste costs reputation', r.after < r.before, r);

  // ---- 25j. spices and tea arrive at the Kingsport market
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const ks = T('kingsport'); ks.lvl = 5; ks.pts = LVL_PTS[3]; ks.served = 1;
    let h = null;
    for (let i = 0; i < MW * MH && !h; i++) { const x = i % MW, y = (i / MW) | 0; if (W.reg[i] !== 10 || Math.hypot(x - ks.x, y - ks.y) > 24) continue; for (let d = 0; d < 4 && !h; d++) if (G.canPlace('harbour', x, y, d).ok) h = G.placeBuilding('harbour', x, y, d); }
    if (!h) return { noHarbour: true };
    const rs = [road(h, ks), road(nearT('depot', 'kingsport', 3, 4), ks)];
    const mh = marketHarbour();
    S.nextImport = 0; importTick();
    const landed = Object.assign({}, h.recv);
    run(60 * 2);
    return { rs, market: mh === h, landed, spices: S.stats.tg['kingsport:spices'] || 0, tea: S.stats.tg['kingsport:tea'] || 0 };
  });
  check('25j: a ship lands spices or tea at the Kingsport market and trucks sell it in town', r.market && (r.spices + r.tea) > 0, r);

  // save/load keeps by-products, mail and waste
  r = await pg.evaluate(() => {
    const G = H.G, ks = H.T('kingsport'); ks.waste = 7; ks.mail = 3;
    G.saveGame(); G.loadGame();
    const k2 = H.T('kingsport');
    return { waste: Math.round(k2.waste), mail: Math.round(k2.mail) };
  });
  check('save and load keep town mail and waste', r.waste === 7 && r.mail === 3, r);

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
