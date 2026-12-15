const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.click('[data-act="close"]');
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  const ev = (f, a) => pg.evaluate(f, a);
  // 1. complete chapter 1 & 2 to see chapter modal
  await ev(() => { const G = H.G; G.setSpeed(0); G.S.money = 99999; G.completeChapter(); });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: 'v_chapter2.png' });
  console.log('modal kind', await ev(() => document.getElementById('modal').dataset.kind));
  await pg.click('[data-act="close"]');
  for (let k = 0; k < 2; k++) { await ev(() => { H.G.completeChapter(); }); await pg.click('[data-act="close"]'); }
  console.log('chapter', await ev(() => H.G.S.chapter));
  // 2. harbours via UI: place with API, link via clicks
  const pos = await ev(() => {
    const { G, nearIn, T } = H; G.S.research.shipping = 1;
    const a = nearIn('harbour', 80, 108, 1, 20), b = nearIn('harbour', 76, 124, 4, 20);
    G.cam.x = (a.x + b.x) / 2 * 32; G.cam.y = (a.y + b.y) / 2 * 32 - 160; G.cam.z = G.cam.tz = .55; // a bit lower on screen, clear of the goals card
    return [a.id, b.id, a.x, a.y, b.x, b.y];
  });
  await pg.waitForTimeout(200);
  const scr = async (tx, ty) => ev(([tx, ty]) => { const G = H.G; return [(tx * 32 - G.cam.x) * G.cam.z + innerWidth / 2, (ty * 32 - G.cam.y) * G.cam.z + innerHeight / 2]; }, [tx, ty]);
  let [sx, sy] = await scr(pos[2] + 1, pos[3] + 1);
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(300);
  await pg.click('#insp [data-act="link"]'); await pg.waitForTimeout(200);
  [sx, sy] = await scr(pos[4] + 1, pos[5] + 1);
  await pg.mouse.move(sx, sy); await pg.waitForTimeout(250);
  await pg.screenshot({ path: 'v_linkplan.png' });
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(300);
  console.log('links', await ev(() => H.G.S.links.map(l => l.type + ':' + l.a + '-' + l.b).join(',')));
  await pg.screenshot({ path: 'v_linked.png' });
  // 3. warehouse inspector modes
  const wp = await ev(() => { const { G, nearT, road, T } = H; const w = nearT('warehouse', 'millbrook', -5, 6); road(w, T('millbrook')); G.S.stats.made.bread = 5; G.S.stats.made.fish = 3; G.cam.x = (w.x + 1) * 32; G.cam.y = (w.y + 1) * 32; G.cam.z = G.cam.tz = 1; return [w.x, w.y, w.id]; });
  await pg.waitForTimeout(200);
  [sx, sy] = await scr(wp[0] + 1, wp[1] + 1);
  await pg.mouse.click(sx, sy); await pg.waitForTimeout(300);
  await pg.click('#insp [data-act="mode"][data-g="fish"][data-m="0"]');
  await pg.click('#insp [data-act="mode"][data-g="bread"][data-m="2"]');
  await pg.click('#insp [data-act="prio"][data-p="1"]');
  await pg.waitForTimeout(300);
  console.log('wh mode', await ev(id => JSON.stringify(H.G.BY.get(id).mode) + ' prio ' + H.G.BY.get(id).prio, wp[2]));
  await pg.screenshot({ path: 'v_wh.png' });
  // 4. contract offer accept via UI
  await ev(() => { const S = H.G.S; const mb = H.T('millbrook'); mb.served = 1; S.stats.made.bread = 9; S.offers.length = 0; S.contracts.length = 0; H.G.makeOffer(); });
  await pg.waitForTimeout(400);
  await pg.click('#contracts [data-acc]'); await pg.waitForTimeout(300);
  console.log('contracts', await ev(() => JSON.stringify(H.G.S.contracts)));
  // 5. game over → retry chapter
  await ev(() => { H.G.setSpeed(1); H.G.repChange(-200, 'Test disaster'); });
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: 'v_over.png' });
  console.log('over modal', await ev(() => document.getElementById('modal').dataset.kind), 'S.over', await ev(() => H.G.S.over));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  console.log('still over after Esc', await ev(() => document.getElementById('modal').dataset.kind));
  await pg.click('[data-act="retry"]'); await pg.waitForTimeout(400);
  console.log('after retry', await ev(() => JSON.stringify({ ch: H.G.S.chapter, rep: H.G.S.rep, over: H.G.S.over, links: H.G.S.links.length, speed: H.G.SPEED })));
  // 6. victory
  await ev(() => { const G = H.G; G.S.chapter = G.CHAPTERS.length; G.completeChapter(); });
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: 'v_victory.png' });
  console.log('victory', await ev(() => document.getElementById('modal').dataset.kind + ' won=' + H.G.S.won));
  await pg.click('#modal [data-act="close"]');
  // 7. reload persists
  await pg.reload();
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  console.log('reloaded', await pg.evaluate(() => JSON.stringify({ ch: window.__game.S.chapter, won: window.__game.S.won, modal: document.getElementById('modal').dataset.kind })));
  // research modal
  await pg.keyboard.press('u'); await pg.waitForTimeout(300);
  await pg.screenshot({ path: 'v_research.png' });
  console.log(errs.join('\n') || 'no errors');
  await br.close();
})();
