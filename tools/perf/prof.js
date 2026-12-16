// Perf pass: CPU profile of a zoom-out sweep on big.json; prints the top functions by self time.
// Usage: node prof.js [startZ endZ]   (game served on :8765)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const z0 = +(process.argv[2] || 1.4), z1 = +(process.argv[3] || .2);
  const save = fs.readFileSync(__dirname + '/big.json', 'utf8');
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  await pg.addInitScript(([k, s]) => localStorage.setItem(k, s), [key, save]);
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); });
  await pg.evaluate(z => { const cam = __game.cam; cam.x = MW * TS / 2; cam.y = MH * TS / 2; cam.z = cam.tz = z; }, z0);
  await pg.waitForTimeout(1500);
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await pg.mouse.move(720, 450);
  const steps = Math.round(Math.abs(Math.log(z1 / z0) / Math.log(1.12))) + 2, dir = z1 < z0 ? 1 : -1;
  for (let k = 0; k < steps; k++) { await pg.mouse.wheel(0, dir * 120); await pg.waitForTimeout(50); }
  await pg.waitForTimeout(3000);
  const { profile } = await cdp.send('Profiler.stop');
  const self = {}, byId = new Map(profile.nodes.map(n => [n.id, n])); const dt = {};
  for (let i = 0; i < profile.samples.length; i++) { const n = byId.get(profile.samples[i]); const cf = n.callFrame; const k = (cf.functionName || '(anon)') + ' ' + (cf.url.split('/').pop() || '') + ':' + (cf.lineNumber + 1); self[k] = (self[k] || 0) + (profile.timeDeltas[i] || 0); }
  const tot = Object.values(self).reduce((a, b) => a + b, 0);
  console.log('total ms', (tot / 1000).toFixed(0), 'endZ', await pg.evaluate(() => __game.cam.z.toFixed(2)));
  for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log((v / 1000).toFixed(0).padStart(6), (100 * v / tot).toFixed(1).padStart(5) + '%', k);
  await br.close();
})();
