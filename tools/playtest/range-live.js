// Points 107-109: range rings for road crews / watch posts, per-day statistics, live panels.
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
const fs = require('fs');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const OUT = process.env.SHOTS || '.';
(async () => {
  const br = await chromium.launch();
  const pg = await (await br.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const boot = async () => {
    await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
    await pg.addScriptTag({ content: fs.readFileSync(__dirname + '/lib.js', 'utf8') });
  };
  await pg.goto('http://localhost:8765/index.html');
  await boot();
  await pg.evaluate(() => localStorage.clear());
  await pg.click('[data-act="close"]');
  const ev = (f, a) => pg.evaluate(f, a);

  // ---- 107. range rings ----
  const setup = await ev(() => {
    const { G, nearT, gat, road, T, run } = H; G.setSpeed(0); G.S.money = 50000;
    const f = gat('farm', 'millbrook'), m = nearT('bakery', 'millbrook', 5, -4), d = nearT('depot', 'millbrook', 4, 4);
    road(f, d); road(m, d); road(d, T('millbrook'));
    run(60 * 3);
    const c = nearT('roadcrew', 'millbrook', -5, 5);
    const t = T('millbrook'); G.cam.x = t.x * 32; G.cam.y = t.y * 32; G.cam.z = .55;
    return { crew: c && c.id };
  });
  ok(setup.crew, 'road crew placed');
  // drawRangeBox must be reached while placing and when selected: count calls
  await ev(() => { window.__rb = 0; const o = drawRangeBox; window.drawRangeBox = function () { window.__rb++; return o.apply(this, arguments); }; });
  const calls = async () => { await ev(() => { window.__rb = 0; }); await pg.waitForTimeout(400); return ev(() => window.__rb); };
  await ev(id => { select(id); }, setup.crew); await pg.waitForTimeout(200);
  ok(await calls() > 0, 'selected road crew draws its range');
  await pg.screenshot({ path: OUT + '/range-crew-selected.png' });
  await ev(() => select(null));
  ok(await calls() === 0, 'no range drawn with nothing selected');
  await ev(() => { setMode('build', 'watch'); const t = H.T('millbrook'); UIS.hover = [t.x + 8, t.y - 6]; });
  ok(await calls() > 0, 'placing a watch post draws its range');
  const box = await ev(() => [...rangeBox('watch', 10, 10, 1), BAND_WATCH]);
  ok(box[2] - box[0] === 2 * box[5], 'watch range matches BAND_WATCH');
  const cb = await ev(() => [rangeBox('roadcrew', 10, 10, 1), rangeBox('roadcrew', 10, 10, 3)]);
  ok(cb[0][4] === 10 && cb[1][4] === 14 && cb[0][0] === 11 - 10, 'crew range matches crewR and grows by level');
  await pg.screenshot({ path: OUT + '/range-watch-placing.png' });
  await ev(() => { setMode('build', 'roadcrew'); const t = H.T('millbrook'); UIS.hover = [t.x + 10, t.y + 2]; });
  ok(await calls() >= 2, 'placing a crew also shows the existing crew faintly');
  await pg.screenshot({ path: OUT + '/range-crew-placing.png' });
  await ev(() => setMode('select'));

  // ---- 108 / 109. per-day statistics, live refresh ----
  await ev(() => H.G.setSpeed(1));
  await pg.keyboard.press('t'); await pg.waitForTimeout(1200);
  const s1 = await ev(() => ({ txt: document.getElementById('modal').textContent, sheet: document.querySelector('#modal .sheet') }));
  ok(!/per minute/.test(s1.txt), 'overview has no per-minute wording');
  ok(await ev(() => /\/ day/.test(document.getElementById('income').textContent)), 'top bar income says / day');
  ok(await ev(() => statDays().slice(-1)[0].live === true), 'statistics include today so far');
  // live: money changes -> the screen updates within ~1 s, keeping the same sheet and scroll position
  await ev(() => { const sh = document.querySelector('#modal .sheet'); window.__sh = sh; sh.scrollTop = 200; window.__st = sh.scrollTop; H.G.S.money += 12345; });
  await pg.waitForTimeout(1300);
  const s2 = await ev(() => ({ same: document.querySelector('#modal .sheet') === window.__sh, st: document.querySelector('#modal .sheet').scrollTop, want: window.__st, txt: document.getElementById('modal').textContent, money: H.G.S.money }));
  ok(s2.txt.includes(Math.round(s2.money).toLocaleString('en-US')), 'statistics show the new money within a second');
  ok(s2.same, 'the sheet element is kept (no pop-in replay)');
  ok(s2.st === s2.want, `scroll position kept (${s2.st} vs ${s2.want})`);
  await pg.screenshot({ path: OUT + '/stats-live.png' });
  await pg.click('[data-stab="res"]'); await pg.waitForTimeout(1200);
  ok(/Flow per day/.test(await ev(() => document.getElementById('modal').textContent)), 'per resource tab works');
  await pg.keyboard.press('Escape');
  await pg.keyboard.press('l'); await pg.waitForTimeout(1200);
  const l1 = await ev(() => document.getElementById('modal').textContent);
  ok(/Today so far/.test(l1), 'ledger has a live today card');
  await ev(() => { window.__sh = document.querySelector('#modal .sheet'); });
  await pg.waitForTimeout(1300);
  ok(await ev(() => document.querySelector('#modal .sheet') === window.__sh), 'ledger keeps its sheet on refresh');
  await pg.keyboard.press('Escape');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
