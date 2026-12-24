'use strict';
// ======================= 68. in-game wiki (key H) =======================
// Replaces the old How to play screen: a search box and one article per mechanic, plus generated pages
// for every good, building, research topic, town and chapter. Articles are functions that read the game's
// own constants when they are shown, so the numbers follow balance changes without editing this file.
// Links: <a data-wiki="id">, anywhere in the page (tip cards too). openWiki(id) opens the wiki at an article.
// Tips (tips.js) link to their article through TIP_WIKI below.

const WIKI = [], WBYID = {};
const WCATS = ['Basics', 'Transport', 'Roads and traffic', 'Production', 'Towns', 'Money', 'World', 'Chapters', 'Goods', 'Buildings', 'Research', 'Places'];
// id, title, category, body (function → html), extra search words
function wadd(id, t, cat, body, kw) { const a = { id, t, cat, body, kw: kw || '' }; WIKI.push(a); WBYID[id] = a; return a; }

// ---- link and number helpers
const wl = (id, txt) => `<a class="wl" data-wiki="${id}">${txt}</a>`;
const wgd = g => `<i class="gd" data-g="${g}" style="--c:${GOODS[g].c}"></i>`;
const wgl = g => GOODS[g] ? wl('g.' + g, wgd(g) + GOODS[g].name) : g;
const wbl = k => KINDS[k] ? wl('b.' + k, KINDS[k].name) : k;
const wrl = id => RBYID[id] ? wl('r.' + id, RBYID[id].name) : id;
const wtl = id => { const T = TOWNS.find(t => t.id === id); return T ? wl('t.' + id, T.name) : id; };
const wcl = n => wl('ch.' + n, `chapter ${n}`);
const wpc = x => Math.round(x * 100) + '%';
const wpcUp = x => '+' + Math.round((x - 1) * 100) + '%';
const wreg = r => REGIONS[r] ? REGIONS[r].name : 'region ' + r;
const wrch = id => RBYID[id] ? `${wrl(id)} (${wcl(RBYID[id].ch)}, ${fmt(RBYID[id].cost)})` : '';
const wtable = (head, rows) => `<table class="wt"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const wP = (...a) => a.map(x => `<p>${x}</p>`).join('');
const wUL = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
const wsee = (...ids) => `<p class="wsee">See also: ${ids.filter(i => WBYID[i]).map(i => wl(i, WBYID[i].t)).join(' · ')}</p>`;
const wlive = (f, d) => { try { return f(); } catch (e) { return d; } };
const LINK_INFO = {
  rail: { stop: 'station', veh: 'Train', name: 'Railways', speed: 3, res: 'rail' },
  river: { stop: 'dock', veh: 'Barge', name: 'River barges', speed: 1.1, res: 'barges' },
  sea: { stop: 'harbour', veh: 'Ferry', name: 'Ferries', speed: 1.4, res: 'shipping' },
  cable: { stop: 'cablecar', veh: 'Gondola', name: 'Cable cars', speed: 2.5, res: 'cable' },
  airship: { stop: 'mast', veh: 'Airship', name: 'Airships', speed: 3, res: 'airships' },
  air: { stop: 'airport', veh: 'Plane', name: 'Planes', speed: 5, res: 'aviation' },
};
const TRUCK_SPEED_TILES = 1.8; // tiles a second for a truck on an unpaved road (truckSpeed in sim.js), to compare line speeds

// ======================= hand-written articles =======================
// ---------------- Basics
wadd('start', 'How to play', 'Basics', () => `${wP('You run a young haulage company across a realm of ten regions. Towns need goods; you build the farms, workshops, roads and lines that bring them. The campaign has ten chapters, each opening a new region with its own goals. There is no time limit.')}
<div class="steps">
 <div class="step"><b class="n">1</b><div><b>Gather and produce.</b> Place ${wl('gather', 'gatherers')} on resource patches; ${wl('workshops', 'workshops')} turn raw goods into what towns want.</div></div>
 <div class="step"><b class="n">2</b><div><b>Haul.</b> A ${wbl('depot')} plus ${wl('roads', 'roads')}: its trucks find work on their own. Later come ${wl('lines', 'lines')}: trains, barges, ferries, cable cars, airships and planes.</div></div>
 <div class="step"><b class="n">3</b><div><b>Keep your ${wl('reputation', 'reputation')}.</b> Starved towns, failed contracts and debt cost reputation. At zero you lose the company.</div></div>
 <div class="step"><b class="n">4</b><div><b>Mind the ${wl('seasons', 'seasons')}.</b> Every 4th season is winter: farms slow down, trucks crawl, fish and milk spoil if they wait.</div></div>
</div>
${wP(`New here? Read ${wl('controls', 'Controls')}, then ${wl('ch.1', 'Chapter 1')}. The ${wl('tips', 'chapter guide')} walks you through every new mechanic as it arrives.`)}`, 'tutorial help basics overview welcome');

wadd('controls', 'Controls and keys', 'Basics', () => wtable(['Key', 'Does'], [
  ['Drag / WASD / arrows', 'Pan the map'], ['Wheel, + and −', 'Zoom'], ['Q', `Road mode (${wl('roads', 'roads')})`], ['Shift / Ctrl / Ctrl+Shift-drag', `${wl('lanes', 'Highway, four-lane road, fast lane')} in road mode`], ['Alt-drag', wl('oneway', 'One-way road')],
  ['1 / 2 / 3', 'Gather, Produce and Logistics menus'], ['R / Shift+R', 'Rotate the building you place'], ['C', 'Copy the building under the cursor'], ['X', 'Remove tool'],
  ['U', wl('research', 'Research')], ['L', wl('ledger', 'Ledger and statistics, Ledger tab')], ['T', wl('ledger', 'Ledger and statistics, last statistics tab')], ['E', 'Event log'], ['K', wl('warnings', 'Warnings screen')], ['O', 'Supply view'], ['M', 'Map views (traffic, pollution, regions…)'], ['F', wl('fleet', 'Fleet panel')], ['G', wl('routes', 'Truck routes')], ['P', 'Photo mode'],
  ['H', 'This wiki'], ['Space', 'Pause'], ['Esc / right-click', 'Cancel, close (Esc with nothing open: menu)'],
]), 'keys hotkeys shortcuts keyboard mouse');

wadd('reputation', 'Reputation', 'Basics', () => `${wP('Reputation (top bar) is how much the realm trusts your company. At zero the company folds and you retry the chapter from its start.')}
${wtable(['What happens', 'Reputation'], [
  ['A contract fulfilled', '+5'], [wl('relief', 'Relief convoy') + ' delivered', '+' + RELIEF_REP], ['All towns well supplied (daily)', '+1'], ['Two or more happy towns (daily)', '+1'], ['A chapter finished', '+15'], ['A landmark opens', `+${LM_REP} (second landmark +${LM2_REP})`], [wl('exhibition', 'Grand Exhibition'), '+' + EXH_REP],
  ['Towns ran short (daily)', `up to −${wlive(() => curDiff().penCap, 3)} (grows in later chapters)`], ['A contract failed', '−7'], ['Relief came too late', '−' + RELIEF_FAIL], ['In debt with an empty bank (daily)', '−4'], ['A cold town ran out of coal in winter', '−8'],
])}${wsee('contracts', 'chapters', 'loans')}`, 'rep trust lose game over');

wadd('chapters', 'Chapters, goals and stars', 'Basics', () => `${wP('The campaign has ' + CHAPTERS.length + ' chapters. Each opens a new region, a new column of research and a list of goals (the card at the top). Finish every goal to move on: you get a bonus and +15 reputation. There is no time limit; each chapter has a par time in days, and finishing well within it earns the Early star.', 'Each finished chapter earns up to three stars:')}
${wUL(STAR_NAMES.map(s => s.replace(/^(\w+):/, '<b>$1</b>:')))}
${wP('From chapter 3 each chapter also has a bonus ' + wl('roadscore', 'road goal') + '. From chapter 4 you pick a ' + wl('hardships', 'hardship') + ' on the chapter screen.')}
${wtable(['Chapter', 'Region', 'Par days'], CHAPTERS.map((C, i) => [wl('ch.' + (i + 1), (i + 1) + ' · ' + C.name), wreg(C.reg), C.days]))}${wsee('difficulty', 'freeplay')}`, 'goals deadline stars campaign');

wadd('difficulty', 'Difficulty', 'Basics', () => `${wP('Later chapters get harder on their own. Each chapter has a difficulty table:')}
${wtable(['Chapter', 'Towns eat', 'Upkeep', 'Events', 'Max daily rep. loss', 'Winter coal', 'Count goals'], CHAPTERS.map((C, i) => [i + 1, '×' + C.diff.cons.toFixed(2), '×' + C.diff.upkeep.toFixed(2), '×' + C.diff.events.toFixed(2), C.diff.penCap, '×' + C.diff.coal.toFixed(2), '×' + C.diff.goals.toFixed(2)]))}
${wP(`Finishing a chapter at least the “early” number of days inside its par time earns the Early star. Free play uses the chapter 5 table. On top of this, ${wl('hardships', 'hardships')}, ${wl('decline', 'declining towns')}, ${wl('wear', 'road wear')} and ${wl('bandits', 'bandits')} arrive in later chapters.`)}`, 'hard harder scaling');

wadd('research', 'Research', 'Basics', () => `${wP('Press <kbd>U</kbd> to open the research tree. Each topic costs money once and works for the rest of the game. Every chapter opens a new column; a few topics need another one first, and some need a town to reach a level.')}
${CHAPTERS.map((C, i) => { const L = RESEARCH.filter(r => r.ch === i + 1); return L.length ? `<h4>${wcl(i + 1)} · ${C.name}</h4>${wUL(L.map(r => `${wrl(r.id)}: ${fmt(r.cost)}${r.needs ? ' · needs ' + wrl(r.needs) : ''}`))}` : ''; }).join('')}
<p><button class="btn ghost" data-wact="research">Open the research tree</button></p>`, 'tech tree unlock');

wadd('removing', 'Removing and refunds', 'Basics', () => wP(`The Remove tool (<kbd>X</kbd>) takes away roads, buildings and belts: click one, or drag a box to clear a whole area (hold <kbd>Shift</kbd> to take only the roads in it; towns stay); buildings and lines can also be removed from their panel. You get back ${wpc(REFUND)} of what you actually paid: a building’s price plus its upgrades and refits, a road tile with its highway, four-lane and fast-lane upgrades, a belt, a line with all its legs (and its loop), a roundabout, traffic lights or a priority sign. Things that came free (town streets, entrance stubs) give nothing back. Goods stored in a removed warehouse or harbour are lost, so empty it first.`), 'remove demolish refund bulldoze sell money back');
wadd('upgrades', 'Upgrades and levels', 'Basics', () => `${wP('Select a building and upgrade it, up to level 3 (depots, warehouses and train stations go further). Level 2 costs 1.2× the building’s price, level 3 costs 2.5×.')}
${wtable(['', 'Level 1', 'Level 2', 'Level 3'], [
  ['Production speed', ...LV.speed.map(v => '×' + v)], ['Stock a producer holds', ...LV.cap], ['Trucks per depot', ...LV.trucks.slice(0, 3)], ['Warehouse room', ...LV.wcap.slice(0, 3)], ['Line capacity (lowest stop)', ...LV.vcap.slice(0, 3).map(v => '×' + v)],
])}${wP(`Some buildings go further. ${wbl('depot')}s reach level 5 (${LV.trucks.slice(3).join(' / ')} trucks, +${DEP_LV.capAdd[3]} / +${DEP_LV.capAdd[4]} load per truck, quicker loading, faster trucks), ${wbl('warehouse')}s level 4 (room ${LV.wcap[3]}), and ${wbl('station')}s level 5: trains carry ×${LV.vcap[3]} / ×${LV.vcap[4]} once every stop is level 4 / 5, run ${wpcUp(STA_LV.speed[3])} / ${wpcUp(STA_LV.speed[4])} faster, and load ${Math.round((1 - STA_LV.load[3]) * 100)}% / ${Math.round((1 - STA_LV.load[4]) * 100)}% quicker at a level 4 / 5 station. Level 4 costs ${4}× the price, level 5 ${6}×.`)}${wP(`At level 3 producers pick a ${wl('specialisation', 'specialisation')}. ${wbl('dock')}s and ${wbl('harbour')}s need ${wgl('rope')} to upgrade (${ROPE_UP.join(' / ')}).`)}`, 'level upgrade cost');

wadd('specialisation', 'Specialisation', 'Production', () => `${wP('A gatherer or workshop that reaches level 3 picks one specialisation:')}
${wtable(['Kind', 'Choice', 'Effect'], [...Object.values(SPECS.gather).map(s => ['Gatherer', s.name, s.desc]), ...Object.values(SPECS.make).map(s => ['Workshop', s.name, s.desc])])}
${wP(`Fine goods keep their bonus through the workshops that use them. A workshop right next to its supplier works ${wpcUp(ADJ)} faster, and so does the supplier (${wl('workshops', 'adjacency')}).`)}`, 'big fine fast efficient level 3');

wadd('seasons', 'Seasons and winter', 'World', () => `${wP(`A day lasts ${DAY} seconds and a season ${SEASON_DAYS} days: ${SEASONS.join(', ')}. In winter:`)}
${wUL([`Seasonal gatherers (${Object.keys(KINDS).filter(k => KINDS[k].seasonal).map(wbl).join(', ')}) work at half speed; the ${wbl('dairy')} stops. ${wrl('greenhouse')} fixes farms, vineyards and sheep.`, `${wbl('orchard')}s only pick in summer and autumn.`, `Trucks drive slower until ${wrl('plough')}.`, `${wl('coldtowns', 'Cold towns')} burn 2.5× as much coal.`, `${wl('spoiling', 'Fish and milk')} spoil if they wait.`])}
${wsee('daynight', 'hazards', 'coldtowns')}`, 'winter snow spring summer autumn season');

wadd('daynight', 'Day and night', 'World', () => wP(`Every day ends with a few hours of night. At night trucks drive at ${wpc(NIGHT_SLOW)} speed unless the town next to their depot got ${wgl('lanterns')} that day: then that depot’s trucks keep full speed. Towns of level 3+ also buy a couple of lanterns a day for their street lamps once ${wrl('lamps')} is researched.`), 'night lanterns dark lamps');

wadd('warnings', 'Warnings screen', 'Basics', () => `${wP('The warning button in the top bar (<kbd>K</kbd>) counts what needs you and pulses red while anything is urgent. It opens a full screen with every warning in your company, from towns that ran out of goods to broken-down trucks, blocked roads and full warehouses.')}
${wUL(['<b>Priority</b>: Emergency, Urgent, Needs attention or Minor.', '<b>Type</b>: towns, not connected, trucks and depots, breakdowns, missing inputs, roads and traffic, hazards, spoiling, storage full.', '<b>Region</b>: only the warnings in one region, with the count for each.', '<b>Search</b> for a building, town or word, and <b>group</b> the list by priority, region or type.', 'Click a warning to close the screen and jump to the place. Your filters stay set the next time you open it.'])}`, 'problems warnings alerts issues filter region urgent emergency');
wadd('lowfx', 'Low performance mode', 'Basics', () => wP('If the game stutters, open Menu → Settings → <b>Low performance mode</b>. It draws at one pixel per screen pixel (no extra-sharp drawing on high-resolution screens), keeps the ground, roads, trees and buildings as one picture that is only redrawn when something there changes (at least once a second, so building animations and status looks update about once a second), draws trucks as plain shapes, and leaves out decoration: water glints, shore foam, cloud shadows, mist, the morning and evening glow, butterflies, gardens, building shadows, falling snow, leaves and rain, dust and smoke.', 'Nothing about the game itself changes: towns, trucks and goods run exactly the same. The choice is kept on this computer. Press <kbd>F3</kbd> to see the frame rate.'), 'low performance mode fps lag slow stutter laptop graphics settings frame rate');
wadd('compact', 'Compact UI mode', 'Basics', () => wP('Open Menu → Settings → <b>Compact UI</b> to make the panels, buttons and text smaller, so more of the map shows. The top bar, goals card, building dock, building cards, inspector, contracts, minimap, toasts and tip cards all shrink; the map and the game itself stay the same.', 'Click it again to go back to the normal size. The choice is kept on this computer.'), 'compact ui mode small smaller interface panels screen space laptop size settings');
wadd('tips', 'Tips and the chapter guide', 'Basics', () => `${wP('When a chapter starts, a short guide explains every mechanic it brings in, one card at a time above the minimap. First-time tips appear the first time a system matters: the first breakdown, the first loan, the first bandits. Tips with a “Read more” button open the matching wiki page.', 'Menu → <b>Chapter guide</b> replays the current chapter’s tips; <b>Tips: on/off</b> turns them off. Each chapter page in this wiki lists its guide too.')}
<p><button class="btn ghost" data-wact="guide">Replay this chapter’s guide</button></p>`, 'tutorial chapter guide hints first time');

// ---------------- Transport
wadd('trucks', 'Trucks and depots', 'Transport', () => `${wP(`A ${wbl('depot')} (${fmt(KINDS.depot.cost)}) is home to ${LV.trucks.join(' / ')} trucks at level 1 / 2 / 3. They serve every building on the same road network: they pick up what producers made and bring it where it’s wanted, on their own. Trucks carry 4 goods, 6 with ${wrl('trucks2')} and 8 with ${wrl('trucks3')}; ${wrl('paving')} makes them 40% faster. Each truck costs $${UPKEEP.truck} a day.`)}
<h4>The depot panel</h4>${wUL(['Switch single goods off, so its trucks leave them alone.', 'Mark one good as <b>express</b>: its trucks take those jobs first, and a fast lane speeds them up (' + wl('lanes', 'lanes') + ').', `Refit to cold trucks (${wrl('reefer')}, ${fmt(REEFER_COST)}): fish and milk never spoil on the way.`, 'Choose the buildings it serves (' + wl('fleet', 'service areas') + ').', 'Renew old trucks (' + wl('breakdowns', 'breakdowns') + ').'])}
${wP('Trucks only drive their own depot’s roads: a region your roads don’t reach needs its own depot.')}${wsee('roads', 'congestion', 'fleet', 'lines')}`, 'truck depot lorry vehicle haul');

wadd('lines', 'Lines: trains, barges, ferries and more', 'Transport', () => `${wP('Lines join stops that roads can’t: build a stop on each side, select one and link it to the other. A line forwards whatever the far side asks for. Trucks bring goods to the stop and take them away at the other end.')}
${wtable(['Line', 'Stop', 'Research', 'Load', 'Speed', 'Range and cost', 'Upkeep'], Object.entries(LINK_INFO).map(([t, I]) => [wl('l.' + t, I.name), wbl(I.stop), wrch(I.res), LINK_CAP[t], '×' + (I.speed / TRUCK_SPEED_TILES).toFixed(1) + ' a truck', {
  rail: 'Any length; tunnels mountains. $22/tile, $55 mountain, $60 water', river: 'Along rivers and lakes. $200 + $4/tile', sea: 'Across the sea. $300 + $5/tile', cable: 'Straight, up to 16 tiles, climbs cliffs. $200 + $30/tile', airship: `Straight, up to ${AIRSHIP_RANGE} tiles. $300 + $8/tile`, air: 'Anywhere. $400 + $10/tile',
}[t], '$' + UPKEEP[t] + '/day'])) }
${wP(`Load grows with the lowest stop’s level (×${LV.vcap.slice(0, 3).join(' / ×')}; train stations go on to level 5: ×${LV.vcap[3]} / ×${LV.vcap[4]}, and trains run faster, see ${wl('upgrades', 'upgrades')}). ${wrl('express')} makes trains 50% faster with 50% more room, ${wrl('steelrails')} another ${wpcUp(STEEL_SPEED)}, ${wrl('bigships')} ferries 60% faster, ${wrl('jets')} doubles plane loads. Lines can have more stops (${wl('multistop', 'multi-stop lines')}).`)}${wsee('multistop', 'fuel', 'hubs', 'pipelines', 'belts')}`, 'link route station rail train barge ferry cable car airship plane');

for (const [t, I] of Object.entries(LINK_INFO)) {
  wadd('l.' + t, I.name, 'Transport', () => {
    const extra = {
      rail: `Rails tunnel straight through mountains but can’t climb cliffs or cross open sea. From ${wcl(5)} trains ${wl('fuel', 'burn coal')}. ${wrl('express')} makes them 50% faster and bigger.`,
      river: `Docks go on a river or lake bank. Barges are slow and cheap to run, carry big loads and pass under road bridges. Leaving with ${wgl('tar')} they sail ${wpcUp(TAR_SPEED)} faster.`,
      sea: `Harbours go on the shore. A ${wbl('lighthouse')} within ${LH_R} tiles makes ferries up to ${wpc(LH_SPEED)} faster and lets them leave in storms. ${wrl('bigships')} adds 60% speed; ${wgl('tar')} adds ${wpcUp(TAR_SPEED)}. A harbour near Kingsport is the ${wl('market', 'export market')}.`,
      cable: 'Gondolas climb the cliffs to the uplands in a straight line, up to 16 tiles.',
      airship: `Airships float over cliffs, gorges and sea, up to ${AIRSHIP_RANGE} tiles, from small cheap masts.`,
      air: `Airfields (3×3) link anywhere; planes are fastest and cost the most to run. ${wrl('jets')} doubles their load.`,
    }[t];
    return `${wP(`${I.veh}s run between ${wbl(I.stop)}s (${fmt(KINDS[I.stop].cost)} each, research ${wrch(I.res)}). A ${I.veh.toLowerCase()} carries ${LINK_CAP[t]} at level 1 and costs $${UPKEEP[t]} a day. Renewing an old one costs ${fmt(RENEW_LINK[t])}.`, extra)}${MULTI_TYPES.includes(t) ? wP(`With ${wrl('multistop')} it can serve 3 or more stops${LOOP_TYPES.includes(t) ? ', and with 3+ stops it can loop' : ''}.`) : ''}${wsee('lines', 'multistop', 'hubs')}`;
  }, I.veh + ' ' + I.stop);
}

wadd('multistop', 'Multi-stop and loop lines', 'Transport', () => wP(`With ${wrch('multistop')} one vehicle can serve 3 or more stops: open the stop at either end of a line and use “Add a stop after this one”. At each stop it drops what is addressed there and loads what stops further along need. Ferry, plane and airship lines with 3+ stops can close into a loop, so the vehicle goes round instead of back and forth. Pipelines can join more than two pumps too.`) + wsee('lines', 'pipelines'), 'stops loop route');

wadd('fuel', 'Train fuel', 'Transport', () => wP(`From ${wcl(5)} (and in free play) each train trip burns 1 ${wgl('coal')}. A train carries a tender for ${TANK} trips and fills it at any stop that has coal; a station holds up to ${FUEL_CAP} coal and asks trucks for it. A train with an empty tender burns wood and crawls at ${wpc(NOFUEL_SPEED)} speed until it finds coal. The ${wl('hardships', 'Fuel shortage')} hardship makes trains burn half again as much.`) + wsee('l.rail'), 'coal train fuel tender');

wadd('breakdowns', 'Breakdowns and renewing', 'Transport', () => wP(`Vehicles older than ${AGE_OLD} days break down now and then, more often as they age, and stand still for a few hours. Each truck has a health figure: it falls from 100% when new to 50% when breakdowns start, then to 0%. The Fleet panel (key F) shows each depot’s average health with a 🔧 Repair button, and the depot panel has the same button. Repairing pays only for the wear: a worn-out truck costs ${fmt(RENEW_TRUCK)}, a half-worn one half that. Line vehicles are renewed from their station’s panel: a line vehicle ${Object.entries(RENEW_LINK).filter(([, v]) => v).map(([t, v]) => LINK_INFO[t].veh.toLowerCase() + ' ' + fmt(v)).join(', ')}. The Worn fleet ${wl('hardships', 'hardship')} makes breakdowns start 10 days sooner. A breakdown is an urgent warning: a toast tells you, the problems list shows 🔧 on the depot or station, and old trucks get their own line there before they start breaking down. ${wrl('servicing')} ends all of this: every vehicle stays at full health and never breaks down.`), 'broken age old renew health repair fleet servicing');

wadd('belts', 'Conveyor belts', 'Transport', () => wP(`With ${wrch('conveyors')} select a producer or warehouse and join it to a workshop, warehouse, town or line stop up to ${BELT_MAX} tiles away (straight or one bend, on free ground). Goods move with no trucks, no traffic and no spoiling. A belt keeps up with its source: ${LV.speed.map(s => Math.round(DAY / BELT_TIME * s)).join(' / ')} goods a day from a level 1 / 2 / 3 building. Cost ${fmt(BELT_COST)} + ${fmt(BELT_TILE)} a tile, $${UPKEEP.belt} a day.`), 'conveyor belt');

wadd('pipelines', 'Pipelines', 'Transport', () => wP(`With ${wrch('pipelines')} join two ${wbl('pump')}s with a pipe, laid like rails but underground (it blocks nothing). Liquids (${Object.keys(GOODS).filter(g => GOODS[g].liquid).map(wgl).join(', ')}) flow non-stop both ways, about ${Math.round(DAY / PIPE_TIME)} a day each way, with no vehicle. With ${wrl('multistop')} one pipeline joins more than two pumps and sends each to the pump that needs it most. Pipe upkeep $${UPKEEP.pipe} a day.`), 'pipe pump liquid');

wadd('warehouses', 'Warehouses', 'Transport', () => wP(`A ${wbl('warehouse')} (${fmt(KINDS.warehouse.cost)}) buffers goods: ${LV.wcap.join(' / ')} at level 1 / 2 / 3. Per good, set it to ignore, take surplus or stockpile. Stockpiles carry you through winter, hazards and busy days. With ${wrl('coldstore')} fish and milk don’t spoil inside; a warehouse with ${wgl('ice')} in stock keeps them fresh too.`) + wsee('hubs', 'spoiling'), 'store buffer stockpile');

wadd('hubs', 'Transfer hubs', 'Transport', () => wP('A warehouse can be switched to a <b>transfer hub</b> from its panel. It stocks up on what the lines leaving its road network ask for, and its trucks hand those goods to the stations first, so trains, barges and ferries leave full instead of waiting for producers.') + wsee('warehouses', 'lines'), 'hub transfer');

wadd('fleet', 'Fleet panel and service areas', 'Transport', () => wP('Press <kbd>F</kbd> to see every depot with its trucks, how busy they were lately, and whether it’s idle or overloaded (busy all the time while work is waiting). In a depot’s panel you can choose the buildings it serves: its trucks then only take jobs that start or end at one of them. Empty means it serves everything.'), 'fleet depot overview service area');
wadd('routes', 'Truck routes', 'Transport', () => wP('A truck route sends some of a depot’s trucks round a fixed loop of stops, for example Farm → Bakeries → Warehouse. Press <kbd>G</kbd> (or Menu → Truck routes, or <b>New route from this depot</b> in a depot’s panel). While editing: <b>click</b> a building to add it as the next stop, <b>Shift+click</b> to add it to the last stop (a hand-picked group), <b>drag a box</b> for an area stop, and <b>click a depot</b> to have its trucks drive the route.', 'An <b>area stop</b> covers every building of one kind inside the box (pick the kind, or Any), including ones you build there later. At each stop trucks first drop what the stop takes, then pick up what a later stop takes. In a group or area they drop at the building that needs the good most and load where most is ready; at a producer they wait up to ' + RT_WAIT + ' seconds for a half load. Each stop lists its goods: ⬇ dropped here, ⬆ picked up here; click one to switch it off.', 'Set how many of the depot’s trucks drive the route with − and +; the rest keep taking jobs on their own as before, and a truck that finds nothing to do anywhere on the loop waits at the depot for a few seconds. The route panel shows goods delivered per day and warns about <b>starving</b> stops: a workshop or town short of what the route brings, or a pick-up where trucks waited and found nothing. Workshops with a separate exit get their inputs at the entrance and hand out goods at the exit.') + wsee('fleet', 'exits', 'trucks'), 'route loop line product chain truck route area group stops bakery farm');

wadd('spoiling', 'Spoiling goods', 'Transport', () => wP(`${Object.keys(GOODS).filter(g => GOODS[g].perish).map(wgl).join(' and ')} spoil if they wait too long, at producers, in warehouses or on trucks. Ways to keep them: short trips, ${wrl('coldstore')} (warehouses), ${wgl('ice')} in a warehouse, ${wrl('reefer')} (cold trucks), or turning them into goods that keep: ${wgl('cheese')}, ${wgl('saltfish')}. The Fresh star needs spoilage under 3% of deliveries.`), 'spoil rot perish fresh cold');

wadd('lighthouses', 'Lighthouses', 'Transport', () => wP(`A ${wbl('lighthouse')} (${fmt(KINDS.lighthouse.cost)}, needs ${wrl('shipping')}) goes on the shore. Ferries calling at harbours within ${LH_R} tiles sail up to ${wpc(LH_SPEED)} faster (in proportion to how many of a line’s stops are lit), and leave port even in a storm.`), 'lighthouse ferry storm');

// ---------------- Roads and traffic
wadd('roads', 'Roads, bridges and tunnels', 'Roads and traffic', () => wP(`Press <kbd>Q</kbd> and drag to build roads: $10 a tile on land, $45 over water, $90 through a mountain. Bridges span up to 5 water tiles; mountains need ${wrl('tunnels')}. Long bridges (${TOLL_BRIDGE_MIN}+ tiles) and tunnels charge a ${wl('tolls', 'toll')} per crossing. Long wooden bridges are weak for ${wl('heavy', 'heavy loads')}. Removing a road (<kbd>X</kbd>) gives back ${wpc(REFUND)} of what you paid for it, upgrades included; town streets and the stubs at building entrances came free and give nothing back.`) + wsee('congestion', 'junctions', 'lanes', 'oneway', 'streets', 'wear'), 'road bridge tunnel build');

wadd('tolls', 'Tolls', 'Roads and traffic', () => wP(`Bridges of ${TOLL_BRIDGE_MIN} or more tiles charge $${TOLL.bridge} and road tunnels $${TOLL.tunnel} each time a truck crosses. A short detour can be cheaper than a busy toll.`), 'toll fee');

wadd('congestion', 'Congestion', 'Roads and traffic', () => wP(`Trucks slow down when many share the roads around them: more than ${CONGEST_FREE} moving trucks on the 3×3 tiles around a truck cost ${wpc(CONGEST_STEP)} speed each, down to ${wpc(CONGEST_MIN)}. The traffic view (<kbd>M</kbd>) shows where. Fixes: ${wl('lanes', 'highways and four-lane roads')}, ${wl('oneway', 'one-way loops')}, a second route, or fewer, fuller trucks. The Busy roads ${wl('hardships', 'hardship')} makes roads jam sooner.`), 'traffic jam slow congestion');

wadd('junctions', 'Junctions', 'Roads and traffic', () => wP(`A road tile with 3 or 4 road neighbours (building entrances don’t count) is a junction. Trucks cross it at ${wpc(JUNC_SLOW)}, ×${JUNC_EACH} more for each other truck on it (at least ${wpc(JUNC_MIN)}). A queue of ${JUNC_BUSY}+ trucks makes it busy; ${JUNC_PROB_S} s busy puts it in the problems list. The traffic view marks junctions with ◆. ${wl('signals', 'Roundabouts, lights and signs')} fix them.`), 'junction crossing intersection queue');

wadd('signals', 'Roundabouts, traffic lights, priority signs', 'Roads and traffic', () => `${wP(`With ${wrch('traffic')} click a junction (select or road mode) to open its panel:`)}
${wtable(['Control', 'Cost', 'Effect'], [['Roundabout', fmt(RA_COST), `No queues, trucks cross at ${wpc(RA_MULT)}. Needs the 4 corner tiles free and keeps them free.`], ['Traffic lights', fmt(TL_COST), `Directions take turns, ${TL_GREEN} s each (${TL_MAIN}/${TL_SIDE} s with a main road set). Crosses at ${wpc(TL_MULT)} with no extra slowdown from traffic.`], ['Priority sign', fmt(PR_COST), 'The main road goes first; side roads wait for a gap.']])}`, 'roundabout traffic light priority sign junction');

wadd('lanes', 'Highways, four-lane roads, fast lanes', 'Roads and traffic', () => wtable(['Road', 'How', 'Cost', 'Effect'], [
  ['Highway', `<kbd>Shift</kbd>-drag, ${wrch('highways')}`, `+${fmt(HW_TILE)}/tile`, 'Only trucks going the same way count for congestion.'],
  ['Four-lane road', `<kbd>Ctrl</kbd>-drag, ${wrch('lanes4')}`, `+${fmt(LANE4_TILE)}/tile`, `Takes ${LANE4_FREE_MULT}× as many trucks before slowing.`],
  ['Fast lane', '<kbd>Ctrl</kbd>+<kbd>Shift</kbd>-drag on a highway or four-lane road', `+${fmt(FAST_TILE)}/tile`, `Trucks carrying their depot’s express good or a perishable drive ${wpcUp(FAST_MULT)} and skip congestion.`],
]) + wP('The road bar in road mode has buttons for each. Highways can’t run through town streets: build a bypass.'), 'highway four lane fast lane express road upgrade');

wadd('oneway', 'One-way roads', 'Roads and traffic', () => wP('<kbd>Alt</kbd>-drag in road mode (or One-way in the road bar) makes a road one-way in the drag direction, drawn with chevrons; the same drag again makes it two-way. One-way tiles count half the trucks for congestion, so two parallel one-way roads make a cheap loop. Junctions and entrances stay two-way. Every road network must stay connected both ways: a drag that would cut a building off is refused with a reason.'), 'one way arrow direction');

wadd('streets', 'Town streets and rush hour', 'Roads and traffic', () => wP(`From ${wcl(STREET_CH)}, road tiles on or next to town land are town streets: trucks just passing through drive at ${wpc(STREET_MULT)}; trucks delivering to that town aren’t slowed. Towns of level 3+ also crowd nearby roads at rush hour, mornings and evenings. A bypass round a town pays off.`), 'street town bypass rush hour');

wadd('wear', 'Road wear and road crews', 'Roads and traffic', () => wP(`From ${wcl(WEAR_FROM_CH)} every truck wears the road it drives on. Worn tiles show potholes and slow trucks, down to ${wpc(WEAR_MIN_MULT)} on the worst. A ${wbl('roadcrew')} (${fmt(KINDS.roadcrew.cost)}) repairs every road within ${CREW_R} tiles (+2 a level). Placing or selecting one shows its range on the map. The problems list names worn roads no crew covers; roads worn past ${WEAR_BROKEN}% count as broken and show as an urgent 🚧 warning that jumps to the spot. ${wrl('asphalt')} stops road wear for good, so crews are no longer needed.`), 'wear potholes repair road crew asphalt');

wadd('heavy', 'Heavy loads and weak bridges', 'Roads and traffic', () => wP(`Road bridges of ${WEAK_LEN}+ water tiles are wooden (brown). Trucks carrying heavy goods (${[...HEAVY].map(wgl).join(', ')}) crawl across them at ${wpc(HEAVY_SLOW)} until you research ${wrch('stonebridge')}. Or route heavy goods round.`), 'heavy bridge weak wooden');

wadd('bandits', 'Bandits and watch posts', 'Roads and traffic', () => wP(`From ${wcl(BAND_FROM_CH)}, a loaded truck on a road more than ${BAND_TOWN} tiles from every town can be robbed: half its load is gone. A ${wbl('watch')} (${fmt(KINDS.watch.cost)}) guards roads within ${BAND_WATCH} tiles. Placing or selecting one shows its range on the map. Rail, water and air are safe. ${wrl('patrols')} clears bandits from every road for good.`), 'bandit robbery watch post patrols');

wadd('roadscore', 'Road goals and road score', 'Roads and traffic', () => wP(`From ${wcl(3)} each chapter has a bonus road goal under its goals (not needed to finish): trucks at 75%+ of full speed for ${RG_DAYS} days, no junction jams for ${RG_DAYS} days, or fast trucks in the chapter’s new region. The bar rises 5 points every 3 chapters. It pays $400 × the chapter and +3 reputation. The Statistics screen (<kbd>T</kbd>) shows the road score: average truck speed, time lost to traffic and the worst junctions.`), 'road goal score speed statistics');

// ---------------- Production
wadd('gather', 'Gatherers and deposits', 'Production', () => `${wP('Gatherers go on matching resource patches and produce raw goods on their own:')}
${wtable(['Patch', 'Gatherer', 'Makes'], Object.values(DEP).map(d => { const k = Object.keys(KINDS).find(k => KINDS[k].dep && DEP[KINDS[k].dep] === d && KINDS[k].cat === 'gather'); return [d.name, k ? wbl(k) : d.b, k ? wgl(KINDS[k].out) : '']; }))}
${wP(`A gatherer needs at least ${depNeed('farm')} of its 4 tiles on its patch (a fishery only has to touch a shoal). How much of the patch it covers doesn't change its output: every gatherer makes 1 good every ${KINDS.farm.time} s.`)}
${wP(`Deposits never run out: a gatherer keeps working as long as it stands. Deposits under unsurveyed haze can’t be built on: see ${wl('survey', 'survey')}.`)}`, 'gather deposit patch mine raw');

wadd('survey', 'Survey and fog', 'Production', () => wP(`Land outside your first region starts under haze: deposits there can’t be built on. A ${wbl('survey')} (${fmt(KINDS.survey.cost)}) surveys everything within ${SURVEY_R} tiles over a day. It needs no road. Upgrades widen the radius to ${SURVEY_RS[1]} and ${SURVEY_RS[2]} tiles and survey ${Math.round((LV.speed[1] - 1) * 100)}% / ${Math.round((LV.speed[2] - 1) * 100)}% faster; an upgrade after the survey is done carries on outwards.`), 'survey fog haze explore');

wadd('workshops', 'Workshops and chains', 'Production', () => `${wP(`Workshops turn inputs into goods. A workshop right next to the building that supplies it works ${wpcUp(ADJ)} faster, and so does that supplier, so the pair keeps its ratio. ${wrl('machinery')} makes every workshop ${wpcUp(TOOL_BONUS)} faster; ${wrl('tools')} every gatherer ${wpcUp(TOOL_BONUS)}.`)}
${wP(`Clean ratios: every gatherer makes 1 good every ${KINDS.farm.time} s and most workshops take ${KINDS.bakery.time} s, so at equal level one ${wbl('farm')} feeds exactly one ${wbl('bakery')}. The table shows how many suppliers one workshop needs. Levels, specialisation (+50%) and research (+${Math.round((TOOL_BONUS - 1) * 100)}% for both gatherers and workshops) scale both sides the same, so the ratios hold; the adjacency bonus speeds up both sides. Winter and missing workers shift them, and so does the gap between researching Better Tools and Machinery.`)}
${wtable(['Workshop', 'Takes', 'Makes', 'Fed by'], Object.keys(KINDS).filter(isMake).map(k => [wbl(k), Object.entries(KINDS[k].inp).map(([g, n]) => n + '× ' + wgl(g)).join(' + '), wgl(KINDS[k].out), feedRatio(k).map(f => feedText(k, f)).join('<br>')]))}
${wP(`By-products: ${Object.keys(KINDS).filter(k => KINDS[k].by).map(k => `${wbl(k)} also makes ${Object.keys(KINDS[k].by).map(wgl).join(', ')}`).join('; ')}. A ${wbl('weaver')} with ${wgl('dye')} makes ${wgl('finecloth')}.`)}${wsee('workers', 'specialisation', 'pollution', 'exits')}`, 'workshop chain recipe input output factory');

wadd('exits', 'Workshop entrances and exits', 'Production', () => wP('A workshop starts with one entrance: trucks bring its inputs and collect its goods there. Select it and use <b>Add a separate exit</b>, then click a free tile along one of its sides. From then on trucks deliver inputs at the entrance (green arrow) and collect goods at the exit (orange arrow). Each can join its own road, even a different road network: the workshop is served by depots on either one. Join the exit like an entrance, by building or dragging a road to it. <b>Move exit</b> puts it somewhere else; <b>One shared entrance</b> takes it away again. Adding or moving an exit is free.') + wsee('workshops', 'roads'), 'exit entrance input output two roads separate');

wadd('workers', 'Workers', 'Production', () => wP(`Gatherers and workshops need workers from towns within ${WORK_R} tiles: gatherers 2, workshops 3, one more per level (one more again under the Labour shortage ${wl('hardships', 'hardship')}). A town supplies 6 + 6 per level; a ${wl('founding', 'town site')} gives none until it is founded. Buildings nearest a town are staffed first; one without enough workers works at down to half speed. Growing nearby towns fixes it. Statistics (T) → Workers lists every town's workforce and where its people work; select a town to see its range on the map.`), 'workers staff labour jobs');

wadd('pollution', 'Pollution and tree belts', 'Production', () => wP(`${Object.keys(POLLUTERS).map(wbl).join(', ')} pollute towns within ${POLL_R} tiles: each slows the town’s growth by ${wpc(POLL_HIT)} (to half at worst). A ${wbl('park')} (${fmt(KINDS.park.cost)}) within ${PARK_R} tiles of a polluter stops it. The pollution map view (<kbd>M</kbd>) shows it.`), 'pollution smoke tree belt park');

// ---------------- Towns
wadd('towns', 'Towns and growth', 'Towns', () => `${wP(`Towns eat the goods they want and pay for each delivery. Delivered goods give growth points (more for finer goods); at ${LVL_PTS.join(' / ')} points a town reaches the next level and wants more kinds of goods; after that each level needs ${Math.round((LVL_GROW - 1) * 100)}% more. Towns grow up to level ${TOWN_MAX} (${ENDLESS_MAX} in free play), and every level past their old top wants one more good. Variety: a level-L town only grows with L different wanted goods on its shelves (below its old top, goods you can't make yet don't count), so new research is what lets big towns keep growing. Bigger towns eat faster and give more workers. Click a town to see its wants, stock and prices.`)}
${wtable(['Town', 'Region', 'Level 1 wants'], TOWNS.filter(T => !T.village).map(T => [wtl(T.id), wreg(T.reg), T.wants[0].map(wgl).join(', ')]))}${wsee('founding', 'happiness', 'saturation', 'landmarks', 'decline', 'villages')}`, 'town grow level wants city');

wadd('happiness', 'Happiness', 'Towns', () => wP('A town’s happiness is the share of its wants in stock right now. It multiplies growth from ×0.7 (nothing) up to ×1.2 (everything): a wide mix grows a town faster than lots of one good. Pollution and sickness slow growth on top.'), 'happy variety growth');

wadd('saturation', 'Saturation and prices', 'Towns', () => wP(`Flooding a town with one good lowers its price, down to ${wpc(SAT_FLOOR)} of normal. Saturation wears off by ${wpc(SAT_DECAY)} a day. Towns pay more for goods they’re short of. A ${wl('fashions', 'fashion')} pays extra, a ${wl('specialties', 'regional specialty')} sold elsewhere pays ${wpcUp(SPEC_PRICE)}, a landmark lifts all prices.`), 'price saturation flood sell value');

wadd('fashions', 'Changing tastes (fashions)', 'Towns', () => wP(`A town of level ${FASH_LVL}+ wants one extra good in fashion (👒), drawn every season from goods you already make. It pays ${wpcUp(FASH_PRICE)} and makes the town grow ${FASH_GROW}× as fast from it.`), 'fashion taste trend');

wadd('specialties', 'Regional specialties', 'Towns', () => `${wP(`Each region has a specialty (⭐). Made by your buildings in its home region and sold in a town of another region, it pays ${wpcUp(SPEC_PRICE)}.`)}${wtable(['Region', 'Specialty'], Object.entries(SPECIALTY).map(([r, g]) => [wreg(+r), wgl(g)]))}`, 'specialty star region bonus');

wadd('decline', 'Declining towns', 'Towns', () => wP(`From ${wcl(NEG_FROM_CH)}, a town outside the current chapter’s region that goes almost completely short for ${NEG_SLIP} days in a row starts losing growth; after ${NEG_DROP} days it loses a level and costs reputation. The problems list warns you first.`), 'decline neglect shrink old towns');

wadd('coldtowns', 'Cold towns, coal and peat', 'Towns', () => wP(`${TOWNS.filter(T => T.cold).map(T => wtl(T.id)).join(' and ')} are cold: they burn ${wgl('coal')} and in winter 2.5× as much. Running out in winter costs 8 reputation. With ${wrl('peat')} they also take ${wgl('peat')}, which warms like ${wpc(PEAT_HEAT)} of coal; a ${wbl('charcoal')} makes coal from logs.`), 'cold coal winter peat heat');

wadd('landmarks', 'Landmarks', 'Towns', () => `${wP(`Every town can build a landmark once it reaches the listed level: pay the money, deliver the goods. A landmark makes its town pay ${wpcUp(LM_PRICE)} and grow ${wpcUp(LM_GROWTH)} faster, and gives +${LM_REP} reputation. Level 4 towns can build a second one (${wpcUp(LM2_PRICE)} prices, +${LM2_REP} reputation).`)}
${wtable(['Town', 'Landmark', 'Cost', 'Goods'], TOWNS.filter(T => LANDMARKS[T.id]).map(T => { const L = LANDMARKS[T.id], L2 = LANDMARKS2[T.id]; return [wtl(T.id), L.name + (L2 ? '<br>' + L2.name : ''), fmt(L.cost) + (L2 ? '<br>' + fmt(L2.cost) : ''), Object.entries(L.goods).map(([g, n]) => n + ' ' + wgl(g)).join(', ') + (L2 ? '<br>' + Object.entries(L2.goods).map(([g, n]) => n + ' ' + wgl(g)).join(', ') : '')]; }))}`, 'landmark monument palace');

wadd('founding', 'Founding towns', 'Towns', () => `${wP(`Only your first town, ${wtl(TOWNS[0].id)}, stands when a game starts (a challenge starts with its own home town). Every other town begins as a <b>town site</b>: a tent on the town square. Deliver the goods it asks for and the settlers found the town; it starts at level 1 with a small head start (${wpc(FOUND_PTS)} of the way to level 2) and grows like any other.`, `The settlers pay the usual price for their building materials, and the goods count for chapter goals such as “deliver 15 planks” or “supply Ashford with 20 goods”. Trucks bring founding goods as urgently as goods for a town that is short. A site gives no workers until it is founded, so gatherers and workshops in a new region that no town reaches work at half speed until then: founding it early pays off. A site in a region that hasn't opened yet waits for its chapter, and each chapter that opens one has ${FOUND_DAYS} extra days on its par time for the founding (the first chapter ${Math.round(FOUND_DAYS / 2)}).`)}
${wtable(['Town', 'Region', 'Needs to be founded'], TOWNS.filter(T => T.found).map(T => [wtl(T.id), wreg(T.reg), Object.entries(T.found).map(([g, n]) => n + ' ' + wgl(g)).join(', ')]))}${wsee('towns', 'villages', 'workers')}`, 'found founding town site tent settlers new town build town');

wadd('villages', 'Villages', 'Towns', () => wP(`From ${wcl(8)} (and in free play) village sites appear on the map. Deliver what a site asks for (${Object.entries(VILLAGE_FOUND).map(([g, n]) => n + ' ' + wgl(g)).join(', ')}) to found it: it becomes a new town that wants ${VILLAGE_WANTS[0].map(wgl).join(' and ')} first and grows like any other.`), 'village site found new town');

wadd('mailwaste', 'Mail and waste', 'Towns', () => wP(`With ${wrch('post')} towns of level 2+ write ${wgl('mail')}; every other town takes it, and every letter delivered pays. From ${wcl(10)} towns of level 3+ make ${wgl('waste')} that has to be hauled away; a ${wbl('recycler')} turns 3 loads into bricks.`), 'mail post letters waste recycling');

wadd('sickness', 'Sickness and remedies', 'Towns', () => wP(`Once ${wrl('remedies')} is researched, towns can fall sick. A sick town grows slower and needs ${wgl('remedies')} (from an ${wbl('apothecary')}: herbs and honey). If none arrive within ${SICK_DAYS} days you lose reputation.`), 'sick illness remedies apothecary');

wadd('exhibition', 'Grand Exhibition', 'Towns', () => wP(`From ${wcl(EXH_CH)}, Kingsport holds the Grand Exhibition: deliver ${EXH_EACH} each of ${EXH_KINDS} different goods to it (specialties count double). Reward ${fmt(EXH_REWARD)}, +${EXH_REP} reputation, and Kingsport pays ${wpcUp(EXH_PRICE)} for everything after. Its town panel shows what’s missing.`), 'exhibition kingsport fair');

wadd('market', 'Kingsport export market', 'Towns', () => wP(`Once the Crown Coast is open, a ${wbl('harbour')} within ${MARKET_R} tiles of Kingsport is a market: it buys any good, raw ones too, at prices that change every ${MARKET_WEEK} days (60% to 160% of normal). Ships also bring ${IMPORTS.map(wgl).join(' and ')} there every few days.`), 'market export sell kingsport spices tea');

// ---------------- Money
wadd('money', 'Money and income', 'Money', () => wP(`You earn when towns take goods, from contracts, goals, chapter bonuses and landmarks. You pay for buildings, roads, research and every day’s ${wl('upkeep', 'upkeep')}. The ${wl('ledger', 'ledger')} (<kbd>L</kbd>) shows it all. Running out of money stops building; being in debt with an empty bank costs reputation every day.`) + wsee('upkeep', 'loans', 'contracts', 'ledger'), 'money cash income earn');

wadd('upkeep', 'Upkeep', 'Money', () => `${wP(`Everything costs a little every day. Past ${NET_FREE} assets upkeep grows faster than the network: ×(1 + ${NET_K}·(extra/${NET_STEP})^${NET_POW}), so 160 assets cost ×1.4 and 260 ×2.1. Later chapters scale it too (${wl('difficulty', 'difficulty')}).`)}
${wtable(['Asset', 'Per day'], Object.entries(UPKEEP).map(([k, v]) => [KINDS[k] ? wbl(k) : LINK_INFO[k] ? LINK_INFO[k].veh + ' line' : k === 'gather' ? 'Any gatherer' : k === 'make' ? 'Any workshop' : k[0].toUpperCase() + k.slice(1), '$' + v]))}`, 'upkeep running cost maintenance daily');

wadd('loans', 'Loans', 'Money', () => wP(`Borrow ${LOANS.map(fmt).join(', ')} at a time from the ledger, up to ${fmt(LOAN_MAX)}. Interest is paid every day and climbs in steps: ${LOAN_TIERS.map(([n, r], i) => `${+(r * 100).toFixed(1)}% a day ${i === 0 ? 'on the first ' + fmt(n) : n === Infinity ? 'beyond that' : 'up to ' + fmt(n)}`).join(', ')}. Owing ${fmt(CREDITOR_DEBT)}+ with an empty bank makes creditors nervous and costs reputation. Tight credit (a ${wl('hardships', 'hardship')}) blocks new loans.`), 'loan debt interest borrow bank');

wadd('ledger', 'Ledger and statistics', 'Money', () => wP('One screen with four tabs. <b>Ledger</b> (<kbd>L</kbd>): earned, upkeep and profit, money in the bank, today so far, totals for the chosen range, loans, losses, the quarterly report with profit per chain (so you see which chain loses money) and the towns. <b>Overview</b> (<kbd>T</kbd>): reputation, fleet, the road score, deliveries and spoilage per good and town, and chapter summaries. <b>Per resource</b>: a flow table with every good per day and charts for one good. <b>Workers</b>: where each town\'s people work. Everything updates live while open: the last entry is today so far.'), 'ledger statistics report profit chain');

wadd('contracts', 'Contracts and story contracts', 'Money', () => wP('Towns offer contracts (top right; the card shows one short row each, click a row or All ▾ for details): deliver a set amount of one good before the deadline, for a bonus on top of the price. Fulfilled: +5 reputation. Failed: −7. Some offers are the first step of a story: finishing a step offers the next one, and the last one pays a story bonus. The Reliable star needs no failed contracts.') + wsee('relief', 'rival'), 'contract offer deal story');

wadd('relief', 'Relief convoys', 'Money', () => wP(`After a ${wl('hazards', 'hazard')} a town in the region may ask for a relief convoy (🚑): ${RELIEF_N} of a basic good within ${RELIEF_DAYS} days. It pays half again the goods’ value plus $200 and +${RELIEF_REP} reputation; too late costs ${RELIEF_FAIL}.`), 'relief convoy hazard help');

wadd('hardships', 'Hardships', 'Money', () => `${wP(`From ${wcl(COND_FROM_CH)}, the chapter screen offers two hardships and you keep one for the whole chapter. It shows on the goals card.`)}${wtable(['Hardship', 'Effect'], Object.values(CONDS).map(C => [C.icon + ' ' + C.name, C.desc]))}`, 'hardship condition chapter modifier');

// ---------------- World
wadd('events', 'Events', 'World', () => wUL([`🎉 <b>Festival</b>: a town burns through one good three times as fast and pays 50% more for it.`, `🌧 <b>Storm at sea</b>: ferries stay in port, except where a ${wbl('lighthouse')} guides them.`, '🌾 <b>Bumper harvest</b>: farms, sheep and vines work 50% faster for a day (not in winter).', `⛏ <b>Cave-in</b>: one mine, pit or quarry stops while its crew digs out (never again after ${wrl('shoring')}).`, `Storms end with ${wrl('weather')}.`]) + wP('Events come more often in later chapters and under the Restless year hardship.') + wsee('hazards'), 'event festival storm harvest cave-in');

wadd('hazards', 'Hazards', 'World', () => `${wP('Each region has its own hazard. It stops roads, lines or buildings there for a while, and may bring a ' + wl('relief', 'relief convoy') + '. Warehouses with reserves and a second route help.')}
${wtable(['Hazard', 'Region', 'Effect'], Object.entries(HZ).map(([k, h]) => [h.icon + ' ' + h.name, h.reg.map(wreg).join(', '), { flood: 'In spring: river docks there stop for a day.', rockfall: `Blocks a road tile until you clear it for ${fmt(ROCK_COST)} (top bar button).`, wildfire: 'In summer: a gatherer burns and stops; the fire jumps to buildings less than 2 tiles away, so 2 empty tiles are a firebreak.', avalanche: 'Outside summer: hill and mountain roads and cable cars there stop.', blizzard: 'In winter: hill and mountain roads and cable cars there stop.', tides: 'Harbours there load at half speed.' }[k] || '']))}${wP('Each hazard has a research topic that ends it for good: ' + Object.keys(HZ).map(k => HZ[k].name + ' → ' + wrl(CURE[k])).join(', ') + '.') + wsee('cures')}`, 'hazard flood rockfall wildfire avalanche blizzard tides disaster');

wadd('cures', 'Ending recurring problems', 'World', () => wP('Every problem that keeps coming back has a research topic that ends it for good, so a late-game company can run on its own. Researching one also ends that problem where it is happening right now.') + wtable(['Problem', 'Research', 'Chapter'], [
  ['⛏ Cave-ins', 'shoring'], ['🌊 Spring floods', 'levees'], ['🔧 Vehicle breakdowns', 'servicing'], ['🚧 Road wear', 'asphalt'], ['🪨🏔🌨 Rockfalls, avalanches, blizzards', 'mtndef'], ['🔥 Wildfires', 'firewatch'], ['🗡 Bandits', 'patrols'], ['🌧 Storms at sea, spring tides', 'weather'],
  ['❄ Winter slows trucks', 'plough'], ['🌉 Heavy loads crawl over bridges', 'stonebridge'], ['🐟 Fish and milk spoil in warehouses', 'coldstore'], ['🐟 Fish and milk spoil on trucks', 'reefer'],
].map(([p, id]) => [p, wrl(id), wcl(RBYID[id].ch)])), 'cure automate research problem breakdown wear bandit hazard');
wadd('rival', 'The rival', 'World', () => wP(`${RIVAL} may open up to ${RIVAL_MAX} depots next to your towns and supply part of what they need, and they snap up contracts you leave lying around. Out-deliver them in a town for a week and they leave. In free play with a rival, contracts pay 25% more.`), 'rival competitor bramble');

wadd('freeplay', 'Free play and challenges', 'World', () => wP('Free play opens the whole map from day one with every research available and no deadlines: grow every town to its top level and raise all landmarks. Towns keep growing past their old top level (up to level ' + ENDLESS_MAX + ' in free play, ' + TOWN_MAX + ' in the campaign), each level wanting one more good, and new village sites keep appearing. A free game can be played on the hand-made map or on a generated one: type a seed (a number or any word) and the same seed always makes the same map, with towns, deposits, rivers, lakes, coasts and hills in new places while the regions and their barriers stay.', `Challenges (menu): ${CHALLENGES.map(C => `<b>${C.name}</b>: ${C.desc}`).join(' ')}`, 'Achievements are kept across games.'), 'free play endless challenge achievement sandbox seed generated random map');

// ======================= generated pages =======================
const makersOf = g => Object.keys(KINDS).filter(k => KINDS[k].out === g || (KINDS[k].by && KINDS[k].by[g]));
const usersOf = g => Object.keys(KINDS).filter(k => KINDS[k].inp && KINDS[k].inp[g]);
const wantedBy = g => TOWNS.filter(T => !T.village).map(T => { const i = T.wants.findIndex(w => w.includes(g)); return i >= 0 ? [T, i + 1] : null; }).filter(Boolean);
const kindOpens = k => KINDS[k].req ? RBYID[KINDS[k].req].ch : 1;

for (const g of Object.keys(GOODS)) {
  wadd('g.' + g, GOODS[g].name, 'Goods', () => {
    const G = GOODS[g], mk = makersOf(g), us = usersOf(g), wb = wantedBy(g), rows = [];
    rows.push(['Town price', PRICE[g] ? fmt(PRICE[g]) + ' a unit (before saturation and bonuses)' : 'Not sold to towns' + (MARKET_BASE[g] ? `; the ${wl('market', 'export market')} pays about ${fmt(MARKET_BASE[g])}` : '')]);
    if (PTS[g]) rows.push(['Growth points', PTS[g] + ' a unit']);
    rows.push(['Made by', mk.length ? mk.map(wbl).join(', ') : g === 'mail' ? `towns (${wl('mailwaste', 'mail')})` : g === 'waste' ? `big towns (${wl('mailwaste', 'waste')})` : IMPORTS.includes(g) ? wl('market', 'ships at the Kingsport market') : '—']);
    if (us.length) rows.push(['Used by', us.map(wbl).join(', ')]);
    if (wb.length) rows.push(['Wanted by', wb.map(([T, l]) => `${wtl(T.id)} (level ${l})`).join(', ')]);
    const notes = [];
    if (G.perish) notes.push(wl('spoiling', 'Spoils') + ' if it waits.');
    if (G.liquid) notes.push('A liquid: ' + wl('pipelines', 'pipelines') + ' can carry it.');
    if (HEAVY.has(g)) notes.push(wl('heavy', 'Heavy') + ': crawls over wooden bridges.');
    if (SPEC_HOME[g]) notes.push(`${wl('specialties', 'Specialty')} of ${wreg(SPEC_HOME[g])}: ${wpcUp(SPEC_PRICE)} in other regions.`);
    if (g === 'coal') notes.push(`Fuels ${wl('fuel', 'trains')} from chapter 5 and heats ${wl('coldtowns', 'cold towns')}.`);
    if (g === 'lanterns') notes.push(wl('daynight', 'Keeps trucks fast at night') + '.');
    if (g === 'ice') notes.push('A warehouse with ice keeps fish and milk fresh.');
    if (g === 'rope') notes.push(`Docks and harbours need ${ROPE_UP.join(' / ')} to reach level 2 / 3.`);
    if (g === 'tar') notes.push(`Ferries and barges that leave with tar sail ${wpcUp(TAR_SPEED)} faster.`);
    if (g === 'remedies') notes.push(wl('sickness', 'Sick towns') + ' need them.');
    return wtable(['', ''], rows) + (notes.length ? wP(notes.join(' ')) : '');
  }, 'good ' + [...makersOf(g), ...usersOf(g)].map(k => KINDS[k].name).join(' '));
}

const CAT_NAME = { gather: 'Gatherer', make: 'Workshop', logi: 'Logistics' };
for (const k of Object.keys(KINDS)) {
  wadd('b.' + k, KINDS[k].name, 'Buildings', () => {
    const K = KINDS[k], rows = [['Kind', CAT_NAME[K.cat] || K.cat], ['Size', K.w + '×' + K.h + ' tiles'], ['Cost', fmt(K.cost) + (K.deco || K.w === 1 ? '' : ` · upgrades ${fmt(upCost(k, 1))} and ${fmt(upCost(k, 2))}`)], ['Upkeep', '$' + upkeepOf(k) + ' a day'], ['Available', K.req ? `after ${wrch(K.req)}` : 'from the start']];
    if (K.dep) rows.push(['Builds on', DEP[K.dep].name + (K.coastal ? ' (on the shore next to it)' : '')]);
    if (K.inp) rows.push(['Takes', Object.entries(K.inp).map(([g, n]) => n + '× ' + wgl(g)).join(' + ')]);
    if (K.out) rows.push(['Makes', wgl(K.out) + (K.by ? ' + ' + Object.entries(K.by).map(([g, n]) => n + '× ' + wgl(g)).join(', ') : '') + (K.time ? ` every ${K.time} s at level 1 (${(DAY / K.time).toFixed(1)} a day)` : '')]);
    if (K.link) rows.push(['Line', LINK_INFO[K.link] ? wl('l.' + K.link, LINK_INFO[K.link].name) : wl('pipelines', 'Pipelines')]);
    const notes = [];
    if (K.seasonal) notes.push(wl('seasons', 'Seasonal') + ': slower in winter.');
    if (POLLUTERS[k]) notes.push(wl('pollution', 'Pollutes') + ' nearby towns.');
    if (isGather(k) || isMake(k)) notes.push(`Needs ${wl('workers', 'workers')}; at level 3 it picks a ${wl('specialisation', 'specialisation')}.`);
    const can = wlive(() => typeof isUnlocked === 'function' && isUnlocked(k) && !S.over, false);
    return wP(K.desc) + wtable(['', ''], rows) + (notes.length ? wP(notes.join(' ')) : '') + `<p>${can ? `<button class="btn" data-wact="build" data-k="${k}">Build one</button> ` : ''}${K.req ? `<button class="btn ghost" data-wact="research">Open research</button>` : ''}</p>`;
  }, 'building ' + (KINDS[k].out ? GOODS[KINDS[k].out].name : '') + ' ' + (KINDS[k].inp ? Object.keys(KINDS[k].inp).map(g => GOODS[g].name).join(' ') : ''));
}

for (const r of RESEARCH) {
  wadd('r.' + r.id, r.name, 'Research', () => {
    const un = Object.keys(KINDS).filter(k => KINDS[k].req === r.id), st = wlive(() => S.research[r.id] ? 'Researched' : '', '');
    return wP(r.desc) + wtable(['', ''], [['Chapter', wcl(r.ch)], ['Cost', fmt(r.cost)], ...(r.needs ? [['Needs', wrl(r.needs)]] : []), ...(r.town ? [['Needs town', `${wtl(r.town[0])} at level ${r.town[1]}`]] : []), ...(un.length ? [['Unlocks', un.map(wbl).join(', ')]] : []), ...(st ? [['Status', st]] : [])]) + `<p><button class="btn ghost" data-wact="research">Open the research tree</button></p>`;
  }, 'research ' + Object.keys(KINDS).filter(k => KINDS[k].req === r.id).map(k => KINDS[k].name).join(' '));
}

for (const T of TOWNS) {
  if (T.village) continue;
  wadd('t.' + T.id, T.name, 'Places', () => {
    const L = LANDMARKS[T.id], L2 = LANDMARKS2[T.id], ch = REGIONS[T.reg] ? REGIONS[T.reg].ch : 0;
    return wP(`A town in ${wreg(T.reg)}${ch ? `, opens in ${wcl(ch)}` : ''}.${T.capital ? ' The capital: it grows to level 5.' : ''}${T.cold ? ` A ${wl('coldtowns', 'cold town')}: it burns coal.` : ''}`) + `<h4>Wants by level</h4>` + wtable(['Level', 'New wants'], T.wants.map((w, i) => [i + 1, w.filter(g => !(T.wants[i - 1] || []).includes(g)).map(wgl).join(', ')])) + (L ? wP(`${wl('landmarks', 'Landmark')}: <b>${L.name}</b> at level ${L.lvl}, ${fmt(L.cost)} + ${Object.entries(L.goods).map(([g, n]) => n + ' ' + wgl(g)).join(', ')}.` + (L2 ? ` Second: <b>${L2.name}</b> at level ${L2.lvl}, ${fmt(L2.cost)} + ${Object.entries(L2.goods).map(([g, n]) => n + ' ' + wgl(g)).join(', ')}.` : '')) : '') + `<p><button class="btn ghost" data-wact="show" data-x="${T.x}" data-y="${T.y}">Show on map</button></p>`;
  }, 'town ' + wreg(T.reg));
}

CHAPTERS.forEach((C, i) => {
  const n = i + 1;
  wadd('ch.' + n, `Chapter ${n}: ${C.name}`, 'Chapters', () => {
    const res = RESEARCH.filter(r => r.ch === n), tips = (typeof CH_TIPS !== 'undefined' && CH_TIPS[n]) || [];
    const cur = wlive(() => !isFree() && S.chapter === n, false);
    return wP(C.intro, `Region: <b>${wreg(C.reg)}</b> · par time ${C.days} days.`) + `<h4>Goals</h4>` + wUL(C.goals.map(G => `<b>${G.t}.</b> ${G.h}`)) + (res.length ? `<h4>New research</h4>` + wUL(res.map(r => `${wrl(r.id)} (${fmt(r.cost)})`)) : '') +
      (tips.length ? `<h4>Chapter guide</h4>` + wUL(tips.map(([t, x], j) => { const w = TIP_WIKI['ch' + n + '.' + j]; return `<b>${t}.</b> ${x}${w && WBYID[w] ? ' ' + wl(w, '→') : ''}`; })) : '') + (cur ? `<p><button class="btn ghost" data-wact="guide">Replay this chapter’s guide</button></p>` : '');
  }, 'chapter ' + C.name + ' ' + wreg(C.reg));
});

// ======================= tips → articles =======================
const TIP_WIKI = {
  'ch1.0': 'gather', 'ch1.1': 'trucks', 'ch1.2': 'towns', 'ch1.3': 'reputation', 'ch1.4': 'chapters', 'ch1.5': 'research', 'ch1.6': 'upgrades', 'ch1.7': 'seasons',
  'ch2.0': 'ch.2', 'ch2.1': 'l.rail', 'ch2.2': 'trucks', 'ch2.3': 'gather', 'ch2.4': 'specialties',
  'ch3.0': 'l.river', 'ch3.1': 'streets', 'ch3.2': 'wear', 'ch3.3': 'decline', 'ch3.4': 'junctions',
  'ch4.0': 'l.sea', 'ch4.1': 'hardships', 'ch4.2': 'warehouses', 'ch4.3': 'heavy', 'ch4.4': 'spoiling',
  'ch5.0': 'l.cable', 'ch5.1': 'fuel', 'ch5.2': 'coldtowns', 'ch5.3': 'multistop', 'ch5.4': 'hazards',
  'ch6.0': 'lanes', 'ch6.1': 'belts', 'ch6.2': 'hazards',
  'ch7.0': 'bandits', 'ch7.1': 'spoiling', 'ch7.2': 'sickness',
  'ch8.0': 'l.airship', 'ch8.1': 'villages', 'ch8.2': 'hazards',
  'ch9.0': 'l.air', 'ch9.1': 'exhibition', 'ch9.2': 'lines',
  'ch10.0': 'pipelines', 'ch10.1': 'mailwaste', 'ch10.2': 'ch.10',
  'f.offer': 'contracts', 'f.spoil': 'spoiling', 'f.breakdown': 'breakdowns', 'f.debt': 'loans', 'f.broke': 'money', 'f.rival': 'rival', 'f.hazard': 'hazards', 'f.relief': 'relief', 'f.winter': 'seasons',
  'f.fashion': 'fashions', 'f.sat': 'saturation', 'f.lvl3': 'specialisation', 'f.heavy': 'heavy', 'f.wear': 'wear', 'f.bandits': 'bandits', 'f.fuel': 'fuel', 'f.neglect': 'decline', 'f.fleet': 'fleet',
  'f.hub': 'hubs', 'f.survey': 'survey', 'f.belt': 'belts', 'f.multi': 'multistop', 'f.lighthouse': 'lighthouses', 'f.spec': 'specialties', 'f.exh': 'exhibition', 'f.sick': 'sickness', 'f.village': 'villages', 'f.townsite': 'founding', 'f.night': 'daynight',
};
const tipWiki = id => { const w = TIP_WIKI[id]; return w && WBYID[w] ? w : null; };

// ======================= search =======================
let wikiText = null; // id → lower-case plain text of the article, built on first search
const wStrip = h => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
function wikiIndex() {
  if (wikiText) return wikiText;
  wikiText = {};
  for (const a of WIKI) wikiText[a.id] = wStrip(wlive(a.body, '')).toLowerCase();
  return wikiText;
}
// every word of the query must match somewhere; title hits rank first, then keywords, then text
function wikiSearch(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const idx = wikiIndex(), out = [];
  for (const a of WIKI) {
    const t = a.t.toLowerCase(), kw = a.kw.toLowerCase(), tx = idx[a.id];
    let s = 0, ok = true;
    for (const w of words) {
      if (t.startsWith(w)) s += 12; else if (t.includes(w)) s += 8;
      else if (kw.includes(w)) s += 4;
      else if (tx.includes(w)) s += 1;
      else { ok = false; break; }
    }
    if (!ok) continue;
    if (t === q.toLowerCase().trim()) s += 20;
    if (/^(ch|t)\./.test(a.id)) s -= .5; // chapters and towns mention everything: last on ties
    else if (!/^[gbr]\./.test(a.id)) s += .5; // mechanics before the long generated lists on ties
    out.push([s, a]);
  }
  return out.sort((x, y) => y[0] - x[0]).map(x => x[1]);
}
function wikiSnippet(a, q) {
  const tx = wStrip(wlive(a.body, '')), w = q.toLowerCase().split(/\s+/).filter(Boolean)[0] || '', i = tx.toLowerCase().indexOf(w);
  if (i < 0) return tx.slice(0, 90) + (tx.length > 90 ? '…' : '');
  const s = Math.max(0, i - 35);
  return (s ? '…' : '') + tx.slice(s, s + 100).replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>') + '…';
}

// ======================= the modal =======================
const WK = { cur: 'start', back: [], q: '', open: {} };
function wikiNavHTML() {
  if (WK.q.trim()) {
    const R = wikiSearch(WK.q);
    return R.length ? R.slice(0, 60).map(a => `<button class="wn ${a.id === WK.cur ? 'on' : ''}" data-wiki="${a.id}"><b>${a.t}</b><small>${a.cat} · ${wikiSnippet(a, WK.q)}</small></button>`).join('') : `<div class="wnone">Nothing found for “${WK.q.replace(/</g, '&lt;')}”.</div>`;
  }
  const curCat = WBYID[WK.cur] && WBYID[WK.cur].cat;
  return WCATS.map(c => {
    const L = WIKI.filter(a => a.cat === c); if (!L.length) return '';
    const open = WK.open[c] != null ? WK.open[c] : (c === curCat || L.length < 20);
    return `<details class="wcat" data-cat="${c}" ${open ? 'open' : ''}><summary>${c} <small>${L.length}</small></summary>${L.map(a => `<button class="wn ${a.id === WK.cur ? 'on' : ''}" data-wiki="${a.id}">${a.cat === 'Goods' ? wgd(a.id.slice(2)) : ''}${a.t}</button>`).join('')}</details>`;
  }).join('');
}
function wikiArticleHTML() {
  const a = WBYID[WK.cur] || WBYID.start;
  return `<div class="wkick">${a.cat}</div><h3>${a.t}</h3>${wlive(a.body, '<p>This page could not be shown.</p>')}`;
}
function renderWiki(keepScroll) {
  const m = $('modal'); if (m.dataset.kind !== 'wiki') return;
  const nav = m.querySelector('.wnav'), art = m.querySelector('.wart');
  const ns = nav.scrollTop;
  nav.innerHTML = wikiNavHTML(); art.innerHTML = wikiArticleHTML();
  if (keepScroll) nav.scrollTop = ns; else { const on = nav.querySelector('.wn.on'); if (on && !WK.q.trim()) on.scrollIntoView({ block: 'nearest' }); }
  art.scrollTop = 0;
  const b = m.querySelector('[data-wact="back"]'); if (b) b.disabled = !WK.back.length;
}
function wikiGo(id, noHist) {
  if (!WBYID[id]) return;
  if (!noHist && WK.cur !== id) { WK.back.push(WK.cur); if (WK.back.length > 50) WK.back.shift(); }
  WK.cur = id; renderWiki(true);
  if (HOOK.sound) HOOK.sound('click');
}
function openWiki(id) {
  if (id && WBYID[id]) { if (WK.cur !== id) WK.back.push(WK.cur); WK.cur = id; }
  WK.q = '';
  showModal('wiki', `<div class="sheet panel wiki"><div class="whead"><button class="btn ghost wbk" data-wact="back" title="Back">‹</button><h2>Haulage wiki</h2><input id="wikiQ" type="search" placeholder="Search goods, buildings, mechanics…" autocomplete="off" spellcheck="false"><button class="btn ghost" data-act="close" title="Close (Esc)">✕</button></div><div class="wbody"><nav class="wnav"></nav><article class="wart"></article></div></div>`);
  renderWiki(false);
  const q = $('wikiQ');
  q.addEventListener('input', () => { WK.q = q.value; const m = $('modal'); m.querySelector('.wnav').innerHTML = wikiNavHTML(); m.querySelector('.wnav').scrollTop = 0; });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const r = wikiSearch(WK.q)[0]; if (r) wikiGo(r.id); e.preventDefault(); }
    else if (e.key === 'Escape') { if (q.value) { q.value = ''; WK.q = ''; renderWiki(false); } else closeModal(); e.preventDefault(); e.stopPropagation(); }
  });
  setTimeout(() => { if ($('modal').dataset.kind === 'wiki' && window.matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true }); }, 30);
}
function wikiAct(a) {
  const k = a.dataset.wact;
  if (k === 'back') { const p = WK.back.pop(); if (p) wikiGo(p, true); return true; }
  if (k === 'research') { closeModal(); openResearch(); return true; }
  if (k === 'build') { closeModal(); setMode('build', a.dataset.k); return true; }
  if (k === 'show') { closeModal(); glideTo((+a.dataset.x + 1) * TS, (+a.dataset.y + 1) * TS); return true; }
  if (k === 'guide') { closeModal(); const g = $('mGuide'); if (g) g.click(); return true; }
  return false;
}
function initWiki() {
  // links work anywhere: inside the wiki, in tip cards and in any panel
  document.addEventListener('click', e => {
    const w = e.target.closest('[data-wiki]');
    if (w) { e.preventDefault(); e.stopPropagation(); if ($('modal').dataset.kind === 'wiki' && !$('modal').classList.contains('hidden')) wikiGo(w.dataset.wiki); else openWiki(w.dataset.wiki); return; }
    const a = e.target.closest('[data-wact]');
    if (a && $('modal').contains(a)) { e.stopPropagation(); wikiAct(a); }
  }, true);
  document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('wcat')) WK.open[d.dataset.cat] = d.open; }, true);
}
