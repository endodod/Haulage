const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => window.__game.setSpeed(0));
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  const shot = async (name, x, y, z) => { await pg.evaluate(([x, y, z]) => { const G = window.__game; G.cam.x = x * 32; G.cam.y = y * 32; G.cam.z = G.cam.tz = z; }, [x, y, z]); await pg.evaluate(() => { const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = ''; }); await pg.waitForTimeout(350); await pg.screenshot({ path: name }); };
  const step = async (fnSrc) => { const r = await pg.evaluate(fnSrc); for (const l of r) console.log(typeof l === 'string' ? l : JSON.stringify(l)); };
  // ---- chapter 1 (generous money) ----
  await step(() => {
    const { G, near, road, run, T, st, upAll, runUp } = H, S = G.S, L = [];
    S.money = 50000;
    const mb = T('millbrook'), as = T('ashford');
    for (const [k, x, y] of [['farm', 47, 38], ['farm', 31, 60], ['bakery', 42, 43], ['bakery', 44, 52], ['depot', 40, 50], ['claypit', 28, 34], ['kiln', 36, 40], ['lumber', 50, 28], ['sawmill', 44, 40], ['lumber', 11, 33], ['sawmill', 14, 46], ['depot', 33, 46]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, k === 'lumber' && x < 20 || k === 'sawmill' && x < 20 ? as : mb) : 'NOPLACE')); }
    L.push('ash road ' + road(as, mb));
    runUp(30, 1, L);
    L.push(st());
    if (S.chapter === 1) { L.push('force ch1, done=' + S.cdone.join('')); G.completeChapter(); } S.over = 0; S.rep = Math.max(S.rep, 30);
    return L;
  });
  await shot('ch1.png', 38, 46, 0.7);
  // ---- chapter 2 ----
  await step(() => {
    const { G, near, road, run, T, st, upAll, runUp } = H, S = G.S, L = [];
    S.money = 60000;
    for (const r of ['rail', 'metallurgy', 'paving', 'trucks2']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), wh = T('woolhaven');
    const sw = near('station', 58, 45), se = near('station', 76, 45), de = near('depot', 84, 45);
    L.push('sw ' + road(sw, mb) + ' se ' + road(se, wh) + ' de ' + road(de, wh));
    L.push('rail ' + !!G.buildLink('rail', sw, se, G.planLink('rail', sw, se)));
    for (const [k, x, y] of [['mine', 77, 58], ['mine', 75, 30], ['colliery', 74, 45], ['smelter', 82, 50], ['lumber', 104, 60], ['sawmill', 96, 52], ['toolsmith', 88, 48], ['claypit', 97, 27], ['kiln', 94, 36], ['farm', 85, 38]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, wh) : 'NOPLACE')); }
    L.push('farm(east has no wheat; expected NOPLACE above maybe)');
    for (const [k,x,y] of [['farm',52,66],['bakery',48,60]]) { const b = near(k,x,y); L.push(k+' '+(b?road(b,mb):'NOPLACE')); }
    runUp(28, 2, L);
    L.push(st());
    L.push('iron made ' + (S.stats.made.iron || 0) + ' tools del ' + (S.stats.del.tools || 0) + ' woolhaven ' + (S.stats.town.woolhaven || 0));
    if (S.chapter === 2) { L.push('force ch2, done=' + S.cdone.join('')); G.completeChapter(); } S.over = 0; S.rep = Math.max(S.rep, 30);
    return L;
  });
  await shot('ch2.png', 68, 46, 0.6);
  // ---- chapter 3 ----
  await step(() => {
    const { G, near, road, run, T, st, upAll, runUp } = H, S = G.S, L = [];
    S.money = 80000;
    for (const r of ['shipping', 'glassmaking', 'cuisine', 'tunnels']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), sm = T('saltmere');
    const hv = near('harbour', 37, 72), hc = near('harbour', 36, 85), dc = near('depot', 44, 88);
    L.push('hv ' + (hv && [hv.x, hv.y]) + ' ' + road(hv, mb) + ' hc ' + (hc && [hc.x, hc.y]) + ' ' + road(hc, sm) + ' dc ' + road(dc, sm));
    const sp = G.planLink('sea', hv, hc); L.push('sea plan ' + (sp.reason || 'ok ' + sp.cost));
    L.push('sea ' + !!G.buildLink('sea', hv, hc, sp));
    for (const [k, x, y] of [['fishery', 30, 82], ['fishery', 62, 82], ['quarry', 20, 92], ['quarry', 60, 92], ['glassworks', 46, 92], ['kitchen', 50, 88], ['bakery', 26, 88], ['farm', 55, 88], ['claypit', 16, 87], ['kiln', 22, 86], ['warehouse', 40, 92]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, sm) : 'NOPLACE')); }
    const wh = S.bld.find(b => b.kind === 'warehouse'); if (wh) { wh.mode.coal = 2; wh.mode.fish = 0; }
    // valley warehouse too
    const wv = near('warehouse', 40, 56); L.push('wv ' + road(wv, mb));
    runUp(30, 3, L);
    L.push(st());
    L.push('glass ' + (S.stats.made.glass || 0) + ' pie ' + (S.stats.del.pie || 0) + ' whMax ' + S.stats.whMax + ' saltmere ' + (S.stats.town.saltmere || 0) + ' coalInCoastWH ' + (wh && wh.store.coal));
    const L3 = S.links.find(l => l.type === 'sea'); L.push('ferry state ' + L3.veh.state + ' cap ' + G.__cap);
    if (S.chapter === 3) { L.push('force ch3, done=' + S.cdone.join('')); G.completeChapter(); } S.over = 0; S.rep = Math.max(S.rep, 30);
    return L;
  });
  await shot('ch3.png', 37, 80, 0.75);
  // ---- chapter 4 ----
  await step(() => {
    const { G, near, road, run, T, st, upAll, runUp } = H, S = G.S, L = [];
    S.money = 90000;
    for (const r of ['cable', 'dairy', 'machinery']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), fh = T('frostholm');
    const cl = near('cablecar', 55, 26), cu = near('cablecar', 56, 16), du = near('depot', 62, 14);
    L.push('cl ' + (cl && [cl.x, cl.y]) + ' ' + road(cl, mb) + ' cu ' + (cu && [cu.x, cu.y]) + ' ' + road(cu, fh) + ' du ' + road(du, fh));
    const cp = G.planLink('cable', cl, cu); L.push('cable ' + (cp.reason || 'ok') + ' ' + !!G.buildLink('cable', cl, cu, cp));
    for (const [k, x, y] of [['colliery', 73, 8], ['dairy', 36, 12], ['dairy', 88, 12], ['creamery', 50, 12], ['lumber', 20, 10], ['sawmill', 40, 8], ['warehouse', 66, 12]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, fh) : 'NOPLACE')); }
    const wu = S.bld.filter(b => b.kind === 'warehouse').pop(); wu.mode.coal = 2;
    const seasons = [];
    runUp(32, 4, L);
    L.push('seasons ' + seasons.join(''));
    L.push(st());
    L.push('coal->frost ' + (S.stats.tg['frostholm:coal'] || 0) + ' cheese ' + (S.stats.made.cheese || 0) + ' wintersOk ' + S.stats.wintersOk + ' spoiled ' + S.stats.spoiled);
    if (S.chapter === 4) { L.push('force ch4, done=' + S.cdone.join('')); G.completeChapter(); } S.over = 0; S.rep = Math.max(S.rep, 30);
    return L;
  });
  await shot('ch4.png', 57, 18, 0.75);
  // ---- chapter 5 ----
  await step(() => {
    const { G, near, road, run, T, st, upAll, runUp } = H, S = G.S, L = [];
    S.money = 150000;
    for (const r of ['aviation', 'viticulture', 'jets', 'bigships', 'express', 'coldstore', 'greenhouse', 'plough']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), vr = T('vinerest'), ks = T('kingsport'), wh = T('woolhaven');
    const av = near('airport', 46, 58), avr = near('airport', 92, 88), dv = near('depot', 86, 86);
    L.push('airports ' + (av && [av.x, av.y]) + ' ' + road(av, mb) + ' ' + (avr && [avr.x, avr.y]) + ' ' + road(avr, vr) + ' dv ' + road(dv, vr));
    L.push('air ' + !!G.buildLink('air', av, avr, G.planLink('air', av, avr)));
    const he = near('harbour', 112, 47), hk = near('harbour', 124, 47), dk = near('depot', 133, 52);
    L.push('harb e ' + (he && [he.x, he.y]) + ' ' + road(he, wh) + ' k ' + (hk && [hk.x, hk.y]) + ' ' + road(hk, ks) + ' dk ' + road(dk, ks));
    const sp = G.planLink('sea', he, hk); L.push('sea2 ' + (sp.reason || 'ok') + ' ' + !!G.buildLink('sea', he, hk, sp));
    for (const [k, x, y] of [['vineyard', 95, 83], ['vineyard', 99, 88], ['winery', 90, 90]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, vr) : 'NOPLACE')); }
    for (const [k, x, y] of [['farm', 128, 39], ['bakery', 130, 44], ['claypit', 127, 60], ['kiln', 132, 56], ['lumber', 139, 36], ['sawmill', 136, 42]]) { const b = near(k, x, y); L.push(k + ' ' + (b ? road(b, ks) : 'NOPLACE')); }
    runUp(36, 5, L);
    L.push(st());
    L.push('vinerest ' + (S.stats.town.vinerest || 0) + ' wine ' + (S.stats.made.wine || 0) + ' kingsport ' + (S.stats.town.kingsport || 0) + ' won ' + S.won);
    L.push('done=' + S.cdone.join(''));
    return L;
  });
  await shot('ch5.png', 110, 70, 0.5);
  // save / load
  await step(() => { const G = window.__game; const a = JSON.stringify(H.st()); G.saveGame(); const ok = G.loadGame(); return ['reload ' + ok, a, JSON.stringify(H.st()), 'links ' + G.S.links.map(l => l.type).join(',')]; });
  await pg.evaluate(() => { const G = window.__game; G.cam.x = 60 * 32; G.cam.y = 50 * 32; G.cam.z = G.cam.tz = .33; });
  await pg.waitForTimeout(300); await pg.screenshot({ path: 'late_overview.png' });
  console.log(errs.join('\n') || 'no errors');
  await br.close();
})();
