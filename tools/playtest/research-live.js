// Bug fix: the research screen rebuilt itself (replaying its pop-in) on every delivery, because money changed.
// Now money-only changes patch the open screen in place. Prints PASS/FAIL lines.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x !== undefined ? ' · ' + JSON.stringify(x) : '')); if (!c) fails++; };
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);
  await ev(() => { H.G.S.money = 100; });
  await pg.keyboard.press('u'); await pg.waitForTimeout(600);
  await ev(() => { window.__sheet = document.querySelector('#modal .rsheet'); const t = document.querySelector('#modal .rtree'); t.scrollLeft = 37; window.__anim = 0; document.getElementById('modal').addEventListener('animationstart', () => window.__anim++); });
  const st0 = await ev(() => ({ money: document.querySelector('.rmoney').textContent, poor: document.querySelectorAll('.rc.poor').length, ready: document.querySelectorAll('.rc.ready').length, go: document.querySelector('[data-rjump="ready"]').textContent }));
  ok(st0.poor > 0 && st0.ready === 0 && /Nothing/.test(st0.go), 'with $100 topics show as too expensive', st0);
  // simulate a string of deliveries: money goes up in steps while the game runs
  for (let i = 1; i <= 8; i++) { await ev(k => { H.G.S.money = 100 + k * 37; }, i); await pg.waitForTimeout(250); }
  const st1 = await ev(() => ({ same: document.querySelector('#modal .rsheet') === window.__sheet, anim: window.__anim, money: document.querySelector('.rmoney').textContent, sx: document.querySelector('#modal .rtree').scrollLeft }));
  ok(st1.same, 'the research sheet is not rebuilt when money changes', st1);
  ok(st1.anim === 0, 'no animation replays while money changes', st1);
  ok(st1.money === await ev(() => H.G.fmt ? H.G.fmt(H.G.S.money) : document.querySelector('.rmoney').textContent), 'money shown on the screen follows the balance', st1);
  ok(st1.sx === 37, 'scroll position untouched', st1);
  await ev(() => { H.G.S.money = 1e6; }); await pg.waitForTimeout(400);
  const st2 = await ev(() => ({ same: document.querySelector('#modal .rsheet') === window.__sheet, ready: document.querySelectorAll('.rc.ready [data-r]').length, poor: document.querySelectorAll('.rc.poor').length, go: document.querySelector('[data-rjump="ready"]').textContent, dis: document.querySelector('[data-rjump="ready"]').disabled }));
  ok(st2.same && st2.ready > 0 && st2.poor === 0 && /Ready now/.test(st2.go) && !st2.dis, 'getting rich turns cards ready in place, with Research buttons', st2);
  const id = await ev(() => document.querySelector('.rc.ready [data-r]').dataset.r);
  await pg.click(`.rc.ready [data-r="${id}"]`); await pg.waitForTimeout(400);
  const st3 = await ev(i => ({ done: !!H.G.S.research[i], card: document.querySelector(`.rc[data-rid="${i}"]`).className }), id);
  ok(st3.done && /done/.test(st3.card), 'clicking Research still buys it and shows it done', st3);
  await ev(() => { H.G.S.money = 5; }); await pg.waitForTimeout(400);
  const st4 = await ev(() => ({ ready: document.querySelectorAll('.rc.ready').length, need: [...document.querySelectorAll('.rc.poor .btn')].every(b => b.disabled && /Need/.test(b.textContent)) }));
  ok(st4.ready === 0 && st4.need, 'going broke turns cards back to "Need $ more"', st4);
  await pg.keyboard.press('Escape'); await pg.keyboard.press('t'); await pg.waitForTimeout(300); await pg.keyboard.press('Escape');
  await pg.keyboard.press('u'); await pg.waitForTimeout(500);
  ok(await ev(() => !!document.querySelector('#modal .rsheet .rc')), 'reopening after another screen shows the research tree');
  ok(!errs.length, 'no page errors', errs);
  await br.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
