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
function harderSave(b) { return b.neg ? { neg: b.neg } : {}; }
function harderLoad(b, d) { if (d.neg) b.neg = d.neg; }
