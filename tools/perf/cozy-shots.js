// Graphics pass: screenshots of big.json at close/mid/far zoom, day and night, for before/after comparisons.
// Usage: node cozy-shots.js prefix [port]  (game served on :8765). Writes /tmp/<prefix>-<name>.png
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const pre = process.argv[2] || 'c';
  const save = fs.readFileSync(__dirname + '/big.json', 'utf8');
  const key = /SAVE_KEY = '([^']+)'/.exec(fs.readFileSync(__dirname + '/../../sim.js', 'utf8'))[1];
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(([k, s]) => localStorage.setItem(k, s), [key, save]);
  await pg.goto('http://localhost:' + (process.argv[3] || 8765) + '/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); __game.setSpeed(0); const st = document.createElement('style'); st.textContent = '#tipcard{display:none!important}'; document.head.appendChild(st); });
  const shots = [['zoom', 2.6, 0, .45], ['town-close', 1.6, 0, .45], ['forest', 1.1, 3, .45], ['morning', 1.1, 0, .05], ['town-mid', 0.9, 0, .45], ['far', 0.45, 0, .45], ['farthest', 0.25, 0, .45], ['dusk', 1.2, 0, .74], ['night', 1.2, 0, .88]];
  for (const [name, z, ti, tod] of shots) {
    await pg.evaluate(([z, ti, tod]) => { const g = __game, cam = g.cam, t = g.S.bld.filter(b => b.kind === 'town')[ti]; cam.x = (t.x + 3) * TS; cam.y = (t.y + 2) * TS; if (ti) { const m = new Map(); for (const tr of g.W.trees) { const k = ((tr.x / TS / 8) | 0) + ',' + ((tr.y / TS / 8) | 0); m.set(k, (m.get(k) || 0) + 1); } const [k] = [...m].sort((a, b) => b[1] - a[1])[0]; const [kx, ky] = k.split(',').map(Number); cam.x = (kx * 8 + 4) * TS; cam.y = (ky * 8 + 4) * TS; } cam.z = cam.tz = z; g.S.t = Math.floor(g.S.t / DAY) * DAY + tod * DAY; }, [z, ti, tod]);
    await pg.waitForTimeout(2000);
    await pg.screenshot({ path: `/tmp/${pre}-${name}.png` });
  }
  console.log('errors', errs);
  await br.close();
})();
