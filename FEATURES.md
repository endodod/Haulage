# Planned features

The working list for Little Haulage. When the user says "continue working", take the open points from the top, one agent per point.

## How to use this list

- Each point is written so one agent can pick it up alone: goal, where in the code to start, what "done" means.
- Status markers: `[ ]` open, `[~]` in progress (add the branch name), `[x]` done (add the commit).
- Points 1 and 2 are small and independent. Points from 3 on come from the 10-chapter plan in `docs/HANDOFF.md` and follow its order, so later points can depend on earlier ones (noted under "Depends on").
- Two agents must not edit the same point at once. Points that touch the same files (for example `ui.js` keyboard handling) should be merged one after the other, not in parallel.
- Run the game with `python3 -m http.server 8765` and open `index.html`. Playtests are in `tools/playtest/`. Every point adds or updates a playtest and keeps all existing ones passing. Old saves must keep loading: run `old-saves.js` after any change to the save, to buildings or to the map (default missing fields, never raise `SAVE_V` without a migration).
- **This file is the single list of everything still to implement.** Any new idea, request or improvement goes in here as a point (or sub-point) before anyone builds it. Every worker reads this file first, before starting new work, takes its next open point from here, and marks it `[~]` / `[x]`. Nothing gets built that isn't listed here, so no idea gets lost.
- Base branch for new work: `claude/project-thread-55odtt` (points 3–6 done; this file has points 14–45 and the workstreams).

---

## High priority

## ~~65. EMERGENCY bug: trucks get stuck on a road corner~~ `[x]` (user report 2026-12-14)
Three trucks jammed at a bend in a road and stopped moving (screenshot: `docs/bug-trucks-stuck-corner.png`; trucks bunched on the inside of a 90° corner next to two farms and a workshop). Find why trucks at a corner stop for good (truck-to-truck blocking/spacing, a deadlock where each waits for the one ahead, or congestion/road-wear/heavy-bridge slowdowns multiplying to zero), fix it, and add a playtest that drives several trucks through a tight corner and checks they all get through.
_Done: cause was the deadlock way-out in `updateTruck` (`sim.js`): trucks meeting at a corner or junction waited for each other, and a truck held up for 2.5 s was let through for only one frame, so it crept a fraction of a pixel every 2.5 s and looked frozen (stops of 45 to 110 s in busy corners). Now two trucks that wait for each other resolve at once (the older goes first), and any truck held up 2.5 s drives on for 1.5 s. Test `tools/playtest/traffic.js`: 5 minutes of busy traffic (turns, straight runs, U-turns) through a corner, a T and a crossing; longest stop is now under 7 s._

## ~~66. Per-resource tab in the statistics screen~~ `[x]` PRIORITY (user request 2026-12-14), done: statistics screen (`T`) has Overview / Per resource tabs; pick a good to see made, used by workshops, delivered, spoiled or lost, income and stock per day, plus the buildings that make and use it, towns that want it and deliveries per town. New daily fields in `S.hist` (`mk`, `us`, `rv`, `lo`, `st`; older days just lack them), `madeAdd` / `lostAdd` / `stockNow` in `sim.js`, UI `resStats` in `stats.js`, test in `tools/playtest/ui-qol.js`.
A new tab in the statistics screen (`T`, `stats.js`): pick a resource and see its numbers over time: made, used by workshops, delivered to towns, stockpiled, spoiled or lost, and income from it, plus which buildings make and use it.

## ~~67. Per-second rates in each building's panel~~ `[x]` PRIORITY (user request 2026-12-14)
Every gatherer and workshop panel shows its rates per second (and per day): output per second, and for workshops each input needed per second, at its current level, specialisation, research, staffing and season. So the player can work out how many farms feed one bakery and set up efficient production lines.
_Done: gatherer and workshop panels have a "Rates now, while working" block: output per second and per day, and for workshops each input per second and per day plus how many level-1 gatherers of that good it takes to feed it ("≈ 1.6 lvl-1 farms"). Counts level, yield, specialisation (big/fast/efficient), adjacency, research, staffing and season. `bldRates` / `baseGatherRate` in `sim.js`, `ratesHTML` in `ui.js`. Test in `tools/playtest/ui-qol.js`._


## ~~77. Pipelines with more than two pumps~~ `[x]` (user request 2026-12-15)
_Done: with Multi-stop Lines researched, a pump at either end of a pipeline gets "Add a stop after this one", like rail lines. Each pump pushes its queued liquid (40 a day at level 1) to the pump whose side needs it most, or to the far end when nobody asks. The pump panel shows what flows from where to where; pulses on the map run the right way. Two-pump pipelines work as before. `pipeFlow` in `network.js`, `MULTI_TYPES` in `sim.js`. Test in `tools/playtest/transport.js`._

## ~~78. Town streets: build bypasses~~ `[x]` (traffic puzzle, user request 2026-12-15)
Road tiles on or next to town land are town streets: trucks just passing through drive them at 80% speed (people, carts, market stalls); trucks delivering to or loading at that town are not slowed. Highways four-lane roads can't be built there. Through-traffic that only passes a town loses time, so routing round a town with a bypass pays off. The traffic view marks town streets; the road ghost says "town street" when a drag crosses one. Delivering into the town still has to use a street for the last tiles.
_Done (from chapter 3 and in free play): `streetMult` in `signals.js`; trucks delivering to or loading at that town are exempt. Highway and four-lane plans through streets are refused ("build a bypass"). Traffic view (M) marks streets with orange squares; the road ghost says "town street · 80% speed". Test `tools/playtest/traffic.js`. Balance note for 12: 65% was too harsh (town-hub layouts lost ~25% throughput), now 80%._

## ~~79. Priority signs at junctions~~ `[x]` (traffic puzzle)
A cheap third junction control ($20, Traffic Control): one direction is the main road. Trucks on the main road cross at full speed and never queue; trucks from the side road slow to 50% and wait while main-road trucks are on the junction. Pick the main direction in the junction panel. Cheaper than lights, better than lights when one road carries most traffic, worse when both are busy.
_Done: third button in the junction panel; the main road starts as the busier direction (traffic heat) and can be switched. Side-road trucks give way while a moving main-road truck is on or entering the junction, but nose out after waiting 4 s so they are never starved. Drawn as yellow diamonds on the main road and red give-way triangles on the side roads. `signals.js`, test `tools/playtest/traffic.js` (busy crossing: 323 trucks through vs 255–262 plain)._

## ~~80. Rush hour~~ `[x]` (traffic puzzle)
Mornings and evenings, towns of level 3+ fill their own streets and the roads within 3 tiles with local carts: those tiles count extra trucks for congestion (town level − 1: 2 at level 3, up to 5). Shown in the traffic view. Depots whose trucks must cross a town at rush hour lose time; bypasses (78) and multi-lane roads (71) help.
_Done (from chapter 3 and in free play): `rushAt` in `signals.js`, added in `congestMult` and `laneCongest`; rush hour is 6–20% and 58–72% of the day; the clock shows "· rush hour" and the traffic view marks affected roads with purple dots sized by the extra load._

## ~~81. Bug: most trucks sat idle in chapter 1 while every building was full~~ `[x]` (user, 2026-12-15)
Not a traffic regression: dispatch worked, but nothing on the map wanted the goods. Chapter 1's goal asks for 15 bricks and 15 planks, yet Millbrook only wants them from level 2 (and Ashford across the river wants planks only), so kilns and sawmills filled up, then claypits and lumber camps, and once Millbrook's bread shelf was full only one or two trucks had work.
_Done: a chapter goal can list `want` goods (ch1 bricks + planks, ch2 tools, the pie goal); until that goal is done, towns in the chapter's region take those goods as prio-2 needs up to the goal's remaining count (`goalTownNeed` in `sim.js`). Checked with a chapter 1 build (3 farms, bakery, clay + kiln, logs + sawmill, level 3 depot): before, 4 to 5 of 7 trucks sat at home from day 5; after, all 7 kept driving._

## ~~82. Chapter goals card in the top bar~~ `[x]` (user, 2026-12-15)
_Done: `placeGoal` in `ui.js` puts the card in the gap between the reputation box and the time controls (up to 460 px wide, centred in the gap). When the gap is under 300 px the old CSS placement applies._

## ~~83. One design for locked-chapter markers~~ `[x]` (user, 2026-12-15)
Town labels showed a grey "Ch2" pill, region labels a 🔒 emoji with "Chapter 2".
_Done: both draw the same grey pill with a padlock and "Chapter N" (`drawLockPill` in `render.js`)._

## ~~84. Roads only join where you drag one into another~~ `[x]` (user, 2026-12-15)
Parallel or neighbouring road tiles joined up on their own and made unwanted grids and junctions.
_Done: each road tile stores its connections (`S.rc`, a bit per direction, saved as `rc` next to `roads`). A drag links each pair of tiles along its path, so a road only joins another where you drag into or across it; dragging over existing roads (no new tiles) links them for free. Building entrances: see 93. Bulldozing a tile drops its links. Routes, networks, junctions (69), one-way checks (72), lane drawing (71), junction signs, tolls and weak bridges all use `roadLink` (sim.js). The road planner no longer detours onto nearby roads (existing road costs 0.9 instead of 0.4). Old saves without `rc` connect all neighbouring roads as before. Test `tools/playtest/roadconn.js`._

## ~~85. Town panel shows shelf stock and how fast the town eats~~ `[x]` (user, 2026-12-15)
So it's clear why trucks park when a town is stocked: each wanted good shows "9/12" (on the shelf / shelf size) and "−4.8/d" (eaten per day, with festival and winter-coal factors), the Wants heading says the shelf size, and a line explains that trucks only bring more when there is room.
_Done: `townEatDay` in `sim.js`, Wants rows in `ui.js` (inspector), `.v.shelf` / `.v.eat` CSS in `index.html`._

## ~~86. Right-click closes menus~~ `[x]` (user, 2026-12-15)
Right-clicking anywhere closes the topmost open thing, one layer per click, the same as Esc: statistics, ledger, research, fleet, event log and other sheets, the menu, the problems list, the build selection (the whole flyout at once), road/demolish tools, then the inspector. Text fields keep the browser menu; a right-drag on the map still pans.
_Done: `closeTopUI` in `ui.js`, used by Esc, right-click on the map and a window `contextmenu` listener. Esc now also closes the problems list. Test `tools/playtest/ui-close.js`._

## ~~87. Problems list grouped by priority~~ `[x]` (user, 2026-12-15)
_Done: the list has Urgent / Needs attention / Minor sections. Urgent: not connected to a road, no depot on the network, fires, cave-ins, depleted, neglected towns. Needs attention: towns short of goods, waiting for inputs, busy depots, spoiling, breakdowns, junctions, worn roads. Minor: storage full, warehouse full, depot full (all trucks busy), seasonal rests, idle trucks. The badge counts only the first two. `collectProblems` / `renderProblems` in `qol.js`. Test `ui-close.js`._

## ~~88. One chapter goal per task~~ `[x]` (user, 2026-12-15)
_Done: chapter 1's "Deliver 15 bricks and 15 planks" is now two goals with their own progress and hints (it was the only combined goal). Older chapter 1 saves get their goal ticks shifted (`g1s` flag in `deserialize`). Test `ui-close.js`._

## ~~89. Remove tool: draw the selection as one shape~~ `[x]` (user, 2026-12-15)
Dragging the remove tool marked every tile as its own rounded square.
_Done: `tileRegion` in `render.js` fills the selected tiles without gaps and outlines only the outer edges, so a drag shows as merged blocks. Used for the road drag selection and the belt hover in remove mode._


## ~~90. Tip card redesign~~ `[x]` (user, 2026-12-15)
The tip card bottom left looked jumbled: clipped at the left edge, buttons wrapping onto two lines ("Read more", "Skip chapter tips"), crowding the minimap.
_Done: new layout in `tips.js` / `index.html`: 💡 icon with the chapter label and title, × to turn tips off, progress dots (1 / 8), "Read more" and "Skip all" as small text links and one Next / Got it button; nothing wraps. The card measures the minimap and sits 10 px above it (and beside the contracts list when that is open). Test in `tools/playtest/tips.js`._

## ~~91. Goals card starts collapsed~~ `[x]` (user, 2026-12-15)
The chapter goals card in the top bar showed every goal by default. It should start collapsed, showing only the next goal, with expanding as an option.
_Done: `goalCollapsed` starts true; the card shows the progress bar and the next open goal plus "Show all n goals ▾"; a click expands it ("Show less ▴"). The choice is kept in localStorage (`lh_goalOpen`). Test in `tools/playtest/tips.js`._

## ~~92. Contracts card top right~~ `[x]` (user, 2026-12-15)
The contracts card sat bottom left, in the same corner as the tip card, and pushed it around.
_Done: `#contracts` now sits top right under the top-bar buttons, 320 px wide like the building panel. When it is open, the building panel moves down by its height (`--conH`, set by `contractsLayout` in `tips.js`), so they never overlap. The tip card always stays bottom left above the minimap. All tips (chapter and first-time) use the same card. Test in `tools/playtest/tips.js`._

## ~~93. Building entrances join only the road you pick~~ `[x]` (user, 2026-12-15, follow-up to 84)
A depot entrance between two roads joined both; the player wants to drag from the entrance up so it only uses the upper road.
_Done (sim.js, ui.js): entrances follow the point 84 rule, no more automatic links. A new building joins the road next to its entrance only when there is exactly one; with several it joins none and a toast says to drag from the entrance. Dragging from an entrance onto a road it already joins makes that road its only connection (`entOnly`). Town and village entrances are linked to their street. Saves from point 84 (have `rc`, no `rcv`) link entrances to every road next to them, as before. Test `tools/playtest/roadconn.js`._

## ~~94. Bridges look like bridges~~ `[x]` (user, 2026-12-15)
Road tiles over water looked like plain road.
_Done (`bridgeUnder`, `bridgeDeck`, `bridgeRails` in `render.js`): a deck drawn over the road, wooden planks (long bridges before Stone Bridges) or stone slabs, railings with posts on both sides and end posts at the banks, a shadow on the water and a pier with a ripple every other tile. A junction on water is a square platform. Highways keep their asphalt on the deck. Screenshot `screens/bridges.png` in the project files._

## ~~95. Road is a dock category~~ `[x]` (user, 2026-12-15)
Road was one tool in the dock; the user wants it to be a category like Gather and Produce, with every road and traffic tool in it.
_Done (ui.js `ROAD_TOOLS`, `roadCards`, `pickRoadTool`, `jctlClick`; render.js jctl hover): Road (or Q) opens road mode and an item bar with Road, Highway, 4-lane road, Fast lane, One-way, Roundabout, Traffic lights and Priority sign, each with a picture, cost and a short line; locked items show their research. Road kinds set what a drag builds (the hint bar buttons and Shift / Ctrl / Alt shortcuts still work). Junction controls switch to a junction tool: all junctions are marked, the one under the cursor glows green, a click builds the control there (another control is replaced, the same one opens the junction panel). In road mode a click on a junction still opens its panel. Test `tools/playtest/roadcat.js`. Screenshot `screens/road-category.png` in the project files._

## ~~98. Clean production ratios~~ `[x]` (user, 2026-12-15)
"Make production values clean so one wheat field feeds exactly one bakery; for others 1:1, 1.5:1 or 2:1, just clean numbers so you can plan nicely."
_Done (`data.js`, `sim.js`, `chains.js`, `ui.js`, `wiki.js`): every gatherer makes 1 good every 3 s (silver mine 9 s); every workshop takes 6 s (clockmaker and jeweller 9 s, charcoal burner 12 s). So at equal level 1 farm feeds 1 bakery, 1 coal mine feeds 2 smelters, 2 linen mills feed 1 ropewalk, 2 smelters feed 3 clockmakers (helpers `supplierOf`, `feedRatio`, `feedText`). Deposit size no longer changes output (`depYield` is always 1, old saves too), Machinery is now +25% like Better Tools, and the Fast specialisation is +50% like Big, so levels, research and specialisation keep the ratios. Winter, missing workers, the adjacency bonus (+15%) and Efficient still shift them on purpose. The workshop panel shows "At equal level: 1 Farm feeds 1 Bakery", and the wiki's Workshops article has a "Fed by" column. Prices of goods whose output per building changed: bread 16, bricks 18, planks 17, fish 10, coal 9, water 6, peat 6, honey 18 (income per building about the same or a bit higher). Test `tools/playtest/ratios.js`._
Campaign bot before/after (same script, one run each, so noisy): ch 1–4 the same speed with $400–1,400 more money and more deliveries; ch 5 took 25 days instead of 14; ch 6–8 end $3,000–9,000 lower; ch 9–10 both runs fail the same way as before. The bot still builds farms and workshops in the old counts, so it now has extra gatherers and slightly slower workshops (bakery, kiln, sawmill went 5 s → 6 s). Worth a look in the next balance pass (12).

## ~~99. Gatherers need 3 of 4 tiles on their deposit~~ `[x]` (user, 2026-12-15, follow-up to 98)
"Placing a gatherer on a one-resource tile seems a bit odd. It has to have 3 out of 4."
_Done (`depNeed` in `sim.js`, used by `canPlace`): a land gatherer needs 75% of its footprint (3 of 4 tiles) on its deposit, otherwise it is refused with "Needs 3 of its 4 tiles on the wheat field (has 2)". The placing tooltip shows "n tiles of 3 needed". Fisheries still only have to touch 2 shoal tiles. Output stays fixed (98). Gatherers already built in old saves on 2 tiles keep working. Every deposit type still has 3-tile spots in every region (checked on the campaign map). Wiki Gatherers article updated. Test `tools/playtest/ratios.js`._

## ~~100. Flow per minute for every resource in the statistics screen~~ `[x]` (user, 2026-12-15)
"On statistics clear overview per resources how many per minute produces and how many fabricated into other and how many deliver to towns."
_Done: the Per resource tab of the statistics screen (`T`) opens with a "Flow per minute" table, one row per good: made, turned into other goods by workshops, delivered to towns, spoiled or lost, and what is left over (plus piles up, minus comes out of stock). Rates are averaged over the chosen range plus today so far (1 game day = 1 minute at normal speed). Clicking a row picks that good for the charts below. `flowRates` / `flowTable` in `stats.js`, test `tools/playtest/ui-qol.js`._

## ~~101. Simpler Survey Office~~ `[x]` (user, 2026-12-15)
"Survey office does not need an entrance and no storage, upgrade only affects speed and range of discovery."
_Done (`events.js`, `sim.js`, `ui.js`, `data.js`, `wiki.js`): the Survey Office has no entrance (flag `noEnt`, like tree belts), so it needs no road and can stand anywhere. Its upgrade line no longer mentions storage: level 2 and 3 survey 16 and 20 tiles (from 12) and work 50% / 100% faster. An upgrade after the survey is done carries on outwards to the new radius. `b.prog` now counts surveyed radius in units of 12 tiles, so old saves keep working. Test `tools/playtest/world-events.js`._
## ~~102. Every speed bonus keeps the clean ratios~~ `[x]` (user, 2026-12-15, follow-up to 98)
"Having gatherers a 25% bonus and workshops 30% unbalances the clean numbers, no?"
_Done: the Machinery research text still said 30% (the game already used 25% since 98); it now says 25%. The adjacency bonus (27) now speeds up both the workshop and the supplier right next to it by 15% (`adjBonus` in `chains.js`), so the pair keeps its ratio. Remaining shifts on purpose: winter, missing workers, the Bumper harvest event, Efficient, and the time between researching Better Tools (ch. 1) and Machinery (ch. 2), when gatherers run 25% ahead. Test `tools/playtest/ratios.js`._

## ~~103. More train upgrades~~ `[x]` (user, 2026-12-15, follow-up to 97)
"Also add more train upgrades", in the same spirit as the depot levels 1 to 5 (capacity, speed, loading).
_Done (`data.js` `STA_LV`, `sim.js` `staSpeed` / `staLoad`, `ui.js`, `wiki.js`): train stations now go to level 5 (level 4 costs 4× the price, level 5 6×, like depots). Capacity: a train carries ×2.5 / ×3 once every stop on its line is level 4 / 5 (12 → 30 / 36, with Express 45 / 54). Speed: trains run 15% / 30% faster once every stop is level 4 / 5. Loading: a train stops 30% / 50% shorter at a level 4 / 5 station. New research **Steel Rails** (ch. 7, $2,800, needs Express Trains): trains 25% faster. The upgrade line, the station panel ("runs 15% faster (every stop level 4)") and the wiki (Upgrades, Lines) explain it. Docks, harbours and other stops stay at level 3. Production ratios are untouched. Test `tools/playtest/train-levels.js`._

## ~~104. Clean numbers for every good, and a minimum for fisheries~~ `[x]` (user, 2026-12-15, follow-up to 98/99)
"Check all goods, things like fish don't have clean numbers, and no minimum tile for placement."
_Done: every recipe ratio was already clean (all 41 workshop inputs are 1:2, 1:1, 2:1 or 2:3), but the panels showed rates like a fishery 25 a day and a pie kitchen 13 a day, because Better Tools and Machinery were +25%. They are now +20% (`TOOL_BONUS` in `data.js`), so a gatherer makes 24 a day (every 2.5 s) and a workshop 12 a day (every 5 s), 36 / 18 at level 2 and 48 / 24 at level 3. The adjacency bonus is now +25% (was +15%), so a pair next to each other with research runs exactly ×1.5 (30 / 15 a day). Fisheries now need to touch 3 shoal tiles (was 2), like the 3 of 4 rule for land gatherers; the placing tooltip shows "n tiles of 3 needed" and the refusal says how many it touches. The Valley, Harbour Coast and Crown Coast still fit 4 / 4 / 2 fisheries; Eastmoor's few 2-tile spots are gone. Fisheries already built keep working. Test `tools/playtest/ratios.js`._
## ~~105. Way more town levels, and growth needs variety~~ `[x]` (user, 2026-12-15)
"Also add way more levels to towns as I just maxxed the first town with just 3 resources." (Millbrook reached its top, level 4, on bread, bricks and planks.)
_Done (`endless.js`, `sim.js` `deliver`, `ui.js`, `wiki.js`): towns now grow up to level 12 in the campaign (`TOWN_MAX`, Kingsport too) and 15 in free play (`ENDLESS_MAX`, was 12). Every level past a town's old top adds one more wanted good from its luxury list (`endlessExtra`), gives 6 more workers and a bigger shelf. Growth points past the table now rise 50% a level instead of 60% (`LVL_GROW`), so the climb stays cozy: 700 / 1,050 / 1,580 / … / ~12,000 for level 12. Variety gate (`growNeed`, `growHave`, `growReady`): a level-L town only levels up with L different wanted goods on its shelves. Below its old top, goods you can't make yet don't count (early chapters unchanged); from the old top on, every wanted good counts, so research and new chains are what let big towns grow. While it waits, growth points stop at the bar's end, a toast says so once per level, and the town panel shows "Variety: 3 / 4 different goods in stock". The free-play goal "Every town grown big" still asks for the old tops (4, Kingsport 5). Test `tools/playtest/town-levels.js` (and the endless check in `transport.js`)._
Balance (for 12): check campaign towns reach levels 5–8 at a cozy pace and that the higher consumption (eat rate grows with level) doesn't starve chains built for level 4.

## ~~106. Every fish shoal can take a fishery again~~ `[x]` (follow-up to 104, found 2026-12-15)
After 104 a fishery must touch 3 shoal tiles, but 4 of the 9 shoals on the campaign map (two in the Lakelands, one in Eastmoor, one in the south) had no shore spot that touches 3, so no fishery could be built there.
_Done (`world.js`): shoals are generated 1.6 tiles wider, so every shoal now has 2 to 11 shore spots that work. Fisheries already built in old saves keep working. Test `tools/playtest/ratios.js` checks every shoal._

## ~~107. Range rings for road crews and watch posts~~ `[x]` (user, 2026-12-16)
"Range indicator for road guards and road crews." Show the area a Road Crew repairs and a Watch Post guards, both while placing one (ghost) and when one is selected, with the road tiles it covers highlighted. Other crews / posts show their areas faintly while placing, so gaps are easy to see.
_Done (`harder.js` `rangeBox` / `drawRangeBox` / `drawRangeRings`, called from `drawGhosts` in `render.js`): a dashed square in the building's colour (orange crew, blue watch post) with a label "… within N tiles" and the covered road tiles tinted, both on the placing ghost and on a selected one (crew range grows +2 per level). While placing, the ones already built show their squares faintly. Wiki articles mention it. Test `tools/playtest/range-live.js`._

## ~~108. Statistics in per-day units~~ `[x]` (user, 2026-12-16)
"Statistics in per day measurement." The flow table (point 100) and the top bar income say "per minute"; switch them to per day (1 game day = 60 game seconds, so the numbers stay the same but no longer depend on game speed wording).
_Done: the flow table is "Flow per day" (average over the shown days, or estimated from today so far), the top bar income says "/ day". Test `range-live.js`, `ui-qol.js`._

## ~~109. Open panels refresh live~~ `[x]` (user, 2026-12-16)
"Pages such as statistics refresh every 2nd or so." Statistics and Ledger only change at the end of each day. Add today so far as a live entry that updates about every second, without resetting the scroll position or replaying the pop-in animation.
_Done: `statDays()` in `stats.js` ends with a live "Today so far" entry (`liveDay()`), so every chart, total and the flow table move each second; the road score's per-day loss uses whole days only. The Ledger has a live "Today so far" card. Both use `liveSheet()` (`ui.js`), which keeps the `.sheet` element and scroll positions on refresh (same fix as the fleet panel). Test `range-live.js`._

## ~~110. Breakdowns and broken roads as important warnings~~ `[x]` (user, 2026-12-16)
"Add truck breakdown and broken roads etc as important warnings." Breakdowns only showed as a ⏳ "needs attention" line on the depot, and worn roads as a minor-looking line. Make them Urgent in the problems list with their own icons: broken-down trucks and line vehicles (🔧, per depot / line), roads blocked by rocks (🪨, jumps to the tile), badly broken roads (worn past 90%, uncovered by a Road Crew), mountain roads closed by avalanche or blizzard. A toast when a vehicle breaks down (at most one every few hours, logged under Losses and jumping to the spot), "old trucks will break down soon" as a needs-attention line, and the problems button pulses red while anything urgent is open.
_Done: the problems list now puts these under Urgent: 🔧 broken-down trucks (per depot, with the count) and line vehicles (per station), 🚧 broken roads (worn past 90%, `WEAR_BROKEN` in `harder.js`, no Road Crew), 🪨 roads blocked by rocks, 🏔/🌨 mountain roads closed by avalanche or blizzard. Road entries jump to the tile (`tile` on a problem, `data-tile` in `qol.js`). Worn roads below 90% stay Needs attention, plus one line for old trucks (over 30 days) pointing at the depot with the oldest. A breakdown shows a red toast (`breakToast` in `sim.js`, at most one per 6 game hours, logged under Losses with the exact spot). The problems button pulses red while anything is urgent. Wiki breakdowns and wear articles updated. Test `tools/playtest/warnings.js`._

## ~~111. One colour for depots, one for warehouses, with numbers~~ `[x]` (user, 2026-12-16)
"Truck depots one colour and warehouses all another, no random colours for each, give them #1 numbers instead." Done: every depot (and its trucks) is blue (`DEPOT_COLOR`), warehouses keep their teal roof. Each depot and warehouse gets the lowest free number of its kind (`b.num`, `nextNum`, saved; a removed one's number is reused), shown as a small "#N" tag on the map (`drawNumTags`) and in the panel title, hover tip, fleet panel, truck panel and remove toast (`bNum`). Test `tools/playtest/numbers.js`.

## ~~112. Workers overview~~ `[x]` (user, 2026-12-16)
"Add a worker screen to see range of each town and how many are where employed." A Workers tab in Statistics (T): one row per town with its workforce, how many are employed and free, and which buildings they work at (and how many at each), plus the buildings that are short of workers. Show on map: selecting a town draws its worker range (the `WORK_R` circle) with lines to the buildings it staffs; placing a gatherer or workshop shows every town's range faintly, so it is easy to see where staff can come from. Updates live like the rest of Statistics.
_Done (`workers.js`; `assignWorkers` in `econ.js` now also stores `b.wby` = workers per town): Statistics (T) has a Workers tab with an All towns card (workers, employed, free, jobs, buildings short), a Short of workers list (speed, or "no town within 40 tiles") and a Towns table (level, workers, employed with a bar, free, and "Works at": building kinds with how many people each), live every second. Clicking a town or building glides the map there and selects it. A selected town draws its 40-tile worker range (green dashed circle), lines with head counts to every building it staffs and a label "👷 10 of 12 employed"; a selected gatherer or workshop shows the towns its staff come from; placing one shows every town's range faintly. The town panel links to the tab. Test `tools/playtest/workers.js`._

## ~~113. Lag when zooming out on a big map~~ `[x]` (user, 2026-12-16)
"Also performance issues when zooming out." Measured on the big free-play save (`tools/perf/big-save.js`: 11 towns, 157 buildings, 154 trucks, 1,336 road tiles) with `tools/perf/zoom.js` (frame times at 7 zooms plus a mouse-wheel zoom out and in; `--flush` forces the canvas to paint after each draw call, so pixel work counts too) and `tools/perf/prof.js` (CPU profile of a zoom). Before: about 30 ms a frame at every zoom, worst frame 80–100 ms when zooming out across a terrain level.
_Done (`render.js`): roads are cached per 40×40 chunk and only visible chunks are stroked (zoomed in), and below zoom 0.6 they are baked into the terrain composites with the trees (`drawRoadChunks`, per-chunk road signature so only changed chunks rebuild); composite trees are batched into a few fills (`drawTreesBatched`); at most 1–2 composites are rebuilt a frame, the rest show an older composite or draw their roads and trees live until their turn (`compBudget`, `compMissing`); houses below the icon zoom are 3 plain rectangles; between the icon zoom and 0.6 each building is drawn from a sprite repainted every 6th frame (`drawBuildingSprite`); `shade()` is memoised. After: worst frame while zooming out 79 → 14–20 ms (headless Chromium, no GPU), roads 6–9 ms → 0 when zoomed out, buildings at zoom 0.34–0.45 7–8 → 3.5 ms, far houses 5 → under 1 ms. Looks unchanged (compared screenshots with `tools/perf/shots.js`). Left: terrain image drawing (~6 ms in software, cheap on a GPU) and shore foam at zoom 0.4–0.6 (~3 ms) are the biggest remaining costs._

## ~~114. Contracts card expandable~~ `[x]` (user, 2026-12-16)
"make contracts expandable." The contracts card (top right) showed every contract and offer in full and grew tall.
_Done (`renderContracts` in `ui.js`, CSS in `index.html`): the card starts collapsed. The header shows "Contracts · 2 active · 1 offer" and "All ▾" / "Less ▴". Collapsed, each contract is one short row (good, delivered/needed, town, time left, thin progress bar, 🚑/📜 marks) and each offer one short row with its reward and small ✓ / ✕ buttons. A click on a short row expands just that one (▴ folds it back); the header expands all, kept in localStorage (`lh_conOpen`). Progress bars in the card now show their track. Wiki contracts article mentions it. Test `tools/playtest/contracts-fold.js`._

## ~~115. Goods crates pile in a sensible spot~~ `[x]` (user, 2026-12-16)
"fix goods stacking consistently on the same space in the building." Stock crates were placed from the entrance tile with one fixed offset, so on every building they sat on the same side, over the drawing (kiln bricks, workshop doors) or even off the building's edge.
_Done (`render.js`): `crateSpot` / `findCrateSpot` paint each building's drawing once next to its bare lot and put the pile where it covers the least of the drawing, trying pile shapes 3×3, 4×2, 3×2, 2×3, 5×2, 6×2, 4×3 (full stock stacks in layers); cached per kind, size and facing. Gatherers get a clear yard; workshops get a low pile in front of the wall beside the door. The front row fills first and the pile is drawn back to front. Test `tools/playtest/crates.js`._

## ~~116. Separate input and output entrances for workshops~~ `[x]` (user, 2026-12-16)
"i would want that fabricators have an input and output possible on 2 roads, but 1 should still be possible." A workshop keeps its one shared entrance by default. Optionally it gets a second entrance (an exit) on any free tile along one of its sides, which can join a different road. With an exit, trucks bringing inputs use the entrance and trucks collecting outputs use the exit. Keep the entrance logic reusable (helpers for "which tile does a truck use for this building and side"), since truck routes may build on it later.
_Done (`sim.js`, `ui.js`, `render.js`, `wiki.js`): a workshop's panel has an Entrances section: "Add a separate exit" (free), then click a free tile along a side of it (green tiles show where it can go; corners and the entrance are refused). With an exit, deliveries go to the entrance (green arrow) and pick-ups to the exit (orange arrow); each joins roads like an entrance (auto-join if exactly one road touches it, else drag). The two can be on different road networks: the workshop counts as on both (`netBuildings`), and depots on either serve it. "Move exit" and "One shared entrance" change it; trucks already on their way are re-routed. A disconnected exit shows "Connect the exit to a road". Saved (`ent2`). Reusable helpers for truck routes: `entFor(b, 'in'|'out')`, `netFor`, `field(b, side)`, `pathTiles(from, b, side)`, `onNet`, `entsOf`. Wiki page "Workshop entrances and exits". Test `tools/playtest/exits.js`._

## ~~117. Truck routes with area stops~~ `[x]` (user, 2026-12-16)
"i want some kind of product line setup, so i can setup from farm to bakery to depot and trucks drive this route take wheat bring to most needing bakery, take bread and bring to depot" · "can i set up like all bakeries in this area". A **truck route** is an ordered loop of stops, e.g. Farm → Bakeries → Warehouse. A stop is one building, a hand-picked group (Shift+click) or an **area** dragged as a box on the map that covers every building of a chosen kind inside it, including ones built there later. At each stop trucks first drop what the stop takes, then pick up what a later stop takes; each stop shows its drop and pick-up goods, which can be switched off. In a group the truck drops at the member that needs the good most and loads where most is ready, waiting a little for a decent load. Trucks come from one depot (the route's depot, a number set with − / +); the rest of that depot's trucks keep the normal free job logic. A routes panel lists every route with its trucks, throughput per day and starving stops. Respects separate workshop exits (116: drop at the entrance, load at the exit). Wiki article.
_Done (`routes.js`, hooks in `sim.js` `tick` / `arrive` / `updateTruck` / `afterDrop` / road-change reroute, `ui.js`, `qol.js`, `render.js`): key **G** (or Menu → Truck routes, or **New route from this depot** in a depot panel) lists routes (stops, trucks, goods per day, starving stops). Editing: click = next stop, Shift+click = add to / take off the last stop, drag a box = area stop (kind chips: the kinds inside, or Any; buildings placed there later join), click a depot = its trucks drive it. Stops can be moved ↑ ↓ and removed; each shows ⬇ drop and ⬆ pick-up goods (`rtPlan`: a stop loads what a later stop takes, never what the route drops there), click to switch off. Trucks: − / + of the depot's trucks (`R.n`); extra trucks return to free jobs, a free truck finishing a job joins a route that is short. Drops go to the neediest member (needs() priority and fill, reserved with `resIn`), loads where most is ready, waiting up to `RT_WAIT` 12 s at a producer for a half load; a truck with nothing to do on the whole loop waits at the depot 4 s. Map shows numbered stops, area boxes, arrows between stops and rings on route trucks. Truck panels say what a route truck is doing. Saved (`routes`, ids remapped on load). Wiki page "Truck routes". Test `tools/playtest/routes.js`._

## ~~118. Cozier look~~ `[x]` (user, 2026-12-16)
"upgrade overall graphics and make game look better overall and more cozy". Builds on 45 (all done). Must not slow the zoomed-out view (113): anything per-tile is baked into the terrain or the road/composite caches; live effects only when zoomed in. Screenshots: `tools/perf/cozy-shots.js prefix [port]` (close, mid, far, forest, morning, dusk, night on the big save).
- ~~118.1~~ `[x]` **Meadow colours.** Slow patches of richer green and warm golden grass, and a darker, cooler floor under forests, baked into the terrain (`shadePx`, per-tile `mwV`/`mgV`/`treeV` read with one shared bilinear lookup `S3`, so painting costs ~4% more instead of ~30%).
- ~~118.2~~ `[x]` **Fuller trees.** Broadleaf crowns from three lobes over a shaded base with a lit top and a trunk, the odd apple or blossom up close; pines with three tiers. One shape list (`treeShapes`) used live and in the composites; live trees below zoom 1 are batched by layer (fewer fills than before).
- ~~118.3~~ `[x]` **Softer roads.** Warm stone paving instead of near-white, a soft verge shadow along every road, wheel ruts on dirt roads (`drawRoadChunks`, so baked into the zoomed-out composites); roundabouts match.
- ~~118.4~~ `[x]` **Homely towns.** Chimney smoke curls from houses with chimneys (drawn from the clock, no particles), plain and L-shaped houses and cottages get windows with flower boxes, the next 10 free plots at the town's edge are vegetable patches, fruit trees with a hedge, or flower beds (`drawGarden`), and every house shows warm lit windows at night.
- ~~118.5~~ `[x]` **Golden hour.** A warm golden morning and a soft peach sunset that runs into the night's blue (`drawSunTint`, two screen fills, only at those times).
- ~~118.6~~ `[x]` **Little life.** Butterflies over open grass (zoom > 0.7) and three flocks of birds with shadows (zoom > 0.35), by day and not in winter (`drawCritters`). Ducks left out.
- ~~118.7~~ `[x]` **Warmer building details.** Window glass gets a highlight when zoomed in; house windows get flower boxes (`hwin`).

## ~~119. Build every town but the first with resources~~ `[x]` (user, 2026-12-16)
"make it so you have to build each town with ressources besides the first one". At the start only the first town (Millbrook; a challenge's home town) stands. Every other town begins as a town site and is founded once the player delivers its building materials (planks, bricks and a regional extra such as bread, coal, tools or glass), reusing the village-site mechanic. Keep it cozy: settlers pay for the materials, founding goods count for chapter goals, a site's settlers already staff buildings in range (workers within 40 tiles), and every campaign chapter must stay winnable (campaign playtest).
_Done (`data.js` `TOWNS[].found`, `econ.js`, `sim.js`, `extras.js`, `wiki.js`, `tips.js`): `newGame` makes every base town but `TOWNS[0]` a site (`makeTownSite`); a challenge founds its home region's town (`foundVillage(b, true)`). Founding lists: 10 planks + 10 bricks + 5 of a regional good (bread, tools; Frostholm and Silverdale 10 coal + 5 bricks; Kingsport 15/15 + 5 glass + 5 tools). Sites ask for these at priority 3.5 (above a short town), pay the usual price, count in `stats.del` / `tg` / `town` (chapter goals like "deliver 15 planks" or "supply Ashford"), and an open site had `SETTLERS` = 12 workers (removed in 120). A founded town starts at level 1 with half the points to level 2 (`FOUND_PTS`) and half-stocked first wants. Chapters with a site get `FOUND_DAYS` = 6 more days (chapter 1: 3), and their intro says what founding takes. Sites are skipped by the daily shortage check, winter coal check, rival and relief convoys; village spawning ignores town sites. Panel title "Town site", wiki article "Founding towns", first-time tip. Tests: `tools/playtest/founding.js`; other tests call `H.foundAll()` (lib.js). Campaign bot: chapters 1–4 on time (13/33, 15/34, 15/36, 24/36 days; before 11, 13, 12, 17), each site founded within 4–7 days of its chapter._

## ~~120. Campsites give no workers until founded~~ `[x]` (user, 2026-12-16)
"campsites shouldnt provide workers i meant". Since 119 an open town site had 12 settler workers; now a site supplies none until it is founded.
_Done (`econ.js` `b0` / `workersOf`, `wiki.js`, `tips.js`): a site counts like a closed town for workers, so gatherers and workshops that only a camp reaches run at half speed until it is founded; the site panel, the Founding towns and Workers wiki articles and the town-site tip say so. Test `tools/playtest/founding.js`._

## ~~122. Rotated buildings drawn upside down~~ `[x]` (user, 2026-12-16)
"fix weird rotation graphics": a mirrored truck depot with its entrance facing east or west was drawn flipped top to bottom, blue roof under the grey wall, next to normal depots.
_Done (`render.js` `drawBuilding`): the point 95 mirror now only flips a building left to right, and only when its entrance faces north or south; with an east or west entrance the drawing stays as it is (the mirror just moves the entrance). `block()` keeps its drop shadow on the usual side when flipped (`FLIPX`). Test `tools/playtest/mirror-look.js` (all 65 kinds; pass a path to save a picture of every facing)._

## ~~121. Full refund when removing things~~ `[x]` (user, 2026-12-16)
"100% refund". Removing a building, road, belt, line, loop leg or junction control gives back everything that was actually paid for it (build price, upgrades, refits), not half. No money from things you never paid for: free town streets, entrance tiles left behind by a removed building, free placements. Update the remove tool hint, the demolish button and the wiki.
_Done: `REFUND = 1` in `sim.js`. Buildings refund `b.spent`; road tiles refund `roadPaid(i)` (tile + highway / four-lane / fast-lane upgrades), with `S.roadFree` marking tiles that came free (`freeRoad`: town streets, entrances, exits; older saves rebuild it on load); belts and lines track `paid` (saved; older saves count the full cost); removing a line stop pays back its dropped legs and charges the new joining leg; unlooping pays back the loop leg; junction controls store `paid` and refund on removal or when the junction disappears. Remove tool hint, demolish and remove-line buttons show the refund; wiki page `removing` plus a line in `roads`. Test `tools/playtest/refund.js`._

## ~~123. Truck routes use every truck of their depot~~ `[x]` (user, 2026-12-16)
"auto set truck routes to max trucks available per depot and update if depot trucks amount increases." _Done (`routes.js` `rtTrucksFor`): new routes start on **All** (`R.max`): every truck of the depot, and the new ones when the depot is upgraded. Several All routes on one depot share its trucks evenly (after any fixed-number routes). − sets a fixed number, + back up to the total or the **All** button returns to All. Routes list shows "(all)". Test `tools/playtest/routes.js`._

## ~~124. Progress survives game updates~~ `[x]` (user, 2026-12-16)
"host it locally so new changes dont reset my progress everytime". Saves live in the browser per address, so a new deploy URL starts empty. Also, a save that fails to load is silently replaced by a new game 15 s later.
- A start script for Windows that always serves the game at http://localhost:8765, so every update uses the same saves, without stale cached files.
- A save that can't be loaded is kept and can be opened again after a fix, never overwritten.
- A playtest that loads saves made by older versions, so an update that breaks them is caught before it is merged.

_Done: `start.bat` / `serve.py` (fixed port, `no-store`, 127.0.0.1 redirects to localhost because it has its own saves). `sim.js` `rescueKeep` / `rescueOpen`: a save that fails to load goes to `little-haulage-rescue`, the welcome screen says so, and Menu → Open rescued save swaps it with the current game. Saves from 2026-12-15 on were checked to load in full. Test `tools/playtest/old-saves.js` with real old saves in `tools/playtest/saves/`._

## ~~125. No chapter replay button, no Restart chapter, no chapter time limit~~ `[x]` (user, 2026-12-16)
"on chapter end there is a bugged kinda covered replay chapter button, remove it and remove that option in burger menu aswell. remove time limit per chapter"
_Done: the timelapse (43) is gone: no ▶ Replay button on the chapter-end screen, no daily minimap frames (`extras.js`; the old `haulage.timelapse` key is cleared on load). Menu → Restart chapter is gone (`index.html`, `ui.js`); losing all reputation still offers Retry chapter. Campaign chapters have no time limit: no −10 reputation and no "8 more days" when the old deadline passes (`dayTick` in `sim.js`). `C.days` / `S.deadline` stay as the chapter's par time for the Early star only; the goals card shows "day N" (hover: days for the Early star), the chapter screen says "No time limit". Challenges keep their day limit. Wiki, tips and the welcome text no longer mention deadlines. Tests in `tools/playtest/extras.js` (125 checks replace the 43 check); the timelapse check in `loops-replays.js` was removed._

## ~~126. Remove tool: drag a box to clear a whole area~~ `[x]` (user, 2026-12-16)
"make delete tool dragable so i can select entire areas". In remove mode, dragging draws a box; on release everything inside is removed (buildings touching the box, belts, road tiles), with the usual full refund and one summary toast. Shift-drag removes only roads. A plain click still removes the one thing under the cursor. Towns and town sites stay.
_Done (`ui.js` `dozeArea` / `dozeApply`, preview in `render.js`): a left-drag in remove mode draws a dashed red box; buildings touching it, belts with a tile in it and road tiles in it light up, with a label like "2 bldg · 1 belt · 12 road · +$1,055". Release removes them all (entrance stubs go with their building), one sound and one toast. Shift (at any point in the drag) takes roads only. A click removes one road tile, building or belt as before. Map panning in remove mode is right-drag. Hint bar and wiki page `removing` updated. Test `tools/playtest/remove-area.js`._

## ~~127. Fleet health and quick repair~~ `[x]` (user, 2026-12-16)
"also add to fleet screen a health indicator and quick repair button for each fleet"
_Done: each truck has a health figure (`vehHealth` in `sim.js`): 100% when new, 50% when breakdowns start (30 days, 20 with the Worn fleet hardship), 0% when they are at their most often 40 days later. The Fleet panel (F) has a Health column per depot (average of its trucks, green / amber below 50% / red below 25%, 🔧n for trucks broken down now) and a 🔧 Repair button that renews that depot's trucks without closing the panel. Repairing now pays for the wear only (`renewTruckCost`: $60 × (1 − health) per truck, so a worn-out truck still costs $60); the depot panel's button is "Repair all trucks" with the same price and shows fleet health. Wiki breakdowns article updated. Line vehicles (trains, ships) are not in the fleet panel and keep their station-panel renew. Test `tools/playtest/fleet-health.js`._

## ~~128. Research that ends recurring problems~~ `[x]` (user, 2026-12-16)
"add a research option for all reoccuring problems such as bandits, roads breaking down, trucks breaking down so at the end you can really fully automate everything without having to worry about anything". One research topic per recurring problem, each a chapter after the problem shows up, so a late-game company runs with no upkeep chores. Already covered: Snow Ploughs (winter), Stone Bridges (heavy loads), Cold Storage / Refrigerated Trucks (spoiling). New: Pit Props (ch 2, no cave-ins), Levees (ch 3, no spring floods), Fleet Servicing (ch 4, vehicles never wear out or break down), Asphalt Roads (ch 5, needs Paved Roads, roads never wear), Mountain Defences (ch 6, no rockfalls, avalanches or blizzards closing roads and cable cars), Fire Watch (ch 7, no wildfires), Road Patrols (ch 8, no bandits), Weather Charts (ch 9, no storms at sea or spring tides). Researching one also ends that problem where it is happening now. Wiki articles name the cure.
_Done: eight topics in `RESEARCH` (`data.js`); `CURE` / `cured()` in `sim.js` map event types to their topic: `makeEvent` never picks a cured event and `eventTick` ends running ones (a rockfall's road reopens). Fleet Servicing keeps every vehicle new in `ageTick` (health 100%, repair $0, no breakdowns). Asphalt clears `S.wear` in `wearTick`. Road Patrols turn `banditsOn()` off. Wiki: new page "Ending recurring problems" (`cures`) with every problem and its cure, plus a line in breakdowns, wear, bandits, events and hazards. Test `tools/playtest/cures.js`. Prices are first guesses for the balance pass._

## ~~130. Low performance mode~~ `[x]` (user, 2026-12-17)
"add a low performance mode as toggle that increases performance drastically at cost of graphics"; then "performance mode needs to get even more fps to ensure clean gameplay later on with many production lines and transport on the screen"
_Done: Menu → **Low performance mode: On/Off** (kept in localStorage `lh_lowfx`, `LOWFX` / `setLowFx` in render.js). When on: canvas at 1 px per screen pixel (DPR 1); ground (terrain composites with baked roads and trees at every zoom, `compZ()`) plus buildings, houses and landmarks drawn into one screen-sized picture (`drawTerrainCached`, `drawBuildingsLayer`) that is reused while the camera stands still and redrawn when the camera, roads, buildings (count, level, dir), town houses, seasons, fog or locks change, while chunks are still missing (`terrainReady`), during a build bounce, and at least once a second; trucks drawn as three plain rects; UI panels refresh every 0.4 s, the minimap every 0.5 s; no decoration (water glints, shore foam, cloud shadows, mist, sun tint, critters, gardens, building shadows, snow/leaves/rain, dust, smoke, vignette). No frame cap. For both modes: the main canvas is opaque (`alpha: false`), and the truck-ahead check uses a 64 px grid built once a tick (`buildTruckGrid` / `trucksNear` in sim.js) instead of every truck against every truck (same result; updateTruck went from 158 to ~40 ms per second at 460 trucks, triple speed)._
_Measured with `tools/perf/lowfx.js huge.json` (a late game from `big-save.js 3`: 388 buildings, 462 trucks; 1440 × 900 at DPR 2, headless software raster): off 53–111 ms a frame (8–16 fps); on 5–8 ms a frame, steady 60 fps at every zoom. Looks softer up close; building animations update about once a second. Wiki article `lowfx`. Test `tools/playtest/lowfx.js`._

## ~~129. Statistics and ledger in one screen~~ `[x]` (user, 2026-12-16)
"then merge statistics with ledger screen"
_Done: one sheet "Ledger and statistics" (modal kind `stats`) with tabs Ledger / Overview / Per resource / Workers. `L`, the top bar button and Menu → Ledger and statistics open the Ledger tab; `T` opens the statistics tab used last (`statLast`). The separate Statistics button and menu entry are gone. Ledger tab (`ledgerHTML(D)` in `ui.js`) follows the range buttons: earned/upkeep/profit chart, money in the bank, today so far, totals in this range (replaces "Past 7 days"), loans, losses, network size and quarter report, towns. Overview no longer repeats the money cards; the old Chapter stars card is folded into the Chapters card. Dropped "Most delivered, all time" (Overview has deliveries per good). Test `tools/playtest/ui-qol.js`; screenshots `screens/ledger-statistics*.png` in project files._


## ~~131. Intro card: bottom hotkey row faded out~~ `[x]` (user, 2026-12-17)
"fix bottom row getting less visible" · "also add a challenges title above them" (meant: controls)
_Done: the sticky "Let's go" button's upward fade (box-shadow in index.html) reached over the last hotkey row; fade shortened and `.welcome .keys` got more bottom margin. Added a "Controls" heading (`.keyhd`) above the hotkey rows on the welcome card (ui.js openWelcome). "but a challenges title is needed aswell": the existing Challenges heading below the button was hidden by its downward cover; `.chalhd` now sits 38 px below the button._
## ~~132. Ledger and statistics screen keeps one size on every tab~~ `[x]` (user, 2026-12-17)
"fix that ledger and statistics screen always stays same size when switching tabs"
_Done: the sheet (`.ledger.stats` in index.html) has a fixed height, min(820 px, screen height − 40 px), so short tabs (Per resource, Workers) no longer shrink it and long ones scroll inside; the scrollbar gutter is kept so the width doesn't jump either. Switching tabs or range now swaps the content in place instead of re-creating the sheet (stats.js `initStats`), so the pop-in animation no longer replays, and a new tab starts scrolled to the top. Test `tools/playtest/stats-size.js` (3 screen sizes)._
## ~~133. Compact UI mode~~ `[x]` (user, 2026-12-17)
"also add a compact UI mode"
_Done: Menu → Settings → **Compact UI: On/Off** (`setCompact` in polish.js, `body.compact` CSS block in index.html, kept in localStorage `lh_compact`). Shrinks the top bar (52 → 42 px), goals card, dock (76 → 56 px), building cards, inspector, contracts, problems list, menu, minimap (192 → 144 px wide), toasts, tip card and sheet padding. `placeGoal` follows the top bar's height. Wiki article `compact`. Test `tools/playtest/compact.js`. Fix (user): the first building card was cut off at the bar's left edge (scroll arrows narrower but kept the normal -42 px margin); compact arrows now use -33 px._
## ~~134. Sorted burger menu with section titles~~ `[x]` (user, 2026-12-17)
"then sort burger menu and add small titles such as settings gameplay and help"
_Done: the menu (`#menu` in index.html) has small titles **Gameplay** (Ledger, Fleet, Truck routes), **Game** (Save, Continue in free play, Rescued save, New campaign, Free play), **Settings** (Sound and volumes, Theme, Low performance mode, Compact UI) and **Help** (Wiki, Chapter guide, Tips). Settings buttons added from JS go before `#mSetEnd`. The menu scrolls if the window is short. Tested in `tools/playtest/compact.js`._
## ~~135. Warnings as a full screen with filters~~ `[x]` (user, 2026-12-17)
"make warnings a whole screen instead of small popup with filters to quickly find warnings in the late game. filters by region and error types"
_Done: the small problems popup is now a full Warnings screen (modal kind `probs`), opened by the top-bar button or `K`. Filter chips for priority (Emergency / Urgent / Needs attention / Minor), type (towns, not connected, trucks and depots, breakdowns, missing inputs, roads and traffic, hazards, spoiling, storage full) and region, each with live counts; a search box; group by priority, region or type; tags on each warning; a Clear filters button when nothing matches. Filters stay set between openings (`PRF`). Clicking a warning closes the screen and jumps there. Type and region come from `probType` / `probReg` in `qol.js` (`renderProbScreen`). Wiki page "Warnings screen", K in controls and the intro card. Tests `tools/playtest/warnings.js`, `ui-close.js`, `ui-qol.js`._
## ~~136. Top bar season and time label keeps one width~~ `[x]` (user, 2026-12-17)
"ensure this label stays same size and doesnt grow when it turns afternoon as its text is larger than morning"
_Done: the label under the day (`#clock`, e.g. "Spring · evening") is a one-cell grid holding hidden copies of all 20 possible texts (4 seasons × morning, midday, afternoon, evening, rush hour; `CLOCK_PARTS` in ui.js), so the widest sets its width and the top bar never moves; works in normal and compact UI since it follows the font. Rush hour now replaces the time of day ("Autumn · rush hour") instead of being appended. Test `tools/playtest/clock-width.js`._
## ~~137. Road kind buttons removed from the road hint bar~~ `[x]` (user, 2026-12-17)
"remove one way option as its a seperate building option now"
_Done: the Road / Highway / 4-lane / Fast lane / One-way buttons in the hint bar under the dock are gone (`roadKindBar` removed from ui.js), since every road kind is its own item in the Road bar (point 95). Without One-way only a lone "Road" button would have been left. The hint now names the picked kind ("One-way", "Highway", or "Roads" for plain roads). Alt/Shift/Ctrl-drag shortcuts still work. Test `tools/playtest/roads.js`._
## ~~138. Esc opens the menu~~ `[x]` (user, 2026-12-17)
"esc should open burger menu"
_Done: Esc still closes the topmost open thing first (screen, tool, building bar, selection, menu); with nothing open it opens the menu (`closeTopUI` in ui.js returns false when nothing closed; right-click is unchanged). Wiki controls list updated. Checks in `tools/playtest/compact.js`; `lowfx.js` and `old-saves.js` no longer press Esc on an empty screen before clicking the menu button._
## ~~139. Story and a narrator for the tutorial~~ `[x]` (user, 2026-12-24)
"Then implement some kind of story or lore. The tutorial hints should be narrated by someone etc"
Plan: a narrator, **Old Bess** (Bess Hartley, the last carter of the old Carters’ Guild, with her dog Pip), hands you her haulage yard. Lore: forty winters ago the great flood took the King’s Road, the guild broke up and the towns forgot each other; her Guild Book has one page per region, and the campaign fills them in again until a cart can go from Millbrook to Kingsport. Bess speaks every tip card (portrait, her name, a short in-voice line above the tip), a prologue on the welcome screen, a page at each chapter start, a note on the chapter just finished, an epilogue on the victory screen and a line on the game-over screen. The pages so far are in the wiki (Story group). Code `story.js`; mayor letters (37) stay as they are.
_Done: `story.js` (NARR, `narrFace` SVG portrait, STORY_PRO / STORY_OPEN / STORY_CLOSE / STORY_END / STORY_OVER, `TIP_VOICE` with a line for every chapter and first-time tip, `narrTip` used by `tipsShow`, boxes in the welcome, chapter, victory and game-over screens in ui.js, wiki article `story` in a new Story group). Menu → Settings → Narrator on/off (`lh_narr` in localStorage, not the save). New tips need a `TIP_VOICE` line. Test `tools/playtest/story.js`._
## ~~140. Much faster normal mode on big late games~~ `[x]` (user, 2026-12-24)
"Drastically increase performance even if not on performance mode, for that you can reduce graphic quality" / "fix performance on big late games"
_Done: measured on the heavy test save (`node tools/perf/big-save.js 3`: 388 buildings, 462 trucks) after the terrain finished painting. Normal mode at 1440×900, retina screen: 8–17 fps → 42–58 fps standing still, 10 → 49 fps while panning; at 1× pixels 15–27 → 43–60 fps. Sim tick 2.05 → 0.93 ms. Changes:_
- _Ground picture (`drawGroundCached` in render.js): terrain, region/snow overlays, fog, shore foam, rails, roads, potholes, building shadows and trees are painted into a picture 192 px larger than the screen on every side. Standing still it is copied; panning shifts it by whole pixels and paints only the strips that came into view; zooming stretches it for up to 8 frames and repaints it once the camera settles. It repaints when `groundKey()` changes (roads, buildings, town houses, links, regions, fog, seasons, snow, wear, paving) and every 10 s. Anything new drawn under the buildings must go into `groundKey()` or it shows up to 10 s late._
- _Lower quality, as allowed: shore foam no longer laps (drawn still), trees are under the buildings instead of over them, the canvas uses at most 1.5 pixels per screen pixel (was 2), image scaling is plain bilinear instead of "high", and buildings are drawn from sprites at every zoom (their small animations update 10 times a second)._
- _Sim: the road distance fields are cached for every building (16-bit, up to 800; a cap of 120 made job search rebuild them all the time: 33% of tick time), and the truck-in-front check no longer allocates and sorts a list per truck._
- _Tools: `tools/perf/breakdown.js [save] [low] [zooms]` (cost per draw call, `DPR=1|2`); test `tools/playtest/ground-cache.js`; `lowfx.js` expects 1.5 px per screen pixel._
## ~~141. Seeded map generation~~ `[x]` (user, 2026-12-24)
_Done: Menu → Free play has a Map choice: the hand-made map or a generated map from a seed (number or any word, 🎲 New picks one). Same seed, same map. A seed keeps the regions, ridges, cliffs, gorges and sea channels (so barriers, chapters and links still work) but gives new coasts and hills (noise seeds), moves the non-border rivers and lakes, puts every base town on open ground in its own region and every deposit at a random spot in its own region (`seedMap`, `seedPlace` in world.js). Saves keep `seed`; boot builds that map before loading (`savedSeed`). Switching map reloads the page (`lh_pendingMap` in main.js), so no render cache keeps the old map. The campaign is always seed 0. Test `tools/playtest/seeded-map.js`._
"Then implement seeded map generation" (moved out of Not planned: the user wants it now). Planned reading unless the user says otherwise: a seed is a new-game option (free play), the same seed always gives the same map; the hand-made campaign map stays as it is.
## ~~68. How to play rework: searchable in-game wiki~~ `[x]` (user request 2026-12-14)
_Done in `wiki.js`: key `H` (or Menu → Wiki) opens a wiki with a search box and 265 pages in 12 groups: about 70 mechanic articles (everything listed below, plus controls, reputation, difficulty, warehouses, spoiling, cold towns, mail and waste, sickness, the export market) and generated pages for every good (price, makers, users, which towns want it at which level), building (cost, upgrades, upkeep, recipe, rate per day, research), research topic, town (wants per level, landmarks, Show on map) and chapter (goals, new research, its chapter guide). Article bodies are functions that read the game's constants when shown, so numbers follow balance changes. Search matches titles, keywords (good and building names) and full text, every word must match, titles rank first, Enter opens the top hit. Links between pages, Back, Build one / Open research buttons. Every chapter tip and first-time tip has a Read more button to its article (`TIP_WIKI`); the welcome screen links to the wiki (the old Systems guide `GUIDE` was folded in and removed). Test `tools/playtest/wiki.js`._
Replace the How to play screen (`H`) with a full in-game wiki: a search box at the top and one article per game mechanic (every transport and link type, belts, pipelines, multi-stop and loop lines, fuel, breakdowns, tolls, congestion and highways, depots and hubs, each production chain and good, towns, wants, saturation, happiness, pollution, workers, villages, landmarks, seasons and day/night, hazards, survey, rival, contracts and relief, money, loans, upkeep, hardships, fashions, road wear, bandits, weak bridges, specialties, exhibition, lighthouses, research, stars and difficulty). Articles list the real numbers from the code (costs, rates, research chapter), so they stay correct when balance changes, and link to each other and to the matching building or research. Searching matches titles, text and good/building names. Builds on the "Systems guide" from point 13 (`GUIDE` in `ui.js`) and fits with first-time tips (64), whose tips can link to their article.
## ~~53. Sound upgrade and music theme~~ `[x]` (user request) done on `claude/project-thread-x3r6po`, in `audio.js` (all Web Audio, no files). Test `tools/playtest/sound.js`.
- **Effects**: 20 sounds with soft envelopes, bell tones and a shared reverb, replacing the old one-oscillator blips. New ones: train chug and whistle, ship horn, plane whoosh, construction, research done, contract won and lost, events, hazards, thunder. Line departures are capped at one per kind every 1.5 s.
- **Music**: a slow generative theme (pad chords, bass, a plucked melody) that picks a new chord progression every 8 bars, so it never repeats exactly. Key follows the season (minor in winter), and it gets slower, darker and sparser at night. It ducks under level-ups, goals, research and failures.
- **Ambience**: wind (stronger in winter and storms), waves when the camera is over water, birds by day when zoomed in, crickets at night, thunder in storms.
- **Controls**: the menu has Music, Effects and Ambience sliders under the Sound on/off button. Settings are saved in `haulage.audio`. Audio starts on the first click or key press and pauses while the tab is hidden.
- Open for the user: listen to it on real speakers and say what to change (volume balance, tempo, mood).

## ~~46. Mark town-reserved tiles when placing a building~~ `[x]` HIGH PRIORITY, done: while a build or copy tool is active, town land on screen gets red diagonal hatching with a dashed red outline (`drawTownLand` in `render.js`); the ghost's own tiles still turn red where they're blocked.

User request: when placing a building, tiles reserved for a town should be visibly marked (a light red tint), because today the only hint is the error text after trying. While a building or copy tool is active, tint the town-reserved tiles near the cursor red, and make the ghost's own blocked tiles red where they hit them. Where: `drawGhosts` in `render.js`; the reservation rule is in `canPlace` (`sim.js`). Done when town land is visible as soon as a build tool is picked.

## ~~47. Building menu scrolls when it doesn't fit~~ `[x]` HIGH PRIORITY (user request), done: the building menu now has ‹ › arrow buttons at its ends whenever there is more to scroll to (overlay scrollbars on Mac and touch screens were invisible), a normal mouse wheel scrolls it sideways, buildings you can already build come first, it keeps its scroll position while it refreshes, and it sits above the minimap. `ui.js` (`refreshDock`, `flyArrows`) and the `#fly` CSS in `index.html`.

## ~~51. Review fixes from a playthrough at laptop sizes (1366×768, 1280×720)~~ `[x]` done on `claude/project-thread-x3r6po`. Found by playing chapter 1 into chapter 2 and opening every screen:
- ~~Tree Belt card in the Logistics menu said "undefined" under its price~~: now "stops smoke" (`refreshDock` in `ui.js`).
- ~~Chapter bonus and goal rewards showed up as income: day 1 of chapter 2 read "+$15,000 / min"~~: `earn(n, lump)` in `sim.js` keeps one-off bonuses out of the per-minute rate (they still count as earned for the day).
- ~~On short screens the welcome and chapter screens hid their main button below the fold~~: "Let's go" / "Show me …" now sticks to the bottom of the card (`.welcome>.btn` in `index.html`).
- ~~The goals card covered the starting town (Millbrook) and, from chapter 2, the new region's town~~: the camera now starts with the town below the card (`chapterView` / `focusChapter` in `ui.js`), also for the glide after the chapter screen.
- ~~Statistics charts: the max label sat on top of the line's last point, and the first and last bars were cut in half at the edges~~: top 14 px kept free for the label, bars padded (`svgChart` in `stats.js`).
- Note for point 12: the chapter 1 bot run keeps hitting Ashford short of planks around day 27.

## ~~52. Review fixes: later chapters, new systems, challenges~~ `[x]` done on `claude/project-thread-x3r6po`. Jumped through chapters 2 to 10 and the victory screen, free play with a rival (belts, a 3-stop rail line, a pipeline, a loan, hazards), and all four challenges, at 1280×720. No page errors anywhere. Fixed:
- ~~Clicking a pipeline pump opened an empty "Flow" vehicle panel ("Loading at…", "carries 0") instead of the pump~~: pipelines have no vehicle to pick, and a train, ship or plane waiting at a stop no longer hides its station's panel (`pickVehicle` in `qol.js`).
- ~~Endless Winter challenge said "Winter" but the map stayed green~~: snow is on all game, with no spring or autumn tint (`winterAmt` / `autumnAmt` / `springAmt` in `render.js`).
- ~~Toasts from the previous game stayed on screen after starting a challenge or new game~~: `newGame` clears them.
- ~~Text under the pinned welcome/chapter button peeked out below it~~: the button's backdrop now covers the card's bottom padding.
- Checked and fine: every chapter start view shows its town below the goals card; goal titles, letters and day counts for chapters 2–10; victory screen; ledger with a loan; problems list; rival toasts.

## ~~Performance pass on a big late game~~ `[x]` done in point 140 (2026-12-24): sim tick profiled and sped up, normal-mode rendering cached
Render side done in point 113 (zoom lag). Sim tick time is still to check. `tools/perf/big-save.js` builds a big free-play save (11 towns, 154 buildings, 154 trucks, 1,200 road tiles) as a test bed. Next: load it, measure frame time at several zooms and sim tick time (a Chrome CPU profile of `tick`), list the hotspots here as tickets, fix them. Earlier numbers for comparison: ~11 ms a frame at normal zoom in headless Chromium (45.H5).

## ~~Review 3: points 54–59 together with the rest of the game~~ `[x]` done on `claude/project-thread-x3r6po` (no new mechanics). Ran the 10-chapter campaign bot before and after 54–59: same path, both end at 0 reputation from chapter 4 on because the bot can't keep old towns stocked (that's point 12's work, not caused by 54–59; no town shrank in either run). Then 15 days of free play with a rival and all research. Fixed:
- ~~Starting a new game (or loading one) after a game with worn roads crashed every frame~~ (`drawWear` kept the last game's worn tiles).
- ~~Worn roads were invisible in the problems list~~: one entry per region with worn tiles no Road Crew covers, jumping to the nearest building (`harderProblems`).
- ~~A town's in-fashion good showed as "Short of …" before you ever supplied it~~: listed only once the town has had it.
- ~~Bandit toasts could pile up with many trucks on remote roads~~: one toast a day at most, the "Robbed!" float still shows.
- ~~A workshop whose inputs had just arrived said "Waiting for " with nothing after it~~ (old bug): now "Inputs arrived: starting the next batch".
- Ledger losses now show goods taken by bandits and towns shrunk from neglect.
- Note for point 12: the fashion want and neglect both lean on the same daily shortage check, so a bot that can't keep old towns stocked loses reputation faster; tune together.

## ~~1. Statistics screen~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

**Goal.** A full statistics screen that shows how the company is doing over time, beyond the small 30-day ledger.

**Where to start.**
- `S.hist` in `sim.js` (around line 1126) already records one entry per day: income, upkeep, deliveries, spoilage, reputation. It keeps 120 days. Extend it rather than adding a second history.
- The ledger (`openLedger` / `renderLedger` in `ui.js`, around line 381, hotkey `L`) is the model to follow for a modal sheet with a chart.

**What it should show.**
- Money, income, upkeep and profit per day, with a range switch (7 / 30 / 120 days, or the whole chapter).
- Deliveries per good (which goods earn the most), and per town (which towns are supplied best).
- Reputation over time.
- Fleet and network: trucks, trains, ships and other vehicles in use, number of lines and buildings, idle trucks.
- Spoilage and losses per good.
- Per chapter summary: days used, money at the end, stars, compared across chapters played.

**Notes.**
- Per-good and per-town counts need new daily fields in `S.hist` (keep them small: counts only). Update the save version only if the save format breaks; prefer defaults for missing fields so v4 saves still load.
- Hotkey: suggest `T` (check it's free in the `keydown` handler in `ui.js`, around line 665), plus a button next to the ledger. Add it to the keys line in the welcome/help screen (`ui.js` around line 433).
- Charts are drawn the same way as the ledger (no chart library; the game has no build step).

**Done when.** The screen opens and closes with its hotkey and button, fills in after a few in-game days, survives save/load, and a playtest checks that it opens and shows data.

---

## ~~2. Copy hotkey: copy the building under the cursor~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

**Goal.** Press a key while hovering over a building to start placing a copy of it, like a pipette tool.

**Where to start.**
- Keyboard handler: `window.addEventListener('keydown', …)` in `ui.js` (around line 665). `Q`, `X`, `R`, `U`, `L`, `H`, `1`–`3` are taken. Suggest `C` (and `Ctrl+C` as an alias).
- Hovered tile: `UIS.hover` (`[tx, ty]`, set around line 609).
- Build mode: `setMode('build', kind)` (`ui.js` around line 128); rotation is `UIS.dir`.

**Behaviour.**
- Hovering over a building: switch to build mode with that building's kind and the same direction (`b.dir`).
- Also copy settings where they exist, such as a depot's goods filter (`b.skip`). The copy is placed at level 1 and pays the normal cost.
- If the kind isn't researched, or the player can't afford it, show the same message the build menu shows and don't switch.
- Nothing under the cursor, or a town, landmark or deposit: do nothing (or a short tip).
- Open the matching build category in the dock so the selected card is highlighted.
- Add the key to the keys line on the welcome/help screen.

**Done when.** `C` over a building enters build mode with the right kind, direction and settings; placing works as usual; and a playtest covers copying a depot with a filter and a rotated building.

---

## ~~3. New regions, towns and chapters (HANDOFF step 2)~~ `[x]` done on `claude/project-thread-26ss8v` (commit f91f61d)

**Goal.** Open the five new regions (Lakelands, Quarry Hills, Bramble Heath, Silver Peaks, Crown Coast) as chapters 3, 6, 7, 8 and 10, with their towns and chapter goals.

**Where to start.** `REGIONS[r].ch` in `data.js` (set `ch` to the region id), `TOWNS`, `CHAPTERS`. See `docs/HANDOFF.md`, "Proposed chapter outline".

Chapters 6, 7 and 10 still use existing transport until points 7–9 land.

**Done when.** All 10 chapters can be started in order, each region opens with its chapter, and `regions.js` and `campaign.js` pass (goals can use placeholder mechanics until points 4–9 land).

---

## ~~4. River barges~~ `[x]` done on `claude/project-thread-26ss8v` (commit f91f61d)

Barges on river and lake water only (`W.river`), passing under bridges; high capacity (about 24), slow. Follow the "touch points for a new line type" list in `docs/HANDOFF.md`, section 2. Needed by the Lakelands chapter. Depends on: 3.

## ~~5. Refrigerated trucks and spoilage in transit~~ `[x]` done on `claude/project-thread-26ss8v` (commit 827de4e)

A depot upgrade or variant whose trucks' cargo never spoils, plus a small in-transit spoil chance for perishables on normal trucks. Bramble Heath chapter. Depends on: 3.

Done as a per-depot refit (`refitReefer`, $400) unlocked by the chapter 7 research *Refrigerated Trucks*. The ledger counts spoilage on trucks. Not yet a chapter 7 goal.

## ~~6. Airships~~ `[x]` done on `claude/project-thread-26ss8v` (commit 827de4e)

Like `planAir` but with a range cap (about 40 tiles), medium cost, 2 × 2 pads. Also restrict cable cars (cliff crossings only, or widen the gorge past 16 tiles) so the Silver Peaks gorge really needs airships. Depends on: 3.

Done: Airship Mast (2 × 2), research *Airships* in chapter 8, range 40. Cable cars can't cross gorge tiles (`W.gorge`), so chapter 8 needs airships.

## ~~7. Conveyor belts~~ `[x]` done on `claude/project-thread-esbt24`

Building-to-building link with no vehicle: up to 6 tiles, straight or L-shaped, fixed goods per minute. Quarry Hills chapter. Depends on: 3.


Done: research *Conveyor Belts* (chapter 6). A producer's or warehouse's panel has "Build conveyor belt"; click the building it should feed (workshop, warehouse, town or linked station), up to 6 tiles, straight or L-shaped, on free ground. One good every 2.5 s, $80 + $25/tile, upkeep $3/day. Code in `network.js` (`S.belts`, saved); remove from the panel or with the Remove tool. Playtest: `tools/playtest/transport.js`.

## ~~8. Multi-stop lines~~ `[x]` done on `claude/project-thread-esbt24`

Lines with 3+ stops (`stops: [ids]`), per-stop `linkDemand()`, build mode that adds stops one by one, and a route list in the station panel. Biggest change in the plan; research in the Frost Uplands chapter. Depends on: 4.

Done: research *Multi-stop Lines* (chapter 5). Rail, barge, ferry, airship and flight lines can have any number of stops (`L.stops`, one leg per pair, `L.legs`); cable cars stay two-ended. Add stops one by one from either end ("Add a stop after this one" in the station panel; with the research, link mode keeps going from the new end until right-click). The station panel lists the route, with "Remove stop" (a middle stop re-joins its neighbours). The vehicle runs back and forth, drops cargo addressed to each stop (`veh.dest`) and loads what stops ahead need (`L.need`, per stop, from `linkDemand`). Removing a station takes it off its line. Old saves load as 2-stop lines. Playtest: `tools/playtest/transport.js`.

## ~~9. Pipelines~~ `[x]` done on `claude/project-thread-esbt24`

Continuous link for liquid goods (`GOODS.x.liquid = 1`: milk, wine, water), laid like rails. Crown Coast chapter. Depends on: 3, and water from point 10.

Done: research *Pipelines* (chapter 10) unlocks the Pipeline Pump (2 × 2, $550). Link two pumps from the pump's panel; the pipe is routed like rails (same A*, 70% of the cost) but buried, so it blocks nothing. Only liquid goods (`GOODS.x.liquid`: milk, wine, water, cider) are requested and flow, 40 a day each way (more with upgraded pumps), with no vehicle (`pipeFlow` in `network.js`). Upkeep $12/day per pipe. Pipes stay two-ended. Playtest: `tools/playtest/transport.js`.

## ~~10. New resources and chains~~ `[x]` all eight chains done (workstream B, `chains.js`, playtest `goods.js`)

One agent per chain is fine; they share `data.js`, so merge one at a time. See `docs/HANDOFF.md`, section 3, for the checklist of places to touch.
- ~~10a. Orchards → Cider Press (seasonal orchards). Lakelands.~~ `[x]` Orchard (apple orchard deposit, works in summer and autumn only) → Cider Press; research *Orchards* (ch. 3). Fernwick wants cider from level 3, Millbrook at 4.
- ~~10b. Ice House (ice stops warehouse spoilage). Frost Uplands.~~ `[x]` Ice House on frozen ponds; research *Ice Cutting* (ch. 5). Warehouses holding perishables ask for ice; with ice in stock nothing spoils there; ice melts 2 a day.
- ~~10c. Stone Quarry → Mason; later landmarks need stonework. Quarry Hills.~~ `[x]` Research *Masonry* (ch. 6). Stonebridge wants stonework from level 3; the Great Bridge, Observatory and Royal Palace need it.
- ~~10d. Beehives → Candle Maker (honey, wax, candles). Bramble Heath.~~ `[x]` Beehives on heath flowers make honey plus wax as a by-product (`KINDS.x.by`, the first building with two outputs) → Candle Maker; research *Beekeeping* (ch. 7). Honeyford wants honey and candles.
- ~~10e. Silver Mine → Jeweller (rare, high value). Silver Peaks.~~ `[x]` Research *Silversmithing* (ch. 8); jewellery sells for $120. Silverdale (level 4) and Kingsport (level 5) want it.
- ~~10f. Water (wells or pumps) for pipelines. Crown Coast.~~ `[x]` Water Well (research *Waterworks*, ch. 10), `GOODS.water`; milk, wine and water have `liquid: 1`. Kingsport wants water from level 3.
- ~~10g. Mail between towns (towns as producers in `offers()`; lines paid both ways). Bramble Heath.~~ `[x]` Research *Post Office* (ch. 7). Towns of level 2+ write mail; every open town takes mail from the others (also across lines); $10 a letter.
- ~~10h. Waste → Recycling Plant → bricks (towns level 3+ make waste). Crown Coast.~~ `[x]` From chapter 10 (and in free play) towns of level 3+ make waste; a town at 30 waste costs 1 reputation a day. Recycling Plant (3 waste → bricks), research *Recycling* (ch. 10).

## ~~11. Difficulty scaling~~ `[x]` done on `claude/project-thread-kiii4e` (workstream B). Each chapter in `CHAPTERS` gets `diff` from `defaultDiff(ch, days)` in `sim.js` unless it sets its own values: town use +6%/chapter, upkeep +5%, events +6% more often, shortage penalty cap 3 → 5, winter coal +4%, early star needs days/6 to spare (5 → 7), count goals of 10+ grow +3%/chapter (rounded to 5, title follows, so Kingsport in ch. 10 wants 75). Free play uses chapter 5 values. The chapter screen says how much harder it is. Not done: longer winters (seasons are global). Test in `tools/playtest/extras.js`. Numbers to tune in point 12.

Data-driven `diff` per chapter in `CHAPTERS`: longer deadlines, faster-growing goals (about 20 × 1.35^(chapter − 1)), higher town consumption and upkeep, harsher events, longer winters, scaled star margins. Details in `docs/HANDOFF.md`, section 4. Depends on: 3–10.

## 12. Balance pass with the 10-chapter bot `[~]` big balance check and bot chains done 2026-12-15 (only ch. 9-10 link goals left in the bot script) (goal from the user: **smooth, cozy gameplay**); bot gaps and a few open choices below

Bot: `tools/playtest/bot.js` (builds whatever a town's network is short of, pays from its own money, researches, upgrades, builds depots when trucks are all busy, stockpiles for warehouse goals). `campaign.js` writes `campaign-table.json`: per chapter days, goals, money, reputation, income and upkeep per day, assets, idle trucks, traffic (average truck speed, worst jam) and compute time per game day. A full run takes about 10 minutes.

**Before → after (same bot):** ch. 1 18 → 11-13 days; ch. 2 35 days, missed → 13-14 days; ch. 3 rep 17 and in debt → rep 100, +$5k; ch. 4 (warehouses) missed → 16-22 days; ch. 5 (Frostholm winter) missed → 13-21 days; ch. 6-8 missed → done (34 / 24 / 34 days, ch. 6 two days over); ch. 10 money −$201k → about −$11k; average truck speed in ch. 3-4 58% / 48% → 81% / 67%; late game ~68%.

### Changes made (on main)
- ~~**Buff: workshops hold two truckloads from level 1** (`inCap` 6 → 12; levels 2-3 18 / 30). With one load a bakery or sawmill sat idle while the next truck drove; ch. 1 workshops made about a third of their rated output.~~ `[x]`
- ~~**Change: a town shelf more than half full waits behind workshop inputs** (town want prio 3 → 1.5 above half, `townNeedList`). Two-input workshops whose input a town also buys (fish pie, toolsmith's planks) were starved. Also fixes the old salt-fish note in "Bugs and balance notes".~~ `[x]`
- ~~**Nerf (penalties, cozy):** being in debt −4 → −1 reputation a day; missed chapter deadline −20 → −10. Reputation now changes prices ×0.9-1.1 instead of ×0.8-1.2, so a dip doesn't also crash income (the old debt spiral: short towns → lower rep → lower prices → debt → lower rep).~~ `[x]`
- ~~**Nerf: upkeep.** Network-size surcharge (point 49) linear and capped: free up to 150 assets, +25% per 100 more, at most ×1.75 (was 60 free, ^1.5, uncapped: ×3-5 on a 300-500 asset network). Upkeep per chapter +5% → +3%. Truck upkeep $3 → $2, workshop $4 → $3.~~ `[x]`
- ~~**Nerf: traffic** (points 28, 69, 78, 80). Busy roads: more than 4 trucks around (was 3), −6% each (was −10%), floor 60% (was 50%). Junctions 85% (was 70%), −15% per other truck (was −25%), floor 50% (was 35%). Town streets 90% (was 80%). Rush hour adds at most 2 phantom trucks (was 5). Before this, ch. 3-5 trucks drove at about half speed, the biggest single brake on income. Junction queues still show and road goals still need work.~~ `[x]`
- ~~**Change: a workshop about to run dry is as urgent as a short town** (input prio 2 → 3 while it holds less than about 3 crafts' worth, `needs` in sim.js). Before, towns short of tools or planks kept every truck busy and the toolsmith or sawmill that would fix it never got its inputs (Stonebridge in ch. 6: mines and forests full, workshops empty).~~ `[x]`
- ~~**Nerf: network surcharge cap ×1.75 → ×1.4** (+20% per 100 assets past 150). Late upkeep was ~30% above income even for a network that kept towns supplied.~~ `[x]`
- Tests updated to the new numbers: `economy.js`, `roads.js`, `traffic.js`.

### Checked, kept
- **Depot level 5 and a bakery cluster:** one level-5 depot feeding 3 level-3 bakeries from 6 farms hauls about 77% of what they use. 18 trucks gave 69%, +6 load 72%: the limit is road and loading throughput at one depot, not trucks. Kept; a second depot or a second road is the answer and fits the game.
- **Early towns:** a level-1 town eats ~5 of each good a day and holds 12, so trucks sit 16-27% idle in ch. 1-2. Kept (idle trucks cost $2 a day; ch. 1 is short and relaxed).
- **Performance:** compute per game day (60 s) grows from 0.2 s (ch. 1) to about 4.7 s (ch. 10, 390 trucks, 750 assets), so ~8% of one core at speed 1 and ~30% at speed 4. Fine; watch it if speed 8 is added.

### Open (for later, not done)
- ~~**Bot gaps:** warehouses (ch. 4), Frostholm's winter coal (ch. 5), tools and lanterns (ch. 6), furniture (ch. 7), books (ch. 8).~~ `[x]` The bot now does goal work first each day: it researches and builds a producer for any open goal good, stockpiles for warehouse goals with a depot that only fills the warehouses, gives cold towns a coal warehouse and a coal-only depot, upgrades depots before building more when its trucks are all busy, and the ch. 6 set-up gets a level-3 depot.
- **Still open (bot script, not game balance):** ch. 9 "Reach Vinerest by two kinds of transport" and "Make 10 clocks", and ch. 10 "Link the Crown Coast to 3 regions" need links the scripted chapter set-up doesn't build yet. Vinerest stays level 1 because only a plane reaches it. Late money hovers around break-even, so a missed goal still slides the bot into a small debt.
- ~~**Choice for the user:** at reputation 0 the company folds (game over).~~ `[x]` **Decided (user, 2026-12-15): keep.** Reputation 0 still ends the game in normal play.
- ~~**Choice for the user:** gatherers outpace workshops by about 2 to 1 in the bot's networks.~~ `[x]` **Decided (user, 2026-12-15): keep** gatherers at their current speed.
- Endless levels, second landmarks, loops and late goal counts from the notes below still want a check once the bot gets that far.

Extend `tools/playtest/campaign.js` to all 10 chapters and record days used, ending money and reputation per chapter in a table; tune until each chapter is beatable. Depends on: 11.

Also balance everything the new features added, in a full campaign:
- Teach the campaign bot to build and use the new chains (cider, ice, stonework, honey and candles, jewellery, mail, waste and recycling, water, imports, and later 25a–25i), the new transport (barges, belts, pipelines, multi-stop lines) and the economy features (saturation, market, loans).
- Tune prices, recipe times, research costs and chapters, town wants, waste and mail rates, deposit reserves (point 17) and event frequency, so every chain is worth building and no single good dominates income.
- Check that each new mechanic shows up in its chapter (for example ice in chapter 5, mail in 7, waste in 10) and doesn't punish the player before they can deal with it.
- **The game gets harder over time (user, 2026-12-14).** Each chapter should ask for more logistics (more towns at once, longer and mixed routes, transfers between transport types), more chains that combine several resources (3-input goods, goods made from other made goods), and more care with money (upkeep, loans, prices that move). Early chapters stay simple. If the current content can't carry that ramp, add the content needed (see 48-50).
- Done when: the bot finishes all 10 chapters on time using the new chains, and the table shows no chapter that is too easy or too hard.

## 13. Docs, tests and screenshots `[~]` docs and tests done on `claude/project-thread-esbt24`; **screenshots still open, to do after point 12 (balance)**. README covers every system (new Transport and network section, chapter table with the new transport and goals, loans, upkeep, code layout and all playtests). In-game: a folded "Systems guide" on the How to play screen (`H`, `GUIDE` in `ui.js`). `regions.js` now also checks planes to the Archipelago and Crown Coast and the Crown Coast ferry. Each new transport already has its playtest in `transport.js`; `late-goals.js` is new.

Update the README, add one playtest per new transport, update `regions.js` for all barriers, and refresh `docs/screenshots/`. Depends on: everything above.

## New ideas (points 14–44)

From the brainstorm doc "Little Haulage: new ideas". Same rules as above: one agent per point (or per workstream, see the end of this file), add or update a playtest, keep saves loading (default missing fields).

### Economy and towns

## ~~14. Dynamic prices and saturation~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Each town keeps a per-good saturation value that rises with each delivery and decays over about 3 days. Sale price = `PRICE[g] × (1 − sat)`, floor 40%. Hook: the sale in `sim.js` (around line 692, `const pay = …`). Show the current price factor in the town panel. Done when: flooding one good visibly lowers its price, it recovers over days, saved and loaded.

## ~~15. Region hazards, one per region~~ `[x]` done on `claude/project-thread-c9s4mq`. Flood (Lakelands, spring), rockfall (Quarry Hills, cleared for $120 from the event list), wildfire (Bramble Heath, summer, jumps gaps under 2 tiles), avalanche (Silver Peaks), blizzard (Frost Uplands, winter), spring tides (Crown Coast). Code in `events.js`; test `tools/playtest/world-events.js`.

New entries in `EVENT_INFO` and the event picker (`eventTick`, `sim.js` around line 1126), each only when its region is open:
- Lakelands: spring flood, river docks stop for a day.
- Quarry Hills: rockfall blocks one road tile until cleared (small cost).
- Bramble Heath: summer wildfire, a gatherer in the heath stops; spreads to a neighbour unless a firebreak (empty tiles) stops it.
- Silver Peaks / Frost Uplands: avalanche or blizzard, mountain roads and cable cars stop.
- Crown Coast: tides, harbours load at half speed.
Done when: each event fires in its region only, shows a toast, has a visible effect, and a playtest forces each one.

## ~~16. Export market at Kingsport~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Kingsport's harbour (a harbour within N tiles of Kingsport) buys any good. Prices per good change every week (random walk, 60–160% of `PRICE`, or a base price for raw goods). A small "Market" panel lists this week's prices. Depends on: 3. Done when: goods delivered to that harbour are sold at the weekly price and the panel shows it.

## ~~17. Deposit depletion and regrowth~~ `[x]` **Removed 2026-12-15 (point 96), user request.** 150 loads per deposit tile (a 2 × 2 mine on 3 tiles = 450), forests and shoals 60 per tile and regrow 12 per tile per day while their building rests (works under a third of the day) or is gone. Reserve shown in the building panel; `S.dug` in the save. Numbers to tune in point 12.

Mines, quarries, clay pits and salt works have a reserve per deposit (for example 300 loads); at 0 the building stops ("Depleted"). Forests and shoals regrow when their building is removed or rested. Show the reserve in the building panel. Done when: a mine runs dry in a playtest and a forest refills.

## ~~18. Survey and fog of war~~ `[x]` done on `claude/project-thread-c9s4mq`. Survey Office ($200, Logistics) reveals 12 tiles over a day; unsurveyed open land is hazed and its deposits can't be built on. Only the Valley starts surveyed. Saved as `seen` (run-length).

Deposits in a region are hidden until surveyed. A Survey Office (cheap logistics building) or a survey action reveals deposits in a radius over a day. Chapter 1's region starts surveyed. Render: deposits drawn only where `W.seen`. Done when: a newly opened region shows no deposits until surveyed, and saves keep the surveyed area.

## ~~19. Founding a village~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

In chapters 8+ and free play, marked village sites appear. Delivering bricks 40, planks 40, tools 10 founds a new level-0 town with its own wants. Needs `TOWNS` entries created at runtime (saved in `S`). Done when: a village can be founded, grows, and survives save/load.

## ~~20. Loans~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Borrow $2k / $5k / $10k from the ledger; daily interest (about 1%), repay any time. Debt shows in the ledger and the statistics screen. Done when: borrow, interest and repay work and are saved.

## ~~21. Chained town requests~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Some contracts become three-step stories ("first 20 bricks, then 10 glass, then help build the lighthouse") with a bigger reward at the end. Builds on the contracts code (`contractTick`, `sim.js` around line 1210). Done when: a chain offers its next step after the previous one is done.

## ~~22. Town happiness from variety~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Town growth points count variety: supplying more different wants gives a bonus, one good alone gives less. Show a happiness face in the town panel. Pairs with 14.

## ~~23. Workers~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Buildings need workers from a town within a radius (for example 40 tiles); towns provide workers by level. Unstaffed buildings work slower. Big change: balance with the campaign bot. Depends on: 22.

## ~~24. Pollution and parks~~ `[x]` done on `claude/project-thread-ae8q5c` (in `econ.js`, playtest `economy.js`)

Smelters, kilns, glassworks and coal mines lower growth in towns within 12 tiles. A cheap Park / Tree Belt decoration cancels pollution in its radius. Show pollution as an overlay while placing.

### Production and goods

## ~~25. New goods and chains~~ `[x]` all done (workstream B, `chains.js`, playtest `goods.js`)

Same checklist as point 10 (`docs/HANDOFF.md`, section 3). One agent per chain, merged one at a time.
- ~~25a. Charcoal Burner: 2 logs → coal (slow). Lets coal-less regions heat cold towns.~~ `[x]` Research *Charcoal Burning* (ch. 5), 10 s per craft.
- ~~25b. Flax (new lakeside deposit) → Linen → Rope. Rope is needed to upgrade harbours and docks to level 2/3.~~ `[x]` Flax fields by the Lakelands lakes; Flax Farm → Linen Mill → Ropewalk, research *Ropemaking* (ch. 3). Docks and harbours ask for rope and need 10 / 20 delivered to reach level 2 / 3.
- ~~25c. Tar Kiln: logs + coal → tar. Ferries and barges use a little tar per trip.~~ `[x]` Research *Tar Boiling* (ch. 4). Linked docks and harbours ask for tar; a ferry or barge leaving with tar uses 1 and sails 25% faster (a bonus, not a penalty, so old routes keep working).
- ~~25d. Leather: the Dairy also makes hides (first building with two outputs) → Tannery → Shoes, wanted by towns at level 3.~~ `[x]` Research *Tanning* (ch. 7): dairies also make hides (1 per 2 milk) → Tannery (leather) → Cobbler (shoes). Honeyford, Stonebridge, Vinerest and Kingsport want shoes from level 3.
- ~~25e. Heath flowers (Bramble Heath deposit) → Dye Works → dye; Weaver with dye makes fine cloth.~~ `[x]` Research *Dyeing* (ch. 7): Flower Meadow on heath flowers → Dye Works. A weaver with dye in stock makes fine cloth ($62) instead of cloth.
- ~~25f. Herbs + honey → Remedies, plus a "sickness" event a town recovers from with remedies. Depends on: 10d.~~ `[x]` Research *Herbal Remedies* (ch. 7, needs Beekeeping): Herb Garden on meadows + honey → Apothecary. After that research a town of level 2+ can fall sick (about 1 day in 8): half growth until 10 remedies arrive; cured +3 reputation, not cured in 5 days −4.
- ~~25g. Clockmaker: iron + glass + tools → clocks (luxury, Kingsport level 5).~~ `[x]` Research *Clockmaking* (ch. 9), $110.
- ~~25h. Bookbinder: paper + leather → books. Depends on: 25d.~~ `[x]` Research *Bookbinding* (ch. 8). Woolhaven and Silverdale (level 4) and Kingsport (level 5) want books.
- ~~25i. Peat bog (Lakelands deposit), a weaker fuel cold towns accept instead of coal.~~ `[x]` Peat bogs in the Lakelands, Peat Cutter, research *Peat Cutting* (ch. 3). Cold towns ask for peat; 1 peat warms like 0.6 coal.
- ~~25j. Imported spices and tea: random shipments arrive at Kingsport's harbour; towns pay a lot. Depends on: 16.~~ `[x]` Every 2–4 days a ship lands 8–14 spices or tea at the market harbour; trucks take them to towns (Kingsport level 5, Saltmere and Woolhaven level 4).

## ~~26. Building specialisation at level 3~~ `[x]` Two buttons at level 2 → 3. Big +50%, Fine +30% sale price (carried on the truck; a workshop fed fine goods makes fine goods), Fast +40%, Efficient. Upgrading without a choice (the bot) picks Big / Fast.

Upgrading to level 3 offers one of two perks per category: gatherers *Big* (+50% output) or *Fine* (output sells for +30%); workshops *Fast* or *Efficient* (one input fewer per 3 crafts). Stored as `b.spec`.

## ~~27. Adjacency bonus~~ `[x]` "Short haul" in the Bonuses section of the panel; also counts by-products (beehive wax next to a candle maker).

A workshop whose input building touches it works 15% faster ("short haul"). One check in the production tick (`sim.js` around line 970). Show the bonus in the building panel.

### Transport and network

## ~~28. Road congestion and highways~~ `[x]` done on `claude/project-thread-esbt24`

Trucks slow down on road tiles shared with many trucks. Research *Highways* (chapter 6) lets you upgrade a road tile to two lanes (no slowdown). Rendered as a wider road.

Done: a road tile with more than 3 moving trucks slows them (15% per extra truck, down to 45%; building entrances excepted). Research *Highways* (chapter 6): Shift-drag in road mode builds or upgrades roads to highways ($25/tile extra, `S.road = 2`, saved as `hw`), drawn wider with a yellow centre line; trucks never jam there. Code in `network.js`. Playtest: `tools/playtest/transport.js`.

## ~~29. Train fuel~~ `[x]` done on `claude/project-thread-esbt24`

From chapter 5, trains burn coal: each trip takes 1 coal from the departing station's stock; without coal the train waits. Stations list coal as a wanted good. Toggle per chapter in `CHAPTERS`.

Done: `CHAPTERS[].fuel` is set from chapter 5 on (and always in free play). Each train trip burns 1 coal from the train's tender (4 trips), which fills up at any stop with coal; rail stations ask trucks for up to 8 coal (`b.fuel`, saved). Without coal the train waits and its stations say so. Charcoal (25a) works as coal. A toast explains it when it switches on. Code in `network.js`. Playtest: `tools/playtest/transport.js`.

## ~~30. Vehicle age and breakdowns~~ `[x]` done on `claude/project-thread-esbt24`

Trucks and line vehicles age; after about 30 days they break down now and then (stop for a few hours). A depot / station button renews them for a fee.

Done: from 30 days on, moving trucks and line vehicles break down (stop for 3 game hours), more often with age. Depot panel: fleet age and "Renew all trucks" ($60 per truck); station panel: vehicle age and renew button. Truck ages are saved per depot. Playtest: `tools/playtest/transport.js`.

## ~~31. Tolls on long bridges and tunnels~~ `[x]` done on `claude/project-thread-esbt24`

Bridges over 3 tiles and tunnels charge a small fee per crossing, shown in the ledger.

Done: trucks pay $3 at road bridges of 4+ tiles and $5 at road tunnels, once per crossing; the ledger shows tolls for the past 7 days (`S.hist[].toll`, `S.stats.tolls`). Playtest: `tools/playtest/transport.js`.

## ~~32. Express goods per depot~~ `[x]` done on `claude/project-thread-esbt24`

In the depot panel, mark one good as express: that depot's trucks always take its jobs first. Next to the existing goods filter (`b.skip`).

Done: "Express good" row in the depot panel (`b.express`, saved); `findJob` gives that good a large bonus. Playtest: `tools/playtest/transport.js`.

### World, rival and story

## ~~33. Day and night~~ `[x]` done on `claude/project-thread-c9s4mq`. Lanterns are an extra daily want of level 3+ towns (once Lamp Making is researched), not a required want, so the chapter balance doesn't change.

A soft night tint each day (render only), lights in towns. At night trucks drive 20% slower unless the town they leave has had lanterns delivered that day. Towns level 3+ want lanterns.

## ~~34. Rival on the map~~ `[x]` done on `claude/project-thread-c9s4mq`. Up to 4 rival depots, one every 3-5 days near a served town; each fills ~3 + 1.5 × level loads a day. Out-deliver them over 7 days: they leave for at least 10 days, +3 reputation.

Bramble & Sons (free play rival, `S.rival`) builds visible depots near towns and takes a share of a town's demand. Out-deliver them for a week to push them out.

## ~~35. Challenge scenarios~~ `[x]` `CHALLENGES` in `extras.js`, buttons on the welcome screen: Endless Winter (`S.winter`), Short Roads (150 road tiles, `S.roadCap`; "no roads at all" would leave trucks nothing to drive on), Feed the Capital, $500 Start. A challenge is a campaign game with `S.chal`; `chapDef()` gives its goals; out of time = game over.

Short one-off games on the same map from the welcome screen: "Winter only", "No roads (rail and barges only)", "Feed Kingsport in 30 days", "$500 start". Data-driven list like `CHAPTERS`.

## ~~36. Achievements~~ `[x]` 17 achievements in `extras.js`, kept in `localStorage` (`little-haulage-achievements`), toast on unlock, list on the welcome screen.

About 15 achievements (no spoilage in a chapter, every landmark, 100 trucks, …) stored outside the save (`localStorage`), shown on the welcome screen. Most counters already exist in `S.stats`.

## ~~37. Mayor letters~~ `[x]` `MAYORS` in `data.js`: a letter in each chapter intro (and on the welcome screen), and a thank-you toast for each finished landmark.

A short note from a town's mayor at each chapter start and when a landmark is built. Text in `data.js`, shown in the chapter intro.

## ~~38. Second landmarks~~ `[x]` `LANDMARKS2` in `data.js`, one per town at level 4 (Kingsport 5), built from stonework, rope, tar, clocks, books, jewellery and other new goods. +10% prices and +15 reputation; drawn as a tower beside the first landmark. Stored as `b.lm.stage = 2`.

A second, bigger landmark per town at level 4 using the new goods (rope, clocks, books). Depends on: 25.

## ~~39. Endless free play~~ `[x]` done on `claude/project-thread-esbt24`

After chapter 10 (and in free play), towns level past 4 with growing wants, and village sites (point 19) keep appearing. Depends on: 19.

Done: in free play (and after winning the campaign) towns keep growing up to level 12. Each level past a town's top adds one more wanted good from a fixed per-town list of luxuries (`endlessExtra`), and needs 60% more growth points than the last. Ten more hand-placed village sites appear once the first nine are used. Campaign towns still stop at their top level. Code in `endless.js`. Playtest: `tools/playtest/transport.js`.

### Quality of life

## ~~40. Supply overlay~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

A map mode (hotkey `O`) that colours each town by how well each of its wants is supplied, with a small bar per good.

## ~~41. Route view~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

Selecting a truck, train or line highlights its path on the map.

## ~~42. Problems list~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

A panel (and a badge) listing idle trucks, full warehouses, starved workshops, stations waiting for goods, depleted mines. Click to jump there.

## ~~43. Timelapse~~ `[x]` **Removed in point 125 (user).** A 192 × 128 minimap frame each day (last 60 per chapter); the chapter-end screen has a Replay button. Frames are kept in memory only, so a reload loses them.

Store a small minimap snapshot each day; at chapter end, offer to replay the chapter.

## ~~44. Photo mode~~ `[x]` done on `claude/project-thread-n352xe` (workstream E)

Hide the UI (hotkey `P`) and allow free zoom for screenshots.

### Graphics

## 45. Graphics improvements `[ ]`

Moved here from `GRAPHICS.md`. Everything stays plain Canvas 2D, no assets, same soft pastel style. Each sub-point is its own task with its own status marker. Size: S = under ~50 lines, M = ~50–200, L = 200+ or touches the terrain baker. `render.js` draws each frame, `world.js` bakes terrain into cached chunks (`makeTerrain`, `shadePx`, `landMask`), `ui.js` + `index.html` are the panels.

Overlaps with other points, do them together: 45.D1 is the render half of 33 (day and night), 45.F3 includes 40 (supply overlay), 45.E6 is 41 (route view), 45.F1 (minimap) can feed 43 (timelapse). Suggested first batch after 45.H0: A1, D2, B1, B2, E1–E3, A3, C3.

**45A. Terrain and water**

- 45.A1 `[x]` **Animated water.** Water is baked into the terrain chunks, so it never moves. Draw a cheap moving layer on top of visible water: drifting light glints and a slow shimmer, clipped to a water mask. Where: new `drawWater(g,t)` in `render.js`, called after `TERRAIN.draw`; water mask via `landMask` in `world.js`. Size M. _Done: `drawWaterGlints` in `render.js`, sparkles on open water above zoom 0.3._
- 45.A2 `[x]` **Shore foam that breathes.** A thin white line along coasts that pulses in and out. Precompute the coast tile edges once. Where: `world.js` (coast edge list), `render.js` draw pass. Size M. _Done: a foam band just off the painted coast, built once in idle time (`shoreStep` in `world.js`), pulses in and out above zoom 0.4; only coast blocks are drawn._ _Later made cheaper: the foam is now two traced vector contours per coast block instead of an image, about 2 ms a frame._
- 45.A3 `[x]` **Seasonal ground tint.** Only winter changes the land today. Add a warm golden autumn tint and a fresh spring green, faded in like the snow mask. Where: `drawOverlays` + `winterAmt`-style `seasonAmt()` in `render.js`. Size S. _Done: autumn tints land golden and turns broadleaf trees orange; early spring is a fresh green. Tiles next to water stay untinted because the 1 px-per-tile mask can't follow the wavy painted coast._
- 45.A4 `[x]` **Ambient occlusion under buildings.** A soft dark blur around each building footprint so they sit in the ground instead of floating. Where: `drawBuilding` start, or a shadow pass before buildings in `render()`. Size S. _Done: one pre-blurred shadow sprite drawn under each building (`drawBuildingShadows`)._
- 45.A5 `[x]` **Resource patch detail.** Patches (ore, clay, fish, salt) are colour blobs. Add small scattered rocks, clay cracks, salt crystals, fish shadows. Where: `shadePx` / chunk paint in `world.js` (baked, so no frame cost). Size M. _Done: cracks in clay pits and fish shadows in shoals, baked into the terrain; other patches already had detail._
- 45.A6 `[x]` **Grass and flower specks.** Tiny scattered tufts and flowers on open grass, baked into chunks. Where: `shadePx` in `world.js`. Size S. _Done: tufts and white/yellow/pink flowers on open grass, baked into the terrain._
- 45.A7 `[x]` **Cliff and hill edges with depth.** Darker underside and a lit top rim on hills and the upland cliffs, so height reads at a glance. Where: `shadePx` (hill/mountain branch) in `world.js`. Size M. _Done: hill slopes lit from the north-west and shaded on the far side (kept subtle; stronger made the tile-shaped hill edges look like terraces)._

**45B. Buildings and towns**

- 45.B1 `[x]` **Working animations.** Windmill sails turning, sawmill blade spinning, mine cart moving, smoke only when working (smoke already exists for some). Where: `drawBuilding` in `render.js` (it gets `t` already). Size M. _Done: tractor on farms, axe at lumber camps, digger at clay pits, pick at quarries, rake at salt works, picker in vineyards, swinging fish, flickering kiln/smelter/glassworks fire, oven glow, toolsmith hammer with sparks, weaver loom, potter's wheel (sawmill blade, mine cart, paper mill wheel already moved)._
- 45.B2 `[x]` **Visible stockpiles.** Crates/sacks piling up beside a building as its output store fills, coloured by good. Shows at a glance where goods are stuck. Where: `drawBuilding`, reading `b.out`. Size S. _Done: a store's crates by the entrance now stack a second layer (up to 18) as it fills._
- ~~45.B3 **Upgrade level visible.** Each building level adds something (extra chimney, flag, bigger roof, fence). Where: `drawBuilding` per kind, uses `b.lvl`. Size M.~~ `[x]` Done: level 2 adds a fence and a flower bed to the lot, level 3 a white fence and an orange company flag (`drawLevelExtras`). Pips stay.
- ~~45.B4 **Town house variety.** Houses are one shape. Add 3–4 shapes (L-shape, two-storey, cottage with garden, shop with awning), picked from the plot seed; level 3+ towns get taller houses. Where: `drawHouse` in `render.js`. Size M.~~ `[x]` Done: five house shapes (plain, L-shape, cottage with garden, shop with awning, two-storey) from the plot seed; level 3+ towns build more tall ones (`houseShape`).
- ~~45.B5 **Town growth pop-in.** New houses scale up with a little bounce and a dust puff instead of appearing. Where: `drawHouse` + spawn time on the plot (`sim.js` sets it). Size S.~~ `[x]` Done: houses added when a town levels up (or a village is founded) grow in one after another with a bounce and a dust puff. Draw-only, not saved.
- ~~45.B6 **Idle/stalled look.** Buildings that are out of input slightly desaturate; the badge already says why, this makes it visible when zoomed out. Where: `drawBuilding` with `buildingStatus(b)`. Size S.~~ `[x]` Done: gatherers and workshops that are idle with a warning wash out to grey (`drawStalled`, status checked twice a second).
- ~~45.B7 **Construction scaffolding.** New buildings and landmarks under construction show scaffolding that fills in with progress. Where: `drawBuilding`, `drawLandmark`. Size M.~~ `[x]` Done: new and upgraded buildings show scaffolding that rises for 1.4 s, then comes down with a dust puff (`drawScaffold`); landmarks already had progress scaffolding. Draw-only: buildings still work at once.

**45C. Vehicles**

- ~~45.C1 **Distinct vehicle types.** Reefer trucks get a white box with a blue stripe, later-tier trucks are longer. Where: `drawTruckShape`. Size S.~~ `[x]` Done: reefer depots' trucks (driving and parked) have a closed white box with a blue stripe; with Bigger Trucks the box is longer and shows more cargo (`truckLong`).
- ~~45.C2 **Turning and braking.** Trucks lean slightly into turns, small dust puff when starting on dirt roads. Where: `drawTruckShape`, `emitSmoke`. Size S.~~ `[x]` Done: trucks roll toward the outside of turns (more at speed, `tr.lean` in `updateTruck`), and kick up a dust puff when pulling away on dirt roads (not highways, not in snow).
- 45.C3 `[x]` **Wakes behind ships and barges.** A fading V-shaped wake trail. Where: `drawShip`, `drawBarge` + FX. Size S. _Done: ferries and barges trail a V-shaped wake with churned water at the stern._
- ~~45.C4 **Train smoke and cars by cargo.** Steam puffs from the engine, wagon colour/shape by cargo (open for coal, tank for milk). Where: `drawTrain`. Size S.~~ `[x]` Done: steam puffs from moving engines (thin puffs when out of coal), open hopper wagons with a heap for bulk goods, round tank wagons for liquids, covered vans for the rest (`wagonKind`).
- ~~45.C5 **Plane and airship shadows** on the ground, offset by altitude, and plane takeoff/landing scale. Where: `drawPlane`, `drawAirship`. Size S.~~ `[x]` Done: planes already had both; airships now also grow as they climb and their shadow fades and shrinks with height.
- ~~45.C6 **Vehicle headlights** at night (pairs with FEATURES #33 Day and night). Where: `drawTruckShape`, `drawTrain`. Size S.~~ `[x]` Done: trucks already had headlights (#33); trains now throw a headlamp beam and flying planes blink red/green wing lights (`drawNight` in events.js).

**45D. Lighting, weather and atmosphere**

- 45.D1 `[x]` **Day/night tint and warm window lights.** The render side of FEATURES #33: multiply-blended colour over the world, lit windows and street lamps in towns. Where: end of world pass in `render()`; `win()` gets a lit colour. Size M. _Done: point 33 already had the tint, town glows and headlights; now the night is a multiplied blue (colours stay rich), glows are soft sprites, working buildings have lit windows and town roads get street lamps (`drawNight` in `events.js`)._
- 45.D2 `[x]` **Drifting cloud shadows.** Large soft blobs sliding slowly across the map. Very cheap, big mood gain. Where: screen-space pass in `render()`. Size S. _Done: `drawCloudShadows` in `render.js`, 22 soft shadows drifting east._
- 45.D3 `[x]` **Fog in the uplands / morning mist** over water and valleys, light alpha noise. Where: screen-space pass, uses region at camera. Size S. _Done: soft white mist banks over the land just after dawn (`drawMist`)._
- 45.D4 `[x]` **Better storm.** Lightning flash every few seconds, wind-bent rain, darker sea. Where: `drawStorm`. Size S. _Done: a double flash with a jagged bolt every 4–10 s during storms._
- 45.D5 `[x]` **Autumn leaves and spring petals** falling, like the snowfall. Where: new `drawLeaves` beside `drawSnowfall`. Size S. _Done: falling leaves in autumn, pink and white petals in spring (`drawLeaves`)._
- 45.D6 `[x]` **Vignette and slight colour grade** at the screen edges. Where: end of `render()`. Size S. _Done: a CSS radial-gradient overlay above the map canvas and below the UI, so it costs no canvas drawing._

**45E. Effects and feedback**

- 45.E1 `[x]` **Build/demolish juice.** Building drops in with a squash-and-stretch, dust ring on placement, debris puff on demolish. Where: `HOOK.float` / `addFX` types, `drawBuilding` scale. Size S. _Done: new buildings drop in with a squash-and-settle and a dust ring; demolished ones burst into debris and dust (`watchBuildings` in `render.js`, render-side, so loads and retries make no effects)._
- 45.E2 `[x]` **Delivery sparkle.** When a town gets a delivery, a small burst of the good's colour above the town. Where: `addFX` new type, triggered from `sim.js` delivery hook. Size S. _Done: `HOOK.deliver` (one line in `sim.js` town selling) sprays sparkles in the good's colour above the town._
- 45.E3 `[x]` **Level-up celebration.** Town level up: confetti burst and a ring pulse. Where: `addFX`, `drawFX`. Size S. _Done: town level-up gives confetti and two golden ring pulses._
- ~~45.E4 **Road placement preview** animates along the drag path, red where blocked. Where: `drawGhosts`. Size S.~~ `[x]` Done: white dashes march along the planned road; a blocked plan draws a red dashed line to the cursor and marks the target tile.
- ~~45.E5 **Selection outline.** Selected building gets a soft animated glow outline instead of a plain box. Where: `drawGhosts` / selection draw. Size S.~~ `[x]` Done: the selected building gets a pulsing golden glow (`drawGhosts`).
- ~~45.E6 **Route highlight.** Hovering a depot or link draws the routes its trucks drive, with moving dashes. Where: new pass in `render()`, data from `S.trucks` / links. Size M.~~ `[x]` Done: hovering a depot or a linked station (no tool in hand) shows its routes like selecting it does; route lines now carry moving white dashes for the direction of travel (`hoverRouteBld`, `strokePts` in qol.js).

**45F. Camera and map views**

- ~~45.F1 **Minimap** in a corner with camera box, click to jump. The 1-px-per-tile `low` canvas already exists. Where: `ui.js` + small canvas in `index.html`; uses `TERRAIN.low`. Size M.~~ `[x]` Done earlier: the minimap (bottom left) has the camera box and click/drag to jump; a click now glides there.
- ~~45.F2 **Zoomed-out map mode.** Below a zoom level, switch to clean flat icons for buildings and town names (looks tidier than tiny sprites). Where: `render()` branch on `cam.z`. Size M.~~ `[x]` Done: below zoom 0.34 buildings are flat rounded tiles in their roof colour with a dot of what they make; stalled ones are greyed (`drawBuildingIcons`).
- ~~45.F3 **Overlay views**: supply (towns coloured by shortage), traffic heat on roads, region borders. Toggle with a key. Where: new `drawDataOverlay` in `render.js`, key in `ui.js`. Size M.~~ `[x]` Done: the supply view (O) already existed; M now cycles a road traffic heat view (busy roads glow red, fades over minutes, `TRAFFIC` in network.js) and a region border view.
- ~~45.F4 **Smooth camera glide** when jumping to a building or region (eased pan + zoom). Where: `cam` handling in `render.js` / `ui.js`. Size S.~~ `[x]` Done: `glideTo` eases the camera to a target; used by focus buttons, problem list, minimap click and the chapter-start pan. Any direct pan cancels it.
- ~~45.F5 **Locked region look.** Locked regions are a flat grey tint; make them a soft fog/parchment with a dashed border and the chapter number. Where: `drawOverlays`, `drawRegionLabels`. Size S.~~ `[x]` Done: locked land is a mottled parchment fog with a dashed border where it meets open land; labels already show the chapter.

**45G. UI look**

- ~~45.G1 **Goods icons.** Goods are coloured dots/text; draw small icons (log, wheat, fish, crate…) once to canvases and use them in panels, badges and trucks' cargo. Where: new icon atlas in `render.js`, used in `ui.js`. Size M.~~ `[x]` Done: 50 goods icons (sack, log, fish, bottle, ingot, loaf, gem…) drawn once in polish.js; used for every good dot in panels and tooltips and in the building badges.
- ~~45.G2 **Panel transitions.** Slide/fade for panels, modals and toasts, button press feedback. Where: CSS in `index.html`. Size S.~~ `[x]` Done: menu, build flyout, contracts and problems slide/fade in, modal cards pop in, buttons press down (CSS in index.html).
- ~~45.G3 **Money counter tick-up** and coloured flash on big income/expenses. Where: top bar in `ui.js`. Size S.~~ `[x]` Done: the money counter rolls to its new value and flashes green or red on a big change (3% or $150+).
- ~~45.G4 **Tool cursor previews.** Cursor shows the tool icon; hover tooltip shows building cost and inputs/outputs with icons. Where: `ui.js`, `index.html`. Size S.~~ `[x]` Done: road, remove, link, belt and build tools show their own cursor (build shows the roof colour and the good); the build tooltip shows input/output icons.
- ~~45.G5 **Dark mode / high-contrast option** using the existing CSS variables. Where: `index.html` `:root` vars, settings toggle in `ui.js`. Size S.~~ `[x]` Done: Menu → Theme cycles Light / Dark / High contrast for all panels (saved in the browser); the map keeps its colours.
- ~~45.G6 **Research screen visual upgrade** (user request 2026-12-14). Make the research screen look like a proper tech tree: chapters as columns or rows, cards with an icon of what each unlocks (building thumbnail or goods icon), lines from a research to what it leads to, clear states (done, ready, locked, too expensive) with colour and a small check/lock badge, a short unlock animation when researched. Where: `openResearch`/`renderResearch` in `ui.js`, CSS in `index.html`; icons from `THUMB` and `goodIcon`. Size M.~~ `[x]` Done: chapters are side-by-side columns (scrolls to the current chapter), each card shows the buildings it unlocks (or a goods icon), state colours plus a ✓ / $ / 🔒 badge, dashed lines join a research to the next one in a neighbouring chapter (green once done; far ones show a '← needs' note), a legend, a done counter, and the card pops when researched.

**45H. Performance (keeps the new effects smooth)**

- 45.H0 `[x]` **Fix lag on zoom in and out.** Do this first in 45: zooming stutters. Profile it (45.H3 helps), then check the likely causes: `TERRAIN.draw` swapping between mini and full chunks and painting new chunks inside the frame (12 ms budget), the full-map `lockMask` / `snowMask` drawn scaled every frame in `drawOverlays`, `roadCache.path` stroked for the whole map instead of the visible part, and thousands of trees near the 0.26 zoom cutoff. Done when a zoom from fully out to fully in stays smooth on the big map. Where: `render()`, `drawOverlays`, `drawRoads` in `render.js`; `makeTerrain().draw` in `world.js`. Size M. _Done: terrain is painted at 3 resolutions (5/10/20 px per tile) and zoomed-out views use the small ones; below zoom 0.6 each chunk is drawn from one composite image with its trees, region lock and survey fog baked in; masks only draw their visible part; terrain paints less per frame while zooming. Test browser: 36–52 ms → 6–12 ms per frame at every zoom._
- 45.H1 `[x]` **Cache static layers.** Trees and houses are redrawn every frame; bake them per chunk like the terrain and only redraw on change. Where: `render.js` + chunk cache like `makeTerrain`. Size L. _Done for trees, lock and fog (see H0); houses are still drawn live, they were cheap in profiling._
- 45.H2 `[x]` **Skip invisible links.** Ships, trains, cables are drawn even when off-screen; cull with the existing `vis()` check. Where: `render()`. Size S. _Done: links whose route is off-screen and off-screen trucks are skipped._
- 45.H3 `[x]` **FPS / draw-time readout** behind a debug key, to measure the above. Where: `main.js` loop. Size S. _Done: F3 shows fps, render ms, zoom and composite count (bottom right)._
- 45.H4 `[x]` **Bake seasonal tints into the terrain composites.** Autumn/spring tint and snow are still a screen-sized overlay when zoomed in; baking them per season into the chunk images (as the zoomed-out composites already do with snow) would save a full-screen blit per frame and let the tint follow the painted coast instead of 1 px-per-tile steps. Where: `compositeChunk` / `drawSeasonTint` in `render.js`. Size M. _Done: once a season is fully in, its tint (per pixel, so it follows the painted coast) and full snow are baked into the chunk composites at every zoom; the screen-sized overlay is only drawn while a season fades in or out._
- ~~45.H5~~ `[x]` **Check zoom smoothness on a real GPU browser.** _Done: the user checked it on their machine (2026-12-15), zoom is smooth._ 45.H0 was measured in headless Chromium without a GPU (6–12 ms per frame). Use F3 on a real machine, zoom fully out and in, and note any remaining stutter here. Size S. After batch 3 the test browser shows 16–17 ms per frame at zoom 0.5–1 (shore foam ~6 ms there in software rendering); if a real browser struggles, the foam is the first thing to bake or thin out.


## ~~48. Late-chapter goals that need combined chains~~ `[x]` Done (sim.js CHAPTERS, appended so saves keep their goal ticks): ch6 make 15 lanterns; ch7 deliver 15 furniture to Honeyford; ch8 bind 10 books; ch9 reach Vinerest by two transport types + make 10 clocks; ch10 link the Crown Coast to 3 other regions + deliver 20 furniture to Kingsport. Helpers `linkedRegions(r)`, `linkTypesInto(r)`. Test `tools/playtest/late-goals.js`.

From chapter 6 on, each chapter has at least one goal built on a 3-input or 2-step chain (clocks, books, fine cloth, remedies, lanterns, stonework for landmarks), and chapter 9-10 goals mix 3+ regions and two transport types. Part of the difficulty ramp in point 12.


## ~~49. Finances that matter later~~ `[x]` Done (finance.js): **upkeep surcharge** past 60 assets (buildings, trucks, belts, line legs): ×(1 + 0.4·(extra/100)^1.5), shown in the ledger; **stepped loan interest** (1% a day on the first $5,000, 1.5% up to $10,000, 2.5% above) and owing $12,000+ with a negative bank costs 1 reputation a day; a **quarterly report** every season (toast + ledger table): sales, upkeep and profit per chain, where a chain's upkeep includes its share of the gatherers and workshops that fed it, plus hauling and interest lines and goods made but never sold. Test in `tools/playtest/economy.js`.

Money pressure that grows with the realm: upkeep rising with network size (more than linear past a threshold), loan interest that bites if you over-borrow, and a quarterly summary that shows profit per chain so the player sees which chain loses money. Part of the difficulty ramp in point 12.

## ~~50. Logistics tools for big networks~~ `[x]` Done (logistics.js): a depot's **service area** (depot panel → Choose buildings; its trucks only take jobs to or from those, shown with a dashed outline), **transfer hubs** (warehouse panel → Make this a transfer hub: it stocks what the lines leaving its roads ask for and its stock goes to stations first), and a **fleet panel** (key F or Menu → Fleet: trucks out, how busy over the last ~25 s, Idle / OK / Overloaded, jump to the depot). Test in `tools/playtest/transport.js`. Balance (for 12): hub bonus 300 and the overloaded rule (over 90% busy, no truck home, work waiting) are first guesses. **Checked (transport thread):** kept. Dispatch scores goods by want priority ×1000, so 300 only decides between sources for the same station: the hub wins unless another source is about 150 tiles closer. The overloaded rule averages over 25 s, so one busy moment doesn't flag a depot.

As the networks grow, give the player tools to manage them: depot assignments (a depot serves only chosen goods or buildings), transfer hubs (a warehouse that sorts goods between road networks and links), and a fleet panel showing idle and overloaded depots. Part of the difficulty ramp in point 12.

---

## New mechanics for "harder over time" (points 54–59, 2026-12-14)
These are mechanics, not number tuning: they keep earlier work relevant while the player expands, and they switch on chapter by chapter. Numbers in them are starting values for point 12. Order = priority. All six done on `claude/project-thread-x3r6po` (code in `harder.js`, test `tools/playtest/harder.js`).

## ~~54. Neglected towns decline~~ `[x]` done in `harder.js` (`townNeglect`, called from the daily town check in `sim.js`). Towns in the current chapter's region are exempt; a drop costs 3 reputation; warnings as toasts, in the town panel and in the problems list; `neg` saved per town. Test `tools/playtest/harder.js`.
From chapter 3, a town that has had none of its wants in stock for 3 days in a row starts losing growth progress, and after 3 more days it drops a level (never below level 1, never below the level a finished chapter goal asked for while that chapter runs). The town panel and the problems list warn a day before. So old regions need their supply kept up while you build new ones. Free play uses it too.

## ~~55. Chapter conditions~~ `[x]` done in `harder.js` (`CONDS`, `condRoll`, `condOn`). Seven hardships: Fuel shortage (only once trains burn coal), Labour shortage, Tight credit, Restless year, Busy roads, Lean times, Worn fleet. Two are offered on the chapter screen above the goals, the first is preselected, the pick shows on the goals card and is saved (`cond`, `condOpts`). Not in free play or challenges. Bridge repairs left out (needs point 57). Test `tools/playtest/harder.js`.
From chapter 4, each chapter draws one ongoing condition that lasts the whole chapter, shown on the goals card and the chapter screen. Examples: Fuel shortage (trains burn 50% more coal), Labour shortage (buildings need 1 more worker), Bridge repairs (one long bridge closed), Tight credit (no new loans), Wet year (rivers flood twice as often), Busy roads (congestion starts earlier). The chapter screen offers a one-time choice of two.

## ~~56. Changing tastes in big towns~~ `[x]` done in `harder.js` (`fashionDay`, `fashionOf`): each season a level-3+ town adds one in-fashion good from what the company has made (price 24+, not already a base want). It is a normal want (stock, happiness, shortages), pays +30% and grows the town 1.5× faster, shows 👒 in the town panel, toast on change, saved per town. Note for point 12: the fashion want also counts in the daily shortage check, so an unserved fashion can cost reputation. Test `tools/playtest/harder.js`.
A town at level 3+ adds one rotating "in fashion" luxury want (from goods unlocked so far: cider, honey, candles, jewellery, books, clocks, fine cloth…) that changes each season. Supplying it gives a growth and price bonus, missing it costs a little happiness. The player has to keep re-routing chains instead of building once.

## ~~57. Heavy loads and weak bridges~~ `[x]` done in `harder.js` (`weakBridges`, `heavyMult`) + research **Stone Bridges** (ch. 4, $1,800, `data.js`). Simpler than planned: trucks don't re-route, they crawl at 35% speed over road bridges of 3+ water tiles while carrying ore, coal, stone, iron or bricks. Wooden bridges are drawn brown, stone ones grey (`drawRoads`). One-time explainer toast. Test `tools/playtest/harder.js`.
Heavy goods (ore, iron, stone, coal, bricks) can't cross wooden road bridges longer than 2 tiles. Research "Stone bridges" (chapter 4) or rebuild a bridge as a stone bridge ($ per tile) to lift it. The route planner and road ghost show which bridges are wooden. Trucks with heavy goods route around them.

## ~~58. Road wear and repairs~~ `[x]` done in `harder.js` (`wearTick`, `wearMult`, `drawWear`, building **Road Crew** $300 in Logistics). From chapter 3 each moving truck wears its tile (more when loaded); tiles past 60 wear slow trucks down to 55% at 100; a crew repairs every road tile within 10 tiles (+2 per level). Worn tiles show potholes and cracks; one-time explainer toast; `S.wear` saved. No separate wear view yet. Test `tools/playtest/harder.js`.
Busy road tiles wear down with truck traffic. Worn tiles slow trucks down (like winter). A Road Crew building ($, Logistics, chapter 3) repairs worn tiles within 10 tiles over time. Without one, roads in old regions slowly get worse. A wear view joins the traffic view (M).

## ~~59. Bandits on remote roads~~ `[x]` done in `harder.js` (`banditTick`, `safeTiles`, building **Watch Post** $250 in Logistics). From chapter 7 a loaded truck on a road more than 20 tiles from every town and 12 from every Watch Post is robbed about 0.6 times per day spent there and loses half its load (counted as lost in transit and `stats.robbed`). Toast explains the Watch Post the first time. Test `tools/playtest/harder.js`.
From chapter 7, trucks on roads more than 20 tiles from any town or Watch Post can be robbed now and then (cargo lost, shown as an event). A Watch Post ($, Logistics) protects roads within 12 tiles. Rail, water and air are safe.

## Late-game content round 2 (points 60–63, 2026-12-14, transport thread)
New content and late-game goals that reward linking regions together. Order = priority. Owner: `claude/project-thread-esbt24`.

## ~~60. Regional specialties~~ `[x]` done in `late.js` (`SPECIALTY`, `specMult`, ⭐ in the town's wants and panel). "Made in its home region" means a building of yours there produces it (goods lose their origin in warehouses and on lines). Test `tools/playtest/late-content.js`. Balance (for 12): +40% on top of fashion and saturation.
Each region has one specialty good it makes best (Valley bread, Eastmoor tools, Lakelands pottery, Harbour Coast salted fish, Frost Uplands cheese, Quarry Hills stonework, Bramble Heath honey, Silver Peaks jewellery, Archipelago wine, Crown Coast water). A specialty made in its home region and sold in a town of another region pays +40% (shown as ⭐ in the goods tooltip and the town panel). Pushes long cross-region routes instead of local loops.

## ~~61. Grand Exhibition in Kingsport~~ `[x]` done in `late.js` (`exhDeliver`, panel section in Kingsport, `S.exh` / `S.exhDone` saved, 4th free-play goal). Counts goods Kingsport takes in, so it rides on Kingsport's wants (12 of its ~13 at level 4). Test `late-content.js`.
From chapter 9 (and in free play), Kingsport hosts a Grand Exhibition: deliver 5 of each of 12 different goods to it (any goods, specialties count double). Progress shown in Kingsport's panel; finishing pays $8,000 and +15 reputation once, and Kingsport keeps a +10% price bonus. A free-play goal too.

## ~~62. Lighthouses~~ `[x]` done in `late.js` (`KINDS.lighthouse` 1 × 1 on the shore, `lhSpeed` in `linkSpeed`, storm check in `updateLink`, `drawLighthouse` with a night beam). Speed bonus is per line: +20% × share of its harbours that are lit. Test `late-content.js`.
A Lighthouse (Logistics, research Shipping, $700, coast tile, upkeep $4) makes ferries 20% faster on legs that start or end within 20 tiles of it, and storms only hold back ferries whose harbours have no lighthouse in range. The light shows at night.

## ~~63. Relief convoys after hazards~~ `[x]` done in `late.js` (`reliefStart`, called from `hazardStart` in events.js): a contract with `relief: 1` for the hazard region's town, one at a time per town, 🚑 on the contract card. Reward = 1.5 × goods value + $200. Test `late-content.js`.
When a region hazard hits (flood, rockfall, wildfire, avalanche, blizzard, tides), the nearest town asks for a relief load: 20 of one of its base wants within 4 days. Delivered in time: +6 reputation and a cash reward; missed: −3 reputation. Shown as a contract with a red cross.

## ~~64. Chapter-by-chapter tutorial and first-time tips~~ `[x]` (merged with the user request 2026-12-15: "the tutorial should explain everything chapter by chapter when new stuff is introduced")
Short, dismissable tips that appear the first time a system matters: chapter hardships, fashions, road wear, bandits, loans, transfer hubs, lighthouses, relief convoys, train fuel, belts, multi-stop lines, specialties, the exhibition, highways, survey, the fleet panel. One small card at a time (not a toast), each shown once, seen ids in localStorage, a Menu setting "Tips: on/off". Plus a chapter tutorial: when each chapter starts, a step-by-step walk through every mechanic that chapter brings in.
_Done in `tips.js`: a card above the minimap (hidden while any modal is open). **Chapter tips** (`CH_TIPS`): when a chapter starts (after its screen closes), 3 to 8 cards explain what is new in it, with Next / Skip chapter tips: ch1 basics (gather, roads and depots, towns, reputation, goals, research, upgrades and money, seasons), ch2 railways, one depot per network, deposits, specialties, ch3 barges, town streets, road wear, declining old towns, junctions and the road goal, ch4 ferries, hardships, warehouses and hubs, heavy loads, spoiling, ch5 cable cars, train fuel, cold towns, multi-stop lines, hazards, ch6 highways, belts, rockfalls, ch7 bandits, cold trucks, wildfire and sickness, ch8 airships, villages, avalanches, ch9 planes, exhibition, two ways in, ch10 pipelines, waste, the final goal. Free play gets the ch1 basics. **First-time tips** (`FIRST_TIPS`, 28): contracts, spoiling, breakdowns, loans, empty bank, rival, hazards, relief convoys, winter coming, fashions, saturation, specialisation, heavy loads, worn roads, bandits, train fuel, declining town, fleet panel, transfer hubs, survey, belts, multi-stop lines, lighthouses, specialties, exhibition, sickness, village sites, night; checked once a second, after the chapter's own tips. Seen ids in localStorage `lh_tips`. Menu: "Chapter guide" replays the current chapter's tips, "Tips: on/off". While tips are on, the old one-off explainer toasts (heavy loads, road wear, bandits, train fuel) are left out so nothing shows twice. Test `tools/playtest/tips.js`._

## Road traffic and network design (points 69–73, user request 2026-12-14)
Make road layout a puzzle of its own: where roads meet, how wide they are and which way traffic flows decides how fast goods move. Builds on congestion and highways (point 28, `congestMult` / `S.road = 2` in `network.js`), road wear (58) and the traffic view (M). Haulage's own take: trucks only, tile roads, no cars or commuters. Order = priority.

## ~~69. Junctions that slow traffic~~ `[x]` done: a road tile with 3 or 4 road neighbours (building entrances don't count) is a junction; trucks on it drive at 70%, ×0.75 more for each other truck on it (min 35%). A queue of 4+ trucks on and next to a junction counts as busy; 30 s busy over today and yesterday puts "Busy junction" in the problems list. Traffic view (M) marks junctions with ◆ (red and the queue when busy). Code `roads.js` (`juncMap`, `junctionMult`, `juncTick`), hooked into `updateTruck` and `tick`. Each day also records the average truck speed share and the truck-seconds lost to traffic (for 73). Numbers to tune in point 12. Test `tools/playtest/roads.js`.
A road tile with 3 or 4 road neighbours is a junction. Trucks slow down crossing it (say 70% speed), and more when several trucks arrive at once (they take turns, so a busy junction queues). Junctions show in the traffic view with a small marker and a "busy junction" warning in the problems list. This is the base the next points fix; tune with point 12.

## ~~70. Roundabouts and traffic lights~~ `[x]`
_Done: research *Traffic Control* (ch. 3, $1,200). Click a junction (select or road mode) to open its panel. **Roundabout** ($120): trucks never queue and cross at 90%; needs the 4 corner tiles free and keeps them free of buildings; drawn as a ring with a green island. **Traffic lights** ($80): north–south and east–west take turns (5 s each, or 7/3 s when one direction is set as the main road); trucks stop at the line on red and queue visibly; a lit junction crosses at 85% with no extra slowdown from traffic. Controls vanish when the junction stops being one. In a busy 5-minute crossing test: plain junction 255–262 trucks through, lights 331–334, roundabout 343. Code `signals.js` (hooks: `junctionMult` in roads.js, `updateTruck`/`canPlace`/save in sim.js, panel via `renderVehInsp` in qol.js). Test `tools/playtest/traffic.js`._
Two junction upgrades, placed by clicking a junction in road mode (research *Traffic Control*, chapter 3). **Roundabout** (3 × 3 tiles, $120): no stop, trucks flow through at 90% speed, but it takes the space. **Traffic lights** ($80, 1 tile): turns alternate in phases, so a busy junction stops jamming but each truck may wait a short time; a light can favour one direction from its panel (the main road gets the longer green). Both drawn on the map; trucks visibly queue at red.

## ~~71. Multi-lane roads and fast lanes~~ `[x]`
_Done: road tiles are road (1), highway (2) or four-lane road (3). On highways only trucks going the same way count for congestion (oncoming traffic has its own lane), so a one-way convoy can now jam a highway; a four-lane road (research *Four-lane Roads*, ch. 6, $3,000, +$60/tile) takes twice as many before slowing. A fast lane (+$15/tile, on highways or four-lane roads, makes a plain road a highway first) lets trucks carrying their depot's express good or a perishable drive +30% and skip congestion; dragging over a marked stretch again removes it. Road mode: buttons in the hint bar (Road / Highway / 4-lane / Fast lane), or Shift / Ctrl / Ctrl+Shift-drag; the ghost shows "2 lanes" / "4 lanes" / "fast lane". Four-lane roads are wider with dashed lane lines, fast lanes a teal band. Code `lanes.js` (hooks in `congestMult`/`congestTick` in network.js, `updateTruck` and save in sim.js, `drawRoads` and road ghost in render.js, hint bar in ui.js). Test in `tools/playtest/transport.js`. Balance note for 12: highways now jam under heavy one-way traffic (before they never did)._
Turn the highway into a range: **2-lane road** (the current highway: no congestion from oncoming trucks), **4-lane road** ($60/tile extra, research in chapter 6; one tile wide, drawn with more lanes and a higher congestion limit) that carries twice the trucks before slowing, and a **fast lane**: a highway marked "express" lets only trucks carrying the depot's express good (32) or perishables use its fast side at +30% speed. Lanes are drawn on the road; the road ghost shows the lane count while dragging.

## ~~72. One-way roads~~ `[x]` done: Alt-drag in road mode (builds missing tiles first) marks the road one-way in the drag direction, drawn with white chevrons; the same drag again makes it two-way. Junction tiles and entrances stay two-way; trucks can't drive against the arrows or enter backwards, sideways turns are fine. One-way tiles count half the trucks for congestion. Every road network must stay strongly connected: a drag that would cut off any tile (dead ends, the only road to a building) is refused with a reason, and a later road removal that breaks this turns that network's one-way tiles two-way with a toast. Routes: `field` / `pathTiles` in `sim.js` use `canGo`; `S.ow` saved. Code `roads.js`, test `tools/playtest/roads.js`. The road bar also has a One-way button (merged with the point 71 road kinds).
In road mode, Alt-drag (or a toggle in the road card) makes a road one-way in the drag direction, drawn with arrows. One-way roads have no oncoming traffic, so they count half the trucks for congestion, and two parallel one-way roads make a cheap loop round a busy town. Route planning respects direction; a one-way road that leaves a building unreachable is refused with a reason.

## ~~73. Traffic goals and a road score~~ `[x]` done: from chapter 3 each campaign chapter has a bonus road goal under its goals (not needed to finish the chapter), cycling: trucks at 75%+ of full speed for 3 days, no junction jams (no queue of 4+ for over 10 s a day) for 3 days, trucks in the chapter's new region at 75%+ for 3 days; the threshold rises 5 points every 3 chapters (max 90). Days need 2+ truck-minutes on the road to count; a bad day resets the streak. Reward $400 × chapter and +3 reputation. Statistics screen (Overview) has a Road score card: average truck speed, truck-minutes lost to traffic per day, the road goal, a speed chart and the worst junctions. Speed share = actual top speed / speed with no traffic (congestion, junctions, trucks ahead). Daily fields `tsp`, `tlost`, `tmv`, `tvr`, `jb` in `S.hist`; `S.roadGoal` saved. Code `roads.js`, test `tools/playtest/roads.js`. Thresholds and reward to tune in point 12.
A small goal per chapter from chapter 3 on, like "no junction with a queue of 4+ trucks for 3 days" or "average truck speed above 80% in Ashford", and a road score in the statistics screen (average truck speed, worst junctions, time lost to traffic per day). Gives the network-design side its own reward, and point 12 a number to balance against.

## ~~75. Full event log~~ `[x]` (user request 2026-12-14), done: key `E` or the list button in the top bar (with an unread badge), clicking a toast opens it too. Every toast except error beeps is kept in `S.evlog` (saved, last 500) with day, time, category, region and a place (the first town or region named, or `HOOK.toastAt(x, y)` before a toast). Grouped by day, newest first; filters by category and region, a search box, entries expand to details with Show on map. Code `eventlog.js`, test `tools/playtest/eventlog.js`. Possible follow-up: call `HOOK.toastAt` from more toasts (breakdowns, bandits, hazards) so they jump to the exact spot instead of the nearest named town.
A complete, expandable log of everything that happened, opened from the top bar or a key: every toast (events, hazards, contracts, goals, town level-ups and declines, bandits, breakdowns, rival moves, research, money warnings) kept with day and time, grouped by day, newest first. Each entry expands to its details and has a "Show" button that jumps the camera to the place. Filters by type and region, a search box, kept in the save (capped, e.g. the last 500 entries). Builds on `S.log`, which already exists.

## ~~76. UI overhaul~~ `[x]` (user request 2026-12-15), done: the building bar is at most 860 px wide, centred over the dock, with its ‹ › arrows (`#fly` CSS in `index.html`). Research screen: a ◀ ▲ ▼ ▶ pad, chapter buttons 1–10 that jump to their column, a "Ready now (n)" button that cycles through and highlights what you can buy, arrow keys / WASD pan the tree instead of the map, drag to pan, and the wheel moves on to the next chapters at the bottom of a column; the tree scrolls both ways inside the sheet (`researchNav` / `initResearchNav` in `ui.js`). Test `tools/playtest/ui-overhaul.js`.
- **Building bar too wide:** the building menu (`#fly`, `refreshDock` in `ui.js`) stretches across the whole screen width (screenshot: `docs/ui-building-bar-too-wide.png`). Make it a compact panel sized to its content (centred over the dock, with a sensible max width and the existing ‹ › scroll arrows when it doesn't fit), so it no longer covers the map edge to edge.
- **Research screen navigation:** add more intuitive controls to move around the tech tree: visible up/down/left/right buttons (or a small pad), arrow keys / WASD to pan, drag to pan, mouse-wheel scrolling in both directions, and a "jump to what I can research now" button.

## 74. Mobile playability `[ ]` DO LAST: only start when everything else in this file is done (user request 2026-12-14)
Make the game playable on phones and tablets: touch controls for every action (tap to select and place, drag to pan and build roads, pinch to zoom, long-press instead of right-click to cancel, a rotate button instead of `R`), no hover-only information (tooltips on tap), a layout for small and portrait screens (dock, goals card, panels and modals that fit and scroll), bigger touch targets, and acceptable speed on mobile GPUs. Test with Playwright's phone and tablet emulation.

## Workstreams for parallel agents

Grouped so that each workstream mostly touches different code. `data.js` and `sim.js` are shared by almost everything, so each workstream merges into the base branch one after another, rebasing first. Inside a workstream, do the points in the order listed.

- **A. Transport and network** (`sim.js` links, trucks and vehicles; `render.js` vehicles and roads): 7, 8, 9, 28, 29, 30, 31, 32.
- **B. Production and goods** (`data.js` goods and kinds; `sim.js` production tick; building panel): 10a–10h, 25a–25j, 17, 26, 27.
- **C. Economy and towns** (`sim.js` selling, town growth and contracts; town panel): 14, 16, 20, 21, 22, 24, 23, 19.
- **D. World, events and rival** (`world.js`, events in `sim.js`, render overlays): 15, 18, 33, 34, 39.
- **E. UI, content and quality of life** (`ui.js` mostly): 1, 2, 40, 41, 42, 36, 37, 35, 43, 44, 38.
- **F. Graphics** (`render.js` drawing, `world.js` terrain baking, CSS): 45.H0 first, then 45.H2, 45.H3, then the rest of 45 starting with the suggested first batch. Vehicle drawing (45C) touches the same functions as workstream A, so merge after A's vehicle changes; 45.D1 goes with 33 (D), 45.E6 / 45.F3 with 41 / 40 (E).
- **After workstreams A–E are merged, in order:** 11 (difficulty), 12 (balance bot), 13 (docs, tests, screenshots).

Cross-workstream dependencies: 9 (pipelines, A) needs 10f (water, B); 25j (B) needs 16 (C); 38 (E) needs 25 (B); 39 (D) needs 19 (C); 29 (A) adds coal demand at stations, coordinate with B's charcoal (25a). Do those points late in their workstream.

---

## Bugs and balance notes
- ~~Small statistics charts (Reputation, Trucks over time, road score): the last day label and "Today so far" (same day number) overlap at the right edge ("Day 6Day 7").~~ `[x]` Day labels are now placed from the right: the live entry says "Today" and any label that would touch its neighbour is skipped (`svgChart` in stats.js). Test `tools/playtest/chart-labels.js`.

- Balance (from 119): in the campaign bot run, Frostholm is founded 4 days into chapter 5 but the bot then misses "Get Frostholm through a winter": its one colliery's coal mostly goes to the cable car (train fuel), so Frostholm is 50–90% short in each winter. Before 119 the chapter ended in 13 days on the first winter. Check whether cold towns should outrank fuel at stations, or chapter 5 needs a hint to build a second colliery.

- (48) New late goals are untuned: counts (15 lanterns, 10 books, 10 clocks, 20 furniture) still get the chapter's goal scaling. Kingsport only wants clocks at level 5, so ch10 asks for furniture instead; if clocks should matter in ch10, move them to Kingsport's level-4 wants. Point 12 should check the chapter timers still fit.

Found while building; fix or tune these as their own points.

- ~~Bug (user, 2026-12-15): a new bakery looked broken: its goal didn't tick, it said "Working" with no wheat, and trucks ignored it.~~ `[x]` Cause: the game was paused (nothing runs, goals were only checked in the game tick), and a workshop that never ticked had no state, so its status fell through to "Working". Fixes: build and road goals are checked right after you place a building or drag a road, even while paused; a workshop with no state yet says "Waiting for …"; building while paused shows a toast once per pause ("The game is paused…", `pausedHint` in ui.js). Same family as the depot bug: highways and 4-lane roads (`buildHighway` in network.js, `buildLanes` in lanes.js) now also join an unjoined entrance they touch. Test `tools/playtest/paused-build.js`.
- ~~Two playtests fail on main (found 2026-12-16 during point 124): `late-content.js` always stops at line 78, and `harder.js` check 56 (fashion) fails in some runs.~~ `[x]` Fixed 2026-12-24. late-content: the test was wrong; since point 119 the region town is an unfounded site, which (rightly) asks for no relief, so the test now founds the towns first. Its occasional "reading 'goals'" page error was a game bug: a chapter number past the last one (tests, old saves) left `chapDef()` empty; it now clamps to the last chapter. harder 56: the test faked "made" goods that were still locked, so a locked fashion showed 🔒 instead of 👒; the fashion pool now only draws goods you can make (`goodOpen`), and the test unlocks them. Also found harder 59 (bandits) flaky: the safe-tile cache (`safeTiles`) could survive a new or loaded game with the same building count, so a watch post from the old game still guarded roads; the cache is now tied to the game.
- ~~Bug (user, 2026-12-15): truck depot sends no trucks.~~ `[x]` Cause: since point 93, a road dragged up to the tile next to an entrance (not onto it) left the building unjoined, and such a building still counted as "on a road" (its entrance tile was its own tiny network), so no "Connect the entrance" warning showed. Fix (`entJoinRoad`, `ensureNets` in sim.js): an entrance that joins no road yet joins a newly dragged road that touches it (entrances with a road keep their choice, point 93), and an unjoined entrance now has no network, so the building shows the link warning. Loading a save joins any unjoined entrance that has exactly one road beside it. Test `tools/playtest/roadconn.js`.
- ~~Bug: `tools/playtest/transport.js` multi-stop check failed about 1 run in 3.~~ `[x]` Cause: a random rockfall in the Quarry Hills blocked the road to the far station. The playtest now switches random events off.
- ~~Bug (flaky test): `fixes-and-content.js` "salt works + curing house make salted fish" failed about 1 run in 4.~~ `[x]` Random events are now off in that test. The "rival snaps up an offer" test in the same file (flaky about half the time) now only checks its own offer, since a new random offer can appear meanwhile.
- ~~Bug: train fuel stalled rail lines that have no coal on any stop's roads (for example a line inside the Valley) as soon as chapter 5 starts.~~ `[x]` A train with an empty tender no longer stops: it crawls at 40% speed (`NOFUEL_SPEED` in network.js) until it finds coal, and the station still shows the warning. Balance (for 12): check 40% is a strong enough push to bring coal. **Checked (transport thread):** kept. A coal-less line moves 40% of its cargo, a clear loss next to 1 coal ($12) per trip, and the station warns.
- ~~Balance (for 12): congestion (more than 3 trucks on a tile) and the $3/$5 tolls are untested in a long game; check they matter without hurting.~~ `[x]` **Measured (transport thread):** a busy valley with 14 to 42 trucks never had more than 3 moving trucks on one tile, so congestion never fired. It now counts moving trucks on the 3 × 3 tiles around a truck (more than 3: −10% each, down to 50%); the same valley now slows 1–2% of truck movement, mostly where roads meet near towns, so highways pay off at busy junctions without hurting. Tolls kept: $3–5 a crossing is about 3–5% of a truck load's value, visible in the ledger but small.
- ~~Balance (for 12): conveyor belts (24 goods a day) and pipelines (40 a day each way) are fixed rates; check they are worth their cost next to trucks.~~ `[x]` **Checked (transport thread):** belts were fine at level 1 (a level-1 workshop eats about 20 inputs a day) but choked an upgraded one, so a belt now runs at its source's level speed: 24 / 36 / 48 a day (`beltTime` in network.js). Pipelines kept: $24 a day upkeep for 40 a day each way is clearly worth it for wine and cider (~$40 each) and still pays for water ($8).
- Balance (for 12): endless levels add one luxury good per level with 50% more points each (point 105); check late free play stays fun and towns can actually reach the higher levels.
- ~~Balance (for 12): a workshop whose input a nearby town also buys starves. In the salt-fish playtest Saltmere took about 47 of 50 fish and the curing house got 2 or 3, even when marked as priority. Trucks score town wants (prio 2) above workshop inputs; consider ranking a workshop input above a town want the town already has in stock. The playtest now marks the curing house as priority and waits up to 12 minutes, and the flake is gone.~~ `[x]` Fixed in 12: a town shelf over half full now waits behind workshop inputs.
- ~~Idea: multi-stop lines only run back and forth; a "loop" option (last stop back to the first) would suit ferries and planes.~~ `[x]` Done: ferry, plane and airship lines with 3+ stops get a "Run in a loop" button in a stop's panel (the closing leg costs like a normal leg). The vehicle then always goes on to the next stop round the loop; adding or removing a stop switches the loop off. Saved. `setLoop` in `sim.js`, test `tools/playtest/loops-replays.js`. Balance (for 12): check whether loops should be cheaper to run than back-and-forth lines. **Checked (transport thread):** kept as is. A loop pays one extra leg but visits every stop once per round, where back-and-forth visits the middle stops twice and the ends once; on a triangle of ports the loop is already the shorter route.
- ~~Idea: keep timelapse frames across reloads (small JPEG data URLs in a separate localStorage key, not the save).~~ `[x]` Done: the last 120 frames go to `haulage.timelapse`, tagged with a game id (`S.gid`, saved); a retried chapter drops frames from the days it rewound. `extras.js`, test `loops-replays.js`.
- ~~Idea: a per-challenge best time on the welcome screen, next to the achievements.~~ `[x]` Done: best days per challenge in `haulage.challengeBest`, shown on each challenge button and on the win screen ("new best"). `extras.js`, test `loops-replays.js`.
- Balance (for 12): second landmarks cost $9k–25k plus goods from late chains; check towns reach level 4 early enough to build them in the campaign.
- Balance (for 12, from point 49): first guesses to tune with the bot: NET_FREE 60 assets, NET_K 0.4, NET_POW 1.5 (a 160-asset network pays ×1.4 upkeep); loan tiers 1% / 1.5% / 2.5% at $5,000 / $10,000; creditor warning at $12,000 debt with a negative bank (−1 reputation a day). Check a late chapter-10 network isn't crushed by the surcharge. **Transport thread estimate:** a chapter-10 network of ~170 assets (70 trucks, 80 buildings, ~10 legs) pays ~$1,000 a day base upkeep, plus ~$460 surcharge. Not crushing; since the production thread finds late money too high, NET_K 0.4 → 0.6 is the suggested lever, left to the production thread's bot runs because it shifts chapter pacing. Loan tiers kept: $50 a day on $5,000 bites early and is small late.
- ~~Idea: pipelines could get more pumps on one line, like multi-stop lines (they stay two-ended for now).~~ `[x]` Done as point 77.
- ~~Bug (user, 2026-12-16): the research screen seemed to reload on every completed delivery at any town.~~ `[x]` Cause: the screen refreshes every 0.2 s and rebuilt all of its HTML whenever any text changed; money (shown at the top, in "Need $X more" and in Ready/Too expensive states) changes on every delivery, so the whole tree was swapped out, replaying the pop-in and redrawing the lines. `renderResearch` in `ui.js` now compares a layout key without the money parts and patches money, the Ready now button and card states in place (`researchPatch`). Test `tools/playtest/research-live.js`.
- ~~Bug (user, 2026-12-15): the fleet panel (key F) replayed its pop-up animation several times a second.~~ `[x]` Cause: the panel refreshes every 0.2 s and swapped in a new `.sheet` element whenever a number changed, restarting its pop-in animation. `renderFleet` in `logistics.js` now keeps the sheet and only replaces its contents (scroll position is kept too).
- ~~Bug (test): `tools/playtest/roads.js` failed 2 checks on 2026-12-15.~~ `[x]` The chapter 3 bonus road goal only shows on the expanded goals card (it starts collapsed since point 91), so the test now opens the card first; the game is right. The One-way button check failed on main at that time and passes on the current main (3 runs in a row), with no change needed.
- Bug (flaky test, found 2026-12-15): `late-content.js` sometimes logs the page error "Cannot read properties of undefined (reading 'goals')". The playtest helper `H.openAll()` sets the chapter to 99, and if the goals card renders in that state, `chapDef()` has no chapter 99. It passed 3 of 4 runs. Fix idea: `chapDef` should fall back to the last chapter, or `openAll` should use `CHAPTERS.length`.
- Test note (2026-12-15, train thread): `harder.js` check 56 fails on main too: its fashion (clocks) is a good the test town can't get yet (no research in the test), so the town panel shows it as 🔒 without 👒. Test setup issue, not a game bug; fix the test by giving it the research.

## Not planned

- Republishing the "Little Haulage" artifact on claude.ai, unless asked.
