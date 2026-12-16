// Perf pass: screenshots of big.json at several zooms (to compare looks before/after a render change). Usage: node shots.js prefix
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const pre = process.argv[2] || 'z';
  const save = fs.readFileSync(__dirname + '/big.json', 'utf8');
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1200, height: 800 } });
  await pg.addInitScript(([k, s]) => localStorage.setItem(k, s), [key, save]);
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); __game.setSpeed(0); });
  for (const z of [.2, .3, .45, .8]) {
    await pg.evaluate(z => { const cam = __game.cam, t = __game.S.bld.find(b => b.kind === 'town'); cam.x = t.x * TS; cam.y = t.y * TS; cam.z = cam.tz = z; }, z);
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: `/tmp/${pre}-${z}.png` });
  }
  await br.close();
})();
