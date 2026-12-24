'use strict';
// ======================= UI & input =======================
const $ = id => document.getElementById(id);
const gchip = g => `<span class="chip"><i class="gd" data-g="${g}" style="--c:${GOODS[g].c}"></i>${GOODS[g].name}</span>`;
const gdot = g => `<i class="gd" data-g="${g}" style="--c:${GOODS[g].c}"></i>`;
let SPEED = 1, lastSpeed = 1, soundOn = true;
const THUMB = {};

// ---------- sound ----------
let AC = null;
function blip(f, d, type, vol, slide) {
  if (!soundOn) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .06, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02);
  } catch (e) { }
}
let coinT = 0;
HOOK.sound = n => {
  if (n === 'coin') { const now = performance.now(); if (now - coinT < 120) return; coinT = now; blip(1320, .12, 'sine', .035); setTimeout(() => blip(1760, .14, 'sine', .03), 60); }
  else if (n === 'place') { blip(330, .14, 'triangle', .07, 520); }
  else if (n === 'road') blip(240, .08, 'triangle', .05, 300);
  else if (n === 'remove') blip(300, .16, 'triangle', .05, 160);
  else if (n === 'upgrade') { blip(523, .12, 'triangle', .06); setTimeout(() => blip(784, .18, 'triangle', .06), 90); }
  else if (n === 'level' || n === 'goal') { [523, 659, 784, 1046].forEach((f, k) => setTimeout(() => blip(f, .22, 'sine', .055), k * 90)); }
  else if (n === 'click') blip(700, .05, 'sine', .03);
  else if (n === 'error') blip(200, .14, 'square', .025, 150);
  else if (n === 'fail') { [392, 330, 262].forEach((f, k) => setTimeout(() => blip(f, .32, 'triangle', .06), k * 160)); }
  else if (n === 'ship') blip(150, .5, 'sine', .05, 120);
};

// ---------- toasts / tooltip ----------
HOOK.toast = (html, type) => {
  const el = document.createElement('div'); el.className = 'toast ' + (type || ''); el.innerHTML = html;
  const box = $('toasts'); box.appendChild(el);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, type === 'goal' || type === 'big' || type === 'bad' ? 4600 : 2600);
};
const err = msg => { HOOK.toast(msg, 'err'); HOOK.sound('error'); };
function showTip(html, x, y) {
  const t = $('tip'); t.innerHTML = html; t.classList.remove('hidden');
  const r = t.getBoundingClientRect();
  t.style.left = clamp(x + 14, 8, VW - r.width - 8) + 'px'; t.style.top = clamp(y + 16, 8, VH - r.height - 8) + 'px';
}
const hideTip = () => $('tip').classList.add('hidden');

// ---------- thumbnails ----------
function makeThumbs() {
  for (const k in KINDS) {
    const K = KINDS[k], c = document.createElement('canvas'), s = 2;
    const pw = K.w * TS + 16, ph = K.h * TS + 24;
    c.width = pw * s; c.height = ph * s;
    const g = c.getContext('2d'); g.scale(s, s); g.translate(8, 16);
    drawBuilding(g, { kind: k, x: 0, y: 0, w: K.w, h: K.h, dir: 0, lvl: 1, color: K.roof }, 0, true);
    THUMB[k] = c.toDataURL();
  }
  const c = document.createElement('canvas'); c.width = 160; c.height = 176; const g = c.getContext('2d'); g.scale(2, 2); g.translate(8, 16);
  drawBuilding(g, { kind: 'town', town: 0, x: 0, y: 0, w: 2, h: 2, dir: 0, lvl: 1 }, 0, true);
  THUMB.town = c.toDataURL();
}

// ---------- dock ----------
const ICONS = {
  road: '<svg viewBox="0 0 24 24"><path d="M7 21 10 3M17 21 14 3M12 6v2M12 11v2M12 16v2"/></svg>',
  gather: '<svg viewBox="0 0 24 24"><path d="M12 21V9"/><path d="M12 13c-3 0-5-2-5-5 3 0 5 2 5 5zM12 10c0-3 2-5 5-5 0 3-2 5-5 5z"/><path d="M5 21h14"/></svg>',
  make: '<svg viewBox="0 0 24 24"><path d="M3 21V10l5 3V10l5 3V6h3l1-3h2l1 3v15z"/><path d="M7 17h2M12 17h2"/></svg>',
  logi: '<svg viewBox="0 0 24 24"><path d="M2 15V7h11v8"/><path d="M13 10h4l4 4v1h-8"/><circle cx="6.5" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
  doze: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};
const CATS = [
  { id: 'road', name: 'Road', key: 'Q' }, { id: 'gather', name: 'Gather', key: '1' }, { id: 'make', name: 'Produce', key: '2' }, { id: 'logi', name: 'Logistics', key: '3' },
];
let openCat = null;
function buildDock() {
  const d = $('dock');
  d.innerHTML = CATS.map(c => `<button class="tool" data-cat="${c.id}">${ICONS[c.id]}<span>${c.name}</span><kbd>${c.key}</kbd></button>`).join('') +
    `<div class="dsep"></div><button class="tool" data-cat="doze">${ICONS.doze}<span>Remove</span><kbd>X</kbd></button>`;
  d.onclick = e => {
    const b = e.target.closest('.tool'); if (!b) return;
    const c = b.dataset.cat; HOOK.sound('click');
    if (c === 'road') return roadCatToggle();
    if (c === 'doze') return setMode(UIS.mode === 'doze' ? 'select' : 'doze');
    toggleCat(c);
  };
  $('fly').onclick = e => {
    const ar = e.target.closest('.flyArr'); if (ar) { const f = $('fly'); f.scrollBy({ left: (ar.classList.contains('l') ? -1 : 1) * f.clientWidth * .8, behavior: 'smooth' }); return; }
    const c = e.target.closest('.card'); if (!c) return;
    if (c.dataset.r) return pickRoadTool(c.dataset.r); // point 95
    const k = c.dataset.k;
    if (!isUnlocked(k)) { err(`${KINDS[k].name} needs research: <b>${RBYID[KINDS[k].req].name}</b>`); return; }
    HOOK.sound('click');
    setMode('build', k);
  };
  $('fly').addEventListener('pointermove', e => {
    const c = e.target.closest('.card'); if (!c) return hideTip();
    if (c.dataset.r) { const T = ROAD_TOOLS.find(t => t.k === c.dataset.r); return showTip(`<b>${T.n}</b> · ${roadToolCost(T)}<br>${T.d}`, e.clientX, e.clientY - 120); }
    const K = KINDS[c.dataset.k];
    let extra = '';
    if (K.out && K.inp) extra = `<div class="m">${Object.entries(K.inp).map(([g, n]) => n + '× ' + gdot(g) + GOODS[g].name).join(' + ')} → ${gdot(K.out)}${GOODS[K.out].name}</div>`;
    else if (K.out) extra = `<div class="m">Makes ${gdot(K.out)}${GOODS[K.out].name}</div>`;
    showTip(`<b>${K.name}</b> · ${fmt(K.cost)}<br>${K.desc}${extra}`, e.clientX, e.clientY - 120);
  });
  $('fly').addEventListener('pointerleave', hideTip);
  // point 47: the menu scrolls sideways; a normal mouse wheel scrolls it too
  $('fly').addEventListener('scroll', flyArrows);
  $('fly').addEventListener('wheel', e => {
    const f = $('fly'); if (f.scrollWidth <= f.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { f.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1); e.preventDefault(); }
  }, { passive: false });
}
// arrows at the ends of the building menu, shown only when there is more to scroll to that side
function flyArrows() {
  const f = $('fly'), l = f.querySelector('.flyArr.l'), r = f.querySelector('.flyArr.r'); if (!l) return;
  l.classList.toggle('off', f.scrollLeft < 4); r.classList.toggle('off', f.scrollLeft + f.clientWidth > f.scrollWidth - 4);
}
function toggleCat(c) {
  if (openCat === c) { openCat = null; if (UIS.mode === 'build') setMode('select'); }
  else { openCat = c; if (UIS.mode === 'road' || UIS.mode === 'doze' || UIS.mode === 'jctl') setMode('select', null, true); }
  refreshDock();
}
// ---------- point 95: the Road category ----------
// road kinds are dragged in road mode; junction controls are placed by clicking a junction ('jctl' mode)
const ROAD_TOOLS = [
  { k: 'road', n: 'Road', d: 'Drag to build. Roads only join where you drag into another road.', sub: 'drag' },
  { k: 'hw', n: 'Highway', req: 'highways', d: 'Drag over roads to upgrade them to two lanes. Oncoming trucks no longer slow each other down. Shortcut: Shift-drag.', sub: 'two lanes' },
  { k: 'lane4', n: '4-lane road', req: 'lanes4', d: 'Twice as many trucks going the same way before they slow down. Shortcut: Ctrl-drag.', sub: 'four lanes' },
  { k: 'fast', n: 'Fast lane', req: 'highways', d: 'Express goods and perishables drive 30% faster and skip the queues. Drag again to remove. Shortcut: Ctrl+Shift-drag.', sub: 'express' },
  { k: 'oneway', n: 'One-way', d: 'Drag along a road in the direction trucks should drive. Drag again to make it two-way. Shortcut: Alt-drag.', sub: 'drag direction' },
  { k: 'ra', n: 'Roundabout', req: 'traffic', j: 1, d: 'Click a junction. Trucks never queue and cross at 90% speed. Needs the 4 corner tiles free.', sub: 'click a junction' },
  { k: 'tl', n: 'Traffic lights', req: 'traffic', j: 1, d: 'Click a junction. Directions take turns; a green light doesn\'t slow down with traffic.', sub: 'click a junction' },
  { k: 'pr', n: 'Priority sign', req: 'traffic', j: 1, d: 'Click a junction. The main road drives through at full speed, side roads give way.', sub: 'click a junction' },
];
const roadToolCost = T => T.k === 'road' || T.k === 'oneway' ? fmt(10) + '/tile' : T.k === 'hw' ? '+' + fmt(HW_TILE) + '/tile' : T.k === 'lane4' ? '+' + fmt(LANE4_TILE) + '/tile' : T.k === 'fast' ? '+' + fmt(FAST_TILE) + '/tile' : fmt(T.k === 'ra' ? RA_COST : T.k === 'tl' ? TL_COST : PR_COST);
const roadToolOn = T => !T.req || !!S.research[T.req];
function roadCatToggle() {
  if (UIS.mode === 'road' || UIS.mode === 'jctl') { setMode('select'); return; }
  setMode('road'); // opens the Road item bar too
}
function pickRoadTool(k) {
  const T = ROAD_TOOLS.find(t => t.k === k); if (!T) return;
  if (!roadToolOn(T)) { err(`${T.n} needs research: <b>${RBYID[T.req].name}</b>`); return; }
  HOOK.sound('click');
  if (T.j) { UIS.jctl = k; setMode('jctl'); }
  else { UIS.roadKind = k; setMode('road'); }
}
// small pictures for the road items, drawn once
const RTHUMB = {};
function roadThumb(k) {
  if (RTHUMB[k]) return RTHUMB[k];
  const c = document.createElement('canvas'); c.width = 200; c.height = 152; const g = c.getContext('2d'); g.scale(2, 2);
  g.fillStyle = '#cfe3a6'; rr(g, 2, 2, 96, 72, 12); g.fill();
  g.lineCap = 'butt';
  const road = (w, edge, top, y = 38, x0 = 2, x1 = 98) => { g.strokeStyle = edge; g.lineWidth = w + 4; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.strokeStyle = top; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };
  const vroad = () => { g.strokeStyle = '#cdb38a'; g.lineWidth = 24; g.beginPath(); g.moveTo(50, 2); g.lineTo(50, 74); g.stroke(); g.strokeStyle = '#ecdcb6'; g.lineWidth = 20; g.beginPath(); g.moveTo(50, 2); g.lineTo(50, 74); g.stroke(); };
  if (k === 'road' || k === 'oneway') {
    road(20, '#cdb38a', '#ecdcb6');
    if (k === 'oneway') { g.fillStyle = '#fff'; for (const x of [28, 50, 72]) { g.beginPath(); g.moveTo(x - 4, 31); g.lineTo(x + 4, 38); g.lineTo(x - 4, 45); g.lineTo(x - 1, 38); g.closePath(); g.fill(); } }
  } else if (k === 'hw' || k === 'fast') {
    road(26, '#8f8a82', '#a9a49b'); g.strokeStyle = '#f2d16b'; g.lineWidth = 3; g.beginPath(); g.moveTo(2, 38); g.lineTo(98, 38); g.stroke();
    if (k === 'fast') { g.strokeStyle = 'rgba(70,170,190,.55)'; g.lineWidth = 22; g.beginPath(); g.moveTo(2, 38); g.lineTo(98, 38); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([3, 8]); g.beginPath(); g.moveTo(2, 38); g.lineTo(98, 38); g.stroke(); g.setLineDash([]); }
  } else if (k === 'lane4') {
    road(32, '#7f7a72', '#9d988f'); g.strokeStyle = '#f4f1ea'; g.lineWidth = 1.5; g.setLineDash([6, 6]); for (const y of [30, 46]) { g.beginPath(); g.moveTo(2, y); g.lineTo(98, y); g.stroke(); } g.setLineDash([]);
    g.strokeStyle = '#f2d16b'; g.lineWidth = 3; g.beginPath(); g.moveTo(2, 38); g.lineTo(98, 38); g.stroke();
  } else {
    vroad(); road(20, '#cdb38a', '#ecdcb6');
    if (k === 'ra') { g.fillStyle = '#cdb38a'; g.beginPath(); g.arc(50, 38, 24, 0, 7); g.fill(); g.fillStyle = '#ecdcb6'; g.beginPath(); g.arc(50, 38, 21, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(50, 38, 7, 0, 7); g.fill(); g.fillStyle = '#7cbf6a'; g.beginPath(); g.arc(50, 38, 5.5, 0, 7); g.fill(); }
    else if (k === 'tl') for (const [dx, dy, on] of [[-1, -1, 1], [1, 1, 1], [1, -1, 0], [-1, 1, 0]]) { g.fillStyle = '#4a4440'; rr(g, 50 + dx * 17 - 5, 38 + dy * 17 - 5, 10, 10, 3); g.fill(); g.fillStyle = on ? '#5fd16a' : '#e5574a'; g.beginPath(); g.arc(50 + dx * 17, 38 + dy * 17, 3.4, 0, 7); g.fill(); }
    else { g.save(); g.translate(30, 26); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-6, -6, 12, 12); g.fillStyle = '#f2c230'; g.fillRect(-4, -4, 8, 8); g.restore(); g.fillStyle = '#d9483b'; g.beginPath(); g.moveTo(56, 12); g.lineTo(68, 12); g.lineTo(62, 22); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(59, 14); g.lineTo(65, 14); g.lineTo(62, 19); g.closePath(); g.fill(); }
  }
  return (RTHUMB[k] = c.toDataURL());
}
function roadCards() {
  return ROAD_TOOLS.map(T => {
    const un = roadToolOn(T), on = T.j ? UIS.mode === 'jctl' && UIS.jctl === T.k : UIS.mode === 'road' && (UIS.roadKind || 'road') === T.k;
    return `<button class="card ${un ? '' : 'lock'} ${on ? 'on' : ''}" data-r="${T.k}"><img src="${roadThumb(T.k)}" alt=""><div class="n">${T.n}</div><div class="c">${roadToolCost(T)}</div><div class="s">${un ? T.sub : '🔒 ' + RBYID[T.req].name}</div></button>`;
  }).join('');
}
// jctl mode: a click on a junction builds the picked control there
function jctlClick(tx, ty) {
  if (!inb(tx, ty)) return;
  const i = idx(tx, ty), T = ROAD_TOOLS.find(t => t.k === UIS.jctl);
  if (!isJunc(i)) { err(`Click a junction (a road tile where 3 or 4 roads meet) to place the ${T.n.toLowerCase()}`); return; }
  const c = S.junc && S.junc[i];
  if (c && c.t === UIS.jctl) { openJunc(i); return; }
  const why = buildJuncCtl(i, UIS.jctl);
  if (why) err(why); else HOOK.toast(`${T.n} built${c ? ' (replaces the old one)' : ''}`);
}
function refreshDock() {
  document.querySelectorAll('#dock .tool').forEach(t => {
    const c = t.dataset.cat;
    t.classList.toggle('on', c === openCat || (c === 'doze' && UIS.mode === 'doze'));
  });
  const f = $('fly');
  if (!openCat) { f.classList.add('hidden'); return; }
  f.classList.remove('hidden');
  // unlocked buildings first, so what you can build is in view without scrolling
  const kinds = openCat === 'road' ? [] : Object.keys(KINDS).filter(k => KINDS[k].cat === openCat).sort((a, b) => isUnlocked(b) - isUnlocked(a));
  const html = openCat === 'road' ? roadCards() : kinds.map(k => {
    const K = KINDS[k], un = isUnlocked(k), poor = S.money < K.cost;
    const sub = !un ? '🔒 ' + RBYID[K.req].name : K.inp ? Object.keys(K.inp).map(gdot).join('') + '→ ' + gdot(K.out) : K.out ? (K.dep ? 'on ' + DEP[K.dep].name.toLowerCase() : 'anywhere') : K.cat === 'logi' ? ({ depot: 'trucks', warehouse: 'storage', station: 'rail', mast: 'airships', pump: 'liquids', dock: 'barges', harbour: 'ferries', cablecar: 'cliffs', airport: 'flights', survey: 'deposits', park: 'stops smoke', roadcrew: 'repairs roads', watch: 'guards roads', lighthouse: 'faster ferries' })[k] || '' : '';
    return `<button class="card ${un ? '' : 'lock'} ${poor && un ? 'poor' : ''} ${UIS.mode === 'build' && UIS.kind === k ? 'on' : ''}" data-k="${k}"><img src="${THUMB[k]}" alt=""><div class="n">${K.name}</div><div class="c">${fmt(K.cost)}</div><div class="s">${sub}</div></button>`;
  }).join('');
  const full = '<button class="flyArr l" title="Scroll left">‹</button>' + html + '<button class="flyArr r" title="Scroll right">›</button>';
  if (f._h !== full) {
    const keep = f._cat === openCat ? f.scrollLeft : 0;
    f.innerHTML = full; f._h = full; f.scrollLeft = keep; f._cat = openCat;
    flyArrows();
    const on = f.querySelector('.card.on'); if (on && (on.offsetLeft < f.scrollLeft || on.offsetLeft + on.offsetWidth > f.scrollLeft + f.clientWidth)) f.scrollLeft = on.offsetLeft - 8;
  }
}

// ---------- modes ----------
function setMode(m, kind, keepCat) {
  UIS.mode = m; UIS.kind = kind || null; UIS.plan = null; UIS.copy = null; UIS.dozeTiles = null; UIS.dozeBox = null; UIS.dozeSel = null; UIS.linkPlan = null;
  if (m !== 'link') { UIS.linkFrom = null; UIS.linkType = null; }
  if (m !== 'belt') { UIS.beltFrom = null; UIS.beltPlan = null; }
  if (m !== 'build' && !keepCat) openCat = null;
  if (m === 'build') openCat = KINDS[kind].cat;
  if (m === 'road' || m === 'jctl') openCat = 'road'; // point 95
  if (m !== 'assign') UIS.assignDep = null;
  if (m !== 'exit') UIS.exitFor = null;
  UIS.rbox = null;
  if (m !== 'select' && m !== 'link' && m !== 'belt' && m !== 'assign' && m !== 'exit' && m !== 'route') select(null);
  cv.style.cursor = m === 'select' ? 'default' : 'crosshair';
  refreshDock(); updateHint();
}
// point 71: what a road drag builds. Items in the Road bar pick it (point 95); Shift = highway, Ctrl = 4-lane, Ctrl+Shift = fast lane
const ROAD_KINDS = [['road', 'Road'], ['hw', 'Highway', 'Shift'], ['lane4', '4-lane', 'Ctrl'], ['fast', 'Fast lane', 'Ctrl+Shift'], ['oneway', 'One-way', 'Alt']];
function roadKindFor(e) {
  if (e.altKey) return 'oneway'; // point 72
  if (e.shiftKey && (e.ctrlKey || e.metaKey)) return S.research.highways ? 'fast' : 'road';
  if (e.ctrlKey || e.metaKey) return S.research.lanes4 ? 'lane4' : 'road';
  if (e.shiftKey) return S.research.highways ? 'hw' : 'road';
  return UIS.roadKind || 'road';
}
const roadPlan = (k, s, g) => k === 'oneway' ? planRoad(s, g) : k === 'hw' ? planHighway(s, g) : k === 'lane4' || k === 'fast' ? planLanes(s, g, k) : planRoad(s, g);
// point 137: the road kind buttons left the hint bar (each kind is its own item in the Road bar); the hint names the picked kind
const roadKindName = () => { const k = UIS.roadKind || 'road', T = ROAD_KINDS.find(r => r[0] === k); return k === 'road' || !T ? 'Roads' : T[1]; };
function updateHint() {
  const h = $('hint'); let s = '';
  const m = UIS.mode;
  if (m === 'road') s = `<b>${roadKindName()}</b><span>Drag to build · ${fmt(10)}/tile · bridges ${fmt(45)}/tile${S.research.tunnels ? ' · tunnels ' + fmt(90) : ''}</span><span>Right-click to finish</span>`;
  else if (m === 'build') { const K = KINDS[UIS.kind]; s = `<b>${K.name}${UIS.copy ? ' · copy' : ''}</b><span>${fmt(K.cost)}</span><span><kbd>R</kbd> rotate entrance</span><button class="hbtn${UIS.mir ? ' on' : ''}" data-mir="1" title="Mirror: puts the entrance on the other half of its side">⇋ Mirror <kbd>V</kbd></button><span>Right-click to finish</span>`; }
  else if (m === 'jctl') { const T = ROAD_TOOLS.find(t => t.k === UIS.jctl); s = `<b>${T.n}</b><span>${fmt(T.k === 'ra' ? RA_COST : T.k === 'tl' ? TL_COST : PR_COST)} · click a junction</span><span>Right-click to finish</span>`; }
  else if (m === 'doze') s = `<b>Remove</b><span>Click a road, building or belt · drag a box to clear an area (Shift: roads only) · full refund</span><span>Right-click to finish</span>`;
  else if (m === 'assign') s = `<b>${UIS.assignSide === 'to' ? 'Deliver to' : 'Pick up from'}</b><span>Click buildings to add or take them off this depot's ${UIS.assignSide === 'to' ? 'delivery' : 'pick-up'} list</span><span>Right-click or <kbd>Esc</kbd> when done</span>`;
  else if (m === 'route') s = `<b>Truck route</b><span>Click: next stop · Shift+click: add to the last stop · drag a box: area stop · click a depot: its trucks drive it</span><span>Right-click or <kbd>Esc</kbd> when done</span>`; // point 117
  else if (m === 'exit') s = `<b>Exit</b><span>Click a free tile along a side of the workshop: trucks collect its goods there, inputs still arrive at the entrance</span><span>Right-click to cancel</span>`; // point 116
  else if (m === 'belt') s = `<b>Conveyor belt</b><span>Click the building it should feed (up to ${BELT_MAX} tiles, straight or L-shaped)</span><span>Right-click to cancel</span>`;
  else if (m === 'link') s = `<b>${LINK_NAMES[UIS.linkType]}</b><span>Click another ${LINK_END[UIS.linkType]} to ${lineOf(BY.get(UIS.linkFrom)) ? 'add it as the next stop' : 'link it'}</span><span>Right-click to ${lineOf(BY.get(UIS.linkFrom)) ? 'finish' : 'cancel'}</span>`;
  h.innerHTML = s; h.classList.toggle('hidden', !s);
}

const LINK_END = { pipe: 'pump', rail: 'station', airship: 'airship mast', river: 'river dock', sea: 'harbour', cable: 'cable car station', air: 'airfield' };
const LINK_PLURAL = { pipe: 'Pipelines', rail: 'Trains', river: 'Barges', sea: 'Ferries', cable: 'Gondolas', airship: 'Airships', air: 'Planes' };
const LINK_VEH = { pipe: 'Flow', rail: 'Train', airship: 'Airship', river: 'Barge', sea: 'Ferry', cable: 'Gondola', air: 'Plane' };
// ---------- inspector ----------
let inspHover = false, armDemolish = 0;
function select(id) {
  UIS.sel = id; UIS.veh = null; armDemolish = 0;
  const el = $('insp');
  if (!id) { el.classList.add('hidden'); el._h = ''; return; }
  closeSidePanels(); // point 89: one panel at a time
  el.classList.remove('hidden'); el._h = '';
  renderInspector(true);
}
// point 89: opening a panel or screen closes the problems list and the menu so nothing overlaps
function closeSidePanels() {
  $('menu').classList.add('hidden');
}
// Point 67: per-second (and per-day) rates in the building panel, so production lines can be planned
const fmtRate = r => r >= 10 ? r.toFixed(0) : r >= 1 ? r.toFixed(1) : r >= .1 ? r.toFixed(2) : r > 0 ? r.toFixed(3) : '0';
function ratesHTML(b) {
  const R = bldRates(b); if (!R) return '';
  const line = (g, r, sign, extra) => `<div class="rate">${gdot(g)}<span>${sign}${fmtRate(r)}/s</span><span class="muted">${sign}${fmtRate(r * DAY)}/day${extra || ''}</span></div>`;
  let h = `<div class="rates"><div class="muted rh">Rates now, while working</div>${line(R.g, R.out, '+')}`;
  if (R.inp) for (const g in R.inp) {
    const base = baseGatherRate(g), n = base && base.r > 0 ? R.inp[g] / base.r : 0;
    h += line(g, R.inp[g], '−', n ? ` · ≈ ${n < 10 ? n.toFixed(1) : Math.round(n)} lvl-1 ${KINDS[base.kind].name.toLowerCase()}${n > 1.05 ? 's' : ''}` : '');
  }
  return h + '</div>';
}
const bar = (v, cls) => `<div class="bar ${cls || ''}"><i style="width:${clamp(v, 0, 1) * 100}%"></i></div>`;
function renderInspector(force) {
  const el = $('insp');
  if (UIS.veh && !UIS.sel) return renderVehInsp();
  const b = UIS.sel && BY.get(UIS.sel);
  if (!b) { if (UIS.sel) select(null); return; }
  if (inspHover && !force) return; // don't rebuild under the pointer while pressing
  const K = KINDS[b.kind], st = buildingStatus(b);
  let h = '';
  const name = b.kind === 'town' ? TOWNS[b.town].name : K.name + bNum(b);
  h += `<div class="ih"><img src="${THUMB[b.kind]}" alt=""><div><div class="n">${name}</div><span class="l">${b.site ? siteName(b) : b.kind === 'town' ? 'Town · Level ' + b.lvl : isDeco(b.kind) ? 'Decoration' : 'Level ' + b.lvl}</span></div><button class="x" data-act="close" title="Close (Esc)">×</button></div>`;
  h += `<div class="st ${st.t}"><i></i>${st.msg}</div>`;
  if (isGather(b.kind)) {
    const sp = LV.speed[b.lvl - 1] * (S.research.tools ? TOOL_BONUS : 1);
    h += `<div class="sec"><h4>Production</h4><div class="recipe">${gchip(K.out)}<span class="muted">every ${(K.time / sp).toFixed(1)}s</span></div>`;
    h += `<div class="row">${bar(b.prog, 'g')}</div>`;
    h += ratesHTML(b);
    h += `<div class="muted">${K.dep ? `${DEP[K.dep].name}: ${depCount(b.kind, b.x, b.y)} tiles` : 'Works anywhere'}${K.seasonal ? ' · ' + (b.kind === 'dairy' ? 'stops' : 'half speed') + ' in winter' : ''}${K.season ? ' · summer and autumn only' : ''}${GOODS[K.out].perish ? ' · <b>spoils</b>' : ''}</div></div>`;
    h += `<div class="sec"><h4>Ready for pickup</h4><div class="row">${gdot(K.out)}${bar(b.out / prodCap(b))}<span class="v">${b.out} / ${prodCap(b)}</span></div></div>`;
  } else if (isMake(b.kind)) {
    const sp = LV.speed[b.lvl - 1] * (S.research.machinery ? TOOL_BONUS : 1);
    h += `<div class="sec"><h4>Recipe · ${(K.time / sp).toFixed(1)}s</h4><div class="recipe">${Object.entries(K.inp).map(([g, n]) => n + '× ' + gchip(g)).join('<span class="ar">+</span>')}<span class="ar">→</span>${gchip(K.out)}</div>`;
    h += `<div class="row">${bar(b.busy ? b.prog : 0, 'g')}</div>${ratesHTML(b)}`;
    const fr = feedRatio(b.kind); // point 98: clean ratios at equal level
    if (fr.length) h += `<div class="muted feed">At equal level: ${fr.map(f => feedText(b.kind, f)).join(' · ')}</div>`;
    h += `</div>`;
    h += `<div class="sec"><h4>Inputs</h4>` + Object.keys(K.inp).map(g => `<div class="row">${gdot(g)}${bar((b.inp[g] || 0) / inCap(b), 'b')}<span class="v">${Math.floor(b.inp[g] || 0)} / ${inCap(b)}</span></div>`).join('') + `</div>`;
    h += `<div class="sec"><h4>Ready for pickup</h4><div class="row">${gdot(K.out)}${bar(b.out / prodCap(b))}<span class="v">${b.out} / ${prodCap(b)}</span></div></div>`;
  } else if (b.kind === 'depot') {
    const trs = S.trucks.filter(t => t.depot === b.id);
    h += `<div class="sec"><h4>Trucks · ${trs.length} · carry ${truckCap(b)} each</h4><div class="tlist">` + trs.map((t, k) => {
      let s = 'Parked';
      if (t.state !== 'home') {
        const j = t.job, src = j && BY.get(j.src), dst = j && BY.get(j.dst);
        const nm = x => x ? (x.kind === 'town' ? TOWNS[x.town].name : KINDS[x.kind].name) : '?';
        if (t.route) s = rtTruckText(t) || s; // point 117
        else if (t.cargo && dst) s = `${gdot(t.cargo.g)}${t.cargo.n} ${GOODS[t.cargo.g].name} → ${nm(dst)}`;
        else if (j && src) s = `Picking up ${GOODS[j.g].name} at ${nm(src)}`;
        else s = 'Driving home';
      }
      if (t.broke > S.t) s = '🔧 Broken down · ' + s;
      return `<div class="tl"><span class="sw" style="background:${b.color}"></span>${s}</div>`;
    }).join('') + `</div></div>`;
    { const age = trs.length ? Math.max(...trs.map(vehAge)) : 0, c = renewTruckCost(b);
      const hp = depotHealth(b), worn = hp < .5;
      h += `<div class="sec"><h4>Fleet health · ${Math.round(hp * 100)}% · ${Math.floor(age)} days</h4><p class="muted" style="margin:0 0 6px">${worn ? 'Worn trucks break down now and then, more often as they age.' : `Trucks start breaking down below 50% health (after ${breakFrom()} days).`}</p><button class="btn ${worn ? '' : 'ghost'}" data-act="renew" ${S.money < c || c <= 0 ? 'disabled' : ''}>Repair all trucks · ${fmt(c)}</button></div>`; }
    if (b.net < 0) h += `<p class="muted">Connect the entrance to a road.</p>`;
    else {
      const seen = new Set();
      for (const o of netBuildings(b.net)) {
        if (isGather(o.kind) || isMake(o.kind)) seen.add(KINDS[o.kind].out);
        if (isMake(o.kind)) for (const g in KINDS[o.kind].inp) seen.add(g);
        if (o.kind === 'warehouse') for (const g in o.store) seen.add(g);
        if (isPort(o.kind)) for (const g in o.recv) seen.add(g);
      }
      const gl = Object.keys(GOODS).filter(g => seen.has(g) || (b.skip && b.skip[g]));
      if (S.research.reefer || b.reefer) h += `<div class="sec"><h4>Refrigerated trucks</h4>${b.reefer ? '<p class="muted">❄ Fitted. Fish and milk never spoil on these trucks.</p>' : `<p class="muted" style="margin:0 0 6px">Ordinary trucks can lose fish and milk on the road.</p><button class="btn" data-act="reefer" ${S.money < REEFER_COST ? 'disabled' : ''}>Refit with cold trucks · ${fmt(REEFER_COST)}</button>`}</div>`;
      if (gl.length) h += `<div class="sec"><h4>Goods this depot hauls</h4><p class="muted" style="margin:0 0 6px">Click to switch a good off, so these trucks leave it to other depots.</p><div class="gfilter">${gl.map(g => `<button data-act="skip" data-g="${g}" class="${b.skip && b.skip[g] ? 'off' : 'on'}">${gdot(g)}${GOODS[g].name}</button>`).join('')}</div></div>`;
      { // point 92: two service lists, pick up from / deliver to
        const side = (sd, title, none, some) => { const n = svcCount(b, sd), on = UIS.mode === 'assign' && UIS.assignSide === sd;
          return `<div class="svc ${sd}"><b>${title}</b> <span class="muted">${n ? some(n) : none}</span><div class="row" style="gap:6px;margin-top:4px"><button class="btn${on ? '' : ' ghost'}" data-act="assign" data-side="${sd}">${on ? 'Done choosing' : n ? 'Change' : 'Choose buildings'}</button>${n ? `<button class="btn ghost" data-act="unassign" data-side="${sd}">All</button>` : ''}</div></div>`; };
        { const RS = rtList().filter(r => r.dep === b.id); // point 117
          h += `<div class="sec"><h4>Truck routes</h4>${RS.length ? RS.map(r => `<div class="row"><i class="rsw" style="background:${r.col}"></i><a href="#" data-act="rtopen" data-id="${r.id}" style="flex:1">${r.name}</a><span class="muted">${r.n} truck${r.n === 1 ? '' : 's'}</span></div>`).join('') : '<p class="muted" style="margin:0 0 6px">Send some trucks round a fixed loop, e.g. Farm → Bakeries → Warehouse.</p>'}<button class="btn ghost" data-act="rtnew">New route from this depot</button></div>`; }
        h += `<div class="sec"><h4>Service area</h4>`
          + side('from', '⬆ Pick up from', 'every building', n => `only ${n} chosen (solid outline)`)
          + side('to', '⬇ Deliver to', 'every building', n => `only ${n} chosen (dashed outline)`) + `</div>`; }
      if (gl.length) h += `<div class="sec"><h4>Express good</h4><p class="muted" style="margin:0 0 6px">${b.express ? `⚡ These trucks take ${GOODS[b.express].name.toLowerCase()} jobs before anything else.` : 'Pick one good these trucks always haul first.'}</p><div class="gfilter xp">${gl.filter(g => !(b.skip && b.skip[g])).map(g => `<button data-act="express" data-g="${g}" class="${b.express === g ? 'sel' : ''}">${b.express === g ? '⚡' : ''}${gdot(g)}${GOODS[g].name}</button>`).join('')}</div></div>`;
    }
  } else if (b.kind === 'warehouse') {
    const keys = Object.keys(GOODS).filter(g => b.store[g] >= 1 || b.mode[g] != null || S.stats.made[g] > 0);
    { const L = netBuildings(b.net).filter(p => isPort(p.kind) && p.link); h += `<div class="sec"><h4>Transfer hub</h4><p class="muted" style="margin:0 0 6px">${b.hub ? `🔀 Stocks up on what the ${L.length} line${L.length === 1 ? '' : 's'} leaving these roads ask for, and hands it to the stations first.` : L.length ? 'Make this a hub: it keeps the goods your outgoing lines need ready, so they leave full.' : 'Hubs help once a station, dock or harbour with a line is on these roads.'}</p><button class="btn ${b.hub ? 'ghost' : ''}" data-act="hub">${b.hub ? 'Stop being a hub' : 'Make this a transfer hub'}</button></div>`; }
    h += `<div class="sec"><h4>Stored · ${Math.floor(sum(b.store))} / ${whCap(b)}</h4>`;
    if (!keys.length) h += '<p class="muted">Empty. Trucks bring surplus goods here when producers fill up.</p>';
    else h += `<p class="muted" style="margin:0 0 6px">Per good: <b>Off</b> ignore · <b>Surplus</b> take overflow · <b>Stock</b> keep ${15 * b.lvl} on hand.</p>` + keys.map(g => {
      const md = b.mode[g] != null ? b.mode[g] : 1;
      return `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v" style="min-width:24px">${Math.floor(b.store[g] || 0)}</span><span class="mini-seg">${['Off', 'Surplus', 'Stock'].map((t, k) => `<button data-act="mode" data-g="${g}" data-m="${k}" class="${md === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>`;
    }).join('');
    h += `</div>`;
  } else if (isPort(b.kind)) {
    const lt = KINDS[b.kind].link;
    if (b.link) {
      const L = S.links.find(l => l.id === b.link), P = linkStops(L), o = P.find(x => x && x !== b) || b, multi = P.length > 2, lowest = Math.min(...P.map(x => x.lvl));
      const req = Object.keys(b.req), sq = Object.keys(b.sendQ).filter(g => b.sendQ[g] >= 1), rv = Object.keys(b.recv).filter(g => b.recv[g] >= 1);
      h += `<div class="sec"><h4>${LINK_NAMES[lt]}</h4><div class="muted">${multi ? `${P.length} stops` : `Linked to the ${LINK_END[lt]} near ${nearTown(o)}`}. ${lt === 'pipe' ? `Liquids flow ${Math.round(DAY / PIPE_TIME * LV.vcap[lowest - 1])} a day ${multi ? 'from each pump' : 'each way'}` : `${LINK_VEH[lt]} carries ${linkCap(L)}${lt === 'rail' && staSpeed(L) > 1 ? ` and runs ${Math.round((staSpeed(L) - 1) * 100)}% faster (every stop level ${lowest})` : ''}`}${P.some(x => x.lvl !== lowest) ? ' (limited by the lowest-level stop — upgrade them all)' : ''}. Upkeep ${fmt(UPKEEP[lt] * (P.length - 1))}/day.</div>`;
      if (multi || (S.research.multistop && MULTI_TYPES.includes(lt))) {
        h += `<div class="route">${P.map((x, k) => `<div class="row"><span class="rs ${x === b ? 'me' : ''}">${k + 1}</span><span style="flex:1">${x === b ? '<b>This ' + LINK_END[lt] + '</b>' : nearTown(x)}${linkAt(L) === x && L.veh.state === 'wait' ? ' · ' + LINK_VEH[lt].toLowerCase() + ' here' : ''}</span>${multi ? `<button class="btn ghost" style="flex:none;width:auto;padding:2px 8px;font-size:11px" data-act="unstop" data-id="${x.id}">Remove stop</button>` : ''}</div>`).join('')}</div>`;
        if (isLineEnd(L, b) && MULTI_TYPES.includes(lt)) h += S.research.multistop ? `<button class="btn" data-act="extend">Add a stop after this one</button>` : '';
        if (canLoop(L)) h += L.loop ? `<div class="muted">Runs in a loop: after the last stop it goes straight back to the first.</div><button class="btn ghost" data-act="loop">Run back and forth instead</button>` : `<button class="btn ghost" data-act="loop">Run in a loop (last stop → first)</button>`;
      }
      h += `</div>`;
      const v = L.veh, at = linkAt(L), to = linkNext(L), cg = Object.keys(v.cargo).filter(g => v.cargo[g] >= 1);
      const where = v.state === 'go' ? `on the way to ${to === b ? 'this ' + LINK_END[lt] : nearTown(to)}` : `loading at ${at === b ? 'this ' + LINK_END[lt] : nearTown(at)}`;
      if (lt === 'pipe') { const fl = P.map((x, k) => v.flow && v.flow[k] && S.t - v.flow[k].t < 3 ? Object.assign({ from: x }, v.flow[k]) : null).filter(Boolean); h += `<div class="sec"><h4>Flowing</h4>${fl.length ? fl.map(f => `<div class="row">${gdot(f.g)}<span style="flex:1">${GOODS[f.g].name}</span>${multi ? `<span class="muted">${f.from === b ? 'from here' : nearTown(f.from)} → ${P[f.to] === b ? 'here' : P[f.to] ? nearTown(P[f.to]) : ''}</span>` : ''}</div>`).join('') : '<p class="muted">Nothing right now. Only liquids go through pipes: ' + liquids().map(g => GOODS[g].name.toLowerCase()).join(', ') + '.</p>'}</div>`; }
      else h += `<div class="sec"><h4>${LINK_VEH[lt]} · ${where}${eventOn('storm') && lt === 'sea' ? ' · held by the storm' : ''}</h4>${cg.length ? cg.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(v.cargo[g])}</span></div>`).join('') : '<p class="muted">Empty.</p>'}</div>`;
      if (lt === 'rail' && fuelOn()) h += `<div class="sec"><h4>Coal for the train</h4><div class="row">${gdot('coal')}<span style="flex:1">At this station</span><span class="v">${Math.floor(b.fuel || 0)} / ${FUEL_CAP}</span></div><div class="row">${gdot('coal')}<span style="flex:1">In the train’s tender</span><span class="v">${trainTank(v)} / ${TANK}</span></div><p class="muted">Each trip burns 1 coal. Trucks bring coal here; the train fills up at any stop that has some.</p></div>`;
      if (RENEW_LINK[L.type]) { const age = vehAge(v); h += `<div class="sec"><h4>${LINK_VEH[lt]} age · ${Math.floor(age)} days${v.broke > S.t ? ' · 🔧 broken down' : ''}</h4><p class="muted" style="margin:0 0 6px">${age >= AGE_OLD ? 'It breaks down now and then, more often as it ages.' : `Breakdowns start after ${AGE_OLD} days.`}</p><button class="btn ${age >= AGE_OLD ? '' : 'ghost'}" data-act="renewveh" ${S.money < RENEW_LINK[L.type] ? 'disabled' : ''}>Renew ${LINK_VEH[lt].toLowerCase()} · ${fmt(RENEW_LINK[L.type])}</button></div>`; }
      h += `<div class="sec"><h4>${multi ? 'The other stops need' : 'The other side needs'}</h4>${req.length ? req.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${b.req[g]}</span></div>`).join('') : '<p class="muted">Nothing right now.</p>'}</div>`;
      if (sq.length) h += `<div class="sec"><h4>Waiting to ship</h4>${sq.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(b.sendQ[g])}</span></div>`).join('')}</div>`;
      if (rv.length) h += `<div class="sec"><h4>Arrived</h4>${rv.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(b.recv[g])}</span></div>`).join('')}</div>`;
      h += `<div class="sec"><button class="btn ghost" data-act="unlink">Remove ${LINK_NAMES[lt].toLowerCase()} <small>+${fmt(refundOf(L.paid))}</small></button></div>`;
    } else {
      const txt = { rail: 'Lay rails to another station. Rails tunnel through mountains and bridge short stretches of water, but can’t climb cliffs.', sea: 'Open a ferry route to another harbour. Ferries are slow but carry a lot.', airship: 'Link this mast to another one up to 40 tiles away. Airships float over anything.', river: 'Open a barge line to another river dock on the same waters. Barges are slow and cheap and sail under bridges.', cable: 'String a cable to another cable car station up to 16 tiles away — straight over cliffs.', air: 'Link this airfield to another one. Planes fly anywhere, fast.', pipe: 'Lay a pipeline to another pump. Liquids (' + liquids().map(g => GOODS[g].name.toLowerCase()).join(', ') + ') flow through it non-stop, both ways. Pipes run underground like rails, but can’t cross cliffs or open sea.' }[lt];
      h += `<div class="sec"><p class="muted">${txt} Each side forwards whatever the other side’s network needs.</p>
        <button class="btn" data-act="link">Build ${LINK_NAMES[lt].toLowerCase()}</button></div>`;
    }
  } else if (b.kind === 'town' && b.site) h += siteHTML(b);
  else if (b.kind === 'town') {
    const T = TOWNS[b.town], maxL = townMaxLvl(b);
    if (b.lvl < maxL) h += `<div class="sec"><h4>Growth to level ${b.lvl + 1}</h4><div class="row">${bar(b.pts / lvlPts(b.lvl), 'g')}<span class="v">${Math.floor(b.pts)} / ${lvlPts(b.lvl)}</span></div><p class="muted" style="${growReady(b) ? '' : 'color:var(--bad);font-weight:800'}" title="A level ${b.lvl} town grows only with ${growNeed(b)} different wanted goods on its shelves${b.lvl < T.wants.length ? ' (goods you can\'t make yet don\'t count)' : ''}">${growReady(b) ? '✓' : '⏸'} Variety: ${growHave(b)} / ${growNeed(b)} different goods in stock</p></div>`;
    else h += `<div class="sec"><h4>Growth</h4><p class="muted">${T.name} is fully grown. ✨</p></div>`;
    { const ng = typeof neglectNote === 'function' ? neglectNote(b) : ''; if (ng) h += `<div class="sec"><p class="muted" style="color:var(--bad);font-weight:800">🏚 ${ng}</p></div>`; }
    h += `<div class="sec"><h4>Wants · shelf ${townCap(b)} each</h4>` + townWants(b).map(g => !wantOpen(b, g) ? `<div class="row locked" title="You can't make ${GOODS[g].name} yet, so it doesn't count against happiness">${gdot(g)}<span style="width:74px">${GOODS[g].name}</span><span class="v" style="flex:1;text-align:left">🔒 ${goodLockReq(g) ? 'needs ' + goodLockReq(g) : 'not available yet'}</span></div>` : `<div class="row" ${typeof fashionOf === 'function' && fashionOf(b) === g ? 'title="In fashion this season: pays more and grows the town faster"' : ''}>${gdot(g)}<span style="width:74px">${GOODS[g].name}${typeof fashionOf === 'function' && fashionOf(b) === g ? ' 👒' : ''}${typeof isSpec === 'function' && isSpec(b, g) ? ' <span title="' + specLabel(g) + ': pays more here">⭐</span>' : ''}</span>${bar((b.stock[g] || 0) / townCap(b), 'b')}<span class="v shelf" title="On the shelf / shelf size. Eats about ${fmtEat(townEatDay(b, g))} a day.">${Math.floor(b.stock[g] || 0)}/${townCap(b)}</span><span class="v eat" title="Eaten per day">−${fmtEat(townEatDay(b, g))}/d</span>${priceCell(b, g)}</div>`).join('') + `<p class="muted">Trucks only bring more when there is room on the shelf. Higher levels hold and eat more.</p></div>`;
    h += econTownHTML(b); if (typeof lateTownHTML === 'function') h += lateTownHTML(b);
    if (b.lvl < maxL) { const nw = townWantsAt(T, b.lvl + 1).filter(g => !townWants(b).includes(g)); if (nw.length) h += `<p class="muted">At level ${b.lvl + 1} it will also want ${nw.map(g => GOODS[g].name).join(', ')}.</p>`; }
    if (T.cold && townOpen(b)) { const r = frostReserve(b); if (r) h += `<div class="sec"><h4>Coal reserve for winter</h4><div class="row">${gdot('coal')}${bar(r.have / r.need, r.have < r.need * .6 ? '' : 'g')}<span class="v">${r.have} / ~${r.need}</span></div><p class="muted">Counts coal in town, in warehouses and at stations on Frostholm’s roads.</p></div>`; }
    const fe = S.events.filter(e => e.type === 'festival' && e.town === T.id);
    h += rivalTownHtml(b);
    if (fe.length) h += `<div class="sec evbox">🎉 <b>Festival!</b> ${GOODS[fe[0].g].name} sells for 50% more here today and goes three times as fast.</div>`;
    const L = LANDMARKS[T.id], ls = landmarkState(b);
    if (L && ls.st !== 'none') {
      h += `<div class="sec"><h4>Landmark · ${L.name}${ls.st === 'done' ? ' ★' : ''}</h4><p class="muted" style="margin:0 0 6px">${L.desc}</p>`;
      if (ls.st === 'done') h += `<p class="muted">Built. ${T.name} pays ${Math.round((LM_PRICE - 1) * 100)}% more and grows ${Math.round((LM_GROWTH - 1) * 100)}% faster.</p>`;
      else if (ls.st === 'building' && !(b.lm && b.lm.stage === 2)) h += Object.entries(L.goods).map(([g, n]) => `<div class="row">${gdot(g)}<span style="width:74px">${GOODS[g].name}</span>${bar((b.lm.got[g] || 0) / n, 'g')}<span class="v">${Math.floor(b.lm.got[g] || 0)}/${n}</span></div>`).join('') + `<p class="muted">Trucks deliver materials once the town’s own shelves are half full.</p>`;
      else {
        h += `<p class="muted">Costs ${fmt(L.cost)} plus ${Object.entries(L.goods).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ')}. When done: +${Math.round((LM_PRICE - 1) * 100)}% prices, +${Math.round((LM_GROWTH - 1) * 100)}% growth, +${LM_REP} reputation.</p>`;
        h += ls.st === 'ready' ? `<button class="btn" data-act="lm">Start building · ${fmt(L.cost)}</button>` : `<button class="btn" disabled>${ls.st === 'locked' ? '🔒 ' + ls.why : 'Need ' + fmt(L.cost - S.money) + ' more'}</button>`;
      }
      h += `</div>`;
    }
    // second landmark (level 4)
    const L2 = LANDMARKS2[T.id], l2 = landmark2State(b);
    if (L2 && l2.st !== 'none') {
      h += `<div class="sec"><h4>Second landmark · ${L2.name}${l2.st === 'done' ? ' ★★' : ''}</h4><p class="muted" style="margin:0 0 6px">${L2.desc}</p>`;
      if (l2.st === 'done') h += `<p class="muted">Built. ${T.name} pays another ${Math.round((LM2_PRICE - 1) * 100)}% more.</p>`;
      else if (l2.st === 'building') h += Object.entries(L2.goods).map(([g, n]) => `<div class="row">${gdot(g)}<span style="width:74px">${GOODS[g].name}</span>${bar((b.lm.got[g] || 0) / n, 'g')}<span class="v">${Math.floor(b.lm.got[g] || 0)}/${n}</span></div>`).join('');
      else {
        h += `<p class="muted">Costs ${fmt(L2.cost)} plus ${Object.entries(L2.goods).map(([g, n]) => n + ' ' + GOODS[g].name.toLowerCase()).join(', ')}. When done: +${Math.round((LM2_PRICE - 1) * 100)}% prices, +${LM2_REP} reputation.</p>`;
        h += l2.st === 'ready' ? `<button class="btn" data-act="lm">Start building · ${fmt(L2.cost)}</button>` : `<button class="btn" disabled>${l2.st === 'locked' ? '🔒 ' + l2.why : 'Need ' + fmt(L2.cost - S.money) + ' more'}</button>`;
      }
      h += `</div>`;
    }
    const cs = S.contracts.filter(c => c.town === T.id);
    if (cs.length) h += `<div class="sec"><h4>Contracts</h4>${cs.map(c => `<div class="row">${gdot(c.g)}<span style="flex:1">${GOODS[c.g].name}</span>${bar(c.got / c.n)}<span class="v">${c.got}/${c.n}</span></div>`).join('')}</div>`;
    h += `<p class="muted">${S.stats.town[T.id] || 0} goods delivered so far. Prices ×${priceMult().toFixed(2)} at your reputation.</p>`;
  }
  h += econBuildingHTML(b); // workers, Kingsport market (econ.js)
  h += chainsHTML(b); // by-products, mail, waste, ice (chains.js)
  // conveyor belts
  if (b.kind !== 'town' && (beltSrcOk(b) || beltsOf(b).length) && (S.research.conveyors || beltsOf(b).length)) {
    const bl = beltsOf(b), nm = x => x ? (x.kind === 'town' ? TOWNS[x.town].name : KINDS[x.kind].name) : '?';
    h += `<div class="sec"><h4>Conveyor belts</h4>${bl.map(l => { const out = l.a === b.id, o = BY.get(out ? l.b : l.a); return `<div class="row"><span style="flex:1">${out ? '→' : '←'} ${nm(o)}${l.g ? ' · ' + gdot(l.g) + GOODS[l.g].name : ''}${beltRunning(l) ? '' : ' <span class="muted">(idle)</span>'}</span><button class="btn ghost" style="flex:none;width:auto;padding:3px 9px;font-size:11.5px" data-act="unbelt" data-id="${l.id}">Remove</button></div>`; }).join('')}`;
    if (beltSrcOk(b) && S.research.conveyors) h += `${bl.length ? '' : `<p class="muted" style="margin:0 0 6px">Moves ${Math.round(DAY / beltTime(b))} goods a day (more when this building is upgraded) to a building up to ${BELT_MAX} tiles away, no trucks needed.</p>`}<button class="btn" data-act="belt">Build conveyor belt</button>`;
    h += `</div>`;
  }
  // point 116: a workshop can take inputs at its entrance and hand out goods at a separate exit
  if (canExit(b)) {
    const on = UIS.mode === 'exit' && UIS.exitFor === b.id;
    h += `<div class="sec"><h4>Entrances</h4>${hasExit(b)
      ? `<p class="muted" style="margin:0 0 6px">⬇ Inputs arrive at the entrance, ⬆ goods leave from the exit. Each can join its own road.</p><div class="row" style="gap:6px"><button class="btn${on ? '' : ' ghost'}" data-act="exit">${on ? 'Cancel' : 'Move exit'}</button><button class="btn ghost" data-act="unexit">One shared entrance</button></div>`
      : `<p class="muted" style="margin:0 0 6px">One entrance for inputs and goods. Add an exit to collect the goods on another side or road.</p><button class="btn${on ? '' : ' ghost'}" data-act="exit">${on ? 'Cancel' : 'Add a separate exit'}</button>`}</div>`;
  }
  // priority (for anything trucks deliver to)
  if (isMake(b.kind) || b.kind === 'town' || b.kind === 'warehouse' || (isPort(b.kind) && b.link)) {
    if (b.kind !== 'town' || townOpen(b)) h += `<div class="sec"><h4>Delivery priority</h4><div class="seg3">${['Low', 'Normal', 'High'].map((t, k) => `<button data-act="prio" data-p="${k - 1}" class="${(b.prio || 0) === k - 1 ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
  }
  // upgrade
  if (b.kind !== 'town') {
    if (isDeco(b.kind)) { /* tree belts don't level up */ }
    else if (b.lvl < maxLvl(b.kind)) {
      const c = upCost(b.kind, b.lvl);
      let eff = '';
      if (b.kind === 'depot') eff = `+${LV.trucks[b.lvl] - LV.trucks[b.lvl - 1]} trucks` + (DEP_LV.capAdd[b.lvl] > DEP_LV.capAdd[b.lvl - 1] ? ` · +${DEP_LV.capAdd[b.lvl] - DEP_LV.capAdd[b.lvl - 1]} load per truck · loads ${Math.round((1 - DEP_LV.load[b.lvl] / DEP_LV.load[b.lvl - 1]) * 100)}% faster · ${Math.round((DEP_LV.speed[b.lvl] / DEP_LV.speed[b.lvl - 1] - 1) * 100)}% faster trucks` : '');
      else if (b.kind === 'warehouse') eff = `Storage ${whCap(b)} → ${LV.wcap[b.lvl]}`;
      else if (b.kind === 'survey') eff = `Surveys ${SURVEY_RS[b.lvl - 1]} → ${SURVEY_RS[b.lvl]} tiles · ${Math.round((LV.speed[b.lvl] / LV.speed[b.lvl - 1] - 1) * 100)}% faster`; // point 101: no storage
      else if (isPort(b.kind)) eff = `${LINK_PLURAL[KINDS[b.kind].link]} carry ${Math.round(LV.vcap[b.lvl] * 100)}% once ${b.lvl >= 3 ? 'every stop is' : 'both ends are'} level ${b.lvl + 1}` + (b.kind === 'station' && STA_LV.speed[b.lvl] > STA_LV.speed[b.lvl - 1] ? ` and run ${Math.round((STA_LV.speed[b.lvl] / STA_LV.speed[b.lvl - 1] - 1) * 100)}% faster · trains load here ${Math.round((1 - STA_LV.load[b.lvl] / STA_LV.load[b.lvl - 1]) * 100)}% quicker` : ''); // point 103
      else eff = `Works ${LV.speed[b.lvl] / LV.speed[b.lvl - 1] === 1.5 ? '50%' : '33%'} faster · stores ${LV.cap[b.lvl]}`;
      const blk = chainsUpBlock(b);
      const sp = b.lvl === 2 && specsFor(b);
      if (sp) h += `<div class="up"><p><b>Level 3:</b> ${eff} · upkeep +50% · pick a speciality</p>${Object.entries(sp).map(([k, o]) => `<button class="btn" style="margin-top:4px" data-act="up" data-spec="${k}" ${S.money < c || blk ? 'disabled' : ''}>${o.name}: ${o.desc} <small>${fmt(c)}</small></button>`).join('')}</div>`;
      else h += `<div class="up"><p><b>Level ${b.lvl + 1}:</b> ${eff} · upkeep +50%${blk ? '<br><span class="muted">' + blk + '</span>' : ''}</p><button class="btn" data-act="up" ${S.money < c || blk ? 'disabled' : ''}>Upgrade <small>${fmt(c)}</small></button></div>`;
    } else h += `<div class="up"><p><b>Max level.</b> This one is as good as it gets.</p></div>`;
    h += `<div class="sec"><button class="btn danger ${armDemolish ? 'armed' : ''}" data-act="demolish">${armDemolish ? 'Click again to demolish' : 'Demolish'} <small>+${fmt(refundOf(b.spent))}</small></button></div>`;
  }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function nearTown(b) {
  let best = null, bd = 1e9;
  for (const t of S.bld) if (t.kind === 'town') { const d = Math.hypot(t.x - b.x, t.y - b.y); if (d < bd) { bd = d; best = t; } }
  return best ? TOWNS[best.town].name : 'somewhere';
}
function initInspector() {
  const el = $('insp');
  el.addEventListener('pointerdown', () => inspHover = true);
  window.addEventListener('pointerup', () => setTimeout(() => inspHover = false, 0));
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const b = BY.get(UIS.sel); if (!b) return;
    const act = a.dataset.act;
    if (act === 'close') select(null);
    else if (act === 'workers') { e.preventDefault(); openStats('wk'); return; } // point 112
    else if (act === 'up') { if (upgradeBuilding(b, a.dataset.spec)) HOOK.toast(`${KINDS[b.kind].name} upgraded to level ${b.lvl}`); }
    else if (act === 'demolish') {
      if (!armDemolish) { armDemolish = 1; setTimeout(() => { armDemolish = 0; }, 2500); }
      else { const r = removeBuilding(b); HOOK.toast(`Demolished · +${fmt(r)}`); select(null); return; }
    } else if (act === 'link') { setMode('link'); UIS.linkType = KINDS[b.kind].link; UIS.linkFrom = b.id; UIS.sel = b.id; updateHint(); }
    else if (act === 'mode') { b.mode[a.dataset.g] = +a.dataset.m; HOOK.sound('click'); }
    else if (act === 'prio') { b.prio = +a.dataset.p; HOOK.sound('click'); }
    else if (act === 'reefer') { if (refitReefer(b)) { HOOK.toast('Depot refitted with refrigerated trucks', 'big'); HOOK.sound('build'); } }
    else if (act === 'skip') { b.skip = b.skip || {}; if (b.skip[a.dataset.g]) delete b.skip[a.dataset.g]; else { b.skip[a.dataset.g] = 1; if (b.express === a.dataset.g) b.express = null; } if (!Object.keys(b.skip).length) b.skip = null; HOOK.sound('click'); }
    else if (act === 'assign') { const sd = a.dataset.side === 'to' ? 'to' : 'from'; if (UIS.mode === 'assign' && UIS.assignSide === sd) { setMode('select'); select(b.id); } else { UIS.assignSide = sd; setMode('assign'); UIS.assignDep = b.id; select(b.id); updateHint(); } HOOK.sound('click'); }
    else if (act === 'unassign') { b[a.dataset.side === 'to' ? 'to' : 'from'] = null; if (UIS.mode === 'assign') { setMode('select'); select(b.id); } HOOK.sound('click'); }
    else if (act === 'rtnew') { e.preventDefault(); startNewRoute(b); return; } // point 117
    else if (act === 'rtopen') { e.preventDefault(); const R = rtById(+a.dataset.id); if (R) openRouteEditor(R, false); return; }
    else if (act === 'hub') { b.hub = b.hub ? 0 : 1; HOOK.sound('click'); }
    else if (act === 'express') { b.express = b.express === a.dataset.g ? null : a.dataset.g; HOOK.sound('click'); }
    else if (act === 'renew') { if (renewTrucks(b)) { HOOK.toast('Trucks repaired', 'big'); HOOK.sound('upgrade'); } }
    else if (act === 'renewveh') { const L = S.links.find(l => l.id === b.link); if (L && renewLinkVeh(L)) { HOOK.toast(`${LINK_VEH[L.type]} renewed`, 'big'); HOOK.sound('upgrade'); } }
    else if (act === 'exit') { if (UIS.mode === 'exit' && UIS.exitFor === b.id) setMode('select'); else { setMode('exit'); UIS.exitFor = b.id; } select(b.id); HOOK.sound('click'); return; }
    else if (act === 'unexit') { dropExit(b); HOOK.toast('Back to one shared entrance'); HOOK.sound('remove'); if (UIS.mode === 'exit') setMode('select'); select(b.id); return; }
    else if (act === 'belt') { setMode('belt'); UIS.beltFrom = b.id; UIS.sel = b.id; updateHint(); }
    else if (act === 'unbelt') { const l = S.belts.find(x => x.id === +a.dataset.id); if (l) { const r = removeBelt(l, true); HOOK.toast(`Belt removed · +${fmt(r)}`); HOOK.sound('remove'); } }
    else if (act === 'loop') { const L = lineOf(b); if (L) { const r = setLoop(L, !L.loop); if (r) err(r); else { HOOK.toast(L.loop ? 'The line now runs in a loop' : 'The line now runs back and forth'); HOOK.sound('click'); } } }
    else if (act === 'extend') { setMode('link'); UIS.linkType = KINDS[b.kind].link; UIS.linkFrom = b.id; UIS.sel = b.id; updateHint(); }
    else if (act === 'unstop') { const L = S.links.find(l => l.id === b.link), x = BY.get(+a.dataset.id); if (L && x) { const m0 = S.money, why = removeStop(L, x); if (why) err(why); else { const d = S.money - m0; HOOK.toast(`Stop removed${d ? ' · ' + (d > 0 ? '+' : '−') + fmt(Math.abs(d)) : ''}`); HOOK.sound('remove'); } } }
    else if (act === 'lm') { if (startLandmark(b)) select(b.id); }
    else if (act === 'unlink') { const r = removeLink(S.links.find(l => l.id === b.link)); HOOK.toast(`${LINK_NAMES[KINDS[b.kind].link] || 'Line'} removed · +${fmt(r || 0)}`); HOOK.sound('remove'); }
    renderInspector(true);
  });
}

const fmtEat = x => x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
// ---------- chapter card ----------
// starts folded to the next goal; a click on the card shows every goal (choice kept in localStorage)
let goalCollapsed = (() => { try { return localStorage.getItem('lh_goalOpen') !== '1'; } catch (e) { return true; } })();
const goalMoreHTML = n => n > 1 ? `<div class="gmore">${goalCollapsed ? `Show all ${n} goals ▾` : 'Show less ▴'}</div>` : '';
function renderGoal() {
  const el = $('goal');
  let h;
  if (S.won) h = `<div class="k"><span>${isFree() ? 'Free play complete' : S.chal ? 'Challenge won' : 'Campaign complete'}</span><span>${starStr(totalStars())}</span></div><div class="t">The whole realm is thriving 🎉</div><div class="h">${isFree() ? 'Every town is grown and every landmark stands. Keep going as long as you like.' : 'Keep playing, or switch to free play from the menu for new goals.'}</div>`;
  else if (isFree()) {
    const doneN = FREE_GOALS.filter((_, i) => S.cdone[i]).length;
    h = `<div class="k"><span>Free play${S.rival ? ' · rival: ' + RIVAL : ''}</span><span>no deadline</span></div>`;
    h += `<div class="row" style="margin:4px 0 8px">${bar(doneN / FREE_GOALS.length, 'g')}<span class="v">${doneN} / ${FREE_GOALS.length}</span></div>`;
    const firstOpen = FREE_GOALS.findIndex((_, i) => !S.cdone[i]);
    h += '<div class="gl">' + FREE_GOALS.map((G, i) => {
      const done = S.cdone[i], p = done ? G.n : Math.min(G.p(), G.n);
      if (goalCollapsed && i !== firstOpen) return '';
      return `<div class="gi ${done ? 'done' : ''} ${i === firstOpen ? 'cur' : ''}"><i></i><span class="gt">${G.t}</span>${!done ? `<span class="gp">${Math.floor(p)}/${G.n}</span>` : ''}</div>` + (i === firstOpen && !goalCollapsed ? `<div class="h">${G.h}</div>` : '');
    }).join('') + '</div>' + goalMoreHTML(FREE_GOALS.length);
  } else {
    const C = chapDef(), left = chapterDaysLeft(), urgent = S.chal && left < 5;
    // point 125: chapters have no time limit; the card shows the day and, while it can still be won, the Early star's par time
    const when = S.chal ? (left > 0 ? Math.ceil(left) + ' days left' : 'overdue') : `day ${Math.floor((S.t - S.chT0) / DAY) + 1}`;
    const doneN = C.goals.filter((_, i) => S.cdone[i]).length;
    h = `<div class="k"><span>${S.chal ? 'Challenge' : `Chapter ${S.chapter} of ${CHAPTERS.length}`} · ${C.name}</span><span class="${urgent ? 'late' : ''}" title="${S.chal ? '' : 'No time limit. Finish within ' + Math.max(0, Math.floor(S.deadline - curDiff().early)) + ' days for the Early star.'}">${when}</span></div>`;
    h += `<div class="row" style="margin:4px 0 8px">${bar(doneN / C.goals.length, 'g')}<span class="v">${doneN} / ${C.goals.length}</span></div>`;
    if (typeof condLineHTML === 'function') h += condLineHTML();
    const firstOpen = C.goals.findIndex((_, i) => !S.cdone[i]);
    h += '<div class="gl">' + C.goals.map((G, i) => {
      const done = S.cdone[i], p = done ? G.n : Math.min(G.p(), G.n);
      if (goalCollapsed && i !== firstOpen) return '';
      return `<div class="gi ${done ? 'done' : ''} ${i === firstOpen ? 'cur' : ''}"><i></i><span class="gt">${G.t}</span>${!done && G.n > 1 ? `<span class="gp">${Math.floor(p)}/${G.n}</span>` : ''}</div>` + (i === firstOpen && !goalCollapsed ? `<div class="h">${G.h}</div>` : '');
    }).join('') + '</div>' + roadGoalHTML() + goalMoreHTML(C.goals.length); // bonus road goal (point 73)
  }
  if (S.events.length) h += `<div class="evs">${S.events.map(eventChip).join('')}</div>`;
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
  el.classList.toggle('collapsed', goalCollapsed);
  placeGoal(el);
}
// point 82: the chapter card sits in the top bar, in the gap between the reputation box and the time controls.
// When that gap is too narrow, the stylesheet's own placement (centred, or below the bar) applies.
function placeGoal(el) {
  const L = $('topL'), R = $('topR');
  if (!L || !R || document.body.classList.contains('photo')) return;
  const a = L.getBoundingClientRect().right + 12, b = R.getBoundingClientRect().left - 12, room = b - a;
  if (room >= 300) {
    const w = Math.min(document.body.classList.contains('compact') ? 400 : 460, room), x = Math.round(a + (room - w) / 2), top = Math.round(L.getBoundingClientRect().top) + 'px';
    if (el._px !== x + ':' + w + ':' + top) { el._px = x + ':' + w + ':' + top; Object.assign(el.style, { top, left: x + 'px', width: w + 'px', transform: 'none', minWidth: '0' }); }
  } else if (el._px) { el._px = ''; Object.assign(el.style, { top: '', left: '', width: '', transform: '', minWidth: '' }); }
}
const starStr = n => '★'.repeat(n) + '☆'.repeat(Math.max(0, (n > 3 ? 15 : 3) - n));
const totalStars = () => S.stars.reduce((a, st) => a + (st ? st.reduce((x, y) => x + y, 0) : 0), 0);
// point 11: say how much harder this chapter is than the first
const diffNoteHTML = C => { const d = C.diff; if (!d || d.cons <= 1) return ''; const pc = x => Math.round((x - 1) * 100); return ` Towns now use goods ${pc(d.cons)}% faster, upkeep is ${pc(d.upkeep)}% higher and the Early star's par time is ${d.early} days shorter.`; };
const starsHTML = st => st ? st.map((x, i) => `<span class="star ${x ? 'on' : ''}" title="${STAR_NAMES[i]}">★</span>`).join('') : '<span class="muted">—</span>';

// ---------- contracts ----------
// point 114: the card starts collapsed (one short row per contract or offer); the header expands all,
// a click on a short row expands just that one. The header choice is kept in localStorage (lh_conOpen).
let conAll = (() => { try { return localStorage.getItem('lh_conOpen') === '1'; } catch (e) { return false; } })();
const conOpen = new Set();
function renderContracts() {
  const el = $('contracts');
  if (!S.offers.length && !S.contracts.length) { if (!el.classList.contains('hidden')) { el.classList.add('hidden'); el._h = ''; } return; }
  el.classList.remove('hidden');
  const live = new Set([...S.contracts, ...S.offers].map(c => c.id));
  for (const id of conOpen) if (!live.has(id)) conOpen.delete(id);
  const nA = S.contracts.length, nO = S.offers.length;
  const sum = [nA ? `${nA} active` : '', nO ? `${nO} offer${nO > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  let h = `<h4 data-ctog title="${conAll ? 'Show less' : 'Show every contract in full'}"><span>Contracts</span><span class="cs">${sum}</span><span class="tg">${conAll ? 'Less ▴' : 'All ▾'}</span></h4>`;
  const full = c => conAll || conOpen.has(c.id);
  const fold = c => conAll ? '' : `<span class="fold" data-cx="${c.id}" title="Show less">▴</span>`;
  const tags = c => (c.relief ? '🚑' : '') + (c.chain ? '📜' : '');
  for (const c of S.contracts) {
    const left = (c.due - S.t) / DAY, lt = left > 1 ? Math.ceil(left) + ' days' : Math.max(0, Math.round(left * 24)) + ' h';
    if (!full(c)) {
      h += `<div class="ct mini" data-cx="${c.id}" title="Click for details"><div class="r1">${gdot(c.g)}<b>${c.got}/${c.n} ${GOODS[c.g].name}</b>${tags(c)}<span class="to">→ ${townName(c.town)}</span><span class="tl ${left < 1 ? 'late' : ''}">${lt}</span><span class="ex">▾</span></div>${bar(c.got / c.n, 'g')}</div>`;
      continue;
    }
    h += `<div class="ct"><div class="r1">${gdot(c.g)}<b>${c.n} ${GOODS[c.g].name}</b><span class="to">→ ${townName(c.town)}</span>${fold(c)}</div><div class="row">${bar(c.got / c.n, 'g')}<span class="v">${c.got}/${c.n}</span></div><div class="r2"><span class="${left < 1 ? 'late' : ''}">${lt} left</span><span class="rw">+${fmt(c.reward)} · +${c.relief ? RELIEF_REP : 5} rep</span></div>${c.relief ? '<div class="fine">🚑 Relief load after a disaster</div>' : ''}${c.chain ? `<div class="fine">📜 ${chainLabel(c)}</div>` : ''}${S.rival && c.rvRate ? `<div class="row rv"><span class="rn">${RIVAL}</span>${bar((c.rv || 0) / c.n)}<span class="v">${Math.floor(c.rv || 0)}/${c.n}</span></div>` : ''}</div>`;
  }
  for (const o of S.offers) {
    if (!full(o)) {
      h += `<div class="ct offer mini" data-cx="${o.id}" title="Click for details"><div class="r1">${gdot(o.g)}<b>${o.n} ${GOODS[o.g].name}</b>${tags(o)}<span class="to">→ ${townName(o.town)}</span><span class="rw">+${fmt(o.reward)}</span><button class="btn sm" data-acc="${o.id}" title="Accept (${o.days} days)">✓</button><button class="btn ghost sm" data-dec="${o.id}" title="Decline">✕</button></div></div>`;
      continue;
    }
    h += `<div class="ct offer"><div class="r1">${gdot(o.g)}<b>${o.n} ${GOODS[o.g].name}</b><span class="to">→ ${townName(o.town)}</span>${fold(o)}</div><div class="r2"><span>within ${o.days} days</span><span class="rw">+${fmt(o.reward)}</span></div><div class="r3"><button class="btn" data-acc="${o.id}">Accept</button><button class="btn ghost" data-dec="${o.id}">Decline</button></div>${o.chain ? `<div class="fine">📜 ${chainLabel(o)}</div>` : ''}<div class="fine">Failing costs 7 reputation.${S.rival && o.rivalAt ? ` ${RIVAL} will grab it in ${Math.max(1, Math.round((o.rivalAt - S.t) / DAY * 24))} h.` : ''}</div></div>`;
  }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}

// ---------- research modal ----------
function openResearch() {
  const m = $('modal'); if (isBlocking()) return; m.classList.remove('hidden'); m.dataset.kind = 'research';
  renderResearch(true);
}
// research screen as a tech tree (45.G6): chapters are columns, cards show what they unlock,
// lines join a research to the ones that need it, and a fresh research pops
let resJust = null;
function researchIcons(r) {
  const ks = Object.keys(KINDS).filter(k => KINDS[k].req === r.id && THUMB[k]).slice(0, 3);
  if (ks.length) return ks.map(k => `<img src="${THUMB[k]}" alt="" title="${KINDS[k].name}">`).join('');
  const g = Object.keys(GOODS).find(g => r.id === g || r.name.toLowerCase().includes(GOODS[g].name.toLowerCase()));
  if (g) return `<i class="gd big" data-g="${g}"></i>`;
  return `<span class="ri">${/truck|lorr/i.test(r.name) ? '🚚' : /train|rail/i.test(r.name) ? '🚂' : /ship|ferr|boat|barge/i.test(r.name) ? '⛴' : /plane|air|jet/i.test(r.name) ? '✈' : /road|tunnel|bridge|highway/i.test(r.name) ? '🛣' : '⚙'}</span>`;
}
// research buttons: what a card shows for its state (money only changes 'ready' / 'poor')
function researchBtn(r, st) {
  if (st.st === 'ready') return `<button class="btn" data-r="${r.id}">Research</button>`;
  if (st.st === 'poor') return `<button class="btn" disabled>Need ${fmt(r.cost - S.money)} more</button>`;
  if (st.st === 'locked') return `<button class="btn" disabled>🔒 ${st.why}</button>`;
  return '';
}
function renderResearch(force) {
  const m = $('modal'); if (m.classList.contains('hidden') || m.dataset.kind !== 'research') return;
  if (force && !m.querySelector('.rsheet')) m._h = ''; // another screen was showing in the modal
  const done = RESEARCH.filter(r => S.research[r.id]).length;
  // the layout key leaves out everything that only depends on money, so a delivery (money changes) patches
  // the open screen in place instead of rebuilding it: rebuilding replayed the pop-in and redrew every card
  const MONEY = '\u0000$\u0000';
  let h = `<div class="sheet panel rsheet"><div class="ih"><div><h2>Research</h2><div class="sub">Upgrades for your whole company. You have <b class="rmoney">${MONEY}</b> · ${done} of ${RESEARCH.length} done. New topics open with each chapter.</div></div><button class="x" data-act="close">×</button></div>`;
  h += `<div class="rlegend"><span class="rlg rlg-ready">Ready</span><span class="rlg rlg-poor">Too expensive</span><span class="rlg rlg-locked">Locked</span><span class="rlg rlg-done">Done</span></div>${researchNav()}<div class="rtree"><svg class="rlines"></svg>`;
  CHAPTERS.forEach((C, ci) => {
    if (!RESEARCH.some(r => r.ch === ci + 1)) return;
    const lock = ci + 1 > S.chapter && !isFree(), cur = ci + 1 === S.chapter && !isFree();
    h += `<div class="era ${lock ? 'lockd' : ''} ${cur ? 'cur' : ''}"><h3><b>${ci + 1}</b> ${C.name}${lock ? ' 🔒' : ''}${!isFree() && S.stars[ci] ? ' <span class="stars">' + starsHTML(S.stars[ci]) + '</span>' : ''}</h3>`;
    for (const r of RESEARCH.filter(r => r.ch === ci + 1)) {
      const st = researchState(r), buy = st.st === 'ready' || st.st === 'poor';
      h += `<div class="rc ${buy ? MONEY : st.st} ${resJust === r.id ? 'just' : ''}" data-rid="${r.id}"${r.needs ? ` data-needs="${r.needs}"` : ''}><span class="badge"></span><div class="rico">${researchIcons(r)}</div><div class="n"><span>${r.name}</span>${st.st !== 'done' ? `<span class="cost">${fmt(r.cost)}</span>` : ''}</div><p>${r.desc}</p>`;
      h += buy ? MONEY : researchBtn(r, st);
      h += `</div>`;
    }
    h += `</div>`;
  });
  h += `</div></div>`;
  h = h.replace(/<button class="go" data-rjump="ready"[^>]*>[^<]*<\/button>/, MONEY); // "Ready now (n)" depends on money too
  if (m._h !== h) {
    const tree = m.querySelector('.rtree'), sx = tree ? tree.scrollLeft : null, sy = tree ? tree.scrollTop : 0;
    m.innerHTML = h.split(MONEY).join(''); m._h = h; m._rs = {};
    const go = document.createElement('button'); go.className = 'go'; go.dataset.rjump = 'ready';
    m.querySelector('.rnav .pad').after(go);
    const t2 = m.querySelector('.rtree');
    if (sx != null) { t2.scrollLeft = sx; t2.scrollTop = sy; }
    else { const c = t2.querySelector('.era.cur'); if (c) t2.scrollLeft = Math.max(0, c.offsetLeft - 20); }
    drawResearchLines(); setTimeout(drawResearchLines, 320); // again once the sheet's pop-in animation is over
  }
  researchPatch(m);
}
// fills in the money-dependent bits; only touches what actually changed
function researchPatch(m) {
  const rs = m._rs || (m._rs = {}), set = (k, v, f) => { if (rs[k] !== v) { rs[k] = v; f(v); } };
  set('$', fmt(S.money), v => { m.querySelector('.rmoney').innerHTML = v; });
  const ready = RESEARCH.filter(r => researchState(r).st === 'ready').length;
  set('go', ready, n => { const g = m.querySelector('.rnav [data-rjump="ready"]'); g.disabled = !n; g.textContent = n ? `Ready now (${n})` : 'Nothing ready'; });
  for (const r of RESEARCH) {
    const st = researchState(r); if (st.st !== 'ready' && st.st !== 'poor') continue;
    const card = m.querySelector(`.rc[data-rid="${r.id}"]`); if (!card) continue;
    set('c' + r.id, researchBtn(r, st), html => {
      card.classList.toggle('ready', st.st === 'ready'); card.classList.toggle('poor', st.st === 'poor');
      const old = card.querySelector(':scope > .btn'); if (old) old.outerHTML = html; else card.insertAdjacentHTML('beforeend', html);
    });
  }
}
// point 76: ways to move around the tree: arrow pad, chapter jumps, "ready now", arrow keys / WASD, drag, wheel
function researchNav() {
  const chs = CHAPTERS.map((C, i) => i + 1).filter(c => RESEARCH.some(r => r.ch === c));
  const ready = RESEARCH.filter(r => researchState(r).st === 'ready').length;
  return `<div class="rnav"><div class="pad"><button data-rpan="l" title="Left (← or A)">◀</button><button data-rpan="u" title="Up (↑ or W)">▲</button><button data-rpan="d" title="Down (↓ or S)">▼</button><button data-rpan="r" title="Right (→ or D)">▶</button></div>`
    + `<button class="go" data-rjump="ready" ${ready ? '' : 'disabled'}>${ready ? `Ready now (${ready})` : 'Nothing ready'}</button><span class="hint">Arrow keys, WASD, drag or wheel to move</span>`
    + `<div class="chs">${chs.map(c => `<button data-rjump="${c}" class="${c === S.chapter && !isFree() ? 'cur' : ''}" title="Chapter ${c}: ${CHAPTERS[c - 1].name}">${c}</button>`).join('')}</div></div>`;
}
function researchPan(dir) {
  const t = document.querySelector('#modal .rtree'); if (!t) return;
  const col = (t.querySelector('.era') || { offsetWidth: 230 }).offsetWidth + 26, row = Math.max(120, t.clientHeight * .6);
  const d = { l: [-col, 0], r: [col, 0], u: [0, -row], d: [0, row] }[dir]; if (!d) return;
  t.scrollBy({ left: d[0], top: d[1], behavior: 'smooth' });
}
function researchJump(what) {
  const t = document.querySelector('#modal .rtree'); if (!t) return;
  let el = null;
  if (what === 'ready') { const rs = [...t.querySelectorAll('.rc.ready')]; if (!rs.length) return; researchJump.k = researchJump.k == null ? 0 : (researchJump.k + 1) % rs.length; el = rs[researchJump.k] || rs[0]; } // each press goes to the next one
  else { const c = CHAPTERS[+what - 1]; el = [...t.querySelectorAll('.era')].find(e => (e.querySelector('h3 b') || {}).textContent === String(+what)); if (!c || !el) return; }
  const a = el.getBoundingClientRect(), b = t.getBoundingClientRect();
  t.scrollTo({ left: Math.max(0, t.scrollLeft + a.left - b.left - 20), top: what === 'ready' ? Math.max(0, t.scrollTop + a.top - b.top - 60) : 0, behavior: 'smooth' });
  if (what === 'ready') { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}
function initResearchNav() {
  const m = $('modal');
  m.addEventListener('click', e => {
    if (m.dataset.kind !== 'research') return;
    const p = e.target.closest('[data-rpan]'); if (p) { researchPan(p.dataset.rpan); return; }
    const j = e.target.closest('[data-rjump]'); if (j) { HOOK.sound('click'); researchJump(j.dataset.rjump); }
  });
  // arrow keys / WASD move the tree instead of the map while it is open
  window.addEventListener('keydown', e => {
    if (m.dataset.kind !== 'research' || m.classList.contains('hidden') || e.target.tagName === 'INPUT') return;
    const d = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' }[e.key.toLowerCase()];
    if (!d) return;
    e.preventDefault(); e.stopImmediatePropagation(); researchPan(d);
  }, true);
  // drag the empty parts of the tree to pan
  let drag = null;
  m.addEventListener('mousedown', e => {
    const t = e.target.closest('.rtree'); if (!t || m.dataset.kind !== 'research' || e.button !== 0 || e.target.closest('button')) return;
    drag = { t, x: e.clientX, y: e.clientY, sl: t.scrollLeft, st: t.scrollTop, moved: 0 };
  });
  window.addEventListener('mousemove', e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = 1; drag.t.classList.add('drag'); drag.t.scrollLeft = drag.sl - dx; drag.t.scrollTop = drag.st - dy;
  });
  window.addEventListener('mouseup', () => { if (drag) { drag.t.classList.remove('drag'); drag = null; } });
  // a plain wheel scrolls down the column and, once there is nothing more below, on to the next chapters
  m.addEventListener('wheel', e => {
    const t = e.target.closest('.rtree'); if (!t || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const canY = e.deltaY > 0 ? t.scrollTop + t.clientHeight < t.scrollHeight - 1 : t.scrollTop > 0;
    if (!canY) { t.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
}
// curved lines from each research to the ones that need it, in the tree's own coordinates
function drawResearchLines() {
  const tree = document.querySelector('#modal .rtree'); if (!tree) return;
  const svg = tree.querySelector('.rlines'), T = tree.getBoundingClientRect();
  svg.setAttribute('width', tree.scrollWidth); svg.setAttribute('height', tree.scrollHeight);
  let p = '';
  tree.querySelectorAll('.rc[data-needs]').forEach(c => {
    const a = tree.querySelector(`.rc[data-rid="${c.dataset.needs}"]`); if (!a) return;
    const A = a.getBoundingClientRect(), B = c.getBoundingClientRect();
    const same = Math.abs(A.left - B.left) < 5;
    // only neighbours get a line; one across several chapters would cut through the cards between
    if (!same && B.left - A.right > A.width * 1.6) { if (c.querySelector('.rneed')) return; c.querySelector('.n span').insertAdjacentHTML('beforeend', ` <i class="rneed" title="Needs ${RBYID[c.dataset.needs].name}">← ${RBYID[c.dataset.needs].name}</i>`); return; }
    const x1 = (same ? A.left + 14 : A.right) - T.left + tree.scrollLeft, y1 = (same ? A.bottom - 6 : A.top + 26) - T.top + tree.scrollTop;
    const x2 = (same ? B.left + 14 : B.left) - T.left + tree.scrollLeft, y2 = (same ? B.top + 6 : B.top + 26) - T.top + tree.scrollTop;
    const cls = S.research[c.dataset.needs] ? 'on' : '';
    p += same ? `<path class="${cls}" d="M${x1} ${y1} C${x1 - 16} ${(y1 + y2) / 2} ${x2 - 16} ${(y1 + y2) / 2} ${x2} ${y2}"/>` : `<path class="${cls}" d="M${x1} ${y1} C${x1 + 30} ${y1} ${x2 - 30} ${y2} ${x2} ${y2}"/>`;
  });
  svg.innerHTML = p;
}
const isBlocking = () => { const k = $('modal').dataset.kind; return !$('modal').classList.contains('hidden') && (k === 'over'); };
// ---------- ledger (point 129: the Ledger tab of the merged Ledger and statistics screen, stats.js) ----------
function openLedger() { openStats('led'); }
function renderLedger() { renderStats(); }
// money cards for the Ledger tab; D = statDays() (the chosen range, ending with today so far)
function ledgerHTML(D) {
  const sumN = k => D.reduce((a, d) => a + (d[k] || 0), 0);
  const money = D.map(d => d.m != null ? d.m : 0), profit = D.map(d => d.inc - d.upk);
  const towns = S.bld.filter(b => b.kind === 'town');
  const rows = towns.map(b => {
    const T = TOWNS[b.town], open = townOpen(b), miss = open ? townWants(b).filter(g => !(b.stock[g] > 0)) : [];
    return `<tr class="${open ? '' : 'lk'}"><td><b>${T.name}</b>${lmDone(b) ? ' <span class="stars"><span class="star on">★</span></span>' : ''}</td><td>L${b.lvl}/${townMaxLvl(b)}</td><td class="n">${(S.stats.town[T.id] || 0).toLocaleString('en-US')}</td><td>${!open ? '🔒' : !b.served ? '<span class="muted">not served yet</span>' : miss.length ? miss.map(g => gdot(g) + GOODS[g].name).join(' ') : '<span class="ok">all in stock</span>'}</td></tr>`;
  }).join('');
  const sb = S.stats.spoilBy || {};
  let h = `<div class="lg">`;
  h += `<div class="lcard wide"><h4>Earned and upkeep <span class="key"><i style="background:#58a87a"></i>earned <i style="background:#e0765a"></i>upkeep <i style="background:#b9d9c4"></i>profit</span></h4>${svgChart(D, [{ v: D.map(d => d.inc), c: '#58a87a', name: 'earned', fmt }, { v: D.map(d => d.upk), c: '#e0765a', name: 'upkeep', fmt }], [{ v: profit, c: '#9fcbb0', name: 'profit', fmt }], { h: 100, fmt, label: 'Earned, upkeep and profit per day' })}</div>`;
  h += `<div class="lcard wide"><h4>Money in the bank</h4>${svgChart(D, [{ v: money, c: '#5b8fd1', name: 'money', fmt }], null, { h: 80, fmt, label: 'Money per day' })}</div>`;
  { const T = S.today || {}, fr = (S.t % DAY) / DAY; h += `<div class="lcard"><h4>Today so far <span class="key">${Math.round(fr * 100)}% of the day · live</span></h4><div class="kv"><span>Earned</span><b>${fmt(Math.round(T.inc || 0))}</b></div><div class="kv"><span>Upkeep at day end</span><b>${fmt(upkeepPerDay())}</b></div><div class="kv"><span>Goods delivered</span><b>${T.del || 0}</b></div><div class="kv"><span>Goods spoiled</span><b>${T.spoil || 0}</b></div>${T.toll ? `<div class="kv"><span>Tolls</span><b>${fmt(T.toll)}</b></div>` : ''}</div>`; } // point 109
  h += `<div class="lcard"><h4>In this range <span class="key">${D.length} day${D.length === 1 ? '' : 's'}</span></h4><div class="kv"><span>Earned</span><b>${fmt(sumN('inc'))}</b></div><div class="kv"><span>Upkeep</span><b>${fmt(sumN('upk'))}</b></div><div class="kv"><span>Profit</span><b>${fmt(sumN('inc') - sumN('upk'))}</b></div><div class="kv"><span>Goods delivered</span><b>${sumN('del').toLocaleString('en-US')}</b></div><div class="kv"><span>Goods spoiled</span><b>${sumN('spoil')}</b></div><div class="kv"><span>Tolls (long bridges, tunnels)</span><b>${fmt(sumN('toll'))}</b></div></div>`;
  h += loanHTML();
  h += `<div class="lcard"><h4>Losses, all time</h4><div class="kv"><span>Spoiled at producers</span><b>${sb.producers || 0}</b></div><div class="kv"><span>Spoiled in warehouses</span><b>${sb.warehouses || 0}</b></div><div class="kv"><span>Spoiled at stations</span><b>${sb.stations || 0}</b></div><div class="kv"><span>Spoiled on trucks</span><b>${sb.trucks || 0}</b></div><div class="kv"><span>Lost in transit</span><b>${S.stats.lost || 0}</b></div>${S.stats.robbed ? `<div class="kv"><span>· of which taken by bandits</span><b>${S.stats.robbed}</b></div>` : ''}${S.stats.declines ? `<div class="kv"><span>Towns shrunk from neglect</span><b>${S.stats.declines}</b></div>` : ''}<div class="kv"><span>Contracts done / failed</span><b>${S.stats.contractsDone} / ${S.stats.contractsFailed || 0}</b></div>${S.rival ? `<div class="kv"><span>Taken by ${RIVAL}</span><b>${S.rival.won}</b></div>` : ''}</div>`;
  h += finLedgerHTML();
  h += `<div class="lcard wide"><h4>Towns</h4><table class="lt"><tr><th>Town</th><th>Level</th><th class="n">Delivered</th><th>Short right now</th></tr>${rows}</table></div>`;
  return h + `</div>`;
}
// point 109: a panel that refreshes live (every second) keeps its .sheet element, so the pop-in animation
// plays once and the scroll position stays; only the contents change. h = '<div class="sheet ...">…</div>'.
function liveSheet(m, h) {
  if (m._h === h) return;
  const open = h.slice(0, h.indexOf('>') + 1), sh = m.firstElementChild;
  if (m._h && sh && m._open === open && m.childElementCount === 1) {
    const sc = [...sh.querySelectorAll('*')].filter(e => e.scrollTop || e.scrollLeft).map(e => [e.className, e.scrollTop, e.scrollLeft]);
    sh.innerHTML = h.slice(open.length, h.lastIndexOf('</div>'));
    for (const [c, t, l] of sc) { const e = c && typeof c === 'string' ? sh.querySelector('.' + c.trim().split(/\s+/).join('.')) : null; if (e) { e.scrollTop = t; e.scrollLeft = l; } }
  } else m.innerHTML = h;
  m._h = h; m._open = open;
}
// Esc and right-click: close the topmost open thing, one layer per press (point 86)
function closeTopUI() {
  if (photoOn) togglePhoto();
  else if (!$('modal').classList.contains('hidden') && $('modal').dataset.kind !== 'over') closeModal();
  else if (UIS.mode === 'link') { const id = UIS.linkFrom; setMode('select'); select(id); }
  else if (UIS.mode === 'belt') { const id = UIS.beltFrom; setMode('select'); select(id); }
  else if (UIS.mode === 'assign') { const id = UIS.assignDep; setMode('select'); select(id); }
  else if (UIS.mode === 'exit') { const id = UIS.exitFor; setMode('select'); select(id); }
  else if (!$('menu').classList.contains('hidden')) $('menu').classList.add('hidden');
  else if (UIS.mode === 'build') { setMode('select'); openCat = null; refreshDock(); } // the whole build selection closes at once
  else if (UIS.mode !== 'select') setMode('select');
  else if (openCat) { openCat = null; refreshDock(); }
  else if (UIS.sel || UIS.veh) select(null);
  else return false; // nothing was open
  return true;
}
function closeModal() {
  const m = $('modal');
  if (m.dataset.kind === 'over') return;
  const k = m.dataset.kind;
  m.classList.add('hidden'); m._h = ''; m.dataset.kind = '';
  if (k === 'chapter' && m._pan) { const [x, y] = m._pan; glideTo(x * TS, y * TS, .8); m._pan = null; }
}
function showModal(kind, html) { const m = $('modal'); m.classList.remove('hidden'); m.dataset.kind = kind; m._h = ''; m.innerHTML = html; }
function goalListHTML(C) { return `<div class="steps">${C.goals.map((G, i) => `<div class="step"><b class="n">${i + 1}</b><div><b>${G.t}.</b> ${G.h}</div></div>`).join('')}</div>`; }
function openWelcome(oldSave, rescued) {
  const C = CHAPTERS[0];
  showModal('welcome', `<div class="sheet panel welcome"><h2>Little Haulage</h2>${oldSave ? '<div class="sub"><b>New map, new campaign.</b> The realm has grown to ten regions, so saves from the old map can’t be loaded. Your company starts fresh.</div>' : ''}${rescued ? '<div class="sub"><b>Your saved game could not be opened by this version.</b> It is kept safe: after the next update, try Menu → Open rescued save.</div>' : ''}<div class="sub">A campaign in ten chapters across one big map. You run a young haulage company: towns need goods, and you build everything it takes to bring them.</div>${typeof storyWelcomeHTML === 'function' ? storyWelcomeHTML() : ''}
  <div class="steps">
   <div class="step"><b class="n">1</b><div><b>Gather & produce.</b> Place farms, pits and camps on resource patches; workshops turn raw goods into what towns want.</div></div>
   <div class="step"><b class="n">2</b><div><b>Haul.</b> A truck depot plus roads — trucks find work on their own. Later: trains, barges, ferries, cable cars and planes.</div></div>
   <div class="step"><b class="n">3</b><div><b>Keep your reputation.</b> Starved towns, failed contracts and debt cost reputation. At zero you lose the company.</div></div>
   <div class="step"><b class="n">4</b><div><b>Mind the seasons.</b> Every 4th season is winter: farms slow down, trucks crawl, fish and milk spoil if they wait.</div></div>
  </div>
  <button class="btn ghost wikibtn" data-wiki="start">📖 Open the wiki: every mechanic, good and building <kbd>H</kbd></button>
  <div class="sub" style="margin:0 0 6px"><b>Chapter 1 · ${C.name}</b> — ${C.intro}</div>${letterHTML(1)}
  <div class="sub keyhd"><b>Controls</b></div>
  <div class="keys"><span><kbd>Drag</kbd> pan</span><span><kbd>Wheel</kbd> zoom</span><span><kbd>Q</kbd> road</span><span><kbd>R</kbd> rotate</span><span><kbd>C</kbd> copy building</span><span><kbd>X</kbd> remove</span><span><kbd>U</kbd> research</span><span><kbd>L</kbd> ledger</span><span><kbd>T</kbd> statistics</span><span><kbd>E</kbd> event log</span><span><kbd>K</kbd> warnings</span><span><kbd>O</kbd> supply</span><span><kbd>M</kbd> map views</span><span><kbd>F</kbd> fleet</span><span><kbd>P</kbd> photo</span><span><kbd>H</kbd> wiki</span><span><kbd>Space</kbd> pause</span><span><kbd>Right-click</kbd> cancel</span></div>
  <button class="btn" data-act="close" style="height:48px;font-size:16px">Let’s go</button>${welcomeExtrasHTML()}</div>`);
}
HOOK.chapter = (n, bonus, stars) => {
  const C = CHAPTERS[n - 1];
  showModal('chapter', `<div class="sheet panel welcome"><div class="kick">Chapter ${n - 1} complete · +${fmt(bonus)} · +15 reputation</div>${stars ? `<div class="starrow">${stars.map((x, i) => `<div class="${x ? 'on' : ''}"><b>★</b>${STAR_NAMES[i]}</div>`).join('')}</div>` : ''}<h2>Chapter ${n} · ${C.name}</h2>${typeof storyChapterHTML === 'function' ? storyChapterHTML(n) : ''}<div class="sub">${C.intro}</div>${letterHTML(n)}${typeof condChoiceHTML === 'function' ? condChoiceHTML() : ''}${goalListHTML(C)}<div class="sub">No time limit: take as long as you like. Finish within <b>${C.days - (C.diff ? C.diff.early : 0)} days</b> for the Early star. A new region is now open on the map.${diffNoteHTML(C)}</div><button class="btn" data-act="close" style="height:48px;font-size:16px">Show me ${REGIONS[C.reg].name}</button></div>`);
  $('modal')._pan = chapterView(C.reg);
  refreshDock();
};
HOOK.gameOver = why => {
  SPEED = 0;
  showModal('over', `<div class="sheet panel welcome"><h2>Your company has folded</h2><div class="sub">Nobody trusts your haulage company anymore. The final straw: <b>${why}</b>.</div>${typeof storyOverHTML === 'function' ? storyOverHTML() : ''}
  <div class="steps"><div class="step"><b class="n">!</b><div>Reputation drops when towns you supply run short, contracts fail or you fall into debt. Warehouses and spare trucks help you ride out trouble.</div></div></div>
  <div class="r3"><button class="btn" data-act="retry">Retry chapter ${S.chapter}</button><button class="btn ghost" data-act="newc">New campaign</button></div></div>`);
};
HOOK.victory = () => {
  const total = Object.values(S.stats.del).reduce((a, b) => a + b, 0);
  const free = isFree();
  const starTable = free ? '' : `<div class="steps">${CHAPTERS.map((C, i) => `<div class="step"><b class="n">${i + 1}</b><div style="flex:1"><b>${C.name}</b></div><div class="stars">${starsHTML(S.stars[i])}</div></div>`).join('')}</div>`;
  showModal('victory', `<div class="sheet panel welcome"><div class="kick">${free ? 'Free play complete' : 'Campaign complete · ' + totalStars() + ' / ' + CHAPTERS.length * 3 + ' stars'}</div><h2>The realm is thriving 🎉</h2><div class="sub">${free ? 'Every town is fully grown and all ' + TOWNS.length + ' landmarks stand.' : 'All ten regions are linked by your roads, rails, barges, ferries, cable cars and planes.'}</div>${typeof storyEndHTML === 'function' ? storyEndHTML(free) : ''}
  ${starTable}
  <div class="steps"><div class="step"><b class="n">★</b><div><b>${total.toLocaleString('en-US')}</b> goods delivered in <b>${S.day}</b> days · reputation <b>${Math.round(S.rep)}</b> · ${S.stats.contractsDone} contracts fulfilled · ${S.stats.spoiled} goods spoiled</div></div></div>
  <div class="r3">${free ? '' : '<button class="btn" data-act="tofree">Continue in free play</button>'}<button class="btn ${free ? '' : 'ghost'}" data-act="close" style="height:44px">Keep playing</button></div></div>`);
};
function openFreeMenu() {
  showModal('free', `<div class="sheet panel welcome"><h2>Free play</h2><div class="sub">The whole map is open from day one, every research topic is available and there are no deadlines. Grow every town to its top level and raise all seven landmarks. This replaces your current game.</div>
  <div class="steps"><div class="step"><b class="n">⚑</b><div><b>Rival hauler.</b> ${RIVAL} competes for contracts: they snap up offers you leave lying around and race you to deliver accepted ones. Contracts pay 25% more to make up for it.</div></div></div>
  <div class="steps"><div class="step"><b class="n">🎲</b><div><b>Map.</b> <label><input type="radio" name="mapk" value="0"${WSEED ? '' : ' checked'}> The hand-made map</label> <label><input type="radio" name="mapk" value="1"${WSEED ? ' checked' : ''}> A generated map, seed <input id="seedIn" type="text" maxlength="24" size="10" value="${WSEED || randomSeed()}" style="font:inherit;width:9em"></label> <button class="btn ghost" data-act="seedRnd" style="height:28px;padding:0 10px">🎲 New</button><div class="h">The same seed always gives the same map: towns, deposits, rivers and coasts move, the regions stay. Words work as seeds too.${WSEED ? ' This game’s seed: <b>' + WSEED + '</b>.' : ''}</div></div></div></div>
  <div class="r3"><button class="btn" data-act="free0">Free play</button><button class="btn" data-act="free1">Free play with a rival</button><button class="btn ghost" data-act="close">Cancel</button></div></div>`);
}
function initModal() {
  $('modal').addEventListener('click', e => {
    if (e.target.id === 'modal') { if (['research', 'stats', 'wiki'].includes($('modal').dataset.kind)) closeModal(); return; }
    const a = e.target.closest('[data-act]');
    if (a && a.dataset.act === 'close') return closeModal();
    { const c = e.target.closest('[data-cond]'); if (c && typeof condPick === 'function' && condPick(c.dataset.cond)) { document.querySelectorAll('#modal [data-cond]').forEach(x => x.classList.toggle('on', x === c)); HOOK.sound('click'); return; } }
    if (a && extrasAct(a)) return; // challenges (extras.js)
    if (a && a.dataset.act === 'borrow') { borrow(+a.dataset.n); renderLedger(); renderTop(); return; }
    if (a && a.dataset.act === 'repay') { repay(); renderLedger(); renderTop(); return; }
    if (a && a.dataset.act === 'retry') { const m = $('modal'); m.dataset.kind = ''; closeModal(); FX.length = 0; select(null); setMode('select'); retryChapter(); setSpeed(1); saveGame(); focusChapter(); HOOK.toast(`Retrying chapter ${S.chapter}`, 'big'); return; }
    if (a && a.dataset.act === 'newc') { const m = $('modal'); m.dataset.kind = ''; closeModal(); setSpeed(1); startNew(); return; }
    if (a && a.dataset.act === 'seedRnd') { $('seedIn').value = randomSeed(); const g = document.querySelector('#modal input[name=mapk][value="1"]'); if (g) g.checked = true; return; }
    if (a && (a.dataset.act === 'free0' || a.dataset.act === 'free1')) { const gen = document.querySelector('#modal input[name=mapk]:checked'), seed = gen && gen.value === '1' ? seedOf($('seedIn').value) : 0; closeModal(); setSpeed(1); startNew('free', a.dataset.act === 'free1', seed); return; }
    if (a && a.dataset.act === 'tofree') { closeModal(); enterFreePlay(false); HOOK.toast('<b>Free play.</b> No deadlines — grow every town and build all seven landmarks.', 'big'); return; }
    const r = e.target.closest('[data-r]'); if (r) { if (doResearch(r.dataset.r)) { resJust = r.dataset.r; setTimeout(() => { resJust = null; }, 1200); } renderResearch(true); refreshDock(); updateHint(); }
  });
  $('contracts').addEventListener('click', e => {
    const a = e.target.closest('[data-acc]'), d = e.target.closest('[data-dec]');
    const tg = e.target.closest('[data-ctog]'), cx = e.target.closest('[data-cx]');
    if (a) { const id = +a.dataset.acc; acceptOffer(id); if (!a.closest('.mini')) conOpen.add(id); else conOpen.delete(id); }
    else if (d) declineOffer(+d.dataset.dec);
    else if (tg) { conAll = !conAll; conOpen.clear(); try { localStorage.setItem('lh_conOpen', conAll ? '1' : '0'); } catch (er) { /* private mode */ } }
    else if (cx) { const id = +cx.dataset.cx; if (conOpen.has(id)) conOpen.delete(id); else conOpen.add(id); }
    $('contracts')._h = ''; renderContracts();
  });
}
// where to look when a chapter starts: the region's town (kept below the goals card), else the region centre
function chapterView(reg) {
  const t = S.bld.find(b => b.kind === 'town' && TOWNS[b.town].reg === reg);
  return t ? [t.x + 2, t.y] : [REGIONS[reg].cx, REGIONS[reg].cy];
}
function focusChapter() {
  const C = chapDef();
  if ((S.chapter === 1 && !S.chal) || isFree()) { const m = S.bld.find(b => b.kind === 'town' && TOWNS[b.town].reg === CHAPTERS[0].reg); cam.x = (m.x + 2) * TS; cam.y = m.y * TS; /* town sits below the goals card */ cam.z = cam.tz = 1.1; }
  else {
    // the region's own town, so it isn't hidden under the goals card; fall back to the region centre
    const [x, y] = chapterView(C.reg); cam.x = x * TS; cam.y = y * TS; cam.z = cam.tz = .8;
  }
  clampCam();
}

// ---------- minimap ----------
let MINIBASE = null;
function initMini() {
  const c = $('minicv'); MINIBASE = document.createElement('canvas'); MINIBASE.width = c.width; MINIBASE.height = c.height;
  { const g = MINIBASE.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(TERRAIN.low, 0, 0, c.width, c.height); }
  let down = false;
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * MW * TS, (e.clientY - r.top) / r.height * MH * TS]; };
  const go = e => { const [x, y] = at(e); cam.x = x; cam.y = y; cam.gx = null; clampCam(); };
  c.addEventListener('pointerdown', e => { down = true; c.setPointerCapture(e.pointerId); const [x, y] = at(e); glideTo(x, y); });
  c.addEventListener('pointermove', e => { if (down && e.buttons) go(e); });
  c.addEventListener('pointerup', () => down = false);
}
function drawMini() {
  const c = $('minicv'), g = c.getContext('2d'), k = c.width / MW, sx = c.width / (MW * TS), sy = c.height / (MH * TS);
  g.drawImage(MINIBASE, 0, 0);
  if (lockMask) { g.imageSmoothingEnabled = true; g.drawImage(lockMask, 0, 0, c.width, c.height); }
  g.fillStyle = '#efe4c8';
  for (let i = 0; i < MW * MH; i++) if (S.road[i]) g.fillRect((i % MW) * k, ((i / MW) | 0) * k, k + .3, k + .3);
  g.lineWidth = 1.2;
  for (const L of S.links) {
    g.strokeStyle = L.type === 'rail' ? '#6e6862' : L.type === 'sea' ? 'rgba(255,255,255,.9)' : L.type === 'river' ? '#e9f2df' : L.type === 'airship' ? '#b07fc0' : L.type === 'cable' ? '#c75b4a' : '#7f8fd6';
    g.beginPath(); g.moveTo(L.poly.X[0] * sx, L.poly.Y[0] * sy);
    for (let i = 1; i < L.poly.X.length; i += 3) g.lineTo(L.poly.X[i] * sx, L.poly.Y[i] * sy);
    g.lineTo(L.poly.X[L.poly.X.length - 1] * sx, L.poly.Y[L.poly.Y.length - 1] * sy); g.stroke();
  }
  for (const b of S.bld) {
    g.fillStyle = b.kind === 'town' ? TOWNS[b.town].pal[0] : b.kind === 'depot' ? b.color : KINDS[b.kind].roof;
    if (b.kind === 'town') { g.beginPath(); g.arc((b.x + 1) * k, (b.y + 1) * k, 3.2, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); }
    else g.fillRect(b.x * k, b.y * k, b.w * k + .5, b.h * k + .5);
  }
  g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  const [x0, y0] = s2w(0, 0), [x1, y1] = s2w(VW, VH);
  g.strokeRect(x0 * sx, y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy);
}

// ---------- top bar ----------
const CLOCK_PARTS = ['morning', 'midday', 'afternoon', 'evening', 'rush hour'];
function renderTop() {
  if (typeof moneyTo === 'function') moneyTo(S.money); else $('money').textContent = fmt(S.money);
  $('money').classList.toggle('neg', S.money < 0);
  const inc = Math.round(incomePerMin());
  const ie = $('income'); ie.textContent = `+${fmt(inc)} / day`; ie.classList.toggle('pos', inc > 0); // point 108: 60 game seconds = 1 day
  const part = (S.t % DAY) / DAY;
  $('day').textContent = 'Day ' + dayNum();
  // point 136: the label keeps one width; hidden copies of every possible text share its grid cell, so the widest sets the size
  const ck = $('clock');
  if (!ck._v) { ck.innerHTML = '<span class="cv"></span>' + SEASONS.flatMap(se => CLOCK_PARTS.map(p => `<span class="cg" aria-hidden="true">${se} · ${p}</span>`)).join(''); ck._v = ck.firstChild; }
  const ct = SEASONS[seasonIdx()] + ' · ' + (typeof rushNow === 'function' && rushNow() ? 'rush hour' : part < .25 ? 'morning' : part < .5 ? 'midday' : part < .75 ? 'afternoon' : 'evening');
  if (ck._v.textContent !== ct) ck._v.textContent = ct;
  $('clock').classList.toggle('winter', isWinter());
  const r = Math.round(S.rep), re = $('rep');
  re.textContent = r; re.style.color = r < 25 ? 'var(--bad)' : r < 45 ? 'var(--warn)' : 'var(--good)';
  $('repbar').style.width = r + '%'; $('repbar').style.background = r < 25 ? 'var(--bad)' : r < 45 ? 'var(--warn)' : 'var(--good)';
  document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === SPEED));
  $('btnResearch').querySelector('.dot').classList.toggle('hidden', !RESEARCH.some(r => researchState(r).st === 'ready'));
}
function topTip() {
  const lg = S.log.slice(0, 5).map(l => `<br><span class="m">Day ${l.d}: ${l.n > 0 ? '+' : '−'}${Math.abs(l.n)} ${l.why}</span>`).join('');
  return `<b>Reputation ${Math.round(S.rep)} / 100</b><br><span class="m">Towns pay ×${priceMult().toFixed(2)}. At 0 your company folds.</span><br><b>Upkeep</b> ${fmt(upkeepPerDay())} / day<br><span class="m">Charged every morning for buildings, trucks and lines.</span>${lg ? '<br><b>Recent</b>' + lg : ''}`;
}
function setSpeed(s) { if (s > 0) lastSpeed = s; SPEED = s; pauseHinted = false; renderTop(); }
// building while paused: nothing moves, so say why once per pause (bug 2026-12-15: a bakery built while paused looked broken)
let pauseHinted = false;
function pausedHint() { if (SPEED || pauseHinted || S.over) return; pauseHinted = true; HOOK.toast('The game is paused: trucks and workshops wait until you press ▶ or Space', 'big'); }

// ---------- camera ----------
function clampCam() {
  const m = 4 * TS;
  cam.x = clamp(cam.x, -m + VW / 2 / cam.z * .3, MW * TS + m - VW / 2 / cam.z * .3);
  cam.y = clamp(cam.y, -m + VH / 2 / cam.z * .3, MH * TS + m - VH / 2 / cam.z * .3);
}
const ZMIN = .2, ZMAX = 2.6;
function zoomAt(sx, sy, factor) {
  cam.tz = clamp(cam.tz * factor, photoOn ? .08 : ZMIN, photoOn ? 5 : ZMAX); cam.gx = null;
  const [wx, wy] = s2w(sx, sy); cam.ax = wx; cam.ay = wy; cam.sx = sx; cam.sy = sy;
}
// smooth camera glide (45.F4): eased pan to a target; any pan by hand cancels it
function glideTo(x, y, z) { cam.gx = x; cam.gy = y; cam.lx = cam.x; cam.ly = cam.y; if (z) cam.tz = clamp(z, ZMIN, ZMAX); cam.ax = null; }
function stepCam(dt) {
  if (cam.gx != null) {
    if (KEYS.has('a') || KEYS.has('d') || KEYS.has('w') || KEYS.has('s') || KEYS.has('arrowleft') || KEYS.has('arrowright') || KEYS.has('arrowup') || KEYS.has('arrowdown')) cam.gx = null;
    // someone moved the camera directly since the last step (a pan, a jump): stop gliding
    else if (cam.lx != null && (cam.x !== cam.lx || cam.y !== cam.ly)) cam.gx = null;
    else {
      const k = 1 - Math.exp(-dt * 7); cam.x = lerp(cam.x, cam.gx, k); cam.y = lerp(cam.y, cam.gy, k); clampCam();
      cam.lx = cam.x; cam.ly = cam.y;
      if (Math.hypot(cam.x - cam.gx, cam.y - cam.gy) < 1) { cam.x = cam.gx; cam.y = cam.gy; cam.gx = null; clampCam(); }
    }
  }
  if (Math.abs(cam.z - cam.tz) > .0005) {
    cam.z = lerp(cam.z, cam.tz, 1 - Math.exp(-dt * 14));
    if (cam.ax != null) { cam.x = cam.ax - (cam.sx - VW / 2) / cam.z; cam.y = cam.ay - (cam.sy - VH / 2) / cam.z; }
  } else { cam.z = cam.tz; cam.ax = null; }
  const sp = 700 / cam.z * dt;
  if (KEYS.has('a') || KEYS.has('arrowleft')) cam.x -= sp;
  if (KEYS.has('d') || KEYS.has('arrowright')) cam.x += sp;
  if (KEYS.has('w') || KEYS.has('arrowup')) cam.y -= sp;
  if (KEYS.has('s') || KEYS.has('arrowdown')) cam.y += sp;
  clampCam();
}

// ---------- input ----------
const KEYS = new Set();
const PTR = new Map();
let drag = null, pinch = null;
function tileAt(sx, sy) { const [wx, wy] = s2w(sx, sy); return [Math.floor(wx / TS), Math.floor(wy / TS)]; }
function bAt(x, y) { if (!inb(x, y)) return null; const o = S.occ[idx(x, y)]; return o > 0 ? BY.get(o) : null; }
function snapRoad(x, y) {
  const b = bAt(x, y);
  if (b) return b.ent;
  return inb(x, y) ? idx(x, y) : -1;
}
function initInput() {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  $('hint').addEventListener('click', e => { if (e.target.closest('[data-mir]')) toggleMirror(); }); // point 95
  // point 89: any screen that opens (stats, research, ledger, fleet, log...) closes the problems list and the menu
  new MutationObserver(() => { if (!$('modal').classList.contains('hidden')) closeSidePanels(); }).observe($('modal'), { attributes: true, attributeFilter: ['class'] });
  // point 86: right-click anywhere on the UI closes the topmost menu, like Esc (text fields keep the browser menu)
  window.addEventListener('contextmenu', e => {
    if (e.target === cv || e.target.closest('input,textarea,select')) return;
    e.preventDefault(); closeTopUI();
  });
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    PTR.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hideTip();
    if (PTR.size === 2) {
      const [a, b] = [...PTR.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.tz, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx: cam.x, cy: cam.y };
      drag = null; UIS.plan = null; UIS.dozeTiles = null; UIS.dozeBox = null; UIS.dozeSel = null; return;
    }
    const [tx, ty] = tileAt(e.clientX, e.clientY);
    drag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, btn: e.button, moved: false, tx, ty, pan: e.button !== 0 };
    if (e.button === 0) {
      if (UIS.mode === 'road') {
        const s = snapRoad(tx, ty);
        if (s >= 0) { drag.road = s; drag.kind = roadKindFor(e); drag.pan = false; UIS.plan = roadPlan(drag.kind, s, s); }
      } else if (UIS.mode === 'route') { drag.box = true; drag.pan = false; UIS.rbox = null; // point 117: drag an area stop
      } else if (UIS.mode === 'doze') { // point 126: drag a box, everything inside goes
        drag.doze = true; drag.pan = false; drag.only = e.shiftKey; UIS.dozeBox = null; UIS.dozeSel = null;
      }
    }
  });
  cv.addEventListener('pointermove', e => {
    if (PTR.has(e.pointerId)) PTR.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && PTR.size >= 2) {
      const [a, b] = [...PTR.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      cam.z = cam.tz = clamp(pinch.z * d / pinch.d, ZMIN, ZMAX); cam.ax = null;
      cam.x = pinch.cx - (mx - pinch.mx) / cam.z; cam.y = pinch.cy - (my - pinch.my) / cam.z; clampCam();
      return;
    }
    const [tx, ty] = tileAt(e.clientX, e.clientY);
    UIS.hover = [tx, ty];
    if (drag) {
      const d = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
      if (d > 6) drag.moved = true;
      if (drag.road != null) {
        const g = snapRoad(tx, ty);
        if (g >= 0 && (!UIS.plan || UIS.plan._g !== g)) { UIS.plan = roadPlan(drag.kind, drag.road, g); UIS.plan._g = g; }
        return;
      }
      if (drag.doze) {
        if (drag.moved) {
          const bx = [clamp(drag.tx, 0, MW - 1), clamp(drag.ty, 0, MH - 1), clamp(tx, 0, MW - 1), clamp(ty, 0, MH - 1)];
          drag.only = drag.only || e.shiftKey;
          if (!UIS.dozeBox || bx.join() !== UIS.dozeBox.join() || drag.only !== UIS.dozeSel.only) { UIS.dozeBox = bx; UIS.dozeSel = dozeArea(...bx, drag.only); }
        }
        return;
      }
      if (drag.box) { if (drag.moved) UIS.rbox = [clamp(drag.tx, 0, MW - 1), clamp(drag.ty, 0, MH - 1), clamp(tx, 0, MW - 1), clamp(ty, 0, MH - 1)]; return; }
      if (drag.moved || drag.pan) {
        cam.x = drag.cx - (e.clientX - drag.sx) / cam.z; cam.y = drag.cy - (e.clientY - drag.sy) / cam.z; cam.ax = null; cam.gx = null; clampCam();
        cv.style.cursor = 'grabbing';
      }
      return;
    }
    hoverTip(e, tx, ty);
  });
  const up = e => {
    PTR.delete(e.pointerId);
    if (pinch) { if (PTR.size < 2) pinch = null; drag = null; return; }
    if (!drag) return;
    const dg = drag; drag = null;
    cv.style.cursor = UIS.mode === 'select' ? 'default' : 'crosshair';
    if (dg.btn === 2 && !dg.moved) { closeTopUI(); return; } // right click: close the topmost menu or cancel the tool (point 86)
    if (dg.btn !== 0) return;
    const [tx, ty] = tileAt(e.clientX, e.clientY);
    if (dg.road != null) {
      const p = UIS.plan; UIS.plan = null;
      if (p && dg.kind === 'oneway') { // one-way road (point 72); builds any missing tiles first
        if (p.tiles.some(i => !S.road[i]) || newLinks(p.tiles)) { if (!p.ok) { err(p.reason); return; } buildRoad(p); }
        const why = setOneWay(p.tiles); if (why) err(why);
      }
      else if (p && p.kind) { if (p.up || newLinks(p.tiles)) { if (p.ok) buildLanes(p); else err(p.reason); } }
      else if (p && p.hw) { if (p.tiles.some(i => S.road[i] < 2 && !entOf[i]) || newLinks(p.tiles)) { if (p.ok) buildHighway(p); else err(p.reason); } }
      else if (p && (p.tiles.some(i => !S.road[i]) || newLinks(p.tiles))) {
        if (p.ok) buildRoad(p); else err(p.reason);
      }
      else if (p && p.tiles.length > 1 && entOf[p.tiles[0]] && !p.kind && !p.hw && entOnly(p.tiles[0], p.tiles[1])) HOOK.toast('The entrance now only uses this road'); // point 93
      else if (!dg.moved && inb(tx, ty) && typeof isJunc === 'function' && isJunc(idx(tx, ty))) openJunc(idx(tx, ty)); // point 70
      if (dg.moved) { checkGoals(); pausedHint(); }
      return;
    }
    if (dg.doze) {
      const sel = UIS.dozeSel; UIS.dozeBox = null; UIS.dozeSel = null;
      if (dg.moved) { if (sel) dozeApply(sel); return; }
      if (inb(tx, ty)) { const i = idx(tx, ty); if (S.road[i] && !entOf[i] && !S.occ[i]) { if (removeRoad(i) >= 0) HOOK.sound('remove'); return; } }
      clickTile(tx, ty); return;
    }
    if (dg.box) { const bx = UIS.rbox; UIS.rbox = null; if (dg.moved && bx) { rtMapBox(...bx); return; } }
    if (dg.moved) return;
    UIS.shift = e.shiftKey;
    if (UIS.mode === 'select' && !photoOn) { const [wx, wy] = s2w(e.clientX, e.clientY), v = pickVehicle(wx, wy); if (v) { selectVehicle(v); return; } }
    if (UIS.mode === 'jctl') { jctlClick(tx, ty); return; } // point 95
    clickTile(tx, ty);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!drag) { UIS.hover = null; hideTip(); } });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoomAt(e.clientX, e.clientY, Math.exp(-dy * .0016));
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) { KEYS.add(k); e.preventDefault(); return; }
    if (k === 'escape') { if (!closeTopUI() && $('modal').classList.contains('hidden')) $('btnMenu').click(); } // point 138: Esc with nothing open opens the menu
    else if (k === 'h' && $('modal').dataset.kind === 'wiki' && !$('modal').classList.contains('hidden')) closeModal();
    else if (k === 'k' && $('modal').dataset.kind === 'probs' && !$('modal').classList.contains('hidden')) toggleProblems();
    else if (!$('modal').classList.contains('hidden')) return;
    else if (k === 'q') roadCatToggle();
    else if (k === 'x') setMode(UIS.mode === 'doze' ? 'select' : 'doze');
    else if (k === '1') toggleCat('gather');
    else if (k === '2') toggleCat('make');
    else if (k === '3') toggleCat('logi');
    else if (k === 'c' && !e.altKey && !e.metaKey) { copyBuilding(); e.preventDefault(); }
    else if (k === 'r') { if (UIS.mode === 'build') { UIS.dir = (UIS.dir + (e.shiftKey ? 3 : 1)) % 4; HOOK.sound('click'); } }
    else if (k === 'v') { if (UIS.mode === 'build') { toggleMirror(); } } // point 95
    else if (k === 'u') openResearch();
    else if (k === 'l') openLedger();
    else if (k === 't') openStats();
    else if (k === 'o') toggleSupply();
    else if (k === 'm') toggleMapView();
    else if (k === 'g') { if ($('modal').dataset.kind === 'routes') closeModal(); else openRoutes(); } // point 117
    else if (k === 'f') { if ($('modal').dataset.kind === 'fleet') closeModal(); else openFleet(); }
    else if (k === 'p') togglePhoto();
    else if (k === 'k') toggleProblems(); // point 135: warnings screen
    else if (k === 'h') openWiki();
    else if (k === ' ') { setSpeed(SPEED ? 0 : lastSpeed); e.preventDefault(); }
    else if (k === '+' || k === '=') zoomAt(VW / 2, VH / 2, 1.25);
    else if (k === '-') zoomAt(VW / 2, VH / 2, .8);
  });
  window.addEventListener('keyup', e => KEYS.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => KEYS.clear());
}
// pipette: C (or Ctrl+C) over a building starts placing a copy with the same direction and settings
function toggleMirror() { UIS.mir = UIS.mir ? 0 : 1; HOOK.sound('click'); updateHint(); }
function copyBuilding() {
  const h = UIS.hover, b = h && bAt(h[0], h[1]);
  if (!b || b.kind === 'town') { HOOK.toast('Point at one of your buildings and press <kbd>C</kbd> to copy it'); return false; }
  const K = KINDS[b.kind];
  if (!isUnlocked(b.kind)) { err(`${K.name} needs research: <b>${RBYID[K.req].name}</b>`); return false; }
  if (S.money < K.cost) { err(`Not enough money for a ${K.name} (${fmt(K.cost)})`); return false; }
  setMode('build', b.kind); UIS.dir = b.dir; UIS.mir = b.mir || 0;
  const c = { kind: b.kind, prio: b.prio || 0 };
  if (b.skip) c.skip = Object.assign({}, b.skip);
  if (b.kind === 'warehouse' && b.mode) c.mode = Object.assign({}, b.mode);
  UIS.copy = c;
  HOOK.sound('click'); refreshDock(); updateHint();
  return true;
}
function applyCopy(b, c) {
  if (c.kind !== b.kind) return;
  if (c.skip) b.skip = Object.assign({}, c.skip);
  if (c.mode) b.mode = Object.assign({}, c.mode);
  if (c.prio) b.prio = c.prio;
}
function clickTile(tx, ty) {
  const m = UIS.mode;
  if (m === 'build') {
    const K = KINDS[UIS.kind];
    const x = tx - ((K.w - 1) >> 1), y = ty - ((K.h - 1) >> 1);
    const c = canPlace(UIS.kind, x, y, UIS.dir, UIS.mir);
    if (!c.ok) { err(c.reason); return; }
    const b = placeBuilding(UIS.kind, x, y, UIS.dir, UIS.mir);
    if (b && UIS.copy) applyCopy(b, UIS.copy);
    if (b) { checkGoals(); pausedHint(); } // build goals tick at once, even while paused
    if (b && isPort(b.kind)) { setMode('select'); select(b.id); }
    refreshDock();
    return;
  }
  if (m === 'doze' && inb(tx, ty) && S.occ[idx(tx, ty)] === BELT_OCC) { const r = removeBelt(beltAt(idx(tx, ty)), true); HOOK.toast(`Belt removed · +${fmt(r)}`); HOOK.sound('remove'); return; }
  if (m === 'assign') {
    const d = BY.get(UIS.assignDep), b = bAt(tx, ty) || (inb(tx, ty) && S.occ[idx(tx, ty)] === -1 ? S.bld.find(o => o.kind === 'town' && W.town[idx(tx, ty)] === o.town) : null);
    if (!d) return setMode('select');
    if (b && b !== d) { if (!onNet(b, d.net)) { err('That building is not on this depot\'s roads'); return; } toggleServe(d, b, UIS.assignSide); HOOK.sound('click'); select(d.id); renderInspector(true); }
    return;
  }
  if (m === 'route') { rtMapClick(bAt(tx, ty) || (inb(tx, ty) && entOf[idx(tx, ty)] ? BY.get(entOf[idx(tx, ty)]) : null) || (inb(tx, ty) && S.occ[idx(tx, ty)] === -1 ? S.bld.find(o => o.kind === 'town' && W.town[idx(tx, ty)] === o.town) : null), UIS.shift); return; } // point 117
  if (m === 'exit') { // point 116
    const b = BY.get(UIS.exitFor); if (!b) return setMode('select');
    if (bAt(tx, ty) === b) return; // a click on the workshop itself does nothing
    const r = inb(tx, ty) ? setExit(b, idx(tx, ty)) : 'Off the map';
    if (r && r !== 'multi') { err(r); return; }
    HOOK.toast(r === 'multi' ? 'Exit placed. Several roads touch it: drag from the exit to the road it should use' : 'Exit placed: trucks collect the goods here', r ? 'big' : undefined);
    HOOK.sound('place'); const id = b.id; setMode('select'); select(id);
    return;
  }
  if (m === 'belt') {
    const a = BY.get(UIS.beltFrom), b = bAt(tx, ty);
    if (!a) return setMode('select');
    const plan = planBelt(a, b);
    if (!plan.ok) { err(plan.reason); return; }
    buildBelt(a, b, plan);
    HOOK.toast(`Conveyor belt built · ${fmt(plan.cost)}`, 'big');
    const id = a.id; setMode('select'); select(id);
    return;
  }
  if (m === 'doze') {
    const b = bAt(tx, ty) || (inb(tx, ty) && entOf[idx(tx, ty)] ? BY.get(entOf[idx(tx, ty)]) : null);
    if (b && b.kind !== 'town') { const nm = KINDS[b.kind].name + bNum(b), r = removeBuilding(b); HOOK.toast(`Removed ${nm} · +${fmt(r)}`); if (UIS.sel === b.id) select(null); }
    else if (b) err('Towns can’t be removed');
    return;
  }
  if (m === 'link') {
    const b = bAt(tx, ty), a = BY.get(UIS.linkFrom), lt = UIS.linkType;
    if (!a) return setMode('select');
    if (!b || !isPort(b.kind) || KINDS[b.kind].link !== lt || b === a) { err(`Click another ${LINK_END[lt]}`); return; }
    if (b.link) { err(b.link === a.link ? 'That stop is already on this line' : 'That one is already linked'); return; }
    const L = lineOf(a), plan = L ? planExtend(L, a, b) : planLink(lt, a, b);
    if (!plan.ok) { err(plan.reason); return; }
    if (L) { extendLink(L, a, b, plan); HOOK.toast(`Stop added · ${fmt(plan.cost)} · ${L.stops.length} stops`, 'big'); }
    else { buildLink(lt, a, b, plan); HOOK.toast(`${LINK_NAMES[lt]} opened · ${fmt(plan.cost)}`, 'big'); }
    // with Multi-stop Lines, keep adding stops one by one from the new end
    if (S.research.multistop && MULTI_TYPES.includes(lt)) { UIS.linkFrom = b.id; UIS.linkPlan = null; UIS.sel = b.id; select(b.id); updateHint(); return; }
    const id = a.id; setMode('select'); select(id);
    return;
  }
  // select
  const b = bAt(tx, ty);
  if (b) { HOOK.sound('click'); select(b.id); }
  else if (inb(tx, ty) && S.occ[idx(tx, ty)] === -1) { const t = S.bld.find(o => o.kind === 'town' && W.town[idx(tx, ty)] === o.town); if (t) select(t.id); }
  else if (inb(tx, ty) && typeof isJunc === 'function' && isJunc(idx(tx, ty))) openJunc(idx(tx, ty)); // point 70
  else select(null);
}
function hoverTip(e, tx, ty) {
  if (UIS.mode === 'belt') {
    const a = BY.get(UIS.beltFrom), b = bAt(tx, ty);
    if (a && b && b !== a) {
      if (!UIS.beltPlan || UIS.beltPlan._b !== b.id) { UIS.beltPlan = planBelt(a, b); UIS.beltPlan._b = b.id; }
      const p = UIS.beltPlan;
      showTip(`<b>Conveyor belt</b> · ${fmt(p.cost)} · upkeep ${fmt(UPKEEP.belt)}/day${p.ok ? '' : `<br><span class="m">${p.reason}</span>`}`, e.clientX, e.clientY);
    } else { UIS.beltPlan = null; hideTip(); }
    return;
  }
  if (UIS.mode === 'link') {
    const b = bAt(tx, ty), a = BY.get(UIS.linkFrom), lt = UIS.linkType;
    if (a && b && b !== a && isPort(b.kind) && KINDS[b.kind].link === lt && !b.link) {
      if (!UIS.linkPlan || UIS.linkPlan._b !== b.id) { const L = lineOf(a); UIS.linkPlan = L ? planExtend(L, a, b) : planLink(lt, a, b); UIS.linkPlan._b = b.id; }
      const p = UIS.linkPlan;
      showTip(`<b>${lineOf(a) ? 'New stop' : LINK_NAMES[lt]}</b> · ${fmt(p.cost)} · upkeep +${fmt(UPKEEP[lt])}/day${p.ok ? '' : `<br><span class="m">${p.reason}</span>`}`, e.clientX, e.clientY);
    } else { UIS.linkPlan = null; hideTip(); }
    return;
  }
  if (UIS.mode === 'road' && UIS.plan == null) {
    if (inb(tx, ty)) {
      const i = idx(tx, ty), t = W.ter[i];
      if (!S.road[i] && !S.occ[i]) showTip(!tileOpen(i) ? `🔒 ${REGIONS[W.reg[i]].name} ${opensTxt(W.reg[i])}` : t === CLIFF ? 'Cliffs — only cable cars get up here' : t === WATER ? `Bridge · ${fmt(45)}/tile<br><span class="m">Bridges of ${TOLL_BRIDGE_MIN}+ tiles charge trucks a ${fmt(TOLL.bridge)} toll</span>` : t === MTN ? (S.research.tunnels ? `Tunnel · ${fmt(90)}/tile<br><span class="m">Trucks pay a ${fmt(TOLL.tunnel)} toll per trip</span>` : 'Mountains — research Road Tunnels (or use rails)') : `Road · ${fmt(10)}/tile`, e.clientX, e.clientY);
      else hideTip();
    }
    return;
  }
  if (UIS.mode === 'build' && UIS.place) {
    const c = UIS.place.c, K = KINDS[UIS.kind];
    let h = `<b>${K.name}</b> · ${fmt(K.cost)}`;
    if (K.dep) h += `<br>${DEP[K.dep].name}: ${c.n} tile${c.n === 1 ? '' : 's'} of ${depNeed(UIS.kind)} needed`;
    if (!c.ok) h += `<br><span class="m">${c.reason}</span>`;
    showTip(h, e.clientX, e.clientY);
    return;
  }
  if (UIS.mode !== 'select') { hideTip(); return; }
  const b = bAt(tx, ty);
  if (b) {
    const st = buildingStatus(b);
    const nm = b.kind === 'town' ? TOWNS[b.town].name : KINDS[b.kind].name + bNum(b);
    showTip(`<b>${nm}</b> · Lv ${b.lvl}<br><span class="m">${st.msg}</span>`, e.clientX, e.clientY);
  } else if (inb(tx, ty) && !tileOpen(idx(tx, ty))) {
    const r = W.reg[idx(tx, ty)];
    showTip(`<b>🔒 ${REGIONS[r].name}</b><br><span class="m">${opensTxt(r).replace('opens', 'Opens')}</span>`, e.clientX, e.clientY);
  } else if (inb(tx, ty) && W.dep[idx(tx, ty)] && !S.road[idx(tx, ty)] && seenAt(idx(tx, ty))) {
    const d = W.dep[idx(tx, ty)];
    showTip(`<b>${DEP[d].name}</b><br><span class="m">Build a ${DEP[d].b} here</span>`, e.clientX, e.clientY);
  } else hideTip();
}

function initUI() {
  makeThumbs(); buildDock(); initInspector(); initModal(); initMini(); initInput(); initStats(); if (typeof initWorkers === 'function') initWorkers(); initEventLog(); initResearchNav(); initQoL(); initPolish(); initLogistics(); initRoutes();
  $('speed').onclick = e => { const b = e.target.closest('button'); if (b) { setSpeed(+b.dataset.s); HOOK.sound('click'); } };
  $('btnResearch').onclick = () => { HOOK.sound('click'); openResearch(); };
  $('goal').onclick = e => { if (worldClick(e)) return; goalCollapsed = !goalCollapsed; try { localStorage.setItem('lh_goalOpen', goalCollapsed ? '0' : '1'); } catch (er) { /* private mode */ } renderGoal(); };
  $('topL').addEventListener('pointermove', e => showTip(topTip(), e.clientX, e.clientY + 10));
  $('topL').addEventListener('pointerleave', hideTip);
  $('btnMenu').onclick = () => $('menu').classList.toggle('hidden');
  let armNew = 0;
  $('btnLedger').onclick = () => { HOOK.sound('click'); openLedger(); };
  $('btnMenu').addEventListener('click', () => { $('mToFree').classList.toggle('hidden', isFree() || !S.won); $('mRescue').classList.toggle('hidden', !rescueGet()); });
  $('menu').onclick = e => {
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (id === 'mHelp') { $('menu').classList.add('hidden'); openWiki(); }
    else if (id === 'mSound') { if (typeof AUDIO !== 'undefined') AUDIO.toggle(); else { soundOn = !soundOn; $('mSound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off'); } }
    else if (id === 'mSave') { HOOK.toast(saveGame() ? 'Game saved' : 'Saving isn’t available here'); $('menu').classList.add('hidden'); }
    else if (id === 'mNew') {
      if (!armNew) { armNew = 1; $('mNew').textContent = 'Click again to restart'; setTimeout(() => { armNew = 0; $('mNew').textContent = 'New campaign'; }, 2500); }
      else { armNew = 0; $('mNew').textContent = 'New campaign'; $('menu').classList.add('hidden'); startNew(); }
    }
    else if (id === 'mRescue') {
      $('menu').classList.add('hidden');
      const ok = rescueOpen(); FX.length = 0; select(null); setMode('select');
      if (ok) { focusChapter(); HOOK.toast('<b>Rescued save opened.</b> The game you were in is kept in its place.', 'big'); }
      else HOOK.toast('This version still can’t open the rescued save. It stays kept.', 'bad');
    }
    else if (id === 'mFree') { $('menu').classList.add('hidden'); openFreeMenu(); }
    else if (id === 'mToFree') { $('menu').classList.add('hidden'); enterFreePlay(false); HOOK.toast('<b>Free play.</b> No deadlines — grow every town and build all seven landmarks.', 'big'); }
    else if (id === 'mLedger') { $('menu').classList.add('hidden'); openLedger(); }
    else if (id === 'mFleet') { $('menu').classList.add('hidden'); openFleet(); }
    else if (id === 'mRoutes') { $('menu').classList.add('hidden'); openRoutes(); }
  };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu') && !e.target.closest('#btnMenu')) $('menu').classList.add('hidden'); });
  window.addEventListener('resize', () => { resize(); clampCam(); placeGoal($('goal')); });
}
function startNew(mode, rival, seed) {
  seed = mode === 'free' ? seed | 0 : 0;
  if (seed !== WSEED) { // another map: made fresh on a reload (main.js)
    saveGame(); try { localStorage.setItem('lh_pendingMap', JSON.stringify({ mode, rival: !!rival, seed })); } catch (e) { return; }
    location.reload(); return;
  }
  clearSaves(); newGame(mode, rival); select(null); setMode('select'); FX.length = 0;
  focusChapter();
  saveGame(); saveCheckpoint();
  if (mode === 'free') HOOK.toast(`<b>Free play${rival ? ' with ' + RIVAL : ''}.</b> Everything is open — start wherever you like.`, 'big');
  else openWelcome();
}
// point 71: road kind buttons in the hint bar

// point 126: what a remove box covers. Buildings touching the box (not towns or town sites), belts with a tile
// in it, and road tiles in it (a building's entrance only when that building goes too). only = roads only.
function dozeArea(a, b, c, d, only) {
  const x0 = Math.min(a, c), y0 = Math.min(b, d), x1 = Math.max(a, c), y1 = Math.max(b, d);
  const bs = only ? [] : S.bld.filter(o => o.kind !== 'town' && o.x <= x1 && o.x + o.w - 1 >= x0 && o.y <= y1 && o.y + o.h - 1 >= y0);
  const gone = new Set(bs.map(o => o.id)), belts = new Set(), roads = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!only && S.occ[i] === BELT_OCC) { const l = beltAt(i); if (l) belts.add(l); }
    if (S.road[i] && (!entOf[i] || gone.has(entOf[i]))) roads.push(i);
  }
  for (const o of bs) for (const l of beltsOf(o)) belts.add(l);
  let est = 0; for (const o of bs) est += refundOf(o.spent); for (const l of belts) est += refundOf(l.paid); for (const i of roads) est += refundOf(roadPaid(i));
  return { box: [x0, y0, x1, y1], bs, belts: [...belts], roads, only, est };
}
function dozeApply(sel) {
  const snd = HOOK.sound; HOOK.sound = () => {}; // one sound for the whole box, not one per building
  let r = 0, nb = 0, nl = 0, nr = 0;
  try {
    for (const o of sel.bs) if (BY.get(o.id)) { if (UIS.sel === o.id) select(null); r += removeBuilding(o); nb++; }
    for (const l of sel.belts) if (S.belts.includes(l)) { r += removeBelt(l, true); nl++; }
    for (const i of sel.roads) if (S.road[i] && !entOf[i]) { r += removeRoad(i); nr++; }
  } finally { HOOK.sound = snd; }
  if (!nb && !nl && !nr) return;
  HOOK.sound('remove');
  const parts = [];
  if (nb) parts.push(`${nb} building${nb > 1 ? 's' : ''}`);
  if (nl) parts.push(`${nl} belt${nl > 1 ? 's' : ''}`);
  if (nr) parts.push(`${nr} road tile${nr > 1 ? 's' : ''}`);
  HOOK.toast(`Removed ${parts.join(', ')} · +${fmt(r)}`);
  refreshDock();
}
