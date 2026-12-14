// Points 54–59: mechanics that make the game harder over time (harder.js).
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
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

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
