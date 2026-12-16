// Point 112: workers overview (Statistics → Workers) and worker range rings on the map.
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const OUT = process.env.SHOTS || '.';
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);

  const setup = await ev(() => {
    const { G, nearT, gat, road, T, run } = H; G.setSpeed(0); G.S.money = 50000;
    const f = gat('farm', 'millbrook'), f2 = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(f2, d); road(m, d); road(d, T('millbrook'));
    run(5);
    const t = T('millbrook'); G.cam.x = t.x * 32; G.cam.y = t.y * 32; G.cam.z = .4;
    const sum = [f, f2, m].filter(Boolean).reduce((a, b) => a + (b.wby && b.wby[t.id] || 0), 0);
    return { town: t.id, emp: t.employed, sum, farm: f && f.id, wby: f && f.wby, wgot: f && f.wgot };
  });
  ok(setup.farm && setup.wby && setup.wby[setup.town] === setup.wgot, 'assignWorkers records workers per town (wby)');
  ok(setup.emp === setup.sum, `town employed (${setup.emp}) = sum over its buildings (${setup.sum})`);

  // the Workers tab
  await pg.keyboard.press('t'); await pg.waitForTimeout(400);
  await pg.click('[data-stab="wk"]'); await pg.waitForTimeout(400);
  const txt = await ev(() => document.getElementById('modal').textContent);
  ok(/Millbrook/.test(txt) && /Works at/.test(txt) && /Farm ×2/.test(txt), 'workers tab lists Millbrook and its farms');
  ok(/Short of workers/.test(txt) && /All towns/.test(txt), 'workers tab has summary and short-of-workers cards');
  ok(!(await ev(() => !!document.querySelector('#modal .srange'))), 'no date range buttons on the workers tab');
  await pg.screenshot({ path: OUT + '/workers-tab.png' });
  // live: a new building shows up within a couple of seconds
  await ev(() => { H.G.setSpeed(1); H.nearT('bakery', 'millbrook', -6, 4); });
  await pg.waitForTimeout(3300);
  ok(/Bakery ×2/.test(await ev(() => document.getElementById('modal').textContent)), 'workers tab updates live');
  await ev(() => H.G.setSpeed(0));

  // show on map: selects the town and closes the sheet
  await pg.click(`tr[data-wkshow="${setup.town}"]`); await pg.waitForTimeout(300);
  const sel = await ev(() => ({ sel: UIS.sel, hid: document.getElementById('modal').classList.contains('hidden') }));
  ok(sel.sel === setup.town && sel.hid, 'clicking a town closes the sheet and selects it');
  await ev(() => { window.__wk = 0; const o = wkCircle; window.wkCircle = function () { window.__wk++; return o.apply(this, arguments); }; });
  const calls = async () => { await ev(() => { window.__wk = 0; }); await pg.waitForTimeout(400); return ev(() => window.__wk); };
  ok(await calls() > 0, 'selected town draws its worker range');
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: OUT + '/workers-town-selected.png' });
  await ev(id => select(id), setup.farm);
  ok(await calls() > 0, 'selected farm draws the range of the town it hires from');
  await ev(() => select(null));
  ok(await calls() === 0, 'nothing drawn with nothing selected');
  // keep the ghost under a fixed tile (the real mouse would move it)
  await ev(() => { window.__hv = () => { const t = H.T('millbrook'); UIS.hover = [t.x + 8, t.y - 6]; requestAnimationFrame(window.__hv); }; window.__hv(); setMode('build', 'farm'); });
  { const n = await calls(); ok(n > 0, 'placing a farm shows town ranges' + (n ? '' : ' ' + await ev(() => JSON.stringify([UIS.mode, UIS.kind, UIS.hover, !!UIS.place, wkTowns().length])))); }
  await ev(() => setMode('build', 'depot'));
  ok(await calls() === 0, 'placing a depot does not');
  await ev(() => { window.__hv = () => {}; setMode('select'); });
  // the town panel link opens the tab
  await ev(id => select(id), setup.town); await pg.waitForTimeout(200);
  await pg.click('[data-act="workers"]'); await pg.waitForTimeout(300);
  ok(await ev(() => document.getElementById('modal').dataset.kind === 'stats' && statTab === 'wk'), 'town panel link opens the workers tab');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
