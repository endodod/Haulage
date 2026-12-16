// Economy and towns: saturation, Kingsport market, loans, chained requests, happiness,
// pollution and tree belts, workers, founding villages, and their save/load.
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
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  // ---- 14. saturation
  let r = await pg.evaluate(() => {
    H.foundAll(); // point 118
    const { G, T, run } = H, S = G.S; S.money = 1e6;
    const mb = T('millbrook'); const pay = () => { const m = S.money; deliver(mb, 'bread', 1, null); return S.money - m; };
    const p0 = pay(); for (let k = 0; k < 6; k++) deliver(mb, 'bread', 10, null);
    const p1 = pay(), f1 = satFactor(mb, 'bread');
    G.saveGame(); G.loadGame(); const mb2 = T('millbrook'), fLoad = satFactor(mb2, 'bread');
    run(60 * 3.2); const f2 = satFactor(T('millbrook'), 'bread');
    return { p0, p1, f1: +f1.toFixed(2), fLoad: +fLoad.toFixed(2), f2: +f2.toFixed(2) };
  });
  check('flooding a town lowers the price (floor 40%)', r.p1 < r.p0 && r.f1 >= .4 && r.f1 < .7, r);
  check('saturation survives save/load and recovers over ~3 days', Math.abs(r.fLoad - r.f1) < .01 && r.f2 > .97, r);

  // ---- 16. Kingsport export market
  r = await pg.evaluate(() => {
    const { G, nearIn, gat, road, run, T } = H, S = G.S;
    S.money = 1e6; S.chapter = 10; S.research.shipping = 1; G.ensureNets();
    const kp = T('kingsport');
    let h = null;
    for (let y = 118; y < 152 && !h; y++) for (let x = 200; x < 236 && !h; x++) for (let d = 0; d < 4 && !h; d++) if (Math.hypot(x - kp.x, y - kp.y) <= 15 && G.canPlace('harbour', x, y, d).ok) h = G.placeBuilding('harbour', x, y, d);
    if (!h) return { noHarbour: true };
    const m0 = S.money, mp = G.marketPrice('wheat'); deliver(h, 'wheat', 10, null);
    const got = S.money - m0;
    // trucks bring surplus from a farm in the region
    const farm = gat('farm', 'kingsport'), dep = nearIn('depot', h.x + 3, h.y + 3, 10);
    const rr = [road(farm, h), road(dep, h)];
    const ex0 = S.stats.exported; run(60 * 3);
    // weekly random walk
    const f0 = JSON.stringify(S.market.f); S.day += 7; marketWeek(); const f1 = S.market.f;
    const inRange = Object.values(f1).every(f => f >= .6 && f <= 1.6);
    select(h.id); renderInspector(true);
    const panel = document.getElementById('insp').textContent.includes('Kingsport market');
    return { isMarket: G.isMarket(h), got, mp, rr, exported: S.stats.exported - ex0, changed: f0 !== JSON.stringify(f1), inRange, panel };
  });
  check('harbour near Kingsport sells any good at the weekly price', r.isMarket && r.got === r.mp * 10, r);
  check('trucks haul surplus to the market', r.exported > 0, r);
  check('market prices change weekly within 60-160% and the panel shows them', r.changed && r.inRange && r.panel, r);

  // ---- 20. loans
  r = await pg.evaluate(() => {
    const { G } = H, S = G.S; S.money = 1000; S.debt = 0;
    G.borrow(5000); const after = S.money, debt = S.debt;
    const m0 = S.money; G.dayTick(); const interest = m0 - S.money + 0;
    const lastHist = S.hist[S.hist.length - 1];
    G.saveGame(); G.loadGame(); const dLoad = G.S.debt;
    G.S.money = 1e5; G.repay(); 
    return { after, debt, interest: G.S.stats.interest, histDebt: lastHist.debt, dLoad, debtAfter: G.S.debt, tooMuch: G.borrow(10000) && G.borrow(10000) && G.borrow(2000) };
  });
  check('borrow, interest, save/load and repay', r.after === 6000 && r.debt === 5000 && r.interest >= 50 && r.histDebt === 5000 && r.dLoad === 5000 && r.debtAfter === 0, r);
  check('total debt is capped', r.tooMuch === false, r);

  // ---- 21. chained requests
  r = await pg.evaluate(() => {
    const { G, T } = H, S = G.S; S.debt = 0;
    S.offers.length = 0; S.contracts.length = 0;
    for (const C of STORY_CHAINS) S.chains[C.id] = C.id === 'mill' ? 0 : 9;
    T('millbrook').served = 1; S.stats.made.planks = 5;
    const ok = chainOffer(); const o = S.offers.find(x => x.chain);
    G.acceptOffer(o.id); const c = S.contracts.find(x => x.chain);
    c.got = c.n; contractTick();
    const next = S.offers.find(x => x.chain);
    G.saveGame(); G.loadGame();
    const keep = G.S.offers.find(x => x.chain);
    return { ok, first: o.chain, next: next && next.chain, g: next && next.g, saved: keep && keep.chain, chains: G.S.chains.mill };
  });
  check('a finished chain step offers the next one, saved', r.ok && r.next && r.next.step === 1 && r.g === 'bricks' && r.saved && r.saved.step === 1 && r.chains === 1, r);
  r = await pg.evaluate(() => {
    const { G, T } = H, S = G.S;
    const o = S.offers.find(x => x.chain); G.acceptOffer(o.id);
    const mb = T('millbrook'); // bricks aren't on a level-1 Millbrook's list: the contract still makes trucks bring them
    const need = townNeedList(mb).find(t => t.g === 'bricks');
    return { need: need && need.n, lvl: mb.lvl };
  });
  check('contract goods the town does not want are still requested', r.need > 0, r);

  // ---- 22. happiness
  r = await pg.evaluate(() => {
    const { G, T } = H, S = G.S;
    S.research.metallurgy = 1; // tools must be makeable to count (point 91)
    const w = T('woolhaven'); w.lvl = 2; w.stock = { bread: 5 }; const h1 = G.happiness(w);
    const p0 = w.pts; deliver(w, 'bricks', 0.0001, null); w.stock = { bread: 5 };
    const a = w.pts; deliver(w, 'bread', 4, null); const gainOne = w.pts - a;
    w.stock = { bread: 5, bricks: 5, planks: 5, tools: 5 }; const h4 = G.happiness(w);
    const b = w.pts; deliver(w, 'bread', 4, null); const gainAll = w.pts - b;
    select(w.id); renderInspector(true);
    return { h1, h4, gainOne, gainAll, panel: document.getElementById('insp').textContent.includes('Happiness') };
  });
  check('variety makes towns grow faster and shows a face', r.h1 === .25 && r.h4 === 1 && r.gainAll > r.gainOne * 1.3 && r.panel, r);

  // ---- 24. pollution and tree belts
  r = await pg.evaluate(() => {
    const { G, T, near } = H, S = G.S; S.money = 1e6;
    const mb = T('millbrook'); const n0 = G.pollutersNear(mb).length;
    const kiln = near('kiln', mb.x + 7, mb.y - 4);
    const n1 = G.pollutersNear(mb).length, m1 = pollMult(mb);
    const park = near('park', kiln.x - 1, kiln.y);
    const n2 = G.pollutersNear(mb).length;
    G.saveGame(); G.loadGame();
    const n3 = G.pollutersNear(T('millbrook')).length, parks = G.S.bld.filter(b => b.kind === 'park').length;
    return { n0, n1, m1, n2, n3, park: !!park, road: park ? G.S.road[idx(park.x, park.y + 1)] : null, parks };
  });
  check('a kiln near a town pollutes, a tree belt cancels it', r.n1 === r.n0 + 1 && r.m1 < 1 && r.n2 === r.n0 && r.n3 === r.n0 && r.parks >= 1, r);

  // ---- 23. workers
  r = await pg.evaluate(() => {
    const { G, T, gat } = H, S = G.S; S.money = 1e6;
    const f = gat('farm', 'millbrook'); G.assignWorkers();
    const near = { staff: f.staff, from: f.wfrom };
    // a farm with no town within reach (put Millbrook and Ashford out of reach by locking them for a moment)
    const towns = S.bld.filter(b => b.kind === 'town');
    const ch = S.chapter; S.chapter = 0; // every region closed: no town supplies workers (a town site's settlers would, point 118)
    G.assignWorkers(); const alone = f.staff, mult = staffMult(f);
    S.chapter = ch; G.assignWorkers();
    select(f.id); renderInspector(true);
    return { near, alone, mult, panel: document.getElementById('insp').textContent.includes('Workers') };
  });
  check('buildings near a town are staffed, unstaffed ones work at half speed', r.near.staff === 1 && r.alone === 0 && r.mult === .5 && r.panel, r);

  // ---- 19. founding a village
  r = await pg.evaluate(() => {
    const { G, run } = H; let S = G.S;
    const nT = TOWNS.length;
    const b = G.spawnVillageSite('oakhollow');
    if (!b) return { noSite: true };
    const site = !!b.site, needs = townNeedList(b).map(t => t.g + t.n).join(',');
    deliver(b, 'bricks', 40, null); deliver(b, 'planks', 40, null); deliver(b, 'tools', 10, null);
    const founded = !b.site, houses = b.plots.filter(p => p.on).length;
    for (let k = 0; k < 60; k++) { b.stock = { bread: 5, planks: 5 }; deliver(b, 'bread', 1, null); }
    const lvl = b.lvl;
    G.saveGame(); G.loadGame(); S = G.S;
    const v = S.bld.find(x => x.kind === 'town' && TOWNS[x.town].key === 'oakhollow');
    return { nT, site, needs, founded, houses, lvl, after: v && { lvl: v.lvl, name: TOWNS[v.town].name, site: v.site, plots: v.plots.length, n: TOWNS.length } };
  });
  check('a village site can be founded, grows, and survives save/load', r.site && r.founded && r.houses > 0 && r.lvl >= 2 && r.after && r.after.lvl === r.lvl && r.after.n === r.nT + 1 && !r.after.site, r);
  r = await pg.evaluate(() => {
    const { G } = H;
    G.newGame(); H.foundAll(); const n = TOWNS.length, S = G.S;
    S.chapter = 8; for (let k = 0; k < 3; k++) H.run(1.1);
    const sites = S.bld.filter(b => b.site && TOWNS[b.town].village).length;
    return { n, sites };
  });
  check('a new game drops old villages; chapter 8 brings a site', r.n === 11 && r.sites === 1, r);

  // ---- ledger shows loans
  r = await pg.evaluate(() => { H.G.openLedger(); const t = document.getElementById('modal').textContent; closeModal(); return t.includes('Loans'); });
  check('ledger shows the loans card', r);

  // ---- 49. finances that matter later
  r = await pg.evaluate(() => {
    const { G, nearT, gat, road, run, T } = H; G.newGame(); H.foundAll(); const S = G.S; S.money = 1e6; S.nextEvent = 1e12;
    // stepped loan interest
    const i5 = loanInterest(5000), i10 = loanInterest(10000), i20 = loanInterest(20000);
    // upkeep surcharge only past the free size
    const m0 = netUpkeepMult();
    const mb = T('millbrook'), dep = nearT('depot', 'millbrook', 2, 4), farm = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3), lum = gat('lumber', 'millbrook');
    for (const b of [dep, farm, bak, lum]) road(b, mb);
    const fake = new Set(); for (let k = 0; k < 190; k++) { const id = S.nextId++; fake.add(id); S.trucks.push({ id, depot: dep.id, state: 'home', x: 0, y: 0, ang: 0, cargo: null, born: S.t }); }
    const mBig = netUpkeepMult(), assets = netAssets();
    S.trucks = S.trucks.filter(t => !fake.has(t.id));
    // a quarter of hauling bread and logs: the report lists bread (sold) and logs (made, unsold)
    let rep = null; for (let k = 0; k < 60 && !(S.fin && S.fin.q >= 2); k++) run(30);
    rep = S.fin && S.fin.last;
    // creditors: deep debt with an empty bank costs reputation
    S.debt = 15000; S.money = -100; const r0 = S.rep; creditorsDay(); const r1 = S.rep;
    S.money = 1e6; S.debt = 0;
    G.saveGame(); G.loadGame();
    openLedger(); const led = document.querySelector('#modal').innerHTML.includes('Last quarter by chain');
    return { i5, i10, i20, m0, mBig, assets, rep: rep && { rows: rep.rows.map(r => [r.g, r.rev, r.cost]), haul: rep.haul, profit: rep.profit }, repDrop: r0 - r1, savedQ: !!(G.S.fin && G.S.fin.last), led };
  });
  await pg.evaluate(() => closeModal());
  check('finances: stepped interest, upkeep surcharge for big networks, quarter report by chain, creditors, saved', r.i5 === 50 && r.i10 === 125 && r.i20 === 375 && r.m0 === 1 && r.mBig > 1.05 && r.rep && r.rep.rows.some(x => x[0] === 'bread' && x[1] > 0 && x[2] > 0) && r.rep.haul > 0 && r.repDrop >= 1 && r.savedQ && r.led, r);

  console.log(errs.length ? errs.join('\n') : 'no errors');
  console.log(fails || errs.length ? 'SOME FAILED' : 'all passed');
  await br.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
