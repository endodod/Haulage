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
  return Object.keys(S.stats.made || {}).filter(g => S.stats.made[g] > 0 && GOODS[g] && (PRICE[g] || 0) >= FASH_MIN_PRICE && !base.includes(g));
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
      for (const [dx, dy] of DIRS) { const xx = x + dx, yy = y + dy; if (!inb(xx, yy)) continue; const k = idx(xx, yy); if (!S.road[k] || seen[k] || W.ter[k] !== WATER) continue; seen[k] = 1; q.push(k); run.push(k); }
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
  if (!S.heavyNote) { S.heavyNote = 1; HOOK.toast(`🌉 <b>Heavy loads crawl over wooden bridges.</b> Trucks with ore, coal, stone, iron or bricks slow right down on bridges of ${WEAK_LEN}+ tiles. Research <b>Stone Bridges</b> to fix it, or go round.`, 'big'); }
  return HEAVY_SLOW;
}
