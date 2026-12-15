// Points 69, 72, 73: junctions, one-way roads, traffic goals and road score. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  const boot = async () => {
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  };
  await pg.goto('http://localhost:8765/index.html'); await boot();
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);

  // ---- 69. junctions ----
  const j = await ev(() => {
    const { G } = H; G.setSpeed(0); G.S.money = 50000; G.S.events = []; G.S.nextEvent = 1e12;
    // a plus-shaped crossing on open ground near Millbrook
    const T = H.T('millbrook'), cx = T.x + 8, cy = T.y + 8, i = (x, y) => y * MW + x;
    for (let d = -3; d <= 3; d++) { G.S.road[i(cx + d, cy)] = 1; G.S.road[i(cx, cy + d)] = 1; }
    roadsChanged();
    const mid = i(cx, cy), straight = i(cx + 2, cy), tee = isJunc(i(cx + 3, cy));
    // a truck alone on the junction, then with 3 more
    const fake = (x, y) => ({ x: (x + .5) * TS, y: (y + .5) * TS, state: 'move' });
    const t1 = fake(cx, cy); G.S.trucks.push(t1); congestTick();
    const m1 = junctionMult(t1), m0 = junctionMult(fake(cx + 2, cy));
    const more = [fake(cx, cy), fake(cx, cy), fake(cx, cy)]; G.S.trucks.push(...more); congestTick(); juncTick(1);
    const m4 = junctionMult(t1), q = JQ.get(mid);
    G.S.trucks.length = 0; congestTick();
    return { isMid: isJunc(mid), isStraight: isJunc(straight), tee, m0, m1, m4, q, jb: G.S.today.jb[mid], cx, cy };
  });
  ok(j.isMid && !j.isStraight && !j.tee, 'a crossing tile is a junction, plain road and road ends are not', j);
  ok(j.m0 === 1 && Math.abs(j.m1 - .7) < 1e-6 && j.m4 < j.m1 && j.m4 >= .35, 'trucks slow to 70% on a junction, more when several cross at once', [j.m0, j.m1, j.m4]);
  ok(j.q >= 4 && j.jb > 0, 'a queue of 4+ counts as a busy junction', [j.q, j.jb]);
  const pr = await ev(() => { H.G.S.today.jb = { [Object.keys(H.G.S.today.jb)[0]]: 90 }; H.G.S.bld.length; return H.G.collectProblems().filter(p => /Busy junction/.test(p.t)).length; });
  ok(pr === 1, 'busy junction shows in the problems list', pr);
  // real trucks through a busy crossing all get through
  const run = await ev(() => {
    const { G, gat, nearT, road, T, run } = H;
    const f = gat('farm', 'millbrook'), f2 = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(f2, d); road(m, d); road(d, T('millbrook'));
    for (let k = 0; k < 3; k++) G.upgradeBuilding(d);
    run(60 * 2);
    return { del: G.S.stats.del.bread || 0, hist: G.S.hist.length, h: G.S.hist[G.S.hist.length - 1] };
  });
  ok(run.del > 0 && run.h && run.h.tsp != null && run.h.tsp > 0 && run.h.tsp <= 100, 'trucks deliver, and the day records an average truck speed', { del: run.del, tsp: run.h.tsp, lost: run.h.tlost });
  await pg.keyboard.press('m'); await pg.waitForTimeout(300);
  await ev(() => { const T = H.T('millbrook'); H.G.cam.x = (T.x + 8) * 32; H.G.cam.y = (T.y + 8) * 32; });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: 'v_junctions.png' });
  await pg.keyboard.press('m'); await pg.keyboard.press('m');

  ok(!errs.length, 'no page errors', errs);
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
  console.log('all passed');
})();
