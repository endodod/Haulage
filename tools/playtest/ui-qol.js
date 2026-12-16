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
  // point 129: ledger and statistics are one screen; L and the top bar button open the Ledger tab, T the last statistics tab
  await pg.click('#btnLedger'); await pg.waitForTimeout(200);
  const lg = await ev(() => ({ on: (document.querySelector('[data-stab].on') || {}).textContent, txt: document.getElementById('modal').textContent, tabs: [...document.querySelectorAll('[data-stab]')].map(b => b.textContent) }));
  ok(await kind() === 'stats' && lg.on === 'Ledger', `ledger button opens the merged screen on its Ledger tab (${lg.on})`);
  ok(lg.tabs.join('|') === 'Ledger|Overview|Per resource|Workers', `four tabs (${lg.tabs.join('|')})`);
  ok(/Earned and upkeep/.test(lg.txt) && /Loans/.test(lg.txt) && /Last quarter by chain/.test(lg.txt) && /In this range/.test(lg.txt) && /Towns/.test(lg.txt), 'Ledger tab has money chart, loans, quarter report, range totals, towns');
  ok(!/Earned and upkeep/.test(await ev(() => { statTab = 'all'; renderStats(); return document.getElementById('modal').textContent; })), 'money cards are not repeated on Overview');
  ok(await ev(() => !document.getElementById('btnStats') && !document.getElementById('mStats')), 'no separate statistics button or menu entry');
  // per-resource tab (point 66)
  await pg.click('[data-stab="res"]'); await pg.waitForTimeout(200);
  const rs = await ev(() => { const m = document.getElementById('modal'), h = H.G.S.hist[H.G.S.hist.length - 1];
    return { chips: [...m.querySelectorAll('[data-sgood]')].map(b => b.dataset.sgood), on: (m.querySelector('[data-sgood].on') || {}).dataset, txt: m.textContent, svg: m.querySelectorAll('svg.lchart').length,
      wheatMade: H.G.S.hist.reduce((a, d) => a + ((d.mk || {}).wheat || 0), 0), wheatUsed: H.G.S.hist.reduce((a, d) => a + ((d.us || {}).wheat || 0), 0), st: h.st, rv: h.rv }; });
  ok(rs.chips.includes('wheat') && rs.chips.includes('bread'), `resource chips list wheat and bread (${rs.chips.join(',')})`);
  ok(rs.wheatMade > 0 && rs.wheatUsed > 0 && rs.st && rs.rv, `daily entries record made ${rs.wheatMade} / used ${rs.wheatUsed} / stock / income per good`);
  ok(rs.svg >= 3 && /Made by/.test(rs.txt) && /Used by/.test(rs.txt) && /Farm/.test(rs.txt + '') , 'resource tab shows charts and made-by / used-by');
  // flow table (point 100)
  const ft = await ev(() => { const t = document.querySelector('#modal table.flowt'); if (!t) return null;
    const row = g => { const r = t.querySelector(`tr[data-sgood="${g}"]`); return r ? [...r.cells].map(c => c.textContent) : null; };
    return { head: [...t.rows[0].cells].map(c => c.textContent), wheat: row('wheat'), bread: row('bread') }; });
  ok(ft && ft.head.join('|') === 'Good|Made|Into other goods|To towns|Spoiled or lost|Left over', `flow table has its columns (${ft && ft.head.join('|')})`);
  ok(ft && ft.wheat && +ft.wheat[1] > 0 && +ft.wheat[2] > 0, `wheat row shows made and into other goods per day (${ft && ft.wheat})`);
  ok(ft && ft.bread && +ft.bread[1] > 0, `bread row shows made per day (${ft && ft.bread})`);
  await pg.click('table.flowt tr[data-sgood="bread"]'); await pg.waitForTimeout(200);
  ok(await ev(() => document.querySelector('[data-sgood="bread"].on') !== null && /Bakery/.test(document.getElementById('modal').textContent)), 'clicking a flow row picks that good');
  await pg.click('[data-sgood="bread"]'); await pg.waitForTimeout(200);
  const rb = await ev(() => document.getElementById('modal').textContent);
  ok(/Bakery/.test(rb) && /Delivered to towns/.test(rb), 'picking bread shows the bakery as maker');
  await pg.screenshot({ path: 'v_stats_res.png' });
  await pg.keyboard.press('Escape'); await pg.keyboard.press('l'); await pg.waitForTimeout(200);
  ok(await ev(() => statTab === 'led'), 'L opens the Ledger tab');
  await pg.keyboard.press('Escape'); await pg.keyboard.press('t'); await pg.waitForTimeout(200);
  ok(await ev(() => statTab === 'res'), 'T reopens the statistics tab used last (Per resource)');
  await pg.click('[data-stab="all"]'); await pg.waitForTimeout(100);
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

  // ---- 40. supply overlay ----
  await ev(() => { const G = H.G, m = H.T('millbrook'); G.cam.x = (m.x + 1) * 32; G.cam.y = (m.y + 1) * 32; G.cam.z = G.cam.tz = .8; });
  await pg.keyboard.press('o'); await pg.waitForTimeout(300);
  ok(await ev(() => H.G.UIS.overlay) === 'supply', 'O turns the supply overlay on');
  await pg.screenshot({ path: 'v_supply.png' });
  await pg.keyboard.press('o'); await pg.waitForTimeout(100);
  ok(await ev(() => H.G.UIS.overlay) === null, 'O again turns it off');

  // ---- 41. route view ----
  await ev(() => H.G.setSpeed(1));
  await pg.waitForFunction(() => H.G.S.trucks.some(t => t.state !== 'home' && t.path), null, { timeout: 20000 });
  const trp = await ev(() => { const G = H.G; G.setSpeed(0); const t = G.S.trucks.find(t => t.state !== 'home' && t.path); G.cam.x = t.x; G.cam.y = t.y; G.cam.z = G.cam.tz = 1.2; return [t.id, t.x, t.y]; });
  await pg.waitForTimeout(200);
  [sx, sy] = await ev(([x, y]) => { const G = H.G; return [(x - G.cam.x) * G.cam.z + innerWidth / 2, (y - G.cam.y) * G.cam.z + innerHeight / 2]; }, [trp[1], trp[2]]);
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(300);
  const vs = await ev(() => ({ veh: H.G.UIS.veh, insp: document.getElementById('insp').textContent }));
  ok(vs.veh && vs.veh.k === 'truck' && vs.veh.id === trp[0] && /Truck/.test(vs.insp), 'clicking a truck selects it and shows its panel');
  await pg.screenshot({ path: 'v_route.png' });
  await pg.click('#insp [data-vact="depot"]'); await pg.waitForTimeout(200);
  ok(await ev(() => { const b = H.G.BY.get(H.G.UIS.sel); return b && b.kind === 'depot' && !H.G.UIS.veh; }), 'Show depot selects the depot (its trucks’ routes are drawn)');
  await pg.keyboard.press('Escape');
  // line vehicle pick
  const lk = await ev(() => { const { G, nearIn } = H; G.S.research.shipping = 1; G.S.money = 99999; const ch0 = G.S.chapter; G.S.chapter = 4; const a = nearIn('harbour', 80, 108, 1, 20), b = nearIn('harbour', 76, 124, 4, 20); G.S.chapter = ch0; if (!a || !b) return 'noharbour'; const p = G.planLink('sea', a, b); if (!p.ok) return p.reason; const L = G.buildLink('sea', a, b, p); const [wx, wy] = polyAt(L.poly, L.veh.s); const atStop = G.pickVehicle(wx, wy); L.veh.state = 'go'; L.veh.s = L.poly.total / 2; const [vx, vy] = polyAt(L.poly, L.veh.s); const x = G.pickVehicle(vx, vy); L.veh.state = 'wait'; L.veh.s = 0; return { id: L.id, pick: x, atStop }; });
  ok(lk && (lk.pick && lk.pick.k === 'link'), 'pickVehicle finds a ferry on its route ' + JSON.stringify(lk));
  ok(lk && !lk.atStop, 'a ferry waiting at its harbour leaves the click to the harbour ' + JSON.stringify(lk));
  if (lk && lk.id) { await ev(id => H.G.selectVehicle({ k: 'link', id }), lk.id); await pg.waitForTimeout(200); ok(/Ferry/.test(await ev(() => document.getElementById('insp').textContent)), 'ferry panel shown'); await pg.keyboard.press('Escape'); }

  // ---- 42. problems list ----
  await ev(() => { const { nearT } = H; nearT('depot', 'millbrook', 12, -10); }); // a depot with no road
  await pg.waitForTimeout(1300);
  const pb = await ev(() => ({ n: H.G.collectProblems().length, badge: document.querySelector('#btnProb .cnt').textContent }));
  ok(pb.n > 0 && +pb.badge > 0, 'problems found and badge shows a count: ' + JSON.stringify(pb));
  await pg.click('#btnProb'); await pg.waitForTimeout(300);
  ok(await ev(() => !document.getElementById('probs').classList.contains('hidden') && document.querySelectorAll('#probs [data-pid]').length > 0), 'problems panel lists entries');
  await pg.screenshot({ path: 'v_problems.png' });
  const pid = await ev(() => +document.querySelector('#probs [data-pid]').dataset.pid);
  await pg.click('#probs [data-pid]'); await pg.waitForTimeout(200);
  ok(await ev(() => H.G.UIS.sel) === pid, 'clicking a problem selects that building');
  await pg.click('#btnProb'); await pg.keyboard.press('Escape');

  // ---- 44. photo mode ----
  await pg.keyboard.press('p'); await pg.waitForTimeout(200);
  ok(await ev(() => document.body.classList.contains('photo') && getComputedStyle(document.getElementById('dockWrap')).display === 'none'), 'P hides the UI');
  for (let i = 0; i < 25; i++) await pg.mouse.wheel(0, 300);
  await pg.waitForTimeout(400);
  ok(await ev(() => H.G.cam.tz < .2), 'photo mode zooms out past the normal limit: ' + await ev(() => H.G.cam.tz));
  await pg.screenshot({ path: 'v_photo.png' });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  ok(await ev(() => !document.body.classList.contains('photo') && H.G.cam.tz >= .2), 'Esc leaves photo mode and restores zoom limits');

  // ---- 67. per-second rates in building panels ----
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  const rt = await ev(() => {
    const { G, nearT, gat } = H; G.newGame(); G.S.money = 1e6;
    const m = document.getElementById('modal'); if (m) m.classList.add('hidden');
    const f = gat('farm', 'millbrook'), bak = nearT('bakery', 'millbrook', 4, -3);
    const r1 = bldRates(f), r2 = bldRates(bak);
    select(bak.id); const txt = document.getElementById('insp').innerText;
    G.upgradeBuilding(bak); const r3 = bldRates(bak);
    select(null);
    return { r1, r2, r3, txt, want: 1 / KINDS.bakery.time, need: KINDS.bakery.inp.wheat / KINDS.bakery.time };
  });
  ok(Math.abs(rt.r2.out - rt.want) < 1e-6 && Math.abs(rt.r2.inp.wheat - rt.need) < 1e-6, 'bakery rates: output and wheat per second match its recipe: ' + JSON.stringify(rt.r2));
  ok(rt.r1.out > 0 && rt.r3.out > rt.r2.out, 'farm makes wheat per second; an upgrade raises the bakery rate');
  ok(/\/s/.test(rt.txt) && /\/day/.test(rt.txt) && /farm/.test(rt.txt), 'bakery panel shows per-second and per-day rates and how many farms feed it');

  console.log(errs.join('\n') || 'no errors');
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
})();
