// Point 136: the top bar's season and time label keeps one width all day, every season, in normal and compact UI.
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  for (const compact of [false, true]) {
    const r = await pg.evaluate(compact => {
      setCompact(compact); window.__game.setSpeed(0);
      const S = window.__game.S, t0 = S.t, out = { texts: new Set(), w: new Set(), bar: new Set() };
      for (let k = 0; k < 4 * 8 * 2; k++) {
        const rh = k % 2 === 1; // rushNow is a const: write the rush-hour text the way renderTop does
        const i = Math.floor(k / 2); S.t = (i >> 2) * DAY * SEASON_DAYS / 2 + (i % 4) * DAY / 4 + 1;
        renderTop();
        const c = document.getElementById('clock');
        if (rh) c.querySelector('.cv').textContent = SEASONS[seasonIdx()] + ' · rush hour';
        out.texts.add(c.textContent.includes('·') ? c.querySelector('.cv').textContent : '');
        out.w.add(c.offsetWidth); out.bar.add(document.getElementById('topL').offsetWidth);
      }
      S.t = t0; renderTop();
      return { texts: [...out.texts], w: [...out.w], bar: [...out.bar], lh: document.getElementById('clock').offsetHeight };
    }, compact);
    const tag = compact ? 'compact' : 'normal';
    console.log(tag, JSON.stringify(r));
    ok(r.texts.length === 20, `${tag}: label cycled through ${r.texts.length} texts`);
    ok(r.w.length === 1, `${tag}: label width stays ${r.w.join('/')} px`);
    ok(r.bar.length === 1, `${tag}: top bar width stays ${r.bar.join('/')} px`);
    ok(r.lh < 20, `${tag}: label is one line high (${r.lh} px)`);
  }
  ok(!errs.length, 'no page errors ' + errs.join(' '));
  await br.close(); process.exit(fails ? 1 : 0);
})();
