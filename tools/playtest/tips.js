// Point 64: chapter tutorial and first-time tips (tips.js).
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
  await pg.evaluate(() => { localStorage.clear(); for (const k in TIPS_ST.seen) delete TIPS_ST.seen[k]; TIPS_ST.off = false; window.__game.setSpeed(0); });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const card = () => pg.evaluate(() => { const c = document.getElementById('tipcard'); return { shown: !c.classList.contains('hidden'), t: (c.querySelector('.tt') || {}).textContent || '', k: ((c.querySelector('.tk') || {}).textContent || '') + ' ' + ((c.querySelector('.tdots span') || {}).textContent || '') }; });
  const wait = ms => pg.waitForTimeout(ms);
  const T0 = await pg.evaluate(() => [1, 2].map(n => CH_TIPS[n][0][0]));

  // welcome modal is open on a new game: no card behind it
  await wait(1300);
  let c = await card();
  check('no tip card while the welcome screen is open', !c.shown, c);
  await pg.evaluate(() => closeModal());
  await wait(1300);
  c = await card();
  check('chapter 1 tips start after the welcome screen closes', c.shown && /Chapter 1/.test(c.k) && c.t === T0[0], c);
  // step through chapter 1
  const n1 = await pg.evaluate(() => CH_TIPS[1].length);
  for (let i = 1; i < n1; i++) { await pg.click('#tipcard [data-tip="next"]'); await wait(50); }
  c = await card();
  check('Next steps through every chapter 1 tip', c.shown && c.k.includes(`${n1} / ${n1}`), c);
  await pg.click('#tipcard [data-tip="next"]'); await wait(1300);
  const seen = await pg.evaluate(() => JSON.parse(localStorage.getItem('lh_tips')).seen);
  check('seen chapter tips are stored in localStorage', Object.keys(seen).filter(k => k.startsWith('ch1.')).length === n1, Object.keys(seen));

  // a first-time tip fires when its system first matters
  await pg.evaluate(() => { const S = window.__game.S; S.stats.breakdowns = 1; });
  await wait(2500);
  c = await card();
  let guard = 0;
  while (c.shown && c.t !== 'Breakdowns' && guard++ < 10) { await pg.click('#tipcard [data-tip="next"]'); await wait(1200); c = await card(); }
  check('first breakdown shows the Breakdowns tip', c.shown && c.t === 'Breakdowns', c);
  await pg.click('#tipcard [data-tip="next"]'); await wait(1300);

  // next chapter: its own tips, with skip
  await pg.evaluate(() => { const G = window.__game; G.S.chapter = 1; G.completeChapter(); });
  await wait(1300);
  c = await card();
  check('no tip card over the chapter screen', !c.shown, c);
  await pg.evaluate(() => closeModal()); await wait(1300);
  c = await card();
  check('chapter 2 tips start with the chapter', c.shown && /Chapter 2/.test(c.k) && c.t === T0[1], c);
  await pg.click('#tipcard [data-tip="skip"]'); await wait(200);
  const s2 = await pg.evaluate(() => CH_TIPS[2].every((x, i) => TIPS_ST.seen[`ch2.${i}`]));
  check('Skip marks the rest of the chapter seen', s2, s2);

  // replay from the menu, then turn off
  await pg.click('#btnMenu'); await pg.click('#mGuide'); await wait(300);
  c = await card();
  check('Chapter guide replays this chapter', c.shown && /Chapter 2 .* 1 \//.test(c.k), c);
  await pg.click('#tipcard [data-tip="off"]'); await wait(1300);
  c = await card();
  const lbl = await pg.evaluate(() => document.getElementById('mTips').textContent);
  check('Tips off hides the card and updates the menu', !c.shown && lbl === 'Tips: off', { c, lbl });

  const g = await pg.evaluate(() => { const el = document.getElementById('goal'); const a = { coll: el.classList.contains('collapsed'), n: el.querySelectorAll('.gi').length, more: (el.querySelector('.gmore') || {}).textContent }; el.click(); renderGoal(); const b = { n: el.querySelectorAll('.gi').length, ls: localStorage.getItem('lh_goalOpen') }; el.click(); renderGoal(); return { a, b }; });
  check('goals card starts folded to the next goal and expands on click', g.a.coll && g.a.n === 1 && /Show all/.test(g.a.more) && g.b.n > 1 && g.b.ls === '1', g);
  const tc = await pg.evaluate(() => { TIPS_ST.off = false; tipsQueueChapter(true); tipAcc = 0; tipsTick(0); const c = document.getElementById('tipcard'), r = c.getBoundingClientRect(), m = document.getElementById('mini').getBoundingClientRect(); const btn = [...c.querySelectorAll('button')].map(b => b.getBoundingClientRect().height); return { bottom: r.bottom, miniTop: m.top, left: r.left, maxBtn: Math.max(...btn) }; });
  check('tip card sits above the minimap, inside the screen, buttons on one line', tc.bottom <= tc.miniTop && tc.left >= 0 && tc.maxBtn <= 36, tc);
  // point 92: contracts top right, building panel pushed below them, tip card clear of both
  const lay = await pg.evaluate(async () => {
    const G = window.__game, S = G.S; S.offers.push({ id: S.nextId++, town: 'millbrook', g: 'bread', n: 10, days: 5, reward: 300, exp: S.t + DAY, rivalAt: 0 }); renderContracts();
    const t = G.S.bld.find(b => b.kind === 'town'); select(t.id); renderInspector(true);
    await new Promise(r => setTimeout(r, 1300));
    const R = id => document.getElementById(id).getBoundingClientRect();
    const c = R('contracts'), i = R('insp'), tc = R('tipcard');
    return { offers: G.S.offers.length, cRight: innerWidth - c.right, cTop: c.top, cBot: c.bottom, iTop: i.top, tcRight: tc.right, cLeft: c.left };
  });
  check('contracts sit top right with the building panel below them', lay.offers > 0 && lay.cRight < 30 && lay.cTop < 200 && lay.iTop >= lay.cBot && lay.tcRight < lay.cLeft, lay);
  await pg.evaluate(() => { TIPS_ST.off = true; });
  check('tipsOn() is false when off', await pg.evaluate(() => !tipsOn()));
  check('no page errors', errs.length === 0, errs.slice(0, 3));
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
