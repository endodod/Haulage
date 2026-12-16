# Little Haulage

A cozy logistics builder for the browser. You start with an empty valley and build a haulage company: farms, mines and workshops on resource patches, truck depots and roads, and later trains, barges, ferries, cable cars, airships, planes, conveyor belts and pipelines to keep ten towns supplied.

No build step and no dependencies: plain JavaScript and Canvas 2D.

![Cable car up to the Frost Uplands](docs/screenshots/cable-car.png)

## Run it

On Windows, double-click `start.bat` (it needs Python). On any system:

```bash
python3 serve.py
```

The game opens at http://localhost:8765/. To update, run `git pull` and reload the page; the server can keep running.

The game autosaves in the browser (`localStorage`). Saves belong to the browser and the address, so always play in the same browser at http://localhost:8765/ and your progress stays through updates. If an update can't open your save, the save is kept: Menu → **Open rescued save** tries it again after the next update.

## The campaign

One large map (240 × 160 tiles), ten regions, each locked until its chapter starts. Every region sits behind a barrier that roads can't cross.

| Chapter | Region | Barrier / new transport | Main goals | Days |
|---|---|---|---|---|
| 1 | The Valley | Trucks, bridges | Bread, bricks, planks; Millbrook level 3 | 30 |
| 2 | Eastmoor (behind the ridge) | Trains (tunnel through mountains) | Iron, tools; Woolhaven level 3 | 28 |
| 3 | The Lakelands (behind a chain of lakes) | River barges | Pottery; Fernwick level 3 | 30 |
| 4 | Harbour Coast (across a strait) | Ferries | Glass, fish pie, warehouses | 30 |
| 5 | Frost Uplands (above cliffs) | Cable cars; multi-stop lines; trains burn coal from now on | Coal through winter, cheese | 32 |
| 6 | The Quarry Hills (behind a second ridge) | Trains; conveyor belts, highways | Tools and iron for Stonebridge, lanterns | 32 |
| 7 | Bramble Heath | Roads; refrigerated trucks | Cloth, cheese and furniture for Honeyford | 32 |
| 8 | The Silver Peaks (across a gorge) | Airships (cable cars can't cross the gorge) | Coal for Silverdale, books | 34 |
| 9 | The Archipelago | Planes | Wine, clocks; Vinerest reached by two kinds of transport | 36 |
| 10 | The Crown Coast | Ferries or planes; pipelines | Link the coast to 3 regions; Kingsport level 4; all towns level 3 | 40 |

Later chapters are harder: towns use more, upkeep, events and shortage penalties grow, winter burns more coal and goal counts rise a little. The chapter screen says what changed.

**You can lose.** Reputation (start 60, max 100) drops when towns you supply run short, contracts fail, you end a day in debt, or you miss a chapter deadline (−20, plus 8 extra days). At 0 the company folds; you can retry the chapter from its checkpoint or start a new campaign.

Each chapter is rated with up to three stars: **Early** (5+ days to spare), **Reliable** (no failed contracts) and **Fresh** (spoilage under 3% of deliveries). Each star adds $500 to the chapter bonus.

Other systems: seasons (winter slows farms, stops dairies, slows trucks), day and night (trucks drive slower at night unless the town got lanterns that day), perishable fish and milk, warehouses with per-good Off / Surplus / Stock modes, delivery priorities, daily upkeep, town contracts, research per chapter (shown as a tech tree), and per-building upgrades. At level 3 a building picks a specialisation (Big, Fine, Fast or Efficient), and buildings right next to their supplier get a short-haul bonus.

## More to do

- **Landmarks.** Every town has one (the Great Windmill, Market Hall, Clock Tower, Great Bridge, Observatory, Royal Palace and more). Once a town is big enough, pay to start building, and your trucks deliver the materials. A finished landmark makes its town pay 20% more and grow 25% faster, and gives +10 reputation. At level 4 (Kingsport 5) each town has a second, bigger landmark built from late goods like stonework, clocks and books.
- **Events.** Every few days something happens: a festival in a town (one good sells out three times as fast and pays 50% more), a storm that keeps ferries in port, a bumper harvest, or a cave-in at a mine or pit. Each region also has its own hazard: floods in the Lakelands, rockfalls in the Quarry Hills (clear them from the event list), wildfire on the heath, avalanches in the Silver Peaks, blizzards in the uplands and spring tides on the Crown Coast.
- **More production chains.** Salt flats on the Harbour Coast feed a Salt Works; the Curing House turns fish and salt into salted fish that never spoils. Also Pottery (clay), Paper Mill (logs) and Lampworks (glass + iron → lanterns). Later: orchards and cider, ice houses (ice stops warehouse spoilage), stone and masonry, beehives with honey, wax and candles, silver and jewellery, water wells, mail between towns, waste and recycling, and three-input goods such as clocks, books, fine cloth and remedies. Every town has a level 4, and Kingsport a level 5.
- **Late-game extras.** Each region has a specialty good (Valley bread, Eastmoor tools, … Crown Coast water) that pays 40% more in other regions while you make it at home (⭐). From chapter 9 Kingsport hosts a Grand Exhibition: 5 each of 12 different goods for $8,000 and higher prices. Lighthouses speed up ferries at nearby harbours and let them sail through storms. After a region hazard, its town asks for a relief load (🚑).
- **Depletion and survey.** Mines and pits run dry (forests and fishing shoals regrow while you rest them); the panel shows what's left. Only the Valley starts surveyed: build a Survey Office to reveal land before you can build on its deposits.
- **Free play.** From the menu, or after finishing the campaign: the whole map open, all research available and no deadlines. The goals are to bring every town to its top level, build all ten landmarks and fulfil 25 contracts. After that the game keeps going: towns grow past their top level (up to 12), each new level wanting one more luxury, and more village sites appear. You can play with a rival, **Bramble & Sons**: they grab contract offers you leave sitting, race you to deliver the ones you accept, and build their own depots near your towns. Out-deliver a rival depot for a week and it leaves.
- **Challenges.** Short games from the welcome screen: Endless Winter, Short Roads, Feed the Capital and $500 Start. Your best time for each is kept.
- **Achievements, mayor letters and timelapse.** 17 achievements on the welcome screen; each chapter opens with a letter from a mayor; the chapter-end screen can replay the chapter as a timelapse of the map.
- **Ledger** (`L`): income and upkeep for the last 30 days, tolls, deliveries and shortages per town, spoilage by where it happened, goods lost in transit, a quarterly profit report per chain, and your chapter stars.
- **Depot goods filter.** In a depot's panel, switch goods off so its trucks leave them to other depots.
- **Winter warning.** The day before winter, a toast tells you how much coal Frostholm has in reserve against what it will burn. Frostholm's panel shows the same reserve at any time.

## Transport and network

- **Lines.** Rail, barge, ferry, airship and plane lines can have any number of stops (research *Multi-stop Lines*): add stops from the station panel. Ferry, plane and airship lines with 3+ stops can run as a loop.
- **Conveyor belts** (chapter 6). From a producer's or warehouse's panel, feed a building up to 6 tiles away, straight or L-shaped. No vehicles, one good every 2.5 s.
- **Pipelines** (chapter 10). Link two Pipeline Pumps; liquids (milk, wine, water, cider) flow 40 a day each way. Pipes are buried and block nothing.
- **Congestion and highways.** Roads with more than 3 moving trucks slow them down. Shift-drag in road mode to build or upgrade highways (research *Highways*), where trucks never jam.
- **Train fuel.** From chapter 5 each train trip burns 1 coal; stations ask trucks for coal. Without it trains crawl at 40% speed.
- **Breakdowns.** Vehicles older than 30 days break down now and then. Renew them from the depot or station panel.
- **Tolls.** Trucks pay $3 on road bridges of 4+ tiles and $5 in road tunnels.
- **Depots.** Per depot: switch goods off, mark one good as express (its jobs go first), refit to refrigerated trucks (chapter 7), and limit its trucks to a chosen service area.
- **Transfer hubs.** A warehouse made into a hub stocks what the lines leaving it need. The fleet panel (`F`) lists your depots and lines in one place.

## Economy and towns

- **Saturation.** Flooding a town with one good lowers its price (down to 40%); it recovers over about three days. The town panel shows today's price.
- **Kingsport market.** A harbour within 16 tiles of Kingsport buys surplus of any good. Prices change every week (60–160%); the harbour's panel lists them.
- **Loans.** Borrow $2k / $5k / $10k from the ledger (up to $20k), repay any time. Interest is 1% a day on the first $5,000, 1.5% up to $10,000 and 2.5% above; owing $12,000+ while in the red costs reputation.
- **Upkeep.** A big company costs more to run: past 60 assets (buildings, trucks, belts, line legs) upkeep grows faster than the network.
- **Chained requests.** Some contract offers are three-step stories with a bonus on the last step.
- **Happiness.** Towns with more of their wants in stock grow faster; a face in the town panel shows it.
- **Pollution.** Smelters, kilns, glassworks and coal mines slow the growth of towns within 12 tiles. A Tree Belt within 5 tiles of one cancels its smoke.
- **Workers.** Gatherers and workshops take workers from towns within 40 tiles; unstaffed ones work at half speed.
- **Villages.** From chapter 8 (and in free play) village sites appear. Deliver 40 bricks, 40 planks and 10 tools to found a new town.

## Controls

| Input | Action |
|---|---|
| Drag / WASD | Pan |
| Wheel / pinch / `+` `-` | Zoom |
| `Q` | Road tool (drag to build) |
| `1` `2` `3` | Gather / Produce / Logistics cards |
| `R` | Rotate entrance while placing |
| `X` | Remove tool |
| `U` | Research |
| `L` | Ledger |
| `T` | Statistics |
| `C` / `Ctrl+C` | Copy the building under the cursor |
| `Shift`-drag in road mode | Build or upgrade highways |
| `O` | Supply overlay: how well each town's wants are stocked |
| `M` | Map views: traffic, then region borders |
| `F` | Fleet panel |
| `P` | Photo mode: hide the UI, free zoom (`Esc` to leave) |
| Click a truck or line vehicle | Show its route |
| `H` | How to play and systems guide |
| `Space` | Pause |
| Menu → Theme | Light, dark or high-contrast theme |
| Right-click / `Esc` | Cancel |

## Code layout

| File | Contents |
|---|---|
| `index.html` | Page, CSS and UI markup |
| `data.js` | Goods, buildings, research, towns, regions, constants |
| `world.js` | Map generation from the `MAP` data, and chunked terrain rendering |
| `events.js` | Region hazards, survey and fog of war, day and night, rival depots on the map |
| `network.js` | Conveyor belts, pipelines, congestion and highways, train fuel, breakdowns, tolls, express goods |
| `logistics.js` | Depot service areas, transfer hubs, fleet panel |
| `finance.js` | Upkeep surcharge, loan interest tiers, quarterly report |
| `late.js` | Regional specialties, Grand Exhibition, lighthouses, relief convoys |
| `endless.js` | Endless free play: towns past their top level, more village sites |
| `econ.js` | Economy and towns: price saturation, the Kingsport export market, loans, chained town requests, happiness, pollution and tree belts, workers, founding villages |
| `chains.js` | Production chains: by-products (beehive wax), mail and waste from towns, ice for warehouses, spice and tea shipments at Kingsport |
| `extras.js` | Mayor letters, achievements, challenge scenarios and the chapter timelapse |
| `sim.js` | Simulation: roads, trucks and dispatch, rail/sea/cable/air links (multi-stop and loops), production, seasons, spoilage, landmarks, events, reputation, contracts and the rival, chapters, goals, difficulty and stars, free play, save/load |
| `render.js` | Canvas drawing: buildings, vehicles, overlays, labels |
| `ui.js` | Dock, inspector, chapter card, contracts, ledger, modals, minimap, input |
| `stats.js` | Statistics screen |
| `qol.js` | Supply overlay, route view, problems list, photo mode, map views |
| `polish.js` | Goods icons, money tick-up, tool cursors, themes |
| `main.js` | Boot and game loop |

## Playtest scripts

`tools/playtest/` holds the headless [Playwright](https://playwright.dev/) scripts used to check the game. With the server above running on port 8765:

```bash
cd tools/playtest
node regions.js            # region barriers: roads, rails, barges, ferries, cable cars, airships, planes
node chapter1-balance.js   # chapter 1 on starting money
node campaign.js           # scripted run through all ten chapters
node ui-qol.js             # statistics, copy hotkey and other quality-of-life features
node ui-flows.js           # linking, warehouse modes, contracts, game over, retry, victory, reload
node fixes-and-content.js  # regressions (parallel lines, save/load of lines, lost cargo) + new content
node economy.js            # saturation, Kingsport market, loans, chained requests, happiness, pollution, workers, villages
node goods.js              # production chains: water, cider, ice, stone, honey and candles, silver, mail, waste, imports
node extras.js             # second landmarks, mayor letters, achievements, challenges, timelapse
node transport.js          # belts, multi-stop lines, pipelines, highways, fuel, breakdowns, tolls, express, endless, logistics
node world-events.js       # region hazards, survey and fog of war, day and night, rival depots
node loops-replays.js      # loop lines, timelapse frames, challenge best times
node late-goals.js         # late-chapter goals: combined chains and multi-region links
node late-content.js       # specialties, Grand Exhibition, lighthouses, relief convoys
```

They need the `playwright` package and a Chromium browser available to it. Screenshots they write are git-ignored.
