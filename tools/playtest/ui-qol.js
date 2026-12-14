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

  // ---- 2. copy hotkey ----
  const cp = await ev(() => {
    const { G, nearT, T } = H; G.setSpeed(0); G.S.money = 50000;
    const d = nearT('depot', 'millbrook', -6, 8); d.skip = { bread: 1 }; d.prio = 1;
    let w = null; const m = T('millbrook');
    for (let r = 8; r < 30 && !w; r++) for (let dx = -r; dx <= r && !w; dx++) if (G.canPlace('warehouse', m.x + dx, m.y + r, 2).ok) w = G.placeBuilding('warehouse', m.x + dx, m.y + r, 2);
    w.mode = { bread: 2 };
    G.cam.x = (d.x + 1) * 32; G.cam.y = (d.y + 1) * 32; G.cam.z = G.cam.tz = 1;
    return { d: [d.x, d.y, d.dir], w: [w.x, w.y, w.dir] };
  });
  await pg.waitForTimeout(200);
  let [sx, sy] = await scr(cp.d[0] + .5, cp.d[1] + .5);
  await pg.mouse.move(sx, sy); await pg.waitForTimeout(100);
  await pg.keyboard.press('c'); await pg.waitForTimeout(150);
  let ui = await ev(() => ({ m: H.G.UIS.mode, k: H.G.UIS.kind, dir: H.G.UIS.dir, copy: H.G.UIS.copy, card: !!document.querySelector('#fly .card.on[data-k="depot"]') }));
  ok(ui.m === 'build' && ui.k === 'depot' && ui.dir === cp.d[2] && ui.card, 'C over a depot enters build mode with its kind, direction and card highlighted');
  // place the copy somewhere free
  const spot = await ev(() => { const G = H.G, d = H.T('millbrook'); for (let r = 6; r < 30; r++) for (let dx = -r; dx <= r; dx++) { const x = d.x + dx, y = d.y + r; if (G.canPlace('depot', x, y, G.UIS.dir).ok) return [x, y]; } return null; });
  await ev(([x, y]) => { const G = H.G; G.cam.x = (x + .5) * 32; G.cam.y = (y + .5) * 32; }, spot); await pg.waitForTimeout(150);
  [sx, sy] = await scr(spot[0] + .5, spot[1] + .5);
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(150);
  const placed = await ev(([x, y]) => { const b = H.G.S.bld.find(b => b.kind === 'depot' && b.x === x && b.y === y); return b && { skip: b.skip, prio: b.prio, dir: b.dir, lvl: b.lvl }; }, spot);
  ok(placed && placed.skip && placed.skip.bread && placed.prio === 1 && placed.dir === cp.d[2] && placed.lvl === 1, 'copied depot keeps goods filter, priority and direction, at level 1: ' + JSON.stringify(placed));
  await pg.keyboard.press('Escape');
  // rotated warehouse via Ctrl+C
  await ev(w => { const G = H.G, b = G.S.bld.find(b => b.kind === 'warehouse' && b.x === w[0]); G.cam.x = (b.x + 1) * 32; G.cam.y = (b.y + 1) * 32; }, cp.w); await pg.waitForTimeout(150);
  [sx, sy] = await scr(cp.w[0] + .5, cp.w[1] + .5);
  await pg.mouse.move(sx, sy); await pg.waitForTimeout(100);
  await pg.keyboard.press('Control+c'); await pg.waitForTimeout(150);
  ui = await ev(() => ({ m: H.G.UIS.mode, k: H.G.UIS.kind, dir: H.G.UIS.dir, copy: H.G.UIS.copy }));
  ok(ui.k === 'warehouse' && ui.dir === cp.w[2] && ui.copy.mode.bread === 2, 'Ctrl+C copies a warehouse with its modes');
  await pg.keyboard.press('Escape');
  // nothing under cursor / too poor
  await pg.mouse.move(5, 450); await ev(() => { H.G.UIS.hover = [1, 1]; }); await pg.keyboard.press('c'); await pg.waitForTimeout(100);
  ok(await ev(() => H.G.UIS.mode) === 'select', 'C over empty ground does nothing');
  await ev(() => { H.G.S.money = 10; }); await pg.mouse.move(sx, sy); await pg.waitForTimeout(100); await pg.keyboard.press('c'); await pg.waitForTimeout(100);
  ok(await ev(() => H.G.UIS.mode) === 'select', 'C without money shows an error and stays in select');
  await ev(() => { H.G.S.money = 50000; });

  console.log(errs.join('\n') || 'no errors');
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
})();
