// Point 98: clean production ratios. One farm feeds exactly one bakery; every other chain is a clean 1:1, 3:2, 2:1.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  const r = await pg.evaluate(() => {
    const clean = [.5, 2 / 3, 1, 1.5, 2, 3];
    const bad = [];
    for (const k in KINDS) if (isMake(k)) for (const f of feedRatio(k)) if (!clean.some(c => Math.abs(c - f.n) < .02)) bad.push(k + ':' + f.g + '=' + f.n);
    const bakery = feedRatio('bakery')[0];
    return { bad, bakery, txt: feedText('bakery', bakery), clock: feedText('clockmaker', feedRatio('clockmaker')[0]), dep: [2, 3, 4].map(n => depYield('farm', n)) };
  });
  check('every workshop input has a clean ratio (1:2, 2:3, 1:1, 3:2, 2:1, 3:1)', !r.bad.length, r.bad);
  check('one farm feeds exactly one bakery', r.bakery.kind === 'farm' && r.bakery.n === 1 && r.txt === '1 Farm feeds 1 Bakery', r.txt);
  check('clockmakers read as 2 : 3', r.clock === '2 Smelters feed 3 Clockmakers', r.clock);
  check('deposit size does not change output', r.dep.every(x => x === 1), r.dep);

  // in the sim: a level 1 farm next to a level 1 bakery over 10 minutes, with Tools + Machinery, at 3 levels
  const sim = await pg.evaluate(() => {
    const G = H.G, out = {};
    for (const lvl of [1, 2, 3]) {
      G.newGame('free'); H.openAll(); G.S.money = 1e6; G.S.research.tools = 1; G.S.research.machinery = 1;
      const f = H.gat('farm', 'millbrook'), b = H.nearT('bakery', 'millbrook', 0, 12);
      for (const x of [f, b]) { x.staff = 1; x.lvl = lvl; x.spec = null; }
      b.adjV = -1; // adjacency must not count here
      const T = 600; let made = 0, used = 0;
      for (let i = 0; i < T * 30; i++) {
        f.out = 0; b.out = 0; b.inp.wheat = 99; b.adj = false; b.adjV = Infinity;
        const m0 = f.made, u0 = b.made;
        updateBuilding(f, 1 / 30); updateBuilding(b, 1 / 30);
        made += f.made - m0; used += (b.made - u0) * KINDS.bakery.inp.wheat;
      }
      out[lvl] = { made, used };
    }
    return out;
  });
  const ok = Object.values(sim).every(x => Math.abs(x.made - x.used) <= x.used * .03);
  check('in the sim one farm makes what one bakery uses, at levels 1-3 with research', ok, sim);
  const panel = await pg.evaluate(() => { const G = H.G; const b = G.S.bld.find(x => x.kind === 'bakery'); select(b.id); renderInspector(true); const el = document.getElementById('insp'); return el ? el.textContent : ''; });
  check('the bakery panel says 1 Farm feeds 1 Bakery', panel.includes('1 Farm feeds 1 Bakery'), panel.slice(0, 120));
  // point 99: a land gatherer needs 3 of its 4 tiles on the deposit
  const pl = await pg.evaluate(() => {
    const G = H.G; G.newGame('free'); H.openAll(); G.S.money = 1e6; H.surveyed();
    const res = {};
    for (let y = 1; y < MH - 2 && !(res[2] && res[3]); y++) for (let x = 1; x < MW - 2; x++) {
      const n = depCount('farm', x, y); if (n < 2 || n > 3 || res[n]) continue;
      for (let d = 0; d < 4; d++) { const c = G.canPlace('farm', x, y, d); if (c.n === n && (c.ok || /tiles on the/.test(c.reason))) { res[n] = { ok: c.ok, why: c.reason }; break; } }
    }
    return { res, need: depNeed('farm'), fish: depNeed('fishery') };
  });
  check('a farm on 2 wheat tiles is refused with a reason, on 3 it can be built', pl.res[2] && !pl.res[2].ok && /Needs 3 of its 4 tiles/.test(pl.res[2].why) && pl.res[3] && pl.res[3].ok && pl.need === 3 && pl.fish === 3, pl);
  // point 102: adjacency speeds up both the workshop and its supplier; Machinery says 20%
  const adj = await pg.evaluate(() => {
    const G = H.G; G.newGame('free'); H.openAll(); G.S.money = 1e6; H.surveyed();
    const f = H.gat('farm', 'millbrook'); let bk = null;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) for (let d = 0; d < 4 && !bk; d++) if (G.canPlace('bakery', f.x + dx, f.y + dy, d).ok) bk = G.placeBuilding('bakery', f.x + dx, f.y + dy, d);
    return { placed: !!bk, f: adjBonus(f), b: bk && adjBonus(bk), txt: RESEARCH.find(r => r.id === 'machinery').desc };
  });
  check('a farm and the bakery right next to it both get the adjacency bonus', adj.placed && adj.f && adj.b, adj);
  check('Machinery says 20% (point 104)', /20%/.test(adj.txt), adj.txt);
  // point 106: every fish shoal on the campaign map has a shore spot a fishery can use (3 shoal tiles)
  const sh = await pg.evaluate(() => {
    const G = H.G; G.newGame('campaign'); H.openAll(); G.S.money = 1e9; H.surveyed(); for (const r of RESEARCH) G.S.research[r.id] = 1;
    const none = [];
    for (const [cx, cy, rr, t] of MAP.deposits) { if (t !== 5) continue; let n = 0;
      for (let y = Math.floor(cy - rr - 6); y <= cy + rr + 6; y++) for (let x = Math.floor(cx - rr - 6); x <= cx + rr + 6; x++) if (inb(x, y)) for (let d = 0; d < 4; d++) if (G.canPlace('fishery', x, y, d).ok) { n++; break; }
      if (!n) none.push([cx, cy]); }
    return none;
  });
  check('every fish shoal has a spot where a fishery touches 3 shoal tiles', !sh.length, sh);
  check('no page errors', !errs.length, errs);
  await br.close();
  process.exit(fails ? 1 : 0);
})();
