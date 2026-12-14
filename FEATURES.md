# Planned features

The working list for Little Haulage. When the user says "continue working", take the open points from the top, one agent per point.

## How to use this list

- Each point is written so one agent can pick it up alone: goal, where in the code to start, what "done" means.
- Status markers: `[ ]` open, `[~]` in progress (add the branch name), `[x]` done (add the commit).
- Points 1 and 2 are small and independent. Points from 3 on come from the 10-chapter plan in `docs/HANDOFF.md` and follow its order, so later points can depend on earlier ones (noted under "Depends on").
- Two agents must not edit the same point at once. Points that touch the same files (for example `ui.js` keyboard handling) should be merged one after the other, not in parallel.
- Run the game with `python3 -m http.server 8765` and open `index.html`. Playtests are in `tools/playtest/`. Every point adds or updates a playtest and keeps all existing ones passing.
- Base branch for new work: `claude/project-thread-26ss8v` (map engine step done).

---

## 1. Statistics screen `[ ]`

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

## 2. Copy hotkey: copy the building under the cursor `[ ]`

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

## 7. Conveyor belts `[ ]`

Building-to-building link with no vehicle: up to 6 tiles, straight or L-shaped, fixed goods per minute. Quarry Hills chapter. Depends on: 3.

## 8. Multi-stop lines `[ ]`

Lines with 3+ stops (`stops: [ids]`), per-stop `linkDemand()`, build mode that adds stops one by one, and a route list in the station panel. Biggest change in the plan; research in the Frost Uplands chapter. Depends on: 4.

## 9. Pipelines `[ ]`

Continuous link for liquid goods (`GOODS.x.liquid = 1`: milk, wine, water), laid like rails. Crown Coast chapter. Depends on: 3, and water from point 10.

## 10. New resources and chains `[ ]`

One agent per chain is fine; they share `data.js`, so merge one at a time. See `docs/HANDOFF.md`, section 3, for the checklist of places to touch.
- 10a. Orchards → Cider Press (seasonal orchards). Lakelands.
- 10b. Ice House (ice stops warehouse spoilage). Frost Uplands.
- 10c. Stone Quarry → Mason; later landmarks need stonework. Quarry Hills.
- 10d. Beehives → Candle Maker (honey, wax, candles). Bramble Heath.
- 10e. Silver Mine → Jeweller (rare, high value). Silver Peaks.
- 10f. Water (wells or pumps) for pipelines. Crown Coast.
- 10g. Mail between towns (towns as producers in `offers()`; lines paid both ways). Bramble Heath.
- 10h. Waste → Recycling Plant → bricks (towns level 3+ make waste). Crown Coast.

## 11. Difficulty scaling `[ ]`

Data-driven `diff` per chapter in `CHAPTERS`: longer deadlines, faster-growing goals (about 20 × 1.35^(chapter − 1)), higher town consumption and upkeep, harsher events, longer winters, scaled star margins. Details in `docs/HANDOFF.md`, section 4. Depends on: 3–10.

## 12. Balance pass with the 10-chapter bot `[ ]`

Extend `tools/playtest/campaign.js` to all 10 chapters and record days used, ending money and reputation per chapter in a table; tune until each chapter is beatable. Depends on: 11.

## 13. Docs, tests and screenshots `[ ]`

Update the README, add one playtest per new transport, update `regions.js` for all barriers, and refresh `docs/screenshots/`. Depends on: everything above.

---

## Not planned

- Procedurally generated maps (the user said no).
- Republishing the "Little Haulage" artifact on claude.ai, unless asked.
