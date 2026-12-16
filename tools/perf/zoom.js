// Perf pass: loads big.json (from big-save.js) and measures frame time while zooming out and in.
// Run from tools/perf with the game served on :8765. Prints frame-time stats and the slowest draw calls per zoom.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const save = fs.readFileSync(__dirname + '/big.json', 'utf8');
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  // the save key from sim.js; set before the game boots so loadGame() picks it up
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  await pg.addInitScript(([k, s]) => localStorage.setItem(k, s), [key, save]);
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); });
  const info = await pg.evaluate(() => ({ bld: __game.S.bld.length, trucks: __game.S.trucks.length, roads: __game.S.road.reduce((a, b) => a + (b ? 1 : 0), 0), speed: __game.SPEED }));
  // per-function timing: wrap the big draw calls
  const FLUSH = process.argv.includes('--flush'); // force raster after each draw call, so its time includes the pixel work
  await pg.evaluate(FLUSH => {
    const fl = FLUSH ? () => ctx.getImageData(0, 0, 1, 1) : () => 0;
    window.PT = {}; window.PF = {}; window.PM = {}; const names = ['updateLockMask', 'updateFogMask', 'drawOverlays', 'drawFog', 'drawWaterGlints', 'drawShoreFoam', 'drawSeaRoutes', 'drawPipes', 'drawRails', 'drawRoads', 'drawOneWay', 'drawJuncCtl', 'drawWear', 'drawBelts', 'watchBuildings', 'drawBuildingShadows', 'drawBuildingIcons', 'drawBuildingAnim', 'drawRival', 'drawHouse', 'drawLandmark', 'drawTrees', 'drawTruckShape', 'drawFX', 'drawRoutes', 'drawCloudShadows', 'drawMist', 'drawGhosts', 'drawAirRoutes', 'drawNight', 'drawBadge', 'drawSnowfall', 'drawLeaves', 'drawStorm', 'drawTownLabels', 'drawRegionLabels', 'drawFXText', 'drawMini', 'tick', 'renderTop', 'renderGoal', 'renderContracts', 'renderInspector', 'renderResearch', 'renderProblems', 'refreshDock', 'renderFleet', 'renderLedger', 'renderStats', 'buildingStatus', 'compositeChunk'];
    for (const n of Object.keys(window)) if (/^draw|^update|^make|^build|^paint/.test(n) && !names.includes(n) && typeof window[n] === 'function' && !['drawPerf'].includes(n)) names.push(n);
    for (const n of names) { const f = window[n]; if (typeof f !== 'function') continue; window[n] = function () { fl(); const t0 = performance.now(); try { return f.apply(this, arguments); } finally { fl(); const d = performance.now() - t0; PT[n] = (PT[n] || 0) + d; PF[n] = (PF[n] || 0) + d; } }; }
    for (const m of ['idle', 'paint', 'shoreStep']) { const f = TERRAIN[m]; TERRAIN[m] = function () { fl(); const t0 = performance.now(); try { return f.apply(this, arguments); } finally { fl(); const d = performance.now() - t0; PT['T.' + m] = (PT['T.' + m] || 0) + d; PF['T.' + m] = (PF['T.' + m] || 0) + d; } }; }
    const td = TERRAIN.draw; TERRAIN.draw = function () { fl(); const t0 = performance.now(); try { return td.apply(this, arguments); } finally { fl(); const d = performance.now() - t0; PT['TERRAIN.draw'] = (PT['TERRAIN.draw'] || 0) + d; PF['TERRAIN.draw'] = (PF['TERRAIN.draw'] || 0) + d; } };
    const r = window.render; window.render = function () { PF = {}; const t0 = performance.now(); try { return r.apply(this, arguments); } finally { const d = performance.now() - t0; PF.render = d; for (const k in PF) PM[k] = Math.max(PM[k] || 0, PF[k]); PT.render = (PT.render || 0) + d; PT.frames = (PT.frames || 0) + 1; } };
  }, FLUSH);
  const out = [];
  // 1) steady frames at fixed zooms
  for (const z of [1.2, .8, .6, .45, .34, .26, .2]) {
    const r = await pg.evaluate(async z => {
      const cam = __game.cam; cam.x = MW * TS / 2; cam.y = MH * TS / 2; cam.z = cam.tz = z;
      await new Promise(r => setTimeout(r, 1500)); // let caches warm
      PT = {}; const iv = []; let last = performance.now();
      await new Promise(res => { let n = 0; const f = now => { iv.push(now - last); last = now; if (++n < 90) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      iv.sort((a, b) => a - b); const fr = PT.frames || 1;
      const top = Object.entries(PT).filter(([k]) => k !== 'frames' && k !== 'render').sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => k + ' ' + (v / fr).toFixed(1));
      return { z, renderMs: +(PT.render / fr).toFixed(1), p50: +iv[45].toFixed(1), p95: +iv[85].toFixed(1), max: +iv[89].toFixed(1), top };
    }, z);
    out.push(r); console.log(JSON.stringify(r));
  }
  // 2) zoom-out and zoom-in by mouse wheel, like a player: record every frame interval
  for (const dir of [1, -1]) {
    await pg.evaluate(z => { const cam = __game.cam; cam.x = MW * TS / 2; cam.y = MH * TS / 2; cam.z = cam.tz = z; }, dir > 0 ? 1.4 : .2);
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => { window.IV = []; window.PT = {}; window.PM = {}; let last = performance.now(); window.REC = true; const f = now => { IV.push(now - last); last = now; if (REC) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await pg.mouse.move(720, 450);
    for (let k = 0; k < 30; k++) { await pg.mouse.wheel(0, dir * 120); await pg.waitForTimeout(50); }
    await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => { REC = false; const iv = IV.slice(1).sort((a, b) => a - b), n = iv.length, fr = PT.frames || 1; const top = Object.entries(PT).filter(([k]) => k !== 'frames' && k !== 'render').sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => k + ' ' + (v / fr).toFixed(1)); PM.paintMax = window.__pmax; PM.fin = window.__fin; console.log(JSON.stringify(window.__pinfo)); const worst = Object.entries(PM).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + v.toFixed(0)); return { worst, frames: n, renderMs: +(PT.render / fr).toFixed(1), p50: +iv[n >> 1].toFixed(1), p95: +iv[Math.floor(n * .95)].toFixed(1), max: +iv[n - 1].toFixed(1), over33: iv.filter(x => x > 33).length, endZ: +__game.cam.z.toFixed(2), top }; });
    r.sweep = dir > 0 ? 'zoom out 1.4→0.2' : 'zoom in 0.2→1.4'; out.push(r); console.log(JSON.stringify(r));
  }
  console.log('save', JSON.stringify(info), 'errors', JSON.stringify(errs.slice(0, 3)));
  await br.close();
})();
