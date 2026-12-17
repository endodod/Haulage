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
  ok(!s0.low && s0.dpr === 2 && /Off/.test(s0.label), 'off by default, full resolution', s0);
  await pg.click('#btnMenu'); await pg.waitForTimeout(150);
  await pg.click('#mLowFx'); await pg.waitForTimeout(300);
  const s1 = await st();
  ok(s1.low && s1.dpr === 1 && s1.cw === 1440 && /On/.test(s1.label) && s1.vig === 'none', 'menu button turns it on: 1 px per screen pixel, no vignette', s1);
  // frames are capped at 30 a second and the game keeps ticking
  const r = await pg.evaluate(async () => {
    __game.setSpeed(1); const t0 = __game.S.t; let n = 0; const r0 = window.render; window.render = function () { n++; return r0.apply(this, arguments); };
    await new Promise(r => setTimeout(r, 2000)); window.render = r0; return { fps: n / 2, dt: __game.S.t - t0 };
  });
  ok(r.fps <= 33 && r.dt > 1.5, 'at most 30 frames a second, game time still runs', r);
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
  ok(!s3.low && s3.dpr === 2 && s3.vig === '', 'turning it off restores full resolution and the vignette', s3);
  ok(await pg.evaluate(() => !!WBYID.lowfx), 'wiki has a Low performance mode article');
  ok(!errs.length, 'no page errors', errs);
  await br.close(); process.exit(fails ? 1 : 0);
})();
