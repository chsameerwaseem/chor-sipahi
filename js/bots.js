// Computer players: names, personalities, how they bluff and how a bot Wazir reads the table.

import { rand, pick, shuffle } from './fx.js';
import { AVATARS } from './art.js';

const NAMES = {
  m: ['Ali', 'Bilal', 'Hamza', 'Usman', 'Saad', 'Danish', 'Faraz', 'Kamran', 'Junaid', 'Shahid', 'Asad', 'Fahad', 'Zain', 'Omer'],
  f: ['Ayesha', 'Fatima', 'Zainab', 'Hira', 'Mahnoor', 'Sana', 'Rabia', 'Nida', 'Amna', 'Sadia', 'Mehwish', 'Anum', 'Laiba', 'Hania'],
};

export const EMOTES = {
  notme: { e: '🙅', t: 'Not me!' },
  innocent: { e: '😇', t: "I'm innocent" },
  accuse: { e: '👉', t: "It's {x}!" },
  trust: { e: '😎', t: 'Trust me' },
  nervous: { e: '😅', t: 'Uh oh...' },
  laugh: { e: '😂', t: '' },
  think: { e: '🤔', t: 'Hmm...' },
  hurry: { e: '⏳', t: 'Hurry up!' },
  crown: { e: '👑', t: 'Bow to me!' },
  eyes: { e: '👀', t: '' },
};
export const SUSPECT_SET = ['notme', 'innocent', 'accuse', 'trust', 'nervous', 'laugh'];
export const BADSHAH_SET = ['crown', 'hurry', 'laugh', 'eyes'];
export const WAZIR_SET = ['think', 'eyes', 'laugh'];

// How often an honest Sipahi sends each emote...
const SIPAHI_D = { trust: 0.24, accuse: 0.34, notme: 0.2, innocent: 0.1, laugh: 0.08, nervous: 0.04 };
// ...and how a nervous Chor behaves. Good bluffers move towards the Sipahi's style.
const CHOR_NAIVE = { nervous: 0.34, innocent: 0.26, notme: 0.2, accuse: 0.08, laugh: 0.06, trust: 0.06 };

export function chorDist(bluff) {
  const k = bluff * 0.8, d = {};
  for (const e of SUSPECT_SET) d[e] = CHOR_NAIVE[e] * (1 - k) + SIPAHI_D[e] * k;
  return d;
}

function sample(dist, avoid) {
  for (let tries = 0; tries < 3; tries++) {
    let r = Math.random(), last = null;
    for (const [e, p] of Object.entries(dist)) {
      last = e;
      if ((r -= p) <= 0) break;
    }
    if (last !== avoid || tries === 2) return last;
  }
}

export function makeBots(count, avoid = []) {
  const used = new Set(Array.isArray(avoid) ? avoid : [avoid]);
  const names = new Set();
  const bots = [];
  const order = shuffle(AVATARS.map((a, i) => i).filter((i) => !used.has(i)));
  for (let k = 0; k < count; k++) {
    const avatar = order[k];
    const g = AVATARS[avatar].g;
    let name;
    do { name = pick(NAMES[g]); } while (names.has(name));
    names.add(name);
    bots.push({ name, avatar, ...botTraits() });
  }
  return bots;
}

// A personality for a computer player (also used when someone leaves an online game).
export function botTraits() {
  return {
    bluff: rand(0.15, 0.9), // how well it hides being the Chor
    read: rand(0.6, 1.5), // how well it reads the table as Wazir
    chatty: rand(0, 1),
    speed: rand(0.75, 1.3),
  };
}

// Which emotes a bot suspect will send this round, and when (ms from the start of the bluff phase).
export function planEmotes(bot, role, windowMs) {
  const count = 1 + Math.floor(bot.chatty * 2.6);
  const dist = role === 'chor' ? chorDist(bot.bluff) : SIPAHI_D;
  const times = [];
  for (let i = 0; i < count; i++) times.push(rand(500, windowMs - 600));
  times.sort((a, b) => a - b);
  let prev = null;
  return times.map((t, i) => {
    const e = sample(dist, prev);
    prev = e;
    return { t: t + i * 250, emote: e };
  });
}

// Learns how the human player bluffs during a match, so the same trick stops working.
export class HumanModel {
  constructor() {
    this.c = { chor: {}, sipahi: {} };
    this.n = { chor: 0, sipahi: 0 };
  }
  record(role, emotes) {
    if (!this.c[role]) return;
    for (const e of emotes) {
      this.c[role][e] = (this.c[role][e] || 0) + 1;
      this.n[role]++;
    }
  }
  p(role, e) {
    const prior = role === 'chor' ? chorDist(0.5) : SIPAHI_D;
    const k = 3;
    return ((this.c[role][e] || 0) + k * prior[e]) / (this.n[role] + k);
  }
}

// A bot Wazir weighs every emote it saw from the two suspects and picks the likelier Chor.
// models[seat] holds what the bots learned about each human player.
export function wazirGuess(bot, suspects, log, models = {}) {
  const avg = chorDist(0.5);
  const score = suspects.map((s) => {
    let llr = 0;
    const model = models[s.seat];
    for (const m of log) {
      if (m.seat !== s.seat || !SUSPECT_SET.includes(m.emote)) continue;
      const pc = model ? model.p('chor', m.emote) : avg[m.emote];
      const ps = model ? model.p('sipahi', m.emote) : SIPAHI_D[m.emote];
      llr += Math.log(pc / ps);
    }
    return llr;
  });
  const diff = score[0] - score[1];
  const p = 1 / (1 + Math.exp(-bot.read * diff));
  return Math.random() < p ? suspects[0] : suspects[1];
}
