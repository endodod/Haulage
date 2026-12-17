// point 124: saves made by older versions still load, and a save that can't be loaded is never lost.
// saves/*.json are real saves written by the version of that date. When the save format changes, add one, never replace one.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const URL = 'http://localhost:8765/index.html', KEY = 'little-haulage-v4', RESCUE = 'little-haulage-rescue';
(async () => {
  const br = await chromium.launch(); let fails = 0;
  const ok = (c, name, d) => { console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== undefined ? ' · ' + JSON.stringify(d) : '')); if (!c) fails++; };
  const ready = pg => pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 60000 });
  // a fresh browser whose storage holds `raw` before the game starts
  const start = async raw => {
    const cx = await br.newContext({ viewport: { width: 1440, height: 900 } }), pg = await cx.newPage(); pg.errs = [];
    pg.on('pageerror', e => pg.errs.push(e.message));
    await pg.addInitScript(([k, s]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem(k, s); } }, [KEY, raw]);
    await pg.goto(URL); await ready(pg); await pg.evaluate(() => window.__game.setSpeed(0)); return pg;
  };
  const game = pg => pg.evaluate(() => { const S = window.__game.S; return { mode: S.mode, chapter: S.chapter, day: S.day, money: Math.round(S.money), bld: S.bld.length, roads: S.road.reduce((a, b) => a + (b ? 1 : 0), 0), research: Object.keys(S.research).length }; });
  const inFile = d => ({ mode: d.mode, chapter: d.chapter, day: d.day, money: Math.round(d.money), bld: d.bld.length, roads: d.roads.length, research: Object.keys(d.research).length });
  const get = (pg, k) => pg.evaluate(x => localStorage.getItem(x), k);

  const dir = path.join(__dirname, 'saves'), files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  for (const f of files) {
    const raw = fs.readFileSync(path.join(dir, f), 'utf8'), pg = await start(raw), want = inFile(JSON.parse(raw)), got = await game(pg);
    // a few frames can pass before the test pauses the game, so money may move a little
    const same = Object.keys(want).every(k => k === 'money' ? Math.abs(want[k] - got[k]) < 200 : want[k] === got[k]);
    ok(same && !(await get(pg, RESCUE)) && !pg.errs.length, `${f} loads with everything in it`, same ? got : { want, got, errs: pg.errs });
    const run = await pg.evaluate(() => { for (let i = 0; i < 1800; i++) window.__game.tick(1 / 30); return window.__game.S.day; });
    ok(run === want.day + 1 && !pg.errs.length, `${f} plays on for a day`, { day: run, errs: pg.errs });
    await pg.context().close();
  }

  // a save this version can't load: broken inside, from another format, or cut off
  const good = fs.readFileSync(path.join(dir, files[0]), 'utf8'), D = JSON.parse(good);
  for (const [name, raw] of [['broken', JSON.stringify({ ...D, bld: [{ id: 1, kind: 'no-such-building', x: 5, y: 5, dir: 0 }] })], ['newer format', JSON.stringify({ ...D, v: 99 })], ['cut off', good.slice(0, 500)]]) {
    const pg = await start(raw);
    const said = await pg.evaluate(() => document.getElementById('modal').textContent.includes('could not be opened'));
    await pg.evaluate(() => window.__game.saveGame());
    ok(await get(pg, RESCUE) === raw && said, `${name} save: kept after an autosave, and the welcome screen says so`);
    await pg.keyboard.press('Escape'); if (await pg.evaluate(() => document.getElementById('menu').classList.contains('hidden'))) await pg.click('#btnMenu'); await pg.click('#mRescue');
    ok(await get(pg, RESCUE) === raw && (await game(pg)).day === 1, `${name} save: a failed retry keeps it and the current game`);
    if (name === 'broken') { // the update that fixes it: the same save, now loadable
      await pg.evaluate(([k, s]) => localStorage.setItem(k, s), [RESCUE, good]);
      await pg.click('#btnMenu'); await pg.click('#mRescue');
      const g = await game(pg); await pg.reload(); await ready(pg);
      ok(g.day === D.day && g.bld === D.bld.length && (await game(pg)).bld === D.bld.length, 'rescued save opens once it can be loaded and survives a reload', g);
      ok(JSON.parse(await get(pg, RESCUE)).day === 1, 'the game it replaced is kept in its place');
    }
    ok(!pg.errs.length, `${name} save: no page errors`, pg.errs);
    await pg.context().close();
  }
  // no rescued save: no menu entry
  const pg = await start(good); await pg.click('#btnMenu');
  ok(!(await pg.isVisible('#mRescue')), 'the menu entry only shows when there is a rescued save');
  await br.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
