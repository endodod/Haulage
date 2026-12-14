'use strict';
// Production chains (FEATURES.md points 10a–10h and 25j): by-products, seasonal orchards,
// ice for warehouses, mail between towns, town waste, and spice and tea shipments at Kingsport.
// sim.js calls the hooks below; everything else about these goods is plain data in data.js.

// ---------------- by-products: KINDS[k].by = { good: amount per unit made } ----------------
function chainsMade(b) {
  const K = KINDS[b.kind]; if (!K.by) return;
  if (!b.by) b.by = {};
  if (!b.byF) b.byF = {};
  for (const g in K.by) {
    if ((b.by[g] || 0) >= prodCap(b)) continue;
    b.byF[g] = (b.byF[g] || 0) + K.by[g];
    while (b.byF[g] >= 1) { b.byF[g] -= 1; add(b.by, g, 1); add(S.stats.made, g, 1); }
  }
}

// ---------------- mail (10g) and waste (10h): towns as producers ----------------
const MAIL_CAP = 12, MAIL_WANT = 6, WASTE_CAP = 30;
const mailOn = () => !!S.research.post;
// big towns only make waste once the Crown Coast chapter (and with it recycling) is reached
const wasteOn = () => isFree() || S.chapter >= 10;
function chainsTown(b, dt) {
  if (b.site || !townOpen(b) || !b.served) return;
  if (mailOn() && b.lvl >= 2) b.mail = Math.min(MAIL_CAP, (b.mail || 0) + dt * .03 * b.lvl);
  if (wasteOn() && b.lvl >= 3) b.waste = Math.min(WASTE_CAP, (b.waste || 0) + dt * .02 * b.lvl);
}
// every open town takes mail from the others (added to townNeedList, so lines forward it too)
function chainsTownNeed(b, out) {
  if (b.site || !mailOn() || !townOpen(b) || !b.served) return;
  out.push({ g: 'mail', n: MAIL_WANT, prio: 1 });
}

// ---------------- ice (10b): a warehouse with ice in stock doesn't spoil ----------------
const ICE_WANT = 8, ICE_PER_DAY = 2;
const hasPerish = b => Object.keys(b.store).some(g => GOODS[g] && GOODS[g].perish && b.store[g] >= 1) || Object.keys(b.mode).some(g => GOODS[g] && GOODS[g].perish && b.mode[g] === 2);
const iced = b => b.kind === 'warehouse' && (b.store.ice || 0) - (b.resOut.ice || 0) >= 1;

// ---------------- offers / needs / pickup ----------------
function chainsOffers(b, o) {
  if (b.by) for (const g in b.by) {
    const n = b.by[g] - (b.resOut[g] || 0);
    if (n >= 1) o.push({ b, g, n: Math.floor(n), surplus: b.by[g] >= prodCap(b) * .5, prod: true, full: b.by[g] >= prodCap(b) });
  }
  if (b.kind === 'town' && !b.site) for (const g of ['mail', 'waste']) {
    const n = (b[g] || 0) - (b.resOut[g] || 0), cap = g === 'mail' ? MAIL_CAP : WASTE_CAP;
    if (n >= 1) o.push({ b, g, n: Math.floor(n), prod: true, full: b[g] >= cap * .7 });
  }
}
function chainsNeeds(b, o) {
  if (b.kind === 'warehouse' && S.research.icehouse && b.mode.ice !== 0 && hasPerish(b)) {
    const free = whCap(b) - sum(b.store) - sum(b.resIn);
    const n = Math.min(free, ICE_WANT - (b.store.ice || 0) - (b.resIn.ice || 0));
    if (n >= 1) o.push({ b, g: 'ice', n: Math.floor(n), prio: 1, fill: (b.store.ice || 0) / ICE_WANT });
  }
}
// how much of good g a truck can pick up at s, or null when the usual rules apply
function chainsHave(s, g) {
  if (s.kind === 'town' && (g === 'mail' || g === 'waste')) return s[g] || 0;
  if (s.by && (isGather(s.kind) || isMake(s.kind)) && g !== KINDS[s.kind].out) return s.by[g] || 0;
  return null;
}
function chainsTake(s, g, n) {
  if (s.kind === 'town') s[g] = Math.max(0, (s[g] || 0) - n);
  else add(s.by, g, -n);
}

// ---------------- daily: ice melts, waste piles up, ships bring spices and tea ----------------
const IMPORTS = ['spices', 'tea'];
function chainsDay() {
  for (const b of S.bld) if (b.kind === 'warehouse' && (b.store.ice || 0) > 0 && hasPerish(b)) add(b.store, 'ice', -Math.min(b.store.ice, ICE_PER_DAY));
  const buried = S.bld.filter(b => b.kind === 'town' && !b.site && (b.waste || 0) >= WASTE_CAP);
  if (buried.length) repChange(-1, buried.map(b => TOWNS[b.town].name).join(', ') + (buried.length > 1 ? ' are' : ' is') + ' buried in waste');
  importTick();
}
// 25j: every few days a ship unloads spices or tea at the Kingsport market harbour
function importTick() {
  const h = typeof marketHarbour === 'function' ? marketHarbour() : null;
  if (!h || S.day < (S.nextImport || 0)) return;
  S.nextImport = S.day + 2 + ((Math.random() * 3) | 0);
  const g = IMPORTS[(Math.random() * IMPORTS.length) | 0], n = 8 + ((Math.random() * 7) | 0);
  add(h.recv, g, n);
  HOOK.toast(`⛵ <b>A ship from the far south</b> unloaded ${n} ${GOODS[g].name.toLowerCase()} at the Kingsport harbour. Towns pay a lot for it.`, 'big');
}

// ---------------- save / load ----------------
function chainsSave(b) {
  const o = {};
  if (b.by) { o.by = b.by; o.byF = b.byF; }
  if (b.mail) o.mail = b.mail;
  if (b.waste) o.waste = b.waste;
  return o;
}
function chainsLoad(b, d) {
  if (d.by) { b.by = d.by; b.byF = d.byF || {}; }
  b.mail = d.mail || 0; b.waste = d.waste || 0;
}

// ---------------- building panel ----------------
function chainsHTML(b) {
  let h = '';
  if (b.by) {
    const gs = Object.keys(KINDS[b.kind].by || {});
    if (gs.length) h += `<div class="sec"><h4>Also makes</h4>${gs.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(b.by[g] || 0)} / ${prodCap(b)}</span></div>`).join('')}</div>`;
  }
  if (b.kind === 'town' && !b.site && (mailOn() || b.waste)) {
    h += `<div class="sec"><h4>Mail and waste</h4>`;
    if (mailOn()) h += `<div class="row">${gdot('mail')}<span style="flex:1">Mail to send</span><span class="v">${Math.floor(b.mail || 0)} / ${MAIL_CAP}</span></div><p class="muted" style="margin:2px 0 6px">${b.lvl >= 2 ? 'Every letter you carry to another town pays ' + fmt(PRICE.mail) + '.' : 'Sends mail from level 2.'}</p>`;
    if (b.waste || (wasteOn() && b.lvl >= 3)) h += `<div class="row">${gdot('waste')}<span style="flex:1">Waste</span><span class="v">${Math.floor(b.waste || 0)} / ${WASTE_CAP}</span></div><p class="muted" style="margin:2px 0 0">Haul it to a recycling plant or a warehouse. A town buried in waste costs reputation.</p>`;
    h += `</div>`;
  }
  if (b.kind === 'warehouse' && (S.research.icehouse || b.store.ice)) h += `<p class="muted">${iced(b) ? '🧊 Ice in stock: fish and milk keep fresh in here.' : 'With ice in stock, fish and milk don’t spoil in here.'}</p>`;
  return h;
}
