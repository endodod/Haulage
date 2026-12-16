'use strict';
// ======================= 111. workers overview =======================
// A Workers tab in Statistics (stats.js): every town's workforce, where its people work, and the buildings
// that are short of staff. On the map, a selected town shows its worker range (WORK_R) with lines to the
// buildings it staffs; a selected gatherer / workshop shows lines to the towns its staff come from; placing
// one shows every town's range faintly. Numbers come from assignWorkers (econ.js), which runs every 2 s.
const WK_C = '88,168,122';
const wkTowns = () => S.bld.filter(t => t.kind === 'town' && !b0(t));
const wkName = b => b.kind === 'town' ? TOWNS[b.town].name : KINDS[b.kind].name;
// buildings staffed by one town: [{ b, n }], most workers first
function wkJobsOf(t) {
  const out = [];
  for (const b of S.bld) if (b.wby && b.wby[t.id]) out.push({ b, n: b.wby[t.id] });
  return out.sort((p, q) => q.n - p.n);
}
function workersHTML() {
  const towns = wkTowns().sort((a, b) => (b.employed || 0) - (a.employed || 0) || b.lvl - a.lvl);
  const staffed = S.bld.filter(b => needsStaff(b) && b.wneed);
  const short = staffed.filter(b => b.staff < 1).sort((a, b) => a.staff - b.staff);
  const tot = towns.reduce((a, t) => a + workersOf(t), 0), emp = towns.reduce((a, t) => a + (t.employed || 0), 0);
  const need = staffed.reduce((a, b) => a + b.wneed, 0);
  let h = `<div class="lg">`;
  h += `<div class="lcard"><h4>All towns</h4><div class="kv"><span>Workers</span><b>${tot}</b></div><div class="kv"><span>Employed</span><b>${emp}</b></div><div class="kv"><span>Free</span><b>${tot - emp}</b></div><div class="kv"><span>Jobs at your buildings</span><b>${need}</b></div><div class="kv"><span>Buildings short of workers</span><b>${short.length}</b></div><p class="muted" style="margin:6px 0 0">Gatherers and workshops hire from towns within ${WORK_R} tiles, nearest first. A town has 6 + 6 per level workers.</p></div>`;
  h += `<div class="lcard"><h4>Short of workers</h4>`;
  if (!short.length) h += `<p class="muted">${staffed.length ? 'Every building is fully staffed.' : 'No gatherers or workshops yet.'}</p>`;
  else h += short.slice(0, 12).map(b => {
    const any = wkTowns().some(t => { const [tx, ty] = ctrT(t), [x, y] = ctrT(b); return Math.hypot(tx - x, ty - y) <= WORK_R; });
    return `<div class="kv wkrow" data-wkshow="${b.id}" title="Show on map"><span>${wkName(b)} <span class="muted">${any ? Math.round(staffMult(b) * 100) + '% speed' : 'no town within ' + WORK_R + ' tiles'}</span></span><b>${b.wgot}/${b.wneed}</b></div>`;
  }).join('') + (short.length > 12 ? `<p class="muted">and ${short.length - 12} more</p>` : '');
  h += `</div>`;
  h += `<div class="lcard wide"><h4><span>Towns</span> <span class="key">range ${WORK_R} tiles · updates live · click a town to show its range on the map</span></h4>`;
  if (!towns.length) h += `<p class="muted">No towns open yet.</p>`;
  else {
    h += `<table class="lt wkt"><tr><th>Town</th><th class="n">Level</th><th class="n">Workers</th><th class="n">Employed</th><th class="n">Free</th><th>Works at</th></tr>`;
    for (const t of towns) {
      const w = workersOf(t), e = t.employed || 0, jobs = wkJobsOf(t), by = {};
      for (const { b, n } of jobs) { const k = KINDS[b.kind].name; (by[k] = by[k] || { c: 0, n: 0 }); by[k].c++; by[k].n += n; }
      const list = Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `${k}${v.c > 1 ? ' ×' + v.c : ''} <span class="muted">(${v.n})</span>`).join(', ');
      h += `<tr data-wkshow="${t.id}" title="Show on map"><td><b>${wkName(t)}</b></td><td class="n">${t.lvl}</td><td class="n">${w}</td><td class="n"><div class="wkbar">${bar(w ? e / w : 0, e >= w ? '' : 'g')}</div>${e}</td><td class="n">${w - e || '<span class="muted">0</span>'}</td><td>${list || '<span class="muted">nobody yet</span>'}</td></tr>`;
    }
    h += `</table>`;
  }
  return h + `</div></div>`;
}
function wkShow(id) {
  const b = BY.get(id); if (!b) return;
  closeModal(); const [x, y] = ctrT(b); glideTo(x * TS, y * TS, b.kind === 'town' ? .32 : null); select(id);
}
// ---- map ----
function wkCircle(g, t, town, strong) {
  const [cx, cy] = ctrT(town), X = cx * TS, Y = cy * TS, R = WORK_R * TS, z = Math.max(.3, cam.z);
  g.save();
  g.fillStyle = `rgba(${WK_C},${strong ? .07 : .035})`; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
  g.strokeStyle = `rgba(${WK_C},${strong ? .95 : .5})`; g.lineWidth = (strong ? 3 : 2) / z;
  g.setLineDash([12 / z, 8 / z]); if (strong) g.lineDashOffset = -t * 18 / z;
  g.beginPath(); g.arc(X, Y, R, 0, 7); g.stroke(); g.setLineDash([]);
  if (!strong) { g.restore(); return; }
  // lines to every building this town staffs, with the head count
  g.font = `800 ${Math.round(12 / Math.max(.25, cam.z))}px Nunito, system-ui, sans-serif`; g.textAlign = 'center';
  for (const { b, n } of wkJobsOf(town)) wkLink(g, town, b, n);
  const lbl = `👷 ${town.employed || 0} of ${workersOf(town)} employed · range ${WORK_R} tiles`;
  wkLabel(g, lbl, X, Y + (town.h / 2 + 1.6) * TS); // under the town, so it is on screen even when the circle is not
  g.restore();
}
function wkLink(g, a, b, n) {
  const [ax, ay] = ctrT(a), [bx, by] = ctrT(b), zz = Math.max(.3, cam.z);
  g.strokeStyle = `rgba(${WK_C},.8)`; g.lineWidth = 2 / zz;
  g.beginPath(); g.moveTo(ax * TS, ay * TS); g.lineTo(bx * TS, by * TS); g.stroke();
  const r = 9 / Math.max(.25, cam.z);
  g.fillStyle = 'rgba(75,64,56,.9)'; g.beginPath(); g.arc(bx * TS, by * TS, r, 0, 7); g.fill();
  g.fillStyle = `rgb(${WK_C})`; g.fillText(String(n), bx * TS, by * TS + r * .4);
}
function wkLabel(g, lbl, x, y) {
  const s = Math.max(.25, cam.z);
  g.font = `800 ${Math.round(13 / s)}px Nunito, system-ui, sans-serif`; g.textAlign = 'center';
  const w = g.measureText(lbl).width + 14 / s, hgt = 20 / s;
  g.fillStyle = 'rgba(75,64,56,.9)'; rr(g, x - w / 2, y - hgt / 2, w, hgt, hgt / 2); g.fill();
  g.fillStyle = `rgb(${WK_C})`; g.fillText(lbl, x, y + hgt * .22);
}
// called from drawGhosts (render.js) next to drawRangeRings; placing = { kind, x, y } or null
function drawWorkerRings(g, t, placing) {
  if (placing && needsStaff({ kind: placing.kind })) { for (const town of wkTowns()) wkCircle(g, t, town, false); return; }
  const sb = UIS.sel && BY.get(UIS.sel);
  if (!sb || UIS.mode === 'build') return;
  if (sb.kind === 'town' && !b0(sb)) wkCircle(g, t, sb, true);
  else if (needsStaff(sb) && sb.wby) {
    g.save(); g.font = `800 ${Math.round(12 / Math.max(.25, cam.z))}px Nunito, system-ui, sans-serif`; g.textAlign = 'center';
    for (const id in sb.wby) { const town = BY.get(+id) || BY.get(id); if (town) { wkCircle(g, t, town, false); wkLink(g, sb, town, sb.wby[id]); } }
    g.restore();
  }
}
function initWorkers() {
  $('modal').addEventListener('click', e => {
    const r = e.target.closest('[data-wkshow]'); if (!r) return;
    HOOK.sound('click'); const v = r.dataset.wkshow; wkShow(BY.get(+v) ? +v : v);
  });
}
