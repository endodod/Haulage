// point 86: right-click closes menus (stats, problems, build selection); 87: problems grouped by priority; 88: split goals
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
  await pg.evaluate(() => window.__game.setSpeed(0));
  await pg.keyboard.press('Escape');
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  const hidden = id => pg.evaluate(i => document.getElementById(i).classList.contains('hidden'), id);
  // statistics
  await pg.keyboard.press('t'); await pg.waitForTimeout(200);
  const st0 = await hidden('modal');
  await pg.mouse.click(720, 450, { button: 'right' }); await pg.waitForTimeout(200);
  ok(!st0 && await hidden('modal'), 'right-click closes the statistics screen');
  // problems
  await pg.click('#btnProb'); await pg.waitForTimeout(200);
  const p0 = await pg.evaluate(() => document.getElementById('modal').dataset.kind);
  await pg.mouse.click(720, 450, { button: 'right' }); await pg.waitForTimeout(200);
  ok(p0 === 'probs' && await hidden('modal'), 'right-click closes the warnings screen');
  // build selection
  await pg.keyboard.press('2'); await pg.waitForTimeout(200);
  const f0 = await hidden('fly');
  await pg.mouse.click(300, 300, { button: 'right' }); await pg.waitForTimeout(200);
  ok(!f0 && await hidden('fly'), 'right-click closes the build selection');
  // right-click on a panel (not the map) also closes
  await pg.keyboard.press('t'); await pg.waitForTimeout(200);
  const box = await pg.evaluate(() => { const r = document.querySelector('#modal .sheet').getBoundingClientRect(); return [r.x + 40, r.y + 40]; });
  await pg.mouse.click(box[0], box[1], { button: 'right' }); await pg.waitForTimeout(200);
  ok(await hidden('modal'), 'right-click on the sheet itself closes it');
  // problems grouped: unconnected building is urgent, full storage is minor
  const r = await pg.evaluate(() => {
    const { G, gat } = H, S = G.S; S.money = 1e5;
    const f = gat('farm', 'millbrook');
    const f2 = gat('farm', 'millbrook'); f2.state = 'full';
    const L = collectProblems(); const a = L.find(p => p.id === f.id), b = L.find(p => p.id === f2.id);
    openProblems(); const heads = [...document.querySelectorAll('#probs .prg')].map(e => e.textContent); closeModal();
    return { a: a && a.sev, b: b && b.sev, heads };
  });
  ok(r.a === 2 && r.heads.some(h => h.startsWith('Urgent')), 'unconnected building is listed under Urgent', r);
  // point 88: chapter 1 bricks and planks are separate goals; an older save's ticks shift along
  const g = await pg.evaluate(() => {
    const C = CHAPTERS[0], i = C.goals.findIndex(G => G.t === 'Deliver 15 bricks'), j = C.goals.findIndex(G => G.t === 'Deliver 15 planks');
    const d = serialize(); d.chapter = 1; d.cdone = [1, 1, 1, 1, 1, 1]; delete d.g1s; deserialize(d);
    return { i, j, n: C.goals.length, cd: S.cdone.map(x => x ? 1 : 0).join('') };
  });
  ok(g.i === 4 && g.j === 5 && g.n === 8 && g.cd === '1111111', 'bricks and planks are two goals; old save ticks shift', g);
  const dep = await pg.evaluate(() => { const S = H.G.S, mb = H.T('millbrook'), d = H.nearT('depot', 'millbrook', 2, 4); H.road(d, mb);
    const real = buildingStatus; buildingStatus = b => b === d ? { t: 'warn', msg: 'All trucks busy — goods are piling up.', icon: 'busy' } : real(b);
    const p = collectProblems().find(x => x.id === d.id); buildingStatus = real; return p && p.sev; });
  ok(dep === 0, 'a full depot (all trucks busy) is a minor problem', dep);
  // point 89: opening a panel closes the others
  const ov = await pg.evaluate(() => {
    const mb = H.T('millbrook'), m = document.getElementById('modal'), kind = () => m.classList.contains('hidden') ? '' : m.dataset.kind, hid = id => document.getElementById(id).classList.contains('hidden');
    select(mb.id); const a = hid('insp');
    toggleProblems(); const b = [kind(), hid('insp')];
    toggleProblems(); const c = kind();
    toggleProblems(); openStats(); return new Promise(r => setTimeout(() => { const d = kind(); closeModal(); r({ a, b, c, d }); }, 50));
  });
  ok(!ov.a && ov.b[0] === 'probs' && ov.b[1] && ov.c === '' && ov.d === 'stats', 'warnings screen closes the panel, toggles shut, a screen replaces it', ov);
  // point 91: wants for goods you can't make yet don't hurt happiness or show as problems
  const lk = await pg.evaluate(() => { const mb = H.T('millbrook'); mb.lvl = 3; mb.served = 1; mb.stock = { bread: 13, bricks: 10, planks: 5 }; mb.got = {};
    const a = [happiness(mb), buildingStatus(mb).t, collectProblems().some(p => p.id === mb.id)];
    S.research.cuisine = 1; const c = [happiness(mb), buildingStatus(mb).msg]; delete S.research.cuisine; return { a, c }; });
  ok(lk.a[0] === 1 && lk.a[1] === 'ok' && !lk.a[2] && lk.c[0] === .75 && /Fish Pie/.test(lk.c[1]), 'locked goods do not count until researched', lk);
  // point 92: an old save's single service list becomes both lists
  const sv = await pg.evaluate(() => { const d0 = S.bld.find(b => b.kind === 'depot'); const f = H.gat('farm', 'millbrook');
    const data = serialize(); const dd = data.bld.find(b => b.id === d0.id); delete dd.from; delete dd.to; dd.only = [f.id]; deserialize(data);
    const d = S.bld.find(b => b.kind === 'depot'); select(d.id); renderInspector(true);
    return { from: d.from, to: d.to, ui: document.querySelectorAll('#insp .svc').length }; });
  ok(sv.from && sv.from.length === 1 && sv.to && sv.to.length === 1 && sv.ui === 2, 'old single service list maps to pick-up and delivery; panel shows both', sv);
  // point 93: a town out of a good it was getting is an Emergency; never-delivered goods stay under Needs attention
  const em = await pg.evaluate(() => { const mb = H.T('millbrook'); mb.lvl = 2; mb.served = 1; mb.stock = { bread: 3 }; mb.got = { bricks: 1 }; mb.neg = 0;
    const p = collectProblems().find(x => x.id === mb.id); openProblems();
    const head = document.querySelector('#probs .prg') && document.querySelector('#probs .prg').textContent; closeModal();
    return { sev: p && p.sev, m: p && p.m, head }; });
  ok(em.sev === 3 && /Ran out of Bricks/.test(em.m) && /also short of Planks/.test(em.m) && /^Emergency/.test(em.head), 'town that ran out of a good it got is an Emergency', em);
  // point 95: mirrored buildings put the entrance on the other half of the side; copy and save keep it
  const mr = await pg.evaluate(() => { S.money = 1e5; const mb = H.T('millbrook');
    const x = mb.x + 8, y = mb.y + 8; let a = null, bb = null;
    for (let dy = 0; dy < 12 && !a; dy++) for (let dx = 0; dx < 12 && !a; dx++) if (canPlace('bakery', x + dx, y + dy, 0).ok && canPlace('bakery', x + dx, y + dy, 0, 1).ok) { a = placeBuilding('bakery', x + dx, y + dy, 0, 1); }
    const e1 = canPlace('bakery', 0, 0, 0).ent, e2 = canPlace('bakery', 0, 0, 0, 1).ent;
    UIS.hover = [a.x, a.y]; copyBuilding(); const copied = UIS.mir;
    const hintBtn = !!document.querySelector('#hint [data-mir]'); document.querySelector('#hint [data-mir]').click(); const toggled = UIS.mir;
    setMode('select');
    const data = serialize(); deserialize(data); const a2 = S.bld.find(b => b.kind === 'bakery' && b.x === a.x && b.y === a.y);
    return { e1, e2, mir: a.mir, entX: a.ent % MW - a.x, copied, hintBtn, toggled, saved: a2 && a2.mir, ent2: a2 && a2.ent === a.ent }; });
  ok(mr.e2[0] === mr.e1[0] + 1 && mr.mir === 1 && mr.entX === 1 && mr.copied === 1 && mr.hintBtn && mr.toggled === 0 && mr.saved === 1 && mr.ent2, 'mirror moves the entrance; copy, button and save keep it', mr);
  ok(errs.length === 0, 'no page errors', errs);
  console.log(fails ? fails + ' failed' : 'all passed');
  await br.close();
})();
