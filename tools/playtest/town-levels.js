// Point 105: towns grow up to level 12 (15 in free play), and growth needs variety: a level-L town only grows
// with L different wanted goods on its shelves (below its old top, goods you can't make yet don't count).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  const r = await pg.evaluate(() => {
    const G = H.G; G.newGame(); H.foundAll(); const S = G.S; S.nextEvent = 1e12;
    const mb = G.townById('millbrook'), T = TOWNS[mb.town], out = {};
    out.max = townMaxLvl(mb); out.kmax = townMaxLvl(G.townById('kingsport'));
    // the user's case: level 4 with only bread, bricks and planks
    mb.lvl = 4; mb.pts = 1e6; mb.stock = { bread: 10, bricks: 10, planks: 10 };
    deliver(mb, 'bread', 1, null);
    out.stuck = mb.lvl; out.capped = mb.pts === lvlPts(4); out.need = growNeed(mb); out.have = growHave(mb);
    // a 4th wanted good lets it grow once; 5 needs a 5th
    mb.stock.pie = 10; mb.pts = 1e6; deliver(mb, 'bread', 1, null);
    out.grew = mb.lvl; out.newWant = townWants(mb).length;
    // below the old top, locked goods don't count: level 2 Millbrook in chapter 1 with bread only (bricks, planks open?)
    const a = G.townById('ashford'); a.lvl = 1; a.pts = 1e6; a.stock = { planks: 5 }; deliver(a, 'planks', 1, null);
    out.ashL2 = a.lvl; // level 1 needs 1 good
    // every level up to the max has a good to add, and points rise
    out.wantsTop = TOWNS.filter(t => !t.village).map(t => townWantsAt(t, 12).length >= 12);
    out.pts = [4, 5, 6, 8, 11].map(lvlPts);
    return out;
  });
  check('campaign towns go up to level 12 (Kingsport too)', r.max === 12 && r.kmax === 12, r);
  check('level 4 town with 3 goods waits for variety, points capped', r.stuck === 4 && r.capped && r.need === 4 && r.have === 3, r);
  check('a 4th good lets it grow to 5 and it wants one more good', r.grew === 5 && r.newWant >= 10, r);
  check('level 1 town still grows on a single good', r.ashL2 >= 2, r);
  check('every town has enough goods to want at level 12', r.wantsTop.every(x => x), r.wantsTop);
  check('growth points rise every level', r.pts.every((p, i) => !i || p > r.pts[i - 1]), r.pts);

  // the town panel shows the variety line
  const ui = await pg.evaluate(() => { const G = H.G, mb = G.townById('millbrook'); select(mb.id); return document.body.innerText.match(/Variety: \d+ \/ \d+/)?.[0] || null; });
  check('town panel shows the variety line', !!ui, ui);

  check('no page errors', !errs.length, errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
