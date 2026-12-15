// Point 95: Road is a dock category with an item bar (road kinds and junction controls). Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 760 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  await pg.addStyleTag({ content: '#tipcard{display:none!important}' }); await pg.evaluate(() => { document.querySelectorAll('button').forEach(b => { if (/Skip all/.test(b.textContent)) b.click(); }); H.G.setSpeed(0); });
  const ev = (f, a) => pg.evaluate(f, a);
  await pg.keyboard.press('q'); await pg.waitForTimeout(150);
  const bar = await ev(() => ({ mode: UIS.mode, open: !$('fly').classList.contains('hidden'), cards: [...document.querySelectorAll('#fly .card[data-r]')].map(c => c.dataset.r + (c.classList.contains('lock') ? '!' : '') + (c.classList.contains('on') ? '*' : '')) }));
  ok(bar.mode === 'road' && bar.open && bar.cards.length === 8, 'Q opens road mode and the Road item bar with 8 items', bar);
  ok(bar.cards[0] === 'road*' && bar.cards.slice(5).every(c => c.endsWith('!')), 'Road is picked, junction controls are locked before Traffic Control', bar.cards);
  await pg.click('#fly .card[data-r="ra"]'); await pg.waitForTimeout(100);
  ok(await ev(() => UIS.mode) === 'road', 'a locked item does not switch tools');
  // research, a + crossing, then the Priority sign tool on its junction
  const C = await ev(() => {
    const { G } = H; G.S.money = 50000; H.surveyed(); S.research.traffic = 1; S.research.highways = 1; refreshDock();
    const T = H.T('millbrook'); let cx = -1, cy = -1;
    outer: for (let y = T.y - 25; y < T.y + 25; y++) for (let x = T.x - 25; x < T.x + 25; x++) {
      let good = true; for (let dy = -3; dy <= 3 && good; dy++) for (let dx = -3; dx <= 3 && good; dx++) { const i = idx(x + dx, y + dy); if (!inb(x + dx, y + dy) || W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) good = false; }
      if (good) { cx = x; cy = y; break outer; }
    }
    const p1 = G.planRoad(idx(cx - 2, cy), idx(cx + 2, cy)); G.buildRoad(p1); const p2 = G.planRoad(idx(cx, cy - 2), idx(cx, cy + 2)); G.buildRoad(p2);
    cam.x = cam.tx = (cx + .5) * TS; cam.y = cam.ty = (cy + .5) * TS; cam.z = cam.tz = 1.5; if ('gx' in cam) cam.gx = null;
    return [cx, cy, isJunc(idx(cx, cy))];
  });
  ok(C[2], 'test crossing is a junction');
  await pg.waitForTimeout(300);
  await pg.click('#fly .card[data-r="hw"]'); await pg.waitForTimeout(100);
  ok(await ev(() => UIS.mode === 'road' && UIS.roadKind === 'hw'), 'the Highway item sets road mode with highways');
  await pg.click('#fly .card[data-r="pr"]'); await pg.waitForTimeout(100);
  ok(await ev(() => UIS.mode === 'jctl' && UIS.jctl === 'pr' && !!document.querySelector('#fly .card[data-r="pr"].on')), 'the Priority sign item switches to junction tool mode');
  const scr = (tx, ty) => ev(([tx, ty]) => [(tx * TS + 16 - cam.x) * cam.z + innerWidth / 2, (ty * TS + 16 - cam.y) * cam.z + innerHeight / 2], [tx, ty]);
  let p = await scr(C[0] + 1, C[1] + 1); await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(100);
  ok(await ev(([x, y]) => !(S.junc && S.junc[idx(x, y)]), [C[0], C[1]]), 'a click next to the junction builds nothing');
  const m0 = await ev(() => S.money);
  p = await scr(C[0], C[1]); await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(100);
  const j = await ev(([x, y]) => S.junc && S.junc[idx(x, y)], [C[0], C[1]]);
  ok(j && j.t === 'pr' && m0 - await ev(() => S.money) === 20, 'a click on the junction builds a priority sign', j);
  await pg.click('#fly .card[data-r="tl"]'); await pg.waitForTimeout(100);
  await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(100);
  ok(await ev(([x, y]) => S.junc[idx(x, y)].t, [C[0], C[1]]) === 'tl', 'traffic lights replace the sign');
  await pg.screenshot({ path: '/tmp/roadcat.png' });
  // the junction panel way still works: road mode, click the junction
  await pg.addStyleTag({ content: '#tipcard{display:none!important}' });
  await pg.click('#fly .card[data-r="road"]'); await pg.waitForTimeout(100);
  await pg.mouse.click(p[0], p[1]); await pg.waitForTimeout(200);
  ok(await ev(() => UIS.veh && UIS.veh.k === 'junc' && !$('insp').classList.contains('hidden')), 'in road mode a click on a junction still opens its panel');
  await pg.mouse.click(p[0], p[1], { button: 'right' }); await pg.mouse.click(p[0], p[1], { button: 'right' }); await pg.waitForTimeout(100);
  await pg.keyboard.press('q'); await pg.keyboard.press('q'); await pg.waitForTimeout(100);
  ok(await ev(() => UIS.mode === 'select' && $('fly').classList.contains('hidden')), 'Q again closes the road bar');
  ok(!errs.length, 'no page errors', errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
