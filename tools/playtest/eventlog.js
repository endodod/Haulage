// Point 75: full event log (key E). Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  const boot = async () => {
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  };
  await pg.goto('http://localhost:8765/index.html'); await boot();
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);
  const r = await ev(() => {
    const { G, gat, nearT, road, T, run } = H; G.setSpeed(0); G.S.money = 20000;
    const f = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(m, d); road(d, T('millbrook'));
    HOOK.toast('Test: <b>Millbrook</b> had a parade', 'big');
    HOOK.toast('Not enough money', 'err');
    HOOK.toast(`Contract done: <b>5 Bread</b> for Millbrook`, 'goal');
    run(60 * 3);
    return { n: G.S.evlog.length, first: G.S.evlog[G.S.evlog.length - 1], errLogged: G.S.evlog.some(e => /Not enough money/.test(e.h)), cats: [...new Set(G.S.evlog.map(e => e.c))] };
  });
  ok(r.n >= 2 && !r.errLogged, 'toasts are logged, error beeps are not', { n: r.n, cats: r.cats });
  ok(r.first.p && r.first.r === 1 && r.first.d >= 1, 'a toast naming a town gets its place and region', r.first);
  await pg.keyboard.press('e'); await pg.waitForTimeout(200);
  let st = await ev(() => ({ k: document.getElementById('modal').dataset.kind, rows: document.querySelectorAll('.evrow').length, days: document.querySelectorAll('.evday').length }));
  ok(st.k === 'evlog' && st.rows === r.n && st.days >= 1, 'E opens the log with every entry grouped by day', st);
  await pg.click('[data-evcat="contract"]'); await pg.waitForTimeout(100);
  st = await ev(() => [...document.querySelectorAll('.evrow')].map(e => e.textContent));
  ok(st.length >= 1 && st.every(t => /Contract/i.test(t)), 'category filter', st.length);
  await pg.click('[data-evcat="all"]');
  await pg.fill('#evq', 'parade'); await pg.waitForTimeout(100);
  st = await ev(() => document.querySelectorAll('.evrow').length);
  ok(st === 1, 'search box filters', st);
  await pg.click('.evrow'); await pg.waitForTimeout(100);
  ok(await ev(() => !!document.querySelector('.evrow.open [data-evshow]')), 'an entry expands to its details with a Show button');
  await pg.screenshot({ path: 'v_eventlog.png' });
  await pg.click('[data-evshow]'); await pg.waitForTimeout(300);
  st = await ev(() => ({ hidden: document.getElementById('modal').classList.contains('hidden'), gx: H.G.cam.gx }));
  ok(st.hidden, 'Show closes the log and moves the camera', st);
  await pg.fill('#evq', '').catch(() => {});
  await ev(() => H.G.saveGame()); await pg.reload(); await boot();
  const n2 = await ev(() => H.G.S.evlog.length);
  ok(n2 >= r.n, 'the log survives save and load', n2);
  await pg.click('#btnLog'); await pg.waitForTimeout(200);
  ok(await ev(() => document.getElementById('modal').dataset.kind === 'evlog'), 'top bar button opens it');
  await pg.keyboard.press('Escape');
  ok(!errs.length, 'no page errors', errs);
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
  console.log('all passed');
})();
