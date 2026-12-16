// Point 115: stock crates sit on each building's own free yard, inside the lot, not over the drawing or off the building.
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
    const out = [], spots = new Set(), covered = [];
    for (const k in KINDS) {
      if (!(isGather(k) || isMake(k) || isPort(k) || k === 'warehouse')) continue;
      const K = KINDS[k];
      for (let d = 0; d < 4; d++) {
        const sp = crateSpot({ kind: k, w: K.w, h: K.h, dir: d });
        const B = crateBox(sp.c, sp.r);
        if (sp.x < 3 || sp.y < 3 || sp.x + B.w > K.w * TS - 3 || sp.y + B.h > K.h * TS - 3) out.push(k + ' d' + d + ' ' + JSON.stringify(sp));
        if (sp.c * sp.r * sp.l < 18) out.push(k + ' too small');
        if (d === 0) spots.add(sp.x + ',' + sp.y);
      }
    }
    // gatherers have a real yard: the base of the pile covers almost none of the drawing (the farm stacks its wheat on the hay bales)
    for (const k of ['claypit', 'lumber', 'quarry', 'mine', 'fishery']) {
      const K = KINDS[k], sp = crateSpot({ kind: k, w: K.w, h: K.h, dir: 0 }), B = crateBox(sp.c, sp.r);
      const mk = () => { const c = document.createElement('canvas'); c.width = K.w * TS; c.height = K.h * TS; return c.getContext('2d'); };
      const ga = mk(), gl = mk(), b = { kind: k, x: 0, y: 0, w: K.w, h: K.h, dir: 0, lvl: 1, state: 'idle', id: 0 };
      drawBuilding0(ga, b, 0, true); drawLot(gl, b, 0, 0, K.w * TS, K.h * TS);
      const top = (B.l - 1) * 3.2 | 0, A = ga.getImageData(sp.x, sp.y + top, B.w, B.h - top).data, L = gl.getImageData(sp.x, sp.y + top, B.w, B.h - top).data;
      let bad = 0; for (let i = 0; i < A.length; i += 4) if (A[i] !== L[i] || A[i + 1] !== L[i + 1] || A[i + 2] !== L[i + 2]) bad++;
      covered.push([k, +(bad / (A.length / 4)).toFixed(2)]);
    }
    return { out, n: spots.size, covered };
  });
  check('every pile fits inside its building lot and holds 18 crates', !r.out.length, r.out.slice(0, 5));
  check('piles are not all on the same spot', r.n >= 5, r.n);
  check('gatherer piles cover at most 15% of the drawing', r.covered.every(c => c[1] <= .15), r.covered);

  // in game: a farm with full stock draws without errors
  await pg.evaluate(() => { const G = H.G; G.newGame('free'); H.openAll(); G.S.money = 1e6; const f = H.gat('farm', 'millbrook'); f.out = 18; const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.translate(-f.x * TS + 40, -f.y * TS + 40); drawBuilding(g, f, 0, false); f.mir = true; drawBuilding(g, f, 0, false); });
  check('no page errors', !errs.length, errs);
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
