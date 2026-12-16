'use strict';
// Mayor letters (37), achievements (36), challenge scenarios (35) and the chapter timelapse (43).
// Second landmarks (38) live with the first ones in sim.js, data in data.js (LANDMARKS2).

// ---------------- 37. mayor letters ----------------
const chapterTown = n => { const C = CHAPTERS[n - 1]; return C && TOWNS.find(T => T.reg === C.reg); };
function letterBox(T, text) {
  const M = MAYORS[T.id];
  return `<div class="sub letter" style="margin:6px 0;padding:10px 12px;border-radius:12px;background:#fbf3e0;border:1px dashed #d9c49a;font-style:italic">“${text}”<div style="font-style:normal;text-align:right;margin-top:4px"><b>${M.by}</b>, ${T.name}</div></div>`;
}
// the letter shown with chapter n's intro
function letterHTML(n) {
  const T = chapterTown(n); if (!T || !MAYORS[T.id]) return '';
  return letterBox(T, MAYORS[T.id].ch);
}
// a thank-you note when a town's landmark is finished (kind 'lm' or 'lm2')
function mayorLetter(b, kind) {
  const T = TOWNS[b.town], M = T && MAYORS[T.id]; if (!M || !M[kind]) return;
  HOOK.toast(`✉ <b>A letter from ${M.by}:</b> “${M[kind]}”`, 'big');
}

// ---------------- 36. achievements (kept across games, outside the save) ----------------
const ACH_KEY = 'little-haulage-achievements';
const towns = () => S.bld.filter(b => b.kind === 'town' && !b.site);
const ACHIEVEMENTS = [
  { id: 'first', name: 'First Delivery', desc: 'Deliver your first goods to a town.', p: () => totalDel() >= 1 },
  { id: 'bread', name: 'Daily Bread', desc: 'Deliver 200 bread.', p: () => (S.stats.del.bread || 0) >= 200 },
  { id: 'fleet25', name: 'Fleet Owner', desc: 'Run 25 trucks at once.', p: () => S.trucks.length >= 25 },
  { id: 'fleet100', name: 'A Hundred Trucks', desc: 'Run 100 trucks at once.', p: () => S.trucks.length >= 100 },
  { id: 'landmark', name: 'Landmark', desc: 'Finish a town’s landmark.', p: () => towns().some(lmDone) },
  { id: 'landmark2', name: 'Skyline', desc: 'Finish a second landmark.', p: () => towns().some(lm2Done) },
  { id: 'all_lm', name: 'Wonders of the Realm', desc: 'Every town’s first landmark stands.', p: () => { const t = towns().filter(b => LANDMARKS[TOWNS[b.town].id]); return t.length >= 11 && t.every(lmDone); } },
  { id: 'stars', name: 'Three Stars', desc: 'Finish a chapter with all three stars.', p: () => (S.stars || []).some(st => st && st.every(x => x)) },
  { id: 'winter', name: 'Warm Winter', desc: 'Get a cold town through the winter.', p: () => S.stats.wintersOk >= 1 },
  { id: 'contracts', name: 'Reliable', desc: 'Fulfil 15 contracts.', p: () => S.stats.contractsDone >= 15 },
  { id: 'metropolis', name: 'Metropolis', desc: 'Grow Kingsport to level 5.', p: () => { const k = townById('kingsport'); return !!k && k.lvl >= 5; } },
  { id: 'rich', name: 'Tycoon', desc: 'Have $100,000 in the bank.', p: () => S.money >= 100000 },
  { id: 'beloved', name: 'Beloved', desc: 'Reach 95 reputation.', p: () => S.rep >= 95 },
  { id: 'jewels', name: 'Silver and Gold', desc: 'Deliver 25 jewellery.', p: () => (S.stats.del.jewellery || 0) >= 25 },
  { id: 'post', name: 'Postmaster', desc: 'Deliver 200 letters.', p: () => (S.stats.del.mail || 0) >= 200 },
  { id: 'campaign', name: 'Realm Builder', desc: 'Finish the ten-chapter campaign.', p: () => !!S.won && S.mode === 'campaign' && !S.chal },
  { id: 'challenge', name: 'Challenger', desc: 'Win a challenge scenario.', p: () => !!S.won && !!S.chal },
];
function achGet() { try { return JSON.parse(localStorage.getItem(ACH_KEY)) || {}; } catch (e) { return {}; } }
function achSet(o) { try { localStorage.setItem(ACH_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }
let achT = 0, achCache = null;
function achTick() {
  if (!S || ++achT % 4) return; // every 2 s of game time
  if (!achCache) achCache = achGet();
  let got = 0;
  for (const A of ACHIEVEMENTS) {
    if (achCache[A.id]) continue;
    let ok = false; try { ok = A.p(); } catch (e) { ok = false; }
    if (ok) { achCache[A.id] = Date.now(); got++; HOOK.toast(`🏆 <b>Achievement: ${A.name}.</b> ${A.desc}`, 'goal'); HOOK.sound('goal'); }
  }
  if (got) achSet(achCache);
}
function achievementsHTML() {
  const a = achCache || (achCache = achGet()), n = ACHIEVEMENTS.filter(A => a[A.id]).length;
  return `<div class="sub" style="margin:10px 0 4px"><b>Achievements · ${n} / ${ACHIEVEMENTS.length}</b></div><div class="achs" style="display:flex;flex-wrap:wrap;gap:4px">${ACHIEVEMENTS.map(A => `<span title="${A.desc}" style="font-size:11.5px;padding:3px 8px;border-radius:10px;${a[A.id] ? 'background:#f3d98a;color:#5a4416' : 'background:#eee6d6;color:#a89a80'}">${a[A.id] ? '🏆' : '🔒'} ${A.name}</span>`).join('')}</div>`;
}

// ---------------- 35. challenge scenarios ----------------
const CHALLENGES = [
  { id: 'winter', name: 'Endless Winter', chapter: 1, reg: 1, days: 30, money: 4000,
    desc: 'Snow never melts in the Valley: farms work at half speed and trucks crawl all game.', setup: () => { S.winter = 1; },
    goals: [
      { t: 'Deliver 40 bread to Millbrook', h: 'Farms are at half speed all the time: build extra ones.', p: () => tg('millbrook', 'bread'), n: 40 },
      { t: 'Supply Ashford with 30 goods', h: 'Bridges span up to 5 tiles.', p: () => tgo('ashford'), n: 30 },
      { t: 'Grow Millbrook to level 3', h: 'Keep bread, bricks and planks in stock.', p: () => tl('millbrook') >= 3 ? 1 : 0, n: 1 },
    ] },
  { id: 'roads', name: 'Short Roads', chapter: 3, reg: 1, days: 35, money: 15000, research: ['rail', 'barges'],
    desc: 'Only 150 tiles of road for the whole company. Long hauls go by rail and barge.', setup: () => { S.roadCap = 150; },
    goals: [
      { t: 'Deliver 40 goods to Millbrook', h: 'Keep roads short: one depot per cluster.', p: () => tgo('millbrook'), n: 40 },
      { t: 'Deliver 30 goods to Woolhaven', h: 'Rails reach over the ridge.', p: () => tgo('woolhaven'), n: 30 },
      { t: 'Deliver 30 goods to Fernwick', h: 'Barges sail the lakes.', p: () => tgo('fernwick'), n: 30 },
    ] },
  { id: 'capital', name: 'Feed the Capital', chapter: 10, reg: 10, days: 30, money: 8000,
    desc: 'Start fresh on the Crown Coast. The capital is hungry and impatient.', setup: () => {},
    goals: [
      { t: 'Deliver 150 goods to Kingsport', h: 'There’s farmland, clay, forest and sand around the capital.', p: () => tgo('kingsport'), n: 150 },
      { t: 'Grow Kingsport to level 3', h: 'Kingsport wants bread, bricks and planks first.', p: () => tl('kingsport') >= 3 ? 1 : 0, n: 1 },
    ] },
  { id: 'poor', name: '$500 Start', chapter: 1, reg: 1, days: 35, money: 500,
    desc: 'The Valley, but the bank only lends you $500. Every coin counts.', setup: () => {},
    goals: [
      { t: 'Deliver 20 bread to Millbrook', h: 'A farm, a bakery and a depot: that is nearly all your money.', p: () => tg('millbrook', 'bread'), n: 20 },
      { t: 'Supply Ashford with 20 goods', h: 'Save up for the bridge.', p: () => tgo('ashford'), n: 20 },
      { t: 'Grow Millbrook to level 3', h: 'Keep everything it wants in stock.', p: () => tl('millbrook') >= 3 ? 1 : 0, n: 1 },
    ] },
];
CHALLENGES.forEach(C => C.goals.forEach(G => { G.r = 250; }));
const CHALLENGE_BY = Object.fromEntries(CHALLENGES.map(C => [C.id, C]));
CHALLENGES.forEach(C => { C.intro = C.desc; });
function startChallenge(id) {
  const C = CHALLENGE_BY[id]; if (!C) return false;
  clearSaves(); newGame('campaign');
  S.chal = id; S.chapter = C.chapter; S.deadline = C.days; S.money = C.money;
  for (const r of C.research || []) S.research[r] = 1;
  { const t = S.bld.find(b => b.kind === 'town' && b.site && TOWNS[b.town].reg === C.reg); if (t) foundVillage(t, true); } // point 118: a challenge's home town already stands
  C.setup();
  roadsChanged();
  if (typeof select === 'function') { select(null); setMode('select'); FX.length = 0; focusChapter(); }
  saveGame(); saveCheckpoint();
  HOOK.toast(`<b>Challenge: ${C.name}.</b> ${C.desc} You have ${C.days} days.`, 'big');
  return true;
}
function challengeWon() {
  S.won = 1; HOOK.sound('level'); achT = 3; achTick();
  const C = CHALLENGE_BY[S.chal], used = Math.round((S.t - S.chT0) / DAY * 10) / 10;
  const best = chalBest(), prev = best[C.id], isBest = prev == null || used < prev; if (isBest) { best[C.id] = used; try { localStorage.setItem(CHAL_BEST_KEY, JSON.stringify(best)); } catch (e) { /* ignore */ } }
  if (typeof showModal === 'function') showModal('victory', `<div class="sheet panel welcome"><div class="kick">Challenge won</div><h2>${C.name} 🎉</h2><div class="sub">Done in <b>${used}</b> of ${C.days} days${isBest ? (prev != null ? ` · <b>new best</b> (was ${prev})` : ' · <b>your best so far</b>') : ` · best ${prev}`}, with ${fmt(S.money)} in the bank and reputation ${Math.round(S.rep)}.</div><div class="r3"><button class="btn" data-act="newc">New campaign</button><button class="btn ghost" data-act="close" style="height:44px">Keep playing</button></div></div>`);
  saveGame();
}
// road tiles left in a road-limited challenge (entrances of buildings don't count)
function roadsLeft() {
  let n = 0; for (let i = 0; i < MW * MH; i++) if (S.road[i] && !entOf[i]) n++;
  return Math.max(0, S.roadCap - n);
}
// best time per challenge, kept across games (its own localStorage key, like achievements)
const CHAL_BEST_KEY = 'haulage.challengeBest';
function chalBest() { try { return JSON.parse(localStorage.getItem(CHAL_BEST_KEY)) || {}; } catch (e) { return {}; } }
function challengesHTML() {
  const best = chalBest();
  return `<div class="sub" style="margin:12px 0 4px"><b>Challenges</b> · short one-off games on the same map</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${CHALLENGES.map(C => `<button class="btn ghost" data-act="chal" data-id="${C.id}" style="display:block;height:auto;padding:8px 10px;text-align:left;line-height:1.25"><b>${C.name}</b><br><span style="font-size:11.5px;font-weight:normal">${C.desc} ${C.days} days.</span>${best[C.id] != null ? `<br><span style="font-size:11.5px;color:var(--accent-d)">🏆 Best: ${best[C.id]} days</span>` : ''}</button>`).join('')}</div>`;
}
function welcomeExtrasHTML() { return challengesHTML() + achievementsHTML(); }

// ---------------- 43. timelapse: a minimap frame per day, replayed at chapter end ----------------
// frames are also kept in their own localStorage key (small JPEGs, not in the save), tagged with the
// game's id, so a reload keeps the replay; a retried chapter drops the frames from days it rewound
const TL = { S: null, frames: [] }, TL_MAX = 60, TL_W = 192, TL_H = 128, TL_KEY = 'haulage.timelapse', TL_KEEP = 120;
function tlSync() {
  if (TL.S === S) return;
  TL.S = S; TL.frames = [];
  if (!S.gid) S.gid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  let d = null; try { d = JSON.parse(localStorage.getItem(TL_KEY) || 'null'); } catch (e) { d = null; }
  if (!d || d.gid !== S.gid || !Array.isArray(d.frames) || typeof Image === 'undefined') return;
  const cur = S.chal ? 0 : S.chapter;
  for (const f of d.frames) {
    if (f.ch > cur || (f.ch === cur && f.day >= S.day)) continue;
    const img = new Image(); img.src = f.url; TL.frames.push({ ch: f.ch, day: f.day, img, url: f.url });
  }
}
function tlStore() {
  try { localStorage.setItem(TL_KEY, JSON.stringify({ gid: S.gid, frames: TL.frames.slice(-TL_KEEP).map(f => ({ ch: f.ch, day: f.day, url: f.url })) })); }
  catch (e) { TL.frames.splice(0, Math.ceil(TL.frames.length / 3)); } // storage full: drop the oldest third, try again next day
}
function timelapseDay() {
  tlSync();
  if (typeof document === 'undefined' || typeof drawMini !== 'function') return;
  const src = document.getElementById('minicv'); if (!src) return;
  try {
    drawMini();
    const c = document.createElement('canvas'); c.width = TL_W; c.height = TL_H;
    c.getContext('2d').drawImage(src, 0, 0, TL_W, TL_H);
    TL.frames.push({ ch: S.chal ? 0 : S.chapter, day: S.day, img: c, url: c.toDataURL('image/jpeg', .7) });
    if (TL.frames.length > TL_MAX * 3) TL.frames.shift();
    tlStore();
  } catch (e) { /* no minimap yet */ }
}
const framesOf = ch => { tlSync(); return TL.frames.filter(f => f.ch === ch).slice(-TL_MAX); };
function replayButtonHTML(ch) { return framesOf(ch).length >= 2 ? `<button class="btn ghost" data-act="replay" data-ch="${ch}" style="margin-top:6px">▶ Replay chapter ${ch}</button>` : ''; }
let replayTimer = 0;
function openReplay(ch) {
  const fr = framesOf(ch); if (fr.length < 2) return;
  showModal('replay', `<div class="sheet panel welcome"><div class="kick">Timelapse · chapter ${ch}</div><h2>${CHAPTERS[ch - 1] ? CHAPTERS[ch - 1].name : ''}</h2><canvas id="tlcv" width="${TL_W * 2}" height="${TL_H * 2}" style="width:100%;border-radius:12px;image-rendering:auto"></canvas><div class="sub" id="tlday" style="text-align:center"></div><button class="btn" data-act="close" style="height:44px">Close</button></div>`);
  let k = 0; clearInterval(replayTimer);
  replayTimer = setInterval(() => {
    const c = document.getElementById('tlcv'); if (!c) { clearInterval(replayTimer); return; }
    const f = fr[k % fr.length]; c.getContext('2d').drawImage(f.img, 0, 0, c.width, c.height);
    document.getElementById('tlday').textContent = `Day ${f.day}`;
    k++; if (k >= fr.length + 6) k = 0; // hold the last frame a moment
  }, 220);
}

// ---------------- modal buttons ----------------
function extrasAct(a) {
  const act = a.dataset.act;
  if (act === 'chal') { const m = document.getElementById('modal'); m.dataset.kind = ''; closeModal(); setSpeed(1); startChallenge(a.dataset.id); return true; }
  if (act === 'replay') { openReplay(+a.dataset.ch); return true; }
  return false;
}
