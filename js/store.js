// Player progress saved on the phone (coins, level, stats, settings).

const KEY = 'chor_sipahi_save_v1';

const fresh = () => ({
  name: 'Player',
  avatar: 0,
  coins: 0,
  xp: 0,
  level: 1,
  welcomed: false,
  lastSpin: 0,
  stats: {
    games: 0, wins: 0, rounds: 0, best: 0,
    caught: 0, missed: 0, escaped: 0, jailed: 0,
    roles: { badshah: 0, wazir: 0, sipahi: 0, chor: 0 },
  },
  settings: { sound: true, music: true, vibrate: true, rounds: 5 },
});

function merge(base, extra) {
  for (const k in extra) {
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && typeof base[k] === 'object') merge(base[k], extra[k]);
    else if (k in base) base[k] = extra[k];
  }
  return base;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return merge(fresh(), JSON.parse(raw));
  } catch (e) { /* corrupted save: start fresh */ }
  return fresh();
}

export const save = load();

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
}

export function resetSave() {
  const f = fresh();
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, f);
  persist();
}

export const xpNeeded = (level) => 100 + (level - 1) * 60;

// Adds XP and returns the list of levels reached (each level-up also pays coins).
export function addXP(amount) {
  const ups = [];
  save.xp += amount;
  while (save.xp >= xpNeeded(save.level)) {
    save.xp -= xpNeeded(save.level);
    save.level++;
    const reward = save.level * 250;
    save.coins += reward;
    ups.push({ level: save.level, reward });
  }
  persist();
  return ups;
}

export const SPIN_COOLDOWN = 6 * 60 * 60 * 1000; // a free spin every 6 hours
export const spinReady = () => Date.now() - save.lastSpin >= SPIN_COOLDOWN;
