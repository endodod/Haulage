// Point 122: mirrored buildings never draw upside down. With an east or west entrance the mirror leaves the
// drawing as it is; with a north or south entrance it flips left to right only (roof stays on top).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto('http://localhost:8765/index.html');
  await pg.waitForFunction(() => window.__game && !document.getElementById('loading'), null, { timeout: 30000 });
  await pg.evaluate(() => { localStorage.clear(); window.__game.setSpeed(0); });
  await pg.addScriptTag({ content: fs.readFileSync('lib.js', 'utf8') });
  let fails = 0;
  const check = (name, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' · ' + JSON.stringify(info) : '')); if (!ok) fails++; };
  const r = await pg.evaluate(() => {
    H.G.newGame('free');
    const px = (k, d, mir) => { const K = KINDS[k], W0 = K.w * TS, H0 = K.h * TS, c = document.createElement('canvas'); c.width = W0; c.height = H0; const g = c.getContext('2d');
      drawBuilding(g, { kind: k, x: 0, y: 0, w: K.w, h: K.h, dir: d, mir, lvl: 1, state: 'idle', id: 0, color: K.roof, out: 0, inp: {}, store: {}, sendQ: {}, recv: {} }, 0, true); return g.getImageData(0, 0, W0, H0).data; };
    const flipX = (a, W0, H0) => { const o = new Uint8ClampedArray(a.length); for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) for (let q = 0; q < 4; q++) o[(y * W0 + x) * 4 + q] = a[(y * W0 + W0 - 1 - x) * 4 + q]; return o; };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 60) n++; return n / (a.length / 4); };
    const side = [], ns = [], kinds = Object.keys(KINDS).filter(k => k !== 'town');
    for (const k of kinds) {
      const K = KINDS[k], W0 = K.w * TS, H0 = K.h * TS;
      for (const d of [1, 3]) { const e = diff(px(k, d, 0), px(k, d, 1)); if (e > 0) side.push(k + ' d' + d + ' ' + e.toFixed(3)); }
      for (const d of [0, 2]) { const e = diff(flipX(px(k, d, 0), W0, H0), px(k, d, 1)); if (e > .06) ns.push(k + ' d' + d + ' ' + e.toFixed(3)); }
    }
    return { n: kinds.length, side, ns };
  });
  check('east/west entrance: mirrored building draws exactly like the unmirrored one (no upside-down roof) for ' + r.n + ' kinds', r.side.length === 0, r.side.slice(0, 5));
  check('north/south entrance: mirrored building is the left-right flip (shadow kept on its side)', r.ns.length === 0, r.ns.slice(0, 5));
  if (process.argv[2]) { // optional picture: depot, lumber camp and farm in every facing, top row plain, bottom row mirrored
    const url = await pg.evaluate(() => { const ks = ['depot', 'lumber', 'farm'], c = document.createElement('canvas'), Z = 2; c.width = ks.length * 4 * 80 * Z; c.height = 2 * 80 * Z; const g = c.getContext('2d'); g.scale(Z, Z);
      g.fillStyle = '#a9cf7e'; g.fillRect(0, 0, c.width, c.height);
      ks.forEach((k, ki) => { for (let d = 0; d < 4; d++) for (let m = 0; m < 2; m++) { const K = KINDS[k], X = (ki * 4 + d) * 80 + 8, Y = m * 80 + 8; g.save(); g.translate(X - 0, Y);
        drawBuilding(g, { kind: k, x: 0, y: 0, w: K.w, h: K.h, dir: d, mir: m, lvl: 1, state: 'idle', id: 0, color: K.roof, out: 6, inp: {}, store: {}, sendQ: {}, recv: {} }, 0, true);
        const [ex, ey] = entrance(0, 0, K.w, K.h, d, m); g.fillStyle = '#e04'; g.beginPath(); g.arc((ex + .5) * TS, (ey + .5) * TS, 4, 0, 7); g.fill(); g.restore(); } });
      return c.toDataURL(); });
    fs.writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64'));
  }
  if (errs.length) check('no page errors', false, errs.slice(0, 3));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); await br.close(); process.exit(fails ? 1 : 0);
})();
