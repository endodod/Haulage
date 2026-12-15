// bug 2026-12-15: a bakery built while paused looked broken (goal not ticked, "Working" with no wheat, no hint why).
// Also: highways and 4-lane roads dragged beside an unjoined entrance join it, like plain roads. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => localStorage.clear());
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.click('[data-act="close"]').catch(() => {});
  const r = await pg.evaluate(() => {
    const { G, gat, nearT, road, T } = H, S = G.S; G.setSpeed(0); S.money = 1e5; S.nextEvent = 1e12; H.surveyed();
    const o = {}, t0 = S.t;
    const f = gat('farm', 'millbrook'), dep = nearT('depot', 'millbrook', 3, 5), bk = nearT('bakery', 'millbrook', 6, -6);
    for (const b of [f, dep, bk]) road(b, T('millbrook'));
    checkGoals(); pausedHint(); // what the build click does
    o.paused = S.t === t0;
    o.goals = S.cdone[0] === 1 && S.cdone[1] === 1 && S.cdone[2] === 1;
    o.waiting = /Waiting for Wheat/.test(buildingStatus(bk).msg);
    o.toast = /game is paused/.test(document.body.textContent);
    // highway dragged up beside an unjoined entrance joins it
    S.research.highways = 1; S.research.lanes4 = 1;
    const b2 = nearT('depot', 'millbrook', -12, -8);
    ensureNets(); o.loneWarn = b2 && b2.net < 0 && buildingStatus(b2).icon === 'link';
    const ex = b2.ent % MW, ey = (b2.ent / MW) | 0; let side = -1;
    for (let d = 0; d < 4; d++) { const k = nbTile(b2.ent, d); if (k >= 0 && !S.occ[k] && !S.road[k] && W.ter[k] === LAND) { side = k; break; } }
    const far = idx(ex + 3 * Math.sign(side % MW - ex || 0) + (side % MW === ex ? 3 : 0), ((side / MW) | 0) + 3 * Math.sign(((side / MW) | 0) - ey || 0));
    const hp = planHighway(far, side); o.hwPlan = !!hp && hp.ok;
    if (hp && hp.ok) buildHighway(hp);
    ensureNets(); o.hwJoins = !!S.rc[b2.ent] && b2.net >= 0;
    return o;
  });
  for (const k of ['paused', 'goals', 'waiting', 'toast', 'loneWarn', 'hwPlan', 'hwJoins']) ok(r[k], k, r);
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await br.close(); process.exit(fails ? 1 : 0);
})();
