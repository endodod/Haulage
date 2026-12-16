// Point 126: the remove tool drags a box and clears everything inside it. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);
  const scr = (tx, ty) => ev(([tx, ty]) => { const G = H.G; return [((tx + .5) * TS - G.cam.x) * G.cam.z + innerWidth / 2, ((ty + .5) * TS - G.cam.y) * G.cam.z + innerHeight / 2]; }, [tx, ty]);
  const setup = await ev(() => {
    const { G } = H; G.setSpeed(0); G.S.money = 100000; G.S.events = []; G.S.nextEvent = 1e12; H.surveyed(); H.openAll(); G.S.mode = 'free';
    G.S.research.conveyors = 1;
    let x0 = -1, y0 = -1;
    outer: for (let y = 4; y < MH - 16; y++) for (let x = 4; x < MW - 32; x++) {
      let good = true;
      for (let yy = y; yy < y + 12 && good; yy++) for (let xx = x; xx < x + 26 && good; xx++) { const i = idx(xx, yy); if (!inb(xx, yy) || (W.ter[i] !== LAND && W.ter[i] !== HILL) || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { x0 = x; y0 = y; break outer; }
    }
    if (x0 < 0) return null;
    G.buildRoad(G.planRoad(idx(x0, y0 + 6), idx(x0 + 24, y0 + 6)));
    const w1 = G.placeBuilding('warehouse', x0 + 3, y0 + 3, 0), w2 = G.placeBuilding('warehouse', x0 + 8, y0 + 3, 0), far = G.placeBuilding('warehouse', x0 + 20, y0 + 3, 0);
    const bp = planBelt(w1, w2); const belt = bp.ok ? buildBelt(w1, w2, bp) : null;
    G.cam.x = (x0 + 12) * TS; G.cam.y = (y0 + 6) * TS; G.cam.z = G.cam.tz = 1; G.cam.ax = null;
    return { x0, y0, ids: [w1 && w1.id, w2 && w2.id, far && far.id], belt: !!belt };
  });
  ok(!!setup && setup.ids.every(Boolean), 'test area set up', setup);
  if (!setup) { await br.close(); process.exit(1); }
  const { x0, y0 } = setup;
  await pg.keyboard.press('x'); await pg.waitForTimeout(100);
  // 1) shift-drag over the road left part: only roads go, buildings stay
  let [ax, ay] = await scr(x0 + 13, y0 + 5), [bx, by] = await scr(x0 + 16, y0 + 7);
  await pg.keyboard.down('Shift'); await pg.mouse.move(ax, ay); await pg.mouse.down(); await pg.mouse.move(bx, by, { steps: 8 });
  const mid = await ev(() => ({ sel: !!H.G.UIS.dozeSel, n: H.G.UIS.dozeSel && H.G.UIS.dozeSel.roads.length, b: H.G.UIS.dozeSel && H.G.UIS.dozeSel.bs.length }));
  await pg.mouse.up(); await pg.keyboard.up('Shift'); await pg.waitForTimeout(100);
  ok(mid.sel && mid.n === 4 && mid.b === 0, 'shift box previews 4 road tiles and no buildings', mid);
  const r1 = await ev(([x0, y0]) => ({ gone: [13, 14, 15, 16].every(d => !S.road[idx(x0 + d, y0 + 6)]), kept: !!S.road[idx(x0 + 12, y0 + 6)] && !!S.road[idx(x0 + 17, y0 + 6)], sel: H.G.UIS.dozeSel }), [x0, y0]);
  ok(r1.gone && r1.kept && r1.sel === null, 'shift box removed only those road tiles', r1);
  // 2) a box over the two warehouses and the belt: all go with a full refund; the far one stays
  const m0 = await ev(() => H.G.S.money);
  [ax, ay] = await scr(x0 + 2, y0 + 2); [bx, by] = await scr(x0 + 11, y0 + 7);
  await pg.mouse.move(ax, ay); await pg.mouse.down(); await pg.mouse.move(bx, by, { steps: 10 }); await pg.waitForTimeout(50);
  await pg.screenshot({ path: '/tmp/remove-area.png' });
  const pre = await ev(() => { const D = H.G.UIS.dozeSel; return D && { b: D.bs.length, l: D.belts.length, r: D.roads.length, est: D.est }; });
  await pg.mouse.up(); await pg.waitForTimeout(100);
  const r2 = await ev(([ids, m0]) => ({ w1: !!BY.get(ids[0]), w2: !!BY.get(ids[1]), far: !!BY.get(ids[2]), belts: S.belts.length, gain: Math.round(H.G.S.money - m0), roads: S.road.slice ? null : null }), [setup.ids, m0]);
  ok(pre && pre.b === 2 && pre.l === (setup.belt ? 1 : 0) && pre.r > 0, 'box previews 2 buildings, the belt and road tiles', pre);
  ok(!r2.w1 && !r2.w2 && r2.far && r2.belts === 0, 'box removed both warehouses and the belt, the far one stays', r2);
  ok(r2.gain === pre.est, 'money back equals the preview', { gain: r2.gain, est: pre.est });
  const stub = await ev(([x0, y0]) => { let n = 0; for (let x = x0 + 2; x <= x0 + 11; x++) for (let y = y0 + 2; y <= y0 + 7; y++) if (S.road[idx(x, y)]) n++; return n; }, [x0, y0]);
  ok(stub === 0, 'no road left inside the box (entrance stubs went with their buildings)', stub);
  // 3) a plain click still removes one building
  const [cx, cy] = await scr(x0 + 20, y0 + 3);
  await pg.mouse.click(cx, cy); await pg.waitForTimeout(100);
  ok(!(await ev(id => !!BY.get(id), setup.ids[2])), 'a click removes the building under the cursor');
  // 4) a plain click on a road tile removes just that tile
  const [rx, ry] = await scr(x0 + 22, y0 + 6);
  await pg.mouse.click(rx, ry); await pg.waitForTimeout(100);
  const r4 = await ev(([x0, y0]) => [!S.road[idx(x0 + 22, y0 + 6)], !!S.road[idx(x0 + 23, y0 + 6)]], [x0, y0]);
  ok(r4[0] && r4[1], 'a click on a road removes only that tile', r4);
  // 5) towns are never removed by a box
  const t = await ev(() => { const t = S.bld.find(b => b.kind === 'town'); const D = dozeArea(t.x - 2, t.y - 2, t.x + t.w + 2, t.y + t.h + 2, false); return D.bs.some(b => b.kind === 'town'); });
  ok(!t, 'towns are left out of a box');
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
