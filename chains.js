'use strict';
// Production chains (FEATURES.md points 10a–10h and 25j): by-products, seasonal orchards,
// ice for warehouses, mail between towns, town waste, and spice and tea shipments at Kingsport.
// sim.js calls the hooks below; everything else about these goods is plain data in data.js.

// ---------------- by-products: KINDS[k].by = { good: amount per unit made } ----------------
function chainsMade(b) {
  const K = KINDS[b.kind]; if (!K.by || (K.byReq && !S.research[K.byReq])) return;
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
  if (b.site || !townOpen(b)) return;
  if (mailOn() && b.served) out.push({ g: 'mail', n: MAIL_WANT, prio: 1 });
  // 25i: cold towns burn peat when coal is short (a load of peat warms like 60% of one of coal)
  const coal = out.find(o => o.g === 'coal');
  if (coal && TOWNS[b.town].cold && S.research.peat) out.push({ g: 'peat', n: Math.ceil(coal.n / PEAT_HEAT), prio: 2 });
  // 25f: a sick town needs remedies
  if (b.sick > 0) out.push({ g: 'remedies', n: Math.ceil(b.sick), prio: 3 });
}
const PEAT_HEAT = .6;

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
  // 25e: weavers take dye on the side and turn it into fine cloth
  if (b.kind === 'weaver' && S.research.dyeing) {
    const n = DYE_WANT - (b.inp.dye || 0) - (b.resIn.dye || 0);
    if (n >= 1) o.push({ b, g: 'dye', n: Math.floor(n), prio: 1, fill: (b.inp.dye || 0) / DYE_WANT });
  }
  // 25b, 25c: docks and harbours take rope for their next level, and tar for faster trips
  if (b.kind === 'dock' || b.kind === 'harbour') {
    const r = ropeNeed(b) - (b.rope || 0) - (b.resIn.rope || 0);
    if (r >= 1) o.push({ b, g: 'rope', n: Math.floor(r), prio: 2, fill: (b.rope || 0) / ropeNeed(b) });
    const t = (S.research.tar && b.link ? TAR_WANT : 0) - (b.tar || 0) - (b.resIn.tar || 0);
    if (t >= 1) o.push({ b, g: 'tar', n: Math.floor(t), prio: 1, fill: (b.tar || 0) / TAR_WANT });
  }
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

// ---------------- 25b rope for docks and harbours, 25c tar for ferries and barges ----------------
const ROPE_UP = [10, 20], TAR_WANT = 6, TAR_SPEED = 1.25, DYE_WANT = 4;
const ropeNeed = b => (b.kind === 'dock' || b.kind === 'harbour') && b.lvl < 3 ? ROPE_UP[b.lvl - 1] : 0;
// why a building can't be upgraded right now (besides money), or ''
function chainsUpBlock(b) {
  const r = ropeNeed(b);
  return r && (b.rope || 0) < r ? `Needs ${r} rope delivered here (${Math.floor(b.rope || 0)} so far)` : '';
}
function chainsUpgraded(b, from) {
  if (b.kind === 'dock' || b.kind === 'harbour') b.rope = Math.max(0, (b.rope || 0) - ROPE_UP[from - 1]);
}
// a ferry or barge leaving with tar in stock: the trip goes faster
function chainsDepart(L, here) {
  L.tarred = 0;
  if ((L.type === 'sea' || L.type === 'river') && (here.tar || 0) >= 1) { here.tar -= 1; L.tarred = 1; }
}
const tarMult = L => L.tarred ? TAR_SPEED : 1;
// goods for a building that don't go the usual way; true when handled here
function chainsDeliver(b, g, n, tr) {
  if ((b.kind === 'dock' || b.kind === 'harbour') && (g === 'rope' || g === 'tar')) {
    if (g === 'rope' && ropeNeed(b)) { b.rope = (b.rope || 0) + n; return true; }
    if (g === 'tar' && S.research.tar && b.link) { b.tar = (b.tar || 0) + n; return true; }
    return false;
  }
  if (b.kind === 'town' && !b.site) {
    if (g === 'peat' && TOWNS[b.town].cold) { add(S.stats.del, 'peat', n); deliver(b, 'coal', n * PEAT_HEAT, tr); return true; }
    if (g === 'remedies' && b.sick > 0) {
      b.sick = Math.max(0, b.sick - n);
      if (b.sick <= 0) { b.sick = 0; b.sickD = S.day; HOOK.toast(`<b>${TOWNS[b.town].name}</b> is well again. Thank you for the remedies!`, 'goal'); repChange(3, `${TOWNS[b.town].name} cured`); }
    }
  }
  return false;
}
// 25e: a weaver with dye makes fine cloth instead of plain cloth; true when it did
function chainsCraft(b) {
  if (b.kind !== 'weaver' || !((b.inp.dye || 0) >= 1) || !S.research.dyeing) return false;
  if (!b.by) b.by = {};
  if ((b.by.finecloth || 0) >= prodCap(b)) return false;
  add(b.inp, 'dye', -1); add(b.by, 'finecloth', 1); add(S.stats.made, 'finecloth', 1);
  return true;
}

// ---------------- 25f: sickness ----------------
const SICK_NEED = 10, SICK_DAYS = 5;
function sickTick() {
  for (const b of S.bld) if (b.sick > 0 && S.day - (b.sickD || 0) >= SICK_DAYS) {
    b.sick = 0; b.sickD = S.day; repChange(-4, `${TOWNS[b.town].name} stayed sick without remedies`);
  }
  if (!S.research.remedies || Math.random() > .12) return;
  const c = S.bld.filter(b => b.kind === 'town' && !b.site && townOpen(b) && b.served && b.lvl >= 2 && !(b.sick > 0) && !(b.sickD && S.day - b.sickD < SICK_DAYS * 2));
  if (!c.length) return;
  const b = c[(Math.random() * c.length) | 0];
  b.sick = SICK_NEED; b.sickD = S.day;
  HOOK.toast(`🤒 <b>Sickness in ${TOWNS[b.town].name}.</b> It grows at half speed until it gets ${SICK_NEED} remedies (within ${SICK_DAYS} days).`, 'bad');
}
const sickMult = b => b.sick > 0 ? .5 : 1;

// ---------------- daily: ice melts, waste piles up, ships bring spices and tea ----------------
const IMPORTS = ['spices', 'tea'];
function chainsDay() {
  for (const b of S.bld) if (b.kind === 'warehouse' && (b.store.ice || 0) > 0 && hasPerish(b)) add(b.store, 'ice', -Math.min(b.store.ice, ICE_PER_DAY));
  const buried = S.bld.filter(b => b.kind === 'town' && !b.site && (b.waste || 0) >= WASTE_CAP);
  if (buried.length) repChange(-1, buried.map(b => TOWNS[b.town].name).join(', ') + (buried.length > 1 ? ' are' : ' is') + ' buried in waste');
  importTick();
  sickTick();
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
  if (b.rope) o.rope = b.rope;
  if (b.tar) o.tar = b.tar;
  if (b.sick) { o.sick = b.sick; o.sickD = b.sickD; }
  return o;
}
function chainsLoad(b, d) {
  if (d.by) { b.by = d.by; b.byF = d.byF || {}; }
  b.mail = d.mail || 0; b.waste = d.waste || 0; b.rope = d.rope || 0; b.tar = d.tar || 0; b.sick = d.sick || 0; b.sickD = d.sickD || 0;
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
  if ((b.kind === 'dock' || b.kind === 'harbour') && (ropeNeed(b) || b.tar || S.research.tar)) {
    h += `<div class="sec"><h4>Rope and tar</h4>`;
    if (ropeNeed(b)) h += `<div class="row">${gdot('rope')}<span style="flex:1">Rope for level ${b.lvl + 1}</span><span class="v">${Math.floor(b.rope || 0)} / ${ropeNeed(b)}</span></div>`;
    if (S.research.tar) h += `<div class="row">${gdot('tar')}<span style="flex:1">Tar (1 per trip, +25% speed)</span><span class="v">${Math.floor(b.tar || 0)}</span></div>`;
    h += `</div>`;
  }
  if (b.kind === 'town' && b.sick > 0) h += `<div class="sec evbox">🤒 <b>Sick!</b> Grows at half speed until it gets ${Math.ceil(b.sick)} more remedies (${Math.max(0, SICK_DAYS - (S.day - b.sickD))} days left).</div>`;
  if (b.kind === 'weaver' && S.research.dyeing) h += `<p class="muted">With dye in stock, each bolt becomes fine cloth (dye ${Math.floor(b.inp.dye || 0)} / ${DYE_WANT}).</p>`;
  if (b.kind === 'warehouse' && (S.research.icehouse || b.store.ice)) h += `<p class="muted">${iced(b) ? '🧊 Ice in stock: fish and milk keep fresh in here.' : 'With ice in stock, fish and milk don’t spoil in here.'}</p>`;
  return h;
}
