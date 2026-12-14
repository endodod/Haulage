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
  for (const L of S.links) { if (!L.poly) continue; const [x, y] = polyAt(L.poly, L.veh.s), d = Math.hypot(x - wx, y - wy); if (d < bd * 1.4) { bd = d / 1.4; best = { k: 'link', id: L.id }; } }
  return best;
}
function selectVehicle(v) { select(null); UIS.veh = v; const el = $('insp'); el.classList.remove('hidden'); el._h = ''; renderVehInsp(); HOOK.sound('click'); }
const vehTruck = () => UIS.veh && UIS.veh.k === 'truck' && S.trucks.find(t => t.id === UIS.veh.id);
const vehLink = () => UIS.veh && UIS.veh.k === 'link' && S.links.find(l => l.id === UIS.veh.id);
const bName = x => x ? (x.kind === 'town' ? TOWNS[x.town].name : KINDS[x.kind].name + ' near ' + nearTown(x)) : '?';
function renderVehInsp() {
  const el = $('insp');
  let h = '';
  const tr = vehTruck(), L = vehLink();
  if (tr) {
    const dep = BY.get(tr.depot), j = tr.job, src = j && BY.get(j.src), dst = j && BY.get(j.dst);
    let s = 'Parked at its depot';
    if (tr.state !== 'home') s = tr.cargo && dst ? `Carrying ${tr.cargo.n} ${GOODS[tr.cargo.g].name} to ${bName(dst)}` : j && src ? `On the way to pick up ${GOODS[j.g].name} at ${bName(src)}` : 'Driving home';
    h += `<div class="ih"><div><div class="n">Truck</div><span class="l">${dep ? 'Depot near ' + nearTown(dep) : ''}${dep && dep.reefer ? ' · ❄ refrigerated' : ''}</span></div><button class="x" data-vact="close" title="Close (Esc)">×</button></div>`;
    h += `<div class="st ok"><i></i>${s}</div>`;
    if (dep) h += `<div class="sec"><button class="btn ghost" data-vact="depot">Show depot</button></div>`;
  } else if (L) {
    const v = L.veh, at = BY.get(v.end ? L.b : L.a), to = BY.get(v.end ? L.a : L.b), cg = Object.keys(v.cargo).filter(g => v.cargo[g] >= 1);
    h += `<div class="ih"><div><div class="n">${LINK_VEH[L.type]}</div><span class="l">${LINK_NAMES[L.type]} · ${nearTown(BY.get(L.a))} ↔ ${nearTown(BY.get(L.b))}</span></div><button class="x" data-vact="close" title="Close (Esc)">×</button></div>`;
    h += `<div class="st ok"><i></i>${v.state === 'go' ? 'On the way to ' + nearTown(to) : 'Loading at ' + nearTown(at)}</div>`;
    h += `<div class="sec"><h4>Cargo · carries ${linkCap(L)}</h4>${cg.length ? cg.map(g => `<div class="row">${gdot(g)}<span style="flex:1">${GOODS[g].name}</span><span class="v">${Math.floor(v.cargo[g])}</span></div>`).join('') : '<p class="muted">Empty.</p>'}</div>`;
    h += `<div class="sec"><button class="btn ghost" data-vact="end" data-id="${L.a}">Show ${LINK_END[L.type]} near ${nearTown(BY.get(L.a))}</button></div>`;
  } else { UIS.veh = null; el.classList.add('hidden'); el._h = ''; return; }
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function focusOn(b) { cam.x = (b.x + b.w / 2) * TS; cam.y = (b.y + b.h / 2) * TS; cam.ax = null; clampCam(); }
function strokePts(g, X, Y, i0, col, w) {
  if (X.length - i0 < 2) return;
  g.beginPath(); g.moveTo(X[i0], Y[i0]); for (let i = i0 + 1; i < X.length; i++) g.lineTo(X[i], Y[i]);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = w + 4; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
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
  const b = UIS.sel && BY.get(UIS.sel);
  if (b && b.kind === 'depot') for (const x of S.trucks) if (x.depot === b.id) truckRoute(g, x, b.color, t);
  if (b && isPort(b.kind) && b.link) { const l = S.links.find(l => l.id === b.link); if (l) linkRoute(g, l, t); }
}

// ---------- 42. problems list ----------
function collectProblems() {
  const out = [];
  for (const b of S.bld) {
    if (b.kind === 'town') {
      if (!townOpen(b) || !b.served) continue;
      const miss = townWants(b).filter(g => !(b.stock[g] > 0));
      if (miss.length) out.push({ id: b.id, sev: 1, ico: '🏘', t: TOWNS[b.town].name, m: 'Short of ' + miss.map(g => GOODS[g].name).join(', ') });
      continue;
    }
    const st = buildingStatus(b);
    if (b.kind === 'warehouse' && sum(b.store) >= whCap(b) * .95) { out.push({ id: b.id, sev: 1, ico: '📦', t: bName(b), m: 'Warehouse full' }); continue; }
    if (b.kind === 'depot' && b.net >= 0) {
      const mine = S.trucks.filter(t => t.depot === b.id);
      if (mine.length && mine.every(t => t.state === 'home') && S.t - (b.born || 0) > DAY / 2) { out.push({ id: b.id, sev: 0, ico: '🚚', t: bName(b), m: `All ${mine.length} trucks idle: nothing to haul here` }); continue; }
    }
    if (st.t === 'bad' || st.t === 'warn') {
      const ico = { link: '🔗', truck: '🚚', busy: '⏳', spoil: '🦠', want: '⏸', full: '📦', cave: '⛏', snow: '❄' }[st.icon] || '⚠';
      out.push({ id: b.id, sev: st.t === 'bad' ? 2 : 1, ico, t: bName(b), m: st.msg.replace(/<[^>]+>/g, '') });
    }
  }
  return out.sort((a, b) => b.sev - a.sev);
}
let probOpen = false, probT = 0, probList = [];
function renderProblems(force) {
  probT -= .2; if (probT > 0 && !force) return; probT = 1;
  probList = collectProblems();
  const btn = $('btnProb'); if (!btn) return;
  const n = probList.filter(p => p.sev > 0).length;
  btn.querySelector('.cnt').textContent = n; btn.querySelector('.cnt').classList.toggle('hidden', !n);
  const el = $('probs');
  if (!probOpen) { el.classList.add('hidden'); el._h = ''; return; }
  el.classList.remove('hidden');
  let h = `<h4>Problems · ${probList.length}</h4>`;
  if (!probList.length) h += '<p class="muted">Everything is running smoothly.</p>';
  h += probList.slice(0, 40).map(p => `<button class="pr s${p.sev}" data-pid="${p.id}"><span class="pi">${p.ico}</span><span><b>${p.t}</b><br><span class="muted">${p.m}</span></span></button>`).join('');
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
}
function toggleProblems() { probOpen = !probOpen; HOOK.sound('click'); renderProblems(true); }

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
    const b = BY.get(+a.dataset.pid); if (!b) return;
    HOOK.sound('click'); focusOn(b); cam.tz = Math.max(cam.tz, .8); select(b.id);
  });
}
