/* Dark Koosons: a hard, dark-fantasy pixel game.
   Walk the world from above; every fight is a side-on gauntlet.
   One file, no libraries. Saves in the browser with localStorage. */
'use strict';
(() => {
const W = 480, H = 270, GY = 226;            // screen size and the ground line in fights
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ---------- small helpers ----------
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const pick = a => a[(Math.random() * a.length) | 0];
const overlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
function hash(x, y) { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function R(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

// ---------- input: keyboard, mouse, controller, touch ----------
const ACTS = ['left', 'right', 'up', 'down', 'jump', 'attack', 'dodge', 'ab1', 'ab2', 'confirm', 'back', 'pause'];
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyJ: 'attack', KeyK: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge', KeyQ: 'ab1', KeyE: 'ab2', KeyU: 'ab1', KeyI: 'ab2',
  Enter: 'confirm', Escape: 'pause', KeyP: 'pause', Backspace: 'back'
};
const kb = {}, mouse = {}, pad = {}, touch = {}, tap = {}, held = {}, hit = {}, prev = {};
addEventListener('keydown', e => {
  const a = KEYMAP[e.code];
  if (e.code === 'KeyM') toggleMute();
  if (a) { if (!e.repeat) { kb[a] = true; tap[a] = true; } e.preventDefault(); }
  audio();
});
addEventListener('keyup', e => { const a = KEYMAP[e.code]; if (a) kb[a] = false; });
addEventListener('blur', () => { for (const a of ACTS) kb[a] = mouse[a] = touch[a] = false; });
cv.addEventListener('mousedown', e => { const a = e.button === 0 ? 'attack' : e.button === 2 ? 'dodge' : null; if (a) { mouse[a] = true; tap[a] = true; } audio(); e.preventDefault(); });
addEventListener('mouseup', e => { const a = e.button === 0 ? 'attack' : e.button === 2 ? 'dodge' : null; if (a) mouse[a] = false; });
addEventListener('contextmenu', e => e.preventDefault());
function pollPad() {
  for (const a of ACTS) pad[a] = false;
  let gps = []; try { gps = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) {}
  for (const g of gps) {
    if (!g || !g.connected) continue;
    const b = i => !!(g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5));
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
    if (b(14) || ax < -0.4) pad.left = true; if (b(15) || ax > 0.4) pad.right = true;
    if (b(12) || ay < -0.55) pad.up = true; if (b(13) || ay > 0.55) pad.down = true;
    if (b(0)) pad.jump = pad.confirm = true;
    if (b(1) || b(7)) pad.dodge = true; if (b(1)) pad.back = true;
    if (b(2) || b(6)) pad.attack = true;
    if (b(3) || b(4)) pad.ab1 = true; if (b(5)) pad.ab2 = true;
    if (b(9)) pad.pause = true;
  }
}
function pollInput() {
  pollPad();
  for (const a of ACTS) {
    const now = !!(kb[a] || mouse[a] || pad[a] || touch[a]);
    hit[a] = !!tap[a] || (now && !prev[a]);
    held[a] = now; prev[a] = now; tap[a] = false;
  }
}
// on-screen buttons
addEventListener('touchstart', () => { if (!document.body.classList.contains('touch')) { document.body.classList.add('touch'); fit(); } audio(); }, { passive: true });
document.querySelectorAll('.tb').forEach(b => {
  const a = b.dataset.act;
  const on = e => { touch[a] = true; tap[a] = true; if (a === 'jump') tap.confirm = true; b.classList.add('on'); e.preventDefault(); };
  const off = e => { touch[a] = false; b.classList.remove('on'); e.preventDefault(); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
});

// ---------- sound: all made with the Web Audio API ----------
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function tone(f, d, type, v, f2, delay) {
  const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d);
  g.gain.setValueAtTime(v || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
}
let noiseBuf = null;
function noise(d, v, fq, delay) {
  if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const t = AC.currentTime + (delay || 0), s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = fq || 1200;
  g.gain.setValueAtTime(v || 0.1, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t, Math.random() * 0.5, d + 0.02);
}
const SFX = {
  slash() { noise(0.09, 0.11, 3200); tone(520, 0.07, 'triangle', 0.03, 180); },
  swing() { noise(0.12, 0.08, 1400); },
  hit() { noise(0.08, 0.2, 800); tone(150, 0.1, 'square', 0.07, 55); },
  tink() { tone(1300, 0.06, 'square', 0.04, 900); },
  hurt() { noise(0.2, 0.22, 500); tone(110, 0.25, 'sawtooth', 0.09, 40); },
  roll() { noise(0.16, 0.07, 900); },
  jump() { tone(180, 0.08, 'triangle', 0.04, 320); },
  gem() { tone(620, 0.08, 'sine', 0.07, 930); tone(930, 0.12, 'sine', 0.05, 1240, 0.06); },
  perfect() { tone(880, 0.1, 'triangle', 0.08, 1760); noise(0.12, 0.05, 5000); },
  kill() { noise(0.25, 0.16, 400); tone(90, 0.3, 'sawtooth', 0.07, 30); },
  ability() { tone(200, 0.25, 'sawtooth', 0.06, 620); noise(0.2, 0.08, 2200); },
  slam() { noise(0.35, 0.25, 260); tone(70, 0.4, 'square', 0.1, 28); },
  roar() { tone(95, 0.9, 'sawtooth', 0.12, 48); noise(0.9, 0.14, 380); },
  death() { tone(220, 1.3, 'sawtooth', 0.1, 32); noise(0.8, 0.12, 300); },
  victory() { [196, 247, 294, 392].forEach((f, i) => tone(f, 1.4, 'triangle', 0.06, f, i * 0.16)); },
  koo() { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.7, 'sine', 0.07, f, i * 0.11)); },
  rest() { tone(147, 0.9, 'triangle', 0.07, 147); tone(220, 0.9, 'triangle', 0.05, 220, 0.12); noise(0.6, 0.04, 700); },
  ok() { tone(440, 0.06, 'square', 0.04, 560); },
  blip() { tone(330, 0.04, 'square', 0.03); },
  back() { tone(300, 0.06, 'square', 0.03, 200); },
  deny() { tone(120, 0.12, 'square', 0.05, 90); },
  ember() { tone(500, 0.2, 'sine', 0.06, 1000); },
  chest() { tone(260, 0.12, 'square', 0.05, 390); tone(520, 0.2, 'triangle', 0.05, 520, 0.1); },
  enc() { tone(140, 0.3, 'sawtooth', 0.08, 70); noise(0.3, 0.1, 600); }
};
function sfx(n) { if (S && S.mute) return; if (!audio()) return; try { SFX[n](); } catch (e) {} }
function toggleMute() { if (!S) return; S.mute = !S.mute; toast(S.mute ? 'Sound off' : 'Sound on'); }

// ---------- game data ----------
const ARMORS = {
  knight: { name: "Knight's Mail", desc: 'Balanced. Blocks 20% of damage. Normal roll.', def: 0.2, ifr: 0.26, rollCost: 24, spd: 1, dmg: 1, gem: 1 },
  wraith: { name: 'Wraithcloth', desc: 'Light. Blocks nothing, but your roll keeps you safe for longer and you run faster.', def: 0, ifr: 0.36, rollCost: 17, spd: 1.15, dmg: 1, gem: 1 },
  iron: { name: 'Ironbound Plate', desc: 'Heavy. Blocks 42% of damage. Slow feet and a short, costly roll.', def: 0.42, ifr: 0.15, rollCost: 33, spd: 0.88, dmg: 1, gem: 1 },
  rags: { name: "Penitent's Rags", desc: 'Deal 30% more damage but take 30% more. Life gems heal more.', def: -0.3, ifr: 0.28, rollCost: 20, spd: 1.05, dmg: 1.3, gem: 1.3 }
};
const ABIL = {
  wave: { name: 'Dark Wave', cost: 35, desc: 'Throw a blade of shadow forward.', mname: 'Rending Wave', mdesc: 'Dark Wave grows bigger and stronger, and cuts through every foe in its path.' },
  step: { name: 'Shade Step', cost: 30, desc: 'Blink forward unharmed, cutting whoever you pass through.', mname: "Reaper's Step", mdesc: 'Shade Step cuts far deeper and tears life gems out of foes.' },
  slam: { name: 'Grave Slam', cost: 45, desc: 'Smash the ground (plunge if you are in the air). Hits everything around you.', mname: 'Grave Quake', mdesc: 'Grave Slam also sends shockwaves running along the ground both ways.' },
  ward: { name: 'Iron Ward', cost: 25, desc: 'Brace for a moment. If you are struck, take nothing and strike back hard.', mname: 'Thorn Ward', mdesc: 'Iron Ward lasts longer, and a successful ward heals you.' }
};
const AFF = {
  fire: { name: 'Ember Edge', desc: 'Your sword sets foes burning for extra damage over time.' },
  frost: { name: 'Rime Edge', desc: 'Your sword chills foes: they slow down and take more damage.' },
  bleed: { name: 'Thorn Edge', desc: 'Every 5th hit on a foe bursts for a chunk of its life.' }
};
const BUFFS = {
  hunger: { name: 'Gem Hunger', desc: 'Life gems heal 60% more.' },
  wind: { name: 'Second Wind', desc: 'Once per fight, a killing blow leaves you standing on 1 life.' },
  fury: { name: 'Cold Fury', desc: 'Resolve builds 50% faster and you start each fight with more.' }
};
const VIGOR_MAX = 6;
const SWORD_COST = [150, 300, 500, 800, 1200];
const SHOP = [
  { id: 'iron', label: 'Ironbound Plate (armour)', cost: 500, desc: ARMORS.iron.desc, give: s => s.armors.push('iron') },
  { id: 'rags', label: "Penitent's Rags (armour)", cost: 300, desc: ARMORS.rags.desc, give: s => s.armors.push('rags') },
  { id: 'ward', label: 'Iron Ward (ability)', cost: 400, desc: ABIL.ward.desc, give: s => s.abilities.push('ward') },
  { id: 'koo', label: 'A kooson', cost: 2500, desc: 'A true kooson, pried from who knows where. One only, and worth every ember.', give: s => { s.kTotal++; } }
];
const ET = {
  husk: { hp: 30, w: 10, h: 18, emb: 12, name: 'Husk' },
  archer: { hp: 22, w: 10, h: 18, emb: 14, name: 'Hollow Archer' },
  hound: { hp: 26, w: 16, h: 10, emb: 14, name: 'Ash Hound' },
  knight: { hp: 85, w: 14, h: 24, emb: 45, poise: 1, name: 'Dolmor Knight' },
  wraith: { hp: 24, w: 12, h: 16, emb: 18, fly: 1, name: 'Wraith' },
  brute: { hp: 340, w: 24, h: 30, emb: 600, poise: 1, boss: 1, name: 'The Butcher of Dolmor' },
  warden: { hp: 560, w: 24, h: 38, emb: 1200, poise: 1, boss: 1, name: 'Gatewarden Morvane' },
  king: { hp: 780, w: 18, h: 36, emb: 3000, poise: 1, boss: 1, name: 'The Hollow King' }
};
const LV_HP = [1, 1, 1.2, 1.45, 1.75, 1.9], LV_DMG = [1, 1, 1.1, 1.25, 1.4, 1.45];
const PLATS = [[], [{ x: 50, y: 172, w: 80 }, { x: 350, y: 172, w: 80 }], [{ x: 195, y: 168, w: 90 }]];

/* The world: five areas in a straight line. Each area is a set of rooms (x, y, width, height in tiles)
   and a list of things placed on tiles. */
const ZONES = {
  ashroad: { name: 'The Ashen Road', out: 1, lv: 1, w: 70, h: 20,
    rooms: [[2, 9, 12, 7], [14, 11, 8, 3], [22, 7, 12, 10], [26, 2, 3, 5], [34, 11, 8, 3], [42, 6, 13, 12], [55, 11, 8, 3], [63, 9, 5, 7]],
    ents: [
      { k: 'rest', id: 'r1', tx: 7, ty: 10 },
      { k: 'sign', tx: 5, ty: 10, text: ['Move: WASD, the arrow keys or the left stick.', 'Read, open and talk: E or Enter (controller: A).', 'Rest at braziers like the one beside you. They are your only safe ground.'] },
      { k: 'sign', tx: 15, ty: 11, text: ['Foes that touch you drag you into a gauntlet. There is no running away.', 'Cut: J or left mouse (controller: X). Jump: Space (controller: A).', 'Hold Up to cut upward. In the air, hold Down to cut below you and bounce off your foe.'] },
      { k: 'enemy', id: 'e1', tx: 19, ty: 12, waves: [['husk']] },
      { k: 'sign', tx: 23, ty: 8, text: ['Roll: K, Shift or right mouse (controller: B).', 'Nothing can hurt you in the middle of a roll. Watch for the "!" above a foe, then roll THROUGH the blow.', 'A roll at the very last moment makes foes shed a life gem.', 'Every cut and every roll costs stamina (the yellow bar). An empty bar means you cannot cut or roll.'] },
      { k: 'enemy', id: 'e2', tx: 28, ty: 11, waves: [['husk', 'husk']] },
      { k: 'chest', id: 'c1', tx: 33, ty: 8, loot: { embers: 80 } },
      { k: 'enemy', id: 'e3', tx: 27, ty: 5, waves: [['husk', 'archer']] },
      { k: 'chest', id: 'c2', tx: 27, ty: 2, loot: { ability: 'step' } },
      { k: 'sign', tx: 35, ty: 11, text: ['Green life gems are your only healing. Foes drop them when struck and when slain.', 'Land five cuts in a row without being hit and a gem always falls. Stay bold.', 'Abilities: Q and E (controller: Y and RB). They spend Resolve (the violet bar), which you earn by landing cuts.'] },
      { k: 'enemy', id: 'e4', tx: 47, ty: 9, waves: [['husk', 'husk'], ['archer', 'husk']] },
      { k: 'enemy', id: 'e5', tx: 50, ty: 14, waves: [['hound']] },
      { k: 'npc', npc: 'smith', tx: 53, ty: 16 },
      { k: 'sign', tx: 56, ty: 11, text: ['If you fall, your embers stay where you died. Walk back to that spot to reclaim them.', 'Fall again before you reach them and they are gone for good.', 'Resting at a brazier restores your life, but your foes return too.'] },
      { k: 'enemy', id: 'e6', tx: 59, ty: 12, waves: [['husk', 'hound']] },
      { k: 'door', tx: 67, ty: 12, to: 'gate', sx: 3, sy: 15 }
    ] },
  gate: { name: 'Dolmor Gate', out: 1, lv: 2, w: 62, h: 31,
    rooms: [[2, 12, 9, 7], [11, 14, 6, 3], [17, 8, 16, 14], [23, 22, 3, 3], [18, 25, 13, 4], [33, 13, 6, 3], [39, 9, 12, 11], [51, 13, 3, 3], [54, 10, 5, 9]],
    ents: [
      { k: 'door', tx: 2, ty: 15, to: 'ashroad', sx: 66, sy: 12 },
      { k: 'rest', id: 'r1', tx: 6, ty: 13 },
      { k: 'enemy', id: 'e1', tx: 22, ty: 11, waves: [['hound', 'hound']] },
      { k: 'enemy', id: 'e2', tx: 28, ty: 18, waves: [['husk', 'husk', 'archer']] },
      { k: 'chest', id: 'c1', tx: 31, ty: 9, loot: { armor: 'wraith' } },
      { k: 'enemy', id: 'x1', tx: 24, ty: 26, elite: 1, once: 1, waves: [['husk', 'husk', 'hound'], ['archer', 'archer', 'hound', 'hound'], ['knight']] },
      { k: 'chest', id: 'c2', tx: 19, ty: 27, need: 'gate.x1', loot: { kooson: 1 } },
      { k: 'enemy', id: 'e3', tx: 44, ty: 12, waves: [['knight']] },
      { k: 'enemy', id: 'e4', tx: 46, ty: 17, waves: [['hound', 'archer'], ['husk', 'husk', 'hound']] },
      { k: 'chest', id: 'c3', tx: 49, ty: 18, loot: { ability: 'slam' } },
      { k: 'rest', id: 'r2', tx: 55, ty: 11 },
      { k: 'enemy', id: 'b1', tx: 57, ty: 15, once: 1, waves: [['warden']], reward: { kooson: 1 } },
      { k: 'door', tx: 58, ty: 14, to: 'lower', sx: 3, sy: 17, need: 'gate.b1', msg: 'The castle gate is barred. Its warden still stands.' }
    ] },
  lower: { name: 'Castle Dolmor: Lower Halls', lv: 3, w: 64, h: 34,
    rooms: [[2, 14, 7, 7], [9, 16, 6, 3], [15, 10, 14, 14], [15, 24, 4, 3], [14, 2, 16, 4], [21, 6, 3, 4], [29, 16, 7, 3], [36, 11, 12, 13], [41, 24, 1, 3], [36, 27, 11, 5], [41, 6, 3, 5], [37, 2, 11, 4], [48, 16, 6, 3], [54, 13, 7, 9]],
    ents: [
      { k: 'door', tx: 2, ty: 17, to: 'gate', sx: 56, sy: 14 },
      { k: 'rest', id: 'r1', tx: 5, ty: 15 },
      { k: 'enemy', id: 'e1', tx: 20, ty: 13, waves: [['knight', 'archer']] },
      { k: 'enemy', id: 'e2', tx: 24, ty: 20, waves: [['wraith', 'wraith']] },
      { k: 'npc', npc: 'merchant', tx: 16, ty: 25 },
      { k: 'enemy', id: 'e3', tx: 19, ty: 3, waves: [['archer', 'archer', 'husk'], ['knight']] },
      { k: 'chest', id: 'c1', tx: 15, ty: 3, loot: { key: 1 } },
      { k: 'chest', id: 'c2', tx: 28, ty: 3, loot: { embers: 200 } },
      { k: 'enemy', id: 'e4', tx: 32, ty: 17, waves: [['hound', 'hound', 'hound']] },
      { k: 'enemy', id: 'e5', tx: 41, ty: 14, waves: [['knight', 'wraith']] },
      { k: 'enemy', id: 'e6', tx: 44, ty: 21, waves: [['wraith', 'archer', 'archer'], ['knight', 'hound']] },
      { k: 'lock', id: 'l1', tx: 41, ty: 24 },
      { k: 'npc', npc: 'odran', tx: 38, ty: 29 },
      { k: 'chest', id: 'c3', tx: 45, ty: 29, loot: { kooson: 1 } },
      { k: 'enemy', id: 'x1', tx: 42, ty: 3, elite: 1, once: 1, waves: [['wraith', 'wraith', 'wraith'], ['wraith', 'wraith', 'archer', 'archer']] },
      { k: 'chest', id: 'c4', tx: 46, ty: 3, need: 'lower.x1', loot: { kooson: 1 } },
      { k: 'rest', id: 'r2', tx: 57, ty: 14 },
      { k: 'door', tx: 60, ty: 17, to: 'upper', sx: 3, sy: 16 }
    ] },
  upper: { name: 'Castle Dolmor: Upper Keep', lv: 4, w: 64, h: 33,
    rooms: [[2, 13, 7, 7], [9, 15, 5, 3], [14, 9, 13, 14], [19, 4, 3, 5], [14, 1, 13, 3], [27, 15, 6, 3], [33, 8, 14, 16], [39, 24, 3, 3], [34, 27, 13, 4], [47, 15, 6, 3], [53, 12, 8, 9]],
    ents: [
      { k: 'door', tx: 2, ty: 16, to: 'lower', sx: 59, sy: 17 },
      { k: 'enemy', id: 'e1', tx: 18, ty: 12, waves: [['knight', 'knight']] },
      { k: 'enemy', id: 'e2', tx: 23, ty: 19, waves: [['wraith', 'wraith', 'hound', 'hound']] },
      { k: 'chest', id: 'c1', tx: 15, ty: 21, loot: { embers: 300 } },
      { k: 'enemy', id: 'x1', tx: 20, ty: 2, elite: 1, once: 1, waves: [['knight', 'archer', 'archer'], ['knight', 'knight', 'wraith']] },
      { k: 'chest', id: 'c2', tx: 25, ty: 2, need: 'upper.x1', loot: { kooson: 1 } },
      { k: 'enemy', id: 'e3', tx: 30, ty: 16, waves: [['hound', 'hound', 'archer', 'archer']] },
      { k: 'enemy', id: 'e4', tx: 37, ty: 11, waves: [['knight', 'wraith', 'wraith']] },
      { k: 'enemy', id: 'e5', tx: 43, ty: 20, waves: [['archer', 'archer', 'knight'], ['hound', 'hound', 'hound']] },
      { k: 'enemy', id: 'b1', tx: 40, ty: 29, once: 1, waves: [['brute']], reward: { kooson: 1 } },
      { k: 'rest', id: 'r1', tx: 56, ty: 13 },
      { k: 'door', tx: 60, ty: 16, to: 'throne', sx: 3, sy: 10 }
    ] },
  throne: { name: 'The Throne of Ash', lv: 5, w: 30, h: 18,
    rooms: [[2, 6, 26, 9]],
    ents: [
      { k: 'door', tx: 2, ty: 10, to: 'upper', sx: 59, sy: 16 },
      { k: 'rest', id: 'r1', tx: 6, ty: 7 },
      { k: 'enemy', id: 'b1', tx: 22, ty: 10, once: 1, waves: [['king']], reward: { kooson: 1, ending: 1 } }
    ] }
};
const NPCS = {
  smith: { name: 'Brannoch the smith', lines: ["...You're no husk. Good. Name's Brannoch. I was the castle's smith before the King went hollow.", "Bring me embers and I'll put a keener edge on that straight sword of yours.", "I'll keep close to the braziers. Find me at any of them."], joined: 'Brannoch joins you. Reforge your sword at any brazier.' },
  merchant: { name: 'Ysolde the peddler', lines: ['A customer! A living one! I had nearly given up.', 'I trade in whatever the dead leave behind. Embers only, no credit.', 'Look for me by the braziers, dark one.'], joined: 'Ysolde joins you. Trade with her at any brazier.' },
  odran: { name: 'Ser Odran', lines: ['A key in the lock... I had stopped counting the days.', 'I swore to end the Hollow King, and I failed.', 'Call on me when you face a great foe and I will stand beside you. Be warned: they fight harder when outnumbered.'], joined: 'Ser Odran joins you. He will fight beside you against bosses.' }
};

// ---------- saved game ----------
const SAVE_KEY = 'darkKoosons.save.v1';
let S = null;                // everything that gets saved
function newState() {
  return { v: 1, zone: 'ashroad', x: 4 * 16 + 8, y: 12 * 16 + 8, rest: { zone: 'ashroad', x: 7 * 16 + 8, y: 11 * 16 + 8 },
    hp: 100, embers: 0, kTotal: 0, alloc: { vigor: 0, mut: {}, aff: {}, buff: {} }, affinity: null,
    armor: 'knight', armors: ['knight'], abilities: ['wave'], slots: ['wave', null], sword: 0,
    flags: {}, dead: {}, sold: {}, stain: null, allies: {}, summon: true, keys: 0, ng: 0, deaths: 0, kills: 0, time: 0, mute: false };
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1 && ZONES[s.zone]) return Object.assign(newState(), s); } catch (e) {}
  return null;
}
function spent() { const a = S.alloc; return a.vigor + Object.keys(a.mut).length + Object.keys(a.aff).length + Object.keys(a.buff).length; }
function koosLeft() { return S.kTotal - spent(); }
// your fighting numbers, worked out from armour, sword level and koosons
function st() {
  const a = ARMORS[S.armor] || ARMORS.knight, v = S.alloc.vigor;
  return { maxHp: 100 + 10 * v, dmg: 12 * (1 + 0.15 * S.sword) * (1 + 0.1 * v) * a.dmg, take: (1 - a.def) * (1 - 0.06 * v),
    spd: 112 * a.spd, ifr: a.ifr, rollCost: a.rollCost, gem: 8 * a.gem * (S.alloc.buff.hunger ? 1.6 : 1) };
}
function heal(n) { S.hp = Math.min(st().maxHp, S.hp + n); }

// ---------- on-screen text: menus, dialog, toasts, banners ----------
let menu = null, dlg = null, toastT = 0, bannerT = 0, zoneT = 0;
function openMenu(o) { menu = { title: o.title, text: o.text || '', items: o.items, sel: clamp(o.sel || 0, 0, o.items.length - 1), back: o.back || null, cls: o.cls || '' }; renderMenu(); }
function renderMenu() {
  const m = menu, el = $('menu'); el.hidden = false; el.className = m.cls;
  $('menuTitle').textContent = m.title; $('menuText').textContent = m.text;
  const box = $('menuItems'); box.innerHTML = '';
  m.items.forEach((it, i) => {
    const b = document.createElement('div'); b.className = 'mi' + (it.off ? ' off' : ''); b.textContent = it.label;
    b.addEventListener('mouseenter', () => { if (menu === m) { m.sel = i; markSel(); } });
    b.addEventListener('click', () => { if (menu === m) { m.sel = i; markSel(); activate(); } });
    box.appendChild(b);
  });
  markSel();
}
function markSel() {
  const kids = $('menuItems').children;
  for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('sel', i === menu.sel);
  const it = menu.items[menu.sel]; $('menuDesc').textContent = it && it.desc ? it.desc : '';
  if (kids[menu.sel] && kids[menu.sel].scrollIntoView) kids[menu.sel].scrollIntoView({ block: 'nearest' });
}
function activate() { const it = menu && menu.items[menu.sel]; if (!it) return; if (it.off) { sfx('deny'); return; } sfx('ok'); it.fn(); }
function closeMenu() { menu = null; $('menu').hidden = true; }
function menuInput() {
  const n = menu.items.length;
  if (hit.up) { menu.sel = (menu.sel + n - 1) % n; markSel(); sfx('blip'); }
  if (hit.down) { menu.sel = (menu.sel + 1) % n; markSel(); sfx('blip'); }
  if (hit.confirm || hit.jump) activate();
  else if ((hit.back || hit.pause || hit.dodge) && menu.back) { sfx('back'); menu.back(); }
}
function say(name, lines, then) { dlg = { name, lines: [].concat(lines), i: 0, then }; showDlg(); }
function showDlg() { $('dialog').hidden = false; $('dlgName').textContent = dlg.name || ''; $('dlgText').textContent = dlg.lines[dlg.i]; }
function advDlg() {
  if (!dlg) return; sfx('blip'); dlg.i++;
  if (dlg.i >= dlg.lines.length) { const t = dlg.then; dlg = null; $('dialog').hidden = true; if (t) t(); } else showDlg();
}
$('dialog').addEventListener('click', advDlg);
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = 2.6; }
function banner(big, sub, bad, dur) { $('bannerBig').textContent = big; $('bannerSub').textContent = sub || ''; $('banner').className = 'on' + (bad ? ' bad' : ''); bannerT = dur || 3; }
function zoneBanner(t) { $('zoneName').textContent = t; $('zoneName').classList.add('on'); zoneT = 2.8; }
function uiTimers(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').className = '';
  if (zoneT > 0 && (zoneT -= dt) <= 0) $('zoneName').classList.remove('on');
}

let mode = 'title';          // 'title', 'world' or 'combat'

// ---------- pixel art: everything is drawn from small rectangles ----------
const FL = '#d8d4c8';
const mk = (x, f) => (dx, w) => f > 0 ? x + dx : x - dx - w;
function drawKnight(x, y, f, o) {
  o = o || {}; x = Math.round(x); y = Math.round(y);
  const M = mk(x, f), K = c => o.flash ? FL : c;
  if (o.roll) { R(x - 5, y - 11, 10, 10, K('#24242d')); R(x - 3, y - 9, 6, 6, K('#30303b')); R(x - 5, y - 11, 10, 1, '#565666'); R(x + (Math.sin((o.t || 0) * 30) > 0 ? -5 : 2), y - 6, 3, 3, '#4f1c21'); return; }
  const s = o.walk ? Math.sin(o.walk * 14) > 0 ? 1 : 0 : 0;
  R(M(-6, 3), y - 15 + s, 3, 11, '#4f1c21');
  R(M(-3, 2), y - 5, 2, 5 - s, K('#131318')); R(M(1, 2), y - 5, 2, 4 + s, K('#131318'));
  R(M(-4, 8), y - 14 + s, 8, 9, K('#24242d')); R(M(-4, 8), y - 14 + s, 8, 1, K('#4a4a58')); R(M(-4, 8), y - 7 + s, 8, 1, K('#30303b'));
  R(M(-3, 7), y - 20 + s, 7, 6, K('#2b2b35')); R(M(-3, 7), y - 20 + s, 7, 1, K('#565666')); R(M(1, 3), y - 17 + s, 3, 1, '#9a3035'); R(M(-4, 2), y - 22 + s, 2, 3, '#4f1c21');
  if (o.ward) { R(M(4, 3), y - 19, 3, 15, '#6a5a8a'); R(M(5, 1), y - 21, 1, 19, '#8b7fb0'); }
  else if (!o.atk) { R(M(5, 1), y - 20 + s, 1, 10, '#8b90a0'); R(M(4, 3), y - 10 + s, 3, 1, '#5a4a32'); }
}
function drawFoe(type, x, y, f, o) {
  o = o || {}; x = Math.round(x); y = Math.round(y);
  const M = mk(x, f), K = c => o.flash ? FL : c, wind = o.state === 'wind', t = o.t || 0;
  switch (type) {
    case 'husk':
      R(M(-3, 2), y - 5, 2, 5, K('#3b372f')); R(M(1, 2), y - 5, 2, 5, K('#3b372f'));
      R(M(-4, 8), y - 13, 8, 8, K('#4d483d')); R(M(-4, 3), y - 6, 3, 2, K('#3b372f'));
      R(M(-2, 6), y - 18, 6, 5, K('#8a8577')); R(M(2, 1), y - 16, 1, 1, '#16161a');
      R(M(3, 5), y - 12, 5, 2, K('#8a8577'));
      if (wind) R(M(6, 1), y - 24, 1, 12, '#7d6a55'); else R(M(8, 1), y - 16, 1, 9, '#7d6a55');
      break;
    case 'archer':
      R(M(-3, 2), y - 5, 2, 5, K('#2a2c2f')); R(M(1, 2), y - 5, 2, 5, K('#2a2c2f'));
      R(M(-4, 8), y - 14, 8, 9, K('#33363a')); R(M(-3, 7), y - 19, 7, 6, K('#3d4145')); R(M(0, 3), y - 17, 3, 3, K('#7a7d70'));
      R(M(5, 1), y - 18, 1, 11, '#6a5a3a'); R(M(4, 1), y - 18, 1, 2, '#6a5a3a'); R(M(4, 1), y - 9, 1, 2, '#6a5a3a');
      if (wind) R(M(0, 8), y - 13, 8, 1, '#a9a391');
      break;
    case 'hound': {
      const c = wind ? 1 : 0;
      R(M(-8, 14), y - 9 + c, 14, 6, K('#3a3230')); R(M(5, 6), y - 12 + c, 6, 5, K('#4a403c')); R(M(9, 1), y - 10 + c, 1, 1, '#9a3035');
      R(M(9, 3), y - 8 + c, 3, 1, '#8a8577'); R(M(-10, 3), y - 10 + c, 3, 1, K('#3a3230'));
      R(M(-7, 2), y - 3, 2, 3, K('#2a2422')); R(M(-3, 2), y - 3, 2, 3, K('#2a2422')); R(M(2, 2), y - 3, 2, 3, K('#2a2422')); R(M(5, 2), y - 3, 2, 3, K('#2a2422'));
      break; }
    case 'knight':
      R(M(-5, 4), y - 7, 4, 7, K('#3c4049')); R(M(1, 4), y - 7, 4, 7, K('#3c4049'));
      R(M(-7, 14), y - 18, 14, 12, K('#5b606c')); R(M(-7, 14), y - 18, 14, 1, K('#7d8390'));
      R(M(-4, 8), y - 25, 8, 7, K('#6a6f7c')); R(M(0, 4), y - 22, 4, 1, '#101014'); R(M(-1, 2), y - 28, 2, 3, '#4f1c21');
      if (wind) R(M(-1, 2), y - 40, 2, 14, '#9aa0ae'); else R(M(-9, 2), y - 22, 2, 13, '#9aa0ae');
      R(M(5, 4), y - 18, 4, 12, K('#4a3f33')); R(M(6, 2), y - 13, 2, 2, K('#7d8390'));
      break;
    case 'wraith':
      R(M(-6, 12), y - 16, 12, 10, K('#2c2a3a')); R(M(-6, 3), y - 6, 3, 4, K('#2c2a3a')); R(M(-1, 3), y - 6, 3, 6, K('#2c2a3a')); R(M(4, 2), y - 6, 2, 3, K('#2c2a3a'));
      R(M(-4, 8), y - 21, 8, 6, K('#3a3750')); R(M(0, 1), y - 18, 1, 1, '#b9b28c'); R(M(3, 1), y - 18, 1, 1, '#b9b28c');
      if (wind) { R(M(6, 4), y - 13, 4, 1, '#b9b28c'); R(M(6, 3), y - 10, 3, 1, '#b9b28c'); }
      break;
    case 'brute':
      R(M(-9, 7), y - 9, 7, 9, K('#3a2a26')); R(M(2, 7), y - 9, 7, 9, K('#3a2a26'));
      R(M(-12, 24), y - 24, 24, 16, K('#5a4038')); R(M(-6, 14), y - 22, 14, 14, K('#6e6658')); R(M(-3, 4), y - 16, 4, 5, '#6b1f24'); R(M(3, 3), y - 20, 3, 2, '#6b1f24');
      R(M(-5, 10), y - 31, 10, 8, K('#7a6a5a')); R(M(-5, 10), y - 31, 10, 3, K('#2a2220')); R(M(1, 3), y - 27, 3, 1, '#16161a');
      if (wind) { R(M(9, 9), y - 46, 9, 11, '#8b90a0'); R(M(12, 2), y - 35, 2, 9, '#4a3a2a'); } else { R(M(12, 9), y - 22, 9, 11, '#8b90a0'); R(M(11, 2), y - 16, 2, 8, '#4a3a2a'); }
      break;
    case 'warden': {
      const up = wind ? -5 : 0, eye = o.phase === 2 ? '#d09a4a' : '#b5672e';
      R(M(-8, 6), y - 12, 6, 12, K('#2e3038')); R(M(2, 6), y - 12, 6, 12, K('#2e3038'));
      R(M(-11, 22), y - 30, 22, 19, K('#3d404b')); R(M(-11, 22), y - 30, 22, 2, K('#6b6f7e'));
      R(M(-13, 6), y - 32, 6, 6, K('#555967')); R(M(8, 6), y - 32, 6, 6, K('#555967'));
      R(M(-4, 8), y - 28, 8, 18, K('#4f1c21'));
      R(M(-5, 10), y - 39, 10, 9, K('#4a4d5a')); R(M(0, 5), y - 35, 5, 1, eye); R(M(-2, 4), y - 42, 4, 3, '#4f1c21');
      R(M(13, 2), y - 48 + up, 2, 48, '#3a2f25'); R(M(11, 8), y - 54 + up, 8, 9, '#8b90a0'); R(M(13, 2), y - 58 + up, 2, 4, '#8b90a0');
      break; }
    case 'king': {
      const fl = Math.round(Math.sin(t * 3) * 2);
      ctx.globalAlpha = o.alpha === undefined ? 1 : clamp(o.alpha, 0, 1);
      const yy = y - 3 + fl;
      R(M(-8, 16), yy - 26, 16, 24, K('#1d1b26')); R(M(-9, 3), yy - 4, 3, 5, K('#1d1b26')); R(M(-2, 4), yy - 4, 4, 6, K('#1d1b26')); R(M(5, 3), yy - 4, 3, 4, K('#1d1b26'));
      R(M(-10, 20), yy - 28, 20, 5, K('#3b2f4a')); R(M(-4, 8), yy - 36, 8, 8, K('#0c0c10'));
      R(M(0, 2), yy - 33, 2, 1, '#b9b28c'); R(M(3, 2), yy - 33, 2, 1, '#b9b28c');
      R(M(-4, 8), yy - 39, 8, 2, K('#8c7b45')); R(M(-4, 1), yy - 41, 1, 2, K('#8c7b45')); R(M(-1, 2), yy - 42, 2, 3, K('#8c7b45')); R(M(3, 1), yy - 41, 1, 2, K('#8c7b45'));
      if (wind) { R(M(4, 2), yy - 56, 2, 28, '#9aa0ae'); R(M(2, 6), yy - 28, 6, 1, '#8c7b45'); } else { R(M(10, 2), yy - 32, 2, 27, '#9aa0ae'); R(M(8, 6), yy - 6, 6, 1, '#8c7b45'); }
      ctx.globalAlpha = 1;
      break; }
  }
}
function drawNpc(id, x, y) {
  if (id === 'smith') { R(x - 5, y - 13, 10, 13, '#4a3a2e'); R(x - 4, y - 10, 8, 10, '#6e6658'); R(x - 3, y - 18, 6, 5, '#8a7a66'); R(x - 3, y - 14, 6, 2, '#3a332c'); R(x + 5, y - 12, 2, 8, '#3a2f25'); R(x + 4, y - 14, 4, 3, '#6f7480'); }
  else if (id === 'merchant') { R(x - 5, y - 13, 10, 13, '#3a3528'); R(x - 4, y - 19, 8, 7, '#4a4434'); R(x - 2, y - 16, 4, 3, '#8a7a66'); R(x - 9, y - 16, 5, 10, '#5a4a32'); R(x - 9, y - 16, 5, 1, '#7a6a4a'); R(x + 5, y - 6, 4, 6, '#2a2620'); }
  else { R(x - 3, y - 5, 2, 5, '#4a4e58'); R(x + 1, y - 5, 2, 5, '#4a4e58'); R(x - 5, y - 15, 10, 10, '#6a6f7c'); R(x - 5, y - 15, 10, 1, '#8b90a0'); R(x - 3, y - 21, 7, 6, '#7d8390'); R(x, y - 18, 4, 1, '#16161a'); R(x - 6, y - 14, 2, 9, '#3a4a5a'); R(x + 6, y - 20, 1, 12, '#9aa0ae'); }
}
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
function drawNum(n, x, y, c) {
  const s = String(n); let ox = Math.round(x - s.length * 2);
  for (const ch of s) { const g = DIG[+ch]; if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') { R(ox + i % 3 + 1, y + ((i / 3) | 0) + 1, 1, 1, '#000'); } ox += 4; }
  ox = Math.round(x - s.length * 2);
  for (const ch of s) { const g = DIG[+ch]; if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') R(ox + i % 3, y + ((i / 3) | 0), 1, 1, c); ox += 4; }
}
function glow(x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over';
}
function drawBars() {
  const s = st(), w = Math.round(s.maxHp * 0.6);
  R(7, 7, w + 2, 7, '#000'); R(8, 8, w, 5, '#1a1012'); R(8, 8, Math.round(w * clamp(S.hp / s.maxHp, 0, 1)), 5, '#7a242a'); R(8, 8, Math.round(w * clamp(S.hp / s.maxHp, 0, 1)), 1, '#9a3a3f');
  if (mode !== 'combat' || !C) return;
  const p = C.p;
  R(7, 15, 64, 5, '#000'); R(8, 16, 62, 3, '#16140c'); R(8, 16, Math.round(62 * p.stam / 100), 3, '#8a7a3a');
  R(7, 21, 64, 5, '#000'); R(8, 22, 62, 3, '#110f18'); R(8, 22, Math.round(62 * p.res / 100), 3, '#6a5a8a');
  for (let i = 0; i < 2; i++) {
    const id = S.slots[i], x = 8 + i * 18, y = 30; R(x - 1, y - 1, 16, 16, '#000'); R(x, y, 14, 14, '#15141b');
    if (!id) continue;
    const ok = p.res >= ABIL[id].cost, c = ok ? '#a99bd0' : '#3a3648';
    if (id === 'wave') { R(x + 3, y + 3, 2, 8, c); R(x + 5, y + 2, 3, 2, c); R(x + 5, y + 10, 3, 2, c); R(x + 8, y + 4, 2, 6, c); }
    if (id === 'step') { R(x + 2, y + 6, 8, 2, c); R(x + 8, y + 4, 2, 6, c); R(x + 10, y + 6, 2, 2, c); R(x + 2, y + 3, 2, 2, c); R(x + 2, y + 9, 2, 2, c); }
    if (id === 'slam') { R(x + 6, y + 2, 2, 7, c); R(x + 4, y + 7, 6, 2, c); R(x + 2, y + 11, 10, 1, c); R(x + 5, y + 9, 4, 1, c); }
    if (id === 'ward') { R(x + 3, y + 2, 8, 7, c); R(x + 4, y + 9, 6, 2, c); R(x + 6, y + 11, 2, 1, c); }
    if (S.alloc.mut[id]) R(x + 11, y + 1, 2, 2, '#b8a66a');
  }
}

// ---------- the walk-around world ----------
let Z = null, worldGrace = 0, wt = 0;
const Pw = { face: 1, walk: 0 };
function loadZone(id) {
  const d = ZONES[id], t = new Uint8Array(d.w * d.h);
  for (const [x, y, w, h] of d.rooms) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) t[j * d.w + i] = 1;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (t[y * d.w + x]) continue;
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < d.w && yy < d.h && t[yy * d.w + xx] === 1) { near = true; break; } }
    if (near) t[y * d.w + x] = 2;
  }
  Z = { id, d, w: d.w, h: d.h, t, ents: [], torches: [] };
  for (const e of d.ents) Z.ents.push(Object.assign({}, e, { fid: id + '.' + (e.id || e.k + e.tx + '_' + e.ty), x: e.tx * 16 + 8, y: e.ty * 16 + 8, hx: e.tx * 16 + 8, hy: e.ty * 16 + 8 }));
  Z.img = paintZone();
  S.zone = id;
}
function paintZone() {
  const c = document.createElement('canvas'); c.width = Z.w * 16; c.height = Z.h * 16;
  const g = c.getContext('2d'), out = Z.d.out, r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  for (let ty = 0; ty < Z.h; ty++) for (let tx = 0; tx < Z.w; tx++) {
    const t = Z.t[ty * Z.w + tx], x = tx * 16, y = ty * 16, h1 = hash(tx, ty), h2 = hash(tx + 91, ty + 17);
    if (t === 0) { r(x, y, 16, 16, out ? '#0b0d0c' : '#060608'); if (out && h1 > 0.6) { const o = (h2 * 10) | 0; r(x + o + 2, y + 4, 2, 10, '#15140f'); r(x + o, y + 6, 6, 1, '#15140f'); r(x + o + 1, y + 3, 1, 3, '#15140f'); } continue; }
    if (t === 1) {
      if (out) {
        r(x, y, 16, 16, h1 > 0.5 ? '#2f2b25' : '#332f28');
        if (h2 > 0.72) { const o = (h1 * 9) | 0, q = (h2 * 30) % 8 | 0; r(x + 3 + o, y + 6 + q, 2, 1, '#353a2d'); r(x + 4 + o, y + 5 + q, 1, 1, '#3d4333'); }
        else if (h2 < 0.1) { r(x + 6, y + 9, 3, 2, '#3a3833'); r(x + 6, y + 9, 3, 1, '#45433d'); }
        else if (h2 < 0.2) r(x + ((h1 * 11) | 0), y + ((h2 * 60) | 0), 4, 1, '#201d1a');
      } else {
        r(x, y, 16, 16, '#2a2a31'); r(x, y, 16, 1, '#222228'); r(x, y, 1, 16, '#222228');
        if (h1 > 0.84) { r(x + 4, y + 6, 5, 1, '#1d1d23'); r(x + 8, y + 7, 1, 3, '#1d1d23'); }
        if (h2 > 0.9) r(x + 3, y + 3, 10, 10, '#2e2e36');
        if (h2 < 0.05) { r(x + 5, y + 8, 5, 3, '#3a1418'); r(x + 4, y + 9, 7, 1, '#3a1418'); }
      }
      continue;
    }
    const below = ty + 1 < Z.h && Z.t[(ty + 1) * Z.w + tx] === 1;
    if (out) {
      r(x, y, 16, 16, '#101210'); r(x + 2, y + 3, 12, 9, '#181b17'); r(x + 4, y + 1, 8, 3, '#1b1f1a');
      if (below) r(x + 7, y + 10, 2, 6, '#231d17');
      if (h1 > 0.5) r(x + 5, y + 5, 2, 2, '#222820'); if (h2 > 0.6) r(x + 10, y + 7, 2, 2, '#1f241d');
    } else if (below) {
      r(x, y, 16, 16, '#32323b'); r(x, y, 16, 2, '#454552'); r(x, y + 7, 16, 1, '#25252c'); r(x + (ty % 2 ? 4 : 11), y + 2, 1, 5, '#25252c'); r(x + (ty % 2 ? 11 : 4), y + 8, 1, 6, '#25252c'); r(x, y + 14, 16, 2, '#1c1c22');
      if (h1 > 0.8) { r(x + 7, y + 6, 2, 5, '#3a2f25'); Z.torches.push({ x: x + 8, y: y + 4 }); }
    } else { r(x, y, 16, 16, '#15151a'); r(x, y, 16, 1, '#1c1c23'); }
  }
  return c;
}
function entActive(e) {
  if (e.k === 'enemy') return !(S.dead[e.fid] || S.flags[e.fid]);
  if (e.k === 'npc') return !S.allies[e.npc];
  return true;
}
function solidEnt(e) {
  if (e.k === 'rest' || e.k === 'sign' || e.k === 'chest') return true;
  if (e.k === 'npc') return !S.allies[e.npc];
  if (e.k === 'lock') return !S.flags[e.fid];
  if (e.k === 'door') return !!(e.need && !S.flags[e.need]);
  return false;
}
function solid(px, py) {
  const tx = Math.floor(px / 16), ty = Math.floor(py / 16);
  if (tx < 0 || ty < 0 || tx >= Z.w || ty >= Z.h || Z.t[ty * Z.w + tx] !== 1) return true;
  for (const e of Z.ents) if (e.tx === tx && e.ty === ty && solidEnt(e)) return true;
  return false;
}
const freeAt = (x, y) => !solid(x - 5, y - 4) && !solid(x + 5, y - 4) && !solid(x - 5, y + 4) && !solid(x + 5, y + 4);
function nearEnt() {
  let best = null, bd = 26;
  for (const e of Z.ents) {
    if (e.k === 'enemy' || !entActive(e)) continue;
    if (e.k === 'door' && !solidEnt(e)) continue;
    if (e.k === 'lock' && S.flags[e.fid]) continue;
    if (e.k === 'chest' && S.flags[e.fid]) continue;
    const d = Math.hypot(e.x - S.x, e.y - S.y); if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function interact(e) {
  if (e.k === 'rest') { restAt(e); return; }
  if (e.k === 'sign') { say('A weathered sign', e.text); return; }
  if (e.k === 'door') { say('', e.msg || 'It will not open.'); sfx('deny'); return; }
  if (e.k === 'lock') {
    if (S.keys > 0) { S.keys--; S.flags[e.fid] = 1; sfx('chest'); toast('The rusted key turns. The cell gate opens.'); save(); }
    else { sfx('deny'); say('', 'An iron cell gate, rusted shut. It needs a key.'); }
    return;
  }
  if (e.k === 'npc') { const n = NPCS[e.npc]; say(n.name, n.lines, () => { S.allies[e.npc] = true; sfx('koo'); toast(n.joined); save(); }); return; }
  if (e.k === 'chest') {
    if (e.need && !S.flags[e.need]) { sfx('deny'); say('', 'A dark seal binds this chest. Something nearby still guards it.'); return; }
    S.flags[e.fid] = 1; sfx('chest'); const L = e.loot;
    if (L.embers) { S.embers += L.embers; toast('You find ' + L.embers + ' embers.'); }
    if (L.key) { S.keys++; say('', 'You find a rusted key. Somewhere in these halls there is a lock for it.'); }
    if (L.kooson) gainKooson(L.kooson, 'Inside the chest lies a KOOSON.');
    if (L.armor) { if (S.armors.includes(L.armor)) { S.embers += 250; toast('You find 250 embers.'); } else { S.armors.push(L.armor); say('', ['You find new armour: ' + ARMORS[L.armor].name + '.', ARMORS[L.armor].desc, 'Change armour at any brazier.']); } }
    if (L.ability) { if (S.abilities.includes(L.ability)) { S.embers += 250; toast('You find 250 embers.'); } else { S.abilities.push(L.ability); if (!S.slots[1]) S.slots[1] = L.ability; say('', ['You learn a new ability: ' + ABIL[L.ability].name + '.', ABIL[L.ability].desc, 'Choose your two abilities at any brazier.']); } }
    save();
  }
}
function gainKooson(n, line) {
  S.kTotal += n; sfx('koo');
  say('', [line, 'Koosons are rare and precious. Spend them at a brazier on great powers. You can take them back and choose again whenever you rest.']);
}
function restAt(e) {
  S.rest = { zone: S.zone, x: e.x, y: e.y + 16 }; S.hp = st().maxHp; S.dead = {};
  for (const o of Z.ents) { o.x = o.hx; o.y = o.hy; }
  sfx('rest'); save(); restMenu(0);
}
function travel(d) {
  loadZone(d.to); S.x = d.sx * 16 + 8; S.y = d.sy * 16 + 8; worldGrace = 0.8; zoneBanner(Z.d.name); save();
}
function updWorld(dt) {
  if (hit.pause) { pauseMenu(); return; }
  wt += dt; S.time += dt; if (worldGrace > 0) worldGrace -= dt;
  let ax = (held.right ? 1 : 0) - (held.left ? 1 : 0), ay = (held.down ? 1 : 0) - (held.up ? 1 : 0);
  if (ax || ay) {
    const l = Math.hypot(ax, ay), sp = 86 * dt; ax = ax / l * sp; ay = ay / l * sp;
    if (freeAt(S.x + ax, S.y)) S.x += ax; if (freeAt(S.x, S.y + ay)) S.y += ay;
    if (ax) Pw.face = ax > 0 ? 1 : -1; Pw.walk += dt;
  } else Pw.walk = 0;
  // reclaim dropped embers
  const sn = S.stain;
  if (sn && sn.zone === S.zone && Math.hypot(sn.x - S.x, sn.y - S.y) < 16) { S.embers += sn.amount; S.stain = null; sfx('ember'); toast('Embers reclaimed: ' + sn.amount); save(); }
  // doors
  const tx = Math.floor(S.x / 16), ty = Math.floor(S.y / 16);
  for (const e of Z.ents) if (e.k === 'door' && e.tx === tx && e.ty === ty && !solidEnt(e)) { travel(e); return; }
  // foes roam and chase
  for (const e of Z.ents) {
    if (e.k !== 'enemy' || !entActive(e)) continue;
    const boss = ET[e.waves[0][0]].boss, dx = S.x - e.x, dy = S.y - e.y, d = Math.hypot(dx, dy);
    if (worldGrace <= 0) {
      if (!boss && d < 84 && d > 1) { const sp = 46 * dt, mx = dx / d * sp, my = dy / d * sp; if (freeAt(e.x + mx, e.y)) e.x += mx; if (freeAt(e.x, e.y + my)) e.y += my; e.face = dx > 0 ? 1 : -1; }
      else if (!boss) { const hx = e.hx - e.x, hy = e.hy - e.y, hd = Math.hypot(hx, hy); if (hd > 2) { e.x += hx / hd * 30 * dt; e.y += hy / hd * 30 * dt; } }
      if (d < (boss ? 18 : 12)) { startCombat(e); return; }
    }
  }
  const n = nearEnt();
  $('prompt').textContent = n ? (n.k === 'rest' ? 'E / A : Rest' : n.k === 'npc' ? 'E / A : Talk' : n.k === 'chest' ? 'E / A : Open' : n.k === 'sign' ? 'E / A : Read' : 'E / A : Look') : '';
  if (n && (hit.ab2 || hit.confirm || hit.jump)) interact(n);
}
function drawWorld() {
  const cx = clamp(Math.round(S.x - W / 2), 0, Math.max(0, Z.w * 16 - W)), cy = clamp(Math.round(S.y - H / 2), 0, Math.max(0, Z.h * 16 - H));
  R(0, 0, W, H, '#060608');
  ctx.drawImage(Z.img, cx, cy, W, H, 0, 0, W, H);
  const fl = Math.sin(wt * 11) > 0 ? 1 : 0;
  for (const t of Z.torches) { const x = t.x - cx, y = t.y - cy; if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue; R(x - 1, y - 2 - fl, 2, 3 + fl, '#b5672e'); R(x - 1, y - 1, 1, 1, '#d09a4a'); glow(x, y, 26, 'rgba(181,103,46,0.22)'); }
  const list = Z.ents.filter(entActive).slice(); list.push({ k: 'player', x: S.x, y: S.y });
  if (S.stain && S.stain.zone === S.zone) list.push({ k: 'stain', x: S.stain.x, y: S.stain.y });
  list.sort((a, b) => a.y - b.y);
  for (const e of list) {
    const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
    if (x < -40 || x > W + 40 || y < -60 || y > H + 60) continue;
    switch (e.k) {
      case 'player': R(x - 5, y + 4, 10, 2, 'rgba(0,0,0,0.4)'); drawKnight(x, y + 5, Pw.face, { walk: Pw.walk }); break;
      case 'stain': R(x - 2, y - 3 - fl, 4, 5 + fl, '#b5672e'); R(x - 1, y - 5 - fl, 2, 3, '#d09a4a'); glow(x, y, 20, 'rgba(181,103,46,0.3)'); break;
      case 'rest': {
        const lit = S.rest.zone === S.zone && Math.abs(S.rest.x - e.x) < 2 && Math.abs(S.rest.y - 16 - e.y) < 2;
        R(x - 6, y + 2, 12, 4, '#3a3a44'); R(x - 2, y - 2, 4, 5, '#2e2e36'); R(x - 7, y - 5, 14, 4, '#4a4a56'); R(x - 7, y - 5, 14, 1, '#5d5d6b');
        R(x - 3, y - 9 - fl, 6, 5 + fl, lit ? '#b5672e' : '#6a4426'); R(x - 1, y - 12 - fl, 2, 4, lit ? '#d09a4a' : '#8a5a30');
        glow(x, y - 6, lit ? 40 : 24, lit ? 'rgba(181,103,46,0.32)' : 'rgba(181,103,46,0.16)'); break; }
      case 'sign': R(x - 1, y - 2, 2, 8, '#3a2f25'); R(x - 6, y - 8, 12, 7, '#4a3d2e'); R(x - 6, y - 8, 12, 1, '#5d4e3c'); R(x - 4, y - 5, 8, 1, '#2a231b'); R(x - 4, y - 3, 6, 1, '#2a231b'); break;
      case 'chest': {
        const open = S.flags[e.fid], seal = e.need && !S.flags[e.need];
        R(x - 6, y - 3, 12, 8, '#3d3024'); R(x - 6, y, 12, 1, '#6f7480'); R(x - 1, y - 1, 2, 3, '#8c7b45');
        if (open) { R(x - 6, y - 8, 12, 5, '#1b1611'); R(x - 6, y - 9, 12, 2, '#4a3a2c'); } else { R(x - 6, y - 7, 12, 4, '#4a3a2c'); R(x - 6, y - 7, 12, 1, '#5d4b3a'); }
        if (seal) { R(x - 7, y - 8, 14, 1, '#6a5a8a'); R(x - 7, y + 5, 14, 1, '#6a5a8a'); R(x - 7, y - 8, 1, 14, '#6a5a8a'); R(x + 6, y - 8, 1, 14, '#6a5a8a'); }
        else if (!open && e.loot.kooson) glow(x, y - 2, 18, 'rgba(184,166,106,0.25)');
        break; }
      case 'lock': if (!S.flags[e.fid]) { for (let i = -6; i <= 6; i += 4) R(x + i - 1, y - 12, 2, 20, '#4a4e58'); R(x - 8, y - 12, 16, 2, '#5b606c'); R(x - 8, y + 2, 16, 2, '#5b606c'); R(x - 2, y - 4, 4, 4, '#8c7b45'); } break;
      case 'door': {
        const bar = solidEnt(e);
        R(x - 8, y - 8, 16, 16, '#08080a'); R(x - 8, y - 8, 16, 2, '#3a3a44'); R(x - 8, y - 8, 2, 16, '#3a3a44'); R(x + 6, y - 8, 2, 16, '#3a3a44');
        if (bar) for (let i = -5; i <= 5; i += 3) R(x + i, y - 6, 1, 14, '#5b606c'); else { R(x - 3, y + 2, 6, 1, '#2a2a31'); R(x - 4, y + 5, 8, 1, '#2a2a31'); }
        break; }
      case 'npc': R(x - 5, y + 4, 10, 2, 'rgba(0,0,0,0.4)'); drawNpc(e.npc, x, y + 5); break;
      case 'enemy': {
        const type = e.waves[0][0], T = ET[type], fy = y + 5 + (T.fly ? -6 + Math.round(Math.sin(wt * 3 + e.tx) * 2) : 0);
        R(x - T.w / 2, y + 4, T.w, 2, 'rgba(0,0,0,0.4)');
        if (e.elite) glow(x, y - 6, 26, 'rgba(106,90,138,0.4)');
        if (T.boss) glow(x, y - 12, 40, 'rgba(107,31,36,0.35)');
        drawFoe(type, x, fy, e.face || -1, { t: wt });
        break; }
    }
  }
  // darkness closing in around you
  const g = ctx.createRadialGradient(S.x - cx, S.y - cy, 80, S.x - cx, S.y - cy, 300);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  drawBars();
}

// ---------- the fighting: side-on gauntlets ----------
let C = null, bgC = null;
function startCombat(e) {
  const first = e.waves[0][0], isBoss = !!ET[first].boss;
  // remember where your embers will fall if you die: a step back from the foe's post
  let sx = S.x, sy = S.y; const bx = S.x - e.hx, by = S.y - e.hy, bl = Math.hypot(bx, by) || 1;
  if (freeAt(S.x + bx / bl * 26, S.y + by / bl * 26)) { sx += bx / bl * 26; sy += by / bl * 26; }
  C = { src: e, waves: e.waves, wi: -1, ens: [], projs: [], gems: [], parts: [], nums: [], haz: [], t: 0, state: 'fight', timer: 0, waveT: 0,
    boss: null, isBoss, ally: null, shake: 0, stop: 0, slow: 0, red: 0, dark: 0, earned: 0, lv: Z.d.lv, elite: !!e.elite, stain: { x: sx, y: sy },
    plats: isBoss ? [] : PLATS[(e.tx + e.ty) % 3],
    p: { x: 110, y: GY, vx: 0, vy: 0, face: 1, onG: true, stam: 100, res: S.alloc.buff.fury ? 45 : 20, inv: 0, roll: 0, rollCd: 0, rollDir: 1, atk: 0, atkDir: 0, hits: null, cd: 0,
      hurt: 0, streak: 0, ward: 0, stamDelay: 0, coy: 0, jbuf: 0, slam: false, wind: !!S.alloc.buff.wind, drop: 0, walk: 0, dead: false, airDash: false, plat: null } };
  if (isBoss && S.allies.odran && S.summon) C.ally = { x: 60, y: GY, face: 1, cd: 1.5, atk: 0 };
  mode = 'combat'; $('prompt').textContent = ''; makeBg(); sfx('enc'); spawnWave();
  $('bossName').textContent = isBoss ? ET[first].name : '';
}
function makeBg() {
  bgC = document.createElement('canvas'); bgC.width = W; bgC.height = H;
  const g = bgC.getContext('2d'), r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, d = Z.d, seed = C.src.tx * 7 + C.src.ty * 13;
  const bands = d.out ? ['#0d0e12', '#111217', '#15161b', '#191a1f', '#1c1c21'] : ['#08080b', '#0b0b0f', '#0e0e13', '#111116', '#131319'];
  bands.forEach((c, i) => r(0, i * 46, W, 46, c));
  if (d.out) {
    r(360, 40, 22, 22, '#2b2b30'); r(364, 36, 14, 30, '#2b2b30'); r(356, 44, 30, 14, '#2b2b30');
    r(40, 120, 60, 106, '#0e0f13'); r(50, 90, 14, 30, '#0e0f13'); r(80, 100, 12, 20, '#0e0f13'); r(55, 100, 3, 5, '#2a2218');
    for (let i = 0; i < 9; i++) { const x = (hash(i, seed) * W) | 0, h = 60 + (hash(i + 5, seed) * 70 | 0); r(x, GY - h, 3, h, '#0a0b0c'); r(x - 8, GY - h + 10, 10, 2, '#0a0b0c'); r(x + 2, GY - h + 22, 12, 2, '#0a0b0c'); r(x - 5, GY - h + 34, 6, 2, '#0a0b0c'); }
  } else {
    for (let x = 30; x < W; x += 110) { r(x, 30, 18, GY - 30, '#101015'); r(x - 3, 30, 24, 6, '#15151b'); r(x - 3, GY - 8, 24, 8, '#15151b'); }
    for (let x = 85; x < W; x += 110) { r(x, 70, 18, 60, '#17171d'); r(x + 3, 64, 12, 6, '#17171d'); r(x + 8, 70, 2, 60, '#0b0b0f'); r(x, 98, 18, 2, '#0b0b0f'); }
    if (Z.id === 'throne') { r(215, 110, 50, 116, '#0c0c10'); r(225, 80, 30, 30, '#0c0c10'); r(205, 170, 70, 56, '#0c0c10'); }
  }
  r(0, GY, W, H - GY, '#19181b'); r(0, GY, W, 2, '#3a3840'); r(0, GY + 2, W, 1, '#26252b');
  for (let x = 0; x < W; x += 24) { r(x + (hash(x, seed) * 8 | 0), GY + 8, 10, 1, '#121114'); r(x + 12, GY + 20, 8, 1, '#121114'); r(x + 4, GY + 32, 12, 1, '#121114'); }
  for (const pl of C.plats) { r(pl.x, pl.y, pl.w, 5, '#2c2b31'); r(pl.x, pl.y, pl.w, 1, '#4a4852'); r(pl.x + 2, pl.y + 5, pl.w - 4, 2, '#18171b'); }
}
function spawnWave() {
  C.wi++; const list = C.waves[C.wi], p = C.p; let nPlat = 0;
  list.forEach((type, i) => {
    const T = ET[type], far = p.x > W / 2 ? -1 : 1, side = i % 2 ? -far : far;
    let x = side > 0 ? W - 36 - ((i / 2) | 0) * 30 : 36 + ((i / 2) | 0) * 30;
    if (Math.abs(x - p.x) < 80) x = clamp(p.x + far * 130, 20, W - 20);
    let y = GY, plat = null;
    if (T.fly) y = GY - 66 - rnd(30);
    if (type === 'archer' && C.plats.length && nPlat < C.plats.length) { plat = C.plats[nPlat++]; if (Math.abs(plat.x + plat.w / 2 - p.x) < 60 && C.plats.length > nPlat) plat = C.plats[nPlat++]; x = plat.x + plat.w / 2; y = plat.y; }
    if (T.boss) x = 360;
    let hp = T.hp * (T.boss ? 1 : LV_HP[C.lv] * (C.elite ? 1.2 : 1)) * (1 + 0.5 * S.ng);
    if (T.boss && C.ally) hp *= 1.25;
    const e = { type, T, x, y, gy: y, vx: 0, vy: 0, w: T.w, h: T.h, hp, maxHp: hp, face: x < p.x ? 1 : -1, state: 'spawn', t: T.boss ? 1.5 : 0.6, cd: rnd(0.3, 1.1), flash: 0, stun: 0,
      burn: 0, burnDps: 0, chill: 0, bleed: 0, dmg: LV_DMG[C.lv] * (1 + 0.3 * S.ng), last: '', phase: 1, alpha: 1, tm: 1, plat, side: i % 2 ? 1 : -1, ph: rnd(6), dead: false, inv: false, tok: null, tele: null };
    if (T.boss) C.boss = e;
    C.ens.push(e);
  });
}
function spark(x, y, c, n, sp) { for (let i = 0; i < (n || 1); i++) C.parts.push({ x, y, vx: rnd(-1, 1) * (sp || 70), vy: rnd(-1, 0.4) * (sp || 70), life: rnd(0.2, 0.5), c, g: 260 }); }
function num(x, y, n, c) { C.nums.push({ x: x + rnd(-4, 4), y, n, c: c || '#cfc9b8', life: 0.7 }); }
function gem(x, y) { C.gems.push({ x, y, vx: rnd(-50, 50), vy: rnd(-170, -90), life: 10 }); }
function shock(x, dir, dmg) { C.projs.push({ kind: 'shock', x, y: GY - 7, vx: dir * 190, vy: 0, w: 12, h: 14, dmg, life: 1.7, tok: {}, foe: true }); }

function hurtE(e, d, o) {
  o = o || {};
  if (e.dead || e.inv || e.state === 'spawn') return false;
  const p = C.p, s = st();
  if (e.type === 'knight' && e.state === 'idle' && !o.ability && Math.sign(p.x - e.x) === e.face) { d *= 0.3; sfx('tink'); spark(e.x + e.face * 7, e.y - 12, '#9aa0ae', 3); }
  if (e.chill > 0) d *= 1.18;
  e.hp -= d; e.flash = 0.1; num(e.x, e.y - e.h - 8, Math.max(1, Math.round(d)));
  spark(e.x, e.y - e.h / 2, '#6b1f24', 4, 90);
  if (!e.T.poise) { e.stun = 0.18; e.vx = (o.dir || Math.sign(e.x - p.x) || 1) * 90; e.state = 'rec'; e.t = 0.28; e.tele = null; }
  if (o.sword) {
    p.streak++; p.res = Math.min(100, p.res + 8 * (S.alloc.buff.fury ? 1.5 : 1));
    if (Math.random() < 0.08 || p.streak % 5 === 0) gem(e.x, e.y - e.h / 2);
    const a = S.affinity;
    if (a === 'fire') { e.burn = 3; e.burnDps = s.dmg * 0.3; }
    if (a === 'frost') e.chill = 2.5;
    if (a === 'bleed' && ++e.bleed >= 5) { e.bleed = 0; const b = e.maxHp * (e.T.boss ? 0.05 : 0.14) + 10; e.hp -= b; num(e.x, e.y - e.h - 16, Math.round(b), '#b0413e'); spark(e.x, e.y - e.h / 2, '#8a2a30', 14, 130); }
  }
  C.stop = Math.max(C.stop, o.big ? 0.09 : 0.05); C.shake = Math.max(C.shake, o.big ? 0.3 : 0.12); sfx('hit');
  if (e.hp <= 0) killE(e);
  return true;
}
function killE(e) {
  if (e.dead) return; e.dead = true;
  C.earned += Math.round(e.T.emb * (1 + 0.5 * S.ng) * (C.elite ? 1.3 : 1)); S.kills++;
  const n = e.T.boss ? 8 : (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0);
  for (let i = 0; i < n; i++) gem(e.x + rnd(-8, 8), e.y - e.h / 2);
  spark(e.x, e.y - e.h / 2, '#8a8577', 12, 110); spark(e.x, e.y - e.h / 2, '#6b1f24', 8, 80); sfx('kill');
  if (e === C.boss) { C.slow = 1.3; C.stop = 0.25; C.shake = 0.7; C.projs = C.projs.filter(q => !q.foe); C.haz = []; spark(e.x, e.y - e.h / 2, '#b8a66a', 40, 160); }
}
function hurtP(d, tok, kdir) {
  const p = C.p;
  if (p.dead || C.state !== 'fight') return false;
  if (p.inv > 0) { if (p.roll > 0 && tok && !tok.pd) { tok.pd = 1; perfect(); } return false; }
  if (p.ward > 0) { riposte(); return false; }
  d = Math.max(1, Math.round(d * st().take)); S.hp -= d;
  p.inv = 0.9; p.hurt = 0.28; p.vx = (kdir || 1) * 150; p.vy = -140; p.onG = false; p.streak = 0; p.atk = 0; p.slam = false; p.roll = 0;
  C.shake = 0.35; C.stop = 0.1; C.red = 0.4; sfx('hurt'); num(p.x, p.y - 30, d, '#b0413e'); spark(p.x, p.y - 10, '#7a242a', 8, 100);
  if (S.hp <= 0) { if (p.wind) { p.wind = false; S.hp = 1; toast('Second Wind!'); } else { S.hp = 0; die(); } }
  return true;
}
function perfect() {
  const p = C.p; gem(p.x, p.y - 14); p.res = Math.min(100, p.res + 15); p.stam = Math.min(100, p.stam + 15); C.slow = Math.max(C.slow, 0.3); sfx('perfect');
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; C.parts.push({ x: p.x, y: p.y - 10, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3, c: '#cfc9b8', g: 0 }); }
}
function riposte() {
  const p = C.p, s = st(); p.ward = 0; p.inv = 0.5; p.stam = 100; p.res = Math.min(100, p.res + 12); C.slow = Math.max(C.slow, 0.25); sfx('perfect'); sfx('slam');
  for (const e of C.ens) if (Math.abs(e.x - p.x) < 66 + e.w / 2 && Math.abs((e.y - e.h / 2) - (p.y - 9)) < 50) hurtE(e, s.dmg * 3, { ability: 1, big: 1 });
  if (S.alloc.mut.ward) heal(12);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; C.parts.push({ x: p.x, y: p.y - 10, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, life: 0.3, c: '#8b7fb0', g: 0 }); }
}
function die() { const p = C.p; p.dead = true; C.state = 'dead'; C.timer = 2.6; C.slow = 0.8; sfx('death'); banner('YOU FELL', S.embers > 0 ? 'Your embers lie where you dropped.' : '', true, 2.4); }
function useAb(i) {
  const id = S.slots[i], p = C.p; if (!id) return;
  const A = ABIL[id], s = st(), mut = !!S.alloc.mut[id];
  if (p.res < A.cost) { sfx('deny'); return; }
  p.res -= A.cost; p.atk = 0; sfx('ability');
  if (id === 'wave') C.projs.push({ kind: 'wave', x: p.x + p.face * 10, y: p.y - 13, vx: p.face * 270, vy: 0, w: mut ? 20 : 14, h: mut ? 34 : 22, dmg: s.dmg * (mut ? 2.2 : 1.6), life: 1.3, hit: new Set(), pierce: mut });
  if (id === 'step') {
    const ox = p.x, nx = clamp(p.x + p.face * 105, 10, W - 10); let g = 0;
    for (const e of C.ens) if (e.x > Math.min(ox, nx) - 12 && e.x < Math.max(ox, nx) + 12 && Math.abs((e.y - e.h / 2) - (p.y - 9)) < 46 && hurtE(e, s.dmg * (mut ? 2.4 : 1.3), { ability: 1, big: mut }) && mut && g++ < 2) gem(e.x, e.y - e.h / 2);
    for (let x = ox; Math.abs(x - nx) > 8; x += p.face * 8) C.parts.push({ x, y: p.y - 10, vx: 0, vy: -10, life: 0.35, c: '#3b2f4a', g: 0, big: 1 });
    p.x = nx; p.inv = Math.max(p.inv, 0.35); p.vy = Math.min(p.vy, 0);
  }
  if (id === 'slam') { if (!p.onG) { p.slam = true; p.vy = 520; p.inv = Math.max(p.inv, 0.25); } else slamBlast(); }
  if (id === 'ward') { p.ward = mut ? 0.8 : 0.5; }
}
function slamBlast() {
  const p = C.p, s = st();
  for (const e of C.ens) if (Math.abs(e.x - p.x) < 58 + e.w / 2 && Math.abs((e.y - e.h / 2) - (p.y - 9)) < 48) hurtE(e, s.dmg * 2.3, { ability: 1, big: 1 });
  C.shake = 0.4; sfx('slam'); for (let i = -5; i <= 5; i++) C.parts.push({ x: p.x + i * 10, y: p.y - 2, vx: i * 14, vy: -rnd(60, 130), life: 0.4, c: '#55525c', g: 300 });
  if (S.alloc.mut.slam) for (const d of [-1, 1]) C.projs.push({ kind: 'quake', x: p.x + d * 10, y: GY - 8, vx: d * 230, vy: 0, w: 14, h: 16, dmg: s.dmg * 1.5, life: 0.85, hit: new Set(), pierce: 1 });
}
function updPlayer(dt) {
  const p = C.p, s = st(), ax = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  p.inv = Math.max(0, p.inv - dt); p.cd -= dt; p.rollCd -= dt; p.jbuf -= dt; p.coy -= dt; p.drop -= dt;
  if (p.stamDelay > 0) p.stamDelay -= dt; else p.stam = Math.min(100, p.stam + 48 * dt);
  if (p.dead) { p.vy += 900 * dt; p.y = Math.min(GY, p.y + p.vy * dt); p.x = clamp(p.x + p.vx * dt, 8, W - 8); p.vx *= 0.9; return; }
  const busy = p.hurt > 0 || p.roll > 0 || p.ward > 0 || p.slam;
  if (p.hurt > 0) p.hurt -= dt;
  else if (p.roll > 0) { p.roll -= dt; p.vx = p.rollDir * s.spd * 2.05; }
  else if (p.ward > 0) { p.ward -= dt; p.vx = 0; }
  else if (p.slam) p.vx = 0;
  else { p.vx = ax * s.spd * (p.atk > 0 && p.onG ? 0.45 : 1); if (ax && p.atk <= 0) p.face = ax; }
  if (!busy) {
    if (hit.jump) p.jbuf = 0.12;
    if (p.jbuf > 0 && (p.onG || p.coy > 0)) {
      if (held.down && p.plat) { p.drop = 0.25; p.onG = false; } else { p.vy = -305; p.onG = false; sfx('jump'); }
      p.jbuf = 0; p.coy = 0;
    }
    if (!held.jump && p.vy < -110) p.vy = -110;
    if (hit.attack && p.cd <= 0 && p.stam > 0) { p.atk = 0.24; p.cd = 0.33; p.atkDir = held.up ? 1 : (held.down && !p.onG ? 2 : 0); p.hits = new Set(); p.stam -= 12; p.stamDelay = 0.55; sfx('slash'); }
    if (hit.dodge && p.rollCd <= 0 && p.stam > 0 && (p.onG || !p.airDash)) {
      p.roll = 0.3; p.rollCd = 0.5; p.rollDir = ax || p.face; p.face = p.rollDir; p.inv = Math.max(p.inv, s.ifr); p.stam -= s.rollCost; p.stamDelay = 0.6; p.atk = 0;
      if (!p.onG) p.airDash = true; sfx('roll');
    }
    if (hit.ab1) useAb(0); if (hit.ab2) useAb(1);
  }
  if (p.stam < 0) p.stam = 0;
  if (p.roll > 0 && !p.onG) p.vy = 0; else p.vy = Math.min(540, p.vy + 900 * dt);
  p.x = clamp(p.x + p.vx * dt, 8, W - 8);
  const py = p.y; p.y += p.vy * dt; let on = false; p.plat = null;
  if (p.y >= GY) { p.y = GY; on = true; }
  else if (p.vy >= 0 && p.drop <= 0) for (const pl of C.plats) if (p.x > pl.x - 3 && p.x < pl.x + pl.w + 3 && py <= pl.y + 0.01 && p.y >= pl.y) { p.y = pl.y; on = true; p.plat = pl; break; }
  if (on) { if (p.slam) { p.slam = false; slamBlast(); } p.vy = 0; p.coy = 0.09; p.airDash = false; if (ax && !busy) p.walk += dt; else p.walk = 0; }
  p.onG = on;
  if (p.atk > 0) {
    p.atk -= dt; const el = 0.24 - p.atk;
    if (el > 0.03 && el < 0.17) {
      let bx, by, bw, bh;
      if (p.atkDir === 1) { bx = p.x - 15; by = p.y - 52; bw = 30; bh = 34; }
      else if (p.atkDir === 2) { bx = p.x - 14; by = p.y - 6; bw = 28; bh = 30; }
      else { bx = p.face > 0 ? p.x - 2 : p.x - 37; by = p.y - 27; bw = 39; bh = 29; }
      for (const e of C.ens) {
        if (p.hits.has(e) || !overlap(bx, by, bw, bh, e.x - e.w / 2, e.y - e.h, e.w, e.h)) continue;
        p.hits.add(e);
        if (hurtE(e, s.dmg, { sword: 1, dir: p.atkDir ? 0 : p.face }) && p.atkDir === 2) { p.vy = -250; p.airDash = false; }
      }
      for (const q of C.projs) if (q.foe && (q.kind === 'arrow' || q.kind === 'orb') && !(q.wait > 0) && overlap(bx, by, bw, bh, q.x - q.w / 2, q.y - q.h / 2, q.w, q.h)) { q.life = 0; spark(q.x, q.y, '#cfc9b8', 4); sfx('tink'); p.res = Math.min(100, p.res + 3); }
    }
  }
}
// --- how foes think. Every attack starts with a wind-up (a "!" warning) so it can be dodged. ---
function hitP(x, y, w, h, d, e, kdir) {
  const p = C.p;
  if (x < p.x + 5 && x + w > p.x - 5 && y < p.y && y + h > p.y - 18) return hurtP(d * e.dmg, e.tok, kdir || Math.sign(p.x - e.x) || 1);
  return false;
}
const front = (e, reach, hgt) => [e.face > 0 ? e.x : e.x - reach, e.y - hgt, reach, hgt];
function wind(e, t, tele) { e.state = 'wind'; e.t = t * e.tm; e.tok = {}; e.tele = tele || null; }
function rec(e, t) { e.state = 'rec'; e.t = t; e.tele = null; e.vx = 0; }
const AI = {
  husk(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': e.face = dx > 0 ? 1 : -1; if (ad > 24) e.x += e.face * 46 * dt; else wind(e, 0.45, { r: 26 }); break;
      case 'wind': if ((e.t -= dt) <= 0) { e.state = 'atk'; e.t = 0.16; e.vx = e.face * 130; sfx('swing'); } break;
      case 'atk': e.x += e.vx * dt; hitP(...front(e, 24, 20), 16, e); if ((e.t -= dt) <= 0) rec(e, 0.55); break;
      case 'rec': if ((e.t -= dt) <= 0) e.state = 'idle'; break;
    }
  },
  archer(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': e.face = dx > 0 ? 1 : -1; e.cd -= dt;
        if (ad < 80 && !e.plat) { const nx = e.x - e.face * 40 * dt; if (nx > 14 && nx < W - 14) e.x = nx; }
        if (e.cd <= 0) wind(e, 0.7); break;
      case 'wind': e.t -= dt; if (e.t > 0.15) { e.face = dx > 0 ? 1 : -1; e.aim = Math.atan2((p.y - 10) - (e.y - 12), dx); }
        if (e.t <= 0) { C.projs.push({ kind: 'arrow', x: e.x + e.face * 6, y: e.y - 12, vx: Math.cos(e.aim) * 250, vy: Math.sin(e.aim) * 250, w: 8, h: 4, dmg: 14 * e.dmg, life: 3, tok: {}, foe: true }); sfx('swing'); rec(e, 0.4); e.cd = rnd(1.4, 2.2); }
        break;
      case 'rec': if ((e.t -= dt) <= 0) e.state = 'idle'; break;
    }
  },
  hound(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': e.face = dx > 0 ? 1 : -1; if (ad > 85) e.x += e.face * 100 * dt; else wind(e, 0.38, { r: 90 }); break;
      case 'wind': if ((e.t -= dt) <= 0) { e.state = 'atk'; e.vx = e.face * clamp(ad * 2.2, 150, 260); e.vy = -200; e.y -= 1; sfx('swing'); } break;
      case 'atk': e.vy += 700 * dt; e.x += e.vx * dt; e.y += e.vy * dt; hitP(e.x - 8, e.y - 10, 16, 10, 18, e, Math.sign(e.vx));
        if (e.x < 12 || e.x > W - 12) e.vx = 0;
        if (e.y >= GY) { e.y = GY; e.vy = 0; rec(e, 0.6); } break;
      case 'rec': if ((e.t -= dt) <= 0) e.state = 'idle'; break;
    }
  },
  knight(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': e.face = dx > 0 ? 1 : -1; e.cd -= dt;
        if (ad > 60) e.x += e.face * 34 * dt;
        else if (ad > 34) { if (e.cd <= 0) { e.atk = 'thrust'; wind(e, 0.5, { r: 60 }); } else e.x += e.face * 34 * dt; }
        else { e.atk = 'smash'; wind(e, 0.7, { r: 38 }); }
        break;
      case 'wind': if ((e.t -= dt) <= 0) { e.state = 'atk'; if (e.atk === 'thrust') { e.t = 0.2; e.vx = e.face * 190; } else { e.t = 0.14; e.vx = 0; C.shake = Math.max(C.shake, 0.15); } sfx('swing'); } break;
      case 'atk': e.x += e.vx * dt;
        if (e.atk === 'thrust') hitP(...front(e, 30, 20), 24, e); else hitP(...front(e, 38, 34), 30, e);
        if ((e.t -= dt) <= 0) { rec(e, e.atk === 'thrust' ? 0.7 : 0.85); e.cd = 1.5; } break;
      case 'rec': if ((e.t -= dt) <= 0) e.state = 'idle'; break;
    }
  },
  wraith(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': { e.face = dx > 0 ? 1 : -1; e.ph += dt; e.cd -= dt;
        const tx = clamp(p.x + e.side * 85, 16, W - 16), ty = GY - 78 + Math.sin(e.ph * 2) * 10, vx = tx - e.x, vy = ty - e.y, d = Math.hypot(vx, vy);
        if (d > 3) { e.x += vx / d * 75 * dt; e.y += vy / d * 75 * dt; }
        if (e.cd <= 0 && d < 50) wind(e, 0.5); break; }
      case 'wind': if ((e.t -= dt) <= 0) { const vx = p.x - e.x, vy = (p.y - 4) - e.y, d = Math.hypot(vx, vy) || 1; e.ax = vx / d; e.ay = vy / d; e.state = 'atk'; e.t = 0.55; sfx('swing'); } break;
      case 'atk': e.x += e.ax * 270 * dt; e.y += e.ay * 270 * dt; if (e.y > GY) { e.y = GY; e.ay = -Math.abs(e.ay) * 0.5; }
        hitP(e.x - 6, e.y - 16, 12, 16, 17, e, Math.sign(e.ax));
        if ((e.t -= dt) <= 0) { rec(e, 0.7); e.side *= -1; } break;
      case 'rec': e.y -= 40 * dt; if ((e.t -= dt) <= 0) { e.state = 'idle'; e.cd = rnd(1, 2); } break;
    }
    e.y = clamp(e.y, 40, GY);
  },
  brute(e, dt, p, dx, ad) {
    switch (e.state) {
      case 'idle': e.face = dx > 0 ? 1 : -1; e.cd -= dt;
        if (e.cd > 0) { if (ad > 40) e.x += e.face * 38 * dt; break; }
        if (ad < 52) { e.atk = 'cleave'; wind(e, 0.6, { r: 48 }); } else if (Math.random() < 0.5) { e.atk = 'charge'; wind(e, 0.75, { r: 400 }); } else { e.atk = 'jump'; wind(e, 0.55); }
        break;
      case 'wind': if ((e.t -= dt) <= 0) { e.state = 'atk'; sfx('swing');
        if (e.atk === 'cleave') e.t = 0.15; else if (e.atk === 'charge') { e.t = 1.3; e.vx = e.face * 270; } else { e.t = 3; e.vy = -330; e.vx = clamp(dx / 0.73, -260, 260); } } break;
      case 'atk':
        if (e.atk === 'cleave') { hitP(...front(e, 48, 40), 32, e); if ((e.t -= dt) <= 0) rec(e, 0.75); }
        else if (e.atk === 'charge') { e.x += e.vx * dt; e.t -= dt; hitP(e.x - 12, e.y - 30, 24, 30, 30, e, Math.sign(e.vx)); if (e.x <= 16 || e.x >= W - 16 || e.t <= 0) { rec(e, 1.1); C.shake = 0.25; } }
        else { e.vy += 900 * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.y >= GY && e.vy > 0) { e.y = GY; e.vy = 0; hitP(e.x - 22, GY - 20, 44, 20, 28, e); shock(e.x, -1, 22 * e.dmg); shock(e.x, 1, 22 * e.dmg); C.shake = 0.35; sfx('slam'); rec(e, 0.85); } }
        break;
      case 'rec': if ((e.t -= dt) <= 0) { e.state = 'idle'; e.cd = rnd(0.5, 0.9); } break;
    }
  },
  warden(e, dt, p, dx, ad) {
    if (e.phase === 1 && e.hp < e.maxHp * 0.5 && (e.state === 'idle' || e.state === 'rec')) { e.phase = 2; e.state = 'roar'; e.t = 1.3; e.inv = true; e.tm = 0.8; e.tele = null; sfx('roar'); C.shake = 0.7; p.vx = -e.face * 200; banner('', 'The Gatewarden roars. He will not yield the gate.', true, 2); return; }
    switch (e.state) {
      case 'roar': if ((e.t -= dt) <= 0) { e.inv = false; e.state = 'idle'; e.cd = 0.3; } if (Math.random() < 0.5) spark(e.x + rnd(-12, 12), e.y - rnd(40), '#b5672e', 1, 40); break;
      case 'idle': { e.face = dx > 0 ? 1 : -1; e.cd -= dt; if (ad > 46) e.x += e.face * (e.phase === 2 ? 54 : 40) * dt;
        if (e.cd > 0) break;
        const opts = ad < 75 ? ['sweep', 'over'] : ['charge', 'over']; if (e.phase === 2) opts.push('leap', ad < 75 ? 'sweep' : 'leap');
        let a = pick(opts); if (a === e.last) a = pick(opts); e.last = a; e.atk = a; e.combo = 0;
        wind(e, { sweep: 0.6, over: 0.8, charge: 0.7, leap: 0.5 }[a], { r: { sweep: 64, over: 54, charge: 400, leap: 0 }[a] }); break; }
      case 'wind': if ((e.t -= dt) <= 0) { e.state = 'atk'; sfx('swing');
        if (e.atk === 'sweep') e.t = 0.16;
        else if (e.atk === 'over') { e.t = 0.14; C.shake = 0.3; sfx('slam'); shock(e.x + e.face * 44, e.face, 22 * e.dmg); }
        else if (e.atk === 'charge') { e.t = 1.1; e.vx = e.face * 300; }
        else { e.t = 3; e.vy = -340; e.vx = clamp(dx / 0.755, -300, 300); } } break;
      case 'atk':
        if (e.atk === 'sweep') { hitP(...front(e, 64, 18), 26, e); if ((e.t -= dt) <= 0) { if (e.phase === 2 && !e.combo) { e.combo = 1; e.atk = 'over'; e.face = dx > 0 ? 1 : -1; wind(e, 0.55, { r: 54 }); } else rec(e, 0.65); } }
        else if (e.atk === 'over') { hitP(...front(e, 54, 46), 32, e); if ((e.t -= dt) <= 0) rec(e, 0.85); }
        else if (e.atk === 'charge') { e.x += e.vx * dt; e.t -= dt; hitP(e.x - 12, e.y - 38, 24, 38, 28, e, Math.sign(e.vx)); if (e.x <= 18 || e.x >= W - 18 || e.t <= 0) { rec(e, 0.95); C.shake = 0.25; } }
        else { e.vy += 900 * dt; e.x += e.vx * dt; e.y += e.vy * dt; if (e.y >= GY && e.vy > 0) { e.y = GY; e.vy = 0; hitP(e.x - 26, GY - 22, 52, 22, 30, e); shock(e.x, -1, 22 * e.dmg); shock(e.x, 1, 22 * e.dmg); C.shake = 0.4; sfx('slam'); rec(e, 0.8); } }
        break;
      case 'rec': if ((e.t -= dt) <= 0) { e.state = 'idle'; e.cd = rnd(0.35, 0.8) * e.tm; } break;
    }
  },
  king(e, dt, p, dx, ad) {
    if (e.phase === 1 && e.hp < e.maxHp * 0.5 && (e.state === 'idle' || e.state === 'rec')) { e.phase = 2; e.state = 'roar'; e.t = 1.6; e.inv = true; e.tm = 0.82; e.tele = null; e.alpha = 1; sfx('roar'); C.shake = 0.8; C.dark = 1; C.projs = C.projs.filter(q => !q.foe); C.haz = []; banner('', 'The crown burns black. The Hollow King rises again.', true, 2.2); return; }
    switch (e.state) {
      case 'roar': if ((e.t -= dt) <= 0) { e.inv = false; e.state = 'idle'; e.cd = 0.4; } if (Math.random() < 0.6) spark(e.x + rnd(-14, 14), e.y - rnd(40), '#3b2f4a', 1, 50); break;
      case 'idle': { e.face = dx > 0 ? 1 : -1; e.cd -= dt; e.alpha = 1;
        const dir = ad > 110 ? e.face : ad < 70 ? -e.face : 0; e.x += dir * 45 * dt;
        if (e.cd > 0) break;
        const opts = ['tslash', 'orbs', 'rain']; if (e.phase === 2) opts.push('nova', 'tslash');
        let a = pick(opts); if (a === e.last) a = pick(opts); e.last = a; e.atk = a;
        if (a === 'tslash') { e.chain = e.phase === 2 ? 3 : 1; e.state = 'vanish'; e.t = 0.35; e.inv = true; }
        else if (a === 'nova') wind(e, 0.9, { nova: 72 }); else wind(e, a === 'orbs' ? 0.6 : 0.5);
        break; }
      case 'vanish': e.t -= dt; e.alpha = clamp(e.t / 0.3, 0, 1);
        if (e.t <= 0) { const side = Math.random() < 0.5 ? -1 : 1; let nx = p.x + side * 36; if (nx < 20 || nx > W - 20) nx = p.x - side * 36; e.x = nx; e.face = p.x > e.x ? 1 : -1; e.alpha = 1; e.inv = false; wind(e, 0.46, { r: 48 }); spark(e.x, e.y - 18, '#3b2f4a', 10, 80); }
        break;
      case 'wind': if ((e.t -= dt) <= 0) {
        if (e.atk === 'tslash') { e.state = 'atk'; e.t = 0.14; sfx('slash'); }
        else if (e.atk === 'orbs') { const n = e.phase === 2 ? 5 : 3; for (let i = 0; i < n; i++) C.projs.push({ kind: 'orb', x: e.x + (i - (n - 1) / 2) * 18, y: e.y - 56 + Math.abs(i - (n - 1) / 2) * 5, vx: 0, vy: 0, w: 8, h: 8, dmg: 17 * e.dmg, life: 7, wait: 0.4 + i * 0.32, tok: {}, foe: true }); sfx('ability'); rec(e, 1.1); }
        else if (e.atk === 'rain') { const n = e.phase === 2 ? 7 : 5; for (let i = 0; i < n; i++) C.haz.push({ x: i === 0 ? p.x : clamp(p.x + rnd(-150, 150), 12, W - 12), t: 0.8 + i * 0.13, dmg: 26 * e.dmg, tok: {}, life: 0.18 }); sfx('ability'); rec(e, 1.2); }
        else { e.state = 'atk'; e.t = 0.18; C.shake = 0.5; sfx('slam'); shock(e.x, -1, 20 * e.dmg); shock(e.x, 1, 20 * e.dmg); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; C.parts.push({ x: e.x, y: e.y - 18, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 0.3, c: '#6a5a8a', g: 0 }); } }
      } break;
      case 'atk':
        if (e.atk === 'tslash') { hitP(...front(e, 48, 36), 27, e); if ((e.t -= dt) <= 0) { if (--e.chain > 0) { e.state = 'vanish'; e.t = 0.3; e.inv = true; e.tele = null; } else rec(e, e.phase === 2 ? 0.8 : 0.65); } }
        else { if (Math.hypot(p.x - e.x, (p.y - 9) - (e.y - 18)) < 72) hurtP(30 * e.dmg, e.tok, Math.sign(p.x - e.x) || 1); if ((e.t -= dt) <= 0) rec(e, 0.9); }
        break;
      case 'rec': if ((e.t -= dt) <= 0) { e.state = 'idle'; e.cd = rnd(0.5, 0.9) * e.tm; } break;
    }
  }
};
function updEnemy(e, dt) {
  if (e.flash > 0) e.flash -= dt;
  if (e.chill > 0) { e.chill -= dt; dt *= 0.72; }
  if (e.burn > 0) { e.burn -= dt; e.hp -= e.burnDps * dt; if (Math.random() < dt * 8) spark(e.x + rnd(-4, 4), e.y - rnd(e.h), '#b5672e', 1, 30); if (e.hp <= 0) { killE(e); return; } }
  if (e.state === 'spawn') { e.t -= dt; if (e.t <= 0) e.state = 'idle'; return; }
  if (!e.T.fly && e.state !== 'atk' && e.y < e.gy) { e.vy = (e.vy || 0) + 700 * dt; e.y = Math.min(e.gy, e.y + e.vy * dt); if (e.y >= e.gy) e.vy = 0; }
  if (e.stun > 0) { e.stun -= dt; e.x = clamp(e.x + e.vx * dt, 10, W - 10); e.vx *= 0.85; return; }
  const p = C.p, dx = p.x - e.x;
  AI[e.type](e, dt, p, dx, Math.abs(dx));
  e.x = clamp(e.x, 10, W - 10);
  if (e.plat) e.x = clamp(e.x, e.plat.x + 4, e.plat.x + e.plat.w - 4);
}
function updCombat(rdt) {
  if (hit.pause && C.state === 'fight') { pauseMenu(); return; }
  S.time += rdt; C.shake = Math.max(0, C.shake - rdt); C.red = Math.max(0, C.red - rdt);
  if (C.stop > 0) { C.stop -= rdt; return; }
  let dt = rdt; if (C.slow > 0) { C.slow -= rdt; dt *= 0.35; }
  C.t += dt;
  updPlayer(dt);
  const p = C.p;
  if (C.state === 'fight') {
    for (const e of C.ens) if (!e.dead) updEnemy(e, dt);
    C.ens = C.ens.filter(e => !e.dead);
    const a = C.ally, b = C.boss;
    if (a && b && !b.dead) { const dx = b.x - a.x; a.face = dx > 0 ? 1 : -1; a.cd -= dt; a.atk -= dt; if (Math.abs(dx) > 30) a.x += a.face * 52 * dt; else if (a.cd <= 0 && b.state !== 'spawn') { a.cd = 1.4; a.atk = 0.2; if (!b.inv) { b.hp -= 9 * (1 + 0.12 * S.sword); b.flash = 0.08; spark(b.x, b.y - b.h / 2, '#6b1f24', 3); sfx('hit'); if (b.hp <= 0) killE(b); } } }
    for (const h of C.haz) { h.t -= dt; if (h.t <= 0) { if (!h.fired) { h.fired = 1; sfx('swing'); } h.life -= dt; if (Math.abs(p.x - h.x) < 10) hurtP(h.dmg, h.tok, p.x < h.x ? -1 : 1); } }
    C.haz = C.haz.filter(h => h.life > 0);
    if (!C.ens.length && C.state === 'fight') {
      if (C.wi < C.waves.length - 1) { C.waveT += dt; if (C.waveT > 0.9) { C.waveT = 0; spawnWave(); } }
      else { C.state = 'won'; C.timer = C.isBoss ? 3.6 : 1.3; if (C.isBoss) { banner('THE DARK YIELDS', ET[C.waves[0][0]].name + ' is no more.', false, 3.2); sfx('victory'); $('bossName').textContent = ''; } }
    }
  } else { C.timer -= rdt; if (C.timer <= 0) { if (C.state === 'won') endCombat(); else respawn(); return; } }
  for (const q of C.projs) {
    if (q.wait > 0) { q.wait -= dt; if (q.wait <= 0) { const vx = p.x - q.x, vy = (p.y - 9) - q.y, d = Math.hypot(vx, vy) || 1; q.vx = vx / d * 185; q.vy = vy / d * 185; } continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
    if (q.x < -20 || q.x > W + 20 || (q.y > GY + 2 && (q.kind === 'arrow' || q.kind === 'orb'))) q.life = 0;
    if (q.foe) { if (overlap(q.x - q.w / 2, q.y - q.h / 2, q.w, q.h, p.x - 5, p.y - 18, 10, 18) && hurtP(q.dmg, q.tok, Math.sign(q.vx) || 1) && q.kind !== 'shock') q.life = 0; }
    else for (const e of C.ens) if (!q.hit.has(e) && overlap(q.x - q.w / 2, q.y - q.h / 2, q.w, q.h, e.x - e.w / 2, e.y - e.h, e.w, e.h)) { q.hit.add(e); if (hurtE(e, q.dmg, { ability: 1, dir: Math.sign(q.vx) }) && !q.pierce) { q.life = 0; break; } }
  }
  C.projs = C.projs.filter(q => q.life > 0); C.ens = C.ens.filter(e => !e.dead);
  for (const g of C.gems) {
    g.life -= dt; const dx = p.x - g.x, dy = (p.y - 9) - g.y, d = Math.hypot(dx, dy) || 1;
    if (!p.dead && (d < 46 || C.state === 'won')) { g.x += dx / d * 230 * dt; g.y += dy / d * 230 * dt; if (d < 10) { g.life = 0; heal(st().gem); sfx('gem'); spark(p.x, p.y - 10, '#5f9a6e', 4, 50); } }
    else { g.vy += 500 * dt; g.x = clamp(g.x + g.vx * dt, 6, W - 6); g.y += g.vy * dt; if (g.y >= GY - 3) { g.y = GY - 3; g.vy = 0; g.vx *= 0.8; } }
  }
  C.gems = C.gems.filter(g => g.life > 0);
  for (const q of C.parts) { q.life -= dt; q.vy += (q.g || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
  C.parts = C.parts.filter(q => q.life > 0);
  for (const n of C.nums) { n.life -= dt; n.y -= 22 * dt; }
  C.nums = C.nums.filter(n => n.life > 0);
}
function endCombat() {
  const e = C.src, earned = C.earned, rw = e.reward || {};
  S.embers += earned; if (e.once) S.flags[e.fid] = 1; else S.dead[e.fid] = 1;
  C = null; mode = 'world'; worldGrace = 0.6; $('bossName').textContent = '';
  toast('+' + earned + ' embers');
  if (rw.ending) { S.kTotal += rw.kooson || 0; save(); ending(); return; }
  if (rw.kooson) gainKooson(rw.kooson, 'From the ashes of your foe you claim a KOOSON.');
  else if (e.elite) say('', 'The guardians fall. Nearby, a dark seal breaks.');
  save();
}
function respawn() {
  if (S.embers > 0) S.stain = { zone: S.zone, x: C.stain.x, y: C.stain.y, amount: S.embers };
  S.embers = 0; S.deaths++; S.dead = {}; S.hp = st().maxHp;
  C = null; mode = 'world'; $('bossName').textContent = '';
  loadZone(S.rest.zone); S.x = S.rest.x; S.y = S.rest.y; worldGrace = 1; save();
  toast(S.stain ? 'Your embers wait where you fell.' : 'You wake at the brazier.');
}
function drawCombat() {
  const p = C.p;
  ctx.save();
  if (C.shake > 0) ctx.translate(Math.round(rnd(-1, 1) * C.shake * 7), Math.round(rnd(-1, 1) * C.shake * 7));
  ctx.drawImage(bgC, 0, 0);
  if (C.dark) R(0, 0, W, H, 'rgba(20,10,30,0.3)');
  // warnings on the ground: where a blow will land
  for (const e of C.ens) if (e.state === 'wind' && e.tele) {
    const on = Math.sin(C.t * 30) > 0;
    if (e.tele.nova) { ctx.strokeStyle = on ? '#8a2b2f' : '#5a3a6a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(Math.round(e.x), Math.round(e.y - 18), e.tele.nova, 0, 6.283); ctx.stroke(); }
    else if (e.tele.r) { const r = Math.min(e.tele.r, e.face > 0 ? W - e.x : e.x); R(e.face > 0 ? e.x : e.x - r, GY + 1, r, 2, on ? '#8a2b2f' : '#4a1a1e'); }
  }
  for (const h of C.haz) { if (h.t > 0) { R(h.x - 1, 0, 2, GY, Math.sin(C.t * 30) > 0 ? 'rgba(138,43,47,0.5)' : 'rgba(90,58,106,0.35)'); R(h.x - 8, GY + 1, 16, 2, '#8a2b2f'); } else { R(h.x - 3, 0, 6, GY, '#9aa0ae'); R(h.x - 1, 0, 2, GY, '#d8d4c8'); R(h.x - 8, GY - 4, 16, 4, '#6a5a8a'); } }
  for (const e of C.ens) {
    const a = e.state === 'spawn' ? (Math.sin(C.t * 40) > 0 ? 0.3 : 0.7) : 1;
    ctx.globalAlpha = a;
    drawFoe(e.type, e.x, e.y, e.face, { flash: e.flash > 0, state: e.state, t: C.t, alpha: e.alpha * a, phase: e.phase });
    ctx.globalAlpha = 1;
    if (e.type === 'archer' && e.state === 'wind') { ctx.strokeStyle = 'rgba(138,43,47,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(e.x, e.y - 12); ctx.lineTo(e.x + Math.cos(e.aim || 0) * 400, e.y - 12 + Math.sin(e.aim || 0) * 400); ctx.stroke(); }
    if (e.state === 'wind') { const c = e.t < 0.2 ? '#b0413e' : '#c2a04a', ty = e.y - e.h - 16; R(e.x - 2, ty - 1, 4, 10, '#000'); R(e.x - 1, ty, 2, 5, c); R(e.x - 1, ty + 6, 2, 2, c); }
    if (e.chill > 0) R(e.x - 3, e.y - e.h - 5, 2, 2, '#7fa3b3'); if (e.burn > 0) R(e.x + 1, e.y - e.h - 5, 2, 2, '#b5672e');
    if (!e.T.boss && e.hp < e.maxHp) { R(e.x - 8, e.y - e.h - 9, 16, 3, '#000'); R(e.x - 7, e.y - e.h - 8, Math.max(0, Math.round(14 * e.hp / e.maxHp)), 1, '#8a2b2f'); }
  }
  if (C.ally) { const a = C.ally; drawNpc('odran', Math.round(a.x), a.y); if (a.atk > 0) R(a.x + a.face * 6, a.y - 14, a.face * 14, 2, '#cfc9b8'); }
  // you
  if (!(p.inv > 0 && p.roll <= 0 && !p.dead && Math.sin(C.t * 50) > 0)) {
    if (p.dead) { R(p.x - 9, p.y - 5, 18, 5, '#24242d'); R(p.x - 9, p.y - 5, 18, 1, '#4a4a58'); R(p.x + 6, p.y - 7, 6, 6, '#2b2b35'); R(p.x - 13, p.y - 3, 5, 3, '#4f1c21'); }
    else drawKnight(p.x, p.y, p.face, { walk: p.walk, roll: p.roll > 0, t: C.t, atk: p.atk > 0, ward: p.ward > 0, flash: p.hurt > 0 });
  }
  if (p.atk > 0 && !p.dead) {
    const el = (0.24 - p.atk) / 0.24, col = { fire: '#c98a4a', frost: '#9fc0cf', bleed: '#b0484e' }[S.affinity] || '#d8d4c8';
    ctx.globalAlpha = clamp(1.3 - el * 1.3, 0, 1); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath();
    if (p.atkDir === 1) ctx.arc(p.x, p.y - 22, 22, Math.PI * 1.15, Math.PI * 1.85);
    else if (p.atkDir === 2) ctx.arc(p.x, p.y - 2, 20, Math.PI * 0.15, Math.PI * 0.85);
    else if (p.face > 0) ctx.arc(p.x + 6, p.y - 12, 26, -1.0 + el * 0.4, 1.0); else ctx.arc(p.x - 6, p.y - 12, 26, Math.PI - 1.0, Math.PI + 1.0 - el * 0.4);
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const q of C.projs) {
    const x = Math.round(q.x), y = Math.round(q.y);
    if (q.kind === 'arrow') { const a = Math.atan2(q.vy, q.vx); for (let i = 0; i < 8; i++) R(x - Math.cos(a) * i, y - Math.sin(a) * i, 1, 1, i < 2 ? '#cfc9b8' : '#7d6a55'); }
    else if (q.kind === 'shock') { const f = Math.sin(C.t * 40) > 0 ? 0 : 2; R(x - 5, GY - 12 + f, 10, 12 - f, '#55525c'); R(x - 3, GY - 15 + f, 6, 4, '#8a8577'); R(x - 6, GY - 3, 12, 3, '#3a3840'); }
    else if (q.kind === 'orb') { R(x - 3, y - 4, 6, 8, '#6a5a8a'); R(x - 4, y - 3, 8, 6, '#6a5a8a'); R(x - 2, y - 2, 4, 4, '#b9b28c'); if (q.wait > 0) R(x - 1, y - 8, 2, 2, '#b0413e'); }
    else if (q.kind === 'wave') { const f = q.vx > 0 ? 1 : -1, hh = q.h / 2; R(x - 2, y - hh, 4, q.h, '#3b2f4a'); R(x + f * 2, y - hh + 3, 3, q.h - 6, '#6a5a8a'); R(x + f * 4, y - hh + 7, 2, Math.max(2, q.h - 14), '#a99bd0'); }
    else if (q.kind === 'quake') { R(x - 6, GY - 14, 12, 14, '#3b2f4a'); R(x - 4, GY - 18, 8, 6, '#6a5a8a'); }
  }
  for (const g of C.gems) { const x = Math.round(g.x), y = Math.round(g.y), b = g.life < 2 && Math.sin(C.t * 30) > 0; if (!b) { R(x - 1, y - 3, 2, 6, '#5f9a6e'); R(x - 2, y - 2, 4, 4, '#5f9a6e'); R(x - 1, y - 2, 1, 2, '#a9d0b0'); } }
  for (const q of C.parts) R(q.x, q.y, q.big ? 6 : 2, q.big ? 14 : 2, q.c);
  for (const n of C.nums) drawNum(n.n, n.x, Math.round(n.y), n.c);
  ctx.restore();
  if (C.red > 0) R(0, 0, W, H, 'rgba(122,36,42,' + (C.red * 0.6).toFixed(2) + ')');
  const g = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 300); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (S.hp < st().maxHp * 0.3 && !p.dead) { const a = 0.12 + Math.sin(C.t * 6) * 0.06; R(0, 0, W, 3, 'rgba(122,36,42,' + a + ')'); R(0, H - 3, W, 3, 'rgba(122,36,42,' + a + ')'); R(0, 0, 3, H, 'rgba(122,36,42,' + a + ')'); R(W - 3, 0, 3, H, 'rgba(122,36,42,' + a + ')'); }
  drawBars();
  const b = C.boss;
  if (b && !b.dead) { R(89, 249, 302, 7, '#000'); R(90, 250, 300, 5, '#1a1012'); R(90, 250, Math.max(0, Math.round(300 * b.hp / b.maxHp)), 5, '#6b1f24'); R(90, 250, Math.max(0, Math.round(300 * b.hp / b.maxHp)), 1, '#8a2b2f'); R(239, 249, 1, 7, '#000'); }
  if (C.waves.length > 1 && !C.isBoss) for (let i = 0; i < C.waves.length; i++) R(W / 2 - C.waves.length * 4 + i * 8, 10, 5, 5, i < C.wi ? '#3a3840' : i === C.wi ? '#8a2b2f' : '#55525c');
}

// ---------- menus: brazier, koosons, gear, allies, pause, title ----------
function restMenu(sel) {
  const items = [
    { label: 'Koosons  (' + koosLeft() + ' to spend)', desc: 'Spend koosons on great powers. You can take them all back and choose again at any brazier.', fn: () => kooMenu(0) },
    { label: 'Armour, abilities and blade', desc: 'Change your armour, your two abilities and the affinity of your sword.', fn: () => equipMenu(0) }
  ];
  if (S.allies.smith) items.push({ label: 'Brannoch the smith', desc: 'Reforge your straight sword so it cuts deeper.', fn: () => smithMenu() });
  if (S.allies.merchant) items.push({ label: 'Ysolde the peddler', desc: 'Trade embers for armour, abilities and rarer things.', fn: () => shopMenu(0) });
  if (S.allies.odran) items.push({ label: 'Ser Odran: ' + (S.summon ? 'fights beside you against bosses' : 'waits at the brazier'), desc: 'When Odran joins a boss fight he wounds the boss, but the boss has a quarter more life.', fn: () => { S.summon = !S.summon; save(); restMenu(menu.sel); } });
  items.push({ label: 'Leave the brazier', desc: '', fn: closeMenu });
  openMenu({ title: 'BRAZIER', text: 'Your life is restored. Your foes walk again.\n' + statusLine(), items, sel, back: closeMenu });
}
function statusLine() { const s = st(); return 'Life ' + Math.ceil(S.hp) + '/' + s.maxHp + '   Sword +' + S.sword + ' (damage ' + s.dmg.toFixed(1) + ')   Embers ' + S.embers; }
function kooMenu(sel) {
  const left = koosLeft(), a = S.alloc, items = [];
  const buy = (label, desc, owned, fn) => items.push({ label: (owned ? '[x] ' : '[ ] ') + label, desc: desc + (owned ? '\nYou hold this power.' : '\nCosts 1 kooson.'), off: owned || left < 1, fn: () => { fn(); sfx('koo'); save(); kooMenu(menu.sel); } });
  items.push({ label: 'Kooson Blessing  ' + a.vigor + '/' + VIGOR_MAX, desc: 'Makes all of you stronger: +10% damage, +10 life and 6% less damage taken, every level.\nCosts 1 kooson.', off: a.vigor >= VIGOR_MAX || left < 1, fn: () => { a.vigor++; S.hp += 10; sfx('koo'); save(); kooMenu(menu.sel); } });
  for (const id of S.abilities) buy(ABIL[id].mname + '  (changes ' + ABIL[id].name + ')', ABIL[id].mdesc, !!a.mut[id], () => { a.mut[id] = 1; });
  for (const id in AFF) buy(AFF[id].name + '  (sword affinity)', AFF[id].desc + ' Only one affinity can be on your sword at a time.', !!a.aff[id], () => { a.aff[id] = 1; S.affinity = id; });
  for (const id in BUFFS) buy(BUFFS[id].name, BUFFS[id].desc, !!a.buff[id], () => { a.buff[id] = 1; });
  items.push({ label: 'Take back every kooson', desc: 'Undo all your choices and get every kooson back to spend again. Free.', off: spent() < 1, fn: () => { S.alloc = { vigor: 0, mut: {}, aff: {}, buff: {} }; S.affinity = null; S.hp = Math.min(S.hp, st().maxHp); save(); kooMenu(0); } });
  items.push({ label: 'Back', fn: () => restMenu(0) });
  openMenu({ title: 'KOOSONS', text: 'Koosons to spend: ' + left + '   (found so far: ' + S.kTotal + ')', items, sel, back: () => restMenu(0) });
}
function equipMenu(sel) {
  const items = [];
  for (const id of S.armors) items.push({ label: (S.armor === id ? '(o) ' : '( ) ') + 'Armour: ' + ARMORS[id].name, desc: ARMORS[id].desc, fn: () => { S.armor = id; S.hp = Math.min(S.hp, st().maxHp); save(); equipMenu(menu.sel); } });
  for (let i = 0; i < 2; i++) {
    const cur = S.slots[i];
    items.push({ label: 'Ability ' + (i + 1) + ' [' + (i ? 'E / RB' : 'Q / Y') + ']: ' + (cur ? ABIL[cur].name : 'none'), desc: (cur ? ABIL[cur].desc + ' Costs ' + ABIL[cur].cost + ' resolve.' : 'Empty.') + '\nSelect to switch to the next ability you know.',
      fn: () => { const opts = S.abilities.filter(a => a !== S.slots[1 - i]); opts.push(null); S.slots[i] = opts[(opts.indexOf(cur) + 1) % opts.length]; save(); equipMenu(menu.sel); } });
  }
  const affs = Object.keys(S.alloc.aff);
  items.push({ label: 'Sword affinity: ' + (S.affinity ? AFF[S.affinity].name : 'none'), desc: affs.length ? (S.affinity ? AFF[S.affinity].desc : 'A plain blade.') + '\nSelect to switch.' : 'You hold no affinity yet. Spend a kooson to gain one.', off: !affs.length,
    fn: () => { const opts = affs.concat([null]); S.affinity = opts[(opts.indexOf(S.affinity) + 1) % opts.length]; save(); equipMenu(menu.sel); } });
  items.push({ label: 'Back', fn: () => restMenu(1) });
  openMenu({ title: 'ARMOUR AND ABILITIES', text: statusLine(), items, sel, back: () => restMenu(1) });
}
function smithMenu() {
  const n = S.sword, max = n >= SWORD_COST.length, cost = max ? 0 : SWORD_COST[n];
  openMenu({ title: 'BRANNOCH THE SMITH', text: 'Your straight sword is +' + n + '.   Embers: ' + S.embers, sel: 0, back: () => restMenu(0), items: [
    { label: max ? 'Your sword can be made no keener' : 'Reforge to +' + (n + 1) + '  (' + cost + ' embers)', desc: 'Each reforging adds 15% of your base damage.', off: max || S.embers < cost, fn: () => { S.embers -= cost; S.sword++; sfx('chest'); save(); smithMenu(); } },
    { label: 'Back', fn: () => restMenu(0) }] });
}
function shopMenu(sel) {
  const items = SHOP.map(it => { const sold = !!S.sold[it.id] || (ARMORS[it.id] && S.armors.includes(it.id)) || (ABIL[it.id] && S.abilities.includes(it.id));
    return { label: (sold ? '[sold] ' : '') + it.label + '  (' + it.cost + ' embers)', desc: it.desc, off: sold || S.embers < it.cost, fn: () => { S.embers -= it.cost; S.sold[it.id] = 1; it.give(S); sfx('chest'); save(); shopMenu(menu.sel); } }; });
  items.push({ label: 'Back', fn: () => restMenu(0) });
  openMenu({ title: 'YSOLDE THE PEDDLER', text: 'Embers: ' + S.embers, items, sel, back: () => restMenu(0) });
}
const CONTROLS = 'KEYBOARD AND MOUSE\nMove: WASD or arrows     Jump: Space\nCut: J or left mouse     Roll: K, Shift or right mouse\nAbilities: Q and E       Talk / open: E or Enter\nPause: Esc or P          Sound on/off: M\n\nCONTROLLER\nMove: stick or d-pad     Jump / talk: A\nCut: X    Roll: B or RT    Abilities: Y and RB    Pause: Start\n\nHold Up while cutting to strike upward. In the air, hold Down to strike below and bounce.\nOn a ledge, hold Down and press Jump to drop through.';
function controlsMenu(back) { openMenu({ title: 'CONTROLS', text: CONTROLS, items: [{ label: 'Back', fn: back }], back }); }
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
function pauseMenu() {
  const items = [{ label: 'Resume', fn: closeMenu }, { label: 'Controls', fn: () => controlsMenu(pauseMenu) }, { label: 'Sound: ' + (S.mute ? 'off' : 'on'), fn: () => { S.mute = !S.mute; pauseMenu(); } }];
  if (mode === 'world') items.push({ label: 'Save and return to the title', fn: () => { save(); titleMenu(); } });
  const s = st();
  openMenu({ title: 'PAUSED', sel: 0, back: closeMenu, items,
    text: statusLine() + '\nArmour: ' + ARMORS[S.armor].name + '   Affinity: ' + (S.affinity ? AFF[S.affinity].name : 'none') + '\nAbilities: ' + S.slots.map(a => a ? ABIL[a].name : 'none').join(' / ') + '\nKoosons: ' + koosLeft() + ' to spend of ' + S.kTotal + '   Keys: ' + S.keys + '\nDeaths: ' + S.deaths + '   Foes slain: ' + S.kills + '   Time: ' + fmtTime(S.time) + (S.ng ? '   Journey +' + S.ng : '') });
}
function startWorld(fresh) {
  loadZone(S.zone); mode = 'world'; closeMenu(); worldGrace = 1; zoneBanner(Z.d.name);
  if (fresh) say('', ['The Hollow King sits on the Throne of Ash, and the land of Dolmor rots with him.', 'You are the last dark knight. One straight sword. No mercy given, none expected.', 'Take the Ashen Road to the castle. Gather koosons. End him.']);
}
function titleMenu() {
  mode = 'title'; C = null; $('prompt').textContent = ''; $('bossName').textContent = '';
  const sv = loadSave(), items = [];
  if (sv) items.push({ label: 'Continue', desc: 'Pick up where you left off.', fn: () => { S = sv; startWorld(false); } });
  items.push({ label: 'New journey', desc: sv ? 'Start again from the beginning. This wipes your saved journey.' : 'A hard game. You will die. Learn, and come back.', fn: () => {
    if (sv && !titleMenu.sure) { titleMenu.sure = true; toast('Select again to wipe your save and start over.'); return; }
    titleMenu.sure = false; S = newState(); save(); startWorld(true); } });
  items.push({ label: 'Controls', desc: 'Keyboard and mouse, or a controller.', fn: () => controlsMenu(titleMenu) });
  titleMenu.sure = false;
  openMenu({ title: 'DARK KOOSONS', text: 'a dark and unforgiving tale', items, cls: 'title' });
}
function ending() {
  sfx('victory');
  say('', ['The crown rolls across the stone and is still.', 'Ash drifts down through the broken roof. For the first time in an age, the braziers of Dolmor burn clean.', 'You claimed the last KOOSON. The dark knight sheathes the straight sword.'], () => {
    openMenu({ title: 'THE HOLLOW KING IS DEAD', text: 'Time: ' + fmtTime(S.time) + '   Deaths: ' + S.deaths + '   Foes slain: ' + S.kills + '\nKoosons found: ' + S.kTotal + (S.ng ? '   Journey +' + S.ng : ''), items: [
      { label: 'Begin journey +' + (S.ng + 1), desc: 'Start over with your sword, armour, abilities, allies and koosons. Every foe is stronger, and every kooson can be found again.', fn: () => {
        const n = newState(); S.ng++; S.zone = n.zone; S.x = n.x; S.y = n.y; S.rest = n.rest; S.flags = {}; S.dead = {}; S.stain = null; S.keys = 0; S.hp = st().maxHp; save(); startWorld(false); } },
      { label: 'Stay in this world', desc: 'Keep exploring. Rest, spend your last kooson, find what you missed.', fn: closeMenu },
      { label: 'Return to the title', fn: () => { save(); titleMenu(); } }] });
  });
}

// ---------- title screen art ----------
let tt = 0; const embers = [];
function drawTitle() {
  ['#08080b', '#0b0b0f', '#0e0e13', '#121217', '#15151a', '#18171c'].forEach((c, i) => R(0, i * 45, W, 45, c));
  R(330, 50, 26, 26, '#26262b'); R(335, 45, 16, 36, '#26262b'); R(325, 55, 36, 16, '#26262b');
  R(60, 120, 70, 110, '#0b0b0e'); R(72, 84, 16, 36, '#0b0b0e'); R(108, 98, 14, 22, '#0b0b0e'); R(20, 160, 40, 70, '#0b0b0e'); R(78, 96, 3, 6, '#2a2218');
  R(0, 230, W, 40, '#0c0c0f'); R(0, 230, W, 1, '#232329');
  ctx.save(); ctx.translate(392, 231); ctx.scale(4, 4); drawKnight(0, 0, -1, {}); ctx.restore();
  if (embers.length < 40 && Math.random() < 0.3) embers.push({ x: rnd(W), y: H + 2, vy: rnd(-26, -10), vx: rnd(-6, 6), life: rnd(4, 9) });
  for (const e of embers) { e.x += e.vx / 60; e.y += e.vy / 60; e.life -= 1 / 60; R(e.x, e.y, 1, 1, e.life > 2 ? '#b5672e' : '#6a4426'); }
  for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0) embers.splice(i, 1);
  const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 300); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.8)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ---------- screen fit and the main loop ----------
function fit() {
  const tc = document.body.classList.contains('touch'), portrait = innerHeight > innerWidth;
  const s = Math.max(0.5, Math.min(innerWidth / W, (innerHeight - (tc && portrait ? 190 : 0)) / H));
  const st2 = $('stage').style; st2.width = Math.floor(W * s) + 'px'; st2.height = Math.floor(H * s) + 'px'; st2.fontSize = (8 * s).toFixed(2) + 'px';
}
addEventListener('resize', fit); addEventListener('orientationchange', fit);
let last = 0;
function frame(ts) {
  const rdt = Math.min(0.033, Math.max(0, (ts - last) / 1000 || 0)); last = ts; tt += rdt;
  pollInput();
  try {
    if (dlg) { if (hit.confirm || hit.jump || hit.ab2 || hit.attack) advDlg(); }
    else if (menu) menuInput();
    else if (mode === 'world') updWorld(rdt);
    else if (mode === 'combat') updCombat(rdt);
    uiTimers(rdt);
    if (mode === 'combat' && C) drawCombat(); else if (mode === 'world' && Z) drawWorld(); else drawTitle();
    if (mode === 'title' || !S) { $('emb').textContent = ''; $('koo').textContent = ''; }
    else { $('emb').textContent = 'Embers ' + S.embers + (C && C.earned ? ' +' + C.earned : ''); $('koo').textContent = S.kTotal ? 'Koosons ' + koosLeft() : ''; }
  } catch (err) { console.error(err); }
  requestAnimationFrame(frame);
}
window.DK = { get S() { return S; }, get C() { return C; }, get Z() { return Z; }, get mode() { return mode; }, ZONES, ET, startCombat, save, go(z, tx, ty) { loadZone(z); S.x = tx * 16 + 8; S.y = ty * 16 + 8; worldGrace = 1; } };
fit(); titleMenu(); requestAnimationFrame(frame);
})();
