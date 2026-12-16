'use strict';
// ======================= late-game content round 2 (points 60-63) =======================
// Loaded after harder.js. Hooks: specMult / exhDeliver (deliver in sim.js), reliefStart (hazardStart in
// events.js), contract rewards for relief loads (contractTick in sim.js), lateTownHTML (town panel),
// lateSave / lateLoad (saves), lighthouse helpers (ferry speed and storms).

// ---------------- 60. regional specialties ----------------
// region id -> the good it makes best. Sold in a town of another region it pays SPEC_PRICE, as long
// as the company makes it in its home region (goods lose their origin in warehouses and on lines,
// so "made at home" means: a building of yours in that region produces it).
const SPECIALTY = { 1: 'bread', 2: 'tools', 3: 'pottery', 4: 'saltfish', 5: 'cheese', 6: 'stonework', 7: 'honey', 8: 'jewellery', 9: 'wine', 10: 'water' };
const SPEC_HOME = Object.fromEntries(Object.entries(SPECIALTY).map(([r, g]) => [g, +r]));
const SPEC_PRICE = 1.4;
let specCache = { key: '', on: {} };
// which specialties are being made in their home region right now (cached until buildings change)
function specActive() {
  const key = S.bld.length + ':' + (S.nextId || 0);
  if (specCache.key === key) return specCache.on;
  const on = {};
  for (const b of S.bld) {
    const K = KINDS[b.kind]; if (!K || !K.out || !SPEC_HOME[K.out]) continue;
    if (W.reg[idx(b.x, b.y)] === SPEC_HOME[K.out]) on[K.out] = 1;
  }
  specCache = { key, on };
  return on;
}
const isSpec = (b, g) => !!SPEC_HOME[g] && b.kind === 'town' && TOWNS[b.town].reg !== SPEC_HOME[g] && !!specActive()[g];
const specMult = (b, g) => isSpec(b, g) ? SPEC_PRICE : 1;
const specLabel = g => SPEC_HOME[g] ? `${REGIONS[SPEC_HOME[g]].name} specialty` : '';

// ---------------- 61. Grand Exhibition in Kingsport ----------------
const EXH_TOWN = 'kingsport', EXH_KINDS = 12, EXH_EACH = 5, EXH_REWARD = 8000, EXH_REP = 15, EXH_PRICE = 1.1, EXH_CH = 9;
const exhOpen = () => isFree() || S.chapter >= EXH_CH;
function exhDeliver(b, g, n) {
  if (TOWNS[b.town].id !== EXH_TOWN || S.exhDone || !exhOpen()) return;
  if (!S.exh) S.exh = {};
  S.exh[g] = Math.min(EXH_EACH, (S.exh[g] || 0) + n * (isSpec(b, g) ? 2 : 1));
  if (exhCount() < EXH_KINDS) return;
  S.exhDone = 1; earn(EXH_REWARD, 1); repChange(EXH_REP, 'Grand Exhibition in Kingsport');
  HOOK.toast(`🏛 <b>The Grand Exhibition opens in Kingsport!</b> ${EXH_KINDS} goods from all over the realm. <span class="rw">+${fmt(EXH_REWARD)}</span> · Kingsport now pays ${Math.round((EXH_PRICE - 1) * 100)}% more.`, 'big');
  HOOK.sound('level');
}
const exhCount = () => Object.values(S.exh || {}).filter(v => v >= EXH_EACH).length;
const exhMult = b => S.exhDone && TOWNS[b.town].id === EXH_TOWN ? EXH_PRICE : 1;

// ---------------- 63. relief convoys after hazards ----------------
const RELIEF_N = 20, RELIEF_DAYS = 4, RELIEF_REP = 6, RELIEF_FAIL = 3;
function reliefStart(e) {
  if (!e || !e.reg) return;
  const T = S.bld.find(b => b.kind === 'town' && !b.site && townOpen(b) && TOWNS[b.town].reg === e.reg && !TOWNS[b.town].village);
  if (!T) return;
  const id = TOWNS[T.town].id;
  if (S.contracts.some(c => c.relief && c.town === id)) return;
  // a base want: what the town asked for at level 1, else its first want
  const base = TOWNS[T.town].wants[0], g = base.find(x => (S.stats.made[x] || 0) > 0) || base[0];
  S.contracts.push({ id: S.nextId++, town: id, g, n: RELIEF_N, got: 0, due: S.t + RELIEF_DAYS * DAY, days: RELIEF_DAYS,
    reward: r10((PRICE[g] || 10) * RELIEF_N * 1.5 + 200), relief: 1, chain: null, rv: 0, rvRate: 0 });
  HOOK.toast(`🚑 <b>${TOWNS[T.town].name} needs help after the ${(HZ[e.type] || { name: 'disaster' }).name.toLowerCase()}.</b> Bring ${RELIEF_N} ${GOODS[g].name.toLowerCase()} within ${RELIEF_DAYS} days.`, 'big');
  HOOK.changed();
}

// ---------------- panels and saves ----------------
function lateTownHTML(b) {
  if (!townOpen(b)) return '';
  let s = '';
  const sp = townWants(b).filter(g => isSpec(b, g));
  if (sp.length) s += `<p class="muted">⭐ Specialties from other regions pay ${Math.round((SPEC_PRICE - 1) * 100)}% more here: ${sp.map(g => `${GOODS[g].name} (${REGIONS[SPEC_HOME[g]].name})`).join(', ')}.</p>`;
  if (TOWNS[b.town].id === EXH_TOWN && exhOpen()) {
    const got = S.exh || {};
    s += `<div class="sec"><h4>Grand Exhibition 🏛</h4>`;
    if (S.exhDone) s += `<p class="muted">Open! Kingsport pays ${Math.round((EXH_PRICE - 1) * 100)}% more for everything.</p>`;
    else s += `<div class="row">${bar(exhCount() / EXH_KINDS, 'g')}<span class="v">${exhCount()}/${EXH_KINDS}</span></div><p class="muted">Deliver ${EXH_EACH} of each of ${EXH_KINDS} different goods (specialties count double) for ${fmt(EXH_REWARD)} and +${EXH_REP} reputation.${Object.keys(got).length ? ' So far: ' + Object.keys(got).map(g => `${GOODS[g].name} ${got[g]}/${EXH_EACH}`).join(', ') + '.' : ''}</p>`;
    s += `</div>`;
  }
  return s;
}
function lateSave(data) { if (S.exh) data.exh = S.exh; if (S.exhDone) data.exhDone = 1; }
function lateLoad(data) { S.exh = data.exh || null; S.exhDone = data.exhDone || 0; specCache.key = ''; }

// ---------------- 62. lighthouses ----------------
const LH_R = 20, LH_SPEED = .2;
KINDS.lighthouse = { name: 'Lighthouse', cat: 'logi', w: 1, h: 1, cost: 700, coastal: 2, roof: '#d0503f', req: 'shipping',
  desc: `On the shore. Ferries calling at harbours within ${LH_R} tiles sail up to ${Math.round(LH_SPEED * 100)}% faster and leave port even in storms.` };
UPKEEP.lighthouse = 4;
let lhCache = { key: '', lit: new Set() };
// harbours with a lighthouse in range (cached until buildings change)
function lhLit() {
  const key = S.bld.length + ':' + (S.nextId || 0);
  if (lhCache.key === key) return lhCache.lit;
  const L = S.bld.filter(b => b.kind === 'lighthouse'), lit = new Set();
  if (L.length) for (const b of S.bld) if (b.kind === 'harbour' && L.some(l => Math.hypot(l.x - b.x, l.y - b.y) <= LH_R)) lit.add(b.id);
  lhCache = { key, lit };
  return lit;
}
const lhNear = b => !!b && lhLit().has(b.id);
// ferry speed: +20% when every stop of the line is lit, in proportion otherwise
function lhSpeed(L) {
  if (L.type !== 'sea' || !L.stops) return 1;
  const P = linkStops(L); if (!P.length) return 1;
  return 1 + LH_SPEED * P.filter(lhNear).length / P.length;
}
function lighthouseStatus(b) {
  const n = S.bld.filter(h => h.kind === 'harbour' && Math.hypot(h.x - b.x, h.y - b.y) <= LH_R).length;
  return { t: n ? 'ok' : 'idle', msg: n ? `Lights ${n} harbour${n > 1 ? 's' : ''} within ${LH_R} tiles` : `No harbour within ${LH_R} tiles` };
}
function drawLighthouse(g, b, t, x0, y0) {
  g.fillStyle = 'rgba(40,50,70,.2)'; g.beginPath(); g.ellipse(x0 + 17, y0 + 29, 10, 4, 0, 0, 7); g.fill();
  // tapered tower with red and white bands
  const band = (yA, yB, c) => { const wA = 5 + (yA - y0) * .1, wB = 5 + (yB - y0) * .1; g.fillStyle = c; g.beginPath(); g.moveTo(x0 + 17 - wA, yA); g.lineTo(x0 + 17 + wA, yA); g.lineTo(x0 + 17 + wB, yB); g.lineTo(x0 + 17 - wB, yB); g.fill(); };
  for (let k = 0; k < 4; k++) band(y0 + 6 + k * 5.5, y0 + 11.5 + k * 5.5, k % 2 ? '#f4f1ea' : '#d0503f');
  g.fillStyle = '#3b4a5c'; g.fillRect(x0 + 12, y0 + 2, 10, 4);
  const n = typeof nightAmt === 'function' ? nightAmt() : 0;
  g.fillStyle = n > .1 ? '#ffe9a0' : '#f6e7b0'; g.fillRect(x0 + 13.5, y0 + 2.5, 7, 3);
  g.fillStyle = '#3b4a5c'; g.beginPath(); g.moveTo(x0 + 11, y0 + 2); g.lineTo(x0 + 17, y0 - 3); g.lineTo(x0 + 23, y0 + 2); g.fill();
  if (n > .05) { // sweeping beam at night
    const a = t * 1.2;
    g.save(); g.globalAlpha = .35 * n; g.fillStyle = '#ffe9a0';
    g.beginPath(); g.moveTo(x0 + 17, y0 + 4); g.arc(x0 + 17, y0 + 4, 70, a - .12, a + .12); g.closePath(); g.fill(); g.restore();
  }
}
