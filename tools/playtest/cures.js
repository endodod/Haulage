// Point 128: research topics that end recurring problems for good. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (msg, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const r = await pg.evaluate(() => {
    const { G, nearT, road, run } = H, S = G.S; G.setSpeed(0); S.money = 1e6; S.events = []; S.nextEvent = 1e12;
    const o = {};
    o.topics = ['shoring', 'levees', 'servicing', 'asphalt', 'mtndef', 'firewatch', 'patrols', 'weather'].every(id => RBYID[id]);
    o.chainOk = Object.values(CURE).every(id => RBYID[id]);
    const mb = 'millbrook', a = nearT('depot', mb, 2, 4); road(a, G.townById(mb)); run(2);
    // breakdowns: old trucks are renewed for free and never break down
    for (const t of S.trucks) { t.born = S.t - DAY * 70; t.broke = S.t + DAY; }
    o.hpBefore = depotHealth(a);
    S.research.servicing = 1; run(2);
    o.hpAfter = depotHealth(a); o.broken = S.trucks.filter(t => t.broke > S.t).length; o.cost = renewTruckCost(a);
    // road wear: cleared and no longer builds up
    S.chapter = 8; S.wear = {}; for (let i = 0; i < MW * MH; i++) if (S.road[i]) S.wear[i] = 95;
    run(2); o.wornBefore = Object.keys(S.wear).length;
    S.research.asphalt = 1; run(3); o.wornAfter = Object.keys(S.wear).length;
    // bandits: none once Road Patrols are done
    o.banditsBefore = banditsOn(); S.research.patrols = 1; o.banditsAfter = banditsOn();
    // events: a running cave-in ends, a cured event is never picked again
    const mine = { type: 'cavein', x: 0, y: 0, until: S.t + DAY };
    S.events.push(mine); S.research.shoring = 1; run(1);
    o.caveLeft = S.events.filter(e => e.type === 'cavein').length;
    o.forced = makeEvent('cavein');
    S.research.weather = 1; o.storm = cured('storm') && cured('tides') && !cured('festival');
    // rockfall: researching reopens the blocked road
    const ri = (() => { for (let i = 0; i < MW * MH; i++) if (S.road[i] && !entOf[i] && !S.occ[i]) return i; })();
    S.road[ri] = 0; S.events.push({ type: 'rockfall', reg: 6, i: ri, until: FOREVER }); S.research.mtndef = 1; run(1);
    o.rockOpen = S.road[ri] === 1 && !S.events.some(e => e.type === 'rockfall');
    return o;
  });
  ok('eight new research topics, every cure points at a real topic', r.topics && r.chainOk, r);
  ok('Fleet Servicing: worn trucks back to full health, none broken down, repair costs nothing', r.hpBefore === 0 && r.hpAfter === 1 && r.broken === 0 && r.cost === 0, r);
  ok('Asphalt Roads: road wear cleared and stays at zero', r.wornBefore > 0 && r.wornAfter === 0, r);
  ok('Road Patrols: no bandits', r.banditsBefore === true && r.banditsAfter === false, r);
  ok('Pit Props: the running cave-in ends and no new one starts', r.caveLeft === 0 && r.forced === null, r);
  ok('Weather Charts cure storms and tides', r.storm, r);
  ok('Mountain Defences: a rockfall in progress reopens its road', r.rockOpen, r);
  // wiki article and research tree
  const w = await pg.evaluate(() => { const a = WBYID.cures; const html = a ? a.body() : ''; return { has: !!a && /Fleet Servicing/.test(html) && /Road Patrols/.test(html), len: html.length }; });
  ok('wiki has a page on ending recurring problems', w.has, w);
  await pg.keyboard.press('u'); await pg.waitForTimeout(400);
  const tree = await pg.evaluate(() => ['Pit Props', 'Fleet Servicing', 'Road Patrols'].every(n => document.querySelector('#modal').textContent.includes(n)));
  ok('research tree lists the new topics', tree);
  ok('no page errors', !errs.length, errs);
  await br.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
