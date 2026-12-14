# Little Haulage: handoff for the next session

This file is for picking the work up in a fresh session. It records where the code stands, what was decided, and the full plan for the next big step.

## Where things stand

- Repo: `endodod/Haulage`. Work branch: **`claude/fixes-and-content`** (commit `064ed22`, pushed; no pull request yet). `main` still has the original five-chapter game.
- Plain JavaScript and Canvas 2D, no build step. Serve the folder with `python3 -m http.server 8765` and open `index.html`.
- Playtests (Playwright, with the server on port 8765), run from `tools/playtest/`:
  `regions.js`, `chapter1-balance.js`, `ui-flows.js`, `fixes-and-content.js` (13 regression and content checks), `campaign.js` (a scripted bot plays all chapters).
  All passed at `064ed22`. The campaign bot sometimes needs chapters 2–3 forced; that's down to the bot's simple build orders, not the game.

### Done on the branch so far

- **Bug fixes:**
  - parallel lines no longer bounce goods back and forth;
  - trains, ferries, cable cars and planes keep position and direction over save/load;
  - "Restart chapter" asks for a second click;
  - loaded trucks re-route when their destination is removed, and real losses are reported;
  - removing a line keeps its goods;
  - offer IDs can't collide after a reload;
  - line capacity is set by the lower-level end.
- **Balance:**
  - no part loads where another truck already brings the same good;
  - outgoing stations rank with workshops (priority 2), but a station that has waited about 2 days climbs past towns (age cap 1400, rate 12);
  - stations say which goods the far side is waiting for;
  - producer spoilage halved; Cold Storage also protects stations.
- **Improvements:** ledger (`L`), per-depot goods filter (`b.skip`), line vehicle cargo in station panels, pre-winter coal warning, Frostholm coal reserve, job search grouped by good.
- **Content:**
  - landmarks (`LANDMARKS` in `data.js`);
  - events (festival, storm, harvest, cave-in);
  - salt flats → Salt Works → Curing House (salted fish);
  - Pottery, Paper Mill, Lampworks;
  - level 4 for every town, level 5 for Kingsport;
  - free play with an optional rival (Bramble & Sons);
  - three-star chapter ratings.

## Progress on the 10-chapter plan

Branch **`claude/project-thread-26ss8v`** (based on `claude/fixes-and-content`).

**Step 1 (map engine) is done.** All playtests pass (`regions.js` was rewritten for the new barriers).
- `MW`/`MH` are 240 × 160. The whole map is data in `MAP` (`data.js`): region shapes, ridges, cliffs, gorges, rivers and lakes, sea channels, no-bridge zones and deposits. `genWorld()` (`world.js`) just reads it.
- Shapes and barriers are laid out in a gently **warped space** (`MAP.warp`), so straight lines in `MAP` come out wavy and every barrier still sits exactly on its border. Deposits use the same warped coordinates, so a shoal stays in its lake. Towns use plain tile coordinates.
- A land tile belongs to the region whose noise-free shape it sits deepest in, so borders between overlapping shapes are the middle of the overlap. Put each barrier's line there.
- **Region ids are the final chapter numbers** of the plan: 1 Valley, 2 Eastmoor, 3 Lakelands, 4 Harbour Coast, 5 Frost Uplands, 6 Quarry Hills, 7 Bramble Heath, 8 Silver Peaks, 9 Archipelago, 10 Crown Coast. `REGIONS[r].ch` says which chapter opens a region; for now it maps the existing five chapters (Harbour = 3, Frost = 4, Archipelago and Crown Coast = 5) and the five new regions have `ch: 0` ("Coming later", always locked). Step 2 sets `ch` to the region id. `regionOpen`, lock messages and labels all go through `REGIONS[r].ch`.
- Kingsport now sits on the Crown Coast (region 10), which opens with the Archipelago chapter until step 2.
- New water data: `W.river` marks river and lake water (for barges). The lake chain between the Valley and the Lakelands can't be bridged.
- Terrain is painted lazily in 40 × 40-tile chunks (`makeTerrain()`), a band of rows at a time within a frame budget, plus a background `idle()` pass. Until a chunk is done, a 1-px-per-tile stand-in (`TERRAIN.low`, also the minimap base) is drawn. Zoomed out, small copies of the chunks are used. Trees are skipped below zoom 0.26.
- `cold: 1` in `TOWNS` replaces the Frostholm special cases (`coldTowns()`, `frostReserve(town)`). Saves are v4; an old v3 save shows "New map, new campaign" on the welcome screen and is dropped.
- Distance fields are LRU-capped at 120. A* caps were raised.
- Playtest helpers in `tools/playtest/lib.js`: `gat(kind, town)` places a gatherer on the nearest free deposit in the town's region, `nearT(kind, town, dx, dy)`, `nearIn(kind, x, y, region)`, `openAll()`. Tests no longer use raw map coordinates except for ports.

**Step 2 (new regions, towns, chapters) is done, with placeholder goals.**
- All ten regions are in the campaign (`REGIONS[r].ch` = region id). New towns: Fernwick (Lakelands), Stonebridge (Quarry Hills), Honeyford (Bramble Heath), Silverdale (Silver Peaks, `cold`). Each has a landmark. Their wants use existing goods for now.
- `CHAPTERS` has ten entries. Research moved with its chapter (Harbour stuff is chapter 4, Frost 5, planes and wine 9). The research window skips chapters without research.
- Chapters 6, 7, 8 and 10 use existing transport as placeholders: rail into the Quarry Hills, a road from there into Bramble Heath, a cable car over the gorge into the Silver Peaks, ferries or planes to the Crown Coast.

**Step 3 started: river barges are in** (chapter 3, research `barges`).
- `dock` (River Dock) is a `coastal: 2` port with `river: 1`: it must touch river or lake water (`W.river`). Link type `river`, planned by `planSea(a, b, true)`, which only sails `W.river` tiles (bridges don't block it). Capacity 24, slow, cheap upkeep. Drawn by `drawBarge()`.
- `regions.js` checks a barge line across the lake chain and that a valley river dock can't reach the Lakelands.
- `campaign.js` now plays all ten chapters. At this commit the bot finishes chapters 1, 3, 5 and 7 on its own; 2, 4, 6, 8, 9 and 10 need forcing (simple build orders, and the new chapters are unbalanced so far). Balance is step 5.

**Step 3: refrigerated trucks and airships are in.**
- Refrigerated trucks: depot refit (`refitReefer`, `b.reefer`, saved), unlocked by research `reefer` (chapter 7). Perishables on ordinary trucks now spoil in transit at 0.3× the producer rate (`spoilTick`). Not a chapter 7 goal yet.
- Airships: `mast` (Airship Mast, 2 × 2), link type `airship`, research `airships` (chapter 8), range `AIRSHIP_RANGE` = 40. `W.gorge` marks gorge water and walls; `planCable` refuses lines that cross it, so the Silver Peaks need airships. Chapter 8 goals use them.
- Next in step 3: conveyor belts, multi-stop lines, pipelines. `FEATURES.md` tracks the points.

**Known gaps for later steps:**
- The barriers into the Quarry Hills and Bramble Heath are ridge and river only (trains or tunnels get in); they rely on the region lock.

## The user's decisions for the next step

The user asked for **everything from the last proposal except generated maps**, in this priority order:

1. **Many new regions. The current map becomes big, about 10 chapters long.** This comes first.
2. **All the new ways to move goods and the new resources and chains**, spread out so that **every chapter needs something new.**
3. **Chapters scale up in difficulty.**

Not wanted: procedurally generated maps.

## Plan

### 1. Bigger map: 10 regions, 10 chapters

**Map size.** Go from 150 × 100 to about **240 × 160** tiles. `MW`/`MH` are set in `data.js:3`; most code reads them rather than assuming a size. Two things must change first:
- **Terrain image.** `renderTerrain()` (`world.js`) paints one offscreen canvas at `PXT = 20` pixels per tile. At 240 × 160 that's 4800 × 3200 ≈ 15 megapixels, at or past mobile canvas limits. Split it into chunks (for example 40 × 40 tiles each, about 800 × 800 px) and draw only the visible ones in `render()`. Snow and lock overlays are built per tile with `landMask()`, at 1 px per tile, so they're fine.
- **Memory.** `field(b)` caches an `Int32Array(MW*MH)` per building: 150 KB at the new size, so 200 buildings use about 30 MB. Acceptable, but consider an LRU cap (say 120 entries), or caching only for buildings that are trip sources or destinations.
- Also check: the minimap (`minicv` is 192 × 128; make it 192 × 128 with matching aspect, or 240 × 160), the zoom minimum `ZMIN` (`ui.js`) so the whole map can still be seen, and `planRoad`'s A* iteration cap (60000), which may need raising.

**World generation is hand-authored.** `genWorld()` in `world.js` builds:
- the regions from rounded rectangles plus noise (`sdRR`), the river `riv`, the ridge `ridgeX()`, the cliff line `ybound()`, the islands `isles`, the no-bridge water `nob`, and resource patches through `blob(cx, cy, r, depositId[, water])`;
- region ids into `W.reg` (currently 1–5).

Rewrite it as a data-driven list of region shapes and barriers. Move all coordinates into one place, such as a new `MAP` object in `data.js`.

**Other coordinate data to update:** `TOWNS` (x/y/reg), `REGIONS` (name, centre), `REGION_LABEL_POS` (`render.js`), and every `blob()` call.

**Code that names specific towns** (`grep -n "'frostholm'\|'millbrook'\|'kingsport'\|'vinerest'" *.js`):
- `ui.js`: `focusChapter` (Millbrook) and the Frostholm reserve panel;
- `sim.js`: winter warning and `frostReserve` (Frostholm), `seasonChange` (Frostholm), chapter goals;
- `render.js`: the Kingsport landmark drawing.

Generalise the winter coal mechanic: mark towns with `cold: 1` in `TOWNS` instead of naming `'frostholm'`.

**Saves.** The map changes, so old saves can't load. Bump `SAVE_KEY` to `little-haulage-v4` in `sim.js`, and show a friendly "new map, new campaign" note if a v3 save exists.

**Proposed chapter outline.** Each chapter adds a region, a town and at least one new mechanic. Existing content is reordered and placed on the larger map.

| # | Region (new or existing) | New way to move goods | New resource or chain | New mechanic | Key towns |
|---|---|---|---|---|---|
| 1 | The Valley (existing) | Trucks, bridges | Wheat, clay, logs, bread, bricks, planks; Pottery | Basics, contracts | Millbrook, Ashford |
| 2 | Eastmoor, over the ridge (existing) | Trains | Iron, coal, tools; Paper Mill | Research tree opens up | Woolhaven |
| 3 | **The Lakelands** (new; lakes and the river north of the valley) | **River barges** (on rivers and lakes, cheap, slow, bulk) | **Orchards → Cider Press** | Seasons matter more: orchards only in summer and autumn | Fernwick |
| 4 | Harbour Coast (existing) | Ferries | Sand, glass, fish, salt, salted fish | Spoilage | Saltmere |
| 5 | Frost Uplands (existing) | Cable cars | Dairy, cheese; **Ice House** (cut ice: warehouses supplied with ice don't spoil) | Winter coal for cold towns; **lines with 3+ stops** as research | Frostholm |
| 6 | **The Quarry Hills** (new; rocky badlands) | **Conveyor belts** (direct building-to-building, no trucks) | **Stone Quarry → Mason** (stonework); landmarks start needing stonework | Compact factory layouts | Stonebridge |
| 7 | **Bramble Heath** (new; meadows and flowers) | **Refrigerated trucks** (depot upgrade: no spoilage in transit) | **Beehives → Candle Maker** (honey, wax, candles) | **Mail between towns**: towns send mail, lines are paid both ways | Honeyford |
| 8 | **Silver Peaks** (new; across a deep gorge) | **Airships** (cross cliffs and sea, medium cost, small pads) | **Silver Mine → Jeweller** | Rare high-value goods; the capital wants them | Silverdale |
| 9 | The Archipelago (existing, enlarged) | Planes | Vines, wine; Lampworks | Long supply chains across sea | Vinerest |
| 10 | **The Crown Coast** (new; around Kingsport) | **Pipelines** (continuous flow of water, milk or wine) | **Waste → Recycling Plant → bricks** | Big towns produce waste that must be hauled away; Kingsport to level 5; all landmarks | Kingsport |

Possible tweak: multi-stop lines are the deepest change and could come earlier (chapter 3 or 5) so the later, larger regions are easier to connect.

**Rough map layout sketch** (west to east, north to south; adjust while building):

```
  [Silver Peaks]   [Frost Uplands ---------]   [Bramble Heath]
     (gorge)            (cliffs)
  [Lakelands]      [Valley]  |ridge|  [Eastmoor]   [Quarry Hills]
                   (river)
  [Harbour Coast]  ~~~ strait ~~~        ~~~ open sea ~~~  [Crown Coast / Kingsport]
                              [Archipelago islands]
```

Each region boundary must force that chapter's new transport:
- **gorge** → airships;
- **cliffs** → cable cars;
- **ridge** → trains;
- **strait** → ferries;
- **lakes and river** → barges;
- **open sea** → planes.

Keep the "region locked until its chapter" rule (`regionOpen`, `tileOpen`, `lockMask`).

### 2. New ways to move goods (implementation notes)

The current lines are two-ended (`S.links`: `{type, a, b, poly, veh}`). Port buildings are `KINDS[k].link` (`station`, `harbour`, `cablecar`, `airport`). The touch points for a new line type are:
- `KINDS` entry with `link: '<type>'`;
- a `plan<Type>()` function plus a branch in `planLink` (`sim.js:734`);
- entries in `LINK_CAP`, `LINK_OFF` and `linkSpeed`, and the `acc` value in `updateLink`;
- `UPKEEP[type]`;
- names in `LINK_NAMES`, `LINK_END` and `LINK_VEH` (`ui.js`);
- drawing in `render.js` (`drawShip`, `drawTrain`, … and the call order in `render()`);
- minimap colour in `drawMini`;
- `buildingStatus` messages;
- the research entry.

The forwarding logic in `linkDemand()` and `linkFar()` works for any two-ended type.

- **River barges:** like `planSea`, but only over river and lake water. Tag river and lake tiles in world generation, for example `W.river`. Bridges must not block barges; let them pass under bridge tiles. High capacity (around 24), slow.
- **Multi-stop lines:** generalise links to `stops: [ids]` with a vehicle cycling through them. At each stop it unloads what the stop's network needs and loads what later stops need. `linkDemand()` must become per stop (the needs of every downstream stop's network). UI: build mode adds stops one by one, plus a route list in the station panel. Biggest change; do it after barges.
- **Conveyor belts:** a building-to-building link with no vehicle. Short range (≤ 6 tiles), straight or L-shaped, a fixed number of goods per minute. Moves the source's output straight into the destination's input. Model it as a new link type with a continuous-flow `updateLink` branch, or as a separate `S.belts` list ticked in `tick()`.
- **Refrigerated trucks:** a depot level or variant flag. Its trucks' cargo never spoils. Spoilage currently only exists at buildings, so this mostly matters once spoilage in transit is added; add a small in-transit spoil chance for perishables on normal trucks at the same time.
- **Airships:** like `planAir`, but with a range cap (around 40 tiles) and medium cost. Pads are 2 × 2 buildings.
- **Pipelines:** a continuous link for liquid goods only (`GOODS.x.liquid = 1`: milk, wine, water). Laid like rails (reuse the `planRail` A*) with a rate per minute.

### 3. New resources and chains

Add goods in `GOODS`, prices in `PRICE` and points in `PTS`, deposits in `DEP` (ids 12 and up) with a terrain colour in `renderTerrain` (the `dt === n` branches) and `depV` sized to the new count, buildings in `KINDS`, research in `RESEARCH`, drawings in `drawBuilding` (workshops share the generic `case` list), and wants in `TOWNS[].wants`.

| Chain | Notes |
|---|---|
| Orchards → Cider Press (fruit, cider) | Orchards seasonal; cider sells well |
| Beehives → Candle Maker (honey, wax, candles) | Beehives on meadow or flower patches; honey is also a sellable good |
| Ice House (ice) | Gatherer on frozen lakes in the Uplands. A warehouse with ice in stock has no spoilage; uses ice slowly |
| Stone Quarry → Mason (stone, stonework) | Add stonework to later landmarks' `goods` |
| Silver Mine → Jeweller (silver, jewellery) | Rare deposit; very high price; capital and late towns only |
| Water (wells or pumps) | Input for pipelines; maybe the Crown Coast's towns want water |
| Mail | Towns generate mail addressed to other towns; delivering it pays. Needs town-as-producer support in `offers()` |
| Waste → Recycling Plant | Towns of level 3 and up produce waste; it piles up and costs reputation if not collected; recycling makes bricks |

### 4. Chapters scale in difficulty

Make this data-driven, for example with a `diff` field per entry in `CHAPTERS`:
- **Deadline length:** grows with content (30 → about 45 days), but the targets grow faster.
- **Goal targets:** scale delivery counts with the chapter (roughly 20 × 1.35^(chapter − 1)).
- **Town consumption:** `townCons` multiplied by `1 + 0.08 × (chapter − 1)`.
- **Upkeep:** multiplied by `1 + 0.05 × (chapter − 1)`; later transport is expensive to run.
- **Contracts:** larger and shorter later on (already partly scales with `S.chapter` in `makeOffer`).
- **Events:** more frequent and harsher later (longer storms, double cave-ins).
- **Reputation penalties:** shortage penalty cap rises from 3 to 4–5 in late chapters.
- **Winter:** longer winters in the cold regions in late chapters.
- **Stars:** the "Early" margin scales with deadline length.

Balance with the campaign bot: extend `tools/playtest/campaign.js` to 10 chapters, and record days used, ending money and reputation per chapter in a table.

### 5. Order of work

1. Map engine: chunked terrain, data-driven `MAP`, `MW`/`MH` = 240 × 160, `cold` flag instead of town names, save v4. Re-place the 5 existing regions on the big map and get all tests passing.
2. Add the 5 new regions, towns and chapter definitions (goals can use placeholder mechanics at first).
3. Transport, in this order: river barges → refrigerated trucks (plus spoilage in transit) → airships → conveyor belts → multi-stop lines → pipelines.
4. Resources and chains: orchards and cider, ice house, stone and mason, beehives and candles, silver and jeweller, water, mail, waste and recycling.
5. Difficulty scaling and balance passes with the 10-chapter bot.
6. Update the README, the playtests (`regions.js` for all new barriers; one test per new transport) and the screenshots in `docs/screenshots/`.

## Out of scope for now

- Generated maps (the user said no).
- The "Little Haulage" artifact on claude.ai still runs the original version. Republish only if asked.
