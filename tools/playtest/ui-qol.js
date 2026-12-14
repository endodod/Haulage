// Workstream E: statistics screen, copy hotkey and other UI / quality-of-life features.
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const boot = async () => {
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  };
  await pg.goto('http://localhost:8765/index.html');
  await boot();
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);
  const kind = () => ev(() => document.getElementById('modal').dataset.kind);
  const scr = async (tx, ty) => ev(([tx, ty]) => { const G = H.G; return [(tx * 32 - G.cam.x) * G.cam.z + innerWidth / 2, (ty * 32 - G.cam.y) * G.cam.z + innerHeight / 2]; }, [tx, ty]);

  // ---- 1. statistics screen ----
  await ev(() => {
    const { G, nearT, gat, road, T, run } = H; G.setSpeed(0); G.S.money = 20000;
    const f = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(m, d); road(d, T('millbrook'));
    run(60 * 4);
  });
  await pg.keyboard.press('t'); await pg.waitForTimeout(1300);
  ok(await kind() === 'stats', 'T opens the statistics screen');
  const st = await ev(() => ({ svg: document.querySelectorAll('#modal svg.lchart').length, txt: document.getElementById('modal').textContent, hist: H.G.S.hist.length, h0: H.G.S.hist[H.G.S.hist.length - 1] }));
  ok(st.hist >= 3 && st.svg >= 3, `charts drawn (${st.svg}) from ${st.hist} days`);
  ok(st.h0 && st.h0.fl && st.h0.m != null && st.h0.g, 'daily entry has money, fleet and per-good fields');
  ok(/Deliveries per good/.test(st.txt) && /Fleet and network/.test(st.txt), 'sections present');
  await pg.screenshot({ path: 'v_stats.png' });
  await pg.click('[data-srange="7"]'); await pg.waitForTimeout(200);
  ok(await ev(() => document.querySelector('[data-srange="7"]').classList.contains('on')), 'range switch works');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  ok(await ev(() => document.getElementById('modal').classList.contains('hidden')), 'Esc closes it');
  await pg.click('#btnStats'); await pg.waitForTimeout(200);
  ok(await kind() === 'stats', 'button opens it');
  await pg.keyboard.press('Escape');
  // chapter summary + save/load
  await ev(() => { H.G.completeChapter(); });
  await pg.click('[data-act="close"]');
  await ev(() => H.G.saveGame());
  await pg.reload(); await boot();
  const re = await ev(() => ({ hist: H.G.S.hist.length, cs: H.G.S.chapSum.length, fl: !!H.G.S.hist[0].fl }));
  ok(re.hist >= 3 && re.cs === 1 && re.fl, 'history and chapter summary survive save/load');
  await ev(() => H.G.openStats()); await pg.waitForTimeout(200);
  ok(/Chapters/.test(await ev(() => document.getElementById('modal').textContent)), 'chapter table shown');
  await pg.keyboard.press('Escape');

  console.log(errs.join('\n') || 'no errors');
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
})();
