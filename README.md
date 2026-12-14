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

One large map, five regions, each locked until its chapter starts. Every chapter adds a new way to move goods, and roads can't cross between regions.

| Chapter | Region | New transport | Main goal | Days |
|---|---|---|---|---|
| 1 | The Valley | Trucks, bridges | Millbrook to level 3 | 30 |
| 2 | Eastmoor (behind the ridge) | Trains (tunnel through mountains) | Iron, tools, Woolhaven level 3 | 28 |
| 3 | Harbour Coast (across a strait) | Ferries | Glass, fish pie, warehouses | 30 |
| 4 | Frost Uplands (above cliffs) | Cable cars | Coal through winter, cheese | 32 |
| 5 | The Archipelago | Planes | Wine, Kingsport level 4, all towns level 3 | 36 |

**You can lose.** Reputation (start 60, max 100) drops when towns you supply run short, contracts fail, you end a day in debt, or you miss a chapter deadline (−20, plus 8 extra days). At 0 the company folds; you can retry the chapter from its checkpoint or start a new campaign.

Other systems: seasons (winter slows farms, stops dairies, slows trucks), perishable fish and milk, warehouses with per-good Off / Surplus / Stock modes, delivery priorities, daily upkeep, town contracts, research per chapter, and per-building upgrades.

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
| `Space` | Pause |
| Right-click / `Esc` | Cancel |

## Code layout

| File | Contents |
|---|---|
| `index.html` | Page, CSS and UI markup |
| `data.js` | Goods, buildings, research, towns, regions, constants |
| `world.js` | Seeded map generation and terrain rendering |
| `sim.js` | Simulation: roads, trucks and dispatch, rail/sea/cable/air links, production, seasons, spoilage, reputation, contracts, chapters, save/load |
| `render.js` | Canvas drawing: buildings, vehicles, overlays, labels |
| `ui.js` | Dock, inspector, chapter card, contracts, modals, minimap, input |
| `main.js` | Boot and game loop |

## Playtest scripts

`tools/playtest/` holds the headless [Playwright](https://playwright.dev/) scripts used to check the game. With the server above running on port 8765:

```bash
cd tools/playtest
node regions.js            # region barriers: roads, rails, ferries, cable cars
node chapter1-balance.js   # chapter 1 on starting money
node campaign.js           # scripted run through all five chapters
node ui-flows.js           # linking, warehouse modes, contracts, game over, retry, victory, reload
```

They need the `playwright` package and a Chromium browser available to it. Screenshots they write are git-ignored.
