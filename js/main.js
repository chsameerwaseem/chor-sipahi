// App shell: home screen, table lobby, pass & play setup, daily spin, profile, settings.

import { save, persist, xpNeeded, spinReady, SPIN_COOLDOWN, resetSave } from './store.js';
import { audio } from './audio.js';
import { AVATARS, avatarSvg, roleArt, ROLES, ROLE_ORDER, logoCrown, tableArt, wheelSvg } from './art.js';
import { Match } from './game.js';
import { Table } from './table.js';
import { initOnline, renderOnlineMenu, inRoom, leaveRoom } from './online.js';
import { cleanCode } from './net.js';
import { confetti, coinFly, countUp, setTimeScale, fmt, esc, rand, pulse } from './fx.js';
import { makeBots } from './bots.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const params = new URLSearchParams(location.search);
if (params.has('fast')) setTimeScale(+params.get('fast') || 0.35);
const debugRoles = params.get('roles')?.split(',').filter((r) => ROLES[r]) || null;

const TABLES = [
  { id: 'chowk', name: 'Village Chowk', entry: 100, level: 1, c1: '#72d672', c2: '#2a9447', art: 'village' },
  { id: 'bazaar', name: 'City Bazaar', entry: 500, level: 1, c1: '#5cbcff', c2: '#2a68d6', art: 'bazaar' },
  { id: 'court', name: 'Royal Court', entry: 2500, level: 3, c1: '#c98aff', c2: '#7436d0', art: 'court' },
  { id: 'darbar', name: 'Shahi Darbar', entry: 10000, level: 5, c1: '#ffcf4a', c2: '#e07a12', art: 'darbar' },
];

const SPIN = [
  { amount: 100, color: '#ff4d6d', w: 20 },
  { amount: 500, color: '#f7a400', w: 15 },
  { amount: 200, color: '#3a86ff', w: 20 },
  { amount: 2000, color: '#8338ec', w: 6 },
  { amount: 300, color: '#06b98a', w: 16 },
  { amount: 1000, color: '#fb5607', w: 10 },
  { amount: 750, color: '#e0006a', w: 10 },
  { amount: 5000, color: '#1aa34a', w: 3 },
];

let screen = 'home';
let leaveGame = null;
let wheelAngle = 0;

// ---------- settings & sound ----------
function applySettings() {
  audio.setSfx(save.settings.sound);
  audio.vibrateOn = save.settings.vibrate;
  audio.musicOn = save.settings.music;
}

let unlocked = false;
document.addEventListener('pointerdown', () => {
  if (unlocked) return;
  unlocked = true;
  audio.ensure();
  if (save.settings.music) audio.startMusic();
}, { capture: true });

// ---------- helpers ----------
function show(name) {
  screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
}

const coinPill = (plus = true) =>
  `<div class="coin-pill" ${plus ? 'data-act="spin"' : ''}><span class="coin"></span><b class="coins-val">${fmt(save.coins)}</b>${plus ? '<span class="plus">+</span>' : ''}</div>`;

function updateCoins(from) {
  $$('.coins-val').forEach((el) => {
    if (from != null) countUp(el, from, save.coins, 900);
    else el.textContent = fmt(save.coins);
  });
}

function visibleCoin() {
  return $(`#screen-${screen} .coin-pill .coin`);
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 2400);
}

function hms(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

function openModal(inner, { closable = true, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="modal-bg"></div><div class="modal-box">${inner}</div>`;
  $('#modals').appendChild(wrap);
  const close = () => {
    if (wrap._closed) return;
    wrap._closed = true;
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 220);
    onClose?.();
  };
  wrap._close = closable ? close : null;
  if (closable) {
    $('.modal-bg', wrap).onclick = close;
    $$('[data-close]', wrap).forEach((b) => { b.onclick = () => { audio.play('back'); close(); }; });
  }
  return { el: wrap, close };
}

const panel = (title, body, cls = '') =>
  `<div class="panel ${cls}"><div class="panel-head">${title}</div><button class="x-btn" data-close aria-label="Close"><svg><use href="#i-close"/></svg></button>${body}</div>`;

function confirmBox(text, okLabel, onOk) {
  const m = openModal(`<div class="panel confirm"><p>${text}</p><div class="cf-btns"><button class="btn blue" data-close>Cancel</button><button class="btn red cf-ok">${okLabel}</button></div></div>`);
  $('.cf-ok', m.el).onclick = () => { audio.play('tap'); m.close(); onOk(); };
}

// ---------- home ----------
function renderHome() {
  const xp = Math.min(100, (save.xp / xpNeeded(save.level)) * 100);
  $('#screen-home').innerHTML = `
    <div class="topbar">
      <button class="profile-chip" data-act="profile">
        <span class="pav">${avatarSvg(save.avatar)}<span class="lvl">${save.level}</span></span>
        <span class="pc-txt"><b>${esc(save.name)}</b><span class="xpbar"><i style="width:${xp}%"></i></span></span>
      </button>
      <div class="spacer"></div>
      ${coinPill()}
      <button class="icon-btn" data-act="settings" aria-label="Settings"><svg><use href="#i-gear"/></svg></button>
    </div>
    <div class="logo-area">
      <div class="rays"></div>
      <div class="logo">${logoCrown()}<div class="l1">CHOR</div><div class="l2">SIPAHI</div>
        <div class="logo-sub">Badshah · Wazir · Sipahi · Chor</div></div>
    </div>
    <div class="cast">${ROLE_ORDER.map((r) => `<div class="ch">${roleArt(r)}<span class="tag" style="--rc:${ROLES[r].color}">${ROLES[r].name}</span></div>`).join('')}</div>
    <div class="menu">
      <button class="btn green big" data-act="play"><span class="ico"><svg><use href="#i-robot"/></svg></span><span class="lbl">Play vs Computer<small>Win coins against 3 bots</small></span></button>
      <button class="btn blue big" data-act="pass"><span class="ico"><svg><use href="#i-phone"/></svg></span><span class="lbl">Pass &amp; Play<small>4 friends, one phone</small></span></button>
      <button class="btn orange big" data-act="online"><span class="ico"><svg><use href="#i-globe"/></svg></span><span class="lbl">Play Online<small>Invite friends with a room code</small></span><span class="soon new">NEW</span></button>
    </div>
    <div class="dock">
      <button class="dock-btn" data-act="spin"><span class="ic">${spinReady() ? '<i class="dot"></i>' : ''}<svg><use href="#i-wheel"/></svg></span>Daily Spin</button>
      <button class="dock-btn" data-act="howto"><span class="ic"><svg><use href="#i-help"/></svg></span>How to Play</button>
      <button class="dock-btn" data-act="stats"><span class="ic"><svg><use href="#i-stats"/></svg></span>My Stats</button>
      <button class="dock-btn" data-act="profile"><span class="ic"><svg><use href="#i-edit"/></svg></span>Profile</button>
    </div>`;
}

// ---------- table lobby ----------
function renderTables() {
  const r = save.settings.rounds;
  $('#screen-tables').innerHTML = `
    <div class="topbar"><button class="icon-btn" data-act="home" aria-label="Back"><svg><use href="#i-back"/></svg></button><div class="title">Choose a Table</div>${coinPill()}</div>
    <div class="seg"><button data-rounds="5" class="${r === 5 ? 'on' : ''}">Quick · 5 rounds</button><button data-rounds="10" class="${r === 10 ? 'on' : ''}">Classic · 10 rounds</button></div>
    <div class="tbl-list">${TABLES.map(tableCard).join('')}
      <p class="tbl-note">Winner takes 60% of the pot, 2nd gets 30%, 3rd gets 10%.</p>
    </div>`;
  $$('#screen-tables [data-rounds]').forEach((b) => {
    b.onclick = () => { audio.play('tap'); save.settings.rounds = +b.dataset.rounds; persist(); renderTables(); };
  });
  $$('#screen-tables [data-table]').forEach((b) => {
    b.onclick = () => { audio.play('tap'); startCPU(TABLES.find((t) => t.id === b.dataset.table)); };
  });
  $$('#screen-tables .tbl-card.locked').forEach((c) => {
    c.onclick = () => { audio.play('back'); toast(`Reach Level ${c.dataset.level} to unlock this table`); };
  });
}

function tableCard(t) {
  const locked = save.level < t.level;
  const poor = save.coins < t.entry;
  return `<div class="tbl-card${locked ? ' locked' : ''}" data-level="${t.level}" style="--c1:${t.c1};--c2:${t.c2}">
      <div class="tbl-art">${tableArt(t.art)}</div>
      <div class="tbl-info"><h3>${t.name}</h3>
        <div class="tbl-fee">Entry <span class="coin"></span><b>${fmt(t.entry)}</b></div>
        <div class="tbl-prize">Win up to <span class="coin"></span><b>${fmt(t.entry * 4 * 0.6)}</b></div>
      </div>
      ${locked
        ? `<div class="tbl-lock"><svg><use href="#i-lock"/></svg>Level ${t.level}</div>`
        : `<button class="btn ${poor ? 'grey' : 'green'} tbl-play" data-table="${t.id}">PLAY</button>`}
    </div>`;
}

// ---------- matches ----------
function muteToggle(btn) {
  const on = !(save.settings.sound || save.settings.music);
  save.settings.sound = on;
  save.settings.music = on;
  persist();
  applySettings();
  audio.setMusic(on);
  btn.querySelector('use').setAttribute('href', on ? '#i-sound-on' : '#i-sound-off');
}

function goHome() {
  leaveGame = null;
  renderHome();
  show('home');
}

// vs Computer and Pass & Play run entirely on this phone.
async function playLocal({ mode, players, rounds, entry = 0, again }) {
  const table = new Table($('#screen-game'), {
    players, viewer: mode === 'pass' ? null : 0, mode, rounds,
    chip: mode === 'cpu' ? fmt(entry * 4) : 'Pass & Play',
  });
  const m = new Match({ mode, table, rounds, players, debugRoles, entry });
  table.onMute = muteToggle;
  table.onLeave = () => confirmBox(
    mode === 'cpu' ? 'Leave this game?<br><small>Your entry coins will be lost.</small>' : 'Leave this game?',
    'Leave', () => m.abort());
  leaveGame = () => table.onLeave();
  show('game');
  const res = await m.run();
  table.destroy();
  if (res === 'again') return again();
  goHome();
}

function startCPU(table) {
  if (save.coins < table.entry) {
    toast(spinReady() ? 'Not enough coins! Take your free Daily Spin.' : 'Not enough coins! Try a cheaper table.');
    return;
  }
  save.coins -= table.entry;
  persist();
  const bots = makeBots(3, [save.avatar]);
  const players = [
    { name: save.name, avatar: save.avatar, kind: 'local' },
    ...bots.map((b) => ({ name: b.name, avatar: b.avatar, kind: 'bot', bot: b })),
  ];
  playLocal({ mode: 'cpu', players, rounds: save.settings.rounds, entry: table.entry, again: () => startCPU(table) });
}

// ---------- pass & play ----------
let passPlayers = null;

function renderPass() {
  if (!passPlayers) {
    const avs = [save.avatar];
    for (let i = 0; avs.length < 4; i++) {
      const a = (save.avatar + 3 + i * 5) % AVATARS.length;
      if (!avs.includes(a)) avs.push(a);
    }
    passPlayers = avs.map((a, i) => ({ name: i === 0 ? save.name : `Player ${i + 1}`, avatar: a }));
  }
  const r = save.settings.rounds;
  $('#screen-pass').innerHTML = `
    <div class="topbar"><button class="icon-btn" data-act="home" aria-label="Back"><svg><use href="#i-back"/></svg></button><div class="title">Pass &amp; Play</div><div class="topbar-gap"></div></div>
    <div class="pass-body">
      <div class="info-card">4 players, one phone. Each player picks a chit in secret, then the Wazir hunts the Chor face to face!</div>
      ${passPlayers.map((p, i) => `
        <div class="pp-row">
          <span class="pp-num">${i + 1}</span>
          <button class="pp-av" data-i="${i}" aria-label="Change avatar">${avatarSvg(p.avatar)}<span class="pp-swap">↻</span></button>
          <input class="pp-in" data-i="${i}" maxlength="12" value="${esc(p.name)}" placeholder="Player ${i + 1}">
        </div>`).join('')}
      <div class="seg"><button data-rounds="5" class="${r === 5 ? 'on' : ''}">Quick · 5 rounds</button><button data-rounds="10" class="${r === 10 ? 'on' : ''}">Classic · 10 rounds</button></div>
      <button class="btn green big pass-start"><span class="ico"><svg><use href="#i-play"/></svg></span><span class="lbl">Start Game<small>Free play, no coins needed</small></span></button>
    </div>`;
  $$('#screen-pass .pp-in').forEach((inp) => {
    inp.oninput = () => { passPlayers[+inp.dataset.i].name = inp.value; };
  });
  $$('#screen-pass .pp-av').forEach((b) => {
    b.onclick = () => {
      audio.play('tap');
      const p = passPlayers[+b.dataset.i];
      let a = p.avatar;
      do { a = (a + 1) % AVATARS.length; } while (passPlayers.some((q) => q !== p && q.avatar === a));
      p.avatar = a;
      b.innerHTML = `${avatarSvg(a)}<span class="pp-swap">↻</span>`;
      pulse(b);
    };
  });
  $$('#screen-pass [data-rounds]').forEach((b) => {
    b.onclick = () => { audio.play('tap'); save.settings.rounds = +b.dataset.rounds; persist(); renderPass(); };
  });
  $('#screen-pass .pass-start').onclick = () => { audio.play('tap'); startPass(); };
}

function startPass() {
  const used = new Set();
  const players = passPlayers.map((p, i) => {
    let name = (p.name || '').trim().slice(0, 12) || `Player ${i + 1}`;
    if (used.has(name.toLowerCase())) name = `${name.slice(0, 10)} ${i + 1}`;
    used.add(name.toLowerCase());
    p.name = name;
    return { name, avatar: p.avatar, kind: 'local' };
  });
  playLocal({ mode: 'pass', players, rounds: save.settings.rounds, again: startPass });
}

// ---------- daily spin ----------
function weightedPick(list) {
  let r = Math.random() * list.reduce((a, s) => a + s.w, 0);
  for (let i = 0; i < list.length; i++) if ((r -= list[i].w) <= 0) return i;
  return 0;
}

function openSpin() {
  const m = openModal(panel('Daily Spin', `
    <div class="wheel-wrap">
      <div class="wheel-rot" style="transform: rotate(${wheelAngle}deg)">${wheelSvg(SPIN)}</div>
      <svg class="wheel-pointer" viewBox="0 0 40 50"><path d="M4 4 H36 V20 L20 46 L4 20 Z" fill="#e6283c" stroke="#fff3b0" stroke-width="3.5" stroke-linejoin="round"/><circle cx="20" cy="15" r="5" fill="#fff3b0"/></svg>
      <button class="wheel-hub">SPIN</button>
    </div>
    <div class="spin-info"></div>`, 'spin-panel'));
  const hub = $('.wheel-hub', m.el), info = $('.spin-info', m.el), rot = $('.wheel-rot', m.el), ptr = $('.wheel-pointer', m.el);
  let spinning = false;
  const refresh = () => {
    if (spinning) return;
    if (spinReady()) { hub.disabled = false; info.innerHTML = 'Your free spin is ready!'; }
    else { hub.disabled = true; info.innerHTML = `Next free spin in <b>${hms(SPIN_COOLDOWN - (Date.now() - save.lastSpin))}</b>`; }
  };
  refresh();
  const iv = setInterval(() => { if (!m.el.isConnected) clearInterval(iv); else refresh(); }, 1000);
  hub.onclick = () => {
    if (spinning || !spinReady()) return;
    spinning = true;
    hub.disabled = true;
    audio.play('tap');
    save.lastSpin = Date.now();
    persist();
    const idx = weightedPick(SPIN);
    const seg = 360 / SPIN.length;
    const target = -(idx * seg + seg / 2) + rand(-seg * 0.3, seg * 0.3);
    const start = wheelAngle;
    let end = target;
    while (end < start + 360 * 5) end += 360;
    const dur = 4800, t0 = performance.now();
    let lastTick = Math.floor((start + seg / 2) / seg);
    info.innerHTML = 'Good luck!';
    const frame = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      wheelAngle = start + (end - start) * (1 - Math.pow(1 - k, 4));
      rot.style.transform = `rotate(${wheelAngle}deg)`;
      const tick = Math.floor((wheelAngle + seg / 2) / seg);
      if (tick !== lastTick) {
        lastTick = tick;
        audio.play('spin');
        ptr.classList.remove('tick');
        void ptr.getBoundingClientRect();
        ptr.classList.add('tick');
      }
      if (k < 1) { requestAnimationFrame(frame); return; }
      wheelAngle %= 360;
      rot.style.transform = `rotate(${wheelAngle}deg)`;
      const amount = SPIN[idx].amount;
      const from = save.coins;
      save.coins += amount;
      persist();
      audio.play('win');
      confetti({ count: 150 });
      info.innerHTML = `You won <b>${fmt(amount)}</b> coins!`;
      coinFly(hub, visibleCoin(), { count: 10, onEach: () => audio.play('coin') }).then(() => updateCoins(from));
      $$('.dock .dot').forEach((d) => d.remove());
      setTimeout(() => { spinning = false; refresh(); }, 3000);
    };
    requestAnimationFrame(frame);
  };
}

// ---------- welcome, profile ----------
function avatarGrid(sel) {
  return `<div class="av-grid">${AVATARS.map((a, i) => `<button class="av-pick${i === sel ? ' on' : ''}" data-av="${i}" aria-label="Avatar ${i + 1}">${avatarSvg(i)}</button>`).join('')}</div>`;
}

function bindGrid(root, onPick) {
  $$('.av-pick', root).forEach((b) => {
    b.onclick = () => {
      audio.play('tap');
      $$('.av-pick', root).forEach((x) => x.classList.toggle('on', x === b));
      onPick(+b.dataset.av);
    };
  });
}

function openWelcome(after) {
  let sel = Math.floor(Math.random() * AVATARS.length);
  const m = openModal(`<div class="panel welcome">
      <div class="panel-head">Welcome!</div>
      <div class="wl-logo">${logoCrown()}<span>Chor Sipahi</span></div>
      <p class="wl-sub">Pick your look and your name</p>
      ${avatarGrid(sel)}
      <input class="name-in" maxlength="12" placeholder="Your name">
      <div class="wl-bonus"><span class="coin"></span>Welcome bonus: <b>5,000 coins</b></div>
      <button class="btn green wl-go">Let's Play!</button>
    </div>`, { closable: false });
  bindGrid(m.el, (i) => { sel = i; });
  $('.wl-go', m.el).onclick = () => {
    audio.play('tap');
    save.name = ($('.name-in', m.el).value || '').trim().slice(0, 12) || 'Player';
    save.avatar = sel;
    save.welcomed = true;
    save.coins += 5000;
    persist();
    passPlayers = null;
    m.close();
    renderHome();
    setTimeout(() => {
      confetti({ count: 140 });
      audio.play('coins', 10);
      updateCoins(0);
      pulse(visibleCoin());
      after?.();
    }, 250);
  };
}

function openProfile() {
  let sel = save.avatar;
  const xp = Math.min(100, (save.xp / xpNeeded(save.level)) * 100);
  const m = openModal(panel('Profile', `
    <div class="prof-level"><span class="lvl-badge">Lv ${save.level}</span><span class="xpbar big"><i style="width:${xp}%"></i></span><span class="xp-num">${save.xp}/${xpNeeded(save.level)} XP</span></div>
    ${avatarGrid(sel)}
    <input class="name-in" maxlength="12" value="${esc(save.name)}" placeholder="Your name">
    <button class="btn green prof-save">Save</button>`, 'profile'));
  bindGrid(m.el, (i) => { sel = i; });
  $('.prof-save', m.el).onclick = () => {
    audio.play('tap');
    save.name = ($('.name-in', m.el).value || '').trim().slice(0, 12) || save.name;
    save.avatar = sel;
    persist();
    passPlayers = null;
    m.close();
    renderHome();
    toast('Profile saved!');
  };
}

function openSettings() {
  const row = (key, label, icon) => `<div class="set-row"><span class="set-ic"><svg><use href="#${icon}"/></svg></span><span class="set-l">${label}</span><button class="toggle${save.settings[key] ? ' on' : ''}" data-set="${key}" aria-label="${label}"><i></i></button></div>`;
  const m = openModal(panel('Settings', `
    ${row('sound', 'Sound effects', 'i-sound-on')}
    ${row('music', 'Music', 'i-music')}
    ${row('vibrate', 'Vibration', 'i-vibrate')}
    <button class="btn red reset-btn">Reset progress</button>
    <div class="ver">Chor Sipahi · test version 0.2</div>`));
  $$('.toggle', m.el).forEach((t) => {
    t.onclick = () => {
      const k = t.dataset.set;
      save.settings[k] = !save.settings[k];
      t.classList.toggle('on', save.settings[k]);
      persist();
      applySettings();
      if (k === 'music') audio.setMusic(save.settings.music);
      audio.play('tap');
    };
  });
  $('.reset-btn', m.el).onclick = () => {
    audio.play('tap');
    confirmBox('Delete all your coins, levels and stats?', 'Reset', () => { resetSave(); location.reload(); });
  };
}

function openHowTo() {
  const pts = { badshah: '1000', wazir: '800 or 0', sipahi: '500', chor: '0 or 800' };
  openModal(panel('How to Play', `
    <div class="panel-scroll howto">
      <div class="roles-grid">${ROLE_ORDER.map((r) => `<div class="hr" style="--rc:${ROLES[r].color}"><div class="hr-art">${roleArt(r, 'head')}</div><b>${ROLES[r].name}</b><small>${ROLES[r].en}</small><span>${pts[r]}</span></div>`).join('')}</div>
      <div class="step"><span class="num">1</span><div><b>Grab a chit.</b> Four folded chits hide four roles. Be quick!</div></div>
      <div class="step"><span class="num">2</span><div><b>The Badshah shows up</b> and calls the Wazir.</div></div>
      <div class="step"><span class="num">3</span><div><b>The Wazir must find the Chor</b> between the other two players.</div></div>
      <div class="step"><span class="num">4</span><div><b>Right guess:</b> the Wazir keeps 800 and the Chor gets 0. <b>Wrong guess:</b> the Chor steals the Wazir's 800!</div></div>
      <div class="step"><span class="num">5</span><div><b>Bluff!</b> Send emotes to fool the Wazir. The bots learn your tricks, so mix it up.</div></div>
      <div class="step"><span class="num">6</span><div>After the last round, the highest score wins the pot.</div></div>
    </div>`, 'howto-panel'));
}

function openStats() {
  const s = save.stats;
  const rate = s.games ? Math.round((s.wins / s.games) * 100) : 0;
  const catchRate = s.caught + s.missed ? Math.round((s.caught / (s.caught + s.missed)) * 100) : 0;
  const tile = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
  openModal(panel('My Stats', `<div class="stats-grid">
      ${tile(fmt(s.games), 'Games played')}${tile(fmt(s.wins), 'Wins')}
      ${tile(`${rate}%`, 'Win rate')}${tile(fmt(s.best), 'Best score')}
      ${tile(fmt(s.caught), 'Chors caught')}${tile(`${catchRate}%`, 'Wazir accuracy')}
      ${tile(fmt(s.escaped), 'Escapes as Chor')}${tile(fmt(s.roles.badshah), 'Times Badshah')}
    </div>`, 'stats-panel'));
}

// ---------- global taps ----------
const ACTIONS = {
  play: () => { renderTables(); show('tables'); },
  pass: () => { renderPass(); show('pass'); },
  online: () => { renderOnlineMenu(); show('online'); },
  home: () => { if (inRoom()) leaveRoom(); goHome(); },
  spin: openSpin,
  howto: openHowTo,
  stats: openStats,
  profile: openProfile,
  settings: openSettings,
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  audio.play(el.dataset.act === 'home' ? 'back' : 'tap');
  ACTIONS[el.dataset.act]?.(el);
});

// Escape closes the top popup (desktop browsers).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const modals = $$('#modals .modal');
  modals[modals.length - 1]?._close?.();
});

// Android back button: close the top popup, leave a game safely, or go home.
history.pushState(null, '', location.href);
addEventListener('popstate', () => {
  history.pushState(null, '', location.href);
  const modals = $$('#modals .modal');
  const top = modals[modals.length - 1];
  if (top) { top._close?.(); return; }
  if (screen === 'game') leaveGame?.();
  else if (screen === 'online' && inRoom()) leaveRoom();
  else if (screen !== 'home') goHome();
});

// ---------- start ----------
function makeMotes() {
  const box = $('.motes');
  for (let i = 0; i < 16; i++) {
    const m = document.createElement('span');
    m.className = 'mote';
    m.style.left = `${rand(0, 100)}%`;
    m.style.top = `${rand(60, 110)}%`;
    m.style.animationDuration = `${rand(9, 18)}s`;
    m.style.animationDelay = `${-rand(0, 18)}s`;
    const s = rand(3, 7);
    m.style.width = m.style.height = `${s}px`;
    box.appendChild(m);
  }
}

initOnline({ show, toast, confirmBox, goHome, muteToggle, setLeave: (fn) => { leaveGame = fn; } });
applySettings();
makeMotes();
renderHome();
show('home');
const roomLink = cleanCode(params.get('room'));
if (roomLink) history.replaceState(null, '', location.pathname);
const openRoomLink = () => { if (roomLink.length === 5) { renderOnlineMenu(roomLink); show('online'); } };
if (!save.welcomed) setTimeout(() => openWelcome(openRoomLink), 350);
else openRoomLink();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
