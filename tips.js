'use strict';
// ======================= chapter tutorial and first-time tips (point 64) =======================
// Two kinds of tips, shown one at a time in a small card above the minimap (never while a modal is open):
//  - chapter tips: when a chapter starts, every mechanic that chapter brings in, step by step (Next / Got it)
//  - first-time tips: the first time a system actually matters (first breakdown, first fashion, first loan...)
// Seen ids live in localStorage (not the save), so a tip shows once per player, not once per game.
// Menu: "Tips: on/off" and "Chapter guide" (replays the current chapter's tips).
// The old one-off explainer toasts (heavy loads, road wear, bandits, train fuel) are left out while tips are on.

const TIPS_KEY = 'lh_tips';
const TIPS_ST = (() => { try { return Object.assign({ seen: {}, off: false }, JSON.parse(localStorage.getItem(TIPS_KEY)) || {}); } catch (e) { return { seen: {}, off: false }; } })();
const tipsSave = () => { try { localStorage.setItem(TIPS_KEY, JSON.stringify(TIPS_ST)); } catch (e) { /* private mode */ } };
const tipsOn = () => !TIPS_ST.off;

// ---- chapter tips: what each chapter introduces, in the order the player meets it
const CH_TIPS = {
  1: [
    ['Gather and produce', 'Gatherers (<b>Gather</b> in the dock) go on matching resource patches: farms on golden wheat fields, clay pits on river banks, lumber camps in forests. Workshops (<b>Produce</b>) turn raw goods into what towns want, like 2 wheat into bread.'],
    ['Roads and trucks', 'Press <kbd>Q</kbd> and drag to build roads. A <b>Truck Depot</b> sends trucks to every building on its road network: they pick up, deliver and find work on their own. Bridges span up to 5 water tiles.'],
    ['Towns', 'Click a town to see what it wants and how much it has in stock. Towns grow from steady deliveries and pay more for goods they’re short of. Flooding a town with one good lowers its price, so variety pays.'],
    ['Reputation', 'Starved towns, failed contracts and debt cost reputation (top bar). At zero you lose the company. Finishing goals and chapters wins it back.'],
    ['Goals', 'The card at the top lists this chapter’s goals; click it to fold it. There is no time limit, but finishing quickly earns the Early star.'],
    ['Research', 'Press <kbd>U</kbd> to spend money on research: faster trucks, new buildings and new kinds of transport. Each chapter opens a new column.'],
    ['Upgrades and money', 'Select a building to upgrade it; at level 3 it picks a specialisation. Everything costs upkeep every day. The ledger (<kbd>L</kbd>) shows income, upkeep and loans.'],
    ['Seasons', 'Every 4th season is winter: farms slow down, trucks drive slower and fish and milk spoil if they wait. Stock up before the snow.'],
  ],
  2: [
    ['A new region: Eastmoor', 'Each chapter opens a new region. Roads can’t cross the mountain ridge, so the east is cut off from the valley’s trucks.'],
    ['Railways', 'Research <b>Railways</b>, place a Train Station on each side of the ridge, then link them from the station’s panel. Rails tunnel straight through mountains. Trains forward whatever the far side asks for.'],
    ['One depot per network', 'Trucks only drive on their own depot’s roads. A region your roads don’t reach needs its own depot to carry goods between its station and its towns.'],
    ['Regional specialties', 'Each region has a specialty good (⭐ in town panels), such as Valley bread or Eastmoor tools. Made in its home region and sold in another region’s town, it pays 40% more.'],
  ],
  3: [
    ['River barges', 'The Lakelands sit behind a chain of lakes. Research <b>River Barges</b>, place River Docks on banks, and link them. Barges are slow and cheap to run, and carry big loads.'],
    ['Town streets', 'From now on, road tiles on or next to town land are town streets: trucks just passing through drive at 80% speed. Trucks delivering to that town aren’t slowed. A bypass round a town pays off.'],
    ['Road wear', 'Busy roads now wear out. Worn roads show potholes and slow trucks down. A <b>Road Crew</b> (Logistics) repairs every road around it.'],
    ['Older towns need you too', 'Towns outside the current chapter’s region slowly decline if they go without the goods they want for days. The warnings screen (K) warns you before a town shrinks.'],
    ['Junctions and the road goal', 'Road tiles with 3 or 4 road neighbours are junctions and slow trucks down. <b>Traffic Control</b> research adds roundabouts, lights and priority signs. Each chapter now has a bonus road goal for fast-moving traffic; the traffic view (<kbd>M</kbd>) shows where trucks get stuck.'],
  ],
  4: [
    ['Ferries', 'No bridge spans the strait. Research <b>Shipping</b>, build a Harbour on each shore and link them. Lighthouses near a harbour speed up its ferries.'],
    ['Chapter hardships', 'From now on each chapter comes with a hardship you pick on the chapter screen, such as a fuel shortage or busy roads. It lasts the whole chapter and shows on the goals card.'],
    ['Warehouses', 'Warehouses buffer surplus. In a warehouse’s panel set a good to <b>stockpile</b>, so you have reserves for winter or a busy town. With several lines, a warehouse can become a transfer hub.'],
    ['Heavy loads on bridges', 'Trucks carrying ore, coal, stone, iron or bricks crawl over long wooden bridges. Research <b>Stone Bridges</b>, or route heavy goods round.'],
    ['Spoiling goods', 'Fish and milk spoil if they wait too long, at producers, in warehouses or on trucks. Keep their trips short, or research Cold Storage or Salt Curing.'],
  ],
  5: [
    ['Cable cars', 'Frostholm sits on top of the cliffs. Research <b>Cable Cars</b> and place one station below and one on top, at most 16 tiles apart.'],
    ['Trains burn coal', 'From this chapter each train trip takes 1 coal, filled up at stations that have some. Have trucks bring coal to your stations, or trains crawl at less than half speed.'],
    ['Cold towns', 'Frostholm burns a lot of coal in winter, 2.5 times as much. Stockpile coal in a warehouse before the snow or the town suffers.'],
    ['Multi-stop lines', 'With <b>Multi-stop Lines</b> one train, barge, ferry, airship or plane can serve 3 or more stops. Add stops from either end of a line in its panel.'],
    ['Hazards', 'Each region has its own hazard: blizzards up here, floods in the Lakelands, and more to come. A hazard stops roads or lines for a while; relief contracts may follow.'],
  ],
  6: [
    ['Highways and four-lane roads', 'Research <b>Highways</b>, then <kbd>Shift</kbd>-drag in road mode to upgrade busy roads: oncoming trucks no longer slow each other down. Four-lane roads (<kbd>Ctrl</kbd>-drag) take twice the traffic.'],
    ['Conveyor belts', '<b>Conveyor Belts</b> join a producer to a workshop, warehouse, town or station up to 6 tiles away, with no trucks at all.'],
    ['Rockfalls', 'In the Quarry Hills rockfalls can block a road. Click the rockfall button in the top bar to clear them for a fee, or keep a second route.'],
  ],
  7: [
    ['Bandits', 'From now on bandits rob loaded trucks on remote roads far from any town. Build a <b>Watch Post</b> (Logistics) to guard the roads around it.'],
    ['Cold trucks', 'Research <b>Refrigerated Trucks</b> and refit a depot from its panel: fish and milk never spoil on the way.'],
    ['Wildfire and sickness', 'Wildfires on the heath stop buildings and spread to close neighbours. With Herbal Remedies researched, towns can fall sick and need remedies.'],
  ],
  8: [
    ['Airships', 'Only airships cross the gorge. Research <b>Airships</b>, place a mast on each side (at most 40 tiles apart) and link them.'],
    ['New villages', 'From now on villages can appear on the map. Deliver the goods a village site asks for to found it; it becomes a new town that grows like any other.'],
    ['Avalanches', 'The Silver Peaks are the coldest place in the realm. Avalanches stop mountain roads and cable cars for a while; keep coal stocked through the winter.'],
  ],
  9: [
    ['Planes', 'Research <b>Aviation</b> and build Airfields: planes are fast but cost more to run. Ferries reach the island too, slowly.'],
    ['Grand Exhibition', 'Kingsport is holding the Grand Exhibition. Deliver enough of many different goods to it for a big reward; its panel shows what’s still missing.'],
    ['Two ways in', 'Islands are easily cut off. Reaching a region by two kinds of transport keeps goods flowing when one line stops.'],
  ],
  10: [
    ['Pipelines', 'Research <b>Pipelines</b>: pumps joined by pipe carry milk, wine, water and cider non-stop, laid like rails.'],
    ['Waste', 'Big towns now make waste that has to be hauled away. A Recycling Plant (research Recycling) turns it into something useful.'],
    ['The final goal', 'Bring every town in the realm up to level 3 and grow Kingsport to level 4. Old regions count too, so keep them supplied.'],
  ],
};

// ---- first-time tips: shown the first time a system matters (point 64)
const anyTown = f => S.bld.some(b => b.kind === 'town' && !b.site && f(b));
const FIRST_TIPS = [
  { id: 'offer', t: 'Contracts', when: () => S.offers.length > 0, text: 'A town is offering a contract (top right). Accept it to deliver a set amount of one good before the deadline, for a bonus on top of the price. Failing an accepted contract costs reputation.' },
  { id: 'spoil', t: 'Goods spoiled', when: () => (S.stats.spoiled || 0) > 0, text: 'Some goods went off before they were delivered. Fish and milk spoil fastest: keep their trips short, put producers close to the towns, or research Cold Storage, Salt Curing or Refrigerated Trucks.' },
  { id: 'breakdown', t: 'Breakdowns', when: () => (S.stats.breakdowns || 0) > 0, text: 'A vehicle broke down. Vehicles older than 30 days break down now and then, more often as they age. Renew them from their depot’s or station’s panel.' },
  { id: 'debt', t: 'Loans', when: () => (S.debt || 0) > 0, text: 'You owe money. Interest is paid every day and gets dearer the more you borrow. Owing a lot with an empty bank makes your creditors nervous and costs reputation. Repay from the ledger (<kbd>L</kbd>).' },
  { id: 'broke', t: 'Out of money', when: () => S.money < 0 && !(S.debt > 0), text: 'Your bank is empty. Take a small loan in the ledger (<kbd>L</kbd>) to keep building, or cut costs: every building, truck and line has daily upkeep.' },
  { id: 'rival', t: 'A rival', when: () => typeof rivalDeps === 'function' && rivalDeps().length > 0, text: 'A rival hauler opened a depot next to one of your towns and now supplies part of what it needs. Out-deliver them there for a week and they leave.' },
  { id: 'hazard', t: 'Hazards', when: () => S.events.some(e => typeof HZ !== 'undefined' && HZ[e.type]), text: 'A regional hazard is under way. It stops roads, lines or buildings for a while. Warehouses with reserves and a second route help you ride it out.' },
  { id: 'relief', t: 'Relief convoys', when: () => S.offers.concat(S.contracts).some(c => c.relief), text: 'A hazard hit a town and it asks for a relief convoy (🚑). It pays well above the goods’ value.' },
  { id: 'winter', t: 'Winter is coming', when: () => !isWinter() && Math.floor(S.t / DAY / SEASON_DAYS) % 4 === 2 && !S.winter, text: 'Next season is winter. Farms, vineyards and sheep slow to half speed, trucks crawl, and cold towns burn more coal. Stockpile food and coal in warehouses now.' },
  { id: 'fashion', t: 'Changing tastes', when: () => typeof fashionOf === 'function' && anyTown(b => fashionOf(b)), text: 'A big town has a new fashion (👒): one extra good it wants this season. It pays 30% more and makes the town grow faster, but it changes every season.' },
  { id: 'sat', t: 'Too much of one good', when: () => anyTown(b => b.sat && Object.values(b.sat).some(v => v > .3)), text: 'A town has had so much of one good that its price is dropping. Bring it a wider mix of goods; prices recover over time.' },
  { id: 'lvl3', t: 'Specialisation', when: () => S.bld.some(b => b.kind !== 'town' && b.lvl >= 2 && KINDS[b.kind] && (KINDS[b.kind].out || KINDS[b.kind].inp)), text: 'Buildings at level 3 pick a specialisation: big (more stock), fast or efficient (fewer inputs). The panel shows its rates per second, so you can work out how many farms feed one bakery.' },
  { id: 'heavy', t: 'Heavy loads', when: () => !!S.heavyNote, text: 'Trucks carrying ore, coal, stone, iron or bricks just crawled over a long wooden bridge (brown). Research <b>Stone Bridges</b> to fix it, or go round.' },
  { id: 'wear', t: 'Worn roads', when: () => !!S.wearNote, text: 'Your busiest roads are wearing out and slowing trucks down. Build a <b>Road Crew</b> (Logistics): it repairs every road within 10 tiles.' },
  { id: 'bandits', t: 'Bandits struck', when: () => !!S.banditNote, text: 'Bandits robbed a truck far from any town and took half its load. A <b>Watch Post</b> (Logistics) guards the roads around it.' },
  { id: 'fuel', t: 'Trains need coal', when: () => !!S.fuelNote && S.links.some(L => L.type === 'rail'), text: 'Every train trip now takes 1 coal; trains fill up at stations that have some. Have trucks bring coal to your stations, or trains crawl at less than half speed.' },
  { id: 'neglect', t: 'A town is declining', when: () => anyTown(b => (b.neg || 0) > 0), text: 'A town outside this chapter’s region is going without the goods it wants. If it keeps going short it loses a level and costs reputation. Check the problems list.' },
  { id: 'fleet', t: 'The fleet panel', when: () => S.bld.filter(b => b.kind === 'depot').length >= 3, text: 'With several depots, press <kbd>F</kbd> to see the whole fleet: which depots are idle and which are overloaded. A depot’s panel can limit it to chosen buildings.' },
  { id: 'hub', t: 'Transfer hubs', when: () => S.links.length >= 2 && S.bld.some(b => b.kind === 'warehouse'), text: 'A warehouse near your stations can become a <b>transfer hub</b> (warehouse panel): it stocks what the lines leaving its roads ask for, and stations take from it first.' },
  { id: 'belt', t: 'Conveyor belts', when: () => !!S.research.conveyors, text: 'Belts are ready: select a producer and join it to a neighbour up to 6 tiles away. Goods flow with no trucks, no traffic and no spoiling on the way.' },
  { id: 'multi', t: 'Multi-stop lines', when: () => !!S.research.multistop, text: 'Lines can now have 3 or more stops: open a station at either end of a line and use “Add a stop after this one”. Ferry, plane and airship lines with 3+ stops can loop.' },
  { id: 'lighthouse', t: 'Lighthouses', when: () => S.links.some(L => L.type === 'sea'), text: 'Ferries sail faster from harbours with a <b>Lighthouse</b> nearby (Logistics), and keep going in storms.' },
  { id: 'spec', t: 'Regional specialties', when: () => typeof specActive === 'function' && Object.keys(specActive()).length > 0 && S.bld.some(b => b.kind === 'town' && townOpen(b) && TOWNS[b.town].reg !== 1), text: 'You make a regional specialty (⭐). Sold in a town of another region it pays 40% more.' },
  { id: 'exh', t: 'Grand Exhibition', when: () => typeof exhOpen === 'function' && exhOpen() && !S.exhDone, text: 'Kingsport’s Grand Exhibition is open: deliver several of each of many different goods there for a big reward. Its town panel tracks what’s missing.' },
  { id: 'sick', t: 'A sick town', when: () => anyTown(b => b.sick > 0), text: 'A town has fallen sick and needs remedies. An Apothecary makes them from herbs and honey. If none arrive within 5 days, you lose reputation.' },
  { id: 'village', t: 'A village site', when: () => S.bld.some(b => b.site && TOWNS[b.town].village), text: 'A village site appeared. Deliver the goods it asks for to found a new town.' },
  { id: 'townsite', t: 'A town site', when: () => S.bld.some(b => b.site && !TOWNS[b.town].village && townOpen(b)), text: 'Only your first town stands at the start. Every other town is a site with a tent: deliver the planks, bricks and other goods it asks for and the settlers found the town. They pay for the goods. The camp gives no workers yet, so buildings that no town reaches work at half speed until it is founded.' },
  { id: 'night', t: 'Night', when: () => S.chapter >= 5 && typeof isNight === 'function' && isNight(), text: 'Trucks drive slower at night. Deliver lanterns to the town next to a depot and that depot’s trucks keep full speed through the night.' },
];

// ---- queue and card
const TIPQ = [];
let tipCur = null, tipAcc = 0, tipChap = 0;
function tipsQueueChapter(force) {
  if (!S) return;
  const ch = isFree() ? 1 : S.chapter, L = CH_TIPS[ch] || [];
  L.forEach(([t, text], i) => {
    const id = `ch${ch}.${i}`;
    if (!force && TIPS_ST.seen[id]) return;
    if (TIPQ.some(q => q.id === id) || (tipCur && tipCur.id === id)) return;
    TIPQ.push({ id, t, text, ch, i, n: L.length });
  });
}
function tipsShow() {
  const el = $('tipcard');
  if (!el) return;
  if (!tipCur) { el.classList.add('hidden'); el._h = ''; return; }
  const q = tipCur, chap = q.ch != null;
  const left = TIPQ.filter(x => x.ch === q.ch && chap).length;
  const kick = chap ? (isFree() ? 'Getting started' : `Chapter ${q.ch} · what’s new`) : 'Tip';
  const wk = typeof tipWiki === 'function' ? tipWiki(q.id) : null;
  const nv = typeof narrTip === 'function' ? narrTip(q) : null; // point 139: Old Bess speaks the tips (story.js)
  const dots = chap ? `<div class="tdots">${Array.from({ length: q.n }, (_, k) => `<i class="${k < q.i ? 'd' : k === q.i ? 'on' : ''}"></i>`).join('')}<span>${q.i + 1} / ${q.n}</span></div>` : '';
  const links = (wk ? `<button class="tlk" data-wiki="${wk}">Read more</button>` : '') + (chap && left ? '<button class="tlk" data-tip="skip">Skip all</button>' : '');
  const h = `<div class="th"><span class="ti${nv ? ' tface' : ''}">${nv ? nv.face : '💡'}</span><div class="thx"><div class="tk">${nv ? nv.who + ' · ' : ''}${kick}</div><div class="tt">${q.t}</div></div><button class="tx0" data-tip="off" title="Turn tips off (Menu → Tips)" aria-label="Turn tips off">×</button></div>`
    + (nv && nv.line ? `<div class="tv">“${nv.line}”</div>` : '') + `<div class="tx">${q.text}</div>${dots}<div class="tb"><div class="tls">${links}</div><button class="btn" data-tip="next">${chap && left ? 'Next' : 'Got it'}</button></div>`;
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
  // sit just above the minimap
  const mini = $('mini'), mr = mini ? mini.getBoundingClientRect() : null;
  el.style.bottom = mr && mr.height ? Math.round(innerHeight - mr.top + 10) + 'px' : '';
  el.classList.remove('hidden');
}
function tipDone(all) {
  if (tipCur) { TIPS_ST.seen[tipCur.id] = 1; if (all && tipCur.ch != null) { const c = tipCur.ch; for (let i = TIPQ.length - 1; i >= 0; i--) if (TIPQ[i].ch === c) { TIPS_ST.seen[TIPQ[i].id] = 1; TIPQ.splice(i, 1); } } }
  tipsSave(); tipCur = null; tipsNext();
}
const modalOpen = () => !$('modal').classList.contains('hidden');
function tipsNext() {
  if (tipCur || !tipsOn() || modalOpen()) { tipsShow(); return; }
  tipCur = TIPQ.shift() || null;
  tipsShow();
}
// called from the main loop every frame (cheap: checks once a second)
function tipsTick(rdt) {
  if (!S || S.over) return;
  tipAcc -= rdt; if (tipAcc > 0) return; tipAcc = 1;
  contractsLayout();
  if (!tipsOn()) { if (tipCur) { TIPQ.unshift(tipCur); tipCur = null; } tipsShow(); return; }
  const ch = isFree() ? 1 : S.chapter;
  if (ch !== tipChap) { tipChap = ch; tipsQueueChapter(false); }
  // first-time tips wait until this chapter's own tips are through
  if (!TIPQ.some(q => q.ch != null) && !(tipCur && tipCur.ch != null))
    for (const T of FIRST_TIPS) {
      const id = 'f.' + T.id;
      if (TIPS_ST.seen[id] || TIPQ.some(q => q.id === id) || (tipCur && tipCur.id === id)) continue;
      let ok = false; try { ok = !!T.when(); } catch (e) { ok = false; }
      if (ok) { TIPQ.push({ id, t: T.t, text: T.text }); break; }
    }
  if (modalOpen()) { $('tipcard').classList.add('hidden'); $('tipcard')._h = ''; return; }
  if (!tipCur) tipsNext(); else tipsShow();
}
function tipsMenuLabel() { const b = $('mTips'); if (b) b.textContent = `Tips: ${tipsOn() ? 'on' : 'off'}`; }
// point 92: the contracts list sits top right; the building panel below it moves down by its height
function contractsLayout() {
  const c = $('contracts'), h = c && !c.classList.contains('hidden') ? c.getBoundingClientRect().height : 0;
  document.body.style.setProperty('--conH', h ? Math.round(h + 10) + 'px' : '0px');
}
function initTips() {
  if ($('contracts') && typeof ResizeObserver === 'function') new ResizeObserver(contractsLayout).observe($('contracts'));
  if (!$('tipcard')) { const d = document.createElement('div'); d.id = 'tipcard'; d.className = 'panel hidden'; document.body.appendChild(d); }
  $('tipcard').addEventListener('click', e => {
    const a = e.target.closest('[data-tip]'); if (!a) return;
    if (a.dataset.tip === 'next') tipDone(false);
    else if (a.dataset.tip === 'skip') tipDone(true);
    else if (a.dataset.tip === 'off') { TIPS_ST.off = true; tipsSave(); tipsMenuLabel(); if (tipCur) { TIPQ.unshift(tipCur); tipCur = null; } tipsShow(); HOOK.toast('Tips off. Turn them back on from the menu.'); }
    if (HOOK.sound) HOOK.sound('click');
  });
  const menu = $('menu');
  if (menu && !$('mTips')) {
    const help = $('mHelp');
    const g = document.createElement('button'); g.id = 'mGuide'; g.textContent = 'Chapter guide';
    const b = document.createElement('button'); b.id = 'mTips';
    help.after(g); g.after(b); tipsMenuLabel();
    g.addEventListener('click', () => { menu.classList.add('hidden'); TIPS_ST.off = false; tipsSave(); tipsMenuLabel(); if (tipCur) { TIPQ.unshift(tipCur); tipCur = null; } for (let i = TIPQ.length - 1; i >= 0; i--) if (TIPQ[i].ch != null) TIPQ.splice(i, 1); tipsQueueChapter(true); tipAcc = 0; tipsNext(); });
    b.addEventListener('click', () => { TIPS_ST.off = !TIPS_ST.off; tipsSave(); tipsMenuLabel(); tipAcc = 0; });
  }
}
