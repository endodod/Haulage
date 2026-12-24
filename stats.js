'use strict';
// ======================= statistics screen (T) =======================
// Reads the daily entries in S.hist (see dayTick in sim.js) and the chapter summaries in S.chapSum.
let statRange = 30, statTab = 'all', statGood = null, statLast = 'all'; // statLast: the last non-ledger tab, where T opens
const STAT_RANGES = [[7, '7 days'], [30, '30 days'], [120, '120 days'], ['ch', 'This chapter'], ['all', 'All']];
// point 109: the days shown end with today so far (live: true), rebuilt every second while the screen is open
function liveDay() {
  const T = S.today || {}, frac = (S.t % DAY) / DAY;
  return { d: S.day, live: true, frac, ch: isFree() ? 0 : S.chapter, inc: Math.round(T.inc || 0), upk: Math.round(upkeepPerDay() * frac), del: T.del || 0, spoil: T.spoil || 0, rep: Math.round(S.rep), toll: T.toll || 0, m: Math.round(S.money), g: T.g || {}, tw: T.tw || {}, sp: T.sp || {}, mk: T.mk || {}, us: T.us || {}, rv: T.rv || {}, lo: T.lo || {}, st: stockNow(), fl: fleetNow(), ...roadDay(T) };
}
function statDays() {
  const H = S.hist; let D;
  if (statRange === 'all') D = H.slice();
  else if (statRange === 'ch') { const d0 = Math.floor(S.chT0 / DAY) + 1; D = H.filter(d => d.d >= d0); }
  else D = statRange > 1 ? H.slice(-(statRange - 1)) : [];
  D.push(liveDay());
  return D;
}
const dayLbl = d => d.live ? 'Today so far' : 'Day ' + d.d;
// point 129: Ledger and statistics are one screen. L opens the Ledger tab, T the statistics tab used last.
function openStats(tab) {
  const m = $('modal'); if (isBlocking()) return;
  statTab = tab || statLast; if (statTab !== 'led') statLast = statTab;
  m.classList.remove('hidden'); m.dataset.kind = 'stats'; m._h = ''; renderStats();
}
// a small SVG chart: lines [{v: [...], c, name}] and optional bars [{v, c}] (signed)
function svgChart(days, lines, bars, opt) {
  const W = opt && opt.w || 560, Hh = opt && opt.h || 110, n = days.length;
  if (!n) return '<p class="muted">Fills in at the end of each day.</p>';
  const all = [...lines.flatMap(l => l.v), ...(bars || []).flatMap(b => b.v), 0];
  let lo = Math.min(...all), hi = Math.max(...all, 1);
  if (opt && opt.max) hi = opt.max;
  else if (!(bars && bars.length)) { const v = lines.flatMap(l => l.v); lo = Math.min(...v); hi = Math.max(...v); const p = Math.max(1, (hi - lo) * .1); lo = lo < 0 || lo - p > 0 ? lo - p : 0; hi += p; }
  if (hi === lo) hi = lo + 1;
  // keep the top 14px free for the max label, and pad the sides so edge bars aren't cut in half
  const bw = clamp((W - 8) / n * .7, 2, 28), pad = bars && bars.length ? bw / 2 + 2 : 4;
  const X = i => n === 1 ? W / 2 : i / (n - 1) * (W - 2 * pad) + pad, Y = v => Hh - (v - lo) / (hi - lo) * (Hh - 14);
  let s = `<svg viewBox="0 0 ${W} ${Hh + 18}" class="lchart" role="img" aria-label="${opt && opt.label || 'chart'}">`;
  if (lo < 0) s += `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="#d8ccb8" stroke-dasharray="3 3"/>`;
  for (const B of bars || []) B.v.forEach((v, i) => {
    const y0 = Y(0), y1 = Y(v);
    s += `<rect x="${X(i) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="1.5" fill="${v < 0 ? '#e0765a' : B.c}" opacity=".75"><title>${dayLbl(days[i])}: ${B.name} ${B.fmt ? B.fmt(v) : v}</title></rect>`;
  });
  for (const L of lines) {
    const pts = L.v.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    s += `<polyline points="${pts}" fill="none" stroke="${L.c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (n <= 40) L.v.forEach((v, i) => { s += `<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="transparent"><title>${dayLbl(days[i])}: ${L.name} ${L.fmt ? L.fmt(v) : v}</title></circle>`; });
  }
  // day labels, placed from the right so the newest stays readable; a label that would touch the one to its right is
  // skipped (10px bold text is about 6 units a character). The live entry says "Today", not its day number again.
  const step = Math.max(1, Math.ceil(n / 7)), short = n > 10 && W < 400, lab = [];
  days.forEach((d, i) => { if (i % step === 0 || i === n - 1) lab.push([i, d.live ? 'Today' : short ? String(d.d) : 'Day ' + d.d]); });
  let right = W + 8;
  for (let k = lab.length - 1; k >= 0; k--) {
    const [i, t] = lab[k], w = t.length * 6, cx = clamp(X(i), w / 2, W - w / 2);
    if (cx + w / 2 > right - 6) continue;
    s += `<text x="${cx.toFixed(1)}" y="${Hh + 14}" class="tx" text-anchor="middle">${t}</text>`; right = cx - w / 2;
  }
  s += `<text x="${W - 4}" y="10" class="tx" text-anchor="end">${opt && opt.fmt ? opt.fmt(hi) : Math.round(hi)}</text>`;
  return s + '</svg>';
}
const sumKey = (days, k) => { const o = {}; for (const d of days) for (const x in d[k] || {}) o[x] = (o[x] || 0) + d[k][x]; return o; };
function hbars(obj, label, color) {
  const e = Object.entries(obj).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (!e.length) return '<p class="muted">Nothing in this range yet.</p>';
  const mx = e[0][1];
  return e.map(([k, n]) => `<div class="row">${label(k)}<div style="flex:1">${bar(n / mx, color)}</div><span class="v">${n.toLocaleString('en-US')}</span></div>`).join('');
}
const VEH_NAMES = { rail: 'Trains', river: 'Barges', sea: 'Ferries', cable: 'Gondolas', air: 'Planes', airship: 'Airships' };
function renderStats() {
  const m = $('modal'); if (m.classList.contains('hidden') || m.dataset.kind !== 'stats') return;
  const D = statDays();
  let h = `<div class="sheet panel ledger stats"><div class="ih"><div><h2>Ledger and statistics</h2><div class="sub">Day ${dayNum()} · ${fmt(S.money)} in the bank · upkeep ${fmt(upkeepPerDay())}/day · ${D.length} day${D.length === 1 ? '' : 's'} shown</div></div><button class="x" data-act="close">×</button></div>`;
  h += `<div class="seg3 stab">${[['led', 'Ledger'], ['all', 'Overview'], ['res', 'Per resource'], ['wk', 'Workers']].map(([k, t]) => `<button data-stab="${k}" class="${statTab === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  h += `<div class="seg3 srange">${STAT_RANGES.map(([k, t]) => `<button data-srange="${k}" class="${statRange === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  if (statTab === 'led') { h += ledgerHTML(D) + `</div>`; liveSheet(m, h); return; } // point 129 (ui.js)
  if (statTab === 'res') { h += resStats(D) + `</div>`; liveSheet(m, h); return; }
  if (statTab === 'wk') { h = h.replace(/<div class="seg3 srange">.*?<\/div>/, '') + workersHTML() + `</div>`; liveSheet(m, h); return; } // point 112 (workers.js)
  h += `<div class="lg">`;
  h += `<div class="lcard"><h4>Reputation</h4>${svgChart(D, [{ v: D.map(d => d.rep), c: '#e9a23b', name: 'reputation' }], null, { w: 260, h: 90, max: 100, label: 'Reputation per day' })}</div>`;
  const f = fleetNow(), fv = Object.entries(f.v);
  h += `<div class="lcard"><h4>Fleet and network</h4><div class="kv"><span>Trucks</span><b>${f.tr}</b></div><div class="kv"><span>Parked right now</span><b>${f.idle}</b></div>${fv.map(([t, n]) => `<div class="kv"><span>${VEH_NAMES[t] || t}</span><b>${n}</b></div>`).join('')}<div class="kv"><span>Lines</span><b>${f.ln}</b></div><div class="kv"><span>Buildings</span><b>${f.bld}</b></div><div class="kv"><span>Depots</span><b>${S.bld.filter(b => b.kind === 'depot').length}</b></div></div>`;
  h += roadScoreHTML(D); // point 73 (roads.js)
  const fl = D.filter(d => d.fl);
  h += `<div class="lcard"><h4>Trucks over time <span class="key"><i style="background:#5b8fd1"></i>all <i style="background:#e9a23b"></i>parked</span></h4>${svgChart(fl, [{ v: fl.map(d => d.fl.tr), c: '#5b8fd1', name: 'trucks' }, { v: fl.map(d => d.fl.idle), c: '#e9a23b', name: 'parked' }], null, { w: 260, h: 90, label: 'Trucks per day' })}</div>`;
  h += `<div class="lcard"><h4>Deliveries per good</h4>${hbars(sumKey(D, 'g'), g => `<span style="width:96px">${gdot(g)}${GOODS[g] ? GOODS[g].name : g}</span>`, 'g')}</div>`;
  h += `<div class="lcard"><h4>Deliveries per town</h4>${hbars(sumKey(D, 'tw'), t => `<span style="width:96px">${townName(t)}</span>`, 'b')}</div>`;
  h += `<div class="lcard"><h4>Spoiled per good</h4>${hbars(sumKey(D, 'sp'), g => `<span style="width:96px">${gdot(g)}${GOODS[g] ? GOODS[g].name : g}</span>`)}<div class="kv" style="margin-top:6px"><span>Lost in transit, all time</span><b>${S.stats.lost || 0}</b></div></div>`;
  if (!isFree() || (S.chapSum && S.chapSum.length)) {
    const cs = S.chapSum || [];
    h += `<div class="lcard wide"><h4>Chapters${!isFree() ? ` <span class="key">★ ${totalStars()} / ${CHAPTERS.length * 3} stars</span>` : ''}</h4>${cs.length ? `<table class="lt"><tr><th>Chapter</th><th class="n">Days</th><th class="n">Money at end</th><th class="n">Delivered</th><th class="n">Spoiled</th><th>Stars</th></tr>${cs.map(c => `<tr><td><b>${c.ch}</b> · ${CHAPTERS[c.ch - 1] ? CHAPTERS[c.ch - 1].name : ''}</td><td class="n">${c.days}</td><td class="n">${fmt(c.money)}</td><td class="n">${(c.del || 0).toLocaleString('en-US')}</td><td class="n">${c.spoil || 0}</td><td><span class="stars">${starsHTML(c.stars)}</span></td></tr>`).join('')}</table>` : '<p class="muted">Finish a chapter to see its summary here.</p>'}${!isFree() ? `<p class="muted" style="margin-top:6px">Stars: ${STAR_NAMES.join(' · ')}</p>` : ''}</div>`;
  }
  h += `</div></div>`;
  liveSheet(m, h);
}
// ---- per-resource tab (point 66): one good's flow over time, and the buildings that make and use it ----
const goodName = g => GOODS[g] ? GOODS[g].name : g;
const RES_KEYS = ['mk', 'us', 'g', 'sp', 'lo', 'rv'];
function resGoods(D) {
  const tot = {}, bump = (g, n) => { if (GOODS[g] && n > 0) tot[g] = (tot[g] || 0) + n; };
  for (const d of D) for (const k of RES_KEYS) for (const g in d[k] || {}) bump(g, k === 'rv' ? d[k][g] / 10 : d[k][g]);
  const st = stockNow(); for (const g in st) bump(g, .001);
  for (const g in S.stats.made || {}) bump(g, .0001);
  return Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
}
function resMakers(g) {
  const mk = [], us = [];
  for (const k in KINDS) {
    const K = KINDS[k];
    if (K.out === g || (K.by && K.by[g])) mk.push(k);
    if (K.inp && K.inp[g] != null) us.push(k);
  }
  if (g === 'finecloth' && KINDS.weaver && !mk.includes('weaver')) mk.push('weaver'); // a weaver with dye (chains.js)
  if (g === 'dye' && KINDS.weaver && !us.includes('weaver')) us.push('weaver');
  return { mk, us };
}
function kindRows(kinds, what) {
  if (!kinds.length) return `<p class="muted">No building ${what} it.</p>`;
  return kinds.map(k => {
    const n = S.bld.filter(b => b.kind === k).length, K = KINDS[k];
    const rec = K.inp && K.out ? ' <span class="muted">(' + Object.entries(K.inp).map(([x, c]) => c + ' ' + goodName(x)).join(' + ') + ' → ' + goodName(K.out) + ')</span>' : '';
    return `<div class="kv"><span>${K.name}${rec}</span><b>${n ? n + ' built' : '<span class="muted">none</span>'}</b></div>`;
  }).join('');
}
// ---- flow table (point 100): every good in one table, per day (point 108; was per minute, 1 day = 60 game seconds) ----
// made, turned into other goods by workshops, delivered to towns, spoiled or lost, and what is left over (piling up)
function flowRates(D) {
  D = D.filter(d => !d.live); // today is added below from S.today
  const frac = (S.t % DAY) / DAY, days = D.length + frac, T0 = S.today || {}, keys = ['mk', 'us', 'g', 'sp', 'lo'];
  const o = {};
  const put = (src, w) => { for (const k of keys) for (const g in (src && src[k]) || {}) { if (!GOODS[g]) continue; (o[g] = o[g] || { mk: 0, us: 0, g: 0, sp: 0, lo: 0 })[k] += src[k][g] * w; } };
  for (const d of D) put(d, 1);
  put(T0, 1);
  return { days, rows: Object.entries(o).map(([g, v]) => ({ g, mk: v.mk / days, us: v.us / days, dl: v.g / days, ls: (v.sp + v.lo) / days })) };
}
const rate = v => !v ? '<span class="muted">0</span>' : v < 0.05 ? '<0.1' : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US');
function flowTable(D, sel) {
  const F = flowRates(D);
  if (F.days < .25 || !F.rows.length) return `<div class="lcard wide flow"><h4>Flow per day</h4><p class="muted">Fills in once goods are made.</p></div>`;
  const rows = F.rows.filter(r => r.mk + r.us + r.dl + r.ls > 0).sort((a, b) => b.mk - a.mk || b.dl - a.dl);
  let h = `<div class="lcard wide flow"><h4><span>Flow per day</span> <span class="key">${F.days >= 1.5 ? 'average over the last ' + Math.round(F.days) + ' days' : 'estimated from today so far'} · updates live</span></h4>`;
  h += `<table class="lt flowt"><tr><th>Good</th><th class="n">Made</th><th class="n">Into other goods</th><th class="n">To towns</th><th class="n">Spoiled or lost</th><th class="n" title="Made minus everything above: positive piles up in storage, negative comes out of stock">Left over</th></tr>`;
  for (const r of rows) {
    const left = r.mk - r.us - r.dl - r.ls, lc = Math.abs(left) < .05 ? '' : left > 0 ? ' fup' : ' fdn';
    h += `<tr data-sgood="${r.g}" class="${r.g === sel ? 'on' : ''}"><td>${gdot(r.g)}${goodName(r.g)}</td><td class="n">${rate(r.mk)}</td><td class="n">${rate(r.us)}</td><td class="n">${rate(r.dl)}</td><td class="n">${rate(r.ls)}</td><td class="n${lc}">${Math.abs(left) < .05 ? '<span class="muted">0</span>' : (left > 0 ? '+' : '−') + rate(Math.abs(left))}</td></tr>`;
  }
  return h + `</table><p class="muted" style="margin:4px 0 0">Click a row for its charts below. Left over: plus piles up in storage or on trucks, minus comes out of stock.</p></div>`;
}
function resStats(D) {
  const gs = resGoods(D);
  if (!gs.length) return `<div class="lg"><div class="lcard wide"><p class="muted">No goods made yet. Build a farm, mine or other producer and its numbers show up here as soon as goods are made.</p></div></div>`;
  if (!gs.includes(statGood)) statGood = gs[0];
  const g = statGood, per = k => D.map(d => (d[k] && d[k][g]) || 0), tot = k => per(k).reduce((a, b) => a + b, 0);
  const mk = per('mk'), us = per('us'), dl = per('g'), sp = per('sp'), lo = per('lo'), rv = per('rv');
  const loss = sp.map((v, i) => v + lo[i]), stD = D.filter(d => d.st), stock = stockNow()[g] || 0;
  const old = D.filter(d => !d.mk).length;
  let h = `<div class="lg">${flowTable(D, g)}</div><div class="sgoods">${gs.map(x => `<button data-sgood="${x}" class="${x === g ? 'on' : ''}">${gdot(x)}${goodName(x)}</button>`).join('')}</div>`;
  h += `<div class="lg">`;
  h += `<div class="lcard wide"><h4><span>${gdot(g)}${goodName(g)} per day</span> <span class="key"><i style="background:#5b8fd1"></i>made <i style="background:#e9a23b"></i>used by workshops <i style="background:#58a87a"></i>delivered to towns <i style="background:#e0765a"></i>spoiled or lost</span></h4>${svgChart(D, [{ v: mk, c: '#5b8fd1', name: 'made' }, { v: us, c: '#e9a23b', name: 'used' }, { v: dl, c: '#58a87a', name: 'delivered' }, { v: loss, c: '#e0765a', name: 'spoiled or lost' }], null, { h: 100, label: goodName(g) + ' per day' })}${old ? `<p class="muted" style="margin:4px 0 0">${old} older day${old === 1 ? '' : 's'} from before this tab only have deliveries and spoilage.</p>` : ''}</div>`;
  const avg = tot('g') ? tot('rv') / tot('g') : 0;
  h += `<div class="lcard"><h4>In this range</h4><div class="kv"><span>Made</span><b>${tot('mk').toLocaleString('en-US')}</b></div><div class="kv"><span>Used by workshops</span><b>${tot('us').toLocaleString('en-US')}</b></div><div class="kv"><span>Delivered to towns</span><b>${tot('g').toLocaleString('en-US')}</b></div><div class="kv"><span>Spoiled</span><b>${tot('sp')}</b></div><div class="kv"><span>Lost in transit</span><b>${tot('lo')}</b></div><div class="kv"><span>Income</span><b>${fmt(tot('rv'))}</b></div>${avg ? `<div class="kv"><span>Average per load sold</span><b>${fmt(Math.round(avg))}</b></div>` : ''}<div class="kv"><span>Base price</span><b>${fmt(PRICE[g] || 0)}</b></div><div class="kv"><span>Stockpiled right now</span><b>${stock.toLocaleString('en-US')}</b></div></div>`;
  h += `<div class="lcard"><h4>Income per day</h4>${svgChart(D, [], [{ v: rv, c: '#58a87a', name: 'income', fmt }], { w: 260, h: 90, fmt, label: 'Income from ' + goodName(g) })}</div>`;
  h += `<div class="lcard"><h4>Stockpiled at day end</h4>${svgChart(stD, [{ v: stD.map(d => d.st[g] || 0), c: '#8a6fc4', name: 'in stock' }], null, { w: 260, h: 90, label: goodName(g) + ' in stock' })}</div>`;
  const R = resMakers(g), towns = S.bld.filter(b => b.kind === 'town' && townOpen(b) && townWants(b).includes(g)).map(b => TOWNS[b.town].name);
  h += `<div class="lcard"><h4>Made by</h4>${kindRows(R.mk, 'makes')}</div>`;
  h += `<div class="lcard"><h4>Used by</h4>${kindRows(R.us, 'uses')}<div class="kv" style="margin-top:6px"><span>Towns that want it now</span><b>${towns.length ? towns.join(', ') : '<span class="muted">none</span>'}</b></div></div>`;
  const tg = {}; for (const k in S.stats.tg || {}) { const [t, x] = k.split(':'); if (x === g) tg[t] = S.stats.tg[k]; }
  h += `<div class="lcard"><h4>Delivered per town, all time</h4>${hbars(tg, t => `<span style="width:96px">${townName(t)}</span>`, 'b')}</div>`;
  return h + `</div>`;
}
function initStats() {
  $('modal').addEventListener('click', e => {
    const t = e.target.closest('[data-stab]'), gb = e.target.closest('[data-sgood]');
    if (t || gb) { if (t) { statTab = t.dataset.stab; if (statTab !== 'led') statLast = statTab; } if (gb) statGood = gb.dataset.sgood; HOOK.sound('click'); renderStats(); if (t) { const sh = $('modal').querySelector('.ledger.stats'); if (sh) sh.scrollTop = 0; } return; } // point 132: swap content in place, no pop-in, same size
    const b = e.target.closest('[data-srange]'); if (!b) return;
    const v = b.dataset.srange; statRange = isNaN(+v) ? v : +v; HOOK.sound('click'); renderStats();
  });
}
