// point 103: train stations go to level 5 (capacity, speed, loading) + Steel Rails research.
// point 104: round rates (+20% research), fisheries touch 3 shoal tiles.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });

  const r = await pg.evaluate(() => {
    const { G, nearIn } = H; G.newGame(); const S = G.S; S.money = 1e6; S.nextEvent = 1e12;
    S.chapter = 2; S.research = { rail: 1 };
    const a = nearIn('station', 120, 58, 1), b = nearIn('station', 140, 58, 2);
    const L = G.buildLink('rail', a, b, G.planLink('rail', a, b));
    const row = () => ({ cap: linkCap(L), sp: +(linkSpeed(L) / TS).toFixed(3) });
    const out = { lv: [], rows: [row()] };
    for (let k = 0; k < 4; k++) { G.upgradeBuilding(a); G.upgradeBuilding(b); out.lv.push(a.lvl + '/' + b.lvl); out.rows.push(row()); }
    out.more = G.upgradeBuilding(a);
    // the line follows the lowest stop
    const b5 = b.lvl; b.lvl = 3; out.mixed = row(); b.lvl = b5;
    // loading: stop time at a level 5 station is half of level 3
    L.veh.state = 'go'; L.veh.v = 0; L.veh.cargo = {}; L.veh.dest = {};
    let wait = null;
    for (let i = 0; i < 30 * 120 && wait == null; i++) { G.tick(1 / 30); if (L.veh.state === 'wait' && L.veh.timer > 0) wait = L.veh.timer; }
    out.wait = wait && +wait.toFixed(2);
    out.steel0 = row().sp; S.research.express = 1; S.research.steelrails = 1; out.steel1 = row();
    select(a.id); renderInspector(true); out.panel = document.getElementById('insp').innerText;
    // upgrade text on a level 3 station
    const c = nearIn('station', 112, 56, 1); G.upgradeBuilding(c); G.upgradeBuilding(c);
    select(c.id); renderInspector(true); out.upTxt = (document.getElementById('insp').innerText.match(/Level 4:[^\n]*/) || [''])[0];
    const dk = KINDS.dock; out.dockMax = maxLvl('dock'); out.res = RBYID.steelrails && RBYID.steelrails.needs;
    return out;
  });
  ok(r.lv.join() === '2/2,3/3,4/4,5/5' && !r.more, 'stations upgrade to level 5 and stop there', r.lv);
  ok(r.rows.map(x => x.cap).join() === '12,18,24,30,36', 'a train carries 12 / 18 / 24 / 30 / 36 as both stops level up', r.rows);
  ok(r.rows[3].sp / r.rows[2].sp > 1.14 && r.rows[3].sp / r.rows[2].sp < 1.16 && r.rows[4].sp / r.rows[2].sp > 1.29 && r.rows[4].sp / r.rows[2].sp < 1.31 && r.rows[2].sp === r.rows[0].sp, 'trains run 15% / 30% faster at level 4 / 5, no change up to 3', r.rows);
  ok(r.mixed.cap === 24 && Math.abs(r.mixed.sp - r.rows[2].sp) < .001, 'a line with one level 3 stop gets level 3 capacity and speed', r.mixed);
  ok(r.wait === .75, 'a train stops half as long at a level 5 station (0.75 s instead of 1.5 s)', r.wait);
  ok(r.steel1.cap === 54 && Math.abs(r.steel1.sp / r.steel0 - 1.5 * 1.25) < .01 && r.res === 'express', 'Express + Steel Rails: 54 per train and 1.5 × 1.25 the speed; Steel Rails needs Express', { s0: r.steel0, s1: r.steel1 });
  ok(/runs 30% faster \(every stop level 5\)/.test(r.panel), 'the station panel says the train runs 30% faster', r.panel.slice(0, 300));
  ok(/250%/.test(r.upTxt) && /15% faster/.test(r.upTxt) && /30% quicker/.test(r.upTxt), 'the level 4 upgrade line names capacity, speed and loading', r.upTxt);
  ok(r.dockMax === 3, 'docks stay at level 3', r.dockMax);

  // point 104: round rates and fishery placement
  const q = await pg.evaluate(() => {
    const { G } = H; G.newGame('free'); H.openAll(); const S = G.S; S.money = 1e6; for (const r of RESEARCH) S.research[r.id] = 1; H.surveyed();
    const f = H.gat('farm', 'millbrook'), bk = H.nearT('bakery', 'millbrook', 8, 8);
    for (const b of [f, bk]) { b.staff = 1; b.spec = null; }
    const day = b => +(bldRates(b).out * DAY).toFixed(3);
    const rows = [];
    for (const lv of [1, 2, 3]) { f.lvl = bk.lvl = lv; rows.push(day(f) + '/' + day(bk)); }
    // fishery: 2 shoal tiles are refused, 3 are fine
    let two = null, three = null;
    for (let y = 0; y < MH - 1 && !(two && three); y++) for (let x = 0; x < MW - 1; x++) {
      const n = depCount('fishery', x, y); if (n < 2 || n > 3) continue;
      for (let d = 0; d < 4; d++) { const c = G.canPlace('fishery', x, y, d); if (n === 2 && !two && /shoal/.test(c.reason)) two = c.reason; if (n === 3 && !three && c.ok) three = 'ok'; }
    }
    return { rows, two, three, need: depNeed('fishery'), tools: RBYID.tools.desc, adj: ADJ };
  });
  ok(q.rows.join() === '24/12,36/18,48/24', 'with research a farm makes 24 / 36 / 48 a day and a bakery 12 / 18 / 24 (round numbers)', q.rows);
  ok(q.need === 3 && /Needs to touch 3 fish shoal tiles \(touches 2\)/.test(q.two || '') && q.three === 'ok', 'a fishery touching 2 shoal tiles is refused, 3 is fine', q);
  ok(/20%/.test(q.tools) && q.adj === 1.25, 'Better Tools says 20%, adjacency is +25%', q);
  ok(errs.length === 0, 'no page errors', errs);
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
  process.exit(fails ? 1 : 0);
})();
