// campaign bot (point 12): keeps every open town supplied by building whatever chain is short,
// researches what it can afford, starts landmarks and counts any money it had to be given.
// Loaded into the page after lib.js; uses the game's globals.
window.BOT = (() => {
  const { G, near, gat, road, run, T, st, surveyed } = H;
  const B = { grant: 0, built: {}, log: [], minRep: 100, overs: 0 };
  const S = () => G.S;
  B.inc = 0; const origEarn = window.earn; window.earn = (n, lump) => { B.inc += n; return origEarn(n, lump); };
  // where reputation goes: sum of losses by reason
  B.rep = {};
  const origRep = window.repChange;
  window.repChange = (n, why) => {
    if (n < 0) {
      let k = String(why || '?');
      if (/ran short/.test(k)) { const gs = [...k.matchAll(/\(([^)]+)\)/g)].map(m => m[1]); k = 'short: ' + (gs.join(',') || '?'); }
      else k = k.replace(/[0-9]+/g, '#').split(' ').slice(0, 4).join(' ');
      B.rep[k] = (B.rep[k] || 0) + n;
    }
    return origRep(n, why);
  };
  // top up money when a build can't be paid; the table reports it
  const fund = (c, why) => { const s = S(); if (s.money >= c + 200 || B.own) return; const g = Math.ceil(c + 1500 - s.money); s.money += g; B.grant += g; if (why) B.log.push(`grant ${g} for ${why}`); };
  const towns = () => S().bld.filter(b => b.kind === 'town' && townOpen(b) && !b.site);
  const speedOf = b => (LV.speed[(b.lvl || 1) - 1] || 1) * (b.staff == null ? 1 : .5 + .5 * b.staff);
  const prodRate = b => { const K = KINDS[b.kind]; if (!K || !K.out || !K.time) return 0; return speedOf(b) / K.time * (isGather(b.kind) ? .75 : 1); };
  const kindsFor = g => Object.keys(KINDS).filter(k => KINDS[k].out === g && k !== 'recycler' && (!KINDS[k].req || S().research[KINDS[k].req]))
    .sort((a, b) => (a === 'charcoal') - (b === 'charcoal'));
  // per good: demand and supply (units per second) on one road network
  function balance(net) {
    const s = S(), dem = {}, sup = {};
    const add = (o, g, n) => { o[g] = (o[g] || 0) + n; };
    for (const b of s.bld) {
      if (b.net !== net) continue;
      if (b.kind === 'town') {
        if (!townOpen(b) || b.site) continue;
        for (const g of townWants(b)) add(dem, g, townCons(b) * (TOWNS[b.town].cold && g === 'coal' ? 2 : 1) * 1.15);
        if (lmBuilding(b)) for (const g in lmDef(b).goods) add(dem, g, .05);
        continue;
      }
      const K = KINDS[b.kind]; if (!K) continue;
      if (K.inp) for (const g in K.inp) add(dem, g, K.inp[g] * speedOf(b) / K.time);
      if (K.out) add(sup, K.out, prodRate(b));
    }
    return { dem, sup };
  }
  // a spot for a workshop near a town, on its road network
  function placeNear(k, t) {
    const K = KINDS[k];
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * 6.28, r = 5 + Math.random() * 6;
      const cx = Math.round(t.x + Math.cos(a) * r), cy = Math.round(t.y + Math.sin(a) * r);
      if (!inb(cx, cy) || W.reg[idx(cx, cy)] !== TOWNS[t.town].reg) continue;
      fund(K.cost + 400, k);
      const b = near(k, cx, cy, 4); if (!b) continue;
      if (road(b, t) === 'ok') return b;
      G.removeBuilding(b);
    }
    return null;
  }
  function placeGather(k, t) {
    const K = KINDS[k];
    fund(K.cost + 600, k);
    if (!K.dep) return placeNear(k, t);
    for (let tries = 0; tries < 3; tries++) {
      const b = gat(k, TOWNS[t.town].id); if (!b) return null;
      if (Math.hypot(b.x - t.x, b.y - t.y) > 40) { G.removeBuilding(b); return null; }
      if (road(b, t) === 'ok') return b;
      G.removeBuilding(b);
    }
    return null;
  }
  // build one producer of g for town t's network (and the first link of its inputs)
  function build(g, t, depth) {
    for (const k of kindsFor(g)) {
      const b = isGather(k) ? placeGather(k, t) : placeNear(k, t);
      if (!b) continue;
      B.built[k] = (B.built[k] || 0) + 1;
      if (depth < 3 && KINDS[k].inp) { G.ensureNets(); const bal = balance(b.net); for (const i in KINDS[k].inp) if ((bal.sup[i] || 0) < (bal.dem[i] || 0) * .9) build(i, t, depth + 1); }
      return b;
    }
    // nothing researched makes it yet: research it if this chapter allows
    for (const k of Object.keys(KINDS)) if (KINDS[k].out === g && KINDS[k].req && !S().research[KINDS[k].req]) {
      const r = RBYID[KINDS[k].req]; if (r && researchState(r).st !== 'locked' && researchState(r).st !== 'done') { fund(r.cost, 'research ' + r.id); if (G.doResearch(r.id)) { B.log.push('research ' + r.id); return build(g, t, depth); } }
    }
    return null;
  }
  // one depot per network with an open town, more trucks as it grows
  function depots() {
    G.ensureNets();
    const s = S();
    // one check per road network: a depot when there is none, or when its trucks are nearly all busy
    // (a truck-starved network makes half of what its buildings could, see the diag column)
    const seen = new Set();
    for (const t of towns()) {
      if (t.net < 0 || seen.has(t.net)) continue; seen.add(t.net);
      const ds = s.bld.filter(b => b.kind === 'depot' && b.net === t.net), n = s.bld.filter(b => b.net === t.net && b.kind !== 'town').length;
      const tr = s.trucks.filter(x => { const d = BY.get(x.depot); return d && d.net === t.net; }), idle = tr.filter(x => x.state === 'home').length;
      // full gatherers waiting for pick-up also mean too few trucks
      const full = s.bld.filter(b => b.net === t.net && isGather(b.kind) && b.out >= prodCap(b)).length;
      const starved = idle < Math.max(1, tr.length * .06) && (full >= 3 || ds.every(d => d.lvl >= 2));
      const want = !ds.length ? 1 : starved ? (full >= 6 ? 2 : 1) : n > 6 * ds.length ? 1 : 0;
      const twn = towns().filter(x => x.net === t.net);
      B.starved = B.starved || {}; B.starved[t.net] = starved;
      // more trucks first: an upgrade adds 2 trucks without adding a building
      if (starved) { const up = ds.filter(d => d.lvl < 5).sort((a, b) => a.lvl - b.lvl)[0]; if (up && G.upgradeBuilding(up)) continue; }
      for (let i = 0; i < want && ds.length + i < 40; i++) { const d = placeNear('depot', twn[(Math.random() * twn.length) | 0]); if (d) B.built.depot = (B.built.depot || 0) + 1; }
    }
  }
  // each day: fill the worst gap on every network, a few builds a day
  function day() {
    const s = S(); B.own = 1; // day-to-day builds use the bot's own money, like a player (point 12)
    try { dayInner(s); } finally { B.own = 0; }
  }
  function goalsFirst(s) {
    // research what an open chapter goal needs (its good's producer and that producer's inputs), before anything else
    const C0 = CHAPTERS[s.chapter - 1];
    if (C0) for (const [i, gl] of C0.goals.entries()) {
      if (s.cdone[i]) continue;
      const txt = gl.t.toLowerCase();
      for (const g in GOODS) if (txt.includes(GOODS[g].name.toLowerCase()) || txt.includes(g)) {
        const need = new Set(), walk = (x, d) => { for (const k of Object.keys(KINDS)) if (KINDS[k].out === x) { if (KINDS[k].req) need.add(KINDS[k].req); if (d < 2 && KINDS[k].inp) for (const y in KINDS[k].inp) walk(y, d + 1); } };
        walk(g, 0);
        for (const r of need) if (!s.research[r]) { const R = RESEARCH.find(x => x.id === r); if (R && researchState(R).st === 'ready' && s.money > R.cost) { G.doResearch(r); B.log.push('goal research ' + r); } }
        // and a producer on the goal town's roads when there is none
        const tw = towns().find(t => txt.includes(TOWNS[t.town].name.toLowerCase())) || towns().filter(t => t.net >= 0).sort((a, b) => b.lvl - a.lvl)[0]; // 'Make 15 lanterns': anywhere, so the biggest town
        if (tw && !s.bld.some(b => b.net === tw.net && KINDS[b.kind] && KINDS[b.kind].out === g)) build(g, tw, 0);
      }
    }
    // a chapter goal to hold goods in warehouses: one warehouse per big network, stockpiling plentiful raw goods
    const C = CHAPTERS[s.chapter - 1];
    if (C && C.goals.some((g, i) => /in warehouses/.test(g.t) && !s.cdone[i])) {
      if (s.bld.filter(b => b.kind === 'warehouse').length < 2) { const t = towns().sort((a, b) => b.lvl - a.lvl)[0], w = t && placeNear('warehouse', t); if (w) B.built.warehouse = (B.built.warehouse || 0) + 1; }
      const whs = s.bld.filter(w => w.kind === 'warehouse' && w.net >= 0);
      for (const w of whs) { for (const g of ['logs', 'clay', 'wheat', 'planks', 'bricks']) w.mode[g] = 2; if (w.lvl < 2) G.upgradeBuilding(w); }
      // a depot that only fills the warehouses (service area, point 50), so busy town trucks aren't needed
      for (const w of whs) if (!s.bld.some(d => d.kind === 'depot' && d.whFor === w.id)) { const t = towns().find(x => x.net === w.net); const d = t && placeNear('depot', t); if (d) { d.whFor = w.id; d.to = [w.id]; } }
    }
    // cold towns: a coal warehouse on their own roads and a second colliery, filled before winter
    for (const t of towns()) if (TOWNS[t.town].cold && t.net >= 0) {
      let w = s.bld.find(b => b.kind === 'warehouse' && b.net === t.net);
      if (!w) { w = placeNear('warehouse', t); if (w) B.built.warehouse = (B.built.warehouse || 0) + 1; }
      if (w) { w.mode.coal = 2; if (w.lvl < 2) G.upgradeBuilding(w);
        // a depot that only carries coal from the town's mines to the town and its warehouse
        const cm = s.bld.filter(b => b.net === t.net && KINDS[b.kind] && KINDS[b.kind].out === 'coal').map(b => b.id);
        let d = s.bld.find(x => x.kind === 'depot' && x.coalFor === t.id);
        if (!d && cm.length) { d = placeNear('depot', t); if (d) d.coalFor = t.id; }
        if (d) { d.from = cm; d.to = [w.id, t.id]; if (d.lvl < 2) G.upgradeBuilding(d); } }
      const cols = s.bld.filter(b => b.net === t.net && KINDS[b.kind] && KINDS[b.kind].out === 'coal').length;
      if (cols < 2) build('coal', t, 1);
    }
  }
  function dayInner(s) {
    goalsFirst(s);
    G.ensureNets(); depots(); G.ensureNets();
    let builds = 0;
    const seen = new Set();
    for (const t of towns()) {
      if (t.net < 0 || seen.has(t.net)) continue; seen.add(t.net);
      const { dem, sup } = balance(t.net);
      const gaps = Object.keys(dem).map(g => [g, dem[g] - (sup[g] || 0)]).filter(x => x[1] > 0.02).sort((a, b) => b[1] - a[1]);
      if (B.starved && B.starved[t.net]) continue; // no new buildings while the trucks can't serve the ones there are
      for (const [g] of gaps.slice(0, 3)) { if (builds >= 6) break; if (build(g, t, 0)) builds++; }
    }
    // landmarks
    for (const t of towns()) if (landmarkState(t).st === 'ready' || (lmDone(t) && landmark2State(t).st === 'ready')) { if (s.money > 4000) G.startLandmark(t); }
    // research what we can afford with a cushion
    for (const r of RESEARCH) if (researchState(r).st === 'ready' && s.money > r.cost + 6000) { G.doResearch(r.id); B.log.push('research ' + r.id); }
    // waste: a recycling plant per network with waste-making towns
    if (typeof wasteOn === 'function' && wasteOn() && s.research.recycling) {
      const nets = new Set(towns().filter(t => t.lvl >= 3).map(t => t.net));
      for (const n of nets) if (n >= 0 && !s.bld.some(b => b.kind === 'recycler' && b.net === n)) { const t = towns().find(x => x.net === n); if (placeNear('recycler', t)) B.built.recycler = (B.built.recycler || 0) + 1; }
    }
    B.minRep = Math.min(B.minRep, s.rep);
    B.idle = (B.idle || 0) + s.trucks.filter(t => t.state === 'home').length; B.trk = (B.trk || 0) + s.trucks.length;
    if (s.over) { B.overs++; B.log.push('game over day ' + s.day + ': ' + (s.log[0] && s.log[0].why)); s.over = 0; s.rep = 30; }
  }
  // for the biggest network: estimated demand/supply per day vs actually made per day
  function diag(made0, days) {
    G.ensureNets(); const s = S(), cnt = {};
    for (const t of towns()) if (t.net >= 0) cnt[t.net] = (cnt[t.net] || 0) + 1;
    const net = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], { dem, sup } = balance(net);
    return Object.keys(dem).map(g => `${g} ${Math.round(dem[g] * DAY)}/${Math.round((sup[g] || 0) * DAY)}/${Math.round(((s.stats.made[g] || 0) - (made0[g] || 0)) / Math.max(1, days))}`).join(' ');
  }
  // upgrade buildings that run flat out, when there's money for it
  function upgrades() {
    const s = S();
    for (const b of s.bld) if (b.kind === 'depot' && b.lvl < 3 && s.money > 2500) G.upgradeBuilding(b);
    for (const b of s.bld) if (b.kind !== 'town' && KINDS[b.kind] && b.lvl < 3 && (isGather(b.kind) || isMake(b.kind) || b.kind === 'depot') && s.money > 8000) G.upgradeBuilding(b);
  }
  // run a chapter: up to `max` days, building as it goes. Returns a row for the table.
  function chapter(ch, max) {
    const s = S(), t0 = s.t, g0 = B.grant, del0 = Object.values(s.stats.del).reduce((a, b) => a + b, 0), sp0 = s.stats.spoiled, m0 = s.money;
    B.minRep = s.rep; B.overs = 0; B.wint = ''; B.ms = 0; B.msN = 0; const inc0 = B.inc; B.rep = {}; B.idle = 0; B.trk = 0; const made0 = Object.assign({}, s.stats.made);
    let natural = 0;
    for (let d = 0; d < max; d++) {
      if (s.chapter !== ch || s.won) { natural = 1; break; }
      day(); if (d % 3 === 2) upgrades();
      if (isWinter()) { const f = s.bld.find(b => b.kind === 'town' && TOWNS[b.town].cold && townOpen(b)); if (f) { const r0 = frostReserve(f); B.wint = (B.wint || '') + ' d' + s.day + ':' + Math.round(f.stock.coal || 0) + '/' + r0.have + '/' + r0.need + '/' + (f.wTot ? Math.round(100 * f.wShort / f.wTot) : '-') + 'L' + f.lvl; } }
      const w0 = performance.now(); const r = run(60); B.ms = (B.ms || 0) + performance.now() - w0; B.msN = (B.msN || 0) + 1; if (r === 'over') { B.overs++; B.log.push('game over day ' + s.day + ': ' + (s.log[0] && s.log[0].why)); s.over = 0; s.rep = 30; }
      if (s.chapter !== ch || s.won) { natural = 1; break; }
    }
    const C = CHAPTERS[ch - 1];
    const row = { ch, days: Math.round((s.t - t0) / DAY), limit: C.days, natural, goals: (s.chapter !== ch || s.won) ? C.goals.length + '/' + C.goals.length : s.cdone.filter(Boolean).length + '/' + C.goals.length,
      grant: B.grant - g0, money: Math.round(s.money), rep: Math.round(s.rep), minRep: Math.round(B.minRep), overs: B.overs,
      del: Object.values(s.stats.del).reduce((a, b) => a + b, 0) - del0, spoil: s.stats.spoiled - sp0, towns: s.bld.filter(b => b.kind === 'town').map(b => b.lvl).join(''), idle: Math.round(100 * B.idle / Math.max(1, B.trk)) + '% of ' + s.trucks.length, diag: diag(made0, (s.t - t0) / DAY), traffic: (() => { const h = s.hist.filter(x => x.ch === ch && x.tmv > 5); if (!h.length) return ''; const tot = h.reduce((a, x) => a + x.tmv, 0); const sp = Math.round(h.reduce((a, x) => a + (x.tsp || 0) * x.tmv, 0) / tot); const jam = Math.max(0, ...h.map(x => Math.max(0, ...Object.values(x.jb || {})))); const lost = Math.round(h.reduce((a, x) => a + (x.tlost || 0), 0) / h.length); return sp + '% speed, worst jam ' + Math.round(jam) + 's/day, lost ' + lost; })(), wh: s.bld.filter(b => b.kind === 'warehouse').map(b => 'L' + b.lvl + ':' + Math.round(sum(b.store)) + '/' + whCap(b) + (b.net >= 0 ? '' : 'X')).join(' ') + ' max ' + Math.round(s.stats.whMax), winter: B.wint, lm: s.bld.filter(b => b.kind === 'town' && lmDone(b)).length + '+' + s.bld.filter(b => b.kind === 'town' && lm2Done(b)).length, msPerDay: Math.round(B.ms / Math.max(1, B.msN)), incDay: Math.round((B.inc - inc0) / Math.max(1, (s.t - t0) / DAY)), assets: netAssets(), umult: +netUpkeepMult().toFixed(2), upkeep: s.upkeepLast, debt: Math.round(s.debt || 0), repLoss: Object.entries(B.rep).sort((a, b) => a[1] - b[1]).slice(0, 6).map(e => e[0] + ' ' + e[1]).join(' | ') };
    if (s.chapter === ch && !s.won) { row.missing = C.goals.filter((_, i) => !s.cdone[i]).map(G => G.t).join('; '); row.nets = towns().filter(t => row.missing.includes(TOWNS[t.town].name)).map(t => TOWNS[t.town].name + ' L' + t.lvl + ' net' + t.net + ' ' + JSON.stringify(t.stock).replace(/"/g, '') + ' trucks ' + JSON.stringify((() => { const c = {}; for (const x of s.trucks) { const d = BY.get(x.depot); if (!d || d.net !== t.net) continue; const j = x.job, a = j && BY.get(j.src), z = j && BY.get(j.dst); const k = j ? j.g + ':' + (a ? a.kind : '?') + '>' + (z ? z.kind : '?') : x.state; c[k] = (c[k] || 0) + 1; } return c; })()).replace(/"/g, '') + ': ' + s.bld.filter(b => b.net === t.net && b.kind !== 'town').map(b => b.kind + '(' + (b.state || '').slice(0, 1) + (b.out || 0) + (b.inp && Object.keys(b.inp).length ? JSON.stringify(b.inp).replace(/"/g, '') : '') + ')').join(' ')).join(' || ');
      if (ch < CHAPTERS.length) G.completeChapter(); }
    return row;
  }
  // scripted set-up steps pay through fund() too, so the table counts what they needed
  for (const f of ['near', 'nearIn', 'nearT', 'gat']) { const o = H[f]; H[f] = (k, ...a) => { fund(KINDS[k].cost + 300); return o(k, ...a); }; }
  const pl = G.planLink; G.planLink = (t, a, b) => { if (a && b) { const p = pl(t, a, b); if (p && p.reason && /money/i.test(p.reason)) { fund(p.cost || 5000, 'link ' + t); return pl(t, a, b); } return p; } return pl(t, a, b); };
  return { B, fund, balance, build, day, chapter, upgrades };
})();
