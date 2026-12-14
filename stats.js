'use strict';
// ======================= statistics screen (T) =======================
// Reads the daily entries in S.hist (see dayTick in sim.js) and the chapter summaries in S.chapSum.
let statRange = 30;
const STAT_RANGES = [[7, '7 days'], [30, '30 days'], [120, '120 days'], ['ch', 'This chapter'], ['all', 'All']];
function statDays() {
  const H = S.hist;
  if (statRange === 'all') return H.slice();
  if (statRange === 'ch') { const d0 = Math.floor(S.chT0 / DAY) + 1; return H.filter(d => d.d >= d0); }
  return H.slice(-statRange);
}
function openStats() { const m = $('modal'); if (isBlocking()) return; m.classList.remove('hidden'); m.dataset.kind = 'stats'; m._h = ''; renderStats(); }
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
    s += `<rect x="${X(i) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="1.5" fill="${v < 0 ? '#e0765a' : B.c}" opacity=".75"><title>Day ${days[i].d}: ${B.name} ${B.fmt ? B.fmt(v) : v}</title></rect>`;
  });
  for (const L of lines) {
    const pts = L.v.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    s += `<polyline points="${pts}" fill="none" stroke="${L.c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (n <= 40) L.v.forEach((v, i) => { s += `<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="transparent"><title>Day ${days[i].d}: ${L.name} ${L.fmt ? L.fmt(v) : v}</title></circle>`; });
  }
  const step = Math.max(1, Math.ceil(n / 7));
  days.forEach((d, i) => { if (i % step === 0) s += `<text x="${Math.min(X(i), W - 40)}" y="${Hh + 14}" class="tx">${n > 10 && W < 400 ? d.d : 'Day ' + d.d}</text>`; });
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
  const D = statDays(), money = D.map(d => d.m != null ? d.m : 0), profit = D.map(d => d.inc - d.upk);
  const sumN = k => D.reduce((a, d) => a + (d[k] || 0), 0);
  let h = `<div class="sheet panel ledger stats"><div class="ih"><div><h2>Statistics</h2><div class="sub">Day ${dayNum()} · ${fmt(S.money)} in the bank · ${D.length} day${D.length === 1 ? '' : 's'} shown</div></div><button class="x" data-act="close">×</button></div>`;
  h += `<div class="seg3 srange">${STAT_RANGES.map(([k, t]) => `<button data-srange="${k}" class="${statRange === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  h += `<div class="lg">`;
  h += `<div class="lcard wide"><h4>Money in the bank</h4>${svgChart(D, [{ v: money, c: '#5b8fd1', name: 'money', fmt }], null, { h: 90, fmt, label: 'Money per day' })}</div>`;
  h += `<div class="lcard wide"><h4>Daily profit <span class="key"><i style="background:#58a87a"></i>profit <i style="background:#e0765a"></i>loss</span></h4>${svgChart(D, [], [{ v: profit, c: '#58a87a', name: 'profit', fmt }], { h: 80, fmt, label: 'Profit per day' })}</div>`;
  h += `<div class="lcard"><h4>In this range</h4><div class="kv"><span>Earned</span><b>${fmt(sumN('inc'))}</b></div><div class="kv"><span>Upkeep</span><b>${fmt(sumN('upk'))}</b></div><div class="kv"><span>Profit</span><b>${fmt(sumN('inc') - sumN('upk'))}</b></div><div class="kv"><span>Goods delivered</span><b>${sumN('del').toLocaleString('en-US')}</b></div><div class="kv"><span>Goods spoiled</span><b>${sumN('spoil')}</b></div>${S.debt ? `<div class="kv"><span>Debt</span><b>${fmt(S.debt)}</b></div>` : ''}</div>`;
  h += `<div class="lcard"><h4>Reputation</h4>${svgChart(D, [{ v: D.map(d => d.rep), c: '#e9a23b', name: 'reputation' }], null, { w: 260, h: 90, max: 100, label: 'Reputation per day' })}</div>`;
  const f = fleetNow(), fv = Object.entries(f.v);
  h += `<div class="lcard"><h4>Fleet and network</h4><div class="kv"><span>Trucks</span><b>${f.tr}</b></div><div class="kv"><span>Parked right now</span><b>${f.idle}</b></div>${fv.map(([t, n]) => `<div class="kv"><span>${VEH_NAMES[t] || t}</span><b>${n}</b></div>`).join('')}<div class="kv"><span>Lines</span><b>${f.ln}</b></div><div class="kv"><span>Buildings</span><b>${f.bld}</b></div><div class="kv"><span>Depots</span><b>${S.bld.filter(b => b.kind === 'depot').length}</b></div></div>`;
  const fl = D.filter(d => d.fl);
  h += `<div class="lcard"><h4>Trucks over time <span class="key"><i style="background:#5b8fd1"></i>all <i style="background:#e9a23b"></i>parked</span></h4>${svgChart(fl, [{ v: fl.map(d => d.fl.tr), c: '#5b8fd1', name: 'trucks' }, { v: fl.map(d => d.fl.idle), c: '#e9a23b', name: 'parked' }], null, { w: 260, h: 90, label: 'Trucks per day' })}</div>`;
  h += `<div class="lcard"><h4>Deliveries per good</h4>${hbars(sumKey(D, 'g'), g => `<span style="width:96px">${gdot(g)}${GOODS[g] ? GOODS[g].name : g}</span>`, 'g')}</div>`;
  h += `<div class="lcard"><h4>Deliveries per town</h4>${hbars(sumKey(D, 'tw'), t => `<span style="width:96px">${townName(t)}</span>`, 'b')}</div>`;
  h += `<div class="lcard"><h4>Spoiled per good</h4>${hbars(sumKey(D, 'sp'), g => `<span style="width:96px">${gdot(g)}${GOODS[g] ? GOODS[g].name : g}</span>`)}<div class="kv" style="margin-top:6px"><span>Lost in transit, all time</span><b>${S.stats.lost || 0}</b></div></div>`;
  if (!isFree() || (S.chapSum && S.chapSum.length)) {
    const cs = S.chapSum || [];
    h += `<div class="lcard wide"><h4>Chapters</h4>${cs.length ? `<table class="lt"><tr><th>Chapter</th><th class="n">Days</th><th class="n">Money at end</th><th class="n">Delivered</th><th class="n">Spoiled</th><th>Stars</th></tr>${cs.map(c => `<tr><td><b>${c.ch}</b> · ${CHAPTERS[c.ch - 1] ? CHAPTERS[c.ch - 1].name : ''}</td><td class="n">${c.days}</td><td class="n">${fmt(c.money)}</td><td class="n">${(c.del || 0).toLocaleString('en-US')}</td><td class="n">${c.spoil || 0}</td><td><span class="stars">${starsHTML(c.stars)}</span></td></tr>`).join('')}</table>` : '<p class="muted">Finish a chapter to see its summary here.</p>'}</div>`;
  }
  h += `</div></div>`;
  if (m._h !== h) { m.innerHTML = h; m._h = h; }
}
function initStats() {
  $('modal').addEventListener('click', e => {
    const b = e.target.closest('[data-srange]'); if (!b) return;
    const v = b.dataset.srange; statRange = isNaN(+v) ? v : +v; HOOK.sound('click'); $('modal')._h = ''; renderStats();
  });
  const btn = $('btnStats'); if (btn) btn.onclick = () => { HOOK.sound('click'); openStats(); };
}
