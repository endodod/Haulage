const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ' ' + m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  const r = await pg.evaluate(() => {
    const G = window.__game, S = G.S, out = {};
    const T = id => G.townById(id);
    S.money = 1e9; S.chapter = 5;
    const pr = (a, b) => { const p = G.planRoad(T(a).ent, T(b).ent); if (p.reason) return p.reason; const xs = p.tiles.map(i => [i % 150, (i / 150) | 0]); return 'OK ' + p.tiles.length + ' via ' + JSON.stringify(xs.filter((_, k) => k % 15 === 0)); };
    for (const [a, b] of [['millbrook', 'ashford'], ['millbrook', 'woolhaven'], ['millbrook', 'saltmere'], ['millbrook', 'frostholm'], ['woolhaven', 'frostholm'], ['woolhaven', 'kingsport'], ['saltmere', 'vinerest']]) out[a + '-' + b] = pr(a, b);
    // find placement near point
    const near = (k, cx, cy) => { for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) for (let d = 0; d < 4; d++) { const c = G.canPlace(k, cx + dx, cy + dy, d); if (c.ok) return G.placeBuilding(k, cx + dx, cy + dy, d); } return null; };
    S.research = { rail: 1, shipping: 1, cable: 1, aviation: 1 };
    const sv = near('station', 55, 45), se = near('station', 80, 45), su = near('station', 55, 15), sh = near('station', 40, 80), sc = near('station', 40, 90);
    out.st = [sv, se, su, sh, sc].map(b => b && [b.x, b.y]);
    out.rail_v_e = G.planRail(sv, se).reason || 'OK';
    out.rail_v_up = G.planRail(sv, su).reason || 'OK';
    out.rail_v_coast = G.planRail(sv, sc).reason || 'OK'; out.rail_e_coast = G.planRail(se, sc).reason || 'OK'; out.rail_e_king = (()=>{const k=near('station',128,50); return k ? (G.planRail(se,k).reason||'OK') : 'noplace'})();
    // harbours
    const h1 = near('harbour', 40, 75), h2 = near('harbour', 40, 85), h3 = near('harbour', 88, 80);
    out.harb = [h1, h2, h3].map(b => b && [b.x, b.y]);
    if (h1 && h2) { const p = G.planSea(h1, h2); out.sea12 = p.reason || 'OK cost ' + p.cost; }
    if (h1 && h3) { const p = G.planSea(h1, h3); out.sea13 = p.reason || 'OK cost ' + p.cost; }
    const c1 = near('cablecar', 55, 26), c2 = near('cablecar', 55, 16);
    out.cab = [c1, c2].map(b => b && [b.x, b.y]);
    if (c1 && c2) out.cable = G.planCable(c1, c2).reason || 'OK';
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  console.log(errs.join('\n') || 'no errors');
  await br.close();
})();
