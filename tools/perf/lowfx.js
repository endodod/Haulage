// Point 130: compares frame cost with low performance mode off and on.
// Loads big.json (from big-save.js) on a 1440x900 screen at device pixel ratio 2 (like a laptop's retina screen),
// then times render() with the pixel work forced (getImageData), plus the simulation and the UI refreshes, at a few zooms.
// Run from tools/perf with the game served on :8765: node lowfx.js
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const save = fs.readFileSync(__dirname + '/' + (process.argv[2] || 'big.json'), 'utf8');
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  const br = await chromium.launch();
  const res = {};
  for (const low of [false, true]) {
    const pg = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(([k, s, low]) => { localStorage.setItem(k, s); localStorage.setItem('lh_lowfx', low ? '1' : '0'); }, [key, save, low]);
    await pg.goto('http://localhost:8765/index.html');
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
    await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); __game.setSpeed && __game.setSpeed(2); });
    await pg.evaluate(() => {
      window.PT = { render: 0, frames: 0, tick: 0 };
      const r = window.render; window.render = function () { const t0 = performance.now(); try { return r.apply(this, arguments); } finally { ctx.getImageData(0, 0, 1, 1); PT.render += performance.now() - t0; PT.frames++; } };
      const tk = window.tick; window.tick = function () { const t0 = performance.now(); try { return tk.apply(this, arguments); } finally { PT.tick += performance.now() - t0; } };
    });
    const rows = [];
    for (const z of [1.6, 1, .7, .45]) {
      const r = await pg.evaluate(async z => {
        const cam = __game.cam; cam.x = MW * TS / 2; cam.y = MH * TS / 2; cam.z = cam.tz = z;
        await new Promise(r => setTimeout(r, 2500)); // let caches warm
        PT.render = 0; PT.frames = 0; PT.tick = 0; const t0 = performance.now();
        await new Promise(r => setTimeout(r, 4000));
        const s = (performance.now() - t0) / 1000;
        return { z, renderMs: +(PT.render / PT.frames).toFixed(1), drawsPerSec: +(PT.frames / s).toFixed(0), cpuPerSec: +((PT.render + PT.tick) / s).toFixed(0), tickPerSec: +(PT.tick / s).toFixed(0) };
      }, z);
      rows.push(r);
    }
    res[low ? 'low' : 'normal'] = rows;
    for (const z of [1.3, .5]) {
      await pg.evaluate(z => { const cam = __game.cam; const t = __game.S.bld.find(b => b.kind === 'town'); cam.x = (t.x + 2) * TS; cam.y = (t.y + 2) * TS; cam.z = cam.tz = z; }, z);
      await pg.waitForTimeout(2500);
      await pg.screenshot({ path: __dirname + `/lowfx-${low ? 'on' : 'off'}-z${z}.png` });
    }
    if (errs.length) console.log('errors', low, errs);
    await pg.close();
  }
  console.log('zoom | normal ms/frame | low ms/frame | normal CPU ms/s | low CPU ms/s');
  res.normal.forEach((n, i) => { const l = res.low[i]; console.log(`${n.z} | ${n.renderMs} | ${l.renderMs} | ${n.cpuPerSec} (${n.drawsPerSec} fps, sim ${n.tickPerSec}) | ${l.cpuPerSec} (${l.drawsPerSec} fps, sim ${l.tickPerSec})`); });
  await br.close();
})();
