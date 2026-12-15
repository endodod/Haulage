'use strict';
// ======================= 39. endless free play =======================
// In free play (also after the campaign), towns keep growing past their top level: each extra level
// adds one more wanted good and needs more growth points, and more village sites keep appearing.
// sim.js / econ.js / ui.js call townMaxLvl, townWantsAt and lvlPts from here.

const ENDLESS_MAX = 15;       // highest town level in endless play
const TOWN_MAX = 12;          // point 101: highest town level in the campaign (every town grows past its old top)
const LVL_GROW = 1.5;         // growth points past the table grow by this factor a level
const ENDLESS_GOODS = ['pottery', 'paper', 'glass', 'tools', 'furniture', 'cheese', 'wine', 'cloth', 'saltfish', 'lanterns', 'cider', 'honey', 'candles', 'stonework',
  'shoes', 'finecloth', 'remedies', 'books', 'clocks', 'tea', 'spices', 'jewellery'];
const endlessOn = () => isFree() || (!!S.won && S.chapter >= CHAPTERS.length);
const townMaxLvl = b => Math.max(endlessOn() ? ENDLESS_MAX : TOWN_MAX, TOWNS[b.town].wants.length);
// growth points for the next level; past the table they grow by 50% a level
const lvlPts = lvl => lvl <= LVL_PTS.length ? LVL_PTS[lvl - 1] : Math.round(LVL_PTS[LVL_PTS.length - 1] * LVL_GROW ** (lvl - LVL_PTS.length) / 10) * 10;
// point 101: variety gate. A level-L town only grows when L different wanted goods are on its shelves.
// Below its old top level only goods you can make count (keeps early chapters as they were);
// from the old top on, every wanted good counts, so new research is what lets it grow further.
const growNeed = b => b.lvl < TOWNS[b.town].wants.length ? Math.min(b.lvl, townWantsOpen(b).length) : Math.min(b.lvl, townWants(b).length);
const growHave = b => townWants(b).filter(g => b.stock[g] > 0).length;
const growReady = b => growHave(b) >= growNeed(b);
// the extra goods a town asks for past its top level, in a fixed order per town
const extraCache = new Map();
function endlessExtra(T) {
  if (extraCache.has(T.id)) return extraCache.get(T.id);
  const top = T.wants[T.wants.length - 1], h = s => { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) % 9973; return x; };
  const l = ENDLESS_GOODS.filter(g => GOODS[g] && PRICE[g] && !top.includes(g)).sort((a, b) => h(T.id + a) - h(T.id + b));
  extraCache.set(T.id, l); return l;
}
function townWantsAt(T, lvl) {
  if (lvl <= T.wants.length) return T.wants[lvl - 1];
  const top = T.wants[T.wants.length - 1];
  return top.concat(endlessExtra(T).slice(0, lvl - T.wants.length));
}
const housesAt = lvl => lvl <= HOUSES_AT.length ? HOUSES_AT[lvl - 1] : HOUSES_AT[HOUSES_AT.length - 1] + 5 * (lvl - HOUSES_AT.length);

// more village sites once the first nine are used up (endless play only); hand-placed like the others
const ENDLESS_SITES = [
  { key: 'willowmere', name: 'Willowmere', x: 100, y: 100, pal: ['#8fc48a', '#e9c46a', '#d98f6a', '#7fa3c8'] },
  { key: 'brackenby', name: 'Brackenby', x: 176, y: 60, pal: ['#a8b86a', '#d9a06a', '#8f9fc4', '#c98f8f'] },
  { key: 'mossford', name: 'Mossford', x: 14, y: 50, pal: ['#7fb08a', '#e0c46a', '#c9806a', '#8fb7d9'] },
  { key: 'saltcombe', name: 'Saltcombe', x: 32, y: 150, pal: ['#5f9fc6', '#f2c063', '#e57f6a', '#9fc7b8'] },
  { key: 'highcairn', name: 'Highcairn', x: 80, y: 26, pal: ['#a8a0c4', '#d9a06a', '#8f8bc4', '#6f9e9a'] },
  { key: 'flintwick', name: 'Flintwick', x: 224, y: 104, pal: ['#b0a08a', '#d9b45a', '#8f9fc4', '#c9805a'] },
  { key: 'clovermead', name: 'Clovermead', x: 198, y: 10, pal: ['#e8a6c4', '#e9c46a', '#9ac46a', '#c98fd6'] },
  { key: 'larkhill', name: 'Larkhill', x: 142, y: 102, pal: ['#c9b06a', '#8fa3c8', '#e88a6a', '#9ac48a'] },
  { key: 'kingsbarrow', name: 'Kingsbarrow', x: 206, y: 150, pal: ['#d9a441', '#c8605a', '#7f8fd6', '#5fae8a'] },
  { key: 'frostgill', name: 'Frostgill', x: 50, y: 12, pal: ['#b0b8d6', '#c4c9d6', '#d98f6a', '#6f8f9e'] },
];
const villageSites = () => endlessOn() ? VILLAGE_SITES.concat(ENDLESS_SITES) : VILLAGE_SITES;
