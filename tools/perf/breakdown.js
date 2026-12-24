// Performance pass: per-draw-call cost in normal mode on a save (default huge.json), at device pixel ratio 2.
// Forces raster after each call (getImageData) so the pixel work is counted. Also times the sim tick.
// Usage: node breakdown.js [save] [low]   (game served on :8765)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const save = fs.readFileSync(__dirname + '/' + (process.argv[2] || 'huge.json'), 'utf8'), low = process.argv[3] === 'low';
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: +(process.env.DPR || 2) });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(([k, s, low]) => { localStorage.setItem(k, s); localStorage.setItem('lh_lowfx', low ? '1' : '0'); }, [key, save, low]);
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); });
  // let the terrain finish painting first (it paints in spare time after loading)
  const tl = Date.now(); await pg.waitForFunction(() => { TERRAIN.idle(0, 0, 200); return TERRAIN.done(); }, null, { timeout: 120000, polling: 300 });
  console.log('terrain painted in', Date.now() - tl, 'ms');
  await pg.evaluate(() => {
    const fl = () => ctx.getImageData(0, 0, 1, 1);
    window.PT = {}; const names = ['tick', 'buildingStatus', 'compositeChunk'];
    for (const n of Object.keys(window)) if (/^(draw|update|watch|render|refresh)/.test(n) && typeof window[n] === 'function' && n !== 'render' && n !== 'drawPerf') names.push(n);
    for (const n of names) { const f = window[n]; if (typeof f !== 'function') continue; window[n] = function () { const top = !window.__in; if (top) { window.__in = 1; fl(); } const t0 = performance.now(); try { return f.apply(this, arguments); } finally { if (top) { fl(); window.__in = 0; } const d = performance.now() - t0; PT[n] = (PT[n] || 0) + d; } }; }
    const td = TERRAIN.draw; TERRAIN.draw = function () { fl(); const t0 = performance.now(); try { return td.apply(this, arguments); } finally { fl(); PT['TERRAIN.draw'] = (PT['TERRAIN.draw'] || 0) + performance.now() - t0; } };
    const r = window.render; window.render = function () { const t0 = performance.now(); try { return r.apply(this, arguments); } finally { fl(); PT.render = (PT.render || 0) + performance.now() - t0; PT.frames = (PT.frames || 0) + 1; } };
  });
  for (const z of (process.argv[4] || '1.6,1,.7,.45,.3').split(',').map(Number)) {
    const r = await pg.evaluate(async z => {
      const cam = __game.cam; cam.x = MW * TS / 2; cam.y = MH * TS / 2; cam.z = cam.tz = z;
      await new Promise(r => setTimeout(r, 2500)); PT = {}; const t0 = performance.now();
      await new Promise(r => setTimeout(r, 3000)); const s = (performance.now() - t0) / 1000, fr = PT.frames || 1;
      const top = Object.entries(PT).filter(([k]) => k !== 'frames' && k !== 'render' && k !== 'tick').sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ' ' + (v / fr).toFixed(1));
      return { z, fps: +(fr / s).toFixed(0), renderMs: +(PT.render / fr).toFixed(1), tickMsPerS: +((PT.tick || 0) / s).toFixed(0), top };
    }, z);
    console.log(JSON.stringify(r));
  }
  if (errs.length) console.log('errors', errs.slice(0, 3));
  await br.close();
})();
