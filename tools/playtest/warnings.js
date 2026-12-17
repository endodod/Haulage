// Point 110: breakdowns and broken roads as important (urgent) warnings.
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

  const s = await ev(() => {
    const { G, nearT, gat, road, T, run } = H; G.setSpeed(0); G.S.money = 50000;
    const f = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(m, d); road(d, T('millbrook'));
    run(60 * 2);
    const P0 = G.collectProblems().map(p => p.ico + p.t);
    // old trucks: a needs-attention line
    for (const t of G.S.trucks) t.born = G.S.t - 40 * 60;
    const P1 = G.collectProblems();
    const old = P1.find(p => /old truck/.test(p.t));
    // a breakdown: urgent 🔧 on the depot, and a toast
    const tr = G.S.trucks.find(t => t.state === 'move') || G.S.trucks[0];
    tr.state = 'move';
    const toasts0 = (G.S.evlog || []).length;
    const rnd = Math.random; Math.random = () => 0; ageTick(); Math.random = rnd;
    const toasts = (G.S.evlog || []).slice(0, (G.S.evlog || []).length - toasts0).map(e => e.h);
    const P2 = G.collectProblems();
    const brk = P2.find(p => p.ico === '🔧' && p.id === d.id && p.sev === 2);
    // a second breakdown right after: no second toast (rate limit)
    const n1 = G.S.evlog.length; for (const t of G.S.trucks) t.broke = 0;
    Math.random = () => 0; ageTick(); Math.random = rnd;
    const n2 = G.S.evlog.length;
    // broken road: a road tile worn past 90% and no crew
    for (const t of G.S.trucks) { t.broke = 0; t.born = G.S.t; }
    const ri = G.S.road.findIndex((v, i) => v && i > 0);
    G.S.wear = { [ri]: 95 };
    const P3 = G.collectProblems();
    const rb = P3.find(p => /Broken roads/.test(p.t));
    G.S.wear = { [ri]: 70 };
    const rw = G.collectProblems().find(p => /Worn roads/.test(p.t));
    G.S.wear = { [ri]: 95 };
    // rockfall: urgent, with a tile
    G.S.events.push({ type: 'rockfall', reg: 6, i: ri, until: 1e12 });
    const rf = G.collectProblems().find(p => p.ico === '🪨');
    return { P0, old: old && old.sev, brk: !!brk, toasts, n1, n2, rb: rb && { sev: rb.sev, tile: rb.tile }, ri, rw: rw && rw.sev, rf: rf && { sev: rf.sev, tile: rf.tile } };
  });
  ok(!s.P0.some(p => /old truck|🔧|Broken/.test(p)), 'new game: no breakdown or road warnings ' + JSON.stringify(s.P0));
  ok(s.old === 1, 'old trucks: needs-attention line');
  ok(s.brk, 'broken-down truck: urgent 🔧 on its depot');
  ok(s.toasts.some(h => /broke down/.test(h)), 'breakdown toast logged ' + JSON.stringify(s.toasts));
  ok(s.n2 === s.n1, 'second breakdown within 6 h: no second toast');
  ok(s.rb && s.rb.sev === 2 && s.rb.tile === s.ri, 'road worn past 90%: urgent Broken roads with its tile');
  ok(s.rw === 1, 'road worn 70%: still a needs-attention Worn roads line');
  ok(s.rf && s.rf.sev === 2 && s.rf.tile === s.ri, 'rockfall: urgent Road blocked with its tile');

  // UI: the button pulses, the list shows Urgent, clicking a tile entry moves the camera there
  await ev(() => renderProblems(true)); await pg.waitForTimeout(300);
  ok(await ev(() => document.getElementById('btnProb').classList.contains('urgent')), 'problems button pulses while something is urgent');
  await pg.click('#btnProb'); await pg.waitForTimeout(400);
  const txt = await ev(() => document.getElementById('probs').innerText);
  ok(/Urgent/i.test(txt) && /Road blocked/.test(txt) && /Broken roads/.test(txt), 'problems list shows the urgent road warnings');
  await pg.screenshot({ path: OUT + '/warnings-problems.png' });
  await pg.click('#probs [data-tile]'); await pg.waitForTimeout(100);
  const cam = await ev(ri => { const c = H.G.cam; return { gx: c.gx, gy: c.gy, tx: (ri % MW + .5) * TS, ty: (((ri / MW) | 0) + .5) * TS }; }, s.ri);
  ok(Math.abs(cam.gx - cam.tx) < 1 && Math.abs(cam.gy - cam.ty) < 1, 'clicking a road warning glides to its tile');
  // point 132: the warnings screen filters by priority, type and region, searches and groups
  await pg.keyboard.press('k'); await pg.waitForTimeout(300);
  const fl = await ev(ri => {
    const m = document.getElementById('modal'), rows = () => [...document.querySelectorAll('#probs [data-pid]')].map(b => b.innerText);
    const kind = m.dataset.kind, all = rows().length, L = probList;
    const click = sel => { m.querySelector(sel).click(); return rows(); };
    const urg = click('[data-prsev="2"]'); const nUrg = L.filter(p => p.sev === 2).length;
    click('[data-prsev="-1"]');
    const roads = click('[data-prtype="roads"]'); const nRoads = L.filter(p => p.ty === 'roads').length;
    click('[data-prtype="all"]');
    const reg = W.reg[ri], other = L.find(p => p.reg !== reg);
    const inReg = click(`[data-prreg="${reg}"]`); const nReg = L.filter(p => p.reg === reg).length;
    const regChips = [...m.querySelectorAll('[data-prreg]')].map(b => b.innerText);
    // combined: region + road type + minor priority matches nothing, shows the empty note and a clear button
    click('[data-prtype="roads"]'); const none = click('[data-prsev="0"]'), empty = /No warnings match/.test(document.getElementById('probs').innerText);
    m.querySelector('[data-prclear]').click(); const cleared = rows().length;
    const q = document.getElementById('prq'); q.value = 'rocks'; q.dispatchEvent(new Event('input', { bubbles: true })); const srch = rows();
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true }));
    const g = document.getElementById('prgrp'); g.value = 'reg'; g.dispatchEvent(new Event('change', { bubbles: true }));
    const heads = [...document.querySelectorAll('#probs .prg')].map(e => e.textContent);
    g.value = 'sev'; g.dispatchEvent(new Event('change', { bubbles: true }));
    return { kind, all, urg: urg.length, nUrg, roads: roads.length, nRoads, inReg: inReg.length, nReg, other: !!other, regChips, none: none.length, empty, cleared, srch, heads, regName: REGIONS[reg] && REGIONS[reg].name };
  }, s.ri);
  ok(fl.kind === 'probs' && fl.all > 2, 'K opens the warnings screen with every warning ' + fl.all);
  ok(fl.urg === fl.nUrg && fl.urg < fl.all, 'priority filter shows only urgent warnings');
  ok(fl.roads === fl.nRoads && fl.roads >= 2, 'type filter shows only road warnings ' + fl.roads);
  ok(fl.inReg === fl.nReg && fl.regChips.some(c => c.includes(fl.regName)), 'region filter shows only that region, chips name regions ' + JSON.stringify(fl.regChips));
  ok(fl.none === 0 && fl.empty && fl.cleared === fl.all, 'no match shows a note; Clear filters brings everything back');
  ok(fl.srch.length >= 1 && fl.srch.every(t => /rocks/i.test(t)), 'search narrows the list');
  ok(fl.heads.some(h => h.startsWith(fl.regName)), 'group by region shows region headings ' + JSON.stringify(fl.heads));
  await pg.screenshot({ path: OUT + '/warnings-screen.png' });
  await pg.keyboard.press('k'); await pg.waitForTimeout(200);
  ok(await ev(() => document.getElementById('modal').classList.contains('hidden')), 'K again closes the warnings screen');
  ok(await ev(() => { H.G.S.wear = {}; H.G.S.events = []; renderProblems(true); return !document.getElementById('btnProb').classList.contains('urgent'); }), 'pulse stops when nothing is urgent');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
