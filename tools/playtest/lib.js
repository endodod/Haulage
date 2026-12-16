// injected helpers
window.H = (() => {
  const G = window.__game;
  // tests build anywhere: mark the whole map surveyed (fog of war has its own test)
  const surveyed = () => { if (G.S.seen) G.S.seen.fill(1); };
  const near = (k, cx, cy, maxr = 12) => { surveyed(); for (let r = 0; r < maxr; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; for (let d = 0; d < 4; d++) { const c = G.canPlace(k, cx + dx, cy + dy, d); if (c.ok) return G.placeBuilding(k, cx + dx, cy + dy, d); } } return null; };
  const road = (a, b) => { if (!a || !b) return 'NOPLACE'; const p = G.planRoad(a.ent, b.ent); if (!p.ok) return p.reason; G.buildRoad(p); return 'ok'; };
  const run = (sec) => { const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { G.tick(1 / 30); if (G.S.over) return 'over'; } return 'ran'; };
  const T = id => G.townById(id);
  const st = () => { const S = G.S; return { day: S.day, money: Math.round(S.money), rep: S.rep, ch: S.chapter, done: S.cdone.join(''), towns: S.bld.filter(b => b.kind === 'town').map(b => b.lvl).join(''), del: JSON.stringify(S.stats.town), spoiled: S.stats.spoiled, con: S.contracts.length, off: S.offers.length, log: S.log.slice(0, 4).map(l => l.d + ':' + l.n + ' ' + l.why).join(' | ') }; };
  const upAll = () => { let n = 0; for (const b of G.S.bld.slice()) if (b.kind !== 'town' && b.lvl < 3) { while (b.lvl < 3 && G.upgradeBuilding(b)) n++; } return 'upgraded ' + n; };
  const runUp = (days, chap, L) => { for (let d = 0; d < days && G.S.chapter === chap && !G.S.won; d++) { run(60); if (d % 4 === 1) L.push(upAll()); if (d % 6 === 5) L.push(st()); } };
  // like near(), but only accepts a spot whose top-left tile lies in region `reg`
  const nearIn = (k, cx, cy, reg, maxr = 16) => { surveyed(); for (let r = 0; r < maxr; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = cx + dx, y = cy + dy; if (!inb(x, y) || W.reg[idx(x, y)] !== reg) continue; for (let d = 0; d < 4; d++) { const c = G.canPlace(k, x, y, d); if (c.ok) return G.placeBuilding(k, x, y, d); } } return null; };
  // a gatherer on the deposit nearest to a town (or to [x, y]); each call takes the next free spot
  const gat = (k, at, reg) => {
    surveyed();
    const p = typeof at === 'string' ? [T(at).x, T(at).y] : at, dep = KINDS[k].dep, cand = [];
    if (!reg && typeof at === 'string') reg = TOWNS[T(at).town].reg;
    for (let i = 0; i < MW * MH; i++) if (W.dep[i] === dep) cand.push([Math.hypot(i % MW - p[0], ((i / MW) | 0) - p[1]), i]);
    cand.sort((a, b) => a[0] - b[0]);
    const offs = KINDS[k].coastal ? [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [-2, 0], [0, -2], [-2, -1], [-1, -2], [1, -1], [-1, 1], [-2, -2], [1, 1], [1, -2], [-2, 1]] : [[0, 0], [-1, 0], [0, -1], [-1, -1]];
    for (const [, i] of cand) for (const [ox, oy] of offs) for (let d = 0; d < 4; d++) { const x = i % MW + ox, y = ((i / MW) | 0) + oy; if (reg && W.reg[idx(x, y)] !== reg) continue; if (G.canPlace(k, x, y, d).ok) return G.placeBuilding(k, x, y, d); }
    return null;
  };
  // a building near a town: offset (dx, dy) tiles from its centre
  const nearT = (k, id, dx, dy) => near(k, T(id).x + dx, T(id).y + dy);
  // open every region (for barrier tests)
  const openAll = () => { for (const r in REGIONS) if (!REGIONS[r].ch) REGIONS[r].ch = 50 + +r; G.S.chapter = 99; };
  // point 118: most tests build on standing towns; founding has its own test (founding.js)
  const foundAll = () => { for (const b of G.S.bld) if (b.kind === 'town' && b.site && !TOWNS[b.town].village) foundVillage(b, true); };
  return { G, foundAll, surveyed, near, nearIn, gat, nearT, openAll, road, run, T, st, upAll, runUp };
})();
