// Point 126: the fleet panel shows each depot's truck health and a quick Repair button. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (msg, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const r = await pg.evaluate(() => {
    const { G, nearT, road, T } = H, S = G.S; G.setSpeed(0); S.money = 10000; S.events = []; S.nextEvent = 1e12;
    const mb = T('millbrook');
    const a = nearT('depot', 'millbrook', 2, 4), b = nearT('depot', 'millbrook', -4, 5);
    road(a, mb); road(b, mb); H.run(2);
    const ta = S.trucks.filter(t => t.depot === a.id), tb = S.trucks.filter(t => t.depot === b.id);
    for (const t of ta) t.born = S.t - DAY * 70;  // worn out: health 0
    for (const t of tb) t.born = S.t - DAY * 15;  // half way to breakdowns: health 75%
    return { na: ta.length, nb: tb.length, ha: depotHealth(a), hb: depotHealth(b), ca: renewTruckCost(a), cb: renewTruckCost(b), h0: vehHealth({ born: S.t }), h30: vehHealth({ born: S.t - DAY * 30 }), a: a.id, b: b.id };
  });
  ok('health: new 100%, 50% when breakdowns start, worn 0%', r.h0 === 1 && Math.abs(r.h30 - .5) < 1e-6 && r.ha === 0 && Math.abs(r.hb - .75) < 1e-6, r);
  ok('repair pays for wear only', r.ca === 60 * r.na && r.cb === Math.round(15 * r.nb), r);
  await pg.keyboard.press('f'); await pg.waitForTimeout(400);
  const ui = await pg.evaluate(() => ({ bars: document.querySelectorAll('#modal .fhp').length, bad: document.querySelectorAll('#modal .fhp.bad').length, btns: [...document.querySelectorAll('#modal [data-act="frep"]')].map(x => x.textContent.trim()) }));
  ok('fleet panel has a health bar and a Repair button per depot', ui.bars === 2 && ui.bad === 1 && ui.btns.length === 2 && ui.btns.every(t => /Repair/.test(t)), ui);
  await pg.screenshot({ path: 'v_fleet.png' });
  const m0 = await pg.evaluate(() => H.G.S.money);
  await pg.click(`#modal [data-act="frep"][data-id="${r.a}"]`); await pg.waitForTimeout(300);
  const after = await pg.evaluate(id => ({ money: H.G.S.money, hp: depotHealth(BY.get(id)), open: document.getElementById('modal').dataset.kind, btn: document.querySelector(`#modal [data-act="frep"][data-id="${id}"]`).disabled }), r.a);
  ok('Repair click renews that depot, charges the cost, panel stays open', Math.round(m0 - after.money) === r.ca && after.hp === 1 && after.open === 'fleet' && after.btn, after);
  ok('no page errors', !errs.length, errs);
  await br.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
