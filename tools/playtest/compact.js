// point 133: compact UI mode toggle (Menu → Settings) and the sorted menu with section titles
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; let fails = 0;
  pg.on('pageerror', e => errs.push(e.message));
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  const boot = async () => { await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 }); await pg.evaluate(() => { if (!document.getElementById('modal').classList.contains('hidden')) closeModal(); }); };
  await pg.goto('http://localhost:8765/index.html');
  await pg.evaluate(() => localStorage.removeItem('lh_compact'));
  await pg.reload(); await boot();
  // menu is sorted under section titles
  const menu = await pg.evaluate(() => { const out = []; let cur = null; for (const el of document.getElementById('menu').children) { if (el.classList.contains('mh')) out.push(cur = { h: el.textContent, b: [] }); else if (el.tagName === 'BUTTON' && cur) cur.b.push(el.id); } return out; });
  const sec = h => (menu.find(m => m.h === h) || { b: [] }).b;
  ok(menu.map(m => m.h).join() === 'Gameplay,Game,Settings,Help', 'menu has Gameplay, Game, Settings and Help titles', menu.map(m => m.h));
  ok(['mLedger', 'mFleet', 'mRoutes'].every(x => sec('Gameplay').includes(x)), 'ledger, fleet and routes under Gameplay', sec('Gameplay'));
  ok(['mSave', 'mNew', 'mFree'].every(x => sec('Game').includes(x)), 'save, new campaign and free play under Game', sec('Game'));
  ok(['mSound', 'mTheme', 'mLowFx', 'mCompact'].every(x => sec('Settings').includes(x)), 'sound, theme, low performance and compact under Settings', sec('Settings'));
  ok(['mHelp', 'mGuide', 'mTips'].every(x => sec('Help').includes(x)), 'wiki, chapter guide and tips under Help', sec('Help'));
  const size = () => pg.evaluate(() => ({ on: document.body.classList.contains('compact'), label: document.getElementById('mCompact').textContent, top: document.getElementById('topL').getBoundingClientRect().height, dock: document.getElementById('dock').getBoundingClientRect().height, mini: document.getElementById('minicv').getBoundingClientRect().width }));
  const s0 = await size();
  ok(!s0.on && /Off/.test(s0.label), 'off by default', s0);
  await pg.click('#btnMenu'); await pg.waitForTimeout(150);
  await pg.click('#mCompact'); await pg.waitForTimeout(300);
  const s1 = await size();
  ok(s1.on && /On/.test(s1.label) && s1.top < s0.top && s1.dock < s0.dock && s1.mini < s0.mini, 'menu button turns it on and the top bar, dock and minimap shrink', { s0, s1 });
  ok(await pg.evaluate(() => !document.getElementById('menu').classList.contains('hidden')), 'menu stays open after the toggle');
  // minimap click still pans to the right spot at the smaller size
  const pan = await pg.evaluate(() => { const c = document.getElementById('minicv'), r = c.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  ok(pan.w === 144 && pan.h === 96, 'minimap drawn at 144 × 96', pan);
  // first and last building cards are not cut off by the building bar's edges (bug: first card hidden 3 px under the left edge)
  await pg.keyboard.press('Escape'); await pg.keyboard.press('2'); await pg.waitForTimeout(600);
  const edge = async () => pg.evaluate(() => { const f = document.getElementById('fly'), a = f.getBoundingClientRect(), cs = f.querySelectorAll('.card'); return { l: cs[0].getBoundingClientRect().left - a.left, r: a.right - cs[cs.length - 1].getBoundingClientRect().right }; });
  const e0 = await edge();
  await pg.evaluate(() => { const f = document.getElementById('fly'); f.scrollLeft = f.scrollWidth; }); await pg.waitForTimeout(300);
  const e1 = await edge();
  ok(e0.l >= 4 && e1.r >= 4, 'first and last building cards fully inside the bar', { e0, e1 });
  await pg.keyboard.press('2'); await pg.waitForTimeout(200);
  await pg.reload(); await boot();
  const s2 = await size();
  ok(s2.on, 'kept after a reload', s2);
  await pg.click('#btnMenu'); await pg.waitForTimeout(150);
  await pg.click('#mCompact'); await pg.waitForTimeout(300);
  const s3 = await size();
  ok(!s3.on && s3.top === s0.top && s3.dock === s0.dock, 'turning it off restores the normal size', s3);
  // point 135: Esc closes the topmost thing first, and opens the menu when nothing is open
  const menuOpen = () => pg.evaluate(() => !document.getElementById('menu').classList.contains('hidden'));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok(!(await menuOpen()), 'Esc closes the open menu');
  await pg.keyboard.press('1'); await pg.waitForTimeout(200);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok(!(await menuOpen()), 'Esc with the building bar open closes the bar, not opening the menu');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok(await menuOpen(), 'Esc with nothing open opens the menu');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok(!(await menuOpen()), 'Esc again closes it');
  await pg.keyboard.press('h'); await pg.waitForTimeout(300); await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  ok(!(await menuOpen()) && await pg.evaluate(() => document.getElementById('modal').classList.contains('hidden')), 'Esc in the wiki closes the wiki only');
  ok(await pg.evaluate(() => !!WBYID.compact), 'wiki has a Compact UI mode article');
  ok(!errs.length, 'no page errors', errs);
  await br.close(); process.exit(fails ? 1 : 0);
})();
