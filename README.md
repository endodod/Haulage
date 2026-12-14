# Little Haulage

A cozy logistics builder for the browser. You start with an empty valley and build a haulage company: farms, mines and workshops on resource patches, truck depots and roads, and later trains, ferries, cable cars and planes to keep seven towns supplied.

No build step and no dependencies: plain JavaScript and Canvas 2D.

![Cable car up to the Frost Uplands](docs/screenshots/cable-car.png)

## Run it

Serve the folder with any static file server and open `index.html`:

```bash
python3 -m http.server 8765
```

Then go to http://localhost:8765/. The game autosaves to `localStorage`.

## The campaign

One large map (240 × 160 tiles), ten regions, each locked until its chapter starts. Every region sits behind a barrier that roads can't cross.

| Chapter | Region | Barrier / new transport | Main goal | Days |
|---|---|---|---|---|
| 1 | The Valley | Trucks, bridges | Millbrook to level 3 | 30 |
| 2 | Eastmoor (behind the ridge) | Trains (tunnel through mountains) | Iron, tools, Woolhaven level 3 | 28 |
| 3 | The Lakelands (behind a chain of lakes) | River barges | Pottery, Fernwick level 3 | 30 |
| 4 | Harbour Coast (across a strait) | Ferries | Glass, fish pie, warehouses | 30 |
| 5 | Frost Uplands (above cliffs) | Cable cars | Coal through winter, cheese | 32 |
| 6 | The Quarry Hills (behind a second ridge) | Trains | Tools and iron for Stonebridge | 32 |
| 7 | Bramble Heath | Roads from the Quarry Hills | Cloth and cheese for Honeyford | 32 |
| 8 | The Silver Peaks (across a gorge) | Cable cars | Coal for Silverdale | 34 |
| 9 | The Archipelago | Planes | Wine, Vinerest level 3 | 36 |
| 10 | The Crown Coast | Ferries or planes | Kingsport level 4, all towns level 3 | 40 |

Chapters 6–8 and 10 still use existing transport; their own new transport (conveyor belts, refrigerated trucks, airships, pipelines) and chains are planned in [`docs/HANDOFF.md`](docs/HANDOFF.md).

**You can lose.** Reputation (start 60, max 100) drops when towns you supply run short, contracts fail, you end a day in debt, or you miss a chapter deadline (−20, plus 8 extra days). At 0 the company folds; you can retry the chapter from its checkpoint or start a new campaign.

Each chapter is rated with up to three stars: **Early** (5+ days to spare), **Reliable** (no failed contracts) and **Fresh** (spoilage under 3% of deliveries). Each star adds $500 to the chapter bonus.

Other systems: seasons (winter slows farms, stops dairies, slows trucks), perishable fish and milk, warehouses with per-good Off / Surplus / Stock modes, delivery priorities, daily upkeep, town contracts, research per chapter, and per-building upgrades.

## More to do

- **Landmarks.** Every town has one: the Great Windmill, Market Hall, Clock Tower, Lighthouse, Hot Springs Bathhouse, Bell Tower and Royal Palace. Once a town is big enough, pay to start building, and your trucks deliver the materials. A finished landmark makes its town pay 20% more and grow 25% faster, and gives +10 reputation.
- **Events.** Every few days something happens: a festival in a town (one good sells out three times as fast and pays 50% more), a storm that keeps ferries in port, a bumper harvest, or a cave-in at a mine or pit.
- **More production chains.** Salt flats on the Harbour Coast feed a Salt Works; the Curing House turns fish and salt into salted fish that never spoils. Also Pottery (clay), Paper Mill (logs) and Lampworks (glass + iron → lanterns). Every town now has a level 4, and Kingsport a level 5.
- **Free play.** From the menu, or after finishing the campaign: the whole map open, all research available and no deadlines. The goals are to bring every town to its top level, build all seven landmarks and fulfil 25 contracts. You can play with a rival, **Bramble & Sons**: they grab contract offers you leave sitting and race you to deliver the ones you accept. Contracts pay more to make up for it.
- **Ledger** (`L`): income and upkeep for the last 30 days, deliveries and shortages per town, spoilage by where it happened, goods lost in transit, and your chapter stars.
- **Depot goods filter.** In a depot's panel, switch goods off so its trucks leave them to other depots.
- **Winter warning.** The day before winter, a toast tells you how much coal Frostholm has in reserve against what it will burn. Frostholm's panel shows the same reserve at any time.

## Economy and towns

- **Saturation.** Flooding a town with one good lowers its price (down to 40%); it recovers over about three days. The town panel shows today's price.
- **Kingsport market.** A harbour within 16 tiles of Kingsport buys surplus of any good. Prices change every week (60–160%); the harbour's panel lists them.
- **Loans.** Borrow $2k / $5k / $10k from the ledger (up to $20k), 1% interest a day, repay any time.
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
| `O` | Supply overlay: how well each town's wants are stocked |
| `P` | Photo mode: hide the UI, free zoom (`Esc` to leave) |
| Click a truck or line vehicle | Show its route |
| `H` | How to play |
| `Space` | Pause |
| Right-click / `Esc` | Cancel |

## Code layout

| File | Contents |
|---|---|
| `index.html` | Page, CSS and UI markup |
| `data.js` | Goods, buildings, research, towns, regions, constants |
| `world.js` | Map generation from the `MAP` data, and chunked terrain rendering |
| `econ.js` | Economy and towns: price saturation, the Kingsport export market, loans, chained town requests, happiness, pollution and tree belts, workers, founding villages |
| `chains.js` | Production chains: by-products (beehive wax), mail and waste from towns, ice for warehouses, spice and tea shipments at Kingsport |
| `extras.js` | Mayor letters, achievements, challenge scenarios and the chapter timelapse |
| `sim.js` | Simulation: roads, trucks and dispatch, rail/sea/cable/air links, production, seasons, spoilage, landmarks, events, reputation, contracts and the rival, chapters and stars, free play, save/load |
| `render.js` | Canvas drawing: buildings, vehicles, overlays, labels |
| `ui.js` | Dock, inspector, chapter card, contracts, ledger, modals, minimap, input |
| `stats.js` | Statistics screen |
| `qol.js` | Supply overlay, route view, problems list, photo mode |
| `main.js` | Boot and game loop |

## Playtest scripts

`tools/playtest/` holds the headless [Playwright](https://playwright.dev/) scripts used to check the game. With the server above running on port 8765:

```bash
cd tools/playtest
node regions.js            # region barriers: roads, rails, ferries, cable cars
node chapter1-balance.js   # chapter 1 on starting money
node campaign.js           # scripted run through all five chapters
node ui-qol.js             # statistics, copy hotkey and other quality-of-life features
node ui-flows.js           # linking, warehouse modes, contracts, game over, retry, victory, reload
node fixes-and-content.js  # regressions (parallel lines, save/load of lines, lost cargo) + new content
node economy.js            # saturation, Kingsport market, loans, chained requests, happiness, pollution, workers, villages
node goods.js              # production chains: water, cider, ice, stone, honey and candles, silver, mail, waste, imports
node extras.js             # second landmarks, mayor letters, achievements, challenges, timelapse
```

They need the `playwright` package and a Chromium browser available to it. Screenshots they write are git-ignored.
