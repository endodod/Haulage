'use strict';
// ---------- core constants ----------
const TS = 32, MW = 240, MH = 160;
const WATER = 0, LAND = 1, HILL = 2, MTN = 3, CLIFF = 4;
const DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]]; // 0 S, 1 W, 2 N, 3 E
const idx = (x, y) => y * MW + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const r10 = n => Math.round(n / 10) * 10;

// ---------- time ----------
const DAY = 60;                 // seconds per day
const SEASON_DAYS = 4;          // days per season
const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];

// ---------- goods ----------
const GOODS = {
  wheat: { name: 'Wheat', c: '#eabb3a' },
  clay: { name: 'Clay', c: '#d9895c' },
  logs: { name: 'Logs', c: '#7d5233' },
  fish: { name: 'Fish', c: '#58a6d6', perish: 1 },
  wool: { name: 'Wool', c: '#f3eee2', light: 1 },
  grapes: { name: 'Grapes', c: '#9a62c2' },
  ore: { name: 'Iron Ore', c: '#8a7f86' },
  coal: { name: 'Coal', c: '#3b3838' },
  sand: { name: 'Sand', c: '#f0d9a6', light: 1 },
  milk: { name: 'Milk', c: '#ffffff', light: 1, perish: 1, liquid: 1 },
  bread: { name: 'Bread', c: '#e8913f' },
  bricks: { name: 'Bricks', c: '#c8473a' },
  planks: { name: 'Planks', c: '#c99a63' },
  cloth: { name: 'Cloth', c: '#ee7fa8' },
  iron: { name: 'Iron', c: '#9db3c9' },
  glass: { name: 'Glass', c: '#86d8d0' },
  cheese: { name: 'Cheese', c: '#ffdd55' },
  pie: { name: 'Fish Pie', c: '#3cb39a' },
  furniture: { name: 'Furniture', c: '#5e4232' },
  tools: { name: 'Tools', c: '#3f5f86' },
  wine: { name: 'Wine', c: '#8a2251', liquid: 1 },
  salt: { name: 'Salt', c: '#e9eef2', light: 1 },
  saltfish: { name: 'Salted Fish', c: '#6f9db3' },
  pottery: { name: 'Pottery', c: '#b8643f' },
  paper: { name: 'Paper', c: '#f6f0dc', light: 1 },
  lanterns: { name: 'Lanterns', c: '#f2b632' },
  water: { name: 'Water', c: '#4fa3e0', liquid: 1 },
  fruit: { name: 'Apples', c: '#d9503f' },
  cider: { name: 'Cider', c: '#e0a43a', liquid: 1 },
  ice: { name: 'Ice', c: '#cfeefa', light: 1 },
  stone: { name: 'Stone', c: '#a8a39a' },
  stonework: { name: 'Stonework', c: '#7d7a8c' },
  honey: { name: 'Honey', c: '#f0a823' },
  wax: { name: 'Wax', c: '#efe0a0', light: 1 },
  candles: { name: 'Candles', c: '#f7d77a', light: 1 },
  silver: { name: 'Silver', c: '#c9d0dc', light: 1 },
  jewellery: { name: 'Jewellery', c: '#7f6fd6' },
  mail: { name: 'Mail', c: '#e8d9b0', light: 1 },
  waste: { name: 'Waste', c: '#7d8a5a' },
  spices: { name: 'Spices', c: '#c4562d' },
  tea: { name: 'Tea', c: '#5f8f3f' },
  flax: { name: 'Flax', c: '#8fb0d9' },
  linen: { name: 'Linen', c: '#e9e2cf', light: 1 },
  rope: { name: 'Rope', c: '#b89a6a' },
  tar: { name: 'Tar', c: '#2f2a26' },
  hides: { name: 'Hides', c: '#a8784e' },
  leather: { name: 'Leather', c: '#8a5232' },
  shoes: { name: 'Shoes', c: '#5a3a2a' },
  flowers: { name: 'Flowers', c: '#c678d6' },
  dye: { name: 'Dye', c: '#3f5fd0' },
  finecloth: { name: 'Fine Cloth', c: '#b44ad0' },
  herbs: { name: 'Herbs', c: '#6fae5a' },
  remedies: { name: 'Remedies', c: '#e0607a' },
  clocks: { name: 'Clocks', c: '#c9a24a' },
  books: { name: 'Books', c: '#6a3f8a' },
  peat: { name: 'Peat', c: '#5a4636' },
};
const PRICE = { bread: 16, bricks: 18, planks: 17, fish: 10, coal: 9, cloth: 24, iron: 22, glass: 26, cheese: 30, pie: 36, furniture: 50, tools: 48, wine: 45, pottery: 22, paper: 28, saltfish: 30, lanterns: 55, water: 6, cider: 40, stonework: 34, honey: 18, candles: 44, jewellery: 120, mail: 10, spices: 70, tea: 60, rope: 30, linen: 26, shoes: 46, finecloth: 62, remedies: 50, clocks: 110, books: 80, peat: 6 };
const PTS = { bread: 1, bricks: 1, planks: 1, fish: 1, coal: 1, cloth: 2, iron: 2, glass: 2, cheese: 2, pie: 2, furniture: 3, tools: 3, wine: 3, pottery: 2, paper: 2, saltfish: 2, lanterns: 3, water: 1, cider: 3, stonework: 2, honey: 2, candles: 3, jewellery: 4, mail: 1, spices: 3, tea: 3, rope: 2, linen: 2, shoes: 3, finecloth: 3, remedies: 2, clocks: 4, books: 3, peat: 1 };

// deposits (tile resources)
const DEP = {
  1: { id: 'wheat', name: 'Wheat field', b: 'Farm' },
  2: { id: 'clay', name: 'Clay bank', b: 'Clay Pit' },
  3: { id: 'forest', name: 'Forest', b: 'Lumber Camp' },
  4: { id: 'meadow', name: 'Meadow', b: 'Sheep Farm' },
  5: { id: 'shoal', name: 'Fish shoal', b: 'Fishery (on the shore)' },
  6: { id: 'vines', name: 'Vine slopes', b: 'Vineyard' },
  7: { id: 'ore', name: 'Iron ore', b: 'Iron Mine' },
  8: { id: 'coal', name: 'Coal seam', b: 'Coal Mine' },
  9: { id: 'sand', name: 'Sand dunes', b: 'Sand Quarry' },
  10: { id: 'pasture', name: 'Alpine pasture', b: 'Dairy' },
  11: { id: 'saltflat', name: 'Salt flats', b: 'Salt Works' },
  12: { id: 'orchard', name: 'Apple orchard', b: 'Orchard' },
  13: { id: 'icefield', name: 'Frozen pond', b: 'Ice House' },
  14: { id: 'rock', name: 'Rock outcrop', b: 'Stone Quarry' },
  15: { id: 'flowers', name: 'Heath flowers', b: 'Beehives' },
  16: { id: 'silver', name: 'Silver vein', b: 'Silver Mine' },
  17: { id: 'flax', name: 'Flax field', b: 'Flax Farm' },
  18: { id: 'bog', name: 'Peat bog', b: 'Peat Cutter' },
};

// ---------- buildings ----------
const KINDS = {
  farm: { name: 'Farm', cat: 'gather', w: 2, h: 2, cost: 150, dep: 1, out: 'wheat', time: 3, roof: '#e06c55', up: 3, seasonal: 1, desc: 'Grows wheat. Half speed in winter.' },
  claypit: { name: 'Clay Pit', cat: 'gather', w: 2, h: 2, cost: 160, dep: 2, out: 'clay', time: 3, roof: '#c77b52', up: 3, desc: 'Digs clay from the river banks.' },
  lumber: { name: 'Lumber Camp', cat: 'gather', w: 2, h: 2, cost: 170, dep: 3, out: 'logs', time: 3, roof: '#8b5e3c', up: 3, desc: 'Fells trees in a forest.' },
  fishery: { name: 'Fishery', cat: 'gather', w: 2, h: 2, cost: 220, dep: 5, coastal: 1, out: 'fish', time: 3, roof: '#4f8fbf', up: 3, req: 'cuisine', desc: 'Catches fish. Build on the shore next to a shoal. Fish spoils!' },
  sheep: { name: 'Sheep Farm', cat: 'gather', w: 2, h: 2, cost: 260, dep: 4, out: 'wool', time: 3, roof: '#79a35a', up: 3, seasonal: 1, req: 'textiles', desc: 'Shears wool on a meadow. Half speed in winter.' },
  mine: { name: 'Iron Mine', cat: 'gather', w: 2, h: 2, cost: 350, dep: 7, out: 'ore', time: 3, roof: '#7b7b86', up: 3, req: 'metallurgy', desc: 'Digs iron ore out of the hills.' },
  colliery: { name: 'Coal Mine', cat: 'gather', w: 2, h: 2, cost: 330, dep: 8, out: 'coal', time: 3, roof: '#4b4746', up: 3, req: 'metallurgy', desc: 'Digs coal. Towns burn it, smelters and glassworks need it.' },
  quarry: { name: 'Sand Quarry', cat: 'gather', w: 2, h: 2, cost: 300, dep: 9, out: 'sand', time: 3, roof: '#d8b36a', up: 3, req: 'glassmaking', desc: 'Scoops sand from the dunes.' },
  dairy: { name: 'Dairy', cat: 'gather', w: 2, h: 2, cost: 380, dep: 10, out: 'milk', by: { hides: .5 }, byReq: 'tanning', time: 3, roof: '#6aa0c8', up: 3, seasonal: 1, req: 'dairy', desc: 'Milks cows on alpine pasture. Milk spoils! Stops in winter.' },
  vineyard: { name: 'Vineyard', cat: 'gather', w: 2, h: 2, cost: 320, dep: 6, out: 'grapes', time: 3, roof: '#8a5aa8', up: 3, seasonal: 1, req: 'viticulture', desc: 'Picks grapes on vine slopes. Half speed in winter.' },
  saltworks: { name: 'Salt Works', cat: 'gather', w: 2, h: 2, cost: 280, dep: 11, out: 'salt', time: 3, roof: '#8fb3c4', up: 3, req: 'curing', desc: 'Rakes salt from the coastal salt flats.' },
  bakery: { name: 'Bakery', cat: 'make', w: 2, h: 2, cost: 250, inp: { wheat: 2 }, out: 'bread', time: 6, roof: '#e9965a', desc: 'Bakes 2 wheat into bread.' },
  kiln: { name: 'Brick Kiln', cat: 'make', w: 2, h: 2, cost: 300, inp: { clay: 2 }, out: 'bricks', time: 6, roof: '#b6533f', desc: 'Fires 2 clay into bricks.' },
  sawmill: { name: 'Sawmill', cat: 'make', w: 2, h: 2, cost: 280, inp: { logs: 2 }, out: 'planks', time: 6, roof: '#a8794e', desc: 'Saws 2 logs into planks.' },
  kitchen: { name: 'Pie Kitchen', cat: 'make', w: 2, h: 2, cost: 500, inp: { fish: 1, bread: 1 }, out: 'pie', time: 6, roof: '#3aa58f', req: 'cuisine', desc: 'Bakes fish and bread into fish pie.' },
  weaver: { name: 'Weaver', cat: 'make', w: 2, h: 2, cost: 450, inp: { wool: 2 }, out: 'cloth', time: 6, roof: '#e07aa0', req: 'textiles', desc: 'Weaves 2 wool into cloth.' },
  workshop: { name: 'Furniture Shop', cat: 'make', w: 2, h: 2, cost: 700, inp: { planks: 1, cloth: 1 }, out: 'furniture', time: 6, roof: '#6b4b3a', req: 'textiles', desc: 'Builds furniture from planks and cloth.' },
  smelter: { name: 'Smelter', cat: 'make', w: 2, h: 2, cost: 650, inp: { ore: 2, coal: 1 }, out: 'iron', time: 6, roof: '#5d5f6b', req: 'metallurgy', desc: 'Smelts 2 ore with 1 coal into iron.' },
  toolsmith: { name: 'Toolsmith', cat: 'make', w: 2, h: 2, cost: 750, inp: { iron: 1, planks: 1 }, out: 'tools', time: 6, roof: '#3f5f86', req: 'metallurgy', desc: 'Forges tools from iron and planks.' },
  glassworks: { name: 'Glassworks', cat: 'make', w: 2, h: 2, cost: 700, inp: { sand: 2, coal: 1 }, out: 'glass', time: 6, roof: '#4fb3aa', req: 'glassmaking', desc: 'Melts 2 sand with 1 coal into glass.' },
  creamery: { name: 'Creamery', cat: 'make', w: 2, h: 2, cost: 650, inp: { milk: 2 }, out: 'cheese', time: 6, roof: '#e6c13d', req: 'dairy', desc: 'Turns 2 milk into cheese, which keeps forever.' },
  winery: { name: 'Winery', cat: 'make', w: 2, h: 2, cost: 800, inp: { grapes: 2 }, out: 'wine', time: 6, roof: '#86224e', req: 'viticulture', desc: 'Presses 2 grapes into wine.' },
  pottery: { name: 'Pottery', cat: 'make', w: 2, h: 2, cost: 320, inp: { clay: 2 }, out: 'pottery', time: 6, roof: '#b8643f', req: 'pottery', desc: 'Throws and fires 2 clay into pottery.' },
  papermill: { name: 'Paper Mill', cat: 'make', w: 2, h: 2, cost: 600, inp: { logs: 2 }, out: 'paper', time: 6, roof: '#9fb07a', req: 'papermaking', desc: 'Pulps 2 logs into paper.' },
  curing: { name: 'Curing House', cat: 'make', w: 2, h: 2, cost: 550, inp: { fish: 2, salt: 1 }, out: 'saltfish', time: 6, roof: '#5f8fa8', req: 'curing', desc: 'Salts 2 fish into salted fish, which never spoils.' },
  lampworks: { name: 'Lampworks', cat: 'make', w: 2, h: 2, cost: 850, inp: { glass: 1, iron: 1 }, out: 'lanterns', time: 6, roof: '#d99a2b', req: 'lamps', desc: 'Builds lanterns from glass and iron.' },
  orchard: { name: 'Orchard', cat: 'gather', w: 2, h: 2, cost: 240, dep: 12, out: 'fruit', time: 3, roof: '#d9704a', up: 3, season: [1, 2], req: 'cider', desc: 'Picks apples in summer and autumn only. Rests in spring and winter.' },
  icehouse: { name: 'Ice House', cat: 'gather', w: 2, h: 2, cost: 300, dep: 13, out: 'ice', time: 3, roof: '#8fc4d9', up: 3, req: 'icehouse', desc: 'Cuts ice from frozen ponds. A warehouse with ice in stock keeps fish and milk from spoiling.' },
  stonequarry: { name: 'Stone Quarry', cat: 'gather', w: 2, h: 2, cost: 320, dep: 14, out: 'stone', time: 3, roof: '#8f8a80', up: 3, req: 'masonry', desc: 'Cuts stone from rock outcrops.' },
  beehive: { name: 'Beehives', cat: 'gather', w: 2, h: 2, cost: 260, dep: 15, out: 'honey', by: { wax: .5 }, time: 3, roof: '#e9b84a', up: 3, seasonal: 1, req: 'apiary', desc: 'Bees on the heath flowers make honey, and wax on the side. Half speed in winter.' },
  silvermine: { name: 'Silver Mine', cat: 'gather', w: 2, h: 2, cost: 600, dep: 16, out: 'silver', time: 9, roof: '#9fa8b8', up: 3, req: 'silver', desc: 'Digs silver from rare veins in the peaks. Slow, but silver is precious.' },
  flaxfarm: { name: 'Flax Farm', cat: 'gather', w: 2, h: 2, cost: 230, dep: 17, out: 'flax', time: 3, roof: '#7f9fc9', up: 3, seasonal: 1, req: 'ropemaking', desc: 'Grows flax by the lakes. Half speed in winter.' },
  flowerfarm: { name: 'Flower Meadow', cat: 'gather', w: 2, h: 2, cost: 220, dep: 15, out: 'flowers', time: 3, roof: '#c678d6', up: 3, seasonal: 1, req: 'dyeing', desc: 'Picks heath flowers for dye. Half speed in winter.' },
  herbgarden: { name: 'Herb Garden', cat: 'gather', w: 2, h: 2, cost: 240, dep: 4, out: 'herbs', time: 3, roof: '#6fae5a', up: 3, seasonal: 1, req: 'remedies', desc: 'Grows healing herbs on a meadow. Half speed in winter.' },
  peatcutter: { name: 'Peat Cutter', cat: 'gather', w: 2, h: 2, cost: 200, dep: 18, out: 'peat', time: 3, roof: '#6a5444', up: 3, req: 'peat', desc: 'Cuts peat from a bog. Cold towns burn it instead of coal, but it gives less heat.' },
  charcoal: { name: 'Charcoal Burner', cat: 'make', w: 2, h: 2, cost: 380, inp: { logs: 2 }, out: 'coal', time: 12, roof: '#4b4746', req: 'charcoal', desc: 'Slowly smoulders 2 logs into coal. Heats cold towns that have no coal seam.' },
  linenmill: { name: 'Linen Mill', cat: 'make', w: 2, h: 2, cost: 420, inp: { flax: 2 }, out: 'linen', time: 6, roof: '#c9c0a8', req: 'ropemaking', desc: 'Spins 2 flax into linen.' },
  ropewalk: { name: 'Ropewalk', cat: 'make', w: 2, h: 2, cost: 450, inp: { linen: 2 }, out: 'rope', time: 6, roof: '#b89a6a', req: 'ropemaking', desc: 'Twists 2 linen into rope. Docks and harbours need rope to upgrade.' },
  tarkiln: { name: 'Tar Kiln', cat: 'make', w: 2, h: 2, cost: 450, inp: { logs: 1, coal: 1 }, out: 'tar', time: 6, roof: '#3b3530', req: 'tar', desc: 'Boils logs with coal into tar. Ferries and barges with tarred hulls sail 25% faster.' },
  tannery: { name: 'Tannery', cat: 'make', w: 2, h: 2, cost: 500, inp: { hides: 2 }, out: 'leather', time: 6, roof: '#a8784e', req: 'tanning', desc: 'Tans 2 hides from dairies into leather.' },
  cobbler: { name: 'Cobbler', cat: 'make', w: 2, h: 2, cost: 550, inp: { leather: 1 }, out: 'shoes', time: 6, roof: '#5a3a2a', req: 'tanning', desc: 'Makes shoes from leather. Towns of level 3 want them.' },
  dyeworks: { name: 'Dye Works', cat: 'make', w: 2, h: 2, cost: 480, inp: { flowers: 2 }, out: 'dye', time: 6, roof: '#3f5fd0', req: 'dyeing', desc: 'Boils 2 flowers into dye. A weaver with dye makes fine cloth.' },
  apothecary: { name: 'Apothecary', cat: 'make', w: 2, h: 2, cost: 600, inp: { herbs: 1, honey: 1 }, out: 'remedies', time: 6, roof: '#e0607a', req: 'remedies', desc: 'Mixes herbs and honey into remedies. Sick towns need them.' },
  clockmaker: { name: 'Clockmaker', cat: 'make', w: 2, h: 2, cost: 1000, inp: { iron: 1, glass: 1, tools: 1 }, out: 'clocks', time: 9, roof: '#c9a24a', req: 'clocks', desc: 'Builds clocks from iron, glass and tools. A luxury for the capital.' },
  bookbinder: { name: 'Bookbinder', cat: 'make', w: 2, h: 2, cost: 800, inp: { paper: 1, leather: 1 }, out: 'books', time: 6, roof: '#6a3f8a', req: 'books', desc: 'Binds paper in leather into books.' },
  cidery: { name: 'Cider Press', cat: 'make', w: 2, h: 2, cost: 450, inp: { fruit: 2 }, out: 'cider', time: 6, roof: '#e0a43a', req: 'cider', desc: 'Presses 2 apples into cider.' },
  mason: { name: 'Mason', cat: 'make', w: 2, h: 2, cost: 550, inp: { stone: 2 }, out: 'stonework', time: 6, roof: '#7d7a8c', req: 'masonry', desc: 'Carves 2 stone into stonework. Later landmarks need it.' },
  chandler: { name: 'Candle Maker', cat: 'make', w: 2, h: 2, cost: 500, inp: { wax: 2 }, out: 'candles', time: 6, roof: '#e8c25a', req: 'apiary', desc: 'Pours 2 wax into candles.' },
  jeweller: { name: 'Jeweller', cat: 'make', w: 2, h: 2, cost: 900, inp: { silver: 2 }, out: 'jewellery', time: 9, roof: '#7f6fd6', req: 'silver', desc: 'Crafts 2 silver into jewellery, the most precious good in the realm.' },
  recycler: { name: 'Recycling Plant', cat: 'make', w: 2, h: 2, cost: 700, inp: { waste: 3 }, out: 'bricks', time: 6, roof: '#6f8a5a', req: 'recycling', desc: 'Turns 3 loads of town waste into bricks.' },
  well: { name: 'Water Well', cat: 'gather', w: 2, h: 2, cost: 200, out: 'water', time: 3, roof: '#4f8fc0', up: 3, req: 'waterworks', desc: 'Pumps fresh water. Builds on any dry land. Big towns drink it; pipelines carry it.' },
  survey: { name: 'Survey Office', cat: 'logi', w: 2, h: 2, cost: 200, roof: '#8a9a5b', noEnt: 1, desc: 'Surveys the land around it over a day. Deposits within 12 tiles show up and can be built on. Needs no road. Upgrades survey farther and faster.' },
  depot: { name: 'Truck Depot', cat: 'logi', w: 2, h: 2, cost: 250, roof: '#5b8fd1', desc: 'Home of your trucks. They serve every building on the same road network.' },
  warehouse: { name: 'Warehouse', cat: 'logi', w: 2, h: 2, cost: 400, roof: '#4fa39a', desc: 'Buffers goods. Set per good: ignore, take surplus, or stockpile.' },
  station: { name: 'Train Station', cat: 'logi', w: 2, h: 2, cost: 600, roof: '#d9a441', req: 'rail', link: 'rail', desc: 'Link two stations with rails. Rails tunnel through mountains.' },
  dock: { name: 'River Dock', cat: 'logi', w: 2, h: 2, cost: 450, roof: '#5f9a6a', req: 'barges', link: 'river', coastal: 2, river: 1, desc: 'Build on a river or lake bank. Barges carry big loads slowly along rivers and lakes, under bridges.' },
  harbour: { name: 'Harbour', cat: 'logi', w: 2, h: 2, cost: 900, roof: '#3d7fb6', req: 'shipping', link: 'sea', coastal: 2, desc: 'Build on the shore. Ferries carry big loads slowly across the sea.' },
  cablecar: { name: 'Cable Car', cat: 'logi', w: 2, h: 2, cost: 700, roof: '#c75b4a', req: 'cable', link: 'cable', desc: 'Gondolas climb cliffs in a straight line (up to 16 tiles).' },
  mast: { name: 'Airship Mast', cat: 'logi', w: 2, h: 2, cost: 1000, roof: '#b07fc0', req: 'airships', link: 'airship', desc: 'Airships float over cliffs, gorges and sea, up to 40 tiles. Slower than planes, but the masts are small and cheap.' },
  pump: { name: 'Pipeline Pump', cat: 'logi', w: 2, h: 2, cost: 550, roof: '#6f8fa8', req: 'pipelines', link: 'pipe', desc: 'Link two pumps with a pipeline. Liquids (milk, wine, water, cider) flow through it non-stop, both ways, with no vehicle.' },
  airport: { name: 'Airfield', cat: 'logi', w: 3, h: 3, cost: 1500, roof: '#7f8fd6', req: 'aviation', link: 'air', desc: 'Planes fly anywhere, fast but costly.' },
};
const noEnt = k => !!(KINDS[k] && (KINDS[k].deco || KINDS[k].noEnt)); // point 101: tree belts and the survey office have no entrance
const isPort = k => !!(KINDS[k] && KINDS[k].link);
const REEFER_COST = 400; // refitting a depot with refrigerated trucks
const LV = { speed: [1, 1.5, 2], cap: [6, 9, 12], trucks: [3, 5, 7, 11, 15], wcap: [30, 60, 100, 150], vcap: [1, 1.5, 2, 2.5, 3] };
// point 97: depots go to level 5 and warehouses to level 4; everything else stops at 3.
// Depot levels 4 and 5 also give their trucks bigger loads, quicker loading and a little more speed.
const MAX_LVL = { depot: 5, warehouse: 4, station: 5 };
const maxLvl = k => MAX_LVL[k] || 3;
const DEP_LV = { capAdd: [0, 0, 0, 2, 4], load: [1, 1, 1, .7, .5], speed: [1, 1, 1, 1.15, 1.3] };
// point 103: train stations also go to level 5. Load per train grows with the lowest stop (LV.vcap, x2.5 / x3),
// trains run faster once every stop is level 4 / 5, and each level 4 / 5 station loads and unloads quicker.
const STA_LV = { speed: [1, 1, 1, 1.15, 1.3], load: [1, 1, 1, .7, .5] };
// point 104: Better Tools and Machinery are +20% so rates stay round (a farm 24 a day, a bakery 12 a day).
const TOOL_BONUS = 1.2;
const upCost = (k, lvl) => r10(KINDS[k].cost * [1.2, 2.5, 4, 6][lvl - 1]);
const isGather = k => KINDS[k] && KINDS[k].cat === 'gather';
const isMake = k => KINDS[k] && KINDS[k].cat === 'make';
// point 98, clean ratios: every gatherer makes 1 good per 3 s, most workshops take 6 s, so at equal level
// one farm feeds exactly one bakery. supplierOf(g): the building that normally makes g (gatherer first, then
// workshop, then a by-product). feedRatio(k): per input of workshop k, how many suppliers one workshop needs.
function supplierOf(g) {
  const ks = Object.keys(KINDS);
  let k = ks.find(k => isGather(k) && KINDS[k].out === g) || ks.find(k => isMake(k) && KINDS[k].out === g);
  if (k) return { kind: k, r: 1 / KINDS[k].time };
  k = ks.find(k => KINDS[k].by && KINDS[k].by[g]);
  return k ? { kind: k, r: KINDS[k].by[g] / KINDS[k].time } : null;
}
function feedRatio(k) {
  const K = KINDS[k], res = [];
  if (!K || !K.inp) return res;
  for (const g in K.inp) {
    const s = supplierOf(g);
    if (s) res.push({ g, kind: s.kind, n: Math.round(K.inp[g] / K.time / s.r * 100) / 100 });
  }
  return res;
}
// '1 Farm feeds 1 Bakery', '1 Coal Mine feeds 2 Smelters', '2 Smelters feed 3 Clockmakers'
const plural = (s, n) => n === 1 || s.endsWith('s') ? s : /[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : s + 's';
function feedPair(n) { // suppliers : workshops as small whole numbers
  for (let b = 1; b <= 6; b++) { const a = Math.round(n * b); if (a && Math.abs(a / b - n) < .02) return [a, b]; }
  return [Math.round(n * 10) / 10, 1];
}
function feedText(k, f) {
  const [a, b] = feedPair(f.n);
  return `${a} ${plural(KINDS[f.kind].name, a)} feed${a === 1 ? 's' : ''} ${b} ${plural(KINDS[k].name, b)}`;
}
const UPKEEP = { pipe: 12, pump: 6, belt: 3, survey: 2, gather: 2, make: 3, depot: 4, warehouse: 5, station: 10, dock: 7, harbour: 14, cablecar: 8, mast: 12, airport: 25, truck: 2, rail: 30, river: 14, sea: 35, cable: 15, airship: 30, air: 60 };
const upkeepOf = k => KINDS[k].cat === 'gather' ? UPKEEP.gather : KINDS[k].cat === 'make' ? UPKEEP.make : UPKEEP[k] || 0;

// ---------- research (grouped by chapter) ----------
const RESEARCH = [
  { id: 'paving', ch: 1, name: 'Paved Roads', cost: 500, desc: 'All roads get paved. Trucks drive 40% faster.' },
  { id: 'tools', ch: 1, name: 'Better Tools', cost: 600, desc: 'Every gatherer works 20% faster.' },
  { id: 'trucks2', ch: 1, name: 'Bigger Trucks', cost: 800, desc: 'Trucks carry 6 instead of 4.' },
  { id: 'cuisine', ch: 1, name: 'Cuisine', cost: 900, town: ['millbrook', 2], desc: 'Unlocks the Fishery and the Pie Kitchen.' },
  { id: 'pottery', ch: 1, name: 'Pottery', cost: 700, desc: 'Unlocks the Pottery. Clay becomes pots that towns love.' },
  { id: 'rail', ch: 2, name: 'Railways', cost: 1500, desc: 'Unlocks Train Stations.' },
  { id: 'metallurgy', ch: 2, name: 'Metallurgy', cost: 1400, desc: 'Unlocks mines, the Smelter and the Toolsmith.' },
  { id: 'textiles', ch: 2, name: 'Textiles', cost: 1300, desc: 'Unlocks Sheep Farm, Weaver and Furniture Shop.' },
  { id: 'machinery', ch: 2, name: 'Machinery', cost: 1800, desc: 'Every workshop works 20% faster, like Better Tools for gatherers.' },
  { id: 'papermaking', ch: 2, name: 'Papermaking', cost: 1500, desc: 'Unlocks the Paper Mill.' },
  { id: 'trucks3', ch: 2, name: 'Lorries', cost: 2000, needs: 'trucks2', desc: 'Trucks carry 8.' },
  { id: 'barges', ch: 3, name: 'River Barges', cost: 1400, desc: 'Unlocks River Docks. Barges carry big loads slowly along rivers and lakes.' },
  { id: 'shipping', ch: 4, name: 'Shipping', cost: 2200, desc: 'Unlocks Harbours and ferry routes.' },
  { id: 'glassmaking', ch: 4, name: 'Glassmaking', cost: 1800, desc: 'Unlocks the Sand Quarry and the Glassworks.' },
  { id: 'coldstore', ch: 4, name: 'Cold Storage', cost: 2000, desc: 'Fish and milk no longer spoil inside warehouses.' },
  { id: 'express', ch: 4, name: 'Express Trains', cost: 2400, needs: 'rail', desc: 'Trains run 50% faster and carry 50% more.' },
  { id: 'steelrails', ch: 7, name: 'Steel Rails', cost: 2800, needs: 'express', desc: 'Trains run 25% faster on every line.' },
  { id: 'curing', ch: 4, name: 'Salt Curing', cost: 1600, desc: 'Unlocks the Salt Works and the Curing House. Salted fish never spoils.' },
  { id: 'tunnels', ch: 4, name: 'Road Tunnels', cost: 2600, desc: 'Roads can be dug through mountains.' },
  { id: 'traffic', ch: 3, name: 'Traffic Control', cost: 1200, desc: 'Click a junction to build a roundabout (no queues, takes the corner tiles) traffic lights (directions take turns; favour the main road) or a cheap priority sign (main road first).' },
  { id: 'stonebridge', ch: 4, name: 'Stone Bridges', cost: 1800, desc: 'Trucks with heavy loads (ore, coal, stone, iron, bricks) cross long bridges at full speed instead of crawling.' },
  { id: 'cable', ch: 5, name: 'Cable Cars', cost: 2500, desc: 'Unlocks Cable Car stations to climb the cliffs.' },
  { id: 'dairy', ch: 5, name: 'Dairy Farming', cost: 2200, desc: 'Unlocks the Dairy and the Creamery.' },
  { id: 'multistop', ch: 5, name: 'Multi-stop Lines', cost: 2600, desc: 'Trains, barges, ferries, airships and planes can serve 3 or more stops. Add stops one by one from either end of a line.' },
  { id: 'plough', ch: 5, name: 'Snow Ploughs', cost: 2800, desc: 'Winter no longer slows trucks down.' },
  { id: 'lamps', ch: 5, name: 'Lamp Making', cost: 2400, desc: 'Unlocks the Lampworks. Long upland nights need lanterns.' },
  { id: 'greenhouse', ch: 5, name: 'Greenhouses', cost: 3200, desc: 'Farms, vineyards and sheep work at full speed in winter.' },
  { id: 'pipelines', ch: 10, name: 'Pipelines', cost: 3000, desc: 'Unlocks Pipeline Pumps. Pipes carry liquids like milk, wine and water non-stop, laid like rails.' },
  { id: 'highways', ch: 6, name: 'Highways', cost: 2400, desc: 'Upgrade busy roads to two-lane highways (Shift-drag in road mode). Oncoming trucks no longer slow each other down, only heavy traffic going the same way does. Ctrl+Shift-drag marks a fast lane: trucks with their depot\'s express good or perishables drive 30% faster there and skip the queues.' },
  { id: 'lanes4', ch: 6, name: 'Four-lane Roads', cost: 3000, needs: 'highways', desc: 'Upgrade roads to four-lane roads (Ctrl-drag in road mode, +$60/tile): they take twice as many trucks going the same way before they slow down.' },
  { id: 'conveyors', ch: 6, name: 'Conveyor Belts', cost: 1800, desc: 'Join a producer to a workshop, warehouse, town or station up to 6 tiles away. Belts move goods with no trucks at all.' },
  { id: 'reefer', ch: 7, name: 'Refrigerated Trucks', cost: 2600, desc: 'Depots can be refitted with cold trucks. Fish and milk never spoil on their way.' },
  { id: 'airships', ch: 8, name: 'Airships', cost: 3400, desc: 'Unlocks Airship Masts. Airships cross gorges, cliffs and sea, up to 40 tiles.' },
  { id: 'aviation', ch: 9, name: 'Aviation', cost: 4000, desc: 'Unlocks Airfields and flight routes.' },
  { id: 'viticulture', ch: 9, name: 'Viticulture', cost: 2500, desc: 'Unlocks the Vineyard and the Winery.' },
  { id: 'jets', ch: 9, name: 'Cargo Planes', cost: 3500, needs: 'aviation', desc: 'Planes carry twice as much.' },
  { id: 'bigships', ch: 9, name: 'Steamships', cost: 3000, needs: 'shipping', desc: 'Ferries sail 60% faster.' },
  { id: 'cider', ch: 3, name: 'Orchards', cost: 1600, desc: 'Unlocks the Orchard and the Cider Press. Apples only grow in summer and autumn.' },
  { id: 'icehouse', ch: 5, name: 'Ice Cutting', cost: 2200, desc: 'Unlocks the Ice House. Warehouses with ice in stock keep fish and milk fresh.' },
  { id: 'masonry', ch: 6, name: 'Masonry', cost: 2400, desc: 'Unlocks the Stone Quarry and the Mason.' },
  { id: 'apiary', ch: 7, name: 'Beekeeping', cost: 2400, desc: 'Unlocks Beehives and the Candle Maker.' },
  { id: 'post', ch: 7, name: 'Post Office', cost: 2000, desc: 'Towns of level 2 and up send mail to other towns. Every letter you deliver pays.' },
  { id: 'silver', ch: 8, name: 'Silversmithing', cost: 3200, desc: 'Unlocks the Silver Mine and the Jeweller.' },
  { id: 'recycling', ch: 10, name: 'Recycling', cost: 2800, desc: 'Unlocks the Recycling Plant. Big towns make waste that has to be hauled away.' },
  { id: 'ropemaking', ch: 3, name: 'Ropemaking', cost: 1500, desc: 'Unlocks the Flax Farm, Linen Mill and Ropewalk. River docks and harbours need rope to upgrade.' },
  { id: 'peat', ch: 3, name: 'Peat Cutting', cost: 1000, desc: 'Unlocks the Peat Cutter. Cold towns take peat instead of coal.' },
  { id: 'tar', ch: 4, name: 'Tar Boiling', cost: 1600, desc: 'Unlocks the Tar Kiln. Ferries and barges that leave with tar sail 25% faster.' },
  { id: 'charcoal', ch: 5, name: 'Charcoal Burning', cost: 1600, desc: 'Unlocks the Charcoal Burner: coal from logs, slowly.' },
  { id: 'tanning', ch: 7, name: 'Tanning', cost: 2200, desc: 'Dairies also make hides. Unlocks the Tannery and the Cobbler.' },
  { id: 'dyeing', ch: 7, name: 'Dyeing', cost: 2200, desc: 'Unlocks the Flower Meadow and Dye Works. Weavers with dye make fine cloth.' },
  { id: 'remedies', ch: 7, name: 'Herbal Remedies', cost: 2400, needs: 'apiary', desc: 'Unlocks the Herb Garden and the Apothecary. From now on towns can fall sick and need remedies.' },
  { id: 'books', ch: 8, name: 'Bookbinding', cost: 2600, needs: 'tanning', desc: 'Unlocks the Bookbinder.' },
  { id: 'clocks', ch: 9, name: 'Clockmaking', cost: 3000, desc: 'Unlocks the Clockmaker.' },
  // point 128: one topic per recurring problem, so a late-game company runs with no upkeep chores (CURE in sim.js)
  { id: 'shoring', ch: 2, name: 'Pit Props', cost: 1200, desc: 'Timber props in every mine, pit and quarry: no more cave-ins.' },
  { id: 'levees', ch: 3, name: 'Levees', cost: 1600, desc: 'Spring floods no longer stop river docks.' },
  { id: 'servicing', ch: 4, name: 'Fleet Servicing', cost: 3000, desc: 'Depots and stations service their own vehicles: trucks, trains, ships and aircraft stay at full health and never break down.' },
  { id: 'asphalt', ch: 5, name: 'Asphalt Roads', cost: 3200, needs: 'paving', desc: 'Roads never wear out, and worn roads are good as new. No Road Crews needed.' },
  { id: 'mtndef', ch: 6, name: 'Mountain Defences', cost: 2800, desc: 'Rock nets and snow sheds: no more rockfalls, and avalanches and blizzards no longer close mountain roads or cable cars.' },
  { id: 'firewatch', ch: 7, name: 'Fire Watch', cost: 2400, desc: 'Lookouts put out sparks early: no more wildfires.' },
  { id: 'patrols', ch: 8, name: 'Road Patrols', cost: 3400, desc: 'Mounted patrols ride every road: bandits are gone for good. No Watch Posts needed.' },
  { id: 'weather', ch: 9, name: 'Weather Charts', cost: 2600, desc: 'Ships sail around bad weather: storms at sea and spring tides no longer slow them down.' },
  { id: 'waterworks', ch: 10, name: 'Waterworks', cost: 2000, desc: 'Unlocks the Water Well. Kingsport drinks a lot of water.' },
];
const RBYID = Object.fromEntries(RESEARCH.map(r => [r.id, r]));

// ---------- towns ----------
// point 119: only the first town (Millbrook) stands at the start. Every other town begins as a town site and is
// founded once the goods in `found` are delivered (econ.js); a challenge founds its own starting town instead.
const TOWNS = [
  { id: 'millbrook', name: 'Millbrook', x: 98, y: 68, reg: 1, pal: ['#e8836a', '#f0b25a', '#e36f6f', '#f39a7b'],
    wants: [['bread'], ['bread', 'bricks', 'planks'], ['bread', 'bricks', 'planks', 'pie', 'furniture'], ['bread', 'bricks', 'planks', 'pie', 'furniture', 'tools', 'wine', 'pottery', 'cider']] },
  { id: 'ashford', name: 'Ashford', x: 72, y: 76, reg: 1, found: { planks: 10, bricks: 10 }, pal: ['#5fb0a8', '#7cc0b0', '#e9b25f', '#86b7d6'],
    wants: [['planks'], ['planks', 'bread', 'fish'], ['planks', 'bread', 'fish', 'bricks', 'furniture'], ['planks', 'bread', 'fish', 'bricks', 'furniture', 'pottery', 'paper']] },
  { id: 'woolhaven', name: 'Woolhaven', x: 156, y: 62, reg: 2, found: { planks: 10, bricks: 10, bread: 5 }, pal: ['#6f9fd8', '#8db4e6', '#e9a56a', '#7fb2b8'],
    wants: [['bread', 'bricks'], ['bread', 'bricks', 'planks', 'tools'], ['bread', 'bricks', 'planks', 'tools', 'pie', 'glass'], ['bread', 'bricks', 'planks', 'tools', 'pie', 'glass', 'paper', 'lanterns', 'tea', 'books']] },
  { id: 'saltmere', name: 'Saltmere', x: 54, y: 136, reg: 4, found: { planks: 10, bricks: 10, bread: 5 }, pal: ['#4f9fc6', '#f2c063', '#e57f6a', '#8cc7c2'],
    wants: [['bread', 'fish'], ['bread', 'fish', 'bricks', 'glass'], ['bread', 'fish', 'bricks', 'glass', 'pie', 'tools'], ['bread', 'fish', 'bricks', 'glass', 'pie', 'tools', 'furniture', 'wine', 'saltfish', 'spices']] },
  { id: 'frostholm', name: 'Frostholm', x: 112, y: 14, reg: 5, found: { planks: 10, bricks: 5, coal: 10 }, pal: ['#b0645a', '#8f8bc4', '#d99a5b', '#6f9e9a'], cold: 1,
    wants: [['coal', 'bread'], ['coal', 'bread', 'planks', 'tools'], ['coal', 'bread', 'planks', 'tools', 'cheese', 'cloth'], ['coal', 'bread', 'planks', 'tools', 'cheese', 'cloth', 'lanterns', 'saltfish']] },
  { id: 'vinerest', name: 'Vinerest', x: 148, y: 135, reg: 9, found: { planks: 10, bricks: 10, tools: 5 }, pal: ['#a77fc9', '#c595d6', '#f0b46b', '#e88aa6'],
    wants: [['bread', 'cloth'], ['bread', 'cloth', 'bricks', 'furniture'], ['bread', 'cloth', 'bricks', 'furniture', 'pie', 'tools', 'shoes'], ['bread', 'cloth', 'bricks', 'furniture', 'pie', 'tools', 'pottery', 'saltfish', 'shoes', 'finecloth']] },
  { id: 'fernwick', name: 'Fernwick', x: 24, y: 78, reg: 3, found: { planks: 10, bricks: 10, bread: 5 }, pal: ['#6fb08a', '#e9c46a', '#d9826a', '#8fb7d9'],
    wants: [['bread', 'planks'], ['bread', 'planks', 'fish', 'pottery'], ['bread', 'planks', 'fish', 'pottery', 'bricks', 'paper', 'cider'], ['bread', 'planks', 'fish', 'pottery', 'bricks', 'paper', 'furniture', 'tools', 'cider']] },
  { id: 'stonebridge', name: 'Stonebridge', x: 208, y: 80, reg: 6, found: { planks: 10, bricks: 10, tools: 5 }, pal: ['#a8988a', '#c9805a', '#7f9fb8', '#d9b45a'],
    wants: [['bread', 'bricks'], ['bread', 'bricks', 'planks', 'tools'], ['bread', 'bricks', 'planks', 'tools', 'iron', 'glass', 'stonework', 'shoes'], ['bread', 'bricks', 'planks', 'tools', 'iron', 'glass', 'lanterns', 'furniture', 'stonework', 'shoes']] },
  { id: 'honeyford', name: 'Honeyford', x: 210, y: 24, reg: 7, found: { planks: 10, bricks: 10, bread: 5 }, pal: ['#e9b84a', '#e88aa6', '#9ac46a', '#c98fd6'],
    wants: [['bread', 'cloth'], ['bread', 'cloth', 'planks', 'cheese', 'honey'], ['bread', 'cloth', 'planks', 'cheese', 'pottery', 'furniture', 'honey', 'candles', 'shoes'], ['bread', 'cloth', 'planks', 'cheese', 'pottery', 'furniture', 'wine', 'paper', 'honey', 'candles', 'shoes', 'finecloth']] },
  { id: 'silverdale', name: 'Silverdale', x: 30, y: 20, reg: 8, found: { planks: 10, bricks: 5, coal: 10 }, pal: ['#8f9fc4', '#c4c9d6', '#d98f6a', '#6f8f9e'], cold: 1,
    wants: [['coal', 'bread'], ['coal', 'bread', 'planks', 'tools'], ['coal', 'bread', 'planks', 'tools', 'cloth', 'cheese'], ['coal', 'bread', 'planks', 'tools', 'cloth', 'cheese', 'lanterns', 'saltfish', 'jewellery', 'books']] },
  { id: 'kingsport', name: 'Kingsport', x: 216, y: 134, reg: 10, found: { planks: 15, bricks: 15, glass: 5, tools: 5 }, pal: ['#d9a441', '#c8605a', '#7f8fd6', '#5fae8a'], capital: 1,
    wants: [['bread', 'bricks', 'planks'], ['bread', 'bricks', 'planks', 'glass', 'tools'], ['bread', 'bricks', 'planks', 'glass', 'tools', 'cheese', 'furniture', 'water', 'shoes'], ['bread', 'bricks', 'planks', 'glass', 'tools', 'cheese', 'furniture', 'wine', 'pie', 'water', 'stonework', 'candles', 'shoes'], ['bread', 'bricks', 'planks', 'glass', 'tools', 'cheese', 'furniture', 'wine', 'pie', 'lanterns', 'paper', 'saltfish', 'water', 'stonework', 'candles', 'jewellery', 'spices', 'tea', 'shoes', 'finecloth', 'clocks', 'books']] },
];
const LVL_PTS = [40, 140, 360, 700];

// ---------- landmarks (one per town; a late-game project that soaks up money and goods) ----------
const LANDMARKS = {
  millbrook: { name: 'Great Windmill', cost: 4000, lvl: 3, goods: { bricks: 30, planks: 30 }, desc: 'Millbrook’s pride: sails you can see from Ashford.' },
  ashford: { name: 'Market Hall', cost: 4000, lvl: 3, goods: { bricks: 25, planks: 25 }, desc: 'A covered market for the whole valley.' },
  woolhaven: { name: 'Clock Tower', cost: 6000, lvl: 3, goods: { bricks: 30, tools: 20 }, desc: 'Eastmoor finally knows what time it is.' },
  saltmere: { name: 'Lighthouse', cost: 7000, lvl: 3, goods: { bricks: 30, glass: 30 }, desc: 'Guides the ferries home through the strait.' },
  frostholm: { name: 'Hot Springs Bathhouse', cost: 7000, lvl: 3, goods: { planks: 30, coal: 40 }, desc: 'Warm water all winter long.' },
  vinerest: { name: 'Bell Tower', cost: 8000, lvl: 3, goods: { bricks: 30, furniture: 15 }, desc: 'Rings in every harvest.' },
  fernwick: { name: 'Water Mill', cost: 5000, lvl: 3, goods: { bricks: 30, planks: 30 }, desc: 'Its wheel turns all year on the lake outflow.' },
  stonebridge: { name: 'Great Bridge', cost: 8000, lvl: 3, goods: { bricks: 40, iron: 20, stonework: 20 }, desc: 'Seven arches over the badlands gully.' },
  honeyford: { name: 'Flower Hall', cost: 8000, lvl: 3, goods: { planks: 30, cloth: 20 }, desc: 'Where the heath holds its summer fair.' },
  silverdale: { name: 'Observatory', cost: 9000, lvl: 3, goods: { glass: 30, tools: 20, stonework: 15 }, desc: 'The clearest skies in the realm.' },
  kingsport: { name: 'Royal Palace', cost: 20000, lvl: 4, goods: { bricks: 50, glass: 40, furniture: 30, tools: 30, stonework: 30 }, desc: 'The grandest building in the realm.' },
};
const LM_PRICE = 1.2, LM_GROWTH = 1.25, LM_REP = 10;
// second landmarks: bigger projects for level 4 towns (Kingsport: level 5), built from the new goods
const LANDMARKS2 = {
  millbrook: { name: 'Grain Exchange', cost: 9000, lvl: 4, goods: { bricks: 40, stonework: 20, clocks: 10 }, desc: 'Where the whole valley’s harvest is bought and sold, under a great clock.' },
  ashford: { name: 'Guild Hall', cost: 9000, lvl: 4, goods: { stonework: 25, furniture: 20, books: 10 }, desc: 'The craft guilds of Ashford finally get a home.' },
  woolhaven: { name: 'Wool Exchange', cost: 11000, lvl: 4, goods: { finecloth: 20, stonework: 20, clocks: 10 }, desc: 'The finest cloth in the realm changes hands here.' },
  saltmere: { name: 'Shipyard', cost: 12000, lvl: 4, goods: { planks: 40, rope: 40, tar: 20 }, desc: 'Saltmere builds its own ferries now.' },
  frostholm: { name: 'Ice Palace', cost: 12000, lvl: 4, goods: { ice: 60, lanterns: 20, stonework: 20 }, desc: 'Glittering all winter, lit from within.' },
  vinerest: { name: 'Wine Cellars', cost: 12000, lvl: 4, goods: { stonework: 30, candles: 20, rope: 15 }, desc: 'Cool vaults under the vineyards.' },
  fernwick: { name: 'Cider Hall', cost: 10000, lvl: 4, goods: { cider: 30, stonework: 20, rope: 20 }, desc: 'The Lakelands’ autumn feast has a roof at last.' },
  stonebridge: { name: 'Cathedral', cost: 15000, lvl: 4, goods: { stonework: 60, glass: 30, candles: 20 }, desc: 'Every mason in the hills worked on it.' },
  honeyford: { name: 'Royal Apiary', cost: 12000, lvl: 4, goods: { honey: 30, candles: 30, finecloth: 20 }, desc: 'Gardens and hives fit for a queen.' },
  silverdale: { name: 'Silver Library', cost: 14000, lvl: 4, goods: { books: 30, jewellery: 10, stonework: 20 }, desc: 'Silver-bound books under the clearest skies.' },
  kingsport: { name: 'Grand Harbour', cost: 25000, lvl: 5, goods: { stonework: 40, rope: 50, clocks: 20, jewellery: 20 }, desc: 'The greatest port in the realm, with a clock tower over the quay.' },
};
const LM2_PRICE = 1.1, LM2_REP = 15;
// mayor letters: one at the chapter start of each town's region, one per landmark built
const MAYORS = {
  millbrook: { by: 'Mayor Hilda Brook', ch: 'Our bakers stand idle and our ovens are cold. If your trucks can bring us wheat and bread, Millbrook will remember it.', lm: 'The sails of the Great Windmill turn at last. Children run under them all day. Thank you.', lm2: 'The Grain Exchange rings its clock every hour. Farmers come from three valleys to trade.' },
  ashford: { by: 'Mayor Tobias Fenn', ch: 'Ashford is small, but we build well. Planks first, please.', lm: 'Market day under a roof! No more soggy cabbages.', lm2: 'The guilds have a hall of their own now. They argue less. Mostly.' },
  woolhaven: { by: 'Mayor Agnes Moorcroft', ch: 'The ridge has kept us apart from the valley for too long. Woolhaven needs bread, bricks and above all tools. We hear you have trains?', lm: 'Eastmoor finally knows what time it is. We are rarely late any more.', lm2: 'Merchants from Kingsport come to the Wool Exchange for our finest cloth.' },
  fernwick: { by: 'Mayor Elsbeth Reed', ch: 'The lakes are lovely and they are in the way. Barges, you say? Fernwick would love pots and planks.', lm: 'The water mill turns all year. We grind flour for the whole Lakelands.', lm2: 'Cider Hall was full on its very first night. Come and have a cup.' },
  saltmere: { by: 'Mayor Captain Ned Salt', ch: 'Nothing crosses the strait without a proper harbour. Saltmere eats fish and bread, and dreams of glass windows.', lm: 'The lighthouse shines over the strait. Not one ferry lost since.', lm2: 'The shipyard launched its first ferry today. She smells of fresh tar.' },
  frostholm: { by: 'Mayor Ingrid Holt', ch: 'Up here, winter is no joke. Bring coal before the snow, or we will be burning the furniture.', lm: 'Hot water all winter long. The whole town lives in the bathhouse now.', lm2: 'The Ice Palace glitters every night. Even the wolves come to look.' },
  stonebridge: { by: 'Mayor Bertram Mason', ch: 'Stonebridge builds things. To build things we need bricks, tools and iron. Lots of them.', lm: 'Seven arches over the gully. Our grandchildren will cross them.', lm2: 'The cathedral bells ring over the hills. Every mason wept a little.' },
  honeyford: { by: 'Mayor Posy Bramble', ch: 'Welcome to the heath! Our summer fair needs cloth and cheese, and our bees need nothing at all.', lm: 'The Flower Hall is full of flowers and fiddlers. Do come to the fair.', lm2: 'The Royal Apiary hums. The queen sent a letter. The bees did not.' },
  silverdale: { by: 'Mayor Oskar Vane', ch: 'Across the gorge we are cold, high and forgotten. Coal, please, and something to read.', lm: 'Through the new observatory we can see the lights of Kingsport.', lm2: 'The Silver Library holds every book in the realm, and a few from beyond.' },
  vinerest: { by: 'Mayor Lucia Vine', ch: 'Our island makes the best wine in the realm, if only someone would come and fetch it.', lm: 'The bell tower rings in every harvest. The grapes seem to like it.', lm2: 'The new cellars keep our wine cool for years. It only gets better.' },
  kingsport: { by: 'Her Majesty’s Steward', ch: 'The capital has heard of your company. Kingsport wants everything, and it wants it now.', lm: 'The Royal Palace is complete. The crown thanks you for your service.', lm2: 'The Grand Harbour is the wonder of the realm. Ships come from beyond the sea.' },
};

// ---------- regions & chapters ----------
// Region ids follow the chapter order; `ch` is the chapter a region opens in (0 = never, for
// regions that aren't part of the campaign). `lab` is where its name is painted on the map.
const REGIONS = {
  1: { name: 'The Valley', ch: 1, cx: 96, cy: 72, lab: [92, 44] },
  2: { name: 'Eastmoor', ch: 2, cx: 157, cy: 72, lab: [158, 84] },
  3: { name: 'The Lakelands', ch: 3, cx: 32, cy: 76, lab: [32, 50] },
  4: { name: 'The Harbour Coast', ch: 4, cx: 58, cy: 138, lab: [54, 152] },
  5: { name: 'The Frost Uplands', ch: 5, cx: 114, cy: 18, lab: [116, 28] },
  6: { name: 'The Quarry Hills', ch: 6, cx: 210, cy: 82, lab: [210, 96] },
  7: { name: 'Bramble Heath', ch: 7, cx: 210, cy: 26, lab: [210, 40] },
  8: { name: 'The Silver Peaks', ch: 8, cx: 32, cy: 20, lab: [32, 32] },
  9: { name: 'The Archipelago', ch: 9, cx: 152, cy: 136, lab: [150, 124] },
  10: { name: 'The Crown Coast', ch: 10, cx: 216, cy: 136, lab: [218, 150] },
};
const regionCh = r => r && REGIONS[r] ? REGIONS[r].ch || 99 : 0;
const opensTxt = r => REGIONS[r] && REGIONS[r].ch ? 'opens in chapter ' + REGIONS[r].ch : 'opens later';
const chapterRegions = ch => Object.keys(REGIONS).map(Number).filter(r => REGIONS[r].ch === ch);

// ---------- the hand-made map ----------
// Land is the union of the region shapes (rounded rectangles [x0, y0, x1, y1, corner] or
// ellipses [cx, cy, rx, ry]) with noisy coasts. Inside the land, a tile belongs to the region
// whose noise-free shape it sits deepest in, so borders between regions are straight lines;
// every border is covered by a barrier (ridge, cliff, gorge, lake chain or open sea).
const MAP = {
  warp: 9,     // how far (tiles) straight lines get bent
  coast: 14,    // extra large-scale coast noise
  regions: [
    { id: 1, rr: [[62, 34, 134, 112, 9]], n: 3, hill: .64 },
    { id: 2, rr: [[127, 34, 188, 112, 8]], n: 4, hill: .64, pine: .5 },
    { id: 3, rr: [[3, 34, 66, 112, 8]], n: 3, hill: .66 },
    { id: 4, rr: [[4, 122, 114, 156, 7]], n: 3, hill: .66 },
    { id: 5, rr: [[58, 3, 178, 40, 8]], n: 5, hill: .58, snow: 1, pine: 1 },
    { id: 6, rr: [[180, 44, 237, 112, 8]], n: 4, hill: .52 },
    { id: 7, rr: [[184, 3, 237, 52, 8]], n: 4, hill: .7 },
    { id: 8, rr: [[3, 3, 64, 46, 8]], n: 4, hill: .55, snow: 1, pine: 1 },
    { id: 9, el: [[150, 137, 12, 8], [131, 149, 3.4, 2.6], [170, 127, 4, 3], [178, 149, 3, 2.4], [122, 128, 2.4, 2]], n: 1, hill: .66, isle: 1 },
    { id: 10, rr: [[198, 122, 237, 157, 8]], n: 3, hill: .66 },
  ],
  // mountain ridges: MTN within w, HILL within hw (rails tunnel through, roads need tunnels)
  ridges: [
    { pts: [[130.5, 30], [130.5, 120]], w: 3, hw: 4.6, wob: 1.5 },
    { pts: [[184, 30], [184, 120]], w: 3, hw: 4.6, wob: 1.5 },
  ],
  // cliff lines: only cable cars (and later airships) get past
  cliffs: [
    { pts: [[58, 37], [192, 37]], w: 1.6 },
  ],
  // gorges: deep water that can't be bridged, walled by cliffs
  gorges: [
    { pts: [[-2, 40], [61, 40], [61, -2]], w: 2.2, cw: 3.6 },
  ],
  // rivers and lakes. `nob`: can't be bridged. All of them are navigable river water.
  rivers: [
    { pts: [[64, 35], [63, 50], [65, 66], [63, 82], [64, 100], [64, 118]], w: 1.9, nob: 1 },
    { pts: [[90, 38], [88, 52], [84, 64], [86, 76], [82, 90], [84, 104], [82, 116]], w: 1.05 },
    { pts: [[20, 44], [24, 60], [34, 70], [40, 96], [44, 116]], w: 1.05 },
    { pts: [[186, 50], [200, 49], [214, 51], [228, 48], [240, 49]], w: .9 },
  ],
  lakes: [
    [63, 58, 4, 1], [65, 90, 4.5, 1], [106, 80, 3, 0], [24, 60, 5, 0], [40, 96, 6, 0], [16, 84, 3, 0],
  ],
  // land pinned for towns (cleared ground) comes from TOWNS; deposits: [x, y, r, depositId, water?]
  deposits: [
    // valley
    [108, 58, 3.3, 1], [90, 86, 3, 1], [112, 92, 2.5, 1],
    [86, 50, 2.4, 2], [78, 94, 2.3, 2],
    [70, 52, 4.5, 3], [114, 46, 3.5, 3], [68, 102, 2.8, 3], [120, 104, 3, 3],
    [106, 80, 2.6, 5, 1], [96, 116, 3.4, 5, 1],
    // eastmoor
    [150, 82, 3.4, 4], [168, 70, 2.8, 4],
    [140, 48, 2.4, 7], [142, 92, 2.3, 7], [140, 66, 2.4, 8], [172, 48, 2.3, 8],
    [170, 98, 3.5, 3], [164, 44, 2, 2], [176, 115, 2.6, 5, 1],
    // harbour coast
    [22, 142, 3, 9], [88, 142, 2.6, 9], [40, 120, 3, 5, 1], [88, 120, 2.6, 5, 1],
    [16, 134, 2.2, 2], [74, 136, 2.5, 1], [102, 148, 2.4, 3],
    [64, 151, 2.4, 11], [12, 146, 2.2, 11],
    // frost uplands
    [88, 14, 3.4, 10], [142, 16, 3, 10], [126, 8, 2.4, 8], [72, 12, 3.5, 3], [158, 10, 3, 3], [100, 7, 2, 7],
    // archipelago
    [154, 132, 2.4, 6], [158, 140, 2, 6], [143, 134, 2, 3], [150, 150, 3, 5, 1],
    // crown coast
    [226, 126, 3.5, 3], [207, 146, 2.4, 2], [229, 148, 2.5, 9], [206, 127, 3, 1], [196, 136, 2.6, 5, 1],
    // lakelands
    [14, 70, 3.4, 1], [36, 86, 2.8, 1], [46, 64, 3, 3], [12, 100, 3.5, 3], [24, 60, 3, 5, 1], [40, 96, 3.4, 5, 1], [50, 84, 2.2, 2], [30, 52, 2.2, 2],
    // quarry hills
    [200, 66, 3, 3], [222, 92, 2.6, 7], [196, 100, 2.4, 2], [216, 66, 2.4, 8], [226, 76, 2.8, 1], [194, 84, 2.4, 7],
    // bramble heath
    [204, 12, 3.4, 4], [224, 34, 3, 4], [196, 34, 3, 3], [228, 14, 2.6, 1], [194, 18, 2.6, 10], [222, 22, 2, 2],
    // silver peaks
    [16, 12, 3.5, 3], [46, 10, 2.4, 7], [50, 30, 3, 10], [18, 32, 2.4, 8], [40, 20, 2.4, 3],
    // new chains: orchards (lakelands), frozen ponds (uplands), rock (quarry hills), heath flowers, silver veins
    [20, 92, 2.8, 12], [46, 76, 2.4, 12],
    [96, 22, 2.6, 13], [150, 26, 2.4, 13],
    [208, 90, 3, 14], [230, 60, 2.6, 14],
    [214, 16, 3, 15], [232, 28, 2.6, 15], [202, 44, 2.4, 15],
    [28, 8, 2.4, 16], [56, 20, 2.2, 16],
    // flax by the lakes, peat bogs (lakelands)
    [32, 64, 2.4, 17], [48, 100, 2.4, 17],
    [30, 106, 2.6, 18], [8, 56, 2.4, 18],
  ],
  // open sea forced between regions that must not touch (water within w, nothing bridges it)
  channels: [
    { pts: [[-2, 117], [124, 117]], w: 3.5 },
    { pts: [[186, 117], [242, 117]], w: 3.5 },
    { pts: [[178, -2], [178, 34]], w: 3 },
  ],
  // sea that can't be bridged even where it is narrow
  nob: [
    { pts: [[60, 112], [130, 112]], w: 4 },
    { pts: [[130.5, 108], [130.5, 124]], w: 5 },
    { pts: [[184, 108], [184, 124]], w: 5 },
    { pts: [[186, 116], [240, 116]], w: 5 },
  ],
};

