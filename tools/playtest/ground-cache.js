// point 140: in normal mode the ground (terrain, roads, trees, shadows) comes from a cached picture.
// Checks that it is reused while the camera stands still, follows a pan without errors, and shows a new road at once.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  await pg.addInitScript(() => localStorage.setItem('lh_lowfx', '0'));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { if (!document.getElementById('modal').classList.contains('hidden')) closeModal(); __game.setSpeed(0); });
  await pg.waitForFunction(() => { TERRAIN.idle(0, 0, 200); return TERRAIN.done(); }, null, { timeout: 120000, polling: 300 });
  // find an empty land tile next to the first town and centre the camera on it
  const spot = await pg.evaluate(async () => {
    const { S } = __game, t = S.bld.find(b => b.kind === 'town');
    for (let r = 4; r < 14; r++) for (let dy = -r; dy <= r; dy++) {
      const x = t.x + r, y = t.y + dy, ok = k => inb(x + k, y) && W.ter[idx(x + k, y)] === LAND && !S.occ[idx(x + k, y)] && !S.road[idx(x + k, y)] && !rockAt(idx(x + k, y)) && tileOpen(x + k, y);
      if ([0, 1, 2, 3, 4].every(ok)) { __game.cam.x = (x + 2.5) * TS; __game.cam.y = (y + .5) * TS; __game.cam.z = __game.cam.tz = 1.2; return { x, y }; }
    }
    return null;
  });
  ok(!!spot, 'found a free strip of land', spot);
  await pg.waitForTimeout(800);
  const still = await pg.evaluate(async () => { const c0 = gBuf.c, k0 = gBuf.key, a0 = gBuf.at; await new Promise(r => setTimeout(r, 500)); return { same: gBuf.c === c0 && gBuf.key === k0 && gBuf.at === a0 && !gBuf.part, k0: !!k0 }; });
  ok(still.same && still.k0, 'the ground picture is reused while the camera stands still', still);
  const pix = () => pg.evaluate(() => { const d = ctx.getImageData(Math.round(cv.width / 2), Math.round(cv.height / 2), 1, 1).data; return [d[0], d[1], d[2]]; });
  const p0 = await pix();
  await pg.evaluate(({ x, y }) => { const plan = __game.planRoad(idx(x, y), idx(x + 4, y)); __game.buildRoad(plan); }, spot);
  await pg.waitForTimeout(300);
  const p1 = await pix();
  ok(Math.abs(p0[0] - p1[0]) + Math.abs(p0[1] - p1[1]) + Math.abs(p0[2] - p1[2]) > 30, 'a new road shows straight away', { p0, p1 });
  // pan right and back: the picture shifts and paints strips; the road pixel is the same afterwards
  const pan = await pg.evaluate(async () => {
    const at0 = gBuf.at;
    for (let k = 0; k < 30; k++) { __game.cam.x += 23; __game.cam.y += 9; await new Promise(r => requestAnimationFrame(r)); }
    for (let k = 0; k < 30; k++) { __game.cam.x -= 23; __game.cam.y -= 9; await new Promise(r => requestAnimationFrame(r)); }
    return { noFull: gBuf.at === at0 };
  });
  await pg.waitForTimeout(200);
  const p2 = await pix();
  ok(pan.noFull, 'panning shifts the picture instead of repainting it whole', pan);
  ok(Math.abs(p2[0] - p1[0]) + Math.abs(p2[1] - p1[1]) + Math.abs(p2[2] - p1[2]) < 12, 'after panning back the road looks the same', { p1, p2 });
  // zoom: settles on a fresh picture at the new zoom
  await pg.evaluate(() => { __game.cam.tz = .5; });
  await pg.waitForTimeout(1500);
  const z = await pg.evaluate(() => ({ z: __game.cam.z, s: gBuf.s / DPR }));
  ok(Math.abs(z.z - z.s) < 1e-6, 'after zooming the picture is painted at the new zoom', z);
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
})();
