// Online rooms: create a room, share the code, friends join, the host's phone runs the game.

import { RoomHost, RoomGuest, myId, cleanCode } from './net.js';
import { Table, REMOTE_UI } from './table.js';
import { Match } from './game.js';
import { makeBots } from './bots.js';
import { AVATARS, avatarSvg } from './art.js';
import { save, persist, addXP } from './store.js';
import { audio } from './audio.js';
import { esc } from './fx.js';

let app = null; // helpers from main.js
let room = null; // RoomHost or RoomGuest
let st = null; // room state
let table = null; // this phone's table during a game
let match = null; // the engine (host only)
let watchdog = null;

const $ = (s, r = document) => r.querySelector(s);
const screenEl = () => document.getElementById('screen-online');
const gameEl = () => document.getElementById('screen-game');
const cleanName = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Player';
const cleanAvatar = (a) => Math.min(AVATARS.length - 1, Math.max(0, Number(a) | 0));

export function initOnline(helpers) { app = helpers; }
export const inRoom = () => !!room;

// ---------- menu ----------
export function renderOnlineMenu(prefill = '') {
  screenEl().innerHTML = `
    <div class="topbar"><button class="icon-btn" data-act="home" aria-label="Back"><svg><use href="#i-back"/></svg></button><div class="title">Play Online</div><div class="topbar-gap"></div></div>
    <div class="ol-body">
      <div class="ol-me"><span class="ol-av">${avatarSvg(save.avatar)}</span><div class="ol-me-t"><small>Playing as</small><b>${esc(save.name)}</b></div><button class="btn purple small" data-act="profile">Edit</button></div>
      <div class="ol-card">
        <h3>Play with friends</h3>
        <p>Create a room and send the code to your friends.</p>
        <button class="btn green big ol-create"><span class="ico"><svg><use href="#i-plus"/></svg></span><span class="lbl">Create Room<small>Up to 4 players, bots fill empty seats</small></span></button>
      </div>
      <div class="ol-card">
        <h3>Got a code?</h3>
        <div class="ol-join">
          <input class="code-in" maxlength="5" placeholder="CODE" value="${esc(cleanCode(prefill))}" autocapitalize="characters" autocomplete="off" spellcheck="false" inputmode="text">
          <button class="btn blue ol-joinbtn">Join</button>
        </div>
      </div>
      <p class="ol-note">Keep the game open while you play. If the host leaves, the room closes.</p>
    </div>`;
  const input = $('.code-in', screenEl());
  input.oninput = () => { input.value = cleanCode(input.value); };
  input.onkeydown = (e) => { if (e.key === 'Enter') $('.ol-joinbtn', screenEl()).click(); };
  $('.ol-create', screenEl()).onclick = () => { audio.play('tap'); hostRoom(); };
  $('.ol-joinbtn', screenEl()).onclick = () => { audio.play('tap'); joinRoom(input.value); };
}

function busy(text) {
  const d = document.createElement('div');
  d.className = 'busy';
  d.innerHTML = `<div class="spinner"></div><div>${esc(text)}</div>`;
  screenEl().appendChild(d);
  return () => d.remove();
}

// ---------- leaving ----------
function stopRoom() {
  clearInterval(watchdog);
  watchdog = null;
  match?.abort();
  match = null;
  table?.destroy();
  table = null;
  room?.close();
  room = null;
  st = null;
}

export function leaveRoom(msg) {
  stopRoom();
  if (msg) app.toast(msg);
  renderOnlineMenu();
  app.show('online');
}

// ---------- lobby ----------
function renderLobby() {
  if (!st) return;
  const link = `${location.origin}${location.pathname}?room=${st.code}`;
  const r = st.rounds;
  const seat = (p, i) => (p
    ? `<div class="lseat${p.id === myId ? ' me' : ''}"><span class="lav">${avatarSvg(p.avatar)}</span><b>${esc(p.name)}</b>${i === 0 ? '<i class="badge host">HOST</i>' : ''}${p.id === myId ? '<i class="badge you">YOU</i>' : ''}</div>`
    : '<div class="lseat empty"><span class="lav q">?</span><b>Waiting...</b></div>');
  screenEl().innerHTML = `
    <div class="topbar"><button class="icon-btn ol-leave" aria-label="Leave room"><svg><use href="#i-back"/></svg></button><div class="title">Room</div><div class="topbar-gap"></div></div>
    <div class="ol-body">
      <div class="room-card">
        <small>Room code</small>
        <div class="room-code">${st.code.split('').map((c) => `<span>${c}</span>`).join('')}</div>
        <div class="rc-btns">
          <button class="btn green small ol-share"><svg><use href="#i-share"/></svg>Invite</button>
          <button class="btn blue small ol-copy"><svg><use href="#i-copy"/></svg>Copy link</button>
        </div>
      </div>
      <div class="lobby-seats">${[0, 1, 2, 3].map((i) => seat(st.players[i], i)).join('')}</div>
      ${st.host
        ? `<div class="seg"><button data-rounds="5" class="${r === 5 ? 'on' : ''}">Quick · 5 rounds</button><button data-rounds="10" class="${r === 10 ? 'on' : ''}">Classic · 10 rounds</button></div>
           <button class="btn green big ol-start" ${st.players.length < 2 ? 'disabled' : ''}><span class="ico"><svg><use href="#i-play"/></svg></span><span class="lbl">Start Game<small>${st.players.length < 2 ? 'Waiting for a friend to join' : 'Empty seats will be played by bots'}</small></span></button>`
        : `<div class="ol-wait"><span class="dots"><i></i><i></i><i></i></span>Waiting for the host to start (${r} rounds)</div>`}
    </div>`;
  const text = `Let's play Chor Sipahi! Join my room with code ${st.code}`;
  $('.ol-leave', screenEl()).onclick = () => { audio.play('back'); leaveRoom(); };
  $('.ol-share', screenEl()).onclick = async () => {
    audio.play('tap');
    if (navigator.share) {
      try { await navigator.share({ title: 'Chor Sipahi', text, url: link }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${link}`)}`, '_blank', 'noopener');
  };
  $('.ol-copy', screenEl()).onclick = async () => {
    audio.play('tap');
    try { await navigator.clipboard.writeText(`${text}: ${link}`); app.toast('Link copied! Paste it in WhatsApp.'); } catch (e) { app.toast(`Room code: ${st.code}`); }
  };
  if (st.host) {
    screenEl().querySelectorAll('[data-rounds]').forEach((b) => {
      b.onclick = () => {
        audio.play('tap');
        st.rounds = +b.dataset.rounds;
        save.settings.rounds = st.rounds;
        persist();
        sendLobby();
        renderLobby();
      };
    });
    $('.ol-start', screenEl()).onclick = () => { audio.play('tap'); hostStart(); };
  }
}

// ---------- host ----------
async function hostRoom() {
  const done = busy('Creating your room...');
  try {
    room = await RoomHost.create();
  } catch (e) {
    done();
    room = null;
    app.toast("Couldn't reach the game server. Check your internet.");
    return;
  }
  done();
  st = { host: true, code: room.code, rounds: save.settings.rounds, players: [{ id: myId, name: save.name, avatar: save.avatar }], seen: new Map(), started: false };
  room.lost = () => leaveRoom('Lost connection to the game server.');
  room.on(hostMsg);
  watchdog = setInterval(() => {
    const now = Date.now();
    for (const p of [...st.players]) if (p.id !== myId && now - (st.seen.get(p.id) || 0) > 15000) guestLeft(p.id);
  }, 3000);
  renderLobby();
  app.show('online');
}

function sendLobby() {
  room?.broadcast({ t: 'lobby', code: st.code, rounds: st.rounds, players: st.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar })) });
}

const seatOf = (id) => {
  const i = st?.seats ? st.seats.findIndex((s) => s.id === id) : -1;
  return i >= 0 ? i : null;
};

function hostMsg(m) {
  if (!st || typeof m.id !== 'string' || m.id === myId || m.id.length > 40) return;
  st.seen.set(m.id, Date.now());
  if (m.t === 'hello') {
    const known = st.players.find((p) => p.id === m.id);
    if (st.started && !known) { room.sendTo(m.id, { t: 'reject', reason: 'started' }); return; }
    if (!known) {
      if (st.players.length >= 4) { room.sendTo(m.id, { t: 'reject', reason: 'full' }); return; }
      st.players.push({ id: m.id, name: cleanName(m.name), avatar: cleanAvatar(m.avatar) });
      audio.play('chime');
    } else if (!st.started) {
      known.name = cleanName(m.name);
      known.avatar = cleanAvatar(m.avatar);
    }
    sendLobby();
    if (!st.started) renderLobby();
  } else if (m.t === 'bye') guestLeft(m.id);
  else if (m.t === 'act' && match) {
    const seat = seatOf(m.id);
    if (seat != null) match.action(seat, String(m.type), m.data);
  } else if (m.t === 'answer' && match) {
    const seat = seatOf(m.id);
    if (seat != null) match.answer(seat, Number(m.aid), m.value);
  }
}

function guestLeft(id) {
  if (!st) return;
  const p = st.players.find((q) => q.id === id);
  if (!p) return;
  st.players = st.players.filter((q) => q.id !== id);
  st.seen.delete(id);
  if (st.started) {
    const seat = seatOf(id);
    if (seat != null) match?.playerGone(seat);
  } else {
    app.toast(`${p.name} left the room`);
    sendLobby();
    renderLobby();
  }
}

async function hostStart() {
  if (!st || st.players.length < 2) { app.toast('Wait for at least one friend to join'); return; }
  const humans = st.players.slice(0, 4);
  const bots = makeBots(4 - humans.length, humans.map((h) => h.avatar));
  const seats = [
    ...humans.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, kind: p.id === myId ? 'local' : 'remote' })),
    ...bots.slice(0, 4 - humans.length).map((b) => ({ id: null, name: b.name, avatar: b.avatar, kind: 'bot', bot: b })),
  ];
  st.started = true;
  st.seats = seats;
  room.broadcast({ t: 'start', rounds: st.rounds, players: seats.map((s) => ({ id: s.id, name: s.name, avatar: s.avatar })) });
  table?.destroy();
  table = new Table(gameEl(), { players: seats, viewer: 0, mode: 'online', rounds: st.rounds, chip: `Room ${st.code}`, host: true });
  table.onMute = app.muteToggle;
  match = new Match({ mode: 'online', table, rounds: st.rounds, players: seats, room });
  const m = match;
  table.onLeave = () => app.confirmBox('Leave this game?<br><small>The room will close for everyone.</small>', 'Leave', () => leaveRoom());
  app.setLeave(() => table?.onLeave?.());
  app.show('game');
  const res = await m.run();
  if (match !== m) return; // room already closed
  match = null;
  table?.destroy();
  table = null;
  if (res === 'again' && st) {
    st.started = false;
    st.seats = null;
    if (st.players.length < 2) {
      app.toast('Your friends left the room');
      sendLobby();
      renderLobby();
      app.show('online');
      return;
    }
    hostStart();
    return;
  }
  stopRoom();
  app.goHome();
}

// ---------- guest ----------
async function joinRoom(raw) {
  const code = cleanCode(raw);
  if (code.length !== 5) { app.toast('Enter the 5-letter room code'); return; }
  const done = busy('Joining room...');
  const r = new RoomGuest(code);
  try {
    await r.open();
  } catch (e) {
    done();
    app.toast("Couldn't reach the game server. Check your internet.");
    return;
  }
  room = r;
  st = { host: false, code, rounds: 5, players: [], joined: false, rewarded: false };
  room.lost = (why) => leaveRoom(why === 'host' ? 'The host left the room.' : 'Connection lost.');
  room.on(guestMsg);
  const hello = () => room?.send({ t: 'hello', name: save.name, avatar: save.avatar });
  hello();
  const retry = setInterval(hello, 2000);
  setTimeout(() => {
    clearInterval(retry);
    done();
    if (room === r && !st?.joined) leaveRoom('Room not found. Check the code and try again.');
  }, 10000);
  st.stopHello = () => { clearInterval(retry); done(); };
}

function guestMsg(m) {
  if (!st || st.host) return;
  switch (m.t) {
    case 'lobby': {
      if (!Array.isArray(m.players) || !m.players.some((p) => p.id === myId)) return;
      if (!st.joined) { st.joined = true; st.stopHello?.(); audio.play('chime'); }
      st.players = m.players.slice(0, 4).map((p) => ({ id: String(p.id), name: cleanName(p.name), avatar: cleanAvatar(p.avatar) }));
      st.rounds = m.rounds === 10 ? 10 : 5;
      if (!table) { renderLobby(); app.show('online'); }
      break;
    }
    case 'reject':
      leaveRoom(m.reason === 'full' ? 'This room is full.' : 'This game has already started.');
      break;
    case 'start': guestStart(m); break;
    case 'ui':
      if (!table || !REMOTE_UI.has(m.m) || !Array.isArray(m.a)) return;
      if (m.m === 'results') guestResults(m.a[0]);
      else {
        try { table[m.m](...m.a); } catch (e) { console.error(e); }
      }
      break;
    case 'ask':
      if (!table) return;
      st.askId = m.aid;
      table.ask(String(m.kind), m.args || {}).then((v) => { if (v != null && room && st?.askId === m.aid) room.send({ t: 'answer', aid: m.aid, value: v }); });
      break;
    case 'cancel':
      if (table && st.askId === m.aid) table.cancelAsk();
      break;
    case 'closed': leaveRoom('The host closed the room.'); break;
    case 'hostgone': leaveRoom('The host left the room.'); break;
    default:
  }
}

function guestStart(m) {
  if (!Array.isArray(m.players) || m.players.length !== 4) return;
  const mySeat = m.players.findIndex((p) => p.id === myId);
  if (mySeat < 0) return;
  st.joined = true;
  st.stopHello?.();
  st.mySeat = mySeat;
  st.rewarded = false;
  const rounds = m.rounds === 10 ? 10 : 5;
  table?.destroy();
  table = new Table(gameEl(), {
    players: m.players.map((p) => ({ name: cleanName(p.name), avatar: cleanAvatar(p.avatar) })),
    viewer: mySeat, mode: 'online', rounds, chip: `Room ${st.code}`, host: false,
  });
  table.onMute = app.muteToggle;
  table.onAction = (type, data) => {
    if (type === 'result') { if (data === 'home') leaveRoom(); return; }
    room?.send({ t: 'act', type, data });
  };
  table.onLeave = () => app.confirmBox('Leave this game?', 'Leave', () => leaveRoom());
  app.setLeave(() => table?.onLeave?.());
  app.show('game');
}

function guestResults(data) {
  const me = data?.ranked?.find?.((r) => r.seat === st.mySeat);
  let rewards = null;
  if (me && !st.rewarded) {
    st.rewarded = true;
    const xpGain = [100, 60, 40, 25][me.place - 1] || 25;
    const ups = addXP(xpGain);
    rewards = { prize: null, xpGain, level: save.level, ups };
  }
  table.results(data, rewards);
}
