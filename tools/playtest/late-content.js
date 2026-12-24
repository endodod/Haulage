// Points 60-63: regional specialties, Grand Exhibition, lighthouses, relief convoys.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const fresh = () => pg.evaluate(() => { const G = window.__game; G.newGame(); G.S.money = 1e6; G.S.nextEvent = 1e12; });

  // ---- 60. regional specialties
  await fresh();
  let r = await pg.evaluate(() => {
    const { G, openAll, nearT, T } = H, S = G.S; openAll();
    const wh = T('woolhaven'), mb = T('millbrook');
    const before = specMult(wh, 'bread');
    const bak = nearT('bakery', 'millbrook', 5, -4);
    const after = specMult(wh, 'bread'), home = specMult(mb, 'bread'), other = specMult(wh, 'tools');
    return { before, after, home, other, bak: !!bak };
  });
  check('specialties: bread pays +40% outside the Valley only while a Valley bakery makes it', r.bak && r.before === 1 && r.after === 1.4 && r.home === 1 && r.other === 1, r);

  // ---- 61. Grand Exhibition
  await fresh();
  r = await pg.evaluate(() => {
    const { G, openAll, T } = H, S = G.S; openAll(); S.chapter = 10;
    const ks = T('kingsport'); const m0 = S.money, rep0 = S.rep;
    const goods = ['bread', 'bricks', 'planks', 'glass', 'tools', 'cheese', 'furniture', 'wine', 'pie', 'water', 'stonework', 'candles'];
    goods.slice(0, 11).forEach(g => exhDeliver(ks, g, 5));
    const mid = { n: exhCount(), done: S.exhDone || 0 };
    exhDeliver(ks, 'candles', 5);
    const html = lateTownHTML(ks);
    G.saveGame(); G.loadGame();
    return { mid, done: G.S.exhDone, gain: G.S.money - m0, rep: G.S.rep - rep0, mult: exhMult(G.S.bld.find(b => b.kind === 'town' && TOWNS[b.town].id === 'kingsport')), html: html.includes('Grand Exhibition'), free: FREE_GOALS.some(g => /Exhibition/.test(g.t)) };
  });
  check('exhibition: 12 goods x5 to Kingsport opens it once, pays, +10% prices, saved, free-play goal', r.mid.n === 11 && !r.mid.done && r.done === 1 && r.gain >= 8000 && r.rep > 0 && r.mult === 1.1 && r.html && r.free, r);

  // ---- 62. lighthouses
  await fresh();
  r = await pg.evaluate(() => {
    const { G, nearIn } = H, S = G.S; S.research.shipping = 1; H.openAll();
    const h1 = nearIn('harbour', 96, 108, 1, 20), h2 = nearIn('harbour', 90, 126, 4, 20);
    G.buildLink('sea', h1, h2, G.planSea(h1, h2));
    const L = S.links.find(l => l.type === 'sea');
    const s0 = lhSpeed(L);
    let lh = null;
    for (let rr = 1; rr < 22 && !lh; rr++) for (let dy = -rr; dy <= rr && !lh; dy++) for (let dx = -rr; dx <= rr && !lh; dx++) { const x = h1.x + dx, y = h1.y + dy; if (Math.hypot(x - h1.x, y - h1.y) > 19 || Math.hypot(x - h2.x, y - h2.y) <= 21 || W.reg[idx(x, y)] !== 1) continue; if (G.canPlace('lighthouse', x, y, 0).ok) lh = G.placeBuilding('lighthouse', x, y, 0); }
    const s1 = lhSpeed(L), lit = lhNear(h1), far = lhNear(h2);
    const inland = G.canPlace('lighthouse', 100, 90, 0).reason;
    G.saveGame(); G.loadGame();
    return { ok: !!(h1 && h2 && L && lh), s0, s1, lit, far, inland, kept: G.S.bld.some(b => b.kind === 'lighthouse'), st: lighthouseStatus(G.S.bld.find(b => b.kind === 'lighthouse')).msg };
  });
  check('lighthouse: on the shore only, lights harbours within 20 tiles, ferry +10% with one of two stops lit, saved', r.ok && r.s0 === 1 && Math.abs(r.s1 - 1.1) < 1e-9 && r.lit && !r.far && !!r.inland && r.kept, r);

  // storms: a lit harbour lets its ferry leave
  r = await pg.evaluate(() => {
    const G = window.__game, S = G.S, L = S.links.find(l => l.type === 'sea');
    S.events.push({ type: 'storm', until: S.t + 1e6 });
    const P = linkStops(L), litAt = P.findIndex(b => lhNear(b));
    const v = L.veh; v.state = 'wait'; v.timer = 0; v.at = litAt; v.end = 0; v.cargo = { bread: 4 };
    updateLink(L, .1); const leftLit = v.state;
    v.state = 'wait'; v.timer = 0; v.at = 1 - litAt; v.end = litAt === 0 ? 1 : 0; v.cargo = { bread: 4 };
    updateLink(L, .1); const leftDark = v.state;
    S.events = [];
    return { litAt, leftLit, leftDark };
  });
  check('storm: ferries leave a lit harbour but wait in a dark one', r.litAt >= 0 && r.leftLit !== 'wait' && r.leftDark === 'wait', r);

  // ---- 63. relief convoys
  await fresh();
  r = await pg.evaluate(() => {
    const { G, openAll, foundAll, T } = H, S = G.S; openAll(); foundAll(); S.chapter = 10; S.chT0 = S.t; S.deadline = 1e9;
    reliefStart({ type: 'flood', reg: 3 });
    const c = S.contracts.find(x => x.relief), rep0 = S.rep;
    reliefStart({ type: 'flood', reg: 3 });
    const one = S.contracts.filter(x => x.relief).length;
    c.got = c.n; H.run(2);
    const repOk = S.rep - rep0;
    reliefStart({ type: 'tides', reg: 10 });
    const c2 = S.contracts.find(x => x.relief); const rep1 = S.rep; c2.due = S.t - 1; H.run(2);
    return { town: c.town, g: c.g, n: c.n, one, repOk, repFail: S.rep - rep1, gone: !S.contracts.some(x => x.relief), c2: c2.town };
  });
  check('relief: a hazard asks the region town for 20 of a base want; +6 rep on time, -3 late; one at a time', r.town === 'fernwick' && r.n === 20 && r.one === 1 && r.repOk === 6 && r.repFail === -3 && r.gone && r.c2 === 'kingsport', r);

  check('no page errors', !errs.length, errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
