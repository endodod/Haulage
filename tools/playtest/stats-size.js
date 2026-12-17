// Point 132: the Ledger and statistics screen keeps the same size on every tab.
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 640 }, { width: 420, height: 800 }]) {
    const pg = await (await br.newContext({ viewport: vp })).newPage();
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://localhost:8765/index.html');
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.evaluate(() => localStorage.clear());
    await pg.click('[data-act="close"]');
    const sizes = {};
    await pg.evaluate(() => window.__game.openStats('led')); await pg.waitForTimeout(600);
    const el = await pg.evaluateHandle(() => document.querySelector('.ledger.stats'));
    for (const t of ['led', 'all', 'res', 'wk', 'led']) {
      await pg.click(`[data-stab="${t}"]`);
      await pg.waitForTimeout(60);
      const anim = await pg.evaluate(() => document.querySelector('.ledger.stats').getAnimations().length);
      ok(anim === 0, `${vp.width}x${vp.height}: tab ${t} switches without the pop-in animation`);
      sizes[t] = await pg.evaluate(() => { const r = document.querySelector('.ledger.stats'); return [r.offsetWidth, r.offsetHeight]; });
    }
    const v = Object.values(sizes).map(String);
    ok(await pg.evaluate(e => e === document.querySelector('.ledger.stats'), el), `${vp.width}x${vp.height}: same sheet element kept across tabs`);
    ok(new Set(v).size === 1, `${vp.width}x${vp.height}: same size on all tabs ${JSON.stringify(sizes)}`);
    ok(sizes.led[1] <= vp.height - 40, `${vp.width}x${vp.height}: fits on screen`);
    ok(!errs.length, `${vp.width}x${vp.height}: no page errors ${errs.join(' ')}`);
  }
  await br.close(); process.exit(fails ? 1 : 0);
})();
