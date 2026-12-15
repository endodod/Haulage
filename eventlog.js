'use strict';
// ======================= full event log (point 75, key E) =======================
// Every toast (except error beeps from your own clicks) is kept in S.evlog with its day, time,
// category and, where it can be found, a place on the map. The log screen groups it by day,
// newest first, with filters by category and region, a search box and a Show button per entry.
const EVLOG_MAX = 500;
const EV_CATS = [
  ['town', 'Towns', /grew to level|shr[aiu]nk|village|got through the winter|landmark|Work starts on|is finished/i],
  ['contract', 'Contracts', /contract|relief/i],
  ['goal', 'Goals', /Goal complete|chapter|star|Free play/i],
  ['research', 'Research', /Research/],
  ['rival', 'Rival', null], // filled in below (the rival's name)
  ['loss', 'Losses', /lost|spoil|Robbed|bandit|broke down|breakdown/i],
  ['money', 'Money', /loan|debt|interest|upkeep|bank|creditor|quarter|profit|\$|tax/i],
  ['season', 'Seasons', /winter|spring|summer|autumn|snow/i],
  ['build', 'Your actions', /^(Demolished|Removed |Belt removed|Stop added|Conveyor belt built|Game saved|Trucks renewed|Depot refitted|Restarted)|upgraded to level|renewed|opened ·|The line now/],
  ['event', 'Events', /./],
];
const evCatName = c => (EV_CATS.find(x => x[0] === c) || [0, 'Other'])[1];
function evCat(txt, type) {
  for (const [c, , re] of EV_CATS) {
    if (c === 'rival') { if (typeof RIVAL !== 'undefined' && txt.includes(RIVAL)) return c; continue; }
    if (c === 'build' && re.test(txt)) return c;
    if (c !== 'build' && re && re.test(txt)) return c;
  }
  return type === 'bad' ? 'loss' : 'event';
}
const evPlain = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };
// find a place for the entry: an explicit spot, else the first town or region named in the text
function evPlace(txt) {
  let best = null, at = 1e9;
  for (const b of S.bld) {
    if (b.kind !== 'town' || !TOWNS[b.town]) continue;
    const i = txt.indexOf(TOWNS[b.town].name); if (i >= 0 && i < at) { at = i; best = [b.x + (b.w || 1) / 2, b.y + (b.h || 1) / 2, b.id]; }
  }
  if (best) return best;
  for (const r in REGIONS) if (txt.includes(REGIONS[r].name)) return [REGIONS[r].cx, REGIONS[r].cy, 0];
  return null;
}
function evRegion(p) { if (!p || typeof W === 'undefined' || !W.reg) return 0; const x = Math.floor(p[0]), y = Math.floor(p[1]); return inb(x, y) ? W.reg[idx(x, y)] || 0 : 0; }
// HOOK.toastAt(x, y) right before a toast gives that toast an exact place (tiles)
let evNextAt = null;
HOOK.toastAt = (x, y, id) => { evNextAt = [x, y, id || 0]; };
function evRecord(html, type) {
  if (typeof S === 'undefined' || !S || type === 'err') { evNextAt = null; return; }
  if (!S.evlog) S.evlog = [];
  const txt = evPlain(html); if (!txt) return;
  const p = evNextAt || evPlace(txt); evNextAt = null;
  S.evlog.unshift({ t: Math.round(S.t * 10) / 10, d: dayNum(), c: evCat(txt, type), ty: type || '', h: html, p, r: evRegion(p) });
  if (S.evlog.length > EVLOG_MAX) S.evlog.length = EVLOG_MAX;
  evBadge(1);
  if (!$('modal').classList.contains('hidden') && $('modal').dataset.kind === 'evlog') renderEvList();
}
let evUnseen = 0;
function evBadge(n) { evUnseen = n ? evUnseen + n : 0; const b = $('evBadge'); if (b) { b.textContent = evUnseen > 99 ? '99+' : evUnseen; b.classList.toggle('hidden', !evUnseen); } }
// ---- the log screen ----
const EVF = { q: '', cat: 'all', reg: 0, open: new Set() };
function evClock(t) { const f = (t % DAY) / DAY * 24, h = Math.floor(f), m = Math.floor((f - h) * 60 / 5) * 5; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
function openEventLog() {
  const m = $('modal'); if (isBlocking()) return;
  m.classList.remove('hidden'); m.dataset.kind = 'evlog'; m._h = 'evlog';
  const regs = [...new Set((S.evlog || []).map(e => e.r).filter(Boolean))].sort((a, b) => a - b);
  m.innerHTML = `<div class="sheet panel ledger evlog"><div class="ih"><div><h2>Event log</h2><div class="sub">Everything that happened, newest first · the last ${EVLOG_MAX} entries are kept</div></div><button class="x" data-act="close">×</button></div>
    <div class="evtools"><input id="evq" type="search" placeholder="Search the log…" value="${EVF.q.replace(/"/g, '&quot;')}" autocomplete="off">
    <select id="evreg"><option value="0">All regions</option>${regs.map(r => `<option value="${r}" ${+EVF.reg === r ? 'selected' : ''}>${REGIONS[r] ? REGIONS[r].name : 'Region ' + r}</option>`).join('')}</select></div>
    <div class="sgoods evcats">${[['all', 'All'], ...EV_CATS.map(c => [c[0], c[1]])].map(([k, t]) => `<button data-evcat="${k}" class="${EVF.cat === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div id="evlist"></div></div>`;
  evBadge(0); renderEvList();
}
function evMatches(e) {
  if (EVF.cat !== 'all' && e.c !== EVF.cat) return false;
  if (+EVF.reg && e.r !== +EVF.reg) return false;
  if (EVF.q) { const q = EVF.q.toLowerCase(); if (!evPlain(e.h).toLowerCase().includes(q) && !evCatName(e.c).toLowerCase().includes(q)) return false; }
  return true;
}
function renderEvList() {
  const box = $('evlist'); if (!box) return;
  const L = (S.evlog || []).filter(evMatches);
  if (!L.length) { box.innerHTML = `<p class="muted" style="padding:14px 4px">${(S.evlog || []).length ? 'Nothing matches these filters.' : 'Nothing has happened yet. Events, goals, contracts and more show up here as they happen.'}</p>`; return; }
  let h = '', day = -1;
  for (const e of L) {
    if (e.d !== day) { if (day >= 0) h += '</div>'; day = e.d; h += `<div class="evday"><h4>Day ${day}</h4>`; }
    const k = e.t + ':' + e.h.length, op = EVF.open.has(k);
    h += `<div class="evrow ${e.ty || ''} ${op ? 'open' : ''}" data-evk="${k}"><div class="evline"><span class="evt">${evClock(e.t)}</span><span class="evc c-${e.c}">${evCatName(e.c)}</span><span class="evx">${op ? e.h : evPlain(e.h)}</span></div>`;
    if (op) h += `<div class="evmore"><span class="muted">Day ${e.d}, ${evClock(e.t)}${e.r && REGIONS[e.r] ? ' · ' + REGIONS[e.r].name : ''}</span>${e.p ? `<button class="btn sm" data-evshow="${k}">Show on map</button>` : ''}</div>`;
    h += '</div>';
  }
  box.innerHTML = h + '</div>';
}
function evShow(e) {
  closeModal(); glideTo(e.p[0] * TS, e.p[1] * TS);
  if (e.p[2] && BY.get(e.p[2]) && typeof select === 'function') select(e.p[2]);
}
function initEventLog() {
  const base = HOOK.toast;
  HOOK.toast = (html, type) => { base(html, type); try { evRecord(html, type); } catch (err) { /* the log must never break a toast */ } };
  const m = $('modal');
  m.addEventListener('click', e => {
    if (m.dataset.kind !== 'evlog') return;
    const c = e.target.closest('[data-evcat]');
    if (c) { EVF.cat = c.dataset.evcat; m.querySelectorAll('[data-evcat]').forEach(b => b.classList.toggle('on', b === c)); HOOK.sound('click'); renderEvList(); return; }
    const s = e.target.closest('[data-evshow]');
    if (s) { const x = (S.evlog || []).find(v => v.t + ':' + v.h.length === s.dataset.evshow); if (x) { HOOK.sound('click'); evShow(x); } return; }
    const r = e.target.closest('[data-evk]');
    if (r) { const k = r.dataset.evk; if (EVF.open.has(k)) EVF.open.delete(k); else EVF.open.add(k); renderEvList(); }
  });
  m.addEventListener('input', e => { if (e.target.id === 'evq') { EVF.q = e.target.value; renderEvList(); } });
  m.addEventListener('change', e => { if (e.target.id === 'evreg') { EVF.reg = +e.target.value; renderEvList(); } });
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== 'e') return;
    if (m.dataset.kind === 'evlog') { closeModal(); return; }
    if (m.classList.contains('hidden')) openEventLog();
  });
  const btn = $('btnLog'); if (btn) btn.onclick = () => { HOOK.sound('click'); if (m.dataset.kind === 'evlog') closeModal(); else openEventLog(); };
  // clicking a toast opens the log
  $('toasts').addEventListener('click', () => { if (m.classList.contains('hidden')) openEventLog(); });
}
