'use strict';
// ======================= quality of life: supply overlay, route view, problems list, photo mode =======================

// ---------- 40. supply overlay (O) ----------
// how well a town's want is covered: its shelf fill (0..1)
const supplyOf = (b, g) => clamp((b.stock[g] || 0) / townCap(b), 0, 1);
const supplyCol = f => f < .15 ? '#d9584a' : f < .5 ? '#e9a23b' : '#4f9b62';
function townSupply(b) { const w = townWants(b); return w.length ? w.reduce((a, g) => a + supplyOf(b, g), 0) / w.length : 1; }
function toggleSupply() {
  UIS.overlay = UIS.overlay === 'supply' ? null : 'supply';
  HOOK.sound('click');
  HOOK.toast(UIS.overlay ? '<b>Supply overlay</b> · towns coloured by how full their shelves are. <kbd>O</kbd> to hide.' : 'Supply overlay off');
}
// map views (45.F3), key M: road traffic heat, then region borders, then off
function toggleMapView() {
  UIS.overlay = UIS.overlay === 'traffic' ? 'regions' : UIS.overlay === 'regions' ? null : 'traffic';
  HOOK.sound('click');
  HOOK.toast(UIS.overlay === 'traffic' ? '<b>Traffic view</b> · busy roads glow red, ◆ marks junctions (red: trucks queue there), orange squares are town streets (slow from chapter 3). <kbd>M</kbd> for region borders.' : UIS.overlay === 'regions' ? '<b>Region view</b> · borders and names of all regions. <kbd>M</kbd> to hide.' : 'Map view off');
}
function drawTrafficWorld(g) {
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH);
  g.fillStyle = 'rgba(40,34,30,.25)'; g.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  let mx = 8; for (const v of TRAFFIC.values()) mx = Math.max(mx, v);
  for (const [i, v] of TRAFFIC) {
    if (!S.road[i]) continue;
    const u = Math.min(1, v / mx), x = (i % MW) * TS, y = ((i / MW) | 0) * TS;
    if (x < wx0 - TS || x > wx1 || y < wy0 - TS || y > wy1) continue;
    g.fillStyle = `rgba(${Math.round(120 + 135 * u)},${Math.round(200 - 150 * u)},70,${.35 + .5 * u})`;
    g.fillRect(x + 3, y + 3, TS - 6, TS - 6);
  }
  if (typeof drawStreets === 'function') { drawStreets(g); drawRush(g); } // points 78, 80
  drawJunctions(g); // point 69
}
function drawRegionsWorld(g) {
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH);
  g.fillStyle = 'rgba(40,34,30,.12)'; g.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  g.save(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3 / Math.max(.3, cam.z); g.setLineDash([TS * .6, TS * .4]); if (!allBorders) allBorders = regionBorders(-1); g.stroke(allBorders); g.restore();
}
function drawSupplyWorld(g) {
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(VW, VH);
  g.fillStyle = 'rgba(40,34,30,.28)'; g.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  for (const b of S.bld) {
    if (b.kind !== 'town' || !townOpen(b)) continue;
    const cx = (b.x + 1) * TS, cy = (b.y + 1) * TS, R = 7 * TS, col = supplyCol(townSupply(b));
    const gr = g.createRadialGradient(cx, cy, R * .2, cx, cy, R);
    gr.addColorStop(0, col + 'aa'); gr.addColorStop(1, col + '00');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  }
}
function drawSupplyScreen() {
  ctx.font = '800 11px Nunito, sans-serif'; ctx.textBaseline = 'middle';
  for (const b of S.bld) {
    if (b.kind !== 'town' || !townOpen(b)) continue;
    const wants = townWants(b);
    const [sx, sy] = w2s((b.x + 1) * TS, (b.y + 2.6) * TS);
    if (sx < -150 || sy < -150 || sx > VW + 150 || sy > VH + 150) continue;
    const w = 150, rh = 15, h = wants.length * rh + 10, x = sx - w / 2, y = sy;
    ctx.save(); ctx.shadowColor = 'rgba(60,45,30,.22)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(255,252,245,.95)'; rr(ctx, x, y, w, h, 10); ctx.fill(); ctx.restore();
    wants.forEach((g, k) => {
      const f = supplyOf(b, g), yy = y + 5 + k * rh + rh / 2;
      ctx.fillStyle = GOODS[g].c; rr(ctx, x + 8, yy - 4, 8, 8, 2.5); ctx.fill();
      ctx.fillStyle = '#4b4038'; ctx.textAlign = 'left'; ctx.fillText(GOODS[g].name, x + 20, yy);
      ctx.fillStyle = '#eee5d3'; rr(ctx, x + 86, yy - 3.5, 56, 7, 3.5); ctx.fill();
      ctx.fillStyle = supplyCol(f); rr(ctx, x + 86, yy - 3.5, Math.max(4, 56 * f), 7, 3.5); ctx.fill();
    });
  }
  ctx.textBaseline = 'alphabetic';
}

// ---------- 41. route view ----------
// a selected truck or line vehicle (UIS.veh = { k: 'truck' | 'link', id }), or a selected depot / port, shows its path
function pickVehicle(wx, wy) {
  const r = 18 / Math.max(.5, cam.z);
  let best = null, bd = r;
  for (const tr of S.trucks) { if (tr.state === 'home') continue; const d = Math.hypot(tr.x - wx, tr.y - wy); if (d < bd) { bd = d; best = { k: 'truck', id: tr.id }; } }
  // pipelines have no vehicle to look at, and a train or ship waiting at a stop shouldn't hide the station's own panel
  const onB = S.occ[idx(clamp(Math.floor(wx / TS), 0, MW - 1), clamp(Math.floor(wy / TS), 0, MH - 1))] > 0;
  for (const L of S.links) { if (!L.poly || L.type === 'pipe' || (onB && L.veh.state === 'wait')) continue; const [x, y] = polyAt(L.poly, L.veh.s), d = Math.hypot(x - wx, y - wy); if (d < bd * 1.4) { bd = d / 1.4; best = { k: 'link', id: L.id }; } }
  return best;
}
function selectVehicle(v) { select(null); closeSidePanels(); UIS.veh = v; const el = $('insp'); el.classList.remove('hidden'); el._h = ''; renderVehInsp(); HOOK.sound('click'); }
const vehTruck = () => UIS.veh && UIS.veh.k === 'truck' && S.trucks.find(t => t.id === UIS.veh.id);
const vehLink = () => UIS.veh && UIS.veh.k === 'link' && S.links.find(l => l.id === UIS.veh.id);
const bName = x => x ? (x.kind === 'town' ? TOWNS[x.town].name : KINDS[x.kind].name + bNum(x) + ' near ' + nearTown(x)) : '?';
function renderVehInsp() {
  if (UIS.veh && UIS.veh.k === 'junc') return renderJuncInsp($('insp')); // point 70 (signals.js)
  if (UIS.veh && UIS.veh.k === 'route') return rtInsp($('insp')); // point 117 (routes.js)
  const el = $('insp');
  let h = '';
  const tr = vehTruck(), L = vehLink();
  if (tr) {
    const dep = BY.get(tr.depot), j = tr.job, src = j && BY.get(j.src), dst = j && BY.get(j.dst);
    let s = 'Parked at its depot';
    if (tr.route) s = rtTruckText(tr) || s; // point 117
    else if (tr.state !== 'home') s = tr.cargo && dst ? `Carrying ${tr.cargo.n} ${GOODS[tr.cargo.g].name} to ${bName(dst)}` : j && src ? `On the way to pick up ${GOODS[j.g].name} at ${bName(src)}` : 'Driving home';
    h += `<div class="ih"><div><div class="n">Truck</div><span class="l">${dep ? 'Depot' + bNum(dep) + ' near ' + nearTown(dep) : ''}${dep && dep.reefer ? ' · ❄ refrigerated' : ''}</span></div><button class="x" data-vact="close" title="Close (Esc)">×</button></div>`;
    h += `<div class="st ok"><i></i>${s}</div>`;
    if (dep) h += `<div class="sec"><button class="btn ghost" data-vact="depot">Show depot</button></div>`;
  } else if (L) {
    const v = L.veh, at = linkAt(L), to = linkNext(L), cg = Object.keys(v.cargo).filter(g => v.cargo[g] >= 1);
    h += `<div class="ih"><div><div class="n">${LINK_VEH[L.type]}</div><span class="l">${LINK_NAMES[L.type]} · ${linkStops(L).map(x => nearTown(x)).join(' ↔ ')}</span></div><button class="x" data-vact="close" title="Close (Esc)">×</button></div>`;
    h += `<div class="st ok"><i></i>${v.state === 'go' ? 'On the way to ' + nearTown(to) : 'Loading at ' + nearTown(at)}</div>`;
    h += `<div class="sec"><h4>Cargo · carries ${linkCap(L)}</h4>${cg.length ? cg.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(v.cargo[g])}</span></div>`).join('') : '<p class="muted">Empty.</p>'}</div>`;
    h += `<div class="sec"><button class="btn ghost" data-vact="end" data-id="${L.a}">Show ${LINK_END[L.type]} near ${nearTown(BY.get(L.a))}</button></div>`;
  } else { UIS.veh = null; el.classList.add('hidden'); el._h = ''; return; }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function focusOn(b) { glideTo((b.x + b.w / 2) * TS, (b.y + b.h / 2) * TS); }
function strokePts(g, X, Y, i0, col, w) {
  if (X.length - i0 < 2) return;
  g.beginPath(); g.moveTo(X[i0], Y[i0]); for (let i = i0 + 1; i < X.length; i++) g.lineTo(X[i], Y[i]);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = w + 4; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
  // moving dashes show the direction of travel (45.E6)
  g.save(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1.5, w * .4); g.setLineDash([5, 11]); g.lineDashOffset = -nowR() * 30; g.stroke(); g.restore();
}
function truckRoute(g, tr, col, t) {
  const p = tr.path; if (!p || tr.state === 'home') return;
  let i0 = 0; while (i0 < p.X.length - 1 && p.cum[i0 + 1] <= tr.s) i0++;
  const X = [tr.x, ...p.X.slice(i0 + 1)], Y = [tr.y, ...p.Y.slice(i0 + 1)];
  strokePts(g, X, Y, 0, col, 4);
  // the next leg (pickup → delivery) is not planned yet: show it as a dashed line
  const j = tr.job, dst = j && tr.goal === 'src' && BY.get(j.dst);
  if (dst) {
    const [dx, dy] = ctrOf(dst);
    g.setLineDash([8, 8]); g.lineDashOffset = -t * 20; g.strokeStyle = col; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(X[X.length - 1], Y[Y.length - 1]); g.lineTo(dx, dy); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  }
  const end = tr.goal === 'home' ? BY.get(tr.depot) : tr.goal === 'src' ? j && BY.get(j.src) : j && BY.get(j.dst);
  if (end) { g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(end.x * TS - 3, end.y * TS - 3, end.w * TS + 6, end.h * TS + 6); }
}
function linkRoute(g, L, t) {
  if (!L.poly) return;
  strokePts(g, L.poly.X, L.poly.Y, 0, '#7f62c9', 5);
  const [x, y] = polyAt(L.poly, L.veh.s);
  g.strokeStyle = '#7f62c9'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 16 + Math.sin(t * 5) * 2, 0, 7); g.stroke();
}
function drawRoutes(g, t) {
  const tr = vehTruck(), L = vehLink();
  if (tr) { const d = BY.get(tr.depot); truckRoute(g, tr, d ? d.color : '#5b8fd1', t); g.strokeStyle = '#4b4038'; g.lineWidth = 2.5; g.beginPath(); g.arc(tr.x, tr.y, 13 + Math.sin(t * 5) * 1.5, 0, 7); g.stroke(); }
  if (L) linkRoute(g, L, t);
  const b = UIS.sel && BY.get(UIS.sel), h = hoverRouteBld();
  for (const x of [b, h]) {
    if (!x || (x === h && x === b)) continue;
    if (x.kind === 'depot') for (const y of S.trucks) if (y.depot === x.id) truckRoute(g, y, x.color, t);
    if (isPort(x.kind) && x.link) { const l = S.links.find(l => l.id === x.link); if (l) linkRoute(g, l, t); }
  }
}

// hovering a depot or a station (with no tool in hand) also shows its routes (45.E6)
function hoverRouteBld() {
  if (UIS.mode !== 'select') return null;
  const hv = UIS.hover; if (!hv || !inb(hv[0], hv[1])) return null;
  const i = idx(hv[0], hv[1]), o = S.occ[i], b = o > 0 ? BY.get(o) : null;
  return b && (b.kind === 'depot' || (isPort(b.kind) && b.link)) ? b : null;
}

// ---------- 42. problems list ----------
function collectProblems() {
  const out = [];
  for (const b of S.bld) {
    if (b.kind === 'town') {
      if (!townOpen(b) || !b.served) continue;
      const fa = typeof fashionOf === 'function' && fashionOf(b);
      const miss = townWants(b).filter(g => !(b.stock[g] > 0) && (g !== fa || b.got[g]) && wantOpen(b, g)); // point 91: locked goods aren't a problem // an in-fashion good isn't a problem until you start supplying it
      const ng = typeof neglectNote === 'function' ? neglectNote(b) : '';
      // point 93: a town that has run out of a good it was getting is an emergency (that shortage costs reputation)
      const out0 = miss.filter(g => b.got[g]), short = miss.filter(g => !b.got[g]);
      if (ng) out.push({ id: b.id, sev: 3, ico: '🏚', t: TOWNS[b.town].name, m: ng });
      else if (out0.length) out.push({ id: b.id, sev: 3, ico: '🚨', t: TOWNS[b.town].name, m: 'Ran out of ' + out0.map(g => GOODS[g].name).join(', ') + (short.length ? ' · also short of ' + short.map(g => GOODS[g].name).join(', ') : '') });
      else if (short.length) out.push({ id: b.id, sev: 1, ico: '🏘', t: TOWNS[b.town].name, m: 'Short of ' + short.map(g => GOODS[g].name).join(', ') });
      continue;
    }
    const st = buildingStatus(b);
    if (b.kind === 'warehouse' && sum(b.store) >= whCap(b) * .95) { out.push({ id: b.id, sev: 0, ico: '📦', t: bName(b), m: 'Warehouse full' }); continue; }
    if (b.kind === 'depot' && b.net >= 0) {
      const mine = S.trucks.filter(t => t.depot === b.id);
      if (mine.length && mine.every(t => t.state === 'home') && S.t - (b.born || 0) > DAY / 2) { out.push({ id: b.id, sev: 0, ico: '🚚', t: bName(b), m: `All ${mine.length} trucks idle: nothing to haul here` }); continue; }
    }
    if (st.t === 'bad' || st.t === 'warn') {
      const ico = { link: '🔗', truck: '🚚', busy: '⏳', spoil: '🦠', want: '⏸', full: '📦', cave: '⛏', snow: '❄', broke: '🔧', fire: '🔥' }[st.icon] || '⚠';
      // point 87: unconnected buildings and missing depots are urgent; full storage and seasonal rests are minor
      const sev = st.t === 'bad' || st.icon === 'link' || st.icon === 'truck' || st.icon === 'broke' ? 2 : st.icon === 'full' || st.icon === 'snow' || (b.kind === 'depot' && st.msg.startsWith('All trucks busy')) ? 0 : 1; // a full depot is minor (user, 2026-12-15)
      out.push({ id: b.id, sev, ico, t: bName(b), m: st.msg.replace(/<[^>]+>/g, '') });
    }
  }
  if (typeof harderProblems === 'function') out.push(...harderProblems()); // point 58: worn roads
  if (typeof roadProblems === 'function') out.push(...roadProblems()); // point 69: busy junctions
  out.push(...hazardProblems());
  return out.sort((a, b) => b.sev - a.sev);
}
// point 110: blocked and closed roads are urgent; old trucks that will soon break down need attention
function hazardProblems() {
  const out = [], near = (x, y, f) => { let best = null, bd = 1e9; for (const b of S.bld) { if (f && !f(b)) continue; const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } } return best; };
  const rn = r => REGIONS[r] ? REGIONS[r].name : 'region ' + r;
  for (const e of S.events) {
    if (e.type === 'rockfall') {
      const x = e.i % MW, y = (e.i / MW) | 0, b = near(x, y);
      out.push({ id: b ? b.id : 0, sev: 2, ico: '🪨', t: `Road blocked · ${rn(W.reg[e.i])}`, m: `Rocks block a road and trucks go round or stop. Clear them with the event button for ${fmt(ROCK_COST)}.`, tile: e.i });
    } else if (e.type === 'avalanche' || e.type === 'blizzard') {
      const b = S.bld.find(o => o.kind === 'depot' && bReg(o) === e.reg) || S.bld.find(o => o.kind !== 'town' && bReg(o) === e.reg);
      const h = Math.max(1, Math.round((e.until - S.t) / DAY * 24));
      if (b) out.push({ id: b.id, sev: 2, ico: e.type === 'avalanche' ? '🏔' : '🌨', t: `Mountain roads closed · ${rn(e.reg)}`, m: `${EVENT_INFO[e.type].name}: trucks on hill and mountain roads there stop for about ${h} more hour${h > 1 ? 's' : ''}.` });
    }
  }
  // old trucks: one line for the whole fleet, pointing at the depot with the oldest trucks
  if (typeof vehAge === 'function') {
    const old = S.trucks.filter(t => vehAge(t) >= AGE_OLD);
    if (old.length) {
      const dep = {}; for (const t of old) dep[t.depot] = Math.max(dep[t.depot] || 0, vehAge(t));
      const ids = Object.keys(dep), worst = BY.get(+ids.sort((a, b) => dep[b] - dep[a])[0]);
      if (worst) out.push({ id: worst.id, sev: 1, ico: '🔧', t: `${old.length} old truck${old.length > 1 ? 's' : ''}`, m: `Over ${AGE_OLD} days old at ${ids.length} depot${ids.length > 1 ? 's' : ''}: they break down now and then, more often as they age. Repair them in the fleet panel (F) or the depot panel.` });
    }
  }
  return out;
}
let probOpen = false, probT = 0, probList = [];
function renderProblems(force) {
  probT -= .2; if (probT > 0 && !force) return; probT = 1;
  probList = collectProblems();
  const btn = $('btnProb'); if (!btn) return;
  const n = probList.filter(p => p.sev > 0).length;
  btn.querySelector('.cnt').textContent = n; btn.querySelector('.cnt').classList.toggle('hidden', !n);
  btn.classList.toggle('urgent', probList.some(p => p.sev >= 2)); // point 110: important warnings pulse
  const el = $('probs');
  if (!probOpen) { el.classList.add('hidden'); el._h = ''; return; }
  el.classList.remove('hidden');
  let h = `<h4>Problems · ${probList.length}</h4>`;
  if (!probList.length) h += '<p class="muted">Everything is running smoothly.</p>';
  const PRG = [[3, 'Emergency'], [2, 'Urgent'], [1, 'Needs attention'], [0, 'Minor']];
  let shown = 0;
  for (const [sv, name] of PRG) {
    const l = probList.filter(p => p.sev === sv).slice(0, Math.max(0, 40 - shown)); if (!l.length) continue; shown += l.length;
    h += `<div class="prg s${sv}">${name} · ${probList.filter(p => p.sev === sv).length}</div>` + l.map(p => `<button class="pr s${p.sev}" data-pid="${p.id}"${p.tile != null ? ` data-tile="${p.tile}"` : ''}><span class="pi">${p.ico}</span><span><b>${p.t}</b><br><span class="muted">${p.m}</span></span></button>`).join('');
  }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function toggleProblems() { probOpen = !probOpen; if (probOpen) { select(null); UIS.veh = null; $('menu').classList.add('hidden'); } HOOK.sound('click'); renderProblems(true); }

// ---------- 44. photo mode (P) ----------
let photoOn = false;
function togglePhoto() {
  photoOn = !photoOn;
  document.body.classList.toggle('photo', photoOn);
  if (photoOn) { setMode('select'); select(null); hideTip(); HOOK.toast('<b>Photo mode</b> · free zoom, no UI. <kbd>P</kbd> or <kbd>Esc</kbd> to leave.'); }
  else { cam.tz = clamp(cam.tz, ZMIN, ZMAX); }
}

function initQoL() {
  $('insp').addEventListener('click', e => {
    const a = e.target.closest('[data-vact]'); if (!a) return;
    const v = a.dataset.vact, tr = vehTruck();
    if (v === 'close') select(null);
    else if (v === 'depot' && tr) { const d = BY.get(tr.depot); if (d) { focusOn(d); select(d.id); } }
    else if (v === 'end') { const b = BY.get(+a.dataset.id); if (b) { focusOn(b); select(b.id); } }
  });
  $('btnProb').onclick = toggleProblems;
  $('probs').addEventListener('click', e => {
    const a = e.target.closest('[data-pid]'); if (!a) return;
    const b = BY.get(+a.dataset.pid), ti = a.dataset.tile != null ? +a.dataset.tile : -1;
    if (ti >= 0) { HOOK.sound('click'); glideTo((ti % MW + .5) * TS, (((ti / MW) | 0) + .5) * TS); cam.tz = Math.max(cam.tz, .8); return; } // point 110: road problems jump to the tile
    if (!b) return;
    HOOK.sound('click'); focusOn(b); cam.tz = Math.max(cam.tz, .8); select(b.id);
  });
}
