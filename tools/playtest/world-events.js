// Workstream D: region hazards (15), survey and fog of war (18), day and night (33), rival on the map (34).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  const r = await pg.evaluate(() => {
    const { G, nearIn, gat, road, run, openAll, T } = H, out = [];
    const check = (name, ok, got) => out.push({ ok: !!ok, name, got });
    let S = G.S;

    // ---------- 18: survey and fog of war ----------
    G.newGame(); S = G.S; S.money = 1e9;
    S.chapter = 2;
    const oreTile = (() => { for (let i = 0; i < MW * MH; i++) if (W.dep[i] === 7 && W.reg[i] === 2) return i; return -1; })();
    check('valley surveyed, Eastmoor not', S.seen[idx(T('millbrook').x + 6, T('millbrook').y)] && !S.seen[oreTile], oreTile);
    S.research.metallurgy = 1;
    const ox = oreTile % MW, oy = (oreTile / MW) | 0;
    const cp = G.canPlace('mine', ox, oy, 0);
    check('no mine on an unsurveyed deposit', !cp.ok && cp.reason.startsWith('Not surveyed'), cp.reason);
    let so = null;
    for (let r0 = 3; r0 < 10 && !so; r0++) for (const [dx, dy] of [[r0, 0], [-r0, 0], [0, r0], [0, -r0]]) if (!so && G.canPlace('survey', ox + dx, oy + dy, 0).ok) so = G.placeBuilding('survey', ox + dx, oy + dy, 0);
    check('survey office placed', so, so && [so.x, so.y]);
    run(30);
    check('half a day: half the radius', so && so.prog > .4 && so.prog < .6, so && so.prog);
    run(35);
    check('survey done, deposit revealed', so.prog >= 1 && S.seen[oreTile], so.prog);
    check('mine allowed once surveyed', G.canPlace('mine', ox, oy, 0).ok || !G.canPlace('mine', ox, oy, 0).reason.startsWith('Not surveyed'), G.canPlace('mine', ox, oy, 0).reason);
    // point 101: no entrance, no road needed; upgrades widen the radius and survey faster
    check('survey office has no entrance', !S.road[so.ent] && !G.canPlace('survey', ox + 30, oy, 0).entBad, so.ent);
    const ui0 = (() => { select(so.id); renderInspector(true); return document.getElementById('insp').innerHTML; })(); select(null);
    check('upgrade line: range and speed, no storage', /Surveys 12 → 16 tiles · 50% faster/.test(ui0) && !/stores/.test(ui0), ui0.match(/<div class="up">.*?<\/p>/));
    const far = (() => { for (let r = 13; r <= 16; r++) { const i = idx(so.x + 1 + r, so.y + 1); if (inb(so.x + 1 + r, so.y + 1) && !S.seen[i]) return i; } return -1; })();
    G.upgradeBuilding(so);
    check('upgrade restarts the survey', !surveyDone(so) && surveyR(so) === 16, [so.prog, surveyR(so)]);
    run(25);
    check('level 2 reaches 16 tiles at 1.5× speed', surveyDone(so) && (far < 0 || S.seen[far]), [so.prog, far]);
    G.saveGame(); const seenN = S.seen.reduce((a, x) => a + x, 0);
    G.loadGame(); S = G.S;
    check('save keeps the surveyed area', S.seen.reduce((a, x) => a + x, 0) === seenN && S.seen[oreTile], seenN);

    // ---------- 15: region hazards ----------
    G.newGame('free'); S = G.S; S.money = 1e9; H.surveyed();
    S.research = { rail: 1, shipping: 1, cable: 1, barges: 1, aviation: 1, tunnels: 1, metallurgy: 1, textiles: 1 };
    const force = (type, setup) => { setup && setup(); S.events.length = 0; return G.makeEvent(type); };
    // flood: a river link in the Lakelands, in spring
    S.t = 0;
    const d1 = nearIn('dock', 70, 70, 1, 14), d2 = nearIn('dock', 58, 70, 3, 14);
    const Lr = G.buildLink('river', d1, d2, G.planLink('river', d1, d2));
    let e = force('flood');
    check('flood fires in the Lakelands', e && e.reg === 3, e && e.type);
    check('flood stops the river docks', linkHalted(Lr) && G.buildingStatus(d2).t === 'bad', G.buildingStatus(d2).msg);
    // rockfall: a road in the Quarry Hills
    const st = T('stonebridge'), q1 = nearIn('depot', st.x + 6, st.y + 8, 6, 12), q2 = nearIn('warehouse', st.x - 6, st.y + 8, 6, 12);
    road(q1, q2);
    e = force('rockfall');
    check('rockfall fires in the Quarry Hills', e && W.reg[e.i] === 6 && !S.road[e.i], e && e.i);
    check('rocks block road building', !G.planRoad(e.i, e.i).ok, '');
    const m0 = S.money; clearRock(e);
    check('clearing costs money and reopens the road', S.road[e.i] && S.money === m0 - ROCK_COST && !S.events.length, S.money - m0);
    // wildfire: two heath gatherers 1 tile apart burn, one 2+ tiles away doesn't
    S.t = DAY * SEASON_DAYS; // summer
    const hf = T('honeyford');
    const s1 = gat('sheep', 'honeyford'), s2 = s1 && G.canPlace('sheep', s1.x + 3, s1.y, 0).ok ? G.placeBuilding('sheep', s1.x + 3, s1.y, 0) : gat('sheep', 'honeyford');
    e = force('wildfire');
    check('wildfire fires in Bramble Heath in summer', e && W.reg[idx(e.x, e.y)] === 7, e && [e.x, e.y]);
    const burnt = BY.get(S.occ[idx(e.x, e.y)]);
    run(2); check('burning building stops', burnt.state === 'fire' && G.buildingStatus(burnt).icon === 'fire', burnt.state);
    const other = burnt === s1 ? s2 : s1, gap = other ? Math.max(0, other.x - (burnt.x + 2), burnt.x - (other.x + 2), other.y - (burnt.y + 2), burnt.y - (other.y + 2)) : -1;
    run(DAY * .3);
    const spread = S.events.filter(x => x.type === 'wildfire').length > 1;
    check('fire spreads only across gaps under 2 tiles', other && (gap < 2 ? spread : !spread), { gap, spread });
    // avalanche (Silver Peaks) and blizzard (Frost Uplands, winter): cable cars stop
    S.t = 0;
    const c1 = nearIn('cablecar', 100, 43, 1, 12), c2 = nearIn('cablecar', 100, 31, 5, 12);
    const Lc = G.buildLink('cable', c1, c2, G.planLink('cable', c1, c2));
    nearIn('depot', 30, 20, 8, 12);
    e = force('avalanche');
    check('avalanche fires in the Silver Peaks', e && e.reg === 8, e && e.type);
    S.t = DAY * SEASON_DAYS * 3; // winter
    e = force('blizzard');
    check('blizzard fires in the Frost Uplands in winter', e && e.reg === 5, e && e.type);
    check('blizzard stops cable cars there', linkHalted(Lc), G.buildingStatus(c2).msg);
    // a truck on a hill road in that region stops
    let hillTile = -1; for (let i = 0; i < MW * MH; i++) if (W.reg[i] === 5 && W.ter[i] === HILL) { hillTile = i; break; }
    check('trucks stop on snowed-in hill roads', truckEnvMult({ x: (hillTile % MW + .5) * TS, y: (((hillTile / MW) | 0) + .5) * TS, depot: -1 }) === 0, hillTile);
    // tides: a ferry harbour on the Crown Coast
    S.t = 0;
    const ks = T('kingsport');
    let h1 = null; for (let rr = 4; rr < 20 && !h1; rr += 2) h1 = nearIn('harbour', ks.x, ks.y + rr, 10, 10);
    const h2 = nearIn('harbour', 160, 128, 9, 30);
    const Ls = h1 && h2 && G.buildLink('sea', h1, h2, G.planLink('sea', h1, h2));
    e = force('tides');
    check('tides fire on the Crown Coast', e && e.reg === 10, { e: e && e.type, h1: !!h1, h2: !!h2, Ls: !!Ls });
    check('tides halve harbour loading there', Ls && linkLoadMult(Ls, h1) === .5 && linkLoadMult(Ls, h2) === 1, '');
    // each hazard only in its region: none of them names another region
    check('each hazard has one region', Object.values(HZ).every(h => h.reg.length === 1), '');
    // locked regions: no hazards in chapter 1
    G.newGame(); S = G.S;
    check('no hazards while their regions are locked', hazardCands().length === 0, hazardCands().map(c => c.type));

    // ---------- 33: day and night ----------
    G.newGame(); S = G.S; S.money = 1e9;
    S.t = DAY * .5; check('midday is day', !isNight(), nightAmt());
    S.t = DAY * .9; check('late evening is night', isNight(), nightAmt());
    const mb = T('millbrook'), dep = nearIn('depot', mb.x + 4, mb.y + 6, 1, 10);
    road(dep, mb); G.ensureNets();
    const tr = S.trucks.find(t => t.depot === dep.id);
    check('night slows unlit trucks to 80%', truckEnvMult(tr) === .8, truckEnvMult(tr));
    mb.lvl = 3; S.research.lamps = 1;
    check('level 3 town asks for lanterns', G.findJob ? townNeedList(mb).some(x => x.g === 'lanterns') : false, townNeedList(mb).map(x => x.g));
    deliver(mb, 'lanterns', 2, null);
    check('lanterns light the town: full speed', truckEnvMult(tr) === 1 && !townNeedList(mb).some(x => x.g === 'lanterns'), truckEnvMult(tr));
    S.t = DAY * 1.5; S.day = 2;
    check('lanterns last only the day they came', !townLit(mb), mb.litDay);

    // ---------- 34: rival on the map ----------
    G.newGame('free', true); S = G.S; S.money = 1e9;
    const ash = T('ashford'); ash.served = 1; mb.served = 1;
    for (const b of S.bld) if (b.kind === 'town' && TOWNS[b.town].id !== 'millbrook') b.served = 0;
    const mb2 = T('millbrook'); mb2.served = 1;
    S.rival.next = 0; rivalTick();
    const rd = S.rival.deps[0];
    check('rival builds a depot near a served town', rd && rd.town === 'millbrook' && S.occ[idx(rd.x, rd.y)] === -2, rd);
    check('rival depot blocks building there', rd && !G.canPlace('depot', rd.x, rd.y, 0).ok, '');
    S.rival.next = 1e12; rd.rvT = 0;
    run(DAY * .5);
    check('rival fills part of the town shelves', rd.rvT > 1.5, rd.rvT);
    G.saveGame(); G.loadGame(); S = G.S;
    check('rival depot survives save/load', S.rival.deps.length === 1 && S.occ[idx(rd.x, rd.y)] === -2, S.rival.deps.length);
    // out-deliver them for a week
    const rd2 = S.rival.deps[0];
    for (let d = 0; d < 8 && S.rival.deps.length; d++) { S.stats.town.millbrook = (S.stats.town.millbrook || 0) + 60; S.day++; rivalTick(); }
    check('out-delivering for a week pushes them out', S.rival.deps.length === 0 && S.occ[idx(rd2.x, rd2.y)] === 0 && S.rival.pushed === 1, S.rival);
    return out;
  });
  let ok = true;
  for (const c of r) { if (!c.ok) ok = false; console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.got !== '' && c.got !== undefined ? ' · ' + JSON.stringify(c.got) : '')); }
  // a night-time screenshot with the fog visible
  await pg.evaluate(() => { const G = window.__game; G.newGame(); G.S.t = DAY * .88; G.cam.x = 98 * TS; G.cam.y = 70 * TS; G.cam.z = G.cam.tz = .5; });
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: '/tmp/world-night.png' });
  console.log(errs.length ? errs.join('\n') : 'no errors');
  console.log(ok && !errs.length ? 'all passed' : 'SOME FAILED');
  await br.close();
})();
