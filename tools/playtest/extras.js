// Second landmarks (38), mayor letters (37), achievements (36), challenges (35), no chapter replay or time limit (125).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 860 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  await pg.evaluate(() => { window.__toasts = []; const t = HOOK.toast; HOOK.toast = (m, k) => { window.__toasts.push(m); t(m, k); }; });

  // ---- 37. the welcome screen carries Millbrook's letter, achievements and challenges
  let r = await pg.evaluate(() => { const m = document.getElementById('modal'); return { letter: m.textContent.includes('Mayor Hilda Brook'), ach: m.textContent.includes('Achievements ·'), chal: m.querySelectorAll('[data-act="chal"]').length }; });
  check('37/36/35: welcome shows the mayor’s letter, achievements and 4 challenges', r.letter && r.ach && r.chal === 4, r);

  // ---- 38. second landmark
  r = await pg.evaluate(() => {
    const { G, T } = H, S = G.S; S.money = 1e6;
    const mb = T('millbrook'); mb.lvl = 3;
    const s1 = G.startLandmark(mb);
    for (const [g, n] of Object.entries(LANDMARKS.millbrook.goods)) deliver(mb, g, n * 3, null);
    const first = lmDone(mb), st2a = landmark2State(mb).st;
    mb.lvl = 4; const st2b = landmark2State(mb).st;
    const s2 = G.startLandmark(mb);
    const needs = townNeedList(mb).map(o => o.g);
    for (const [g, n] of Object.entries(LANDMARKS2.millbrook.goods)) deliver(mb, g, n * 3, null);
    select(mb.id); renderInspector(true);
    const panel = document.getElementById('insp').textContent;
    return { s1, first, st2a, st2b, s2, needsClocks: needs.includes('clocks'), done2: lm2Done(mb), price: lmPrice(mb), panel: panel.includes('Grain Exchange'), letter: window.__toasts.some(t => t.includes('Grain Exchange rings')) };
  });
  check('38: Millbrook’s second landmark opens at level 4, needs clocks, and pays 10% more when done', r.s1 && r.first && r.st2a === 'locked' && r.st2b === 'ready' && r.s2 && r.needsClocks && r.done2 && Math.abs(r.price - 1.32) < .001 && r.panel, r);
  check('37: the mayor writes when a landmark is finished', r.letter, r.letter);
  r = await pg.evaluate(() => { const G = H.G; G.saveGame(); G.loadGame(); const mb = H.T('millbrook'); return { done2: lm2Done(mb), stage: mb.lm.stage }; });
  check('38: both landmarks survive save/load', r.done2 && r.stage === 2, r);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: 'v_landmark2.png' });

  // ---- 36. achievements are stored outside the save
  r = await pg.evaluate(() => { for (let k = 0; k < 8; k++) achTick(); const a = JSON.parse(localStorage.getItem(ACH_KEY) || '{}'); return { first: !!a.first, landmark: !!a.landmark, landmark2: !!a.landmark2, toast: window.__toasts.some(t => t.includes('Achievement')) }; });
  check('36: achievements unlock with a toast and are kept in localStorage', r.first && r.landmark && r.landmark2 && r.toast, r);
  r = await pg.evaluate(() => { const G = H.G; G.newGame(); achCache = null; for (let k = 0; k < 4; k++) achTick(); return !!achGet().landmark2; });
  check('36: achievements stay after a new game', r);

  // ---- 125: no replay button at chapter end, no Restart chapter in the menu, no chapter time limit
  r = await pg.evaluate(() => {
    const G = H.G, S = G.S; S.nextEvent = 1e12; const rep0 = S.rep;
    S.chT0 = S.t - (S.deadline + 3) * DAY; // well past the old deadline
    G.dayTick();
    const late = { over: S.over, missed: S.chs.missed, dl: S.deadline, goal: document.getElementById('goal').textContent, noPen: !S.log.some(l => /deadline/i.test(l.why)) };
    G.completeChapter();
    const m = document.getElementById('modal');
    return Object.assign(late, { replay: !!m.querySelector('[data-act="replay"]'), txt: m.textContent, menuRetry: !!document.getElementById('mRetry') });
  });
  check('125: chapter end has no replay button and the menu has no Restart chapter', !r.replay && !r.menuRetry && /No time limit/.test(r.txt), r);
  check('125: running past the old deadline costs nothing and the card shows the day, not days left', !r.over && r.missed === 0 && r.noPen && !/days left|overdue/.test(r.goal) && /day \d+/.test(r.goal), r);
  await pg.evaluate(() => closeModal());

  // ---- 35. challenges
  r = await pg.evaluate(() => {
    openWelcome();
    document.querySelector('[data-act="chal"][data-id="winter"]').click();
    const S = H.G.S;
    const out = { chal: S.chal, winter: seasonIdx(), days: S.deadline, goal: document.getElementById('goal').textContent };
    H.run(60 * 6); out.stillWinter = seasonIdx();
    H.G.saveGame(); H.G.loadGame(); out.loaded = H.G.S.chal;
    return out;
  });
  await pg.waitForTimeout(300);
  const gtxt = await pg.evaluate(() => document.getElementById('goal').textContent);
  check('35: the goal panel shows the challenge', /Challenge · Endless Winter/.test(gtxt), gtxt.slice(0, 80));
  check('35: Endless Winter starts from the welcome screen and stays winter', r.chal === 'winter' && r.winter === 3 && r.stillWinter === 3 && r.loaded === 'winter', r);
  r = await pg.evaluate(() => {
    startChallenge('roads');
    const S = H.G.S, mb = H.T('millbrook');
    const near = H.nearT('depot', 'millbrook', 3, 4); const p1 = H.G.planRoad(near.ent, mb.ent);
    S.roadCap = 3; const far = H.nearT('farm', 'millbrook', 14, 12); const p2 = H.G.planRoad(far.ent, mb.ent);
    return { chal: S.chal, ch: S.chapter, rail: !!S.research.rail, ok1: p1.ok, ok2: p2.ok, why: p2.reason };
  });
  check('35: Short Roads caps road tiles', r.chal === 'roads' && r.ok1 && !r.ok2 && /Road limit/.test(r.why), r);
  r = await pg.evaluate(() => {
    startChallenge('capital');
    const S = H.G.S; S.cdone = []; const C = chapDef();
    C.goals.forEach(G => { G._p = G.p; G.p = () => G.n; });
    checkGoals(); C.goals.forEach(G => { G.p = G._p; });
    const won = S.won, modal = document.getElementById('modal').textContent.includes('Challenge won');
    startChallenge('poor'); const S2 = H.G.S; S2.chT0 = S2.t - DAY * 40; H.G.dayTick();
    return { won, modal, money: 500, over: S2.over };
  });
  check('35: winning a challenge shows its screen; running out of time ends it', r.won === 1 && r.modal && r.over === 1, r);

  // point 11: difficulty grows by chapter
  r = await pg.evaluate(() => {
    const G = H.G; G.newGame(); const S = G.S, t = S.bld.find(b => b.kind === 'town');
    const c1 = townCons(t), u1 = upkeepPerDay(); S.chapter = 10; const c10 = townCons(t), u10 = upkeepPerDay();
    const kg = CHAPTERS[9].goals.find(G => /goods to Kingsport/.test(G.t)), titles = kg.n > 60 && kg.t.includes(String(kg.n));
    S.chapter = 1; return { c1, c10, u1, u10, titles, d1: CHAPTERS[0].diff.cons, cap: CHAPTERS[9].diff.penCap };
  });
  check('11: chapter 10 towns eat more, upkeep and penalty cap rise, goal titles match', r.c10 > r.c1 * 1.4 && r.u10 >= r.u1 && r.d1 === 1 && r.cap === 5 && r.titles, r);

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
