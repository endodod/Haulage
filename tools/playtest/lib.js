// injected helpers
window.H = (() => {
  const G = window.__game;
  const near = (k, cx, cy, maxr = 12) => { for (let r = 0; r < maxr; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; for (let d = 0; d < 4; d++) { const c = G.canPlace(k, cx + dx, cy + dy, d); if (c.ok) return G.placeBuilding(k, cx + dx, cy + dy, d); } } return null; };
  const road = (a, b) => { const p = G.planRoad(a.ent, b.ent); if (!p.ok) return p.reason; G.buildRoad(p); return 'ok'; };
  const run = (sec) => { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { G.tick(1 / 30); if (G.S.over) return 'over'; } return 'ran'; };
  const T = id => G.townById(id);
  const st = () => { const S = G.S; return { day: S.day, money: Math.round(S.money), rep: S.rep, ch: S.chapter, done: S.cdone.join(''), towns: S.bld.filter(b => b.kind === 'town').map(b => b.lvl).join(''), del: JSON.stringify(S.stats.town), spoiled: S.stats.spoiled, con: S.contracts.length, off: S.offers.length, log: S.log.slice(0, 4).map(l => l.d + ':' + l.n + ' ' + l.why).join(' | ') }; };
  const upAll = () => { let n = 0; for (const b of G.S.bld.slice()) if (b.kind !== 'town' && b.lvl < 3) { while (b.lvl < 3 && G.upgradeBuilding(b)) n++; } return 'upgraded ' + n; };
  const runUp = (days, chap, L) => { for (let d = 0; d < days && G.S.chapter === chap && !G.S.won; d++) { run(60); if (d % 4 === 1) L.push(upAll()); if (d % 6 === 5) L.push(st()); } };
  return { G, near, road, run, T, st, upAll, runUp };
})();
