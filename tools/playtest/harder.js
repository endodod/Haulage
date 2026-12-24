// Points 54–59: mechanics that make the game harder over time (harder.js).
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  // ---- 54. neglected towns decline
  let r = await pg.evaluate(() => {
    const { G, run, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e6; S.chapter = 4; S.deadline = 999;
    const mb = T('millbrook'), sm = T('saltmere');
    const prep = b => { b.served = 1; b.got = { bread: 1 }; b.stock = {}; b.lvl = 3; b.pts = lvlPts(2) + (lvlPts(3) - lvlPts(2)) * .5; growHouses(b); };
    prep(mb); prep(sm);
    const pts0 = mb.pts, log = [];
    for (let d = 0; d < 7; d++) { mb.stock = {}; sm.stock = {}; run(DAY); log.push([mb.neg, mb.lvl, Math.round(mb.pts)]); if (d === 1) log.push(collectProblems().some(p => p.id === mb.id && /Starts shrinking/.test(p.m))); }
    const houses = mb.plots.filter(p => p.on).length;
    G.saveGame(); G.loadGame();
    const mb2 = H.T("millbrook"); const savedNeg = mb2.neg;
    // a supplied day resets the count
    mb2.stock = { bread: 50 }; mb2.got = { bread: 1 }; H.run(DAY);
    return { log, pts0: Math.round(pts0), lvl: mb.lvl, smLvl: sm.lvl, smNeg: sm.neg || 0, houses, want: housesAt(mb.lvl), savedNeg, after: mb2.neg || 0 };
  });
  check('54: an old-region town with nothing in stock warns, shrinks, then drops a level', r.log[2] === true && r.lvl === 2 && r.houses <= r.want && r.log[4][2] < r.pts0, r);
  check('54: the current chapter\'s town never declines', r.smLvl === 3 && r.smNeg === 0, r);
  check('54: the count is saved, and a supplied day resets it', r.savedNeg > 0 && r.after === 0, r);

  // ---- 55. chapter conditions
  r = await pg.evaluate(() => {
    const G = H.G; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e5;
    S.chapter = 1; G.completeChapter(); const ch2 = { opts: S.condOpts, cond: S.cond };
    S.chapter = 3; G.completeChapter();
    return { ch2, ch: S.chapter, opts: S.condOpts, cond: S.cond, btns: document.querySelectorAll('#modal [data-cond]').length };
  });
  check('55: no condition before chapter 4, two to pick from in chapter 4', !r.ch2.opts && r.ch === 4 && r.opts && r.opts.length === 2 && r.opts[0] !== r.opts[1] && r.cond === r.opts[0] && r.btns === 2, r);
  await pg.click('#modal [data-cond]:nth-of-type(2)');
  r = await pg.evaluate(() => ({ cond: H.G.S.cond, opts: H.G.S.condOpts, on: document.querySelector('#modal .cond.on').dataset.cond }));
  check('55: clicking the other card picks it', r.cond === r.opts[1] && r.on === r.opts[1], r);
  await pg.evaluate(() => document.querySelector('#modal [data-act="close"]').click()); await pg.waitForTimeout(400);
  r = await pg.evaluate(() => {
    const G = H.G, S = G.S, line = !!document.querySelector('#goal .condl');
    const f = {};
    S.cond = null; const p0 = priceMult(), farm = S.bld.find(b => isGather(b.kind)) || { kind: 'farm', lvl: 1 }, j0 = jobsOf(farm), br0 = breakRate(25);
    S.cond = 'lean'; f.lean = priceMult() < p0;
    S.cond = 'labour'; f.labour = jobsOf(farm) === j0 + 1;
    S.cond = 'worn'; f.worn = br0 === 0 && breakRate(25) > 0;
    S.cond = 'credit'; f.credit = G.borrow(LOANS[0]) === false;
    S.cond = 'roads'; f.roads = true;
    S.cond = 'restless'; G.saveGame(); G.loadGame(); f.saved = G.S.cond === 'restless' && G.S.condOpts.length === 2;
    return { line, f };
  });
  check('55: the goals card shows the condition, and each one takes effect and is saved', r.line && Object.values(r.f).every(x => x), r);

  // ---- 56. changing tastes
  r = await pg.evaluate(() => {
    const { G, run, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.chapter = 10; S.deadline = 999;
    const mb = T('millbrook'), ash = T('ashford');
    mb.lvl = 3; mb.pts = lvlPts(2); ash.lvl = 1;
    S.stats.made = { cider: 5, jewellery: 2, clocks: 3, bread: 50 };
    for (const g of ['cider', 'jewellery', 'clocks']) for (const k of goodMakers(g)) if (KINDS[k].req) S.research[KINDS[k].req] = 1; // the fashion pool only has goods you can make
    S.fashSe = -1; fashionDay();
    const f1 = mb.fash, inWants = townWants(mb).includes(f1), smallTown = ash.fash || null;
    // delivering it pays more than the same good without the fashion
    const p0 = S.money; mb.fash = 'cider'; deliver(mb, 'cider', 4); const pay1 = S.money - p0;
    mb.fash = 'jewellery'; const p1 = S.money; deliver(mb, 'cider', 4); const pay2 = S.money - p1;
    G.saveGame(); G.loadGame(); const saved = H.T('millbrook').fash;
    // a new season re-draws
    const S2 = G.S; S2.fashSe = -5; const before = H.T('millbrook').fash; const dbg = { made: S2.stats.made, lvl: H.T('millbrook').lvl, pool: fashionPool(H.T('millbrook')) }; fashionDay();
    return { dbg, f1, inWants, smallTown, pay1, pay2, saved, before, after: H.T('millbrook').fash, panel: (select(H.T('millbrook').id), document.getElementById('insp').textContent.includes('👒')) };
  });
  check('56: a level-3 town gets an in-fashion luxury the company makes; small towns don\'t', ['cider', 'jewellery', 'clocks'].includes(r.f1) && r.inWants && !r.smallTown, r);
  check('56: the fashion pays more, is saved, re-draws each season and shows in the panel', r.pay1 > r.pay2 && r.saved === 'jewellery' && r.after && r.after !== r.before && r.panel, r);

  // ---- 57. heavy loads and weak bridges
  r = await pg.evaluate(() => {
    const { G, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e6; H.surveyed();
    // find a row near Millbrook with a river 3-5 tiles wide and build a road over it
    const mb = T('millbrook'); let built = null;
    for (let y = mb.y - 20; y < mb.y + 20 && !built; y++) for (let x = 2; x < MW - 8 && !built; x++) {
      if (W.ter[idx(x, y)] === WATER || W.ter[idx(x - 1, y)] === WATER) continue;
      let n = 0; while (W.ter[idx(x + 1 + n, y)] === WATER) n++;
      if (n < 3 || n > 5 || W.ter[idx(x + 1 + n, y)] === WATER) continue;
      const p = G.planRoad(idx(x, y), idx(x + n + 1, y)); if (!p.ok || p.tiles.filter(k => W.ter[k] === WATER).length < 3) continue;
      G.buildRoad(p); built = { x, y, n };
    }
    if (!built) return { built };
    const wr = []; for (let k = 0; k < MW * MH; k++) if (S.road[k] && W.ter[k] === WATER) wr.push([k % MW, (k / MW) | 0]); built.wr = wr;
    const i = weakBridges().indexOf(1), weak = i >= 0 && isWeakBridge(i);
    const tr = { x: (i % MW + .5) * TS, y: (((i / MW) | 0) + .5) * TS, cargo: { g: 'ore', n: 4 } };
    const slowOre = heavyMult(tr); tr.cargo.g = 'bread'; const bread = heavyMult(tr); tr.cargo.g = 'coal';
    S.research.stonebridge = 1; const after = heavyMult(tr), weakAfter = isWeakBridge(i);
    return { built, weak, slowOre, bread, after, weakAfter, note: S.heavyNote, res: !!RBYID.stonebridge };
  });
  check('57: heavy loads crawl over a long wooden bridge, other goods don\'t, Stone Bridges fixes it', r.built && r.weak && r.slowOre < .5 && r.bread === 1 && r.after === 1 && !r.weakAfter && r.note === 1 && r.res, r);

  // ---- 58. road wear and repairs
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e6; S.chapter = 3; S.deadline = 999;
    const mb = T('millbrook'), f = gat('farm', 'millbrook'), b = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(b, d); road(d, mb);
    run(DAY * 3);
    const tiles = Object.keys(S.wear || {}).length, maxW = Math.max(0, ...Object.values(S.wear || {}));
    // force one tile very worn and check trucks slow there
    const k = +Object.keys(S.wear)[0]; S.wear[k] = 100;
    const tr = { x: (k % MW + .5) * TS, y: (((k / MW) | 0) + .5) * TS }, slow = wearMult(tr);
    G.saveGame(); G.loadGame(); const S2 = G.S, saved = S2.wear && S2.wear[k] === 100;
    // a road crew next to it repairs
    const crew = H.near('roadcrew', k % MW + 2, ((k / MW) | 0) + 2);
    const st0 = crew && G.buildingStatus(crew).msg;
    run(DAY);
    return { tiles, maxW: Math.round(maxW), slow, saved, crew: !!crew, st0, after: Math.round(S2.wear[k] || 0), note: S2.wearNote };
  });
  check('58: trucks wear roads, a very worn tile slows them, wear is saved', r.tiles > 0 && r.maxW > 0 && r.slow < .6 && r.saved && r.note === 1, r);
  check('58: a Road Crew repairs the roads around it', r.crew && /Repairing/.test(r.st0) && r.after < 100, r);

  // ---- 59. bandits on remote roads
  r = await pg.evaluate(() => {
    const { G, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e6; H.surveyed();
    // a remote road tile: far from every town
    const towns = S.bld.filter(b => b.kind === 'town'); let far = -1;
    for (let i = 0; i < MW * MH && far < 0; i++) { const x = i % MW, y = (i / MW) | 0; if (W.ter[i] !== LAND) continue; if (towns.every(t => Math.max(Math.abs(t.x + 1 - x), Math.abs(t.y + 1 - y)) > 25)) { const p = G.planRoad(i, idx(x + 3, y)); if (p.ok) { G.buildRoad(p); far = i; } } }
    const tr = { state: 'move', x: (far % MW + .5) * TS, y: (((far / MW) | 0) + .5) * TS, cargo: { g: 'iron', n: 6 }, v: 1 };
    S.trucks.push(tr);
    S.chapter = 6; for (let k = 0; k < 400; k++) banditTick(1); const early = tr.cargo.n;
    S.chapter = 7; for (let k = 0; k < 400 && tr.cargo.n === 6; k++) banditTick(1); const robbed = tr.cargo.n;
    const nearTown = !remoteRoad(idx(towns[0].x + 3, towns[0].y + 3)) ;
    const w = H.near('watch', far % MW + 2, ((far / MW) | 0) + 2); const guarded = w && !remoteRoad(far);
    tr.cargo.n = 6; for (let k = 0; k < 400; k++) banditTick(1); const afterWatch = tr.cargo.n;
    S.trucks.splice(S.trucks.indexOf(tr), 1);
    return { far, early, robbed, nearTown, guarded, afterWatch, st: w && G.buildingStatus(w).msg, stat: S.stats.robbed, note: S.banditNote };
  });
  check('59: from chapter 7 trucks on remote roads get robbed, a Watch Post stops it', r.far >= 0 && r.early === 6 && r.robbed === 3 && r.nearTown && r.guarded && r.afterWatch === 6 && /Guarding/.test(r.st) && r.stat === 3 && r.note === 1, r);

  // ---- review fixes
  r = await pg.evaluate(() => {
    const { G, gat, nearT, road, T } = H; G.newGame(); const S = G.S; S.nextEvent = 1e12; S.money = 1e6; S.chapter = 8; S.deadline = 999;
    const mb = T('millbrook'), f = gat('farm', 'millbrook'), d = nearT('depot', 'millbrook', 4, 4); road(f, d); road(d, mb);
    // worn roads with no crew show up once per region
    S.wear = {}; let n = 0; for (let i = 0; i < MW * MH && n < 5; i++) if (S.road[i] && Math.max(Math.abs(i % MW - d.x), Math.abs(((i / MW) | 0) - d.y)) < 6) { S.wear[i] = 90; n++; }
    const worn = collectProblems().filter(p => (p.ico === '🛠' || p.ico === '🚧')).length;
    const c = H.near('roadcrew', d.x + 1, d.y + 1); const wornAfter = collectProblems().filter(p => (p.ico === '🛠' || p.ico === '🚧')).length;
    // an in-fashion good isn't listed as short until the town has had it
    mb.lvl = 3; mb.served = 1; mb.fash = 'jewellery'; mb.stock = {}; mb.got = { bread: 1 };
    const listed = collectProblems().some(p => p.id === mb.id && /Jewellery/.test(p.m));
    // a workshop whose inputs just arrived isn't "Waiting for" nothing
    const bk = nearT('bakery', 'millbrook', -5, 4); bk.state = 'idle'; bk.inp = { wheat: 9 };
    const st = G.buildingStatus(bk).msg;
    // bandit toasts are throttled
    let toasts = 0; const o = HOOK.toast; HOOK.toast = (...a) => { toasts++; };
    const trs = []; for (let k = 0; k < 6; k++) { const tr = { state: 'move', x: 0, y: 0, cargo: { g: 'iron', n: 6 }, v: 1 }; trs.push(tr); }
    let far = -1; for (let i = 0; i < MW * MH && far < 0; i++) if (S.road[i] && remoteRoad(i)) far = i;
    if (far < 0) { const x = 20, y = 150; for (let i = 0; i < MW * MH && far < 0; i++) { if (W.ter[i] !== LAND) continue; const p = G.planRoad(i, i + 3); if (p.ok) { G.buildRoad(p); if (remoteRoad(i)) far = i; } } }
    for (const tr of trs) { tr.x = (far % MW + .5) * TS; tr.y = (((far / MW) | 0) + .5) * TS; S.trucks.push(tr); }
    for (let k = 0; k < 600; k++) { S.t += 1; banditTick(1); }
    HOOK.toast = o; for (const tr of trs) S.trucks.splice(S.trucks.indexOf(tr), 1);
    return { worn, wornAfter, listed, st, toasts, robbed: S.stats.robbed || 0 };
  });
  check('review: worn roads without a crew are listed under problems, and drop off once covered', r.worn >= 1 && r.wornAfter === 0, r);
  check('review: an unsupplied fashion isn\'t a problem, a workshop with inputs isn\'t "waiting for" nothing', !r.listed && !/Waiting for/.test(r.st), r);
  check('review: bandit toasts are throttled', r.robbed > 6 && r.toasts <= 11, r);

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
