// Point 68: searchable in-game wiki (wiki.js).
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); closeModal(); });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const wait = ms => pg.waitForTimeout(ms);
  const st = () => pg.evaluate(() => ({ kind: document.getElementById('modal').dataset.kind, hidden: document.getElementById('modal').classList.contains('hidden'), cur: WK.cur, title: (document.querySelector('.wart h3') || {}).textContent }));

  // every article renders, with no undefined / NaN, and every link points at a real article
  const all = await pg.evaluate(() => {
    const bad = [], dead = [];
    for (const a of WIKI) {
      let h = ''; try { h = a.body(); } catch (e) { bad.push(a.id + ' threw ' + e.message); continue; }
      const t = h.replace(/<[^>]+>/g, ' ');
      if (/\bundefined\b|\bNaN\b|\[object/.test(t)) bad.push(a.id);
      for (const m of h.matchAll(/data-wiki="([^"]+)"/g)) if (!WBYID[m[1]]) dead.push(a.id + '→' + m[1]);
    }
    return { n: WIKI.length, bad, dead };
  });
  check('every article renders cleanly', all.bad.length === 0, all.bad);
  check('no dead links between articles', all.dead.length === 0, all.dead);
  // coverage: a page for every good, building, research topic and chapter, and the mechanics point 68 lists
  const cov = await pg.evaluate(() => {
    const miss = [];
    for (const g in GOODS) if (!WBYID['g.' + g]) miss.push('g.' + g);
    for (const k in KINDS) if (!WBYID['b.' + k]) miss.push('b.' + k);
    for (const r of RESEARCH) if (!WBYID['r.' + r.id]) miss.push('r.' + r.id);
    CHAPTERS.forEach((C, i) => { if (!WBYID['ch.' + (i + 1)]) miss.push('ch.' + (i + 1)); });
    for (const id of ['trucks', 'lines', 'l.rail', 'l.river', 'l.sea', 'l.cable', 'l.airship', 'l.air', 'belts', 'pipelines', 'multistop', 'fuel', 'breakdowns', 'tolls', 'congestion', 'lanes', 'junctions', 'signals', 'oneway', 'streets', 'hubs', 'fleet', 'workshops', 'towns', 'saturation', 'happiness', 'pollution', 'workers', 'villages', 'landmarks', 'seasons', 'daynight', 'hazards', 'survey', 'rival', 'contracts', 'relief', 'money', 'loans', 'upkeep', 'hardships', 'fashions', 'wear', 'bandits', 'heavy', 'specialties', 'exhibition', 'lighthouses', 'research', 'chapters', 'difficulty', 'spoiling', 'coldtowns', 'decline', 'mailwaste', 'sickness', 'market'])
      if (!WBYID[id]) miss.push(id);
    return miss;
  });
  check('a page for every good, building, research, chapter and listed mechanic', cov.length === 0, cov);
  // numbers come from the code: change a constant and the article follows
  const live = await pg.evaluate(() => { const was = KINDS.depot.cost; KINDS.depot.cost = 4321; const h = WBYID['b.depot'].body(); KINDS.depot.cost = was; return h.includes('$4,321'); });
  check('articles read live numbers from the game data', live);

  // H opens it, the search box has focus
  await pg.mouse.click(640, 420); await pg.keyboard.press('h'); await wait(300);
  let s = await st();
  check('H opens the wiki', !s.hidden && s.kind === 'wiki', s);
  check('search box is focused', await pg.evaluate(() => document.activeElement && document.activeElement.id === 'wikiQ'));
  // typing in the search doesn't trigger game hotkeys (q = road mode)
  await pg.keyboard.type('quarry'); await wait(150);
  check('typing in search leaves hotkeys alone', await pg.evaluate(() => UIS.mode === 'select'));
  let res = await pg.evaluate(() => [...document.querySelectorAll('.wnav .wn b')].map(x => x.textContent));
  check('search by building name', res[0] === 'Sand Quarry' || res[0] === 'Stone Quarry', res.slice(0, 4));
  await pg.fill('#wikiQ', 'cheese'); await wait(150);
  res = await pg.evaluate(() => [...document.querySelectorAll('.wnav .wn b')].map(x => x.textContent));
  check('search by good name, good first', res[0] === 'Cheese' && res.includes('Creamery'), res.slice(0, 5));
  await pg.fill('#wikiQ', 'potholes'); await wait(150);
  res = await pg.evaluate(() => [...document.querySelectorAll('.wnav .wn b')].map(x => x.textContent));
  check('search matches article text', res.includes('Road wear and road crews'), res);
  await pg.fill('#wikiQ', 'zzqx'); await wait(150);
  check('no results says so', await pg.evaluate(() => !!document.querySelector('.wnav .wnone')));
  await pg.fill('#wikiQ', 'bandit'); await wait(150); await pg.keyboard.press('Enter'); await wait(150);
  s = await st();
  check('Enter opens the top result', s.cur === 'bandits', s);
  // links between pages and back
  await pg.click('.wart a.wl[data-wiki="b.watch"]'); await wait(150);
  s = await st();
  check('a link opens the linked page', s.cur === 'b.watch' && s.title === 'Watch Post', s);
  await pg.click('[data-wact="back"]'); await wait(150);
  s = await st();
  check('Back returns to the previous page', s.cur === 'bandits', s);
  // Escape clears the search first, then closes
  await pg.focus('#wikiQ'); await pg.keyboard.press('Escape'); await wait(100);
  check('Escape clears the search', await pg.evaluate(() => document.getElementById('wikiQ').value === '' && !document.getElementById('modal').classList.contains('hidden')));
  await pg.keyboard.press('Escape'); await wait(150);
  s = await st();
  check('Escape again closes the wiki', s.hidden, s);
  // H toggles: second press closes
  await pg.keyboard.press('h'); await wait(200); await pg.mouse.click(900, 400); await wait(50); // click into the article so the search isn't focused
  await pg.keyboard.press('h'); await wait(200);
  s = await st();
  check('H closes the wiki again', s.hidden, s);

  // building page: Build button enters build mode for a buildable kind
  await pg.evaluate(() => openWiki('b.farm')); await wait(200);
  await pg.click('[data-wact="build"]'); await wait(150);
  check('Build one starts placing that building', await pg.evaluate(() => UIS.mode === 'build' && UIS.kind === 'farm' && document.getElementById('modal').classList.contains('hidden')));
  await pg.evaluate(() => setMode('select'));
  // research page opens the research tree
  await pg.evaluate(() => openWiki('r.rail')); await wait(200);
  await pg.click('[data-wact="research"]'); await wait(200);
  check('research page opens the research tree', await pg.evaluate(() => document.getElementById('modal').dataset.kind === 'research'));
  await pg.evaluate(() => closeModal());

  // menu button
  await pg.click('#btnMenu'); await pg.click('#mHelp'); await wait(200);
  s = await st();
  check('Menu → Wiki opens it', !s.hidden && s.kind === 'wiki', s);
  await pg.evaluate(() => closeModal());

  // tips link to their article
  await pg.evaluate(() => { TIPS_ST.off = false; for (const k in TIPS_ST.seen) delete TIPS_ST.seen[k]; tipChap = 0; tipAcc = 0; });
  await wait(1500);
  const tip = await pg.evaluate(() => { const c = document.getElementById('tipcard'); const m = c.querySelector('[data-wiki]'); return { shown: !c.classList.contains('hidden'), to: m && m.dataset.wiki }; });
  check('tip card has a Read more link to its article', tip.shown && tip.to === 'gather', tip);
  await pg.click('#tipcard [data-wiki]'); await wait(200);
  s = await st();
  check('Read more opens that article', !s.hidden && s.cur === 'gather', s);
  const tipMap = await pg.evaluate(() => { const miss = []; for (const n in CH_TIPS) CH_TIPS[n].forEach((x, i) => { if (!tipWiki('ch' + n + '.' + i)) miss.push('ch' + n + '.' + i); }); for (const T of FIRST_TIPS) if (!tipWiki('f.' + T.id)) miss.push('f.' + T.id); return miss; });
  check('every chapter tip and first-time tip links to an article', tipMap.length === 0, tipMap);
  await pg.evaluate(() => closeModal());
  // chapter pages show the chapter guide; welcome links to the wiki
  const ch = await pg.evaluate(() => WBYID['ch.5'].body().includes(CH_TIPS[5][1][0]));
  check('chapter pages list the chapter guide', ch);
  await pg.evaluate(() => openWelcome()); await wait(200);
  await pg.click('.welcome [data-wiki="start"]'); await wait(200);
  s = await st();
  check('welcome screen opens the wiki', !s.hidden && s.cur === 'start', s);
  await pg.evaluate(() => closeModal());
  // small screen still fits
  await pg.setViewportSize({ width: 1280, height: 600 }); await pg.evaluate(() => openWiki('lines')); await wait(300);
  const fit = await pg.evaluate(() => { const r = document.querySelector('.wiki').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
  check('fits on a 600 px tall screen', fit);

  check('no page errors', errs.length === 0, errs);
  await br.close();
  process.exit(fails ? 1 : 0);
})();
