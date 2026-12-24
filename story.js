'use strict';
// ======================= 139. story and the tutorial narrator =======================
// Old Bess (Bess Hartley), the last carter of the old Carters' Guild, hands the player her haulage yard
// and narrates the game: every tip card (tips.js asks narrTip), a prologue on the welcome screen,
// a Guild Book page at each chapter start and a note on the chapter just finished (ui.js), the
// epilogue on the victory screen and a line when the company folds. The pages reached so far are
// in the wiki (Story group). Menu → Settings → "Narrator: on/off" (localStorage lh_narr, not the save).
// Nothing here is saved: what Bess has said follows from S.chapter / S.won.

const NARR = { name: 'Bess Hartley', short: 'Old Bess', dog: 'Pip' };
const NARR_KEY = 'lh_narr';
const narrOn = () => { try { return localStorage.getItem(NARR_KEY) !== 'off'; } catch (e) { return true; } };
function narrSet(on) { try { localStorage.setItem(NARR_KEY, on ? 'on' : 'off'); } catch (e) { /* private mode */ } narrMenuLabel(); const c = $('tipcard'); if (c) c._h = ''; }

// a small drawn portrait: grey bun, round spectacles, green scarf
function narrFace(px) {
  px = px || 32;
  return `<svg class="nface" width="${px}" height="${px}" viewBox="0 0 40 40" aria-hidden="true">`
    + '<circle cx="20" cy="20" r="20" fill="#f3e2c0"/>'
    + '<path d="M6 40c1-8 7-12 14-12s13 4 14 12z" fill="#5f8f5a"/><path d="M14 29l6 5 6-5" fill="none" stroke="#4a7446" stroke-width="1.6" stroke-linecap="round"/>'
    + '<circle cx="20" cy="7.5" r="4.6" fill="#c9c3bb"/>'
    + '<ellipse cx="20" cy="18" rx="9.4" ry="10" fill="#c9c3bb"/>'
    + '<ellipse cx="20" cy="20" rx="7.6" ry="8.4" fill="#f1c9a5"/>'
    + '<path d="M12.4 17c2-5 13-5 15.2 0-3-2.4-12-2.4-15.2 0z" fill="#b8b1a8"/>'
    + '<circle cx="16.7" cy="19.6" r="2.4" fill="#fff" fill-opacity=".35" stroke="#6b5440" stroke-width="1"/><circle cx="23.3" cy="19.6" r="2.4" fill="#fff" fill-opacity=".35" stroke="#6b5440" stroke-width="1"/><path d="M19.1 19.4h1.8" stroke="#6b5440" stroke-width="1"/>'
    + '<circle cx="16.7" cy="19.8" r=".9" fill="#3d2f24"/><circle cx="23.3" cy="19.8" r=".9" fill="#3d2f24"/>'
    + '<circle cx="14.6" cy="23.4" r="1.5" fill="#e9a58e" fill-opacity=".7"/><circle cx="25.4" cy="23.4" r="1.5" fill="#e9a58e" fill-opacity=".7"/>'
    + '<path d="M17.4 24.6q2.6 2.2 5.2 0" fill="none" stroke="#8a4a36" stroke-width="1.1" stroke-linecap="round"/>'
    + '</svg>';
}

// ---- the story
const STORY_PRO = 'So you’re the one taking over my yard. Good: my knees have had enough of cart seats. Forty winters ago the Carters’ Guild kept every town in the realm in bread and bricks, all the way to Kingsport. Then the great flood took the King’s Road, the guild broke up, and the towns forgot each other. I kept the old Guild Book, one page for every region we served. Let’s fill it in again, you and me. Pip comes too. He doesn’t eat much.';
const STORY_FREE = 'No book to follow this time, just the whole realm and every road you can dream up. I’ll sit on the porch and shout advice. Pip will bark it.';
// a Guild Book page when each chapter opens
const STORY_OPEN = {
  1: 'Page one: the Valley. This is where I started, with one cart and a stubborn mule. Millbrook’s ovens have been cold for years. Start small: one farm, one bakery, one depot. Roads first, worries later.',
  2: 'Page two: Eastmoor. We used to haul over the ridge on the old pass, three days each way, and lose a wheel every trip. You have rails now. Rails don’t lose wheels. Well, not often.',
  3: 'Page three: the Lakelands. I courted a bargeman in Fernwick once. He taught me that water is the laziest road there is: slow, but it never needs mending.',
  4: 'Page four: the Harbour Coast. Captain Salt’s grandfather ran the old strait ferry and swore at gulls in four languages. Salt tells me he has kept up the family tradition.',
  5: 'Page five: the Frost Uplands. The guild lost more carts on those cliffs than anywhere else. We hauled coal up by rope and prayer. Cable cars sound much better. Wrap up warm.',
  6: 'Page six: the Quarry Hills. Stonebridge built half the bridges in the realm, the ones the flood took too. Get them bricks and iron and they’ll build it all again.',
  7: 'Page seven: Bramble Heath. The prettiest roads in the realm, and the loneliest. Bandits like lonely roads. Keep your trucks where people can see them.',
  8: 'Page eight: the Silver Peaks. The guild never reached Silverdale, not once: the gorge beat every cart we sent. This page has been blank for forty years. Let’s be the first to write on it.',
  9: 'Page nine: the Archipelago. Lucia Vine’s wine used to reach the capital by fishing boat, a few bottles at a time, and the old king drank most of them. Let’s get it to everyone else.',
  10: 'The last page: the Crown Coast. The guild’s charter came from the crown, and it says the realm is whole when a cart can go from Millbrook to Kingsport. Nobody has managed it in forty years. Let’s finish the book.',
};
// a note on the chapter just finished, shown with the next chapter's page
const STORY_CLOSE = {
  1: 'Bread in Millbrook again. I walked past the bakery this morning just to smell it. Not bad for a first page.',
  2: 'Eastmoor tools are turning up all over the valley. Agnes wrote to say the ridge feels smaller now. It does.',
  3: 'Barges on the lakes again. I had a cup of cider in Fernwick and only mentioned the bargeman twice.',
  4: 'Ferries across the strait and not one gull hit. Salt is pleased, in his way. He only swore once.',
  5: 'Frostholm got through on your coal. Ingrid knitted me a scarf. It itches and I love it.',
  6: 'Stonebridge is building again. Bertram says his masons hum while they work now. Terrible singers, every one of them.',
  7: 'Honeyford’s fair went ahead. Pip ate a whole honey cake and isn’t a bit sorry.',
  8: 'Silverdale. I wrote it in the Guild Book with my best pen, the first new page in forty years.',
  9: 'Vinerest wine on every table. I’ve kept one bottle back for the end. You’ll see why.',
};
const STORY_END = 'That’s every page. A truck can go from Millbrook to Kingsport and back, and the towns know each other’s names again. The Steward handed me the old guild charter today, and I’m handing it to you: it’s your company now, properly. Open that bottle. Pip, sit.';
const STORY_OVER = 'Every carter tips a cart now and then. I tipped three, one of them into a duck pond. Dust yourself off and go again.';

// ---- what Bess says before each tip (tips.js): ids as in CH_TIPS ('ch<n>.<i>') and FIRST_TIPS ('f.<id>')
const TIP_VOICE = {
  'ch1.0': 'Everything starts with the land.',
  'ch1.1': 'Trucks are cleverer than mules. Not by much, but enough.',
  'ch1.2': 'Towns are like people: they like a bit of everything.',
  'ch1.3': 'In this trade your name is worth more than your trucks.',
  'ch1.4': 'I’ve pinned the jobs to the top of the board.',
  'ch1.5': 'My cart had one speed: mule. You can do better.',
  'ch1.6': 'Mind the pennies. I learned that the hard way.',
  'ch1.7': 'I’ve seen forty winters, and every one came early.',
  'ch2.0': 'Look at that ridge. My mule refused it twice.',
  'ch2.1': 'I always wanted to drive a train. Too late for me, not for you.',
  'ch2.2': 'A truck can’t jump a mountain. I asked.',
  'ch2.3': 'Every region is proud of something. Let them show it off.',
  'ch3.0': 'Water is the laziest road there is.',
  'ch3.1': 'Town folk don’t like trucks rattling past their windows.',
  'ch3.2': 'Roads get tired too.',
  'ch3.3': 'Don’t forget old friends while you make new ones.',
  'ch3.4': 'Crossroads are where the gossip and the jams happen.',
  'ch4.0': 'Time to get your feet wet.',
  'ch4.1': 'Every year brings its own trouble. At least you get to choose.',
  'ch4.2': 'A full barn sleeps easy.',
  'ch4.3': 'Old wooden bridges creak for a reason.',
  'ch4.4': 'Nobody wants last week’s fish. Not even Pip.',
  'ch5.0': 'We did it with ropes and buckets. You get gondolas.',
  'ch5.1': 'Trains are hungry beasts.',
  'ch5.2': 'Up here winter isn’t a season, it’s a guest who won’t leave.',
  'ch5.3': 'Why stop at two stops?',
  'ch5.4': 'The weather never read the timetable.',
  'ch6.0': 'Big roads for a big company.',
  'ch6.1': 'Goods with no trucks at all? The guild would have rioted.',
  'ch6.2': 'The hills shrug now and then.',
  'ch7.0': 'Not everyone on the heath is picking flowers.',
  'ch7.1': 'A cold box on wheels. Clever.',
  'ch7.2': 'Dry heath burns quickly.',
  'ch8.0': 'Ships in the sky. I’ll believe it when I ride one.',
  'ch8.1': 'Folk are moving out to the empty places again. That’s your doing.',
  'ch8.2': 'The peaks drop their snow on whoever is below.',
  'ch9.0': 'Fast, loud and dear, like my brother.',
  'ch9.1': 'Kingsport wants to show off. Let’s help.',
  'ch9.2': 'Never trust one bridge. Or one boat.',
  'ch10.0': 'Milk through pipes! What a time to be alive.',
  'ch10.1': 'Big towns make a big mess.',
  'ch10.2': 'The last page of the Guild Book.',
  'f.offer': 'A town wants a favour.',
  'f.spoil': 'Something smells off.',
  'f.breakdown': 'Old trucks grumble, like old carters.',
  'f.debt': 'I’ve owed money. I don’t recommend it.',
  'f.broke': 'The cash box is empty.',
  'f.rival': 'Competition! It keeps you sharp.',
  'f.hazard': 'Trouble is blowing in.',
  'f.relief': 'Folk need help. That comes first.',
  'f.winter': 'Smell that? Snow’s coming.',
  'f.fashion': 'Town folk and their fads.',
  'f.sat': 'Even bread gets boring.',
  'f.lvl3': 'That building has grown up.',
  'f.heavy': 'Did you hear that bridge groan?',
  'f.wear': 'Potholes already?',
  'f.bandits': 'Bandits! Is the driver all right?',
  'f.fuel': 'The trains want feeding now.',
  'f.neglect': 'One of your old towns is going hungry.',
  'f.fleet': 'That’s a proper fleet now.',
  'f.hub': 'Here’s an old guild trick.',
  'f.belt': 'The belts are in.',
  'f.multi': 'Lines can go further now.',
  'f.lighthouse': 'A light on the shore saves a lot of worry.',
  'f.spec': 'You’ve got something special there.',
  'f.exh': 'The Exhibition is open!',
  'f.sick': 'A town has come down with something.',
  'f.village': 'A new village! Folk are coming back.',
  'f.townsite': 'Only your first town is standing for now.',
  'f.night': 'Night falls.',
};

// tips.js: who speaks a tip card, or null for the plain 💡 card
function narrTip(q) {
  if (!narrOn() || !q) return null;
  return { face: narrFace(32), who: NARR.short, line: TIP_VOICE[q.id] || '' };
}

// ---- boxes for the welcome, chapter, victory and game-over screens (ui.js)
function narrBox(text, sign) {
  if (!narrOn() || !text || !text.length) return '';
  const paras = [].concat(text).filter(Boolean).map(t => `<div class="nq">“${t}”</div>`).join('');
  return `<div class="narr">${narrFace(44)}<div class="nb">${paras}<div class="ns">${sign || NARR.short}</div></div></div>`;
}
const storyWelcomeHTML = () => narrBox(STORY_PRO, `${NARR.short}, who ran this yard before you`);
// chapter n opens: a note on chapter n - 1, then page n
function storyChapterHTML(n) {
  if (!narrOn()) return '';
  const close = STORY_CLOSE[n - 1], open = STORY_OPEN[n];
  return narrBox([close, open], `${NARR.short} · the Guild Book, page ${n}`);
}
const storyEndHTML = free => narrBox(free ? 'Every town grown and every landmark standing. Even the guild never dreamed that big. Pip, fetch the good teacups.' : STORY_END, `${NARR.short} · the last page`);
const storyOverHTML = () => narrBox(STORY_OVER);

// ---- Menu → Settings: Narrator on/off
function narrMenuLabel() { const b = $('mNarr'); if (b) b.textContent = `Narrator: ${narrOn() ? 'on' : 'off'}`; }
function initStory() {
  const end = $('mSetEnd');
  if (end && !$('mNarr')) {
    const b = document.createElement('button'); b.id = 'mNarr';
    end.before(b); narrMenuLabel();
    b.addEventListener('click', () => { narrSet(!narrOn()); if (HOOK.toast) HOOK.toast(narrOn() ? `${NARR.short} is back on the porch.` : 'Narrator off: tips show without Old Bess.'); });
  }
}

// ---- wiki: the story so far
if (typeof WCATS !== 'undefined' && !WCATS.includes('Story')) WCATS.splice(WCATS.indexOf('Chapters') + 1 || WCATS.length, 0, 'Story');
if (typeof wadd === 'function') {
  wadd('story', 'The Guild Book', 'Story', () => {
    const G = typeof S !== 'undefined' && S, free = G && isFree(), won = G && G.won, cur = !G ? 1 : free ? 99 : won ? 99 : G.chapter;
    const pages = CHAPTERS.map((C, i) => {
      const n = i + 1;
      if (n > cur) return `<h4>Page ${n}</h4><p class="wsee">Not written yet: it opens with ${wl('ch.' + n, 'chapter ' + n)}.</p>`;
      const after = STORY_CLOSE[n] && (n < cur || won) ? `<p>“${STORY_CLOSE[n]}”</p>` : '';
      return `<h4>Page ${n} · ${wreg(C.reg)}</h4><p>“${STORY_OPEN[n]}”</p>${after}`;
    }).join('');
    return `<div class="narr">${narrFace(44)}<div class="nb"><div class="nq">“${STORY_PRO}”</div><div class="ns">${NARR.short}</div></div></div>`
      + wP(`${NARR.name}, called ${NARR.short}, was the last carter of the Carters’ Guild, which once kept every town in the realm supplied along the King’s Road. Forty winters ago a great flood washed the road away, the guild broke up and the towns lost touch. Bess kept the guild’s book, with one page for each region, and has handed her yard to you. She and her dog ${NARR.dog} narrate the tips; the narrator can be turned off in Menu → Settings.`)
      + pages + (won ? `<h4>The last page</h4><p>“${STORY_END}”</p>` : '') + wsee('chapters', 'start');
  }, 'story lore narrator bess guild book pip carter');
}
