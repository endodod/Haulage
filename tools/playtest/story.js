// Point 139: story and the tutorial narrator (story.js).
// Prints PASS/FAIL lines and exits non-zero on any failure. SHOTS=dir saves screenshots.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 760 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.removeItem('lh_narr'); for (const k in TIPS_ST.seen) delete TIPS_ST.seen[k]; TIPS_ST.off = false; window.__game.setSpeed(0); });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const shot = async n => { if (process.env.SHOTS) await pg.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
  const wait = ms => pg.waitForTimeout(ms);

  // every tip has a line in Bess's voice, every chapter a page
  const miss = await pg.evaluate(() => { const m = []; for (const n in CH_TIPS) CH_TIPS[n].forEach((x, i) => { if (!TIP_VOICE['ch' + n + '.' + i]) m.push('ch' + n + '.' + i); }); for (const T of FIRST_TIPS) if (!TIP_VOICE['f.' + T.id]) m.push('f.' + T.id); CHAPTERS.forEach((C, i) => { if (!STORY_OPEN[i + 1]) m.push('page ' + (i + 1)); if (i < CHAPTERS.length - 1 && !STORY_CLOSE[i + 1]) m.push('close ' + (i + 1)); }); return m; });
  check('every tip has a narrator line and every chapter a page', miss.length === 0, miss);

  // the welcome screen opens with Bess's prologue
  await wait(600);
  let r = await pg.evaluate(() => { const m = document.getElementById('modal'); return { narr: !!m.querySelector('.narr svg'), pro: m.textContent.includes('Carters’ Guild'), letter: m.textContent.includes('Mayor Hilda Brook') }; });
  check('welcome screen shows the prologue next to the mayor letter', r.narr && r.pro && r.letter, r);
  await shot('story-welcome');
  await pg.evaluate(() => closeModal()); await wait(1300);

  // tip cards are spoken by Old Bess
  r = await pg.evaluate(() => { const c = document.getElementById('tipcard'); return { shown: !c.classList.contains('hidden'), face: !!c.querySelector('.ti svg'), k: c.querySelector('.tk').textContent, v: (c.querySelector('.tv') || {}).textContent || '' }; });
  check('tip card has her portrait, name and a line in her voice', r.shown && r.face && r.k.startsWith('Old Bess · Chapter 1') && r.v.includes('land'), r);
  await shot('story-tip');

  // chapter 2: a note on chapter 1, then page two
  await pg.evaluate(() => { const G = window.__game; G.S.chapter = 1; G.completeChapter(); });
  await wait(300);
  r = await pg.evaluate(() => { const m = document.getElementById('modal'); const t = (m.querySelector('.narr') || {}).textContent || ''; return { close: t.includes(STORY_CLOSE[1].slice(0, 20)), open: t.includes(STORY_OPEN[2].slice(0, 20)), sign: t.includes('page 2') }; });
  check('chapter screen has the note on chapter 1 and page two', r.close && r.open && r.sign, r);
  await shot('story-chapter');
  await pg.evaluate(() => closeModal()); await wait(300);

  // wiki: the Guild Book shows pages so far, later ones locked
  r = await pg.evaluate(() => { const h = WBYID.story.body(); return { cat: WCATS.includes('Story'), p2: h.includes(STORY_OPEN[2].slice(0, 20)), p3: h.includes(STORY_OPEN[3].slice(0, 20)), locked: h.includes('Not written yet') }; });
  check('wiki Guild Book shows pages 1–2 and keeps page 3 locked', r.cat && r.p2 && !r.p3 && r.locked, r);
  await pg.evaluate(() => openWiki('story')); await wait(300); await shot('story-wiki');
  await pg.evaluate(() => closeModal()); await wait(200);

  // the narrator can be turned off from the menu
  await pg.click('#btnMenu'); await pg.click('#mNarr'); await wait(1300);
  r = await pg.evaluate(() => { const c = document.getElementById('tipcard'); return { label: document.getElementById('mNarr').textContent, stored: localStorage.getItem('lh_narr'), face: !!c.querySelector('.ti svg'), icon: (c.querySelector('.ti') || {}).textContent, tv: !!c.querySelector('.tv'), box: storyChapterHTML(3) }; });
  check('Narrator off: plain 💡 tips, no story boxes', r.label === 'Narrator: off' && r.stored === 'off' && !r.face && r.icon === '💡' && !r.tv && r.box === '', r);
  await pg.evaluate(() => narrSet(true));

  // victory and game over carry her last words
  r = await pg.evaluate(() => { HOOK.victory(); const v = document.getElementById('modal').textContent.includes('Pip, sit'); closeModal(); return { v, over: storyOverHTML().includes('duck pond') }; });
  check('victory screen has the epilogue, game over a kind word', r.v && r.over, r);

  check('no page errors', errs.length === 0, errs.slice(0, 5));
  await br.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
