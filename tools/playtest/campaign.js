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
  await pg.addScriptTag({ content: fs.readFileSync('bot.js', 'utf8') + '\nwindow.ROWS = [];' });
  const shot = async (name, x, y, z) => { await pg.evaluate(([x, y, z]) => { const G = window.__game; G.cam.x = x * 32; G.cam.y = y * 32; G.cam.z = G.cam.tz = z; }, [x, y, z]); await pg.evaluate(() => { const m = document.getElementById('modal'); m.classList.add('hidden'); m.dataset.kind = ''; }); await pg.waitForTimeout(350); await pg.screenshot({ path: name }); };
  const step = async (fnSrc) => { const r = await pg.evaluate(fnSrc); for (const l of r) console.log(typeof l === 'string' ? l : JSON.stringify(l));
    if (process.env.STOP && await pg.evaluate(() => ROWS.length) >= +process.env.STOP) {
      console.log(JSON.stringify(await pg.evaluate(() => { const S = H.G.S, c = {}, len = []; let cm = 0, n = 0, wait = 0;
        for (let i = 0; i < 60; i++) { H.run(1); for (const t of S.trucks) { c[t.state] = (c[t.state] || 0) + 1; if (t.state === 'move') { cm += congestMult(t); n++; } if (t.path && t.path.tiles && t.state === 'move') len.push(t.path.tiles.length); } }
        len.sort((a, b) => a - b);
        const tw = S.bld.filter(t => t.kind === 'town' && townOpen(t)).map(t => TOWNS[t.town].id + ' L' + t.lvl + ' net' + t.net + ': ' + townWants(t).map(g => { const ps = S.bld.filter(b => b.net === t.net && KINDS[b.kind] && KINDS[b.kind].out === g); return g + '=' + Math.round(t.stock[g] || 0) + '[' + ps.map(b => (b.state || '?')[0] + b.out).join(',') + ']'; }).join(' '));
        const mbn = H.T('millbrook').net, jobs = {};
        for (const t of S.trucks) { if (!t.job) { jobs.none = (jobs.none || 0) + 1; continue; } const a = BY.get(t.job.src), b = BY.get(t.job.dst); const k = t.job.g + ':' + (a && a.kind) + '>' + (b && b.kind) + (a && a.net === mbn ? '' : '@' + (a && a.net)); jobs[k] = (jobs[k] || 0) + 1; }
        const bl = {}; for (const b of S.bld) if (b.net === mbn && b.kind !== 'town') { const k = b.kind; bl[k] = (bl[k] || '') + ' ' + (b.state || '?')[0] + b.out + '/' + Math.round(b.resOut[KINDS[k].out] || 0) + (b.inp ? '<' + JSON.stringify(b.inp).replace(/"/g, '') : ''); }
        const vr = H.T('vinerest'); const cp = []; for (let dy = -3; dy <= 3; dy += 3) for (let dx = -3; dx <= 3; dx += 3) cp.push(H.G.canPlace('depot', vr.x + dx, vr.y + dy, 0).reason);
        const av = S.bld.filter(b => b.kind === 'airport'); const pl = av.length >= 2 ? H.G.planLink('air', av[0], av[1]) : null;
        return { vr: [vr.x, vr.y, TOWNS[vr.town].reg, regionOpen(TOWNS[vr.town].reg), S.chapter, S.money], cp, air: pl && (pl.reason || pl.cost), jobs, bl, tw,  states: c, congest: cm / n, medianPath: len[len.length >> 1], p90: len[(len.length * .9) | 0], trucks: S.trucks.length, del: ROWS[ROWS.length - 1] }; })));
      await br.close(); process.exit(0);
    } };
  // ---- chapter 1 (generous money) ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(10000, 'chapter set-up');
    const mb = T('millbrook'), as = T('ashford');
    for (const [k, f, to] of [['farm', () => gat('farm', 'millbrook'), mb], ['farm', () => gat('farm', 'millbrook'), mb], ['bakery', () => nearT('bakery', 'millbrook', 4, -3), mb], ['bakery', () => nearT('bakery', 'millbrook', 6, 6), mb],
      ['depot', () => nearT('depot', 'millbrook', 2, 4), mb], ['claypit', () => gat('claypit', 'millbrook'), mb], ['kiln', () => nearT('kiln', 'millbrook', -4, -5), mb], ['lumber', () => gat('lumber', 'millbrook'), mb], ['sawmill', () => nearT('sawmill', 'millbrook', 6, -5), mb],
      ['lumber', () => gat('lumber', 'ashford'), as], ['sawmill', () => nearT('sawmill', 'ashford', 3, -6), as], ['depot', () => nearT('depot', 'ashford', -3, 4), as]]) { const b = f(); L.push(k + ' ' + (b ? road(b, to) : 'NOPLACE')); }
    L.push('ash road ' + road(as, mb));
    const row = BOT.chapter(1, CHAPTERS[0].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    return L;
  });
  await shot('ch1.png', 96, 70, 0.7);
  // ---- chapter 2 ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(12000, 'chapter set-up');
    for (const r of ['rail', 'metallurgy', 'paving', 'trucks2']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), wh = T('woolhaven');
    const sw = nearIn('station', 120, 64, 1), se = nearIn('station', 140, 64, 2), de = nearT('depot', 'woolhaven', -6, 4);
    L.push('sw ' + road(sw, mb) + ' se ' + road(se, wh) + ' de ' + road(de, wh));
    L.push('rail ' + !!G.buildLink('rail', sw, se, G.planLink('rail', sw, se)));
    for (const [k, f] of [['mine', () => gat('mine', 'woolhaven')], ['mine', () => gat('mine', 'woolhaven')], ['colliery', () => gat('colliery', 'woolhaven')], ['smelter', () => nearT('smelter', 'woolhaven', -4, 6)], ['lumber', () => gat('lumber', 'woolhaven')], ['sawmill', () => nearT('sawmill', 'woolhaven', 6, -4)],
      ['toolsmith', () => nearT('toolsmith', 'woolhaven', -6, -4)], ['claypit', () => gat('claypit', 'woolhaven')], ['kiln', () => nearT('kiln', 'woolhaven', 5, 5)], ['farm', () => gat('farm', 'woolhaven')]]) { const b = f(); L.push(k + ' ' + (b ? road(b, wh) : 'NOPLACE')); }
    L.push('farm(east has no wheat; expected NOPLACE above maybe)');
    for (const [k, f] of [['farm', () => gat('farm', 'millbrook')], ['bakery', () => nearT('bakery', 'millbrook', -6, 4)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, mb) : 'NOPLACE')); }
    const row = BOT.chapter(2, CHAPTERS[1].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('iron made ' + (S.stats.made.iron || 0) + ' tools del ' + (S.stats.del.tools || 0) + ' woolhaven ' + (S.stats.town.woolhaven || 0));
    return L;
  });
  await shot('ch2.png', 130, 64, 0.6);
  // ---- chapter 3: the Lakelands (barges) ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(14000, 'chapter set-up');
    for (const r of ['barges', 'pottery', 'textiles']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), fw = T('fernwick');
    const d1 = nearIn('dock', 70, 70, 1, 14), d2 = nearIn('dock', 58, 74, 3, 14), df = nearT('depot', 'fernwick', 4, 4);
    L.push('docks ' + (d1 && [d1.x, d1.y]) + ' ' + road(d1, mb) + ' ' + (d2 && [d2.x, d2.y]) + ' ' + road(d2, fw) + ' df ' + road(df, fw));
    const bp = G.planLink('river', d1, d2); L.push('barge ' + (bp.reason || 'ok ' + bp.cost) + ' ' + !!G.buildLink('river', d1, d2, bp));
    for (const [k, f] of [['farm', () => gat('farm', 'fernwick')], ['bakery', () => nearT('bakery', 'fernwick', 5, -4)], ['lumber', () => gat('lumber', 'fernwick')], ['sawmill', () => nearT('sawmill', 'fernwick', -6, 4)], ['claypit', () => gat('claypit', 'fernwick')], ['pottery', () => nearT('pottery', 'fernwick', 6, 5)], ['claypit', () => gat('claypit', 'fernwick')], ['kiln', () => nearT('kiln', 'fernwick', -6, -4)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, fw) : 'NOPLACE')); }
    const row = BOT.chapter(3, CHAPTERS[2].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('fernwick ' + (S.stats.town.fernwick || 0) + ' pottery->fw ' + (S.stats.tg['fernwick:pottery'] || 0));
    return L;
  });
  await shot('ch3.png', 50, 74, 0.6);
  // ---- chapter 4 ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(16000, 'chapter set-up');
    for (const r of ['shipping', 'glassmaking', 'cuisine', 'tunnels']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), sm = T('saltmere');
    const hv = nearIn('harbour', 80, 108, 1, 20), hc = nearIn('harbour', 62, 124, 4, 20), dc = nearT('depot', 'saltmere', 4, 5);
    L.push('hv ' + (hv && [hv.x, hv.y]) + ' ' + road(hv, mb) + ' hc ' + (hc && [hc.x, hc.y]) + ' ' + road(hc, sm) + ' dc ' + road(dc, sm));
    const sp = G.planLink('sea', hv, hc); L.push('sea plan ' + (sp.reason || 'ok ' + sp.cost));
    L.push('sea ' + !!G.buildLink('sea', hv, hc, sp));
    for (const [k, f] of [['fishery', () => gat('fishery', 'saltmere')], ['fishery', () => gat('fishery', 'saltmere')], ['quarry', () => gat('quarry', 'saltmere')], ['quarry', () => gat('quarry', 'saltmere')], ['glassworks', () => nearT('glassworks', 'saltmere', 6, 4)], ['kitchen', () => nearT('kitchen', 'saltmere', -5, 5)],
      ['bakery', () => nearT('bakery', 'saltmere', -7, -3)], ['farm', () => gat('farm', 'saltmere')], ['claypit', () => gat('claypit', 'saltmere')], ['kiln', () => nearT('kiln', 'saltmere', 8, -3)], ['warehouse', () => nearT('warehouse', 'saltmere', 0, 7)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, sm) : 'NOPLACE')); }
    const wh = S.bld.find(b => b.kind === 'warehouse'); if (wh) { wh.mode.coal = 2; wh.mode.fish = 0; }
    // valley warehouse too
    const wv = nearT('warehouse', 'millbrook', -5, 6); L.push('wv ' + road(wv, mb));
    const row = BOT.chapter(4, CHAPTERS[3].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('glass ' + (S.stats.made.glass || 0) + ' pie ' + (S.stats.del.pie || 0) + ' whMax ' + S.stats.whMax + ' saltmere ' + (S.stats.town.saltmere || 0) + ' coalInCoastWH ' + (wh && wh.store.coal));
    const L3 = S.links.find(l => l.type === 'sea'); L.push('ferry state ' + L3.veh.state + ' cap ' + G.__cap);
    return L;
  });
  await shot('ch4.png', 66, 120, 0.6);
  // ---- chapter 5 ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(18000, 'chapter set-up');
    for (const r of ['cable', 'dairy', 'machinery']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), fh = T('frostholm');
    const cl = nearIn('cablecar', 100, 43, 1, 12), cu = nearIn('cablecar', 100, 31, 5, 12), du = nearT('depot', 'frostholm', -6, 3);
    L.push('cl ' + (cl && [cl.x, cl.y]) + ' ' + road(cl, mb) + ' cu ' + (cu && [cu.x, cu.y]) + ' ' + road(cu, fh) + ' du ' + road(du, fh));
    const cp = G.planLink('cable', cl, cu); L.push('cable ' + (cp.reason || 'ok') + ' ' + !!G.buildLink('cable', cl, cu, cp));
    for (const [k, f] of [['colliery', () => gat('colliery', 'frostholm')], ['dairy', () => gat('dairy', 'frostholm')], ['dairy', () => gat('dairy', 'frostholm')], ['creamery', () => nearT('creamery', 'frostholm', -7, -2)], ['lumber', () => gat('lumber', 'frostholm')], ['sawmill', () => nearT('sawmill', 'frostholm', 6, -4)], ['warehouse', () => nearT('warehouse', 'frostholm', 4, 5)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, fh) : 'NOPLACE')); }
    const wu = S.bld.filter(b => b.kind === 'warehouse').pop(); wu.mode.coal = 2;
    const seasons = [];
    const row = BOT.chapter(5, CHAPTERS[4].days + 8); ROWS.push(row); L.push(row);
    L.push('seasons ' + seasons.join(''));
    L.push(st());
    L.push('coal->frost ' + (S.stats.tg['frostholm:coal'] || 0) + ' cheese ' + (S.stats.made.cheese || 0) + ' wintersOk ' + S.stats.wintersOk + ' spoiled ' + S.stats.spoiled);
    return L;
  });
  await shot('ch5.png', 104, 28, 0.7);
  // ---- chapter 6: the Quarry Hills ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(24000, 'chapter set-up');
    const wh = T('woolhaven'), sb = T('stonebridge');
    const s1 = nearIn('station', 176, 80, 2, 15), s2 = nearIn('station', 194, 80, 6, 15), ds = nearT('depot', 'stonebridge', 4, 4);
    L.push('stations ' + (s1 && [s1.x, s1.y]) + ' ' + road(s1, wh) + ' ' + (s2 && [s2.x, s2.y]) + ' ' + road(s2, sb) + ' ds ' + road(ds, sb));
    const rp = G.planLink('rail', s1, s2); L.push('rail ' + (rp.reason || 'ok') + ' ' + !!G.buildLink('rail', s1, s2, rp));
    if (ds) { BOT.fund(3000, 'depot'); G.upgradeBuilding(ds); G.upgradeBuilding(ds); } // enough trucks for the new valley's chains
    for (const [k, f] of [['mine', () => gat('mine', 'stonebridge')], ['mine', () => gat('mine', 'stonebridge')], ['colliery', () => gat('colliery', 'stonebridge')], ['smelter', () => nearT('smelter', 'stonebridge', -6, 4)], ['smelter', () => nearT('smelter', 'stonebridge', -6, -4)], ['toolsmith', () => nearT('toolsmith', 'stonebridge', 6, -4)], ['lumber', () => gat('lumber', 'stonebridge')], ['sawmill', () => nearT('sawmill', 'stonebridge', 6, 5)], ['claypit', () => gat('claypit', 'stonebridge')], ['kiln', () => nearT('kiln', 'stonebridge', 0, 8)], ['farm', () => gat('farm', 'stonebridge')], ['bakery', () => nearT('bakery', 'stonebridge', -3, -7)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, sb) : 'NOPLACE')); }
    const row = BOT.chapter(6, CHAPTERS[5].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('stonebridge ' + (S.stats.town.stonebridge || 0) + ' tools ' + (S.stats.tg['stonebridge:tools'] || 0) + ' iron ' + (S.stats.tg['stonebridge:iron'] || 0));
    return L;
  });
  await shot('ch6.png', 196, 80, 0.6);
  // ---- chapter 7: Bramble Heath ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(24000, 'chapter set-up');
    for (const r of ['textiles', 'dairy']) L.push(r + ' ' + G.doResearch(r));
    const hf = T('honeyford'), sb = T('stonebridge');
    L.push('road sb-hf ' + road(sb, hf));
    const dh = nearT('depot', 'honeyford', 4, 4); L.push('dh ' + road(dh, hf));
    for (const [k, f] of [['sheep', () => gat('sheep', 'honeyford')], ['sheep', () => gat('sheep', 'honeyford')], ['weaver', () => nearT('weaver', 'honeyford', -6, 4)], ['dairy', () => gat('dairy', 'honeyford')], ['creamery', () => nearT('creamery', 'honeyford', 6, -4)], ['farm', () => gat('farm', 'honeyford')], ['bakery', () => nearT('bakery', 'honeyford', -6, -4)], ['lumber', () => gat('lumber', 'honeyford')], ['sawmill', () => nearT('sawmill', 'honeyford', 6, 5)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, hf) : 'NOPLACE')); }
    const row = BOT.chapter(7, CHAPTERS[6].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('honeyford ' + (S.stats.town.honeyford || 0) + ' cloth ' + (S.stats.tg['honeyford:cloth'] || 0) + ' cheese ' + (S.stats.tg['honeyford:cheese'] || 0));
    return L;
  });
  await shot('ch7.png', 208, 30, 0.6);
  // ---- chapter 8: the Silver Peaks ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(25000, 'chapter set-up');
    const fw = T('fernwick'), sd = T('silverdale');
    L.push('airships ' + G.doResearch('airships'));
    const c1 = nearIn('mast', 30, 50, 3, 12), c2 = nearIn('mast', 30, 30, 8, 12), dsd = nearT('depot', 'silverdale', 4, 4);
    L.push('cable ends ' + (c1 && [c1.x, c1.y]) + ' ' + road(c1, fw) + ' ' + (c2 && [c2.x, c2.y]) + ' ' + road(c2, sd) + ' dsd ' + road(dsd, sd));
    const cp = G.planLink('airship', c1, c2); L.push('airship ' + (cp.reason || 'ok') + ' ' + !!G.buildLink('airship', c1, c2, cp));
    for (const [k, f] of [['colliery', () => gat('colliery', 'silverdale')], ['colliery', () => gat('colliery', 'silverdale')], ['lumber', () => gat('lumber', 'silverdale')], ['sawmill', () => nearT('sawmill', 'silverdale', 6, -4)], ['mine', () => gat('mine', 'silverdale')], ['warehouse', () => nearT('warehouse', 'silverdale', -6, 4)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, sd) : 'NOPLACE')); }
    for (const [k, f] of [['farm', () => gat('farm', 'fernwick')], ['bakery', () => nearT('bakery', 'fernwick', 7, 0)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, fw) : 'NOPLACE')); }
    const wsd = S.bld.filter(b => b.kind === 'warehouse').pop(); if (wsd) wsd.mode.coal = 2;
    const row = BOT.chapter(8, CHAPTERS[7].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('silverdale ' + (S.stats.town.silverdale || 0) + ' coal ' + (S.stats.tg['silverdale:coal'] || 0));
    return L;
  });
  await shot('ch8.png', 32, 34, 0.6);
  // ---- chapter 9: the Archipelago ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(25000, 'chapter set-up');
    for (const r of ['aviation', 'viticulture', 'jets', 'bigships', 'express', 'coldstore', 'greenhouse', 'plough']) L.push(r + ' ' + G.doResearch(r));
    const mb = T('millbrook'), vr = T('vinerest'), ks = T('kingsport'), wh = T('woolhaven');
    const av = near('airport', mb.x - 8, mb.y + 8, 30), avr = nearIn('airport', vr.x - 6, vr.y + 2, 9, 12), dv = nearT('depot', 'vinerest', -3, 4);
    L.push('airports ' + (av && [av.x, av.y]) + ' ' + road(av, mb) + ' ' + (avr && [avr.x, avr.y]) + ' ' + road(avr, vr) + ' dv ' + road(dv, vr));
    L.push('air ' + !!(av && avr && G.buildLink('air', av, avr, G.planLink('air', av, avr))));
    for (const [k, f] of [['vineyard', () => gat('vineyard', 'vinerest')], ['vineyard', () => gat('vineyard', 'vinerest')], ['winery', () => nearT('winery', 'vinerest', -5, 0)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, vr) : 'NOPLACE')); }
    const row = BOT.chapter(9, CHAPTERS[8].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('vinerest ' + (S.stats.town.vinerest || 0) + ' wine ' + (S.stats.made.wine || 0) + ' kingsport ' + (S.stats.town.kingsport || 0) + ' won ' + S.won);
    return L;
  });
  await shot('ch9.png', 180, 130, 0.5);
  // ---- chapter 10: the Crown Coast ----
  await step(() => {
    const { G, near, nearIn, nearT, gat, road, run, T, st } = H, S = G.S, L = [];
    BOT.fund(25000, 'chapter set-up');
    const ks = T('kingsport'), wh = T('woolhaven');
    const he = nearIn('harbour', 176, 110, 2, 15), hk = nearIn('harbour', 206, 124, 10, 15), dk = nearT('depot', 'kingsport', -4, 5);
    L.push('harb e ' + (he && [he.x, he.y]) + ' ' + road(he, wh) + ' k ' + (hk && [hk.x, hk.y]) + ' ' + road(hk, ks) + ' dk ' + road(dk, ks));
    const sp = G.planLink('sea', he, hk); L.push('sea2 ' + (sp.reason || 'ok') + ' ' + !!G.buildLink('sea', he, hk, sp));
    for (const [k, f] of [['farm', () => gat('farm', 'kingsport')], ['bakery', () => nearT('bakery', 'kingsport', 5, -4)], ['claypit', () => gat('claypit', 'kingsport')], ['kiln', () => nearT('kiln', 'kingsport', -5, 6)], ['lumber', () => gat('lumber', 'kingsport')], ['sawmill', () => nearT('sawmill', 'kingsport', 6, 4)]]) { const b = f(); L.push(k + ' ' + (b ? road(b, ks) : 'NOPLACE')); }
    const row = BOT.chapter(10, CHAPTERS[9].days + 8); ROWS.push(row); L.push(row);
    L.push(st());
    L.push('kingsport ' + (S.stats.town.kingsport || 0) + ' won ' + S.won);
    L.push('done=' + S.cdone.join(''));
    return L;
  });
  await shot('ch10.png', 200, 128, 0.5);
  // save / load
  await step(() => { const G = window.__game; const a = JSON.stringify(H.st()); G.saveGame(); const ok = G.loadGame(); return ['reload ' + ok, a, JSON.stringify(H.st()), 'links ' + G.S.links.map(l => l.type).join(',')]; });
  await pg.evaluate(() => { const G = window.__game; G.cam.x = 120 * 32; G.cam.y = 80 * 32; G.cam.z = G.cam.tz = .22; });
  await pg.waitForTimeout(300); await pg.screenshot({ path: 'late_overview.png' });
  const rows = await pg.evaluate(() => ({ rows: ROWS, built: BOT.B.built, log: BOT.B.log.slice(-40) }));
  console.log('\nch | days/limit | on time | goals | grant | money | rep (min) | overs | deliveries | spoiled | towns | missing');
  for (const r of rows.rows) console.log(`${r.ch} | ${r.days}/${r.limit} | ${r.natural && r.days <= r.limit ? 'yes' : r.natural ? 'late' : 'NO'} | ${r.goals} | ${r.grant} | ${r.money} | ${r.rep} (${r.minRep}) | ${r.overs} | ${r.del} | ${r.spoil} | ${r.towns} | ${r.missing || ''}`); for (const r of rows.rows) console.log(`ch${r.ch} trucks home ${r.idle}; rep lost: ${r.repLoss}\n   dem/sup/made per day: ${r.diag}`);
  console.log('built by bot: ' + JSON.stringify(rows.built));
  console.log(rows.log.join('\n'));
  fs.writeFileSync('campaign-table.json', JSON.stringify(rows, null, 1));
  console.log(errs.join('\n') || 'no errors');
  await br.close();
})();
