// point 130: low performance mode toggle in the menu; kept across reloads; game keeps running
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  await pg.goto('http://localhost:8765/index.html');
  await pg.evaluate(() => localStorage.removeItem('lh_lowfx'));
  await pg.reload();
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { if (!document.getElementById('modal').classList.contains('hidden')) closeModal(); });
  const st = () => pg.evaluate(() => ({ low: LOWFX, dpr: DPR, cw: cv.width, label: document.getElementById('mLowFx').textContent, vig: document.getElementById('vignette') ? document.getElementById('vignette').style.display : 'none?' }));
  const s0 = await st();
  ok(!s0.low && s0.dpr === 1.5 && /Off/.test(s0.label), 'off by default, 1.5 px per screen pixel on a retina screen (point 140)', s0);
  await pg.click('#btnMenu'); await pg.waitForTimeout(150);
  await pg.click('#mLowFx'); await pg.waitForTimeout(300);
  const s1 = await st();
  ok(s1.low && s1.dpr === 1 && s1.cw === 1440 && /On/.test(s1.label) && s1.vig === 'none', 'menu button turns it on: 1 px per screen pixel, no vignette', s1);
  // the game keeps ticking and drawing
  const r = await pg.evaluate(async () => {
    __game.setSpeed(1); const t0 = __game.S.t; let n = 0; const r0 = window.render; window.render = function () { n++; return r0.apply(this, arguments); };
    await new Promise(r => setTimeout(r, 2000)); window.render = r0; return { fps: n / 2, dt: __game.S.t - t0 };
  });
  ok(r.fps > 20 && r.dt > 1.5, 'frames are drawn and game time runs', r);
  // the ground picture is reused while the camera stands still, and redrawn when a building is placed
  const c = await pg.evaluate(async () => {
    const { S } = __game; const t = S.bld.find(b => b.kind === 'town'); __game.cam.x = (t.x + 2) * TS; __game.cam.y = (t.y + 2) * TS; __game.cam.z = __game.cam.tz = 1;
    await new Promise(r => setTimeout(r, 600)); const k0 = terrBuf.key; await new Promise(r => setTimeout(r, 200)); const same = terrBuf.key === k0 && k0 !== '';
    S.money = 1e6; let placed = null;
    for (let dy = -8; dy < 8 && !placed; dy++) for (let dx = -8; dx < 8 && !placed; dx++) if (__game.canPlace('depot', t.x + dx, t.y + dy, 0).ok) placed = __game.placeBuilding('depot', t.x + dx, t.y + dy, 0);
    await new Promise(r => setTimeout(r, 300)); return { same, placed: !!placed, changed: terrBuf.key !== k0 };
  });
  ok(c.same && c.placed && c.changed, 'cached ground reused while still, redrawn after placing a building', c);
  // every zoom draws without errors
  for (const z of [2, 1.2, .7, .45, .3, .2]) { await pg.evaluate(z => { __game.cam.z = __game.cam.tz = z; }, z); await pg.waitForTimeout(400); }
  await pg.reload();
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  const s2 = await st();
  ok(s2.low && s2.dpr === 1 && /On/.test(s2.label), 'kept after a reload', s2);
  await pg.evaluate(() => { if (!document.getElementById('modal').classList.contains('hidden')) closeModal(); });
  await pg.click('#btnMenu'); await pg.waitForTimeout(150);
  await pg.click('#mLowFx'); await pg.waitForTimeout(300);
  const s3 = await st();
  ok(!s3.low && s3.dpr === 1.5 && s3.vig === '', 'turning it off restores 1.5 px per screen pixel and the vignette', s3);
  ok(await pg.evaluate(() => !!WBYID.lowfx), 'wiki has a Low performance mode article');
  ok(!errs.length, 'no page errors', errs);
  await br.close(); process.exit(fails ? 1 : 0);
})();
