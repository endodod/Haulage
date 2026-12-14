// Loop lines for ferries/planes/airships, timelapse frames kept across reloads, best time per challenge.
// Prints PASS/FAIL lines and exits non-zero on any failure.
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
  const lib = () => pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await lib();
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  // ---- loop lines
  let r = await pg.evaluate(() => {
    const { G, nearT, road, run, T } = H; G.newGame(); const S = G.S; S.money = 1e6; S.nextEvent = 1e12;
    S.chapter = 10; H.surveyed(); for (const id in RBYID) S.research[id] = 1;
    const A = nearT('airport', 'millbrook', 6, 4), B = nearT('airport', 'ashford', -6, 4), C = nearT('airport', 'woolhaven', -7, 4);
    road(A, T('millbrook')); road(B, T('ashford')); road(C, T('woolhaven'));
    const L = G.buildLink('air', A, B, G.planLink('air', A, B));
    extendLink(L, B, C, planExtend(L, B, C));
    const no2 = G.canLoop({ type: 'rail', stops: [1, 2, 3] });
    const why = G.setLoop(L, true);
    const seq = []; let last = -1;
    A.sendQ.bread = 20; C.sendQ.planks = 20;
    for (let k = 0; k < 900; k++) { run(1 / 3); if (L.veh.state === 'wait' && L.veh.at !== last) { last = L.veh.at; seq.push(last); } }
    // nobody asks for them, so goods ride to the farthest stop round the loop: bread A→C, planks C→A→B (over the closing leg)
    const got = { cBread: Math.floor(C.recv.bread || 0), bPlanks: Math.floor(B.recv.planks || 0) };
    // never runs backwards: every step goes to the next stop round the loop
    const fwd = seq.every((x, i) => !i || x === (seq[i - 1] + 1) % 3);
    G.saveGame(); G.loadGame();
    const L2 = G.S.links[0], kept = !!L2.loop && L2.stopS.length === 4;
    const off = G.setLoop(L2, false), back = !L2.loop && L2.stopS.length === 3;
    return { why, no2, seq: seq.slice(0, 8), fwd, got, kept, off, back };
  });
  check('loop: a 3-stop air line runs A→B→C→A and never back', r.why === '' && !r.no2 && r.seq.length >= 4 && r.fwd, r);
  check('loop: goods ride over the closing leg (C → A → B) and loops survive a reload', r.got.cBread > 0 && r.got.bPlanks > 0 && r.kept && r.off === '' && r.back, r);

  // ---- timelapse kept across reloads
  r = await pg.evaluate(() => {
    const G = H.G; G.newGame(); G.S.nextEvent = 1e12; for (let d = 0; d < 4; d++) H.run(60);
    const n0 = framesOf(1).length; G.saveGame();
    return { n0, stored: (JSON.parse(localStorage.getItem('haulage.timelapse') || '{}').frames || []).length };
  });
  await pg.reload();
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await lib();
  await pg.waitForTimeout(300);
  const r2 = await pg.evaluate(() => ({ n1: framesOf(1).length, day: H.G.S.day }));
  check('timelapse: frames are stored and still there after a reload', r.n0 >= 3 && r.stored >= 3 && r2.n1 >= r.n0, { r, r2 });

  // ---- best time per challenge
  r = await pg.evaluate(() => {
    const win = (days) => { startChallenge('capital'); const S = H.G.S; S.t = S.chT0 + DAY * days; S.cdone = []; const C = chapDef(); C.goals.forEach(G => { G._p = G.p; G.p = () => G.n; }); checkGoals(); C.goals.forEach(G => { G.p = G._p; }); return document.getElementById('modal').textContent; };
    const t1 = win(12), b1 = chalBest().capital, t2 = win(9), b2 = chalBest().capital, t3 = win(15), b3 = chalBest().capital;
    const html = challengesHTML();
    return { b1, b2, b3, m1: /best so far/.test(t1), m2: /new best/.test(t2), m3: /best 9/.test(t3), shown: /Best: 9 days/.test(html) };
  });
  check('best time: kept per challenge, only improves, and shows on the welcome list', r.b1 === 12 && r.b2 === 9 && r.b3 === 9 && r.m1 && r.m2 && r.m3 && r.shown, r);

  check('no page errors', !errs.length, errs.slice(0, 3));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
