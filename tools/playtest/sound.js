// Point 53: Web Audio sound effects, generative music, ambience and the volume sliders.
// Prints PASS/FAIL lines and exits non-zero on any failure.
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await br.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => localStorage.removeItem('haulage.audio'));
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };

  check('no audio context before the first click (autoplay rule)', await pg.evaluate(() => !AUDIO.ctx));
  await pg.mouse.click(640, 400); await pg.waitForTimeout(300);
  const st = await pg.evaluate(() => ({ state: AUDIO.ctx && AUDIO.ctx.state }));
  check('first click starts audio', st.state === 'running', st);
  const fx = await pg.evaluate(() => { const bad = []; for (const n of Object.keys(AUDIO.FX)) { try { HOOK.sound(n); } catch (e) { bad.push(n + ': ' + e.message); } } HOOK.sound('nosuchsound'); return { n: Object.keys(AUDIO.FX).length, bad }; });
  check('every effect plays without errors', fx.bad.length === 0 && fx.n >= 20, fx);
  await pg.waitForTimeout(3500);
  const mu = await pg.evaluate(() => ({ bars: AUDIO.music.bar }));
  check('the music theme schedules bars ahead', mu.bars >= 2, mu);
  // menu sliders
  await pg.evaluate(() => { const c = document.querySelector('#modal [data-act="close"]'); if (c) c.click(); }); await pg.click('#btnMenu'); await pg.waitForTimeout(200);
  const sl = await pg.evaluate(() => [...document.querySelectorAll('#sndBox input[data-snd]')].map(i => i.dataset.snd));
  check('menu has music, effects and ambience sliders', sl.join() === 'music,sfx,amb', sl);
  await pg.evaluate(() => { const i = document.querySelector('#sndBox input[data-snd="music"]'); i.value = 20; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await pg.click('#mSound');
  const saved = await pg.evaluate(() => ({ s: JSON.parse(localStorage.getItem('haulage.audio')), txt: document.getElementById('mSound').textContent }));
  check('slider and mute are saved', saved.s.music === .2 && saved.s.mute === true && /off/.test(saved.txt), saved);
  await pg.screenshot({ path: 'v_sound.png' });
  await pg.reload();
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  const re = await pg.evaluate(() => ({ music: AUDIO.set.music, mute: AUDIO.set.mute }));
  check('settings survive a reload', re.music === .2 && re.mute === true, re);
  await pg.evaluate(() => { AUDIO.toggle(); });
  // a busy game with sound on: run the sim for a while
  await pg.evaluate(() => { const G = __game; G.S.money = 1e5; for (let k = 0; k < 900; k++) G.tick(1 / 30); });
  check('no page errors', errs.length === 0, errs.slice(0, 5));
  await br.close();
  process.exit(fails ? 1 : 0);
})();
