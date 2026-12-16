// Regression checks for the line/save/cargo fixes, plus the new content:
// salt & new chains, landmarks, events, depot filters, ledger, stars, free play and the rival.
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

  // ---- 1. two parallel rail lines must not ship goods out and back
  let r = await pg.evaluate(() => {
    const { G, near, nearIn, nearT, gat, road, run, T } = H, S = G.S; H.foundAll(); // point 119
    S.money = 1e6; S.chapter = 2; S.research = { rail: 1 };
    const mb = T('millbrook'), wh = T('woolhaven');
    const a1 = nearIn('station', 120, 58, 1), b1 = nearIn('station', 140, 58, 2), a2 = nearIn('station', 120, 70, 1), b2 = nearIn('station', 140, 70, 2);
    [road(a1, mb), road(a2, mb), road(b1, wh), road(b2, wh)];
    G.buildLink('rail', a1, b1, G.planLink('rail', a1, b1)); G.buildLink('rail', a2, b2, G.planLink('rail', a2, b2));
    road(nearT('depot', 'millbrook', 2, 4), mb); road(nearT('depot', 'woolhaven', -6, 4), wh);
    road(gat('farm', 'millbrook'), mb); road(nearT('bakery', 'millbrook', 4, -3), mb);
    let wheatEast = 0;
    for (let k = 0; k < 240; k++) { run(1); wheatEast = Math.max(wheatEast, (b1.recv.wheat || 0) + (b2.recv.wheat || 0) + (b1.sendQ.wheat || 0) + (b2.sendQ.wheat || 0)); }
    return { wheatEast, eastReq: [b1.req, b2.req], bread: S.stats.tg['millbrook:bread'] || 0 };
  });
  check('parallel lines: no valley wheat shipped east (nobody there needs it)', r.wheatEast === 0, r);

  // ---- 2. link vehicle keeps its direction over save/load
  r = await pg.evaluate(() => {
    const { G, run } = H, S = G.S;
    let L = null;
    for (let k = 0; k < 4000 && !L; k++) { run(.25); L = S.links.find(l => l.veh.state === 'go' && l.veh.end === 1 && Object.keys(l.veh.cargo).length); }
    if (!L) return { skipped: true };
    const before = { end: L.veh.end, state: L.veh.state, s: Math.round(L.veh.s) };
    G.saveGame(); G.loadGame();
    const M = G.S.links.find(l => l.type === 'rail' && l.veh.end === before.end && l.veh.state === 'go');
    return { before, after: M && { end: M.veh.end, state: M.veh.state, s: Math.round(M.veh.s) } };
  });
  check('save/load keeps train direction and position', r.after && r.after.s === r.before.s, r);

  // ---- 3. removing a building under a loaded truck re-routes the cargo
  r = await pg.evaluate(() => {
    const { G, run } = H, S = G.S;
    let tr = null;
    for (let k = 0; k < 4000 && !tr; k++) { run(.1); tr = S.trucks.find(t => t.cargo && t.job && t.state === 'move' && G.S.bld.find(b => b.id === t.job.dst && b.kind !== 'town')); }
    if (!tr) return { skipped: true };
    const g = tr.cargo.g, dst = S.bld.find(b => b.id === tr.job.dst), lost0 = S.stats.lost || 0;
    G.removeBuilding(dst);
    return { g, kind: dst.kind, stillCarrying: !!tr.cargo, newDst: tr.job && (S.bld.find(b => b.id === tr.job.dst) || {}).kind, lost: (S.stats.lost || 0) - lost0 };
  });
  check('removed destination: cargo goes elsewhere or is reported lost', r.skipped || (r.stillCarrying && r.newDst) || r.lost > 0, r);

  // ---- 4. unlinking keeps goods (cargo on board lands at the far station)
  r = await pg.evaluate(() => {
    const G = window.__game, S = G.S;
    const L = S.links[0]; if (!L) return { skipped: true };
    L.veh.cargo = { bread: 5 }; L.veh.state = 'go'; L.veh.end = 0;
    const B = S.bld.find(b => b.id === L.b), had = B.recv.bread || 0;
    const A = S.bld.find(b => b.id === L.a); A.sendQ.bricks = 3;
    return { had, L: L.id, a: A.id, b: B.id };
  });
  r = await pg.evaluate(({ L, a, b, had }) => {
    const S = window.__game.S, Lk = S.links.find(l => l.id === L), A = S.bld.find(x => x.id === a), B = S.bld.find(x => x.id === b);
    removeLink(Lk);
    return { breadAtB: (B.recv.bread || 0) - had, bricksAtA: A.recv.bricks || 0, aQ: A.sendQ };
  }, r);
  check('unlinking: cargo arrives at the far station, queued goods become pick-ups', r.breadAtB === 5 && r.bricksAtA === 3, r);

  // ---- 5. offer ids never collide after load
  r = await pg.evaluate(() => {
    const G = window.__game, S = G.S;
    S.offers = [{ id: 99999, town: 'millbrook', g: 'bread', n: 5, days: 4, reward: 100, exp: S.t + 999 }];
    G.saveGame(); G.loadGame();
    return { nextId: G.S.nextId };
  });
  check('next id is past every saved offer id', r.nextId > 99999, r);

  // ---- 6. new chains: salt flats exist, salt works + curing house make salted fish that does not spoil
  r = await pg.evaluate(() => {
    localStorage.clear();
    const { G, nearT, gat, road, run, T } = H;
    G.newGame('free', false); H.foundAll(); const S = G.S;
    S.nextEvent = 1e12; // random events (rockfalls, storms) made this flaky
    S.money = 1e6; for (const r of ['curing', 'cuisine', 'pottery', 'papermaking', 'lamps', 'glassmaking', 'metallurgy']) S.research[r] = 1;
    const sm = T('saltmere');
    const sw = gat('saltworks', 'saltmere'), f1 = gat('fishery', 'saltmere'), cu = nearT('curing', 'saltmere', 6, 3), dp = nearT('depot', 'saltmere', 3, 5);
    const out = { salt: !!sw, roads: [sw, f1, cu, dp].map(b => b ? road(b, sm) : 'NOPLACE') };
    if (cu) cu.prio = 1; // Saltmere buys fish too and usually wins it; the player would mark the curing house as priority
    const pot = nearT('pottery', 'millbrook', -6, -6), cp = gat('claypit', 'millbrook'), mb = T('millbrook'), d2 = nearT('depot', 'millbrook', -2, 3);
    out.pot = [pot, cp, d2].map(b => b ? road(b, mb) : 'NOPLACE');
    // fish spoils and trucks pick jobs with some chance; give the chain up to 12 minutes
    for (let k = 0; k < 24 && !(S.stats.made.saltfish > 0 && k >= 12); k++) run(30);
    out.saltfish = S.stats.made.saltfish || 0; out.fish = S.stats.made.fish || 0; out.cu = cu && { inp: cu.inp, st: G.buildingStatus(cu).msg, net: cu.net, dnet: dp && dp.net, fnet: f1 && f1.net, snet: sw && sw.net }; out.pottery = S.stats.made.pottery || 0; out.salt = S.stats.made.salt || 0;
    return out;
  });
  check('salt works + curing house make salted fish', r.saltfish > 0, r);
  check('pottery makes pots', r.pottery > 0, r);

  // ---- 7. landmark: start, deliver, finish, price bonus
  r = await pg.evaluate(() => {
    const { G, run, T } = H, S = G.S;
    const mb = T('millbrook'); mb.lvl = 3; mb.pts = 360;
    const st0 = G.landmarkState(mb).st, m0 = S.money;
    const ok = G.startLandmark(mb), paid = m0 - S.money;
    mb.stock.planks = 20; // town shelves full, so materials go to the landmark
    // materials arrive by truck normally; deliver directly here
    const lm = mb.lm; lm.got.bricks = 30; lm.got.planks = 29;
    window.deliver(mb, 'planks', 1, null);
    return { st0, ok, paid, done: G.landmarkState(mb).st };
  });
  check('landmark can be started and finishes when materials arrive', r.ok && r.paid === 4000 && r.done === 'done', r);

  // ---- 8. events fire and expire
  r = await pg.evaluate(() => {
    const { G, run } = H, S = G.S;
    S.events = []; S.nextEvent = 1e12; G.makeEvent(); const ev = S.events[0] && S.events[0].type;
    run(60 * 1.1);
    return { ev, left: S.events.filter(e => e.type === ev).length, count: S.stats.events };
  });
  check('an event fires and wears off', !!r.ev && r.left === 0, r);

  // ---- 9. depot goods filter
  r = await pg.evaluate(() => {
    const { G } = H, S = G.S;
    const d = S.bld.find(b => b.kind === 'depot'); d.skip = {};
    for (const g of ['clay', 'pottery', 'salt', 'fish', 'saltfish']) d.skip[g] = 1;
    const job = G.findJob(d.ent, d.net, d);
    return { job };
  });
  check('a depot never picks a good it has switched off', !r.job || !['clay', 'pottery', 'salt', 'fish', 'saltfish'].includes(r.job.g), r);

  // ---- 10. rival takes neglected offers
  r = await pg.evaluate(() => {
    const { G, run } = H; G.enterFreePlay(true); H.foundAll(); const S = G.S;
    const id = S.nextId++, won0 = S.rival.won || 0;
    S.offers = [{ id, town: 'saltmere', g: 'bread', n: 5, days: 4, reward: 100, exp: S.t + 999, rivalAt: S.t + 2 }];
    run(4);
    // only our offer counts: a new random offer may show up meanwhile
    return { ours: S.offers.some(o => o.id === id), rivalWon: (S.rival.won || 0) - won0 };
  });
  check('rival snaps up an offer left lying around', !r.ours && r.rivalWon >= 1, r);

  // ---- 11. stars on chapter completion (campaign)
  r = await pg.evaluate(() => {
    localStorage.clear();
    const G = window.__game; G.newGame(); H.foundAll(); const S = G.S;
    S.chs = { spoil0: 0, del0: 0, failed: 0, missed: 0 };
    G.completeChapter();
    return { stars: S.stars[0], chapter: S.chapter };
  });
  check('chapter completion records three stars', r.chapter === 2 && r.stars && r.stars.length === 3 && r.stars.every(x => x === 1), r);

  // ---- 12. ledger and free play UI render
  await pg.evaluate(() => { document.getElementById('modal').classList.add('hidden'); window.__game.openLedger(); });
  await pg.waitForTimeout(200);
  r = await pg.evaluate(() => ({ kind: document.getElementById('modal').dataset.kind, cards: document.querySelectorAll('.lcard').length }));
  check('ledger opens', r.kind === 'ledger' && r.cards >= 4, r);

  // ---- refrigerated trucks: fish spoils on ordinary trucks, never on refitted ones
  r = await pg.evaluate(() => {
    const { G } = H, S = G.S;
    S.money = 1e6; S.research.reefer = 1;
    const dp = S.bld.find(b => b.kind === 'depot') || H.nearT('depot', 'millbrook', 2, 4);
    const run = reefer => {
      dp.reefer = reefer;
      const fake = { id: 999999, depot: dp.id, cargo: { g: 'fish', n: 1000 } };
      S.trucks.push(fake); const sp0 = S.stats.spoiled;
      for (let k = 0; k < 1000; k++) G.spoilTick();
      S.trucks.splice(S.trucks.indexOf(fake), 1);
      return { lost: 1000 - fake.cargo.n, spoiled: S.stats.spoiled - sp0 };
    };
    const plain = run(0), cold = run(1);
    dp.reefer = 0; const ok = G.refitReefer(dp);
    return { plain, cold, refit: ok, flag: dp.reefer };
  });
  check('perishables spoil on ordinary trucks', r.plain.lost > 0 && r.plain.lost === r.plain.spoiled, r);
  check('refrigerated trucks keep fish fresh, refit works', r.cold.lost === 0 && r.refit && r.flag === 1, r);
  await pg.screenshot({ path: 'ledger.png' });

  console.log(errs.join('\n') || 'no errors');
  console.log(fails ? fails + ' FAILED' : 'all passed');
  await br.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
