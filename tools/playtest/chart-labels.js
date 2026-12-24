// Small statistics charts: day labels never overlap, and the live entry says "Today" (bug from FEATURES.md).
const { chromium } = require('playwright'); const fs = require('fs');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.click('[data-act="close"]').catch(() => {});
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  for (const days of [2, 7, 12]) {
    await pg.evaluate(n => { window.__game.newGame(); window.__game.S.nextEvent = 1e12; H.run(60 * n); }, days);
    await pg.evaluate(() => window.__game.openStats('all')); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => [...document.querySelectorAll('.lchart')].map(svg => {
      const t = [...svg.querySelectorAll('text.tx')].filter(e => +e.getAttribute('y') > 20), b = t.map(e => e.getBBox()).sort((a, c) => a.x - c.x);
      let ov = 0; for (let i = 1; i < b.length; i++) if (b[i].x < b[i - 1].x + b[i - 1].width) ov++;
      const W = svg.viewBox.baseVal.width;
      return { ov, out: b.some(x => x.x < -1 || x.x + x.width > W + 1), today: t.filter(e => e.textContent === 'Today').length, txt: t.map(e => e.textContent).join(' ') };
    }));
    ok(r.length && r.every(c => !c.ov && !c.out), `${days} days: no overlapping or clipped day labels ${JSON.stringify(r.map(c => c.txt))}`);
    ok(r.every(c => c.today === 1), `${days} days: the live entry is labelled "Today" once`);
    await pg.evaluate(() => document.querySelector('[data-act="close"]').click());
  }
  ok(!errs.length, 'no page errors ' + errs.join(' '));
  await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
