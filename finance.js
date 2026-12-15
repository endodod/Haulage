'use strict';
// ======================= 49. Finances that matter later =======================
// a) upkeep grows faster than the network once it is big (more than linear past NET_FREE assets)
// b) loan interest climbs in steps the more you owe; deep debt with an empty bank worries creditors
// c) a quarterly report (one season) with profit per chain, so the player sees which chain loses money
// All numbers here are first guesses for the balance pass (point 12).

// ---- a) network size surcharge on upkeep
const NET_FREE = 150, NET_STEP = 100, NET_K = .25, NET_POW = 1, NET_MAX = 1.75; // tuned in point 12: linear and capped, so a big late network pays more but isn't crushed
function netAssets() {
  let n = 0;
  for (const b of S.bld) if (b.kind !== 'town' && !isDeco(b.kind)) n++;
  n += S.trucks.length + (S.belts || []).length;
  for (const L of S.links) n += Math.max(1, L.stops.length - 1);
  return n;
}
// 1 up to NET_FREE assets, then +25% per 100 more, at most ×1.75: 250 assets → ×1.25, 350 → ×1.5, 450+ → ×1.75
const netUpkeepMult = () => Math.min(NET_MAX, 1 + NET_K * Math.pow(Math.max(0, netAssets() - NET_FREE) / NET_STEP, NET_POW));

// ---- b) loan interest in steps
const LOAN_TIERS = [[5000, .01], [10000, .015], [Infinity, .025]];
function loanInterest(d) {
  let rest = d || 0, lo = 0, i = 0;
  for (const [hi, r] of LOAN_TIERS) { const part = Math.min(rest, hi - lo); if (part <= 0) break; i += part * r; rest -= part; lo = hi; }
  return Math.round(i);
}
const loanRateAt = d => (LOAN_TIERS.find(([hi]) => d < hi) || LOAN_TIERS[LOAN_TIERS.length - 1])[1];
const CREDITOR_DEBT = 12000;
function creditorsDay() {
  if ((S.debt || 0) >= CREDITOR_DEBT && S.money < 0) {
    repChange(-1, 'Creditors worry about your debt');
    if (!S.fin.warned) { S.fin.warned = 1; HOOK.toast(`💸 <b>Your creditors are nervous.</b> You owe ${fmt(S.debt)} with an empty bank: reputation drops every day until you repay some or get back in the black.`, 'bad'); }
  } else if ((S.debt || 0) < CREDITOR_DEBT) S.fin.warned = 0;
}

// ---- c) quarterly report, profit per chain
function finInit() {
  if (!S.fin || typeof S.fin !== 'object') S.fin = {};
  const F = S.fin;
  if (!F.rev) F.rev = {}; if (!F.cost) F.cost = {}; if (!F.used) F.used = {};
  if (F.haul == null) F.haul = 0; if (F.int == null) F.int = 0; if (F.other == null) F.other = 0;
  if (F.q == null) F.q = 0;
  return F;
}
function finSale(g, pay) { if (pay > 0) { add(finInit().rev, g, pay); add(S.today.rv, g, pay); } }
// a workshop used its recipe: remember which goods fed which product, to split the input chains' costs
function finUse(b) {
  const K = KINDS[b.kind]; if (!K.inp || !K.out) return;
  const U = finInit().used;
  for (const g in K.inp) { if (!U[g]) U[g] = {}; add(U[g], K.out, K.inp[g]); }
}
function bldUpkeep(b) { return upkeepOf(b.kind) * (1 + .5 * (b.lvl - 1)); }
// split today's upkeep: producers to their good, depots, warehouses, ports, trucks and lines to hauling
function finDay(total, interest) {
  const F = finInit(), raw = {};
  let all = 0, haul = 0;
  for (const b of S.bld) {
    if (b.kind === 'town') continue;
    const u = bldUpkeep(b); all += u;
    if ((isGather(b.kind) || isMake(b.kind)) && KINDS[b.kind].out) add(raw, KINDS[b.kind].out, u);
    else haul += u;
  }
  const veh = S.trucks.length * UPKEEP.truck + S.links.reduce((a, L) => a + (UPKEEP[L.type] || 0) * (L.stops.length - 1), 0) + (S.belts || []).length * UPKEEP.belt;
  all += veh; haul += veh;
  const k = all > 0 ? total / all : 0; // difficulty and size surcharges spread evenly
  for (const g in raw) add(F.cost, g, raw[g] * k);
  F.haul += haul * k; F.int += interest || 0;
  if (S.day % SEASON_DAYS === 0) finQuarter();
}
// cost of a good's whole chain: its producers plus the share of every input chain it used
function chainCost(g, F, seen) {
  if (seen.has(g)) return 0; seen.add(g);
  let c = F.cost[g] || 0;
  for (const i in F.used) {
    const u = F.used[i], tot = Object.values(u).reduce((a, b) => a + b, 0);
    if (u[g] && tot > 0) c += chainCost(i, F, seen) * u[g] / tot;
  }
  seen.delete(g);
  return c;
}
function finQuarter() {
  const F = finInit(), rows = [];
  const sold = Object.keys(F.rev), made = Object.keys(F.cost);
  for (const g of sold) { const c = chainCost(g, F, new Set()); rows.push({ g, rev: Math.round(F.rev[g]), cost: Math.round(c), p: Math.round(F.rev[g] - c) }); }
  // goods made but never sold or used: their cost is a loss of its own
  for (const g of made) if (!F.rev[g] && !F.used[g] && F.cost[g] >= 1) rows.push({ g, rev: 0, cost: Math.round(F.cost[g]), p: -Math.round(F.cost[g]), unsold: 1 });
  rows.sort((a, b) => b.p - a.p);
  const rev = rows.reduce((a, r) => a + r.rev, 0), cost = rows.reduce((a, r) => a + r.cost, 0);
  F.q++;
  F.last = { q: F.q, season: SEASONS[(seasonIdx() + 3) % 4], day: S.day, rows, haul: Math.round(F.haul), int: Math.round(F.int), profit: Math.round(rev - cost - F.haul - F.int) };
  F.rev = {}; F.cost = {}; F.used = {}; F.haul = 0; F.int = 0;
  const loss = rows.filter(r => r.p < 0 && !r.unsold);
  if (rows.length) HOOK.toast(`📒 <b>Quarter report (${F.last.season}).</b> Profit ${fmt(F.last.profit)}. ${loss.length ? `Losing money: ${loss.slice(0, 3).map(r => GOODS[r.g].name).join(', ')}.` : rows[0].p > 0 ? `Best chain: ${GOODS[rows[0].g].name}.` : ''} Details in the ledger (<kbd>L</kbd>).`, loss.length ? 'bad' : 'big');
}
function finLedgerHTML() {
  const L = S.fin && S.fin.last, n = netAssets(), mu = netUpkeepMult();
  let s = `<div class="lcard"><h4>Network size</h4><div class="kv"><span>Buildings, trucks, lines</span><b>${n}</b></div><div class="kv"><span>Upkeep surcharge</span><b>${mu > 1.005 ? '+' + Math.round((mu - 1) * 100) + '%' : 'none yet'}</b></div><p class="muted" style="margin-top:6px">Past ${NET_FREE} assets every extra one makes all upkeep a little dearer. Remove what doesn't pay.</p></div>`;
  s += `<div class="lcard wide"><h4>Last quarter by chain${L ? ` · ${L.season}` : ''}</h4>`;
  if (!L) s += `<p class="muted">The first report comes at the end of this season (every ${SEASON_DAYS} days).</p>`;
  else {
    s += `<table class="lt"><tr><th>Chain</th><th class="n">Sales</th><th class="n">Upkeep</th><th class="n">Profit</th></tr>` + L.rows.map(r => `<tr><td>${gdot(r.g)}${GOODS[r.g].name}${r.unsold ? ' <span class="muted">(not sold)</span>' : ''}</td><td class="n">${fmt(r.rev)}</td><td class="n">${fmt(r.cost)}</td><td class="n" style="color:${r.p < 0 ? 'var(--bad)' : 'var(--good)'}">${fmt(r.p)}</td></tr>`).join('') +
      `<tr><td>Hauling (depots, trucks, lines)</td><td></td><td class="n">${fmt(L.haul)}</td><td class="n" style="color:var(--bad)">${fmt(-L.haul)}</td></tr>` + (L.int ? `<tr><td>Loan interest</td><td></td><td class="n">${fmt(L.int)}</td><td class="n" style="color:var(--bad)">${fmt(-L.int)}</td></tr>` : '') +
      `<tr><td><b>Total</b></td><td></td><td></td><td class="n"><b style="color:${L.profit < 0 ? 'var(--bad)' : 'var(--good)'}">${fmt(L.profit)}</b></td></tr></table><p class="muted" style="margin-top:6px">A chain's upkeep includes its share of the workshops and gatherers that fed it. Contracts and bonuses are not in here.</p>`;
  }
  return s + '</div>';
}
