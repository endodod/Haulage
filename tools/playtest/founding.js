// Point 119: only the first town stands at the start; every other town is a town site that is founded
// by delivering goods (TOWNS[].found). Sites pay the usual price and count for goals; a site gives no workers until founded (point 120).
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
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  const r = await pg.evaluate(() => {
    const G = H.G; G.newGame(); const S = G.S; S.nextEvent = 1e12;
    const out = {}, towns = S.bld.filter(b => b.kind === 'town');
    out.sites = towns.filter(b => b.site).map(b => TOWNS[b.town].id);
    out.mb = !G.townById('millbrook').site;
    out.allFound = TOWNS.slice(1).every(T => T.found && Object.keys(T.found).every(g => GOODS[g]));
    const as = G.townById('ashford');
    out.wants = townWants(as).length; out.need = townNeedList(as).map(t => t.g + t.n).join(',');
    out.workers = workersOf(as); out.lockedWorkers = workersOf(G.townById('woolhaven'));
    out.status = G.buildingStatus(as).msg; out.lockStatus = G.buildingStatus(G.townById('woolhaven')).t;
    const m0 = S.money, d0 = S.stats.del.planks || 0;
    deliver(as, 'planks', 10, null);
    out.paid = S.money - m0; out.del = (S.stats.del.planks || 0) - d0; out.tgo = S.stats.town.ashford;
    out.stillSite = !!as.site; out.need2 = townNeedList(as).map(t => t.g + t.n).join(',');
    deliver(as, 'bricks', 10, null);
    out.founded = !as.site; out.lvl = as.lvl; out.pts = as.pts; out.wantsAfter = townWants(as).join(','); out.houses = as.plots.filter(p => p.on).length; out.workersAfter = workersOf(as);
    // save and load keep a half-founded site
    const wh = G.townById('woolhaven'); wh.found = { planks: 7 };
    G.saveGame(); G.loadGame();
    const wh2 = G.townById('woolhaven'), as2 = G.townById('ashford');
    out.loaded = { site: wh2.site, planks: wh2.found && wh2.found.planks, ash: as2.site };
    // a challenge founds its own home town
    startChallenge('capital');
    out.chal = { kp: !!G.townById('kingsport').site, mb: !!G.townById('millbrook').site, as: !!G.townById('ashford').site };
    // free play: still only the first town
    G.newGame('free'); out.free = S.bld === G.S.bld ? -1 : G.S.bld.filter(b => b.kind === 'town' && b.site).length;
    // a site gives no workers: a gatherer near Woolhaven's camp (chapter 2) is unstaffed (point 120)
    G.newGame(); G.S.nextEvent = 1e12; G.S.chapter = 2; H.surveyed();
    const mine = H.gat('lumber', 'woolhaven'); G.assignWorkers();
    out.settlers = mine ? { got: mine.wgot, need: mine.wneed, from: mine.wfrom, mult: staffMult(mine) } : 'NOPLACE';
    // the wiki article exists and renders
    out.wiki = typeof WBYID !== 'undefined' && !!WBYID.founding;
    return out;
  });
  check('only Millbrook stands; the 10 other towns are sites', r.mb && r.sites.length === 10 && !r.sites.includes('millbrook'), r.sites);
  check('every other town has a founding list of real goods', r.allFound);
  check('a site wants nothing but asks for its founding goods', r.wants === 0 && r.need === 'planks10,bricks10', r);
  check('a site gives no workers until founded (open or locked)', r.workers === 0 && r.lockedWorkers === 0, r);
  check('status says what the site waits for; locked site shows lock', /Town site: waiting for Planks, Bricks/.test(r.status) && r.lockStatus === 'lock', r);
  check('site deliveries pay and count as delivered', r.paid > 0 && r.del === 10 && r.tgo === 10, r);
  check('partly supplied site still waits for the rest', r.stillSite && r.need2 === 'bricks10', r);
  check('delivering everything founds the town at level 1 with a head start', r.founded && r.lvl === 1 && r.pts > 0 && r.wantsAfter === 'planks' && r.houses > 0 && r.workersAfter === 12, r);
  check('save and load keep sites and founded towns', r.loaded.site === 1 && r.loaded.planks === 7 && r.loaded.ash === 0, r.loaded);
  check('a challenge starts with its home town founded', !r.chal.kp && !r.chal.mb && r.chal.as, r.chal);
  check('free play also starts with only the first town', r.free === 10, r.free);
  check('a gatherer near a site that no town reaches is unstaffed (half speed)', r.settlers.got === 0 && r.settlers.mult === .5, r.settlers);
  check('wiki has a Founding towns article', r.wiki);
  check('no page errors', errs.length === 0, errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
