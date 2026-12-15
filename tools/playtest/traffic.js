// Point 65: trucks must never get stuck at a corner or junction. Busy traffic (turns, straight runs and
// U-turns) through a corner, a T and a crossing for 5 minutes: every truck keeps moving.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1200, height: 800 } });
  pg.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  let fails = 0;
  const runs = [];
  for (const shape of ['corner', 'tee', 'cross']) for (let seed = 1; seed <= 2; seed++) runs.push([shape, seed, '']);
  runs.push(['cross', 1, 'tl'], ['cross', 2, 'tl'], ['cross', 1, 'ra'], ['tee', 1, 'tl'], ['tee', 1, 'ra'], ['cross', 1, 'pr'], ['tee', 1, 'pr']);
  for (const [shape, seed, ctl] of runs) {
  const r = await pg.evaluate(([shape, seed, ctl]) => {
    const { G } = H; G.newGame(); const S = G.S; S.money = 1e7; S.nextEvent = 1e12; H.surveyed();
    let rs = seed * 9301 + 49297; const rnd = () => (rs = (rs * 9301 + 49297) % 233280) / 233280;
    // flat empty 13x13 area
    let cx = -1, cy = -1;
    outer: for (let y = 20; y < MH - 20; y++) for (let x = 20; x < MW - 20; x++) {
      let ok = true; for (let dy = -6; dy <= 6 && ok; dy++) for (let dx = -6; dx <= 6; dx++) { const i = idx(x + dx, y + dy); if (W.ter[i] !== LAND || S.road[i] || S.bld.some(b => Math.abs(b.x - i % MW) < 9 && Math.abs(b.y - ((i / MW) | 0)) < 9) || W.reg[i] !== W.reg[idx(x,y)]) { ok = false; break; } }
      if (ok) { cx = x; cy = y; break outer; }
    }
    const arms = { corner: [1, 0], tee: [1, 3, 0], cross: [0, 1, 2, 3] }[shape];
    const armTiles = d => { const a = []; for (let k = 5; k >= 1; k--) a.push(idx(cx + DIRS[d][0] * k, cy + DIRS[d][1] * k)); return a; };
    const C = idx(cx, cy); S.road[C] = 1; for (const d of arms) for (const t of armTiles(d)) S.road[t] = 1;
    linkAllAdjacent(); G.ensureNets(); roadsChanged();
    let built = '';
    if (ctl) { S.research.traffic = 1; built = buildJuncCtl(C, ctl) || 'ok'; }
    let reds = 0;
    const dep = { id: -1 };
    let spawned = 0, done = 0;
    const spawn = () => {
      const a = arms[Math.floor(rnd() * arms.length)], b = arms[Math.floor(rnd() * arms.length)];
      let tiles = [...armTiles(a), C, ...armTiles(b).reverse()];
      let din = (a + 2) % 4, edge = true;
      if (a === b) { tiles = [...armTiles(a), C, ...armTiles(a).reverse().slice(1)] ; }
      // don't spawn on top of another truck
      const p = lanePath(tiles, din, edge, -1);
      if (S.trucks.some(o => o.state === 'move' && Math.hypot(o.x - p.X[0], o.y - p.Y[0]) < 20)) return;
      const tr = { id: S.nextId++, depot: -1, state: 'move', x: p.X[0], y: p.Y[0], ang: Math.atan2(DIRS[din][1], DIRS[din][0]), v: 0, s: 0, seg: 0, path: null, goal: 'home', job: null, cargo: null, timer: 0, hd: din, tile: tiles[0], wait: 0, pending: null, alpha: 1, born: S.t, broke: 0 };
      setPath(tr, p, 'home'); tr.goal = 'x';
      S.trucks.push(tr); spawned++;
    };
    const still = new Map(); let worst = 0, info = null;
    for (let k = 0; k < 30 * 300; k++) {
      if (k % 25 === 0) spawn();
      G.tick(1 / 30);
      for (const tr of S.trucks) if ((tr.redT === S.t || tr.yieldT === S.t) && tr.v < 1) reds++;
      for (let i = S.trucks.length - 1; i >= 0; i--) { const tr = S.trucks[i]; if (tr.state !== 'move' || tr.goal === 'x' && tr.s >= tr.path.total - .02) { S.trucks.splice(i, 1); done++; still.delete(tr.id); } }
      for (const tr of S.trucks) {
        const p = still.get(tr.id);
        if (!p || Math.hypot(p.x - tr.x, p.y - tr.y) > 3) { still.set(tr.id, { x: tr.x, y: tr.y, t: S.t }); continue; }
        const d = S.t - p.t; if (d > worst) { worst = d; info = { x: +(tr.x / TS - cx).toFixed(2), y: +(tr.y / TS - cy).toFixed(2), ang: +tr.ang.toFixed(2), n: S.trucks.length }; }
      }
    }
    return { shape, seed, ctl, built, reds, spawned, done, left: S.trucks.length, worst: +worst.toFixed(1), info };
  }, [shape, seed, ctl]);
  const ok = r.worst < 15 && r.done > 200 && (!ctl || r.built === 'ok') && (ctl !== 'tl' && ctl !== 'pr' || r.reds > 0);
  console.log((ok ? 'PASS ' : 'FAIL ') + `${shape} #${seed}${ctl ? ' with ' + (ctl === 'tl' ? 'traffic lights' : ctl === 'pr' ? 'a priority sign' : 'a roundabout') : ''}: trucks keep moving (longest stop ${r.worst}s, ${r.done} through${ctl === 'tl' || ctl === 'pr' ? ', ' + r.reds + ' truck-frames waiting' : ''}) · ` + JSON.stringify(r.info));
  if (!ok) fails++;
  }
  // roundabout space, building rules, panel, save
  const q = await pg.evaluate(() => {
    const { G, T } = H; G.newGame(); const S = G.S; S.money = 1e6; S.nextEvent = 1e12; H.surveyed();
    let cx = -1, cy = -1;
    outer: for (let y = 20; y < MH - 20; y++) for (let x = 20; x < MW - 20; x++) {
      let ok = true; for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4; dx++) { const i = idx(x + dx, y + dy); if (W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i) || S.bld.some(b => Math.abs(b.x - i % MW) < 6 && Math.abs(b.y - ((i / MW) | 0)) < 6)) { ok = false; break; } }
      if (ok) { cx = x; cy = y; break outer; }
    }
    const out = {};
    // a + shaped crossing
    for (let k = -3; k <= 3; k++) { S.road[idx(cx + k, cy)] = 1; S.road[idx(cx, cy + k)] = 1; }
    linkAllAdjacent(); roadsChanged(); const C = idx(cx, cy);
    out.noRes = buildJuncCtl(C, 'ra');
    S.research.traffic = 1;
    out.notJ = buildJuncCtl(idx(cx + 2, cy), 'tl');
    const m0 = S.money; out.ra = buildJuncCtl(C, 'ra'); out.paid = m0 - S.money;
    out.blocked = G.canPlace('depot', cx + 1, cy + 1, 0).reason;
    openJunc(C); out.panel = document.getElementById('insp').innerText.includes('Roundabout');
    G.saveGame(); G.loadGame(); out.kept = !!(G.S.junc && G.S.junc[C] && G.S.junc[C].t === 'ra');
    // removing an arm road: the junction is gone, and so is its roundabout
    removeRoad(idx(cx - 1, cy)); removeRoad(idx(cx + 1, cy)); out.gone = !(G.S.junc && G.S.junc[C]);
    return out;
  });
  const qok = q.noRes.includes('Traffic Control') && q.notJ === 'Not a junction' && q.ra === '' && q.paid === 120 && /roundabout/.test(q.blocked) && q.panel && q.kept && q.gone;
  console.log((qok ? 'PASS ' : 'FAIL ') + 'roundabout: needs research and a junction, costs $120, keeps its corners free, panel, saved, removed with the junction · ' + JSON.stringify(q));
  if (!qok) fails++;
  // 78. town streets, 79. priority sign rules
  const st = await pg.evaluate(() => {
    const { G, T } = H; G.newGame(); const S = G.S; S.money = 1e6; S.nextEvent = 1e12; H.surveyed();
    const mb = T('millbrook'); let ti = -1;
    for (let i = 0; i < MW * MH && ti < 0; i++) if (W.town[i] === mb.town && !S.occ[i] && W.ter[i] === LAND) ti = i;
    S.road[ti] = 1; roadsChanged();
    const tr = { x: (ti % MW + .5) * TS, y: (((ti / MW) | 0) + .5) * TS, ang: 0, state: 'move' };
    const ch1 = streetMult(tr); S.chapter = 3; const ch3 = streetMult(tr), own = streetMult({ ...tr, job: { src: -1, dst: mb.id }, goal: 'dst' });
    S.research.highways = 1; const hw = planHighway(ti, ti).reason;
    // a priority sign: east-west main road by default, side-road trucks at half speed
    let cx = -1, cy = -1;
    outer: for (let y = 20; y < MH - 20; y++) for (let x = 20; x < MW - 20; x++) {
      let ok = true; for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) { const i = idx(x + dx, y + dy); if (W.ter[i] !== LAND || S.road[i] || S.occ[i] || W.town[i] >= 0 || !tileOpen(i)) { ok = false; break; } }
      if (ok) { cx = x; cy = y; break outer; }
    }
    for (let k = -2; k <= 2; k++) { S.road[idx(cx + k, cy)] = 1; S.road[idx(cx, cy + k)] = 1; }
    linkAllAdjacent(); roadsChanged(); S.research.traffic = 1; const C = idx(cx, cy);
    const m0 = S.money, pr = buildJuncCtl(C, 'pr'), paid = m0 - S.money;
    const at = (ang) => ({ x: (cx + .5) * TS, y: (cy + .5) * TS, ang, state: 'move' });
    const main = junctionMult(at(0)), side = junctionMult(at(Math.PI / 2));
    S.junc[C].main = 0; const main2 = junctionMult(at(Math.PI / 2));
    G.saveGame(); G.loadGame();
    const kept = G.S.junc[C] && G.S.junc[C].t === 'pr' && G.S.junc[C].main === 0;
    // 80. rush hour: a level-3 town crowds the street at 10% of the day, not at noon
    const S2 = G.S; S2.chapter = 3; const town = S2.bld.find(b => b.kind === 'town' && b.town === mb.town); town.lvl = 4;
    S2.road[ti] = 1; roadsChanged();
    S2.t = DAY * 3 + DAY * .1; const rushT = rushAt(ti), cm = congestMult(tr);
    S2.t = DAY * 3 + DAY * .4; const noonT = rushAt(ti);
    return { ch1, ch3, own, hw, pr, paid, main, side, main2, kept, rushT, cm, noonT };
  });
  const sok = st.ch1 === 1 && st.ch3 < .95 && st.own === 1 && /town streets/.test(st.hw) && st.pr === '' && st.paid === 20 && st.main === 1 && st.side === .5 && st.main2 === 1 && st.kept && st.rushT === 2 && st.cm === 1 && st.noonT === 0;
  console.log((sok ? 'PASS ' : 'FAIL ') + 'town streets slow through-traffic (not the town’s own deliveries) from chapter 3 and refuse highways; priority sign: main road full speed, side road half, saved; rush hour adds town level − 1 (at most 2) to congestion mornings and evenings · ' + JSON.stringify(st));
  if (!sok) fails++;
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
