// Points 54–59: mechanics that make the game harder as it goes on (see FEATURES.md).
// Loaded after finance.js; hooks are called from sim.js with typeof guards.

// ---------------- 54. neglected towns decline ----------------
// From chapter 3 on, a town in an older region (not the one this chapter is about) that ran almost
// completely short for NEG_SLIP days in a row starts losing growth; after NEG_DROP days it loses a level.
const NEG_FROM_CH = 3, NEG_SHORT = .9, NEG_SLIP = 3, NEG_DROP = 6, NEG_LOSS = .15;
const neglectOn = b => b.kind === 'town' && !b.site && (isFree() || (S.chapter >= NEG_FROM_CH && TOWNS[b.town].reg !== chapDef().reg));
// called once a day per served, open town with f = share of the day it was short
function townNeglect(b, f) {
  if (!neglectOn(b)) { b.neg = 0; return; }
  if (f < NEG_SHORT) { b.neg = 0; return; }
  b.neg = (b.neg || 0) + 1;
  const T = TOWNS[b.town], lo = b.lvl > 1 ? lvlPts(b.lvl - 1) : 0, span = lvlPts(b.lvl) - lo;
  if (b.neg === NEG_SLIP - 1) HOOK.toast(`⚠️ <b>${T.name}</b> has had nothing it wants for ${b.neg} days. From tomorrow it starts to shrink.`, 'bad');
  if (b.neg >= NEG_SLIP) b.pts = Math.max(lo, b.pts - span * NEG_LOSS);
  if (b.neg === NEG_DROP - 1 && b.lvl > 1) HOOK.toast(`⚠️ <b>${T.name}</b> will drop to level ${b.lvl - 1} tomorrow unless it gets supplies.`, 'bad');
  if (b.neg >= NEG_DROP && b.lvl > 1) {
    b.lvl--; b.pts = b.lvl > 1 ? lvlPts(b.lvl - 1) : 0; b.neg = NEG_SLIP; // keeps slipping while it stays empty
    shrinkHouses(b);
    S.stats.declines = (S.stats.declines || 0) + 1;
    HOOK.toast(`🏚 <b>${T.name}</b> shrank to level ${b.lvl}. Neglected towns lose people.`, 'bad'); HOOK.sound('lost');
    repChange(-3, `${T.name} shrank`);
  }
}
function shrinkHouses(b) {
  if (!b.plots) return;
  const want = housesAt(b.lvl); let n = b.plots.filter(p => p.on).length;
  for (let k = b.plots.length - 1; k >= 0 && n > want; k--) { const p = b.plots[k]; if (!p.on) continue; p.on = 0; if (S.occ[p.i] === -1) S.occ[p.i] = 0; n--; }
}
// for the town panel and the problems list
function neglectNote(b) {
  if (!b.neg || !neglectOn(b)) return '';
  return b.neg >= NEG_SLIP ? `Shrinking: nothing it wants for ${b.neg} days. Loses a level after ${NEG_DROP}.` : `Nothing it wants for ${b.neg} day${b.neg > 1 ? 's' : ''}. Starts shrinking after ${NEG_SLIP}.`;
}

// ---------------- save / load ----------------
function harderSave(b) { const o = {}; if (b.neg) o.neg = b.neg; if (b.fash) o.fash = b.fash; return o; }
function harderLoad(b, d) { if (d.neg) b.neg = d.neg; if (d.fash) b.fash = d.fash; }

// ---------------- 55. chapter conditions ----------------
// From chapter 4, each chapter offers two conditions on its opening screen; the player keeps one for the whole chapter.
const COND_FROM_CH = 4;
const CONDS = {
  fuel: { name: 'Fuel shortage', icon: '⛽', desc: 'Trains burn half again as much coal.' },
  labour: { name: 'Labour shortage', icon: '👷', desc: 'Every gatherer and workshop needs one more worker.' },
  credit: { name: 'Tight credit', icon: '🏦', desc: 'The bank gives no new loans this chapter.' },
  restless: { name: 'Restless year', icon: '🌩', desc: 'Events and hazards come about twice as often.' },
  roads: { name: 'Busy roads', icon: '🚧', desc: 'Roads jam up with fewer trucks on them.' },
  lean: { name: 'Lean times', icon: '🪙', desc: 'Towns pay 15% less for everything.' },
  worn: { name: 'Worn fleet', icon: '🔧', desc: 'Vehicles start breaking down 10 days sooner.' },
};
const condOn = id => !!S && S.cond === id && !isFree() && !S.chal;
function condRoll() {
  S.cond = null; S.condOpts = null;
  if (isFree() || S.chal || S.chapter < COND_FROM_CH) return;
  // only hardships that can bite now (trains burn coal only from a later chapter)
  const ids = Object.keys(CONDS).filter(id => id !== 'fuel' || (typeof fuelOn === 'function' && fuelOn())), a = ids.splice((Math.random() * ids.length) | 0, 1)[0], b = ids[(Math.random() * ids.length) | 0];
  S.condOpts = [a, b]; S.cond = a;
}
function condPick(id) { if (S.condOpts && S.condOpts.includes(id)) { S.cond = id; HOOK.changed(); return true; } return false; }
function condChoiceHTML() {
  if (!S.condOpts) return '';
  return `<div class="conds"><div class="ck">This chapter's hardship · pick one</div>${S.condOpts.map(id => { const C = CONDS[id]; return `<button class="cond ${S.cond === id ? 'on' : ''}" data-cond="${id}"><b>${C.icon} ${C.name}</b><span>${C.desc}</span></button>`; }).join('')}</div>`;
}
function condLineHTML() {
  if (!S.cond || !CONDS[S.cond] || isFree() || S.chal) return '';
  const C = CONDS[S.cond]; return `<div class="condl" title="${C.desc}">${C.icon} ${C.name}: ${C.desc}</div>`;
}

// ---------------- 56. changing tastes in big towns ----------------
// A town at level 3+ wants one extra "in fashion" luxury, re-drawn each season from goods the company already makes.
// It counts as a normal want (stock, happiness, shortages); delivering it pays FASH_PRICE and grows FASH_GROW faster.
const FASH_LVL = 3, FASH_PRICE = 1.3, FASH_GROW = 1.5, FASH_MIN_PRICE = 24;
const fashionOf = b => b.kind === 'town' && !b.site && b.lvl >= FASH_LVL && b.fash && GOODS[b.fash] ? b.fash : null;
const fashMult = (b, g) => fashionOf(b) === g ? FASH_PRICE : 1;
const fashGrow = (b, g) => fashionOf(b) === g ? FASH_GROW : 1;
function fashionPool(b) {
  const base = townWantsAt(TOWNS[b.town], b.lvl);
  return Object.keys(S.stats.made || {}).filter(g => S.stats.made[g] > 0 && GOODS[g] && goodOpen(g) && (PRICE[g] || 0) >= FASH_MIN_PRICE && !base.includes(g));
}
function fashionDay() {
  if (typeof seasonIdx !== 'function') return;
  const se = Math.floor(S.t / DAY / SEASON_DAYS); // counts up, so every new season re-draws
  if (S.fashSe === se) return;
  const first = S.fashSe == null; S.fashSe = se;
  const news = [];
  for (const b of S.bld) {
    if (b.kind !== 'town' || b.site || b.lvl < FASH_LVL || !townOpen(b)) { if (b.kind === 'town') b.fash = null; continue; }
    const all = fashionPool(b), pool = all.filter(g => g !== b.fash);
    b.fash = pool.length ? pool[(Math.random() * pool.length) | 0] : all.includes(b.fash) ? b.fash : null;
    if (b.fash) news.push(`${TOWNS[b.town].name}: ${GOODS[b.fash].name.toLowerCase()}`);
  }
  if (news.length && !first) HOOK.toast(`👒 <b>New fashions this season.</b> ${news.slice(0, 4).join(', ')}${news.length > 4 ? '…' : ''}. In-fashion goods pay ${Math.round((FASH_PRICE - 1) * 100)}% more.`, 'big');
}

// ---------------- 57. heavy loads and weak bridges ----------------
// Road bridges of WEAK_LEN+ water tiles are wooden: trucks carrying heavy goods crawl across them until Stone Bridges is researched.
const HEAVY = new Set(['ore', 'coal', 'stone', 'iron', 'bricks']), WEAK_LEN = 3, HEAVY_SLOW = .35;
let weakCache = { v: -1, t: null };
function weakBridges() {
  if (weakCache.v === roadVersion) return weakCache.t;
  const t = new Uint8Array(MW * MH), seen = new Uint8Array(MW * MH), q = [];
  for (let i = 0; i < MW * MH; i++) {
    if (!S.road[i] || seen[i] || W.ter[i] !== WATER) continue;
    const run = [i]; seen[i] = 1; q.length = 0; q.push(i);
    while (q.length) {
      const j = q.pop(), x = j % MW, y = (j / MW) | 0;
      for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue; const k = idx(xx, yy); if (!S.road[k] || seen[k] || W.ter[k] !== WATER || !roadLink(j, dirOf(j, k))) continue; seen[k] = 1; q.push(k); run.push(k); }
    }
    if (run.length >= WEAK_LEN) for (const k of run) t[k] = 1;
  }
  weakCache = { v: roadVersion, t };
  return t;
}
const isWeakBridge = i => !S.research.stonebridge && weakBridges()[i] === 1;
function heavyMult(tr) {
  if (S.research.stonebridge || !tr.cargo || !HEAVY.has(tr.cargo.g)) return 1;
  const x = Math.floor(tr.x / TS), y = Math.floor(tr.y / TS); if (!inb(x, y)) return 1;
  if (!weakBridges()[idx(x, y)]) return 1;
  if (!S.heavyNote) { S.heavyNote = 1; if (!tipsOn()) HOOK.toast(`🌉 <b>Heavy loads crawl over wooden bridges.</b> Trucks with ore, coal, stone, iron or bricks slow right down on bridges of ${WEAK_LEN}+ tiles. Research <b>Stone Bridges</b> to fix it, or go round.`, 'big'); }
  return HEAVY_SLOW;
}

// ---------------- 58. road wear and repairs ----------------
// From chapter 3, every truck wears the road tile it drives on. Worn tiles (WEAR_SLOW+) slow trucks down.
// A Road Crew repairs road tiles within its radius a little every second.
const WEAR_FROM_CH = 3, WEAR_PER = .12, WEAR_SLOW = 60, WEAR_MAX = 100, WEAR_MIN_MULT = .55, CREW_R = 10, CREW_FIX = .25;
KINDS.roadcrew = { name: 'Road Crew', cat: 'logi', w: 2, h: 2, cost: 300, roof: '#e0a23c', desc: `Repairs worn roads within ${CREW_R} tiles. Busy roads wear down and slow trucks from chapter 3.` };
UPKEEP.roadcrew = 4;
const WEAR_BROKEN = 90; // point 110: past this a road counts as broken (urgent in the problems list)
const wearOn = () => isFree() || S.chapter >= WEAR_FROM_CH;
const crewR = b => CREW_R + 2 * (b.lvl - 1);
let wearT = 0, wornSet = new Set();
function wearTick(dt) {
  if (!S.wear) { S.wear = {}; wornSet.clear(); }
  wearT += dt; if (wearT < 1) return; const step = wearT; wearT = 0;
  if (S.research.asphalt) { for (const k in S.wear) delete S.wear[k]; wornSet.clear(); return; } // point 128
  if (wearOn()) for (const tr of S.trucks) {
    if (tr.state !== 'move' || !tr.v) continue;
    const x = Math.floor(tr.x / TS), y = Math.floor(tr.y / TS); if (!inb(x, y)) continue;
    const i = idx(x, y); if (!S.road[i]) continue;
    S.wear[i] = Math.min(WEAR_MAX, (S.wear[i] || 0) + WEAR_PER * step * (tr.cargo ? 1.5 : 1));
  }
  for (const b of S.bld) if (b.kind === 'roadcrew') {
    const r = crewR(b), cx = b.x + 1, cy = b.y + 1; let fixed = 0;
    for (const k in S.wear) { const i = +k, x = i % MW, y = (i / MW) | 0; if (Math.abs(x - cx) > r || Math.abs(y - cy) > r) continue; S.wear[k] -= CREW_FIX * step * (1 + .5 * (b.lvl - 1)); fixed++; if (S.wear[k] <= 0) delete S.wear[k]; }
    b.fixing = fixed;
  }
  wornSet = new Set(); for (const k in S.wear) { if (!S.road[+k]) { delete S.wear[k]; continue; } if (S.wear[k] >= WEAR_SLOW * .6) wornSet.add(+k); }
}
function wearMult(tr) {
  if (!S.wear) return 1;
  const x = Math.floor(tr.x / TS), y = Math.floor(tr.y / TS); if (!inb(x, y)) return 1;
  const w = S.wear[idx(x, y)] || 0; if (w < WEAR_SLOW) return 1;
  if (!S.wearNote) { S.wearNote = 1; if (!tipsOn()) HOOK.toast('🛠 <b>Your busiest roads are wearing out.</b> Worn roads slow trucks down. Build a <b>Road Crew</b> (Logistics) to keep roads around it repaired.', 'big'); }
  return 1 - (1 - WEAR_MIN_MULT) * (w - WEAR_SLOW) / (WEAR_MAX - WEAR_SLOW);
}
function crewStatus(b) {
  const r = crewR(b), cx = b.x + 1, cy = b.y + 1;
  let worn = 0; for (const k in S.wear || {}) { const i = +k; if (Math.abs(i % MW - cx) <= r && Math.abs(((i / MW) | 0) - cy) <= r && S.wear[k] >= WEAR_SLOW) worn++; }
  return { t: 'ok', msg: worn ? `Repairing ${worn} worn road tile${worn > 1 ? 's' : ''} within ${r} tiles` : `Roads within ${r} tiles are in good shape` };
}
// worn road tiles get cracks and potholes on the map
function drawWear(g) {
  if (!S.wear) { wornSet.clear(); return; } // a new or loaded game: don't draw the last game's potholes
  if (!wornSet.size || cam.z < .3) return;
  for (const i of wornSet) {
    if (!S.wear[i]) continue;
    const x = (i % MW) * TS, y = ((i / MW) | 0) * TS, w = S.wear[i] || 0, a = Math.min(1, (w - WEAR_SLOW * .6) / (WEAR_MAX - WEAR_SLOW * .6));
    const tx = i % MW, ty = (i / MW) | 0; if (typeof VIS !== 'undefined' && (tx < VIS.tx0 || tx > VIS.tx1 || ty < VIS.ty0 || ty > VIS.ty1)) continue;
    g.fillStyle = `rgba(120,96,70,${.25 + .45 * a})`;
    const h = (i * 2654435761) >>> 0;
    for (let k = 0; k < 2 + (a * 3 | 0); k++) { const px = x + 8 + ((h >> (k * 4)) & 15), py = y + 8 + ((h >> (k * 4 + 2)) & 15); g.beginPath(); g.ellipse(px, py, 2.2 + a * 1.5, 1.5 + a, 0, 0, 7); g.fill(); }
    g.strokeStyle = `rgba(110,90,70,${.3 + .4 * a})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 9, y + 12 + (h & 7)); g.lineTo(x + 16, y + 16); g.lineTo(x + 23, y + 13 + ((h >> 3) & 7)); g.stroke();
  }
}
function drawRoadCrew(g, b, t, x0, y0) {
  g.fillStyle = '#e3dcc6'; rr(g, x0 + 4, y0 + 38, 56, 18, 4); g.fill();
  block(g, x0 + 8, y0 + 10, 30, 26, 11, KINDS.roadcrew.roof, '#f6efde');
  door(g, x0 + 18, y0 + 27, 10, 9);
  // gravel pile, cones and a little roller
  g.fillStyle = '#a59d90'; g.beginPath(); g.ellipse(x0 + 50, y0 + 30, 9, 6, 0, Math.PI, 0); g.fill();
  for (const cx of [x0 + 12, x0 + 22, x0 + 32]) { g.fillStyle = '#e8743b'; g.beginPath(); g.moveTo(cx, y0 + 42); g.lineTo(cx - 3, y0 + 50); g.lineTo(cx + 3, y0 + 50); g.fill(); g.fillStyle = '#fff'; g.fillRect(cx - 1.6, y0 + 45, 3.2, 1.4); }
  const rx = x0 + 46 + (b.fixing ? Math.sin(t * 1.5) * 3 : 0);
  g.fillStyle = '#e0a23c'; rr(g, rx - 6, y0 + 40, 12, 8, 2); g.fill(); circ(g, rx - 5, y0 + 50, 4, '#6f6a62'); circ(g, rx + 5, y0 + 50, 3, '#6f6a62');
}

// ---------------- 59. bandits on remote roads ----------------
// From chapter 7, a truck on a road tile more than BAND_TOWN tiles from every town and BAND_WATCH from every Watch Post
// can be robbed now and then: half its load is gone. Rail, water and air are safe.
const BAND_FROM_CH = 7, BAND_TOWN = 20, BAND_WATCH = 12, BAND_RATE = .6; // robberies per truck per day spent on remote roads
KINDS.watch = { name: 'Watch Post', cat: 'logi', w: 1, h: 1, cost: 250, roof: '#7d6a58', desc: `Guards roads within ${BAND_WATCH} tiles from bandits (from chapter 7, roads far from towns aren't safe).` };
UPKEEP.watch = 3;
const banditsOn = () => !S.research.patrols && (isFree() || S.chapter >= BAND_FROM_CH); // point 128: Road Patrols end bandits
let safeCache = { v: -1, t: null, s: null };
function safeTiles() {
  const v = bldVersion * 7919 + S.bld.length;
  if (safeCache.v === v && safeCache.s === S) return safeCache.t; // a new or loaded game has its own S
  const t = new Uint8Array(MW * MH);
  const mark = (cx, cy, r) => { for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) t[y * MW + x] = 1; };
  for (const b of S.bld) { if (b.kind === 'town') mark(b.x + 1, b.y + 1, BAND_TOWN); else if (b.kind === 'watch') mark(b.x, b.y, BAND_WATCH); }
  safeCache = { v, t, s: S };
  return t;
}
const remoteRoad = i => S.road[i] && !safeTiles()[i];
let banditT = 0;
function banditTick(dt) {
  banditT += dt; if (banditT < 1) return; const step = banditT; banditT = 0;
  if (!banditsOn()) return;
  for (const tr of S.trucks) {
    if (tr.state !== 'move' || !tr.cargo || !(tr.cargo.n > 0)) continue;
    const x = Math.floor(tr.x / TS), y = Math.floor(tr.y / TS); if (!inb(x, y) || !remoteRoad(idx(x, y))) continue;
    if (Math.random() >= BAND_RATE * step / DAY) continue;
    const n = Math.ceil(tr.cargo.n / 2); tr.cargo.n -= n;
    S.stats.robbed = (S.stats.robbed || 0) + n; lostAdd(tr.cargo.g, n);
    HOOK.float(tr.x, tr.y - 12, `Robbed! −${n}`, '#c0392b', 'money');
    if (S.t - (S.banditToastT || -1e9) < DAY) continue; // at most one toast a day; the float still shows
    S.banditToastT = S.t; HOOK.sound('hazard');
    HOOK.toast(`🗡 <b>Bandits</b> stopped a truck far from any town and took ${n} ${GOODS[tr.cargo.g].name.toLowerCase()}.${S.banditNote || tipsOn() ? '' : ' Build a <b>Watch Post</b> (Logistics) to guard roads around it.'}`, 'bad');
    S.banditNote = 1;
  }
}
function watchStatus(b) {
  const t = safeTiles(); let n = 0; for (let y = Math.max(0, b.y - BAND_WATCH); y <= Math.min(MH - 1, b.y + BAND_WATCH); y++) for (let x = Math.max(0, b.x - BAND_WATCH); x <= Math.min(MW - 1, b.x + BAND_WATCH); x++) if (S.road[y * MW + x]) n++;
  return { t: 'ok', msg: n ? `Guarding ${n} road tiles within ${BAND_WATCH} tiles` : `No roads within ${BAND_WATCH} tiles to guard` };
}
function drawWatch(g, b, t, x0, y0) {
  g.fillStyle = 'rgba(70,55,35,.18)'; g.beginPath(); g.ellipse(x0 + 17, y0 + 28, 11, 4, 0, 0, 7); g.fill();
  g.strokeStyle = '#7d6a58'; g.lineWidth = 2; g.beginPath();
  g.moveTo(x0 + 9, y0 + 28); g.lineTo(x0 + 13, y0 + 10); g.moveTo(x0 + 25, y0 + 28); g.lineTo(x0 + 21, y0 + 10);
  g.moveTo(x0 + 11, y0 + 21); g.lineTo(x0 + 23, y0 + 21); g.stroke();
  g.fillStyle = '#a5876a'; rr(g, x0 + 9, y0 + 6, 16, 6, 1.5); g.fill();
  g.fillStyle = '#7d6a58'; g.beginPath(); g.moveTo(x0 + 7, y0 + 7); g.lineTo(x0 + 17, y0 + 1); g.lineTo(x0 + 27, y0 + 7); g.fill();
  g.fillStyle = '#c75b4a'; g.fillRect(x0 + 16.5, y0 - 6, 1.2, 7); g.beginPath(); g.moveTo(x0 + 17.7, y0 - 6); g.lineTo(x0 + 17.7 + 5 + Math.sin(t * 3) * 1, y0 - 4); g.lineTo(x0 + 17.7, y0 - 2); g.fill();
}

// ---------------- review fixes (review 3 in FEATURES.md) ----------------
// problems list: worn roads that no Road Crew covers, grouped by region; jumps to the nearest building
function harderProblems() {
  const out = [];
  if (!S.wear) return out;
  const crews = S.bld.filter(b => b.kind === 'roadcrew'), byReg = {};
  for (const k in S.wear) {
    const w = S.wear[k]; if (w < WEAR_SLOW) continue;
    const i = +k, x = i % MW, y = (i / MW) | 0;
    if (crews.some(c => Math.abs(x - c.x - 1) <= crewR(c) && Math.abs(y - c.y - 1) <= crewR(c))) continue;
    const r = W.reg[i], o = byReg[r] || (byReg[r] = { n: 0, nb: 0, i, w: 0 }); o.n++; if (w >= WEAR_BROKEN) o.nb++; if (w > o.w) { o.w = w; o.i = i; }
  }
  for (const r in byReg) {
    const o = byReg[r], x = o.i % MW, y = (o.i / MW) | 0, rn = REGIONS[r] ? REGIONS[r].name : 'region ' + r;
    let best = null, bd = 1e9; for (const b of S.bld) { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
    if (!best) continue;
    // point 110: roads worn past 90% are broken (trucks crawl at about half speed): an urgent warning that jumps to the worst tile
    if (o.nb) out.push({ id: best.id, sev: 2, ico: '🚧', t: `Broken roads · ${rn}`, m: `${o.nb} road tile${o.nb > 1 ? 's are' : ' is'} broken and trucks crawl over ${o.nb > 1 ? 'them' : 'it'}${o.n > o.nb ? `, ${o.n - o.nb} more worn` : ''}. Build a Road Crew nearby.`, tile: o.i });
    else out.push({ id: best.id, sev: 1, ico: '🛠', t: `Worn roads · ${rn}`, m: `${o.n} worn road tile${o.n > 1 ? 's' : ''} slow your trucks and no Road Crew covers them`, tile: o.i });
  }
  return out;
}

// ---------------- 107. range rings for road crews and watch posts ----------------
// The square a Road Crew repairs / a Watch Post guards (same maths as wearTick / safeTiles), drawn while
// placing one (ghost, plus the areas of the ones already built, faintly) and when one is selected.
const RANGE_KINDS = { roadcrew: { c: '224,162,60', what: 'repairs roads' }, watch: { c: '92,140,210', what: 'guards roads' } };
function rangeBox(kind, x, y, lvl) {
  if (kind === 'roadcrew') { const r = CREW_R + 2 * ((lvl || 1) - 1); return [x + 1 - r, y + 1 - r, x + 1 + r, y + 1 + r, r]; }
  if (kind === 'watch') return [x - BAND_WATCH, y - BAND_WATCH, x + BAND_WATCH, y + BAND_WATCH, BAND_WATCH];
  return null;
}
function drawRangeBox(g, t, kind, x, y, lvl, strong) {
  const B = rangeBox(kind, x, y, lvl); if (!B) return;
  const [x0, y0, x1, y1, r] = B, c = RANGE_KINDS[kind].c;
  const X0 = Math.max(0, x0) * TS, Y0 = Math.max(0, y0) * TS, X1 = (Math.min(MW - 1, x1) + 1) * TS, Y1 = (Math.min(MH - 1, y1) + 1) * TS;
  g.save();
  g.fillStyle = `rgba(${c},${strong ? .1 : .05})`; rr(g, X0, Y0, X1 - X0, Y1 - Y0, 14); g.fill();
  if (strong) { // the road tiles it covers
    const tiles = [];
    for (let yy = Math.max(0, y0); yy <= Math.min(MH - 1, y1); yy++) for (let xx = Math.max(0, x0); xx <= Math.min(MW - 1, x1); xx++) if (S.road[yy * MW + xx]) tiles.push(yy * MW + xx);
    if (tiles.length) tileRegion(g, tiles, `rgba(${c},.45)`, `rgba(${c},.9)`);
  }
  g.strokeStyle = `rgba(${c},${strong ? .95 : .55})`; g.lineWidth = (strong ? 3 : 2) / Math.max(.5, cam.z);
  g.setLineDash([10, 7]); if (strong) g.lineDashOffset = -t * 18;
  rr(g, X0, Y0, X1 - X0, Y1 - Y0, 14); g.stroke(); g.setLineDash([]);
  if (strong) { // a small label on the top edge
    const lbl = `${KINDS[kind].name} ${RANGE_KINDS[kind].what} within ${r} tiles`;
    g.font = `800 ${Math.round(13 / Math.max(.6, cam.z))}px Nunito, system-ui, sans-serif`; g.textAlign = 'center';
    const w = g.measureText(lbl).width + 14 / Math.max(.6, cam.z), hgt = 20 / Math.max(.6, cam.z), lx = (X0 + X1) / 2, ly = Y0;
    g.fillStyle = 'rgba(75,64,56,.9)'; rr(g, lx - w / 2, ly - hgt / 2, w, hgt, hgt / 2); g.fill();
    g.fillStyle = `rgb(${c})`; g.fillText(lbl, lx, ly + hgt * .22);
  }
  g.restore();
}
// called from drawGhosts (render.js): placing = { kind, x, y } of the ghost, or null
function drawRangeRings(g, t, placing) {
  if (placing && RANGE_KINDS[placing.kind]) {
    for (const b of S.bld) if (b.kind === placing.kind) drawRangeBox(g, t, b.kind, b.x, b.y, b.lvl, false);
    drawRangeBox(g, t, placing.kind, placing.x, placing.y, 1, true);
  }
  const sb = UIS.sel && BY.get(UIS.sel);
  if (sb && RANGE_KINDS[sb.kind] && UIS.mode !== 'build') drawRangeBox(g, t, sb.kind, sb.x, sb.y, sb.lvl, true);
}
