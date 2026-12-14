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
  const log = await pg.evaluate(() => {
    const { G, gat, nearT, road, run, T, st } = H, S = G.S, L = [];
    const mb = T('millbrook');
    const f1 = gat('farm', 'millbrook'), bk = nearT('bakery', 'millbrook', 4, -3), dp = nearT('depot', 'millbrook', 2, 4);
    L.push(['placed', !!f1, !!bk, !!dp, S.money]);
    L.push(['roads', road(f1, mb), road(bk, mb), road(dp, mb), S.money]);
    let stage = 0;
    for (let d = 0; d < 40; d++) {
      run(60);
      // build up as money allows (a reasonable player)
      if (stage === 0 && S.money > 900) { const f2 = gat('farm', 'millbrook'); L.push(['farm2', road(f2, mb)]); stage++; }
      else if (stage === 1 && S.money > 900) { const c = gat('claypit', 'millbrook'), k = nearT('kiln', 'millbrook', -4, -5); L.push(['clay', road(c, mb), road(k, mb)]); stage++; }
      else if (stage === 2 && S.money > 900) { const l = gat('lumber', 'millbrook'), s = nearT('sawmill', 'millbrook', 6, -5); L.push(['wood', road(l, mb), road(s, mb)]); stage++; }
      else if (stage === 3 && S.money > 700) { const a = T('ashford'); L.push(['ash', road(a, mb)]); stage++; }
      else if (stage === 4 && S.money > 600) { G.upgradeBuilding(dp); stage++; }
      else if (stage === 5 && S.money > 900) { const l2 = gat('lumber', 'ashford'); L.push(['wood2', road(l2, T('ashford'))]); stage++; }
      else if (stage === 6 && S.money > 1500) { G.doResearch('paving'); stage++; }
      else if (stage === 7 && S.money > 1000) { const f3 = gat('farm', 'millbrook'); L.push(['farm3', road(f3, mb)]); const b2 = nearT('bakery', 'millbrook', 6, 6); L.push(['bk2', road(b2, mb)]); stage++; }
      else if (stage === 8 && S.money > 800) { G.upgradeBuilding(f1); stage++; }
      // accept offers
      if (window.ACCEPT) for (const o of S.offers.slice()) G.acceptOffer(o.id);
      L.push(st()); if (d % 5 == 4) L.push(S.log.slice(0,4).map(l => l.n + " " + l.why));
      if (S.chapter > 1 || S.over) break;
    }
    return L;
  });
  for (const l of log) console.log(JSON.stringify(l));
  console.log(errs.join('\n') || 'no errors');
  await br.close();
})();
