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
    linkAllAdjacent(); roadsChanged();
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
  ok(j.m0 === 1 && Math.abs(j.m1 - .85) < 1e-6 && j.m4 < j.m1 && j.m4 >= .5, 'trucks slow to 85% on a junction, more when several cross at once', [j.m0, j.m1, j.m4]);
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

  // ---- 72. one-way roads ----
  const o = await ev(() => {
    const { G } = H; G.S.money = 50000;
    const T = H.T('millbrook'), x0 = T.x - 14, y0 = T.y + 10, i = (x, y) => y * MW + x;
    for (let y = y0; y <= y0 + 12; y++) for (let x = x0; x <= x0 + 8; x++) G.S.road[i(x, y)] = 0;
    // a ring road 6 x 6 with a dead-end spur
    const ring = []; for (let x = x0; x <= x0 + 5; x++) ring.push(i(x, y0)); for (let y = y0 + 1; y <= y0 + 5; y++) ring.push(i(x0 + 5, y)); for (let x = x0 + 4; x >= x0; x--) ring.push(i(x, y0 + 5)); for (let y = y0 + 4; y >= y0 + 1; y--) ring.push(i(x0, y));
    for (const t of ring) G.S.road[t] = 1;
    const spur = [i(x0 + 2, y0 + 6), i(x0 + 2, y0 + 7), i(x0 + 2, y0 + 8)]; for (const t of spur) G.S.road[t] = 1;
    linkAllAdjacent(); roadsChanged(); ensureNets();
    const r = {};
    r.deadEnd = setOneWay([i(x0 + 2, y0 + 5), ...spur]);
    r.deadEndKept = Object.keys(G.S.ow).length;
    // the top side runs east only
    const top = ring.slice(0, 6);
    r.topWhy = setOneWay(top);
    r.marked = Object.keys(G.S.ow).length;
    r.east = canGo(top[1], top[2], 3); r.west = canGo(top[2], top[1], 1);
    // from the top-left corner to the top-right corner: 5 tiles east; back the other way must go round
    const fb = (t) => ({ id: -900 - t, ent: t });
    const there = pathTiles(top[0], fb(top[5])), back = pathTiles(top[5], fb(top[0]));
    r.there = there && there.length; r.back = back && back.length;
    r.backOk = back && back.every((t, k) => k === 0 || canGo(back[k - 1], t, dirOf(back[k - 1], t)));
    // congestion counts half on one-way tiles
    const fake = (t) => ({ x: (t % MW + .5) * TS, y: (((t / MW) | 0) + .5) * TS, state: 'move' });
    const tr = [0, 0, 0, 0, 0, 0, 0].map(() => fake(top[2])); G.S.trucks.push(...tr); congestTick();
    r.cm = congestMult(tr[0]);
    const tr2 = [0, 0, 0, 0, 0, 0, 0].map(() => fake(ring[8])); G.S.trucks.push(...tr2); congestTick();
    r.cm2 = congestMult(tr2[0]);
    G.S.trucks.length = 0; congestTick();
    // toggling the same drag again makes it two-way
    r.undo = setOneWay(top); r.afterUndo = Object.keys(G.S.ow).length;
    setOneWay(top);
    // cutting the ring leaves no way back: the marks are dropped
    G.S.road[ring[10]] = 0; roadsChanged(); owCheck(); r.afterCut = Object.keys(G.S.ow).length;
    G.S.road[ring[10]] = 1; roadsChanged(); owCheck(); setOneWay(top);
    r.final = Object.keys(G.S.ow).length;
    r.x0 = x0; r.y0 = y0;
    return r;
  });
  ok(o.deadEnd && o.deadEndKept === 0, 'a one-way dead end is refused with a reason', o.deadEnd);
  ok(!o.topWhy && o.marked === 5 && o.east && !o.west, 'a ring side becomes one-way (all but the last dragged tile)', [o.topWhy, o.marked, o.east, o.west]);
  ok(o.there === 6 && o.back > 6 && o.backOk, 'routes follow the arrows: the way back goes round the ring', [o.there, o.back]);
  ok(o.cm > o.cm2, 'a one-way road counts half the trucks for congestion', [o.cm, o.cm2]);
  ok(!o.undo && o.afterUndo === 0, 'dragging again makes it two-way');
  ok(o.afterCut === 0 && o.final === 5, 'a road change that leaves no way back turns the one-way tiles two-way', [o.afterCut, o.final]);
  await ev(() => H.G.saveGame()); await pg.reload(); await boot();
  const ow2 = await ev(() => Object.keys(H.G.S.ow).length);
  ok(ow2 === 5, 'one-way roads survive save and load', ow2);
  // real trucks on a network with a one-way loop keep delivering
  const del = await ev(() => {
    const { G, run } = H; G.setSpeed(0); const d0 = G.S.stats.del.bread || 0;
    // make one side of the town street loop one-way if possible: reuse the ring above, just run
    run(60); return [(G.S.stats.del.bread || 0) - d0, G.S.trucks.filter(t => t.state !== 'home').length];
  });
  ok(del[0] > 0, 'trucks keep delivering', del);
  await ev(([x0, y0]) => { H.G.cam.x = (x0 + 3) * 32; H.G.cam.y = (y0 + 5) * 32; H.G.cam.z = H.G.cam.tz = 1.4; if ("ty" in H.G.cam) H.G.cam.ty = H.G.cam.y; }, [o.x0, o.y0]); // the ring sits in the upper half, clear of the road item bar
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: 'v_oneway.png' });
  // through the UI: road mode, the One-way item in the Road bar, drag down the ring's left side
  await pg.keyboard.press('q'); await pg.waitForTimeout(100);
  ok(await pg.locator('#hint [data-rk]').count() === 0, 'the hint bar has no road kind buttons (point 137)');
  await pg.click('[data-r="oneway"]'); await pg.waitForTimeout(100);
  ok((await pg.textContent('#hint b')) === 'One-way', 'the hint names the picked road kind');
  const scr = (tx, ty) => ev(([tx, ty]) => { const G = H.G; return [(tx * 32 + 16 - G.cam.x) * G.cam.z + innerWidth / 2, (ty * 32 + 16 - G.cam.y) * G.cam.z + innerHeight / 2]; }, [tx, ty]);
  const n0 = await ev(() => Object.keys(H.G.S.ow).length);
  const a = await scr(o.x0, o.y0 + 4), b = await scr(o.x0, o.y0 + 1); // north, so it loops with the east-bound top side
  await pg.mouse.move(a[0], a[1]); await pg.mouse.down(); await pg.mouse.move(b[0], b[1], { steps: 8 }); await pg.mouse.up(); await pg.waitForTimeout(200);
  const n1 = await ev(() => Object.keys(H.G.S.ow).length);
  ok(n1 === n0 + 3, 'the One-way item in the Road bar marks a dragged road', [n0, n1]);
  await pg.keyboard.press('Escape');

  // ---- 73. road goal and road score ----
  const rg = await ev(() => {
    const { G } = H; G.completeChapter(); G.completeChapter();
    document.querySelectorAll('[data-act="close"]').forEach(b => b.click());
    const r = { ch: G.S.chapter, g1: roadGoal() };
    const gc = goalCollapsed; goalCollapsed = false; renderGoal(); r.card = document.getElementById('goal').textContent; goalCollapsed = gc; renderGoal(); // the bonus goal shows on the expanded card
    // three good days in a row finish it (fake days: 85% speed, 5 truck-minutes on the road, no jams)
    const m0 = G.S.money, rep0 = G.S.rep;
    const day = ok => ({ d: 99, tsp: ok ? 85 : 50, tmv: 300, tlost: 40, jb: {}, tvr: { 3: ok ? 85 : 50 } });
    G.S.hist.push(day(1)); roadGoalDay(); G.S.hist.push(day(0)); roadGoalDay(); r.reset = G.S.roadGoal.streak;
    for (let k = 0; k < 3; k++) { G.S.hist.push(day(1)); roadGoalDay(); }
    r.done = G.S.roadGoal.done; r.paid = G.S.money - m0; r.rep = G.S.rep - rep0;
    // the next chapters cycle the goal kinds
    r.kinds = [3, 4, 5, 6].map(c => roadGoalDef(c).type);
    G.openStats(); r.stats = document.getElementById('modal').textContent;
    return r;
  });
  ok(rg.ch === 3 && rg.g1 && /Bonus/.test(rg.card), 'chapter 3 shows a bonus road goal in the goals card', { ch: rg.ch, t: rg.g1 && rg.g1.t });
  ok(rg.reset === 0 && rg.done === 1 && rg.paid === 1200 && rg.rep > 0, 'a bad day resets the streak; 3 good days pay $400 × chapter and +3 reputation', rg);
  ok(rg.kinds.join() === 'flow,nojam,town,flow', 'the goal cycles through speed, junction jams and a regional speed goal', rg.kinds);
  ok(/Road score/.test(rg.stats) && /Average truck speed/.test(rg.stats) && /Worst junctions/.test(rg.stats), 'statistics screen has a road score card');
  await pg.waitForTimeout(400); await pg.locator('.lcard', { hasText: 'Road score' }).screenshot({ path: 'v_roadscore.png' });
  await pg.keyboard.press('Escape');

  ok(!errs.length, 'no page errors', errs);
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
  console.log('all passed');
})();
