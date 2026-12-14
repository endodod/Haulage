// Point 53: sound upgrade and music theme. Everything is synthesised with Web Audio, no files.
// Three buses (music, effects, ambience) -> master -> compressor -> speakers, with a shared reverb.
// Replaces the single-oscillator blips in ui.js: HOOK.sound(name) now lands here.
const AUDIO = (() => {
  const KEY = 'haulage.audio';
  const set = Object.assign({ music: .5, sfx: .8, amb: .5, mute: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { } };
  let A = null, master, bus = {}, verb, noiseBuf, started = false;

  // ---------- setup ----------
  function init() {
    if (A) return A;
    try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(A.destination);
    master = A.createGain(); master.connect(comp);
    // reverb: a decaying noise impulse
    verb = A.createConvolver(); const len = A.sampleRate * 2.2, ir = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir; const vg = A.createGain(); vg.gain.value = .35; verb.connect(vg); vg.connect(master);
    for (const b of ['music', 'sfx', 'amb']) { bus[b] = A.createGain(); bus[b].connect(master); }
    bus.duck = A.createGain(); bus.duck.connect(bus.music); // music goes through duck -> music bus
    noiseBuf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    apply();
    return A;
  }
  function apply() {
    if (!A) return;
    const t = A.currentTime, m = set.mute ? 0 : 1;
    master.gain.setTargetAtTime(m, t, .05);
    bus.music.gain.setTargetAtTime(set.music * .55, t, .1); bus.sfx.gain.setTargetAtTime(set.sfx, t, .05); bus.amb.gain.setTargetAtTime(set.amb * .6, t, .2);
  }
  // sound only after a user gesture (browser autoplay rule)
  function start() {
    if (!init()) return;
    if (A.state === 'suspended') A.resume();
    if (!started) { started = true; ambInit(); music.next = A.currentTime + .3; setInterval(tick, 200); }
  }
  addEventListener('pointerdown', start, { capture: true });
  addEventListener('keydown', start, { capture: true });
  document.addEventListener('visibilitychange', () => { if (!A) return; if (document.hidden) A.suspend(); else if (started) A.resume(); });

  // ---------- voices ----------
  const live = () => A && started && !set.mute && A.state === 'running';
  // one note: osc -> filter -> env -> bus (+ reverb send)
  function tone(f, d, o = {}) {
    if (!A) return;
    const t = (o.at || A.currentTime), osc = A.createOscillator(), g = A.createGain(), flt = A.createBiquadFilter();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + d);
    if (o.detune) osc.detune.value = o.detune;
    flt.type = 'lowpass'; flt.frequency.value = o.cut || 6000; flt.Q.value = o.q || .7;
    const v = o.vol || .1, at = o.att || .008;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at);
    if (o.sus) { g.gain.setValueAtTime(v, t + d - o.rel); g.gain.linearRampToValueAtTime(0, t + d); } else g.gain.exponentialRampToValueAtTime(.0001, t + d);
    osc.connect(flt); flt.connect(g); g.connect(o.bus || bus.sfx);
    if (o.wet) { const s = A.createGain(); s.gain.value = o.wet; g.connect(s); s.connect(verb); }
    osc.start(t); osc.stop(t + d + .05);
  }
  function noise(d, o = {}) {
    if (!A) return;
    const t = (o.at || A.currentTime), src = A.createBufferSource(), g = A.createGain(), flt = A.createBiquadFilter();
    src.buffer = noiseBuf; src.loop = true;
    flt.type = o.ft || 'bandpass'; flt.frequency.setValueAtTime(o.f || 1000, t); if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + d); flt.Q.value = o.q || 1;
    const v = o.vol || .1;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.att || .005)); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    src.connect(flt); flt.connect(g); g.connect(o.bus || bus.sfx);
    if (o.wet) { const s = A.createGain(); s.gain.value = o.wet; g.connect(s); s.connect(verb); }
    src.start(t, Math.random()); src.stop(t + d + .05);
  }
  const bell = (f, at, v = .07, wet = .4) => { tone(f, .9, { at, vol: v, wet }); tone(f * 2.76, .35, { at, vol: v * .25 }); tone(f * 5.4, .15, { at, vol: v * .1 }); };
  const now = () => A.currentTime;
  const arp = (fs, step, fn) => fs.forEach((f, k) => fn(f, now() + k * step));
  function duck(sec) { if (!A) return; const t = now(); bus.duck.gain.cancelScheduledValues(t); bus.duck.gain.setTargetAtTime(.25, t, .1); bus.duck.gain.setTargetAtTime(1, t + sec, .8); }

  // ---------- effects ----------
  let coinT = 0;
  const FX = {
    coin() { const n = performance.now(); if (n - coinT < 110) return; coinT = n; bell(1568, now(), .045, .2); bell(2093, now() + .06, .035, .2); },
    click() { tone(1800, .04, { type: 'triangle', vol: .025, cut: 3000 }); },
    place() { tone(110, .18, { type: 'sine', vol: .18, slide: 60 }); noise(.12, { f: 400, vol: .08, ft: 'lowpass' }); bell(784, now() + .05, .05); },
    build() { for (let k = 0; k < 3; k++) { noise(.07, { at: now() + k * .11, f: 2200, q: 4, vol: .08 }); tone(180, .08, { at: now() + k * .11, vol: .06, type: 'triangle' }); } },
    road() { noise(.14, { f: 900, f2: 500, q: .8, vol: .07 }); },
    remove() { tone(330, .25, { type: 'triangle', vol: .06, slide: 110, cut: 1800 }); noise(.25, { f: 600, f2: 200, vol: .06, ft: 'lowpass' }); },
    upgrade() { arp([523, 659, 784], .07, (f, at) => bell(f, at, .05, .3)); },
    level() { duck(2.5); arp([523, 659, 784, 1046, 1318], .09, (f, at) => bell(f, at, .055, .5)); tone(262, 1.4, { type: 'triangle', vol: .05, att: .05, cut: 1200, wet: .5 }); },
    goal() { duck(2); arp([659, 784, 988, 1318], .08, (f, at) => bell(f, at, .055, .45)); },
    research() { duck(2); arp([392, 494, 587, 784, 988], .06, (f, at) => tone(f, .5, { at, type: 'triangle', vol: .045, cut: 2600, wet: .6 })); bell(1568, now() + .35, .04, .7); },
    contract() { FX.coin(); arp([784, 1046], .1, (f, at) => bell(f, at + .08, .05, .35)); },
    lost() { arp([440, 415, 349], .18, (f, at) => tone(f, .45, { at, type: 'triangle', vol: .05, cut: 1400, wet: .3 })); },
    error() { tone(196, .12, { type: 'square', vol: .03, cut: 900 }); tone(185, .14, { type: 'square', vol: .025, cut: 900, at: now() + .09 }); },
    fail() { duck(3); arp([392, 330, 262, 196], .2, (f, at) => tone(f, .7, { at, type: 'triangle', vol: .06, cut: 1100, wet: .5 })); },
    event() { bell(880, now(), .05, .6); bell(1318, now() + .12, .04, .6); },
    hazard() { tone(70, 1.2, { type: 'sawtooth', vol: .06, cut: 300, att: .05, wet: .4 }); noise(1.2, { f: 200, ft: 'lowpass', vol: .12, att: .05, wet: .4 }); tone(466, .5, { at: now() + .1, type: 'triangle', vol: .035, cut: 1500 }); tone(440, .6, { at: now() + .35, type: 'triangle', vol: .035, cut: 1500 }); },
    train() { for (let k = 0; k < 4; k++) noise(.09, { at: now() + k * .16, f: 300, q: 1.5, vol: .1 - k * .02, ft: 'lowpass' }); tone(740, .55, { at: now() + .05, type: 'triangle', vol: .03, cut: 2200, att: .04 }); tone(932, .55, { at: now() + .05, type: 'triangle', vol: .025, cut: 2200, att: .04 }); },
    ship() { tone(98, 1.1, { type: 'sawtooth', vol: .05, cut: 420, att: .08, sus: 1, rel: .3, wet: .5 }); tone(147, 1.1, { type: 'sawtooth', vol: .03, cut: 420, att: .08, sus: 1, rel: .3, wet: .5 }); },
    plane() { noise(1.4, { f: 300, f2: 1400, q: .6, vol: .07, att: .4, wet: .3 }); },
    thunder() { noise(2.2, { f: 140, f2: 50, ft: 'lowpass', vol: .25, att: .02, wet: .6 }); noise(.25, { f: 2000, ft: 'highpass', vol: .06 }); },
  };
  const lastAt = {};
  function play(n) {
    if (!live()) return;
    // departures can come from dozens of lines at once: one of each kind per 1.5 s is plenty
    if (n === 'train' || n === 'ship' || n === 'plane') { const t = performance.now(); if (t - (lastAt[n] || 0) < 1500) return; lastAt[n] = t; }
    try { (FX[n] || FX.click)(); } catch (e) { }
  }

  // ---------- music: a slow generative theme ----------
  // I–vi–IV–V style progressions in a pentatonic-friendly key; mood follows season and time of day.
  const music = { next: 0, bar: 0, prog: 0, last: 0 };
  const PROGS = [[0, 5, 3, 4], [0, 3, 5, 4], [5, 3, 0, 4], [0, 4, 5, 3]];
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function mood() {
    const night = typeof nightAmt === 'function' && S ? nightAmt() : 0, se = typeof seasonIdx === 'function' && S ? seasonIdx() : 0;
    return { night, winter: se === 3, root: [60, 62, 57, 55][se] || 60, scale: se === 3 ? MIN : MAJ, bpm: 66 - night * 10 };
  }
  function scheduleBar(at) {
    const M = mood(), beat = 60 / M.bpm, barLen = beat * 4;
    if (music.bar % 8 === 0) music.prog = (Math.random() * PROGS.length) | 0;
    const deg = PROGS[music.prog][music.bar % 4], sc = M.scale, root = M.root - 12;
    const note = d => root + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
    const cut = 900 + (1 - M.night) * 900 - (M.winter ? 250 : 0);
    // pad: three-note chord, slow swell
    for (const d of [deg, deg + 2, deg + 4]) for (const det of [-6, 6]) tone(mtof(note(d) + 12), barLen + .6, { at, type: 'triangle', vol: .022, att: 1.1, sus: 1, rel: .8, cut, detune: det, bus: bus.duck, wet: .5 });
    // bass on beats 1 and 3
    tone(mtof(note(deg)), beat * 1.8, { at, type: 'sine', vol: .07, att: .03, cut: 400, bus: bus.duck });
    tone(mtof(note(deg)), beat * 1.6, { at: at + beat * 2, type: 'sine', vol: .05, att: .03, cut: 400, bus: bus.duck });
    // melody: a few plucked notes from the chord and its neighbours, sparser at night
    const dens = .55 - M.night * .3;
    let prev = music.last || deg + 7;
    for (let k = 0; k < 8; k++) {
      if (Math.random() > dens || (k % 2 && Math.random() < .5)) continue;
      const choices = [deg + 7, deg + 9, deg + 11, prev - 1, prev + 1, prev];
      let d = choices[(Math.random() * choices.length) | 0]; d = Math.max(deg + 5, Math.min(deg + 13, d)); prev = d;
      const f = mtof(note(d) + 12), t = at + k * beat / 2 + (Math.random() - .5) * .02;
      tone(f, beat * 1.4, { at: t, type: 'triangle', vol: .04, att: .006, cut: 2600, bus: bus.duck, wet: .45 });
      tone(f * 2, beat * .5, { at: t, type: 'sine', vol: .008, bus: bus.duck });
    }
    music.last = prev; music.bar++;
    return barLen;
  }
  // ---------- ambience: wind, waves, birds by day, crickets at night ----------
  const amb = {};
  function loopNoise(ft, f, q) {
    const src = A.createBufferSource(), flt = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; src.loop = true; flt.type = ft; flt.frequency.value = f; flt.Q.value = q; g.gain.value = 0;
    src.connect(flt); flt.connect(g); g.connect(bus.amb); src.start(); return { g, flt };
  }
  function ambInit() { amb.wind = loopNoise('bandpass', 500, .5); amb.waves = loopNoise('lowpass', 500, .3); amb.nextBird = 0; amb.nextCr = 0; }
  function waterNearCam() {
    if (typeof cam === 'undefined' || typeof W === 'undefined' || !W.ter) return 0;
    const cx = (cam.x / TS) | 0, cy = (cam.y / TS) | 0; let w = 0, n = 0;
    for (let dy = -12; dy <= 12; dy += 4) for (let dx = -16; dx <= 16; dx += 4) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= MW || y >= MH) continue; n++; if (W.ter[y * MW + x] === WATER) w++; }
    return n ? w / n : 0;
  }
  function ambTick() {
    const t = now(), M = mood(), wa = waterNearCam(), zoomed = typeof cam !== 'undefined' ? Math.min(1, cam.z / .6) : 1;
    const storm = typeof eventOn === 'function' && S && eventOn('storm');
    const windV = (M.winter ? .5 : .12) + (storm ? .5 : 0);
    amb.wind.g.gain.setTargetAtTime(windV * (.7 + .3 * Math.sin(t * .3)), t, .8);
    amb.wind.flt.frequency.setTargetAtTime(350 + 250 * Math.sin(t * .17), t, 1);
    amb.waves.g.gain.setTargetAtTime(wa * .45 * (.6 + .4 * Math.sin(t * .9)), t, .4);
    if (!M.winter && M.night < .3 && t > amb.nextBird && zoomed > .5) { amb.nextBird = t + 1.5 + Math.random() * 5; const f = 2400 + Math.random() * 1600; for (let k = 0; k < 2 + (Math.random() * 3 | 0); k++) tone(f * (1 + Math.random() * .1), .09, { at: t + k * .11, slide: f * 1.3, vol: .018 * zoomed, bus: bus.amb }); }
    if (!M.winter && M.night > .5 && t > amb.nextCr) { amb.nextCr = t + .8 + Math.random() * 1.6; for (let k = 0; k < 3; k++) tone(4200, .04, { at: t + k * .07, vol: .01, bus: bus.amb, type: 'triangle' }); }
    if (storm && Math.random() < .03) FX.thunder();
  }
  function tick() {
    if (!A || A.state !== 'running') return;
    try {
      while (music.next < now() + 1) music.next += scheduleBar(Math.max(music.next, now() + .05));
      ambTick();
    } catch (e) { }
  }

  // ---------- settings panel (in the menu) ----------
  function panelHTML() {
    const row = (k, label) => `<label class="snd"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round(set[k] * 100)}" data-snd="${k}"></label>`;
    return row('music', 'Music') + row('sfx', 'Effects') + row('amb', 'Ambience');
  }
  function hookMenu() {
    const btn = document.getElementById('mSound'); if (!btn) return;
    btn.textContent = 'Sound: ' + (set.mute ? 'off' : 'on');
    if (!document.getElementById('sndBox')) {
      const box = document.createElement('div'); box.id = 'sndBox'; box.innerHTML = panelHTML(); btn.after(box);
      box.addEventListener('input', e => { const k = e.target.dataset.snd; if (!k) return; set[k] = e.target.value / 100; apply(); save(); });
      box.addEventListener('change', () => play('click'));
    }
  }
  function toggle() { set.mute = !set.mute; if (typeof soundOn !== 'undefined') soundOn = !set.mute; apply(); save(); hookMenu(); if (!set.mute) start(); return !set.mute; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hookMenu); else hookMenu();
  if (typeof soundOn !== 'undefined') soundOn = !set.mute;

  HOOK.sound = play;
  return { play, toggle, set, apply, start, get ctx() { return A; }, FX, music };
})();
