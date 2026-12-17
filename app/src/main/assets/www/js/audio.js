'use strict';
/* Shpongleland – lyd. Alle effekter og all musikk lages i sanntid med WebAudio:
   en drone, myk perkusjon, rullende bass, pads og en generativ fløyte i frygisk-dominant (hijaz). */

const AU = { ctx: null, master: null, sfx: null, mus: null, revIn: null, dlyIn: null, noise: null, imp: null,
  musOn: false, next: 0, step: 0, drone: null, phraseUntil: -1, lastDeg: 4 };
const BPM = 92, SIX = 60 / BPM / 4;
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const deg2midi = (d, base = 62) => base + 12 * Math.floor(d / 7) + HIJAZ[((d % 7) + 7) % 7];

function auInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume().catch(noop); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  let c;
  try { c = new C(); } catch (e) { return; }
  AU.ctx = c;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.2;
  comp.connect(c.destination);
  AU.master = c.createGain(); AU.master.gain.value = 0.85; AU.master.connect(comp);
  AU.sfx = c.createGain(); AU.sfx.gain.value = 0.6; AU.sfx.connect(AU.master);
  AU.mus = c.createGain(); AU.mus.gain.value = 0; AU.mus.connect(AU.master);
  // romklang: generert impulsrespons
  const len = Math.floor(c.sampleRate * 3), ib = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ib.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const rev = c.createConvolver(); rev.buffer = ib;
  AU.revIn = c.createGain(); AU.revIn.connect(rev);
  const revOut = c.createGain(); revOut.gain.value = 0.55; rev.connect(revOut); revOut.connect(AU.master);
  // ekko: punktert åttendedel med mørk tilbakekobling
  const dly = c.createDelay(2); dly.delayTime.value = SIX * 3;
  const fb = c.createGain(); fb.gain.value = 0.45;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
  AU.dlyIn = c.createGain(); AU.dlyIn.connect(dly);
  dly.connect(lp); lp.connect(fb); fb.connect(dly);
  const dOut = c.createGain(); dOut.gain.value = 0.6; lp.connect(dOut); dOut.connect(AU.mus); dOut.connect(AU.revIn);
  // støy
  const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  AU.noise = nb;
  setInterval(musicTick, 50);
}

/* ---------- byggeklosser ---------- */
function vca(t, a, peak, dur, out) {
  const g = AU.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(out);
  return g;
}
function sends(node, rev, dly) {
  const c = AU.ctx;
  if (rev) { const s = c.createGain(); s.gain.value = rev; node.connect(s); s.connect(AU.revIn); }
  if (dly) { const s = c.createGain(); s.gain.value = dly; node.connect(s); s.connect(AU.dlyIn); }
}
function tone(type, f, t, dur, vol, o = {}) {
  const c = AU.ctx, osc = c.createOscillator();
  osc.type = type; osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.slide || dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = vca(t, o.a || 0.005, vol, dur, o.out || AU.sfx);
  sends(g, o.rev, o.dly);
  let src = osc;
  if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; f2.Q.value = o.q || 0.7; osc.connect(f2); src = f2; }
  src.connect(g);
  osc.start(t); osc.stop(t + dur + 0.05);
}
function hiss(t, dur, vol, type, freq, o = {}) {
  const c = AU.ctx, s = c.createBufferSource();
  s.buffer = AU.noise; s.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
  if (o.q) f.Q.value = o.q;
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = vca(t, o.a || 0.003, vol, dur, o.out || AU.sfx);
  sends(g, o.rev, o.dly);
  s.connect(f); f.connect(g);
  s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.05);
}
function flute(t, f, dur, vol, o = {}) {
  const c = AU.ctx, out = o.out || AU.sfx;
  const a = c.createOscillator(), b = c.createOscillator();
  a.type = 'sine'; b.type = 'triangle';
  const from = o.glide || f;
  a.frequency.setValueAtTime(from, t); b.frequency.setValueAtTime(from * 2, t);
  if (o.glide) { a.frequency.exponentialRampToValueAtTime(f, t + 0.09); b.frequency.exponentialRampToValueAtTime(f * 2, t + 0.09); }
  const vib = c.createOscillator(), vg = c.createGain();
  vib.frequency.value = 5 + Math.random() * 0.8;
  vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(0.45, dur * 0.7));
  vib.connect(vg); vg.connect(a.frequency);
  const bg = c.createGain(); bg.gain.value = 0.12;
  const g = c.createGain();
  const att = Math.min(0.07, dur * 0.3);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.setValueAtTime(vol, t + Math.max(att + 0.01, dur * 0.65));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  a.connect(g); b.connect(bg); bg.connect(g); g.connect(out);
  sends(g, o.rev === undefined ? 0.35 : o.rev, o.dly === undefined ? 0.4 : o.dly);
  hiss(t, Math.min(0.18, dur), vol * 0.22, 'bandpass', f * 1.5, { q: 1.5, out, a: 0.02 });
  for (const n of [a, b, vib]) { n.start(t); n.stop(t + dur + 0.05); }
}

/* ---------- lydeffekter ---------- */
const SFX = {
  hit: t => { hiss(t, 0.1, 0.45, 'lowpass', 2000); tone('sine', 170, t, 0.16, 0.55, { to: 55 }); },
  miss: t => hiss(t, 0.2, 0.16, 'bandpass', 700, { q: 1, to: 2600, a: 0.03 }),
  hurt: t => { tone('square', 230, t, 0.12, 0.13, { to: 120, lp: 1400 }); hiss(t, 0.08, 0.25, 'lowpass', 1100); },
  die: t => tone('triangle', 520, t, 0.55, 0.28, { to: 70, rev: 0.4 }),
  death: t => [0, 1, 2, 3].forEach(i => flute(t + i * 0.32, hz(deg2midi(4 - i * 2, 62)), 0.5, 0.16, { rev: 0.6 })),
  chop: t => { tone('triangle', 200, t, 0.09, 0.5, { to: 120 }); hiss(t, 0.05, 0.3, 'bandpass', 2300, { q: 2 }); },
  mine: t => { tone('sine', 1260, t, 0.3, 0.2, { rev: 0.25 }); tone('sine', 1890, t, 0.16, 0.09); hiss(t, 0.04, 0.3, 'highpass', 3200); },
  splash: t => hiss(t, 0.38, 0.28, 'lowpass', 3400, { to: 280, a: 0.01 }),
  strike: t => { hiss(t, 0.03, 0.32, 'highpass', 5200); hiss(t + 0.08, 0.03, 0.24, 'highpass', 6400); },
  fire: t => hiss(t, 0.7, 0.24, 'bandpass', 380, { q: 0.7, to: 1900, a: 0.14 }),
  sizzle: t => hiss(t, 0.45, 0.14, 'highpass', 4200, { a: 0.03 }),
  smelt: t => { hiss(t, 0.6, 0.28, 'lowpass', 320, { a: 0.1 }); tone('sine', 880, t + 0.35, 0.4, 0.1, { rev: 0.4 }); },
  anvil: t => { [1, 2.76, 5.4].forEach((m, i) => tone('sine', 620 * m, t, 0.55 - i * 0.13, 0.22 / (i + 1), { rev: 0.3 })); hiss(t, 0.03, 0.35, 'highpass', 2600); },
  pickup: t => { tone('sine', 660, t, 0.08, 0.18); tone('sine', 990, t + 0.06, 0.12, 0.18); },
  drop: t => { tone('sine', 520, t, 0.08, 0.16); tone('sine', 350, t + 0.06, 0.12, 0.16); },
  eat: t => { for (let i = 0; i < 3; i++) hiss(t + i * 0.11, 0.06, 0.26, 'bandpass', 1500 + i * 300, { q: 1.5 }); },
  bury: t => { tone('sine', hz(74), t, 0.9, 0.12, { rev: 0.6, a: 0.02 }); tone('sine', hz(81), t + 0.12, 0.9, 0.09, { rev: 0.6, a: 0.02 }); },
  equip: t => { hiss(t, 0.06, 0.28, 'bandpass', 3000, { q: 3 }); tone('triangle', 300, t, 0.08, 0.18); },
  coin: t => { tone('square', 1320, t, 0.07, 0.06, { lp: 4000 }); tone('square', 1760, t + 0.07, 0.18, 0.06, { lp: 4000 }); },
  click: t => tone('sine', 880, t, 0.04, 0.06),
  level: t => [0, 2, 4, 7, 9].forEach((d, i) => flute(t + i * 0.11, hz(deg2midi(d, 62)), i === 4 ? 0.9 : 0.2, 0.17, { rev: 0.4, dly: 0.3 })),
  quest: t => {
    [0, 4, 7, 11].forEach((d, i) => flute(t + i * 0.16, hz(deg2midi(d, 62)), i === 3 ? 1.3 : 0.24, 0.17, { rev: 0.5, dly: 0.35 }));
    [50, 57, 62].forEach(m => tone('sawtooth', hz(m), t + 0.48, 1.6, 0.035, { a: 0.3, lp: 1200, rev: 0.5 }));
  },
  flute: t => [4, 5, 4, 2].forEach((d, i) => flute(t + i * 0.14, hz(deg2midi(d, 74)), i === 3 ? 0.6 : 0.16, 0.13)),
  melody: t => { let tt = t; [0, 1, 4, 5, 4, 1, 0, -1, 0, 4, 7, 5, 4].forEach((d, i) => { const L = [0.3, 0.15, 0.3, 0.15, 0.45, 0.15, 0.3, 0.15, 0.6, 0.3, 0.3, 0.3, 1.0][i]; flute(tt, hz(deg2midi(d, 74)), L + 0.05, 0.15, { glide: i % 4 === 2 ? hz(deg2midi(d - 1, 74)) : 0 }); tt += L; }); },
};
function sfx(name) {
  if (!AU.ctx || !SFX[name] || (S && !S.sound)) return;
  if (AU.ctx.state !== 'running') return;
  try { SFX[name](AU.ctx.currentTime + 0.01); } catch (e) { /* lyd er valgfritt */ }
}

/* ---------- musikk ---------- */
function startDrone() {
  const c = AU.ctx, t = c.currentTime;
  const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.06, t + 4); out.connect(AU.mus);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 2; lp.connect(out);
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.045; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency);
  const oscs = [[hz(38), -7], [hz(38), 6], [hz(45), 3], [hz(50), -4]].map(([f, d]) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); return o; });
  sends(out, 0.4, 0);
  [lfo, ...oscs].forEach(o => o.start(t));
  AU.drone = { out, nodes: [lfo, ...oscs] };
}
function stopDrone() {
  const d = AU.drone; if (!d) return;
  const t = AU.ctx.currentTime;
  d.out.gain.cancelScheduledValues(t); d.out.gain.setValueAtTime(Math.max(0.0001, d.out.gain.value), t); d.out.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  d.nodes.forEach(n => n.stop(t + 1.6));
  AU.drone = null;
}
const musVol = () => 0.85 * (S && typeof S.volMus === 'number' ? S.volMus : 0.6);
const sfxVol = () => 1.0 * (S && typeof S.volSfx === 'number' ? S.volSfx : 0.6);
function applyVolumes() {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime;
  AU.sfx.gain.setTargetAtTime(sfxVol(), t, 0.05);
  if (AU.musOn) AU.mus.gain.setTargetAtTime(musVol(), t, 0.1);
}
/* ---------- områdestemninger ---------- */
// perc: trommer, root: transponering, flute: sannsynlighet for fløytefraser, arp: glassarpeggio, metal: metallisk perkusjon
const MOODS = {
  by: { perc: 1, root: 0, flute: 0.7, arp: 0 },
  skog: { perc: 0.5, root: 5, flute: 0.85, arp: 0.25 },
  vann: { perc: 0, root: -2, flute: 0.5, arp: 1 },
  fjell: { perc: 0.3, root: -5, flute: 0.45, arp: 0.4 },
  grav: { perc: 0, root: -7, flute: 0.3, arp: 0.6, eerie: 1 },
  gruve: { perc: 1, root: 3, flute: 0.4, arp: 0, metal: 1 },
};
const REGION = {
  'Shpongleby': 'by', 'Dorset-gården': 'by', 'Sporeskogen': 'skog', 'Botaniske dimensjoner': 'skog', 'Fraktalskogen': 'skog',
  'Havet av salig bevissthet': 'vann', 'Shpongle-sjøen': 'vann', 'Fløytefruktelva': 'vann', 'Stjernefjellet': 'fjell',
  'Sannhetens guddommelige topp': 'fjell', 'Dampryktenes gravlund': 'grav', 'Myra bak lukkede øyelokk': 'grav', 'Molekylgruvene': 'gruve',
};
AU.mood = MOODS.by; AU.region = 'by';
function setRegion(place) {
  const r = REGION[place] || 'by';
  if (r === AU.region) return;
  AU.region = r; AU.mood = MOODS[r];
}
// omgivelseslyder: små hendelser med jevne mellomrom
let ambNext = 0;
function ambTick(night) {
  const c = AU.ctx;
  if (!c || c.state !== 'running' || (S && !S.sound) || !S) return;
  const t = c.currentTime;
  if (t < ambNext) return;
  ambNext = t + 2.5 + Math.random() * 5;
  const r = AU.region, o = { out: AU.sfx };
  try {
    if (r === 'vann') { hiss(t, 2.6, 0.05, 'lowpass', 500 + Math.random() * 300, { a: 1.1, out: AU.sfx, rev: 0.3 }); }
    else if (r === 'fjell') { hiss(t, 3.2, 0.04, 'bandpass', 700 + Math.random() * 500, { a: 1.4, q: 2, out: AU.sfx, rev: 0.4 }); }
    else if (r === 'grav') { tone('sine', hz(50 + Math.floor(Math.random() * 6)), t, 2.4, 0.03, { a: 1, to: hz(47), out: AU.sfx, rev: 0.6, dly: 0.4 }); }
    else if (r === 'gruve') { const f = 1800 + Math.random() * 1600; tone('triangle', f, t, 0.08, 0.04, { out: AU.sfx, rev: 0.5, dly: 0.5 }); }
    else if (night) { for (let i = 0; i < 3; i++) tone('sine', 4200 + Math.random() * 300, t + i * 0.09, 0.04, 0.012, o); }
    else { const f = 2400 + Math.random() * 1400; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone('sine', f * (1 + i * 0.06), t + i * 0.11, 0.07, 0.022, { to: f * 1.3, out: AU.sfx, rev: 0.2 }); }
  } catch (e) { /* lyd er valgfritt */ }
}
function setMusic(on) {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime;
  AU.mus.gain.cancelScheduledValues(t);
  AU.mus.gain.setValueAtTime(AU.mus.gain.value, t);
  AU.mus.gain.linearRampToValueAtTime(on ? musVol() : 0, t + (on ? 2 : 0.6));
  if (on && !AU.musOn) { AU.musOn = true; AU.next = t + 0.1; AU.step = 0; startDrone(); }
  else if (!on && AU.musOn) { AU.musOn = false; stopDrone(); }
}
const BASS = [[0, 0], [3, 0], [6, 7], [10, 0], [12, 1], [14, 0]];
const CHORDS = [[0, 4, 7], [1, 5, 8], [0, 4, 7], [-2, 1, 5]];
function musicTick() {
  const c = AU.ctx;
  if (!c || !AU.musOn || c.state !== 'running') return;
  if (AU.next < c.currentTime - 0.3) AU.next = c.currentTime + 0.05;
  while (AU.next < c.currentTime + 0.3) { schedStep(AU.step, AU.next); AU.next += SIX; AU.step++; }
}
function schedStep(step, t) {
  const s = step % 16, bar = Math.floor(step / 16), sec = bar % 32;
  const M = AU.mood, groove = M.perc > 0 && sec >= 8 && sec < 24, breakdown = sec >= 24 || (M.arp >= 1 && sec >= 8);
  const R0 = M.root;
  const sw = s % 2 ? SIX * 0.16 : 0; // svikt
  const tt = t + sw, o = { out: AU.mus };
  // perkusjon
  if (groove) {
    if (M.perc >= 1 && (s === 0 || (s === 10 && bar % 2))) tone('sine', 120, t, 0.32, 0.55, { to: 42, slide: 0.12, out: AU.mus });
    if (M.metal && s % 4 === 3 && Math.random() < 0.5) tone('triangle', 2200 + Math.random() * 900, tt, 0.06, 0.03, { out: AU.mus, rev: 0.4 });
    if (s % 4 === 2) hiss(tt, 0.05, 0.07, 'highpass', 7600, o);
    else if (s % 2 && Math.random() < 0.35) hiss(tt, 0.03, 0.03, 'highpass', 9000, o);
    if (s === 8) { hiss(t, 0.16, 0.12, 'bandpass', 1800, { q: 0.8, out: AU.mus, rev: 0.25 }); }
    if ((s === 7 || s === 13 || s === 15) && Math.random() < 0.6) { tone('sine', 410, tt, 0.12, 0.13, { to: 300, out: AU.mus }); hiss(tt, 0.03, 0.06, 'bandpass', 2600, { q: 3, out: AU.mus }); }
    // bass
    if (M.perc >= 0.5) for (const [st, d] of BASS) if (st === s) tone('sawtooth', hz(deg2midi(d, 38 + R0)), t, SIX * 1.6, 0.13, { lp: 380, q: 4, out: AU.mus });
  } else if (!breakdown && s % 8 === 4 && Math.random() < 0.5) hiss(tt, 0.06, 0.04, 'highpass', 8000, { out: AU.mus, dly: 0.5 });
  // pads hver fjerde takt
  if (s === 0 && bar % 4 === 0) {
    const ch = CHORDS[(bar / 4) % 4];
    ch.forEach((d, i) => tone('sawtooth', hz(deg2midi(d, 50 + R0)), t, SIX * 64, 0.022, { a: 1.8, lp: (M.eerie ? 600 : 900) + i * 150, out: AU.mus, rev: 0.5, detune: (i - 1) * (M.eerie ? 22 : 6) }));
  }
  // glassarpeggio i breakdown
  if ((breakdown || (M.arp && Math.random() < M.arp * 0.3)) && s % 2 === 0) {
    const ch = CHORDS[Math.floor(bar / 4) % 4], d = ch[(s / 2) % 3] + 7 * ((s >> 3) & 1);
    tone('sine', hz(deg2midi(d, 74 + R0)), t, 0.25, 0.035, { out: AU.mus, dly: 0.6, rev: 0.3 });
  }
  // fløyte: fraser på to takter
  if (s === 0 && bar % 2 === 0 && Math.random() < (groove ? M.flute : M.flute * 0.8)) phrase(t, sec < 8 ? 0.6 : 1, R0);
}
function phrase(t, density, R0 = 0) {
  const lens = [2, 2, 3, 4, 4, 6, 8];
  let pos = Math.random() < 0.4 ? 2 : 0, d = AU.lastDeg, prevF = 0;
  while (pos < 26) {
    if (Math.random() > density && pos) { pos += 2; continue; }
    const L = lens[Math.floor(Math.random() * lens.length)];
    d += [-2, -1, -1, 1, 1, 2, 0, 3, -3][Math.floor(Math.random() * 9)];
    d = Math.max(-1, Math.min(11, d));
    const f = hz(deg2midi(d, 62 + R0));
    if (Math.random() < 0.25) flute(t + pos * SIX, hz(deg2midi(d + 1, 62 + R0)), SIX * 0.6, 0.06, { out: AU.mus });
    flute(t + pos * SIX + (Math.random() < 0.25 ? SIX * 0.5 : 0), f, SIX * L * 0.95, 0.075, { out: AU.mus, glide: prevF && Math.random() < 0.3 ? prevF : 0 });
    prevF = f; pos += L;
  }
  const end = [0, 2, 4, 7][Math.floor(Math.random() * 4)];
  flute(t + pos * SIX, hz(deg2midi(end, 62 + R0)), SIX * 6, 0.07, { out: AU.mus, glide: prevF });
  AU.lastDeg = end;
}
function audioPause() { if (AU.ctx && AU.ctx.state === 'running') AU.ctx.suspend().catch(noop); }
function audioResume() { if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume().catch(noop); }
