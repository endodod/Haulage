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
  for (const shape of ['corner', 'tee', 'cross']) for (let seed = 1; seed <= 2; seed++) {
  const r = await pg.evaluate(([shape, seed]) => {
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
    G.ensureNets();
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
      for (let i = S.trucks.length - 1; i >= 0; i--) { const tr = S.trucks[i]; if (tr.state !== 'move' || tr.goal === 'x' && tr.s >= tr.path.total - .02) { S.trucks.splice(i, 1); done++; still.delete(tr.id); } }
      for (const tr of S.trucks) {
        const p = still.get(tr.id);
        if (!p || Math.hypot(p.x - tr.x, p.y - tr.y) > 3) { still.set(tr.id, { x: tr.x, y: tr.y, t: S.t }); continue; }
        const d = S.t - p.t; if (d > worst) { worst = d; info = { x: +(tr.x / TS - cx).toFixed(2), y: +(tr.y / TS - cy).toFixed(2), ang: +tr.ang.toFixed(2), n: S.trucks.length }; }
      }
    }
    return { shape, seed, spawned, done, left: S.trucks.length, worst: +worst.toFixed(1), info };
  }, [shape, seed]);
  const ok = r.worst < 15 && r.done > 200;
  console.log((ok ? 'PASS ' : 'FAIL ') + `${shape} #${seed}: trucks keep moving (longest stop ${r.worst}s, ${r.done} through) · ` + JSON.stringify(r.info));
  if (!ok) fails++;
  }
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
