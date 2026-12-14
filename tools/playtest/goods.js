// Workstream B: production and goods (FEATURES.md points 10, 17, 25, 26, 27).
// Each block sets up a small scene in a fresh game and checks one chain or mechanic.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 4).join(' | ')));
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

  // ---- 25a. charcoal: coal from logs for a cold town
  await fresh();
  r = await chain('frostholm', 2, 'lumber', 'charcoal', 'coal', 240);
  check('25a: lumber camp -> charcoal burner -> Frostholm gets coal', r.ok && r.got > 0 && (r.made.coal || 0) > 0, { got: r.got, coal: r.made.coal, rs: r.rs });

  // ---- 25b. flax -> linen -> rope; a dock can't reach level 2 without rope
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const fw = T('fernwick');
    let dock = null;
    for (let i = 0; i < MW * MH && !dock; i++) { const x = i % MW, y = (i / MW) | 0; if (W.reg[i] !== 3 || Math.hypot(x - fw.x, y - fw.y) > 30) continue; for (let d = 0; d < 4 && !dock; d++) if (G.canPlace('dock', x, y, d).ok) dock = G.placeBuilding('dock', x, y, d); }
    const before = G.upgradeBuilding(dock);
    const f = gat('flaxfarm', 'fernwick'), l = nearT('linenmill', 'fernwick', 4, -4), rw = nearT('ropewalk', 'fernwick', -6, -4), d = nearT('depot', 'fernwick', 3, 4);
    const rs = [f, l, rw, d, dock].map(b => b ? road(b, fw) : 'missing');
    run(60 * 8);
    const rope = dock.rope || 0, after = G.upgradeBuilding(dock);
    return { rs, before, rope, after, lvl: dock.lvl, made: S.stats.made.rope || 0 };
  });
  check('25b: flax -> linen -> rope; the dock upgrades only once 10 rope arrived', r.before === false && r.rope >= 10 && r.after === true && r.lvl === 2, r);

  // ---- 25c. tar makes ferries faster
  r = await pg.evaluate(() => { const L = { type: 'sea', tarred: 0 }, here = { tar: 2 }; const s0 = linkSpeed(L); chainsDepart(L, here); return { s0, s1: linkSpeed(L), left: here.tar }; });
  check('25c: a ferry leaving with tar uses 1 and sails 25% faster', Math.abs(r.s1 / r.s0 - 1.25) < .01 && r.left === 1, r);
  await fresh();
  r = await chain('woolhaven', 2, 'lumber', null, 'logs', 1, '');
  r = await pg.evaluate(() => { const { nearT, road, run, T } = H, wh = T('woolhaven'); const k = nearT('tarkiln', 'woolhaven', 5, -5); k.inp = { logs: 6, coal: 6 }; road(k, wh); run(60); return H.G.S.stats.made.tar || 0; });
  check('25c: the tar kiln boils logs and coal into tar', r > 0, r);

  // ---- 25d. dairy hides -> tannery -> cobbler -> shoes
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const hf = T('honeyford'); hf.lvl = 3; hf.pts = LVL_PTS[1];
    const dy = gat('dairy', 'honeyford'), tn = nearT('tannery', 'honeyford', 4, -4), cb = nearT('cobbler', 'honeyford', -6, -4), d = nearT('depot', 'honeyford', 3, 4);
    tn.inp = { hides: 8 }; // a head start, so the slow by-product doesn't make the test flaky
    const rs = [dy, tn, cb, d].map(b => b ? road(b, hf) : 'missing');
    run(60 * 10);
    return { rs, hides: S.stats.made.hides || 0, leather: S.stats.made.leather || 0, shoes: S.stats.tg['honeyford:shoes'] || 0 };
  });
  check('25d: the dairy also makes hides -> leather -> shoes for Honeyford', r.hides > 2 && r.leather > 0 && r.shoes > 0, r);

  // ---- 25e. flowers -> dye; a weaver with dye makes fine cloth
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const hf = T('honeyford'); hf.lvl = 4; hf.pts = LVL_PTS[2];
    const fl = gat('flowerfarm', 'honeyford'), dw = nearT('dyeworks', 'honeyford', 4, -4), wv = nearT('weaver', 'honeyford', -6, -4), d = nearT('depot', 'honeyford', 3, 4);
    wv.inp = { wool: 200 };
    const rs = [fl, dw, wv, d].map(b => b ? road(b, hf) : 'missing');
    run(60 * 5);
    return { rs, dye: S.stats.made.dye || 0, fine: S.stats.made.finecloth || 0, sold: S.stats.tg['honeyford:finecloth'] || 0 };
  });
  check('25e: flowers -> dye works -> weaver makes fine cloth, Honeyford buys it', r.dye > 0 && r.fine > 0 && r.sold > 0, r);

  // ---- 25f. herbs + honey -> remedies cure a sick town
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const hf = T('honeyford'); hf.lvl = 2; hf.served = 1; hf.sick = 6; hf.sickD = S.day;
    const hg = gat('herbgarden', 'honeyford'), ap = nearT('apothecary', 'honeyford', 4, -4), d = nearT('depot', 'honeyford', 3, 4);
    ap.inp = { honey: 10 };
    const rs = [hg, ap, d].map(b => b ? road(b, hf) : 'missing');
    const rep0 = S.rep;
    for (let k = 0; k < 40 && hf.sick > 0; k++) run(15);
    return { rs, sick: hf.sick, made: S.stats.made.remedies || 0, rep: S.rep - rep0 };
  });
  check('25f: remedies from herbs and honey cure a sick town', r.sick === 0 && r.made > 0, r);
  r = await pg.evaluate(() => { const S = H.G.S, hf = H.T('honeyford'); hf.sick = 10; hf.sickD = S.day - 6; const rep0 = S.rep; sickTick(); return { sick: hf.sick, rep: S.rep - rep0 }; });
  check('25f: an uncured town costs reputation when the sickness ends', r.sick === 0 && r.rep < 0, r);

  // ---- 25g. clocks for Kingsport level 5, 25h. books
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H, S = G.S;
    const ks = T('kingsport'); ks.lvl = 5; ks.pts = LVL_PTS[3];
    const cm = nearT('clockmaker', 'kingsport', 4, -4), bb = nearT('bookbinder', 'kingsport', -6, -4), d = nearT('depot', 'kingsport', 3, 4);
    cm.inp = { iron: 9, glass: 9, tools: 9 }; bb.inp = { paper: 9, leather: 9 };
    const rs = [cm, bb, d].map(b => b ? road(b, ks) : 'missing');
    run(60 * 2);
    return { rs, clocks: S.stats.tg['kingsport:clocks'] || 0, books: S.stats.tg['kingsport:books'] || 0 };
  });
  check('25g/25h: clockmaker and bookbinder sell clocks and books to Kingsport', r.clocks > 0 && r.books > 0, r);

  // ---- 25i. peat warms a cold town instead of coal
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H, S = G.S;
    const fh = T('frostholm'); fh.stock = {};
    const n0 = (fh.stock.coal || 0);
    deliver(fh, 'peat', 10, null);
    const needPeat = townNeedList(fh).some(o => o.g === 'peat');
    return { coal: fh.stock.coal - n0, needPeat, del: S.stats.del.peat };
  });
  check('25i: 10 peat warms Frostholm like 6 coal, and cold towns ask for peat', Math.abs(r.coal - 6) < .01 && r.needPeat, r);
  r = await pg.evaluate(() => { let n = 0; for (let i = 0; i < MW * MH; i++) if ((W.dep[i] === 17 || W.dep[i] === 18) && W.reg[i] === 3) n++; return n; });
  check('25b/25i: flax fields and peat bogs in the Lakelands', r >= 24, r);

  // ---- 17. a mine runs dry, a forest grows back
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H, S = G.S;
    const mb = T('woolhaven'), m = gat('mine', 'woolhaven'), d = nearT('depot', 'woolhaven', 3, 4), sm = nearT('smelter', 'woolhaven', 4, -4);
    [m, d, sm].forEach(b => road(b, mb));
    const tot = reserveOf(m)[1];
    // use up all but 3 loads, then let it work
    S.dug = S.dug || {}; for (const i of depTiles(m)) S.dug[i] = tileRes(i); S.dug[depTiles(m)[0]] -= 3; m.depl = undefined;
    run(60);
    const st = G.buildingStatus(m);
    G.saveGame(); G.loadGame();
    const m2 = G.S.bld.find(b => b.kind === 'mine');
    return { tot, left: reserveOf(m)[0], state: m.state, msg: st.msg, afterLoad: m2 && depleted(m2) };
  });
  check('17: a mine stops when its deposit runs dry, also after save/load', r.tot >= 300 && r.left === 0 && r.state === 'depleted' && r.afterLoad, r);
  r = await pg.evaluate(() => {
    const { G, gat } = H, S = G.S;
    const l = gat('lumber', 'millbrook');
    S.dug = {}; for (const i of depTiles(l)) S.dug[i] = tileRes(i); l.depl = undefined;
    const dry = depleted(l), before = reserveOf(l)[0];
    for (let k = 0; k < 3; k++) G.dayTick();
    return { dry, before, after: reserveOf(l)[0], working: !depleted(l) };
  });
  check('17: a cut-bare forest grows back while its camp rests', r.dry && r.before === 0 && r.after > 0 && r.working, r);

  // ---- 26. specialisation at level 3
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat, nearT } = H, S = G.S;
    const f1 = gat('farm', 'millbrook'), f2 = gat('farm', 'millbrook'), bk = nearT('bakery', 'millbrook', 6, -6);
    G.upgradeBuilding(f1); G.upgradeBuilding(f1, 'big'); G.upgradeBuilding(f2); G.upgradeBuilding(f2, 'fine');
    G.upgradeBuilding(bk); G.upgradeBuilding(bk, 'eff');
    const sp = [f1.spec, f2.spec, bk.spec, chainsSpeed(f1), chainsSpeed(f2)];
    // efficient: 3 crafts of 2 wheat use 5
    bk.inp = { wheat: 20 }; for (let k = 0; k < 3; k++) chainsConsume(bk);
    // fine goods pay 30% more
    const tr = { cargo: { g: 'wheat', n: 4 } }; fineLoad(f2, tr);
    const tr2 = { cargo: { g: 'wheat', n: 4 } }; fineLoad(f1, tr2);
    // fine wheat into a bakery makes fine bread
    bk.fineIn = 0; bk.inp = { wheat: 10 }; deliver(bk, 'wheat', 4, tr);
    chainsConsume(bk);
    return { sp, wheatLeft: 20 - 5 === 15, used: bk.inp.wheat, fine: tr.cargo.fine, notFine: tr2.cargo.fine || 0, mult: fineMult(tr, 4), fineUse: bk.fineUse };
  });
  check('26: level 3 picks a speciality: big gathers 50% faster, fine sells for 30% more, efficient saves inputs', r.sp[0] === 'big' && r.sp[1] === 'fine' && r.sp[2] === 'eff' && Math.abs(r.sp[3] - 1.5) < .01 && r.fine === 4 && r.notFine === 0 && Math.abs(r.mult - 1.3) < .01 && r.fineUse === 1, r);
  r = await pg.evaluate(() => { const { G } = H, S = G.S, bk = S.bld.find(b => b.kind === 'bakery'); bk.inp = { wheat: 30 }; bk.effN = 0; const w0 = bk.inp.wheat; for (let k = 0; k < 3; k++) chainsConsume(bk); return w0 - bk.inp.wheat; });
  check('26: an efficient bakery uses 5 wheat for 3 batches instead of 6', r === 5, r);
  r = await pg.evaluate(() => { const G = H.G; G.saveGame(); G.loadGame(); return G.S.bld.filter(b => b.spec).map(b => b.spec).sort().join(','); });
  check('26: specialities survive save/load', r === 'big,eff,fine', r);
  r = await pg.evaluate(() => { const G = H.G, b = H.gat('farm', 'ashford'); G.upgradeBuilding(b); G.upgradeBuilding(b); return b.spec; });
  check('26: upgrading without a choice picks the first speciality', r === 'big', r);

  // ---- 27. adjacency bonus
  await fresh();
  r = await pg.evaluate(() => {
    const { G, gat } = H, S = G.S;
    const f = gat('farm', 'millbrook'); let bk = null;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, 1], [1, 2], [1, -2]]) for (let d = 0; d < 4 && !bk; d++) if (G.canPlace('bakery', f.x + dx, f.y + dy, d).ok) bk = G.placeBuilding('bakery', f.x + dx, f.y + dy, d);
    const far = H.nearT('bakery', 'millbrook', 8, 8);
    return { placed: !!bk, near: bk && chainsSpeed(bk), far: chainsSpeed(far) };
  });
  check('27: a bakery touching its farm works 15% faster, one far away doesn’t', r.placed && Math.abs(r.near - 1.15) < .01 && r.far === 1, r);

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
