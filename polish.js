'use strict';
// ======================= 45.G UI polish =======================
// G1 goods icons, G3 money tick-up, G4 tool cursors, G5 dark / high-contrast themes.
// (G2 panel transitions are CSS in index.html.)

// ---------------- G1. goods icons ----------------
// each good gets a small picture, drawn once to a canvas: a shape by kind of good, in the good's colour
const ICON_SHAPE = {
  wheat: 'sheaf', flax: 'sheaf', tea: 'sack', spices: 'sack', salt: 'sack', sand: 'sack', peat: 'brick', waste: 'sack',
  logs: 'log', planks: 'planks', tar: 'barrel', cider: 'barrel', wine: 'bottle', milk: 'bottle', water: 'drop', remedies: 'bottle', dye: 'drop', honey: 'jar',
  fish: 'fish', saltfish: 'fish', ore: 'lump', coal: 'lump', clay: 'lump', stone: 'lump', silver: 'ingot', iron: 'ingot', ice: 'cube',
  bread: 'loaf', pie: 'pie', cheese: 'wedge', grapes: 'berries', fruit: 'berries', flowers: 'flower', wool: 'fluff',
  cloth: 'roll', linen: 'roll', finecloth: 'roll', rope: 'coil', hides: 'hide', leather: 'hide', shoes: 'boot',
  bricks: 'brick', stonework: 'brick', glass: 'pane', pottery: 'pot', paper: 'sheet', books: 'book', mail: 'letter',
  lanterns: 'lantern', candles: 'candle', wax: 'candle', tools: 'hammer', furniture: 'chair', clocks: 'clock', jewellery: 'gem',
};
const GICONS = {};
function iconShade(c, k) { return typeof shade === 'function' ? shade(c, k) : c; }
function drawGoodIcon(g, good, S0) {
  const c = GOODS[good].c, d = iconShade(c, -.28), l = iconShade(c, .3), s = S0 / 32, sh = ICON_SHAPE[good] || 'crate';
  g.save(); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round';
  const out = () => { g.strokeStyle = d; g.lineWidth = 2; g.stroke(); };
  const P = (...pts) => { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); };
  const C = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };
  const R = (x, y, w, h, r) => { rr(g, x, y, w, h, r); };
  g.fillStyle = c;
  switch (sh) {
    case 'sheaf': for (let k = -1; k <= 1; k++) { g.save(); g.translate(16, 26); g.rotate(k * .35); g.fillStyle = c; g.beginPath(); g.ellipse(0, -13, 3.6, 8, 0, 0, 7); g.fill(); g.strokeStyle = d; g.lineWidth = 1.6; g.stroke(); g.beginPath(); g.moveTo(0, -5); g.lineTo(0, 4); g.stroke(); g.restore(); } g.fillStyle = d; R(11, 19, 10, 3, 1.5); g.fill(); break;
    case 'sack': P(9, 11, 23, 11, 27, 26, 5, 26); g.beginPath(); g.moveTo(10, 11); g.quadraticCurveTo(4, 27, 9, 28); g.lineTo(23, 28); g.quadraticCurveTo(28, 27, 22, 11); g.closePath(); g.fill(); out(); g.fillStyle = d; R(11, 7, 10, 5, 2); g.fill(); break;
    case 'log': R(4, 10, 24, 13, 6); g.fill(); out(); g.fillStyle = l; C(24, 16.5, 5); g.fill(); g.strokeStyle = d; g.lineWidth = 1.5; C(24, 16.5, 2.4); g.stroke(); break;
    case 'planks': for (let k = 0; k < 3; k++) { g.fillStyle = k % 2 ? l : c; R(4, 7 + k * 7, 24, 6, 1.5); g.fill(); g.strokeStyle = d; g.lineWidth = 1.5; g.stroke(); } break;
    case 'barrel': g.beginPath(); g.ellipse(16, 16, 10, 12, 0, 0, 7); g.fill(); out(); g.strokeStyle = d; g.lineWidth = 2; g.beginPath(); g.moveTo(7, 11); g.lineTo(25, 11); g.moveTo(7, 21); g.lineTo(25, 21); g.stroke(); break;
    case 'bottle': R(12, 3, 8, 8, 2); g.fill(); out(); R(8, 10, 16, 19, 5); g.fillStyle = c; g.fill(); out(); g.fillStyle = 'rgba(255,255,255,.55)'; R(11, 14, 3, 10, 1.5); g.fill(); break;
    case 'drop': g.beginPath(); g.moveTo(16, 4); g.quadraticCurveTo(27, 17, 25, 21); g.arc(16, 20, 9, .1, Math.PI - .1); g.quadraticCurveTo(5, 17, 16, 4); g.fill(); out(); g.fillStyle = 'rgba(255,255,255,.55)'; C(12.5, 20, 2.2); g.fill(); break;
    case 'jar': R(7, 10, 18, 18, 6); g.fill(); out(); g.fillStyle = d; R(9, 6, 14, 5, 2); g.fill(); break;
    case 'fish': g.beginPath(); g.ellipse(14, 16, 10, 6.5, 0, 0, 7); g.fill(); out(); P(23, 16, 30, 9, 30, 23); g.fillStyle = c; g.fill(); out(); g.fillStyle = d; C(9, 14.5, 1.6); g.fill(); break;
    case 'lump': P(6, 20, 9, 9, 18, 6, 26, 12, 27, 22, 17, 27); g.fill(); out(); g.fillStyle = l; P(10, 12, 17, 9, 15, 15); g.fill(); break;
    case 'ingot': P(4, 22, 9, 11, 23, 11, 28, 22); g.fill(); out(); g.fillStyle = l; P(10, 13, 22, 13, 23, 16, 9, 16); g.fill(); break;
    case 'cube': R(6, 6, 20, 20, 4); g.fill(); out(); g.fillStyle = 'rgba(255,255,255,.6)'; R(9, 9, 6, 4, 2); g.fill(); break;
    case 'loaf': g.beginPath(); g.ellipse(16, 18, 12, 8.5, 0, 0, 7); g.fill(); out(); g.strokeStyle = d; g.lineWidth = 1.6; g.beginPath(); for (let k = 0; k < 3; k++) { g.moveTo(10 + k * 5.5, 13); g.lineTo(13 + k * 5.5, 20); } g.stroke(); break;
    case 'pie': g.beginPath(); g.ellipse(16, 18, 12, 8, 0, 0, 7); g.fill(); out(); g.fillStyle = l; g.beginPath(); g.ellipse(16, 16, 9, 5, 0, 0, 7); g.fill(); break;
    case 'wedge': P(4, 24, 28, 24, 28, 12, 6, 16); g.fill(); out(); g.fillStyle = d; C(14, 19, 1.8); g.fill(); C(22, 16.5, 1.5); g.fill(); break;
    case 'berries': for (const [x, y] of [[11, 13], [20, 13], [15.5, 21], [8, 21], [23, 21]]) { g.fillStyle = c; C(x, y, 5); g.fill(); g.strokeStyle = d; g.lineWidth = 1.4; g.stroke(); } g.strokeStyle = '#6b8f3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 9); g.lineTo(18, 3); g.stroke(); break;
    case 'flower': for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; g.fillStyle = c; C(16 + Math.cos(a) * 6.5, 15 + Math.sin(a) * 6.5, 4.5); g.fill(); } g.fillStyle = '#f4c542'; C(16, 15, 3.6); g.fill(); break;
    case 'fluff': for (const [x, y, r] of [[11, 17, 7], [20, 15, 8], [16, 22, 6.5]]) { C(x, y, r); g.fill(); } g.strokeStyle = '#b9ad98'; g.lineWidth = 1.5; C(20, 15, 8); g.stroke(); C(11, 17, 7); g.stroke(); break;
    case 'roll': R(5, 9, 22, 15, 4); g.fill(); out(); g.fillStyle = l; g.beginPath(); g.ellipse(25, 16.5, 4, 7.5, 0, 0, 7); g.fill(); g.strokeStyle = d; g.lineWidth = 1.4; g.stroke(); break;
    case 'coil': g.strokeStyle = c; g.lineWidth = 3.5; for (const r of [11, 7, 3]) { C(16, 16, r); g.stroke(); } g.strokeStyle = d; g.lineWidth = 1; C(16, 16, 12.8); g.stroke(); break;
    case 'hide': g.beginPath(); g.moveTo(8, 6); g.quadraticCurveTo(16, 10, 24, 6); g.quadraticCurveTo(22, 16, 27, 26); g.quadraticCurveTo(16, 22, 5, 26); g.quadraticCurveTo(10, 16, 8, 6); g.fill(); out(); break;
    case 'boot': P(9, 4, 18, 4, 18, 18, 28, 21, 28, 27, 9, 27); g.fill(); out(); g.fillStyle = d; R(9, 25, 19, 3, 1.5); g.fill(); break;
    case 'brick': for (let k = 0; k < 3; k++) { g.fillStyle = k === 1 ? l : c; R(k === 1 ? 9 : 4, 6 + k * 7.5, k === 1 ? 19 : 24, 6.5, 1.5); g.fill(); g.strokeStyle = d; g.lineWidth = 1.5; g.stroke(); } break;
    case 'pane': R(6, 6, 20, 20, 3); g.globalAlpha = .75; g.fill(); g.globalAlpha = 1; out(); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 18); g.lineTo(18, 10); g.moveTo(14, 22); g.lineTo(22, 14); g.stroke(); break;
    case 'pot': g.beginPath(); g.moveTo(11, 6); g.lineTo(21, 6); g.quadraticCurveTo(21, 10, 25, 14); g.quadraticCurveTo(28, 26, 16, 28); g.quadraticCurveTo(4, 26, 7, 14); g.quadraticCurveTo(11, 10, 11, 6); g.fill(); out(); g.strokeStyle = l; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 18); g.lineTo(24, 18); g.stroke(); break;
    case 'sheet': R(7, 4, 18, 24, 2); g.fill(); out(); g.strokeStyle = d; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < 4; k++) { g.moveTo(10, 10 + k * 4.5); g.lineTo(22, 10 + k * 4.5); } g.stroke(); break;
    case 'book': R(5, 6, 22, 20, 2.5); g.fill(); out(); g.fillStyle = '#fbf3e4'; R(9, 9, 15, 14, 1); g.fill(); g.fillStyle = d; R(5, 6, 4, 20, 1.5); g.fill(); break;
    case 'letter': R(4, 8, 24, 17, 2); g.fill(); out(); g.strokeStyle = d; g.lineWidth = 1.8; g.beginPath(); g.moveTo(5, 9); g.lineTo(16, 18); g.lineTo(27, 9); g.stroke(); break;
    case 'lantern': g.fillStyle = d; R(12, 3, 8, 4, 1.5); g.fill(); g.fillStyle = c; R(9, 7, 14, 18, 3); g.fill(); out(); g.fillStyle = '#ffe9a0'; R(12, 10, 8, 12, 2); g.fill(); g.fillStyle = d; R(8, 25, 16, 3, 1); g.fill(); break;
    case 'candle': g.fillStyle = c; R(11, 11, 10, 18, 2); g.fill(); out(); g.fillStyle = '#f6b23a'; g.beginPath(); g.ellipse(16, 6.5, 2.6, 4.2, 0, 0, 7); g.fill(); break;
    case 'hammer': g.fillStyle = '#9b6a44'; g.save(); g.translate(16, 16); g.rotate(-.6); R(-2, -2, 4, 15, 1.5); g.fill(); g.fillStyle = c; R(-8, -9, 16, 7, 2); g.fill(); g.strokeStyle = d; g.lineWidth = 2; g.stroke(); g.restore(); break;
    case 'chair': g.fillStyle = c; R(8, 4, 5, 24, 1.5); g.fill(); out(); R(8, 15, 17, 4, 1.5); g.fill(); out(); R(21, 15, 4, 13, 1.5); g.fill(); out(); break;
    case 'clock': C(16, 16, 12); g.fill(); out(); g.fillStyle = '#fbf3e4'; C(16, 16, 8.5); g.fill(); g.strokeStyle = d; g.lineWidth = 2; g.beginPath(); g.moveTo(16, 16); g.lineTo(16, 10); g.moveTo(16, 16); g.lineTo(20, 18); g.stroke(); break;
    case 'gem': P(8, 11, 13, 5, 19, 5, 24, 11, 16, 27); g.fill(); out(); g.fillStyle = 'rgba(255,255,255,.55)'; P(10, 11, 14, 6.5, 16, 11); g.fill(); break;
    default: R(5, 7, 22, 19, 3); g.fill(); out(); g.strokeStyle = d; g.lineWidth = 1.5; g.beginPath(); g.moveTo(5, 13); g.lineTo(27, 13); g.moveTo(16, 7); g.lineTo(16, 13); g.stroke();
  }
  if (GOODS[good].light) { g.strokeStyle = 'rgba(120,100,80,.45)'; g.lineWidth = 1; }
  g.restore();
}
function goodIcon(good, px) {
  const key = good + '@' + (px || 32);
  if (GICONS[key]) return GICONS[key];
  const c = document.createElement('canvas'); c.width = c.height = px || 32;
  drawGoodIcon(c.getContext('2d'), good, px || 32);
  return GICONS[key] = c;
}
// panels: every .gd dot with data-g shows the icon (CSS made once from data URLs)
function initGoodIcons() {
  const css = Object.keys(GOODS).map(g => `.gd[data-g="${g}"]{background:url(${goodIcon(g, 32).toDataURL()}) center/contain no-repeat}`).join('\n');
  const st = document.createElement('style'); st.id = 'goodIcons'; st.textContent = css + '\n.gd[data-g]{box-shadow:none;border-radius:0;width:14px;height:14px;vertical-align:-3px;margin-right:4px}';
  document.head.appendChild(st);
}

// ---------------- G3. money counter tick-up ----------------
const MONEY = { shown: null, target: 0, flashT: 0 };
function moneyTo(v) {
  if (MONEY.shown == null) MONEY.shown = v;
  const d = v - MONEY.target;
  if (MONEY.target && Math.abs(d) >= Math.max(150, Math.abs(MONEY.target) * .03)) {
    const el = $('money'); el.classList.remove('flashUp', 'flashDn'); void el.offsetWidth; el.classList.add(d > 0 ? 'flashUp' : 'flashDn');
  }
  MONEY.target = v;
}
function moneyStep(dt) {
  if (MONEY.shown == null) return;
  const d = MONEY.target - MONEY.shown;
  if (Math.abs(d) < 1) MONEY.shown = MONEY.target;
  else MONEY.shown += d * (1 - Math.exp(-dt * 9));
  const el = $('money'), txt = fmt(Math.round(MONEY.shown));
  if (el.textContent !== txt) el.textContent = txt;
}

// ---------------- G4. tool cursors ----------------
const CURSORS = {};
function toolCursor(mode, kind) {
  const key = mode + ':' + (kind || '');
  if (CURSORS[key] !== undefined) return CURSORS[key];
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  // crosshair tip at 6,6 and a badge to the lower right
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(6, 1); g.lineTo(6, 11); g.moveTo(1, 6); g.lineTo(11, 6); g.stroke();
  g.strokeStyle = '#4b4038'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#fffaf1'; g.beginPath(); g.arc(21, 21, 10, 0, 7); g.fill(); g.strokeStyle = '#4b4038'; g.lineWidth = 1.5; g.stroke();
  if (mode === 'road') { g.fillStyle = '#d9c39a'; rr(g, 17, 13, 8, 16, 2); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(21, 14); g.lineTo(21, 28); g.stroke(); }
  else if (mode === 'doze') { g.strokeStyle = '#d9534f'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(16, 16); g.lineTo(26, 26); g.moveTo(26, 16); g.lineTo(16, 26); g.stroke(); }
  else if (mode === 'link') { g.strokeStyle = '#7f62c9'; g.lineWidth = 2.4; g.beginPath(); g.arc(17, 21, 3, 0, 7); g.moveTo(28, 21); g.arc(25, 21, 3, 0, 7); g.moveTo(20, 21); g.lineTo(22, 21); g.stroke(); }
  else if (mode === 'build' && kind && KINDS[kind]) { const K = KINDS[kind]; g.fillStyle = K.roof || '#c9b9a5'; rr(g, 15, 15, 12, 12, 3); g.fill(); if (K.out && GOODS[K.out]) g.drawImage(goodIcon(K.out, 32), 16, 16, 10, 10); }
  else if (mode === 'belt') { g.fillStyle = '#8b8f96'; rr(g, 14, 18, 14, 6, 2); g.fill(); }
  else return CURSORS[key] = null;
  return CURSORS[key] = `url(${c.toDataURL()}) 6 6, crosshair`;
}
function applyToolCursor(cv) {
  if (UIS.mode === 'select') return;
  const c = toolCursor(UIS.mode, UIS.kind); if (c && cv.style.cursor !== c && cv.style.cursor !== 'grabbing') cv.style.cursor = c;
}

// ---------------- G5. themes ----------------
const THEMES = ['light', 'dark', 'contrast'], THEME_NAME = { light: 'Light', dark: 'Dark', contrast: 'High contrast' };
let theme = 'light';
function setTheme(t) {
  theme = THEMES.includes(t) ? t : 'light';
  document.body.classList.toggle('dark', theme === 'dark');
  document.body.classList.toggle('contrast', theme === 'contrast');
  try { localStorage.setItem('lh_theme', theme); } catch (e) { /* private mode */ }
  const b = $('mTheme'); if (b) b.innerHTML = `Theme: ${THEME_NAME[theme]}`;
}
function cycleTheme() { setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]); }

// point 133: compact UI mode (smaller panels, buttons and text); kept in localStorage
let COMPACT = (() => { try { return localStorage.getItem('lh_compact') === '1'; } catch (e) { return false; } })();
function setCompact(on) {
  COMPACT = !!on;
  document.body.classList.toggle('compact', COMPACT);
  try { localStorage.setItem('lh_compact', COMPACT ? '1' : '0'); } catch (e) { /* private mode */ }
  const b = $('mCompact'); if (b) b.innerHTML = `Compact UI: ${COMPACT ? 'On' : 'Off'}`;
  const g = $('goal'); if (g && typeof placeGoal === 'function') { g._px = ''; placeGoal(g); }
}

function initPolish() {
  initGoodIcons();
  let t0 = 0; try { t0 = localStorage.getItem('lh_theme'); } catch (e) { /* none */ }
  const menu = $('menu');
  if (menu && !$('mTheme')) {
    const b = document.createElement('button'); b.id = 'mTheme';
    b.onclick = e => { e.stopPropagation(); cycleTheme(); };
    menu.insertBefore(b, $('mSetEnd'));
  }
  // point 130: low performance mode toggle, under the theme button
  if (menu && !$('mLowFx')) {
    const b = document.createElement('button'); b.id = 'mLowFx'; b.title = 'Fewer effects and much faster drawing for slow computers or big networks';
    b.onclick = e => { e.stopPropagation(); setLowFx(!LOWFX); HOOK.toast(LOWFX ? 'Low performance mode on: fewer effects, faster drawing' : 'Low performance mode off'); };
    menu.insertBefore(b, $('mSetEnd'));
    b.innerHTML = `Low performance mode: ${LOWFX ? 'On' : 'Off'}`;
  }
  if (menu && !$('mCompact')) {
    const b = document.createElement('button'); b.id = 'mCompact'; b.title = 'Smaller panels, buttons and text, so more of the map shows';
    b.onclick = e => { e.stopPropagation(); setCompact(!COMPACT); };
    menu.insertBefore(b, $('mSetEnd'));
  }
  setCompact(COMPACT);
  setTheme(t0 || 'light');
  let last = performance.now();
  const loop = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; moneyStep(dt); applyToolCursor($('cv')); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
