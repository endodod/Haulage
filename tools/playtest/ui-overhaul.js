// Point 76: narrower building bar, research screen navigation. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const errs = [];
  for (const [w, hh] of [[1853, 1000], [1280, 720]]) {
    const pg = await (await br.newContext({ viewport: { width: w, height: hh } })).newPage();
    pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
    await pg.goto('http://localhost:8765/index.html');
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
    await pg.evaluate(() => localStorage.clear());
    await pg.click('[data-act="close"]');
    const ev = (f, a) => pg.evaluate(f, a);
    await pg.keyboard.press('1'); await pg.waitForTimeout(300);
    const fly = await ev(() => { const r = document.getElementById('fly').getBoundingClientRect(); return { w: Math.round(r.width), l: Math.round(r.left), vw: innerWidth, sc: document.getElementById('fly').scrollWidth }; });
    ok(fly.w <= 870 && fly.w < fly.vw - 100, `building bar no longer spans the screen at ${w}px`, fly);
    if (w === 1853) await pg.screenshot({ path: 'v_buildbar.png' });
    await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape');
    await ev(() => { H.G.enterFreePlay(false); H.G.S.money = 1e6; });
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('u'); await pg.waitForTimeout(500);
    const nav = await ev(() => ({ k: document.getElementById('modal').dataset.kind, pad: document.querySelectorAll('[data-rpan]').length, chs: document.querySelectorAll('.rnav [data-rjump]').length }));
    ok(nav.k === 'research' && nav.pad === 4 && nav.chs >= 5, 'research screen has a direction pad and chapter jumps', nav);
    const pos = () => ev(() => { const t = document.querySelector('#modal .rtree'); return [Math.round(t.scrollLeft), Math.round(t.scrollTop), t.scrollWidth > t.clientWidth, t.scrollHeight > t.clientHeight]; });
    await ev(() => { const t = document.querySelector('#modal .rtree'); t.scrollLeft = 0; t.scrollTop = 0; });
    const cam0 = await ev(() => [H.G.cam.x, H.G.cam.y]);
    await pg.click('[data-rpan="r"]'); await pg.waitForTimeout(600);
    let p = await pos(); ok(p[0] > 100, '▶ moves one chapter right', p);
    await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(600);
    p = await pos(); ok(p[0] < 20, '← key moves back left', p);
    if (p[3]) { await pg.keyboard.press('s'); await pg.waitForTimeout(600); p = await pos(); ok(p[1] > 50, 'S key scrolls down', p); await pg.click('[data-rpan="u"]'); await pg.waitForTimeout(600); p = await pos(); ok(p[1] < 10, '▲ scrolls back up', p); }
    else ok(true, 'tree fits vertically at this size, nothing to scroll');
    const cam1 = await ev(() => [H.G.cam.x, H.G.cam.y]);
    ok(cam0[0] === cam1[0] && cam0[1] === cam1[1], 'the map does not pan behind the research screen', [cam0, cam1]);
    await pg.click('.rnav [data-rjump="8"]'); await pg.waitForTimeout(700);
    p = await pos(); ok(p[0] > 400, 'chapter button jumps to its column', p);
    // drag
    const tb = await ev(() => { const r = document.querySelector('#modal .rtree').getBoundingClientRect(); return [r.left + 13, r.top + r.height - 8]; });
    await pg.mouse.move(tb[0] + 300, tb[1]); await pg.mouse.down(); await pg.mouse.move(tb[0] + 500, tb[1], { steps: 5 }); await pg.mouse.up(); await pg.waitForTimeout(100);
    const p2 = await pos(); ok(p2[0] < p[0] - 100, 'dragging pans the tree', [p[0], p2[0]]);
    await ev(() => { H.G.S.money = 1e6; H.G.S.research = {}; }); await pg.waitForTimeout(1200);
    await ev(() => { const t = document.querySelector('#modal .rtree'); t.scrollLeft = t.scrollWidth; });
    await pg.click('[data-rjump="ready"]'); await pg.waitForTimeout(1500);
    const rd = await ev(() => { const t = document.querySelector('#modal .rtree'), c = t.querySelector('.rc.flash'); if (!c) return null; const a = c.getBoundingClientRect(), b = t.getBoundingClientRect(); return { vis: a.left >= b.left - 2 && a.right <= b.right + 2 }; });
    ok(rd && rd.vis, '"Ready now" scrolls to a research you can buy and highlights it', rd);
    if (w === 1280) await pg.screenshot({ path: 'v_research_nav.png' });
    await pg.keyboard.press('Escape');
  }
  ok(!errs.length, 'no page errors', errs);
  await br.close();
  if (fails) { console.log(fails + ' failed'); process.exit(1); }
  console.log('all passed');
})();
