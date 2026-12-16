'use strict';
// ======================= 50. Logistics tools for big networks =======================
// a) depot service areas: a depot can be told to serve only chosen buildings (dep.only = [ids]);
//    its trucks then only take jobs that start or end at one of them. Empty = serves everything.
// b) transfer hubs: a warehouse switched to hub mode (b.hub) stocks up on what the lines leaving its
//    road network ask for, and its trucks hand those goods to the stations first, so trains, barges and
//    ferries leave full instead of waiting for producers.
// c) fleet panel (key F): every depot with its trucks, how busy they were lately, and whether it is
//    idle or overloaded (busy all the time while work is waiting).

// ---- a) service areas (point 92: two lists, dep.from = pick up only here, dep.to = deliver only there; null = all)
function depSideSet(dep, side) {
  const l = dep && dep[side]; if (!l || !l.length) return null;
  const k = '_' + side; if (!dep[k] || dep[k].key !== l.join()) { dep[k] = new Set(l); dep[k].key = l.join(); }
  return dep[k];
}
// null when the depot serves everything, else { from, to } (either may be null = any building)
function depOnlySet(dep) {
  const from = depSideSet(dep, 'from'), to = depSideSet(dep, 'to');
  return from || to ? { from, to } : null;
}
const depAllows = (sa, src, dst) => !sa || ((!sa.from || sa.from.has(src)) && (!sa.to || sa.to.has(dst)));
function toggleServe(dep, b, side) {
  if (!dep || !b || dep === b || dep.kind !== 'depot') return false;
  side = side === 'to' ? 'to' : 'from';
  const l = (dep[side] || []).filter(id => BY.get(id));
  const i = l.indexOf(b.id);
  if (i >= 0) l.splice(i, 1); else l.push(b.id);
  dep[side] = l.length ? l : null;
  return true;
}
const svcCount = (dep, side) => (dep[side] || []).filter(id => BY.get(id)).length;

// ---- b) transfer hubs
const HUB_BONUS = 300;
function hubNeeds(b, o) {
  if (!b.hub || b.kind !== 'warehouse' || b.net < 0) return;
  let free = whCap(b) - sum(b.store) - sum(b.resIn); if (free < 1) return;
  const want = {};
  for (const p of netBuildings(b.net)) if (isPort(p.kind) && p.link) for (const g in p.req) add(want, g, p.req[g]);
  for (const g in want) {
    if (b.mode[g] === 0) continue;
    const n = Math.min(free, want[g] - (b.store[g] || 0) - (b.resIn[g] || 0));
    if (n >= 1) { o.push({ b, g, n: Math.floor(n), prio: 1, fill: (b.store[g] || 0) / Math.max(1, want[g]) }); free -= n; }
  }
}
const hubBonus = (s, k) => s.b.hub && isPort(k.b.kind) ? HUB_BONUS : 0;

// ---- c) fleet use
const FLEET_EMA = 25; // seconds of game time the busy figure averages over
function logisticsTick(dt) {
  const busy = new Map(), tot = new Map();
  for (const tr of S.trucks) { tot.set(tr.depot, (tot.get(tr.depot) || 0) + 1); if (tr.state !== 'home') busy.set(tr.depot, (busy.get(tr.depot) || 0) + 1); }
  const k = 1 - Math.exp(-dt / FLEET_EMA);
  for (const d of S.bld) if (d.kind === 'depot') { const n = tot.get(d.id) || 0; d.util = lerp(d.util || 0, n ? (busy.get(d.id) || 0) / n : 0, k); }
}
function fleetRows() {
  ensureNets();
  return S.bld.filter(d => d.kind === 'depot').map(d => {
    const trucks = S.trucks.filter(t => t.depot === d.id), home = trucks.filter(t => t.state === 'home').length, u = d.util || 0;
    const work = d.net >= 0 && !!findJob(d.ent, d.net, d);
    const st = u > .9 && work && home === 0 ? 'over' : u < .15 && !work ? 'idle' : 'ok';
    return { d, n: trucks.length, home, u, st, from: svcCount(d, 'from'), to: svcCount(d, 'to'), hp: depotHealth(d), broke: trucks.filter(t => t.broke > S.t).length, cost: renewTruckCost(d) };
  }).sort((a, b) => (b.st === 'over') - (a.st === 'over') || b.u - a.u);
}
function openFleet() {
  const m = $('modal'); if (isBlocking()) return; m.classList.remove('hidden'); m.dataset.kind = 'fleet'; m._h = ''; renderFleet();
}
// point 126: fleet health (average of the depot's trucks) as a coloured bar; below 50% trucks start breaking down
const healthCell = r => !r.n ? '<small>–</small>' : `<span class="fhp ${r.hp >= .5 ? 'ok' : r.hp >= .25 ? 'warn' : 'bad'}" title="Below 50% trucks break down now and then"><i style="width:${Math.round(r.hp * 100)}%"></i></span><small>${Math.round(r.hp * 100)}%${r.broke ? ' · 🔧' + r.broke : ''}</small>`;
function renderFleet() {
  const m = $('modal'); if (m.classList.contains('hidden') || m.dataset.kind !== 'fleet') return;
  const R = fleetRows(), nT = R.reduce((a, r) => a + r.n, 0), avg = R.length ? R.reduce((a, r) => a + r.u * r.n, 0) / Math.max(1, nT) : 0;
  const lab = { over: '<span class="fst over">Overloaded</span>', idle: '<span class="fst idle">Idle</span>', ok: '<span class="fst ok">OK</span>' };
  let h = `<div class="ih"><div><h2>Fleet</h2><div class="sub">${R.length} depots · ${nT} trucks · ${Math.round(avg * 100)}% busy on average. <b>Overloaded</b>: every truck is out and work is waiting (upgrade it or add a depot). <b>Idle</b>: nothing to haul.</div></div><button class="x" data-act="close">×</button></div>`;
  if (!R.length) h += '<p class="muted">No truck depots yet.</p>';
  else h += `<table class="fleet"><tr><th></th><th>Depot</th><th>Trucks</th><th>Busy</th><th>Serves</th><th>Health</th><th></th><th></th><th></th></tr>` + R.map(r => `<tr><td><i class="fsw" style="background:${r.d.color || '#888'}"></i></td><td><b>Depot${bNum(r.d)}</b> near ${nearTown(r.d)}${r.d.express ? ' · ⚡' + GOODS[r.d.express].name : ''}</td><td>${r.n - r.home}/${r.n} out</td><td style="min-width:120px">${bar(r.u, r.st === 'over' ? 'b' : 'g')}<small>${Math.round(r.u * 100)}%</small></td><td>${r.from || r.to ? `${r.from || 'all'} → ${r.to || 'all'}` : 'all'}</td><td>${healthCell(r)}</td><td>${lab[r.st]}</td><td>${r.n ? `<button class="btn ${r.hp < .5 ? '' : 'ghost'}" data-act="frep" data-id="${r.d.id}" ${r.cost <= 0 || S.money < r.cost ? 'disabled' : ''} title="Repair every truck of this depot">🔧 Repair${r.cost > 0 ? ' · ' + fmt(r.cost) : ''}</button>` : ''}</td><td><button class="btn ghost" data-act="fgo" data-id="${r.d.id}">Show</button></td></tr>`).join('') + '</table>';
  // Only the sheet's contents change on live refresh: the sheet element itself stays, so its pop-in
  // animation plays once on open instead of restarting every UI tick (and the scroll position is kept).
  if (m._h === h) return;
  const sh = m.firstElementChild;
  if (m._h && sh && sh.classList.contains('fleetSheet')) sh.innerHTML = h;
  else m.innerHTML = `<div class="sheet panel fleetSheet">${h}</div>`;
  m._h = h;
}
function initLogistics() {
  $('modal').addEventListener('click', e => {
    const rp = e.target.closest('[data-act="frep"]');
    if (rp) { const d = BY.get(+rp.dataset.id); if (d && renewTrucks(d)) { HOOK.toast(`Trucks of ${bName(d)} repaired`, 'big'); HOOK.sound('upgrade'); HOOK.changed(); } $('modal')._h = ''; renderFleet(); return; }
    const a = e.target.closest('[data-act="fgo"]'); if (!a) return;
    const d = BY.get(+a.dataset.id); if (!d) return;
    closeModal(); focusOn(d); select(d.id);
  });
}
