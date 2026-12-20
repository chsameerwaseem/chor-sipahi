// The game table as one player sees it: seats, chits, bubbles, overlays and taps.
// The engine tells it what happened (seat numbers, chit numbers, roles); it never decides the game.
// In online games the host's engine drives every phone's table over the network.

import { ROLES, AVATARS, roleArt, roleIcon, avatarSvg, carpet, handcuffs, logoCrown } from './art.js';
import { audio, vibrate } from './audio.js';
import { T, wait, rand, fmt, esc, confetti, coinFly, floatText, sparkle, shake, countUp } from './fx.js';
import { EMOTES, SUSPECT_SET, BADSHAH_SET, WAZIR_SET } from './bots.js';

const EMOTE_LABEL = {
  notme: 'Not me!', innocent: 'Innocent', trust: 'Trust me', nervous: 'Uh oh...', laugh: 'Haha',
  think: 'Hmm...', hurry: 'Hurry!', crown: 'Bow!', eyes: 'Watching',
};
const SLOT_T = [0.47, 0.47, 0.54, 0.47];
const settle = (anim, ms) => Promise.race([anim.finished.catch(() => {}), wait(ms + 80)]);
const num = (v, max) => Math.min(max, Math.max(0, Number(v) | 0));
const SFX_OK = new Set(['fanfare', 'chime', 'drumroll', 'caught', 'wrong', 'coins', 'coin', 'whoosh', 'rustle', 'unfold',
  'win', 'lose', 'tick', 'bubble', 'grab', 'splash', 'whistle', 'levelup', 'tap', 'back']);

// Table methods the host is allowed to call on a guest's phone.
export const REMOTE_UI = new Set([
  'round', 'hint', 'makeChits', 'shuffle', 'grabStart', 'taken', 'setMine', 'grabEnd', 'peek', 'openPrompt',
  'openChit', 'tag', 'seatClass', 'bubble', 'emoteBubble', 'timer', 'stopTimer', 'splash', 'spotlight', 'wobble',
  'cuff', 'shake', 'sparkleSeat', 'coinFly', 'scores', 'sfx', 'duck', 'vibrate', 'confetti', 'emotes',
  'clearActions', 'scoreboard', 'closeScoreboard', 'results', 'clearRound', 'playerLeft',
]);

export class Table {
  constructor(root, { players, viewer = null, mode = 'cpu', rounds = 5, chip = '', host = true }) {
    this.root = root;
    this.players = players.map((p) => ({ name: String(p.name || 'Player').slice(0, 12), avatar: num(p.avatar, AVATARS.length - 1) }));
    this.viewer = viewer;
    this.mode = mode;
    this.rounds = rounds;
    this.chip = chip;
    this.host = host;
    this.chits = [];
    this.mine = null;
    this.timers = new Set();
    this.onAction = () => {};
    this.onLeave = null;
    this.onMute = null;
    this.onResize = () => this.layout();
    addEventListener('resize', this.onResize);
    this.render();
  }

  destroy() {
    this.dead = true;
    removeEventListener('resize', this.onResize);
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.askDone?.(null);
    this.root.querySelectorAll('.g-overlay').forEach((o) => o.remove());
    this.root.classList.remove('spot');
    document.querySelectorAll('.float-text, .fly-coin, .spark').forEach((e) => e.remove());
  }

  later(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); if (!this.dead) fn(); }, T(ms));
    this.timers.add(id);
    return id;
  }

  // ---------- who sits where ----------
  pos(seat) { return this.viewer == null ? seat : (seat - this.viewer + 4) % 4; }
  label(seat, cap = true) {
    if (seat === this.viewer) return cap ? 'You' : 'you';
    return esc(this.players[seat]?.name ?? '');
  }
  av(seat) { return this.seatEls[seat].querySelector('.av'); }

  render() {
    const soundOn = audio.sfxOn || audio.musicOn;
    const chip = this.mode === 'cpu'
      ? `<div class="coin-pill small pot" title="Prize pot"><span class="coin"></span><b>${esc(this.chip)}</b></div>`
      : `<div class="mode-chip">${esc(this.chip)}</div>`;
    this.root.innerHTML = `
      <div class="g-top">
        <button class="icon-btn" data-g="leave" aria-label="Leave game"><svg><use href="#i-back"/></svg></button>
        <div class="g-round">Round <b class="rn">1</b> / ${this.rounds}</div>
        ${chip}
        <button class="icon-btn" data-g="mute" aria-label="Sound"><svg><use href="#${soundOn ? 'i-sound-on' : 'i-sound-off'}"/></svg></button>
      </div>
      <div class="board">
        <div class="table">${carpet()}</div>
        ${this.players.map((p, seat) => this.seatHTML(seat)).join('')}
        <div class="chit-layer"></div>
        <div class="spotlight"></div>
        <div class="splash"></div>
      </div>
      <div class="g-bottom">
        <div class="g-hint"></div>
        <div class="g-actions"></div>
      </div>`;
    const $ = (s) => this.root.querySelector(s);
    this.board = $('.board');
    this.chitLayer = $('.chit-layer');
    this.spot = $('.spotlight');
    this.splashEl = $('.splash');
    this.hintEl = $('.g-hint');
    this.actionsEl = $('.g-actions');
    this.seatEls = this.players.map((p, seat) => $(`.seat[data-seat="${seat}"]`));
    $('[data-g="leave"]').onclick = () => { audio.play('back'); this.onLeave?.(); };
    $('[data-g="mute"]').onclick = (e) => this.onMute?.(e.currentTarget);
    this.layout();
  }

  seatHTML(seat) {
    const me = seat === this.viewer;
    return `<div class="seat seat-${this.pos(seat)}${me ? ' me' : ''}" data-seat="${seat}">
      <div class="av-wrap">
        <svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/></svg>
        <div class="av">${avatarSvg(this.players[seat].avatar)}</div>
        <div class="role-tag"></div>
        <div class="cuffs"></div>
      </div>
      <div class="nameplate"><span class="nm">${me ? 'You' : esc(this.players[seat].name)}</span><span class="sc">0</span></div>
      <div class="bubble"></div>
    </div>`;
  }

  layout() {
    if (!this.board) return;
    const b = this.board.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const tsize = Math.min(b.width * 0.6, b.height * 0.52);
    this.tsize = tsize;
    this.board.style.setProperty('--tsize', `${tsize}px`);
    this.board.style.setProperty('--cw', `${Math.round(Math.max(38, Math.min(56, tsize * 0.2)))}px`);
    this.center = { x: b.width / 2, y: b.height / 2 };
    this.slots = this.players.map((p, seat) => {
      const c = this.seatCenter(seat), t = SLOT_T[this.pos(seat)];
      return { x: c.x + (this.center.x - c.x) * t, y: c.y + (this.center.y - c.y) * t };
    });
    for (const ch of this.chits) this.place(ch);
  }

  seatCenter(seat) {
    const b = this.board.getBoundingClientRect();
    const r = this.seatEls[seat].querySelector('.av-wrap').getBoundingClientRect();
    return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
  }

  // ---------- chits ----------
  posOf(loc) {
    if (loc.type === 'table') return { x: this.center.x + loc.fx * this.tsize / 2, y: this.center.y + loc.fy * this.tsize / 2 };
    if (loc.type === 'slot') return this.slots[loc.seat];
    return this.center;
  }
  tf(p, rot = 0, s = 1) { return `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${s})`; }
  place(ch) { ch.el.style.transform = this.tf(this.posOf(ch.loc), ch.rot); }

  moveChit(ch, loc, { rot = rand(-8, 8), dur = 430, lift = 1.25 } = {}) {
    const p0 = this.posOf(ch.loc), p1 = this.posOf(loc), r0 = ch.rot;
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 - 26 };
    ch.loc = loc;
    ch.rot = rot;
    const to = this.tf(p1, rot);
    const a = ch.el.animate([
      { transform: this.tf(p0, r0) },
      { transform: this.tf(mid, r0 + 180, lift), offset: 0.5 },
      { transform: this.tf(p1, rot + 360) },
    ], { duration: T(dur), easing: 'cubic-bezier(.3,.6,.35,1)' });
    ch.el.style.transform = to;
    return settle(a, T(dur));
  }

  makeChits(n = 4) {
    n = Math.min(4, Math.max(1, Number(n) | 0));
    this.chitLayer.innerHTML = '';
    this.chits = [];
    this.mine = null;
    this.grabPending = null;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div');
      el.className = 'chit';
      el.innerHTML = '<div class="ci"><div class="face front"></div><div class="face back"></div></div>';
      this.chitLayer.appendChild(el);
      const ch = { el, idx: i, owner: null, loc: { type: 'center' }, rot: rand(-12, 12) };
      this.chits.push(ch);
      this.place(ch);
    }
  }

  async shuffle(spots) {
    this.layout();
    audio.play('rustle', 1.3);
    const R = this.tsize * 0.17, steps = 12;
    await Promise.all(this.chits.map((ch, i) => {
      const frames = [];
      for (let k = 0; k <= steps; k++) {
        const a = ((i * 90 + k * 60) * Math.PI) / 180;
        const r = R * Math.sin((Math.PI * k) / steps);
        frames.push({ transform: this.tf({ x: this.center.x + Math.cos(a) * r, y: this.center.y + Math.sin(a) * r }, ch.rot + k * 60) });
      }
      return settle(ch.el.animate(frames, { duration: T(1300), easing: 'ease-in-out' }), T(1300));
    }));
    audio.play('whoosh');
    await Promise.all(this.chits.map((ch, i) => {
      const s = spots?.[i] || { fx: 0, fy: 0 };
      return this.moveChit(ch, { type: 'table', fx: Number(s.fx) || 0, fy: Number(s.fy) || 0 }, { rot: rand(-35, 35), dur: 480, lift: 1.1 });
    }));
  }

  grabStart() {
    if (this.viewer == null || this.mine) return;
    for (const ch of this.chits) {
      if (ch.owner != null) continue;
      ch.el.classList.add('clickable');
      ch.el.onclick = () => {
        if (this.mine || ch.owner != null || this.grabPending != null) return;
        this.grabPending = ch.idx;
        this.onAction('grab', ch.idx);
      };
    }
  }

  taken(idx, seat) {
    const ch = this.chits[idx];
    if (!ch || ch.owner != null) return Promise.resolve();
    ch.owner = seat;
    ch.el.classList.remove('clickable');
    ch.el.onclick = null;
    if (seat === this.viewer) {
      for (const c of this.chits) { c.el.classList.remove('clickable'); c.el.onclick = null; }
    } else if (this.grabPending === idx) this.grabPending = null;
    audio.play('grab');
    return this.moveChit(ch, { type: 'slot', seat });
  }

  setMine(idx, role) {
    if (!ROLES[role] || !this.chits[idx]) return;
    this.mine = { idx, role };
  }

  grabEnd() {
    for (const ch of this.chits) { ch.el.classList.remove('clickable'); ch.el.onclick = null; }
  }

  peek(seats = []) {
    for (const seat of (Array.isArray(seats) ? seats : []).slice(0, 4)) {
      const ch = this.chits.find((c) => c.owner === seat);
      if (!ch) continue;
      this.later(rand(100, 1200), () => {
        const t = ch.el.style.transform;
        ch.el.animate([{ transform: t }, { transform: `${t} scale(1.18) rotate(10deg)` }, { transform: t }], { duration: T(450) });
      });
    }
  }

  // The viewer opens their own chit, sees their role card, then tells the engine.
  async openPrompt() {
    if (!this.mine) return;
    const ch = this.chits[this.mine.idx];
    this.hint('open');
    ch.el.classList.add('clickable', 'glow');
    await new Promise((res) => { ch.el.onclick = res; this.later(3500, res); });
    if (this.dead) return;
    ch.el.onclick = null;
    ch.el.classList.remove('clickable', 'glow');
    this.openChit(this.mine.idx, this.mine.role);
    audio.play('unfold');
    await wait(250);
    await this.roleCard(this.mine.role);
    if (!this.dead) this.onAction('opened');
  }

  openChit(idx, role) {
    const ch = this.chits[idx];
    if (!ch || !ROLES[role] || ch.el.classList.contains('open')) return;
    const R = ROLES[role];
    ch.el.style.setProperty('--rc', R.color);
    ch.el.querySelector('.back').innerHTML = `<div class="art">${roleArt(role, 'head')}</div><div class="rn">${R.name}</div>`;
    ch.el.classList.add('open');
  }

  wobble(idx, ms = 1500) {
    const ch = this.chits[idx];
    if (!ch) return;
    const t0 = ch.el.style.transform, frames = [];
    for (let i = 0; i <= 10; i++) frames.push({ transform: `${t0} scale(${1 + i * 0.025}) rotate(${i % 2 ? 7 : -7}deg)` });
    frames.push({ transform: t0 });
    ch.el.animate(frames, { duration: T(ms), easing: 'ease-in' });
  }

  async clearRound() {
    audio.play('whoosh');
    await Promise.all(this.chits.map((ch) => settle(ch.el.animate([
      { transform: ch.el.style.transform, opacity: 1 },
      { transform: this.tf(this.center, ch.rot + 180, 0.3), opacity: 0 },
    ], { duration: T(380), easing: 'ease-in', fill: 'forwards' }), T(380))));
    this.chitLayer.innerHTML = '';
    this.chits = [];
    this.mine = null;
    this.players.forEach((p, seat) => {
      this.tag(seat, null);
      this.seatEls[seat].querySelector('.cuffs').classList.remove('show');
      this.seatEls[seat].classList.remove('is-badshah', 'is-wazir', 'suspect', 'pickable');
    });
  }

  // ---------- seats and bubbles ----------
  round(n) { this.root.querySelector('.rn').textContent = num(n, 99); }

  tag(seat, kind) {
    const t = this.seatEls[seat]?.querySelector('.role-tag');
    if (!t) return;
    if (!kind || (kind !== 'suspect' && !ROLES[kind])) { t.classList.remove('show'); return; }
    t.innerHTML = roleIcon(kind);
    t.style.setProperty('--rc', kind === 'suspect' ? '#ff3b55' : ROLES[kind].color);
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
  }

  seatClass(seat, cls, on) {
    if (!['is-badshah', 'is-wazir', 'suspect', 'gone'].includes(cls)) return;
    this.seatEls[seat]?.classList.toggle(cls, !!on);
  }

  showBubble(seat, html, ms) {
    const b = this.seatEls[seat]?.querySelector('.bubble');
    if (!b) return;
    b.innerHTML = html;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(b._t);
    b._t = setTimeout(() => b.classList.remove('show'), T(ms));
    audio.play('bubble');
  }

  // Plain text bubble; "{x}" becomes the target's name ("you" on the target's own phone).
  bubble(seat, text, target = null, ms = 1800) {
    const who = target != null && this.players[target] ? this.label(target, false) : 'them';
    this.showBubble(seat, esc(String(text)).replace('{x}', who), ms);
  }

  emoteBubble(seat, id, target = null) {
    const E = EMOTES[id];
    if (!E) return;
    const who = target != null && this.players[target] ? this.label(target, false) : 'them';
    const text = E.t.replace('{x}', who);
    this.showBubble(seat, `<span class="be">${E.e}</span>${text ? ` ${text}` : ''}`, 1700);
  }

  hint(kind, d = {}) {
    const R = ROLES[d.role];
    const em = (s) => `<span class="em">${this.label(s)}</span>`;
    let html = '';
    switch (kind) {
      case 'shuffle': html = 'Shuffling the chits...'; break;
      case 'grab': html = this.viewer == null || this.mine ? 'Everyone is grabbing a chit...' : 'Grab a chit, quick!'; break;
      case 'grabbed': html = 'Nice grab!'; break;
      case 'tooSlow': html = 'Too slow! Here is yours.'; break;
      case 'open': html = 'Tap your chit to open it!'; break;
      case 'wait': html = 'Waiting for everyone...'; break;
      case 'whoRole':
        if (!R) break;
        html = d.seat === this.viewer
          ? `You are the ${R.name}! ${d.role === 'badshah' ? 'Show everyone.' : 'Step forward.'}`
          : `Who is the ${R.name}? ${d.role === 'badshah' ? '👑' : '📜'}`;
        break;
      case 'revealed':
        if (!R) break;
        html = `<span class="em" style="color:${R.color}">${this.label(d.seat)}</span> ${d.seat === this.viewer ? 'are' : 'is'} the ${R.name}!`;
        break;
      case 'hunt': {
        const sus = Array.isArray(d.suspects) ? d.suspects : [];
        if (this.viewer == null) html = `${em(d.wazir)}, find the Chor! Talk it out, then tap a suspect.`;
        else if (d.wazir === this.viewer) html = 'Find the <span class="em">Chor</span>! Watch them, then tap a suspect.';
        else if (sus.includes(this.viewer)) html = `Bluff time! Convince ${em(d.wazir)} you are not the Chor.`;
        else html = `${em(d.wazir)} is hunting the Chor...`;
        break;
      }
      case 'picked': html = `${this.label(d.wazir)} picked <span class="em">${this.label(d.accused, false)}</span>!`; break;
      case 'caught': html = `${this.label(d.wazir)} caught the Chor!`; break;
      case 'escaped': html = d.chor === this.viewer ? "You escaped with the Wazir's 800!" : "The Chor escaped with the Wazir's 800!"; break;
      case 'timeUp': html = "Time's up! A random pick..."; break;
      case 'passPick': html = `${em(d.seat)}, pick a chit!`; break;
      default: html = '';
    }
    const inner = html ? `<span>${html}</span>` : '';
    if (this.hintEl.innerHTML === inner) return;
    this.hintEl.innerHTML = inner;
    if (inner) this.hintEl.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 250 });
  }

  timer(seat, ms, tick = false) {
    const ring = this.seatEls[seat]?.querySelector('.ring');
    if (!ring) return;
    this.stopTimer(seat);
    void ring.getBoundingClientRect();
    ring.style.setProperty('--dur', `${T(ms)}ms`);
    ring.classList.add('run');
    if (tick && seat === this.viewer) ring._ticks = [3000, 2000, 1000].map((left) => this.later(ms - left, () => audio.play('tick')));
  }

  stopTimer(seat) {
    const ring = this.seatEls[seat]?.querySelector('.ring');
    if (!ring) return;
    ring.classList.remove('run');
    (ring._ticks || []).forEach((id) => { clearTimeout(id); this.timers.delete(id); });
    ring._ticks = [];
  }

  splash(text, cls = '', hold = 900) {
    const s = this.splashEl;
    s.className = `splash ${['round', 'good', 'bad'].includes(cls) ? cls : ''}`;
    s.textContent = String(text);
    audio.play('splash');
    const a = s.animate([
      { transform: 'translateY(-50%) scale(0.2)', opacity: 0 },
      { transform: 'translateY(-50%) scale(1.15)', opacity: 1, offset: 0.22 },
      { transform: 'translateY(-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translateY(-50%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translateY(-50%) scale(1.3)', opacity: 0 },
    ], { duration: T(hold + 700), easing: 'ease-out' });
    return settle(a, T(hold + 700));
  }

  spotlight(seat) {
    if (seat == null || !this.seatEls[seat]) {
      this.spot.classList.remove('on');
      this.root.classList.remove('spot');
      return;
    }
    const c = this.seatCenter(seat), s = this.slots[seat];
    const x = (c.x + s.x) / 2, y = (c.y + s.y) / 2;
    const r = Math.hypot(c.x - s.x, c.y - s.y) / 2 + 54;
    this.spot.style.background = `radial-gradient(circle at ${x}px ${y}px, transparent ${r}px, rgba(8,0,20,.74) ${r + 34}px)`;
    this.spot.classList.add('on');
    this.root.classList.add('spot');
  }

  cuff(seat) {
    const c = this.seatEls[seat]?.querySelector('.cuffs');
    if (!c) return;
    c.innerHTML = handcuffs();
    c.classList.remove('show');
    void c.offsetWidth;
    c.classList.add('show');
  }

  shake() { shake(this.board, 7, 380); }
  sparkleSeat(seat, role) { if (this.seatEls[seat]) sparkle(this.av(seat), role === 'badshah' ? 16 : 10, ROLES[role]?.color || '#ffe066'); }
  coinFly(from, to) {
    if (!this.seatEls[from] || !this.seatEls[to]) return;
    coinFly(this.av(from), this.av(to), { count: 8, onEach: () => audio.play('coin') });
  }

  scores(list = []) {
    for (const s of list) {
      const el = this.seatEls[s.seat];
      if (!el) continue;
      const g = num(s.gain, 99999), total = num(s.total, 999999);
      floatText(this.av(s.seat), `+${fmt(g)}`, { color: g ? '#ffd23f' : '#ff9aa5', size: g >= 800 ? 30 : 24 });
      const sc = el.querySelector('.sc');
      countUp(sc, Number(sc.textContent.replace(/,/g, '')) || 0, total);
    }
  }

  sfx(name, arg) {
    if (!SFX_OK.has(name)) return;
    audio.play(name, arg == null ? undefined : Math.min(8, Math.max(0, Number(arg) || 0)));
  }
  duck(level) { audio.duck(Math.min(1, Math.max(0, Number(level) || 1))); }
  vibrate(p) {
    const ok = typeof p === 'number' ? Math.min(400, Math.max(0, p))
      : Array.isArray(p) ? p.slice(0, 5).map((x) => Math.min(300, Math.max(0, Number(x) || 0))) : 0;
    vibrate(ok);
  }
  confetti(opts = {}) { confetti({ count: num(opts.count || 90, 200), x: Number(opts.x) || 0.5, y: Number(opts.y) || 0.4 }); }

  playerLeft(seat) {
    if (!this.seatEls[seat]) return;
    this.seatClass(seat, 'gone', true);
    this.bubble(seat, '📴 Left. A bot plays now.', null, 2600);
  }

  // ---------- taps the engine asks for ----------
  clearActions() { this.actionsEl.innerHTML = ''; }

  ask(kind, args = {}) {
    this.cancelAsk();
    return new Promise((resolve) => {
      let settled = false;
      const finish = (v) => {
        if (settled) return;
        settled = true;
        this.askDone = null;
        cleanup();
        resolve(v);
      };
      let cleanup = () => {};
      this.askDone = finish;
      if (kind === 'reveal') {
        const role = ROLES[args.role] ? args.role : 'badshah';
        this.actionsEl.innerHTML = `<button class="btn ${role === 'badshah' ? 'gold' : 'blue'} act-btn">${role === 'badshah' ? '👑 I am the Badshah!' : '📜 I am the Wazir!'}</button>`;
        const btn = this.actionsEl.querySelector('button');
        btn.onclick = () => { audio.play('tap'); finish(true); };
        cleanup = () => { if (btn.isConnected) this.clearActions(); };
      } else if (kind === 'accuse') {
        const seats = (args.suspects || []).filter((s) => this.seatEls[s]);
        for (const s of seats) {
          const el = this.seatEls[s];
          el.classList.add('pickable');
          el.onclick = () => { audio.play('tap'); finish(s); };
        }
        cleanup = () => seats.forEach((s) => { this.seatEls[s].classList.remove('pickable'); this.seatEls[s].onclick = null; });
      } else finish(null);
    });
  }

  cancelAsk() { this.askDone?.(null); }

  emotes(d = {}) {
    if (this.viewer == null) return;
    const sus = Array.isArray(d.suspects) ? d.suspects : [];
    let set, target = null;
    if (d.wazir === this.viewer) set = WAZIR_SET;
    else if (sus.includes(this.viewer)) { set = SUSPECT_SET; target = sus.find((s) => s !== this.viewer); }
    else set = BADSHAH_SET;
    const label = (id) => (id === 'accuse' ? `It's ${esc(this.players[target]?.name ?? '')}` : EMOTE_LABEL[id]);
    this.actionsEl.innerHTML = `<div class="emote-bar">${set.map((id) =>
      `<button class="emote" data-e="${id}"><span class="e">${EMOTES[id].e}</span><span class="t">${label(id)}</span></button>`).join('')}</div>`;
    const buttons = [...this.actionsEl.querySelectorAll('.emote')];
    let sent = 0, cooling = false;
    buttons.forEach((b) => {
      b.onclick = () => {
        if (cooling || sent >= 4) return;
        sent++;
        cooling = true;
        this.onAction('emote', { id: b.dataset.e, target });
        buttons.forEach((x) => { x.disabled = true; });
        setTimeout(() => {
          cooling = false;
          if (sent < 4) buttons.forEach((x) => { x.disabled = false; });
        }, 900);
      };
    });
  }

  // ---------- pass & play ----------
  passPick(free) {
    return new Promise((res) => {
      for (const idx of free) {
        const c = this.chits[idx];
        c.el.classList.add('clickable');
        c.el.onclick = () => {
          for (const x of this.chits) { x.el.classList.remove('clickable'); x.el.onclick = null; }
          res(idx);
        };
      }
    });
  }

  privacy(avatar, top, big, small, button) {
    const ov = document.createElement('div');
    ov.className = 'g-overlay privacy-ov';
    ov.innerHTML = `<div class="privacy">
        ${avatar != null ? `<div class="pv-av">${avatarSvg(avatar)}</div>` : `<div class="pv-crown">${logoCrown()}</div>`}
        <div class="pv-t">${top}</div>
        <div class="pv-name">${big}</div>
        <div class="pv-s">${small}</div>
        <button class="btn green pv-btn">${button}</button>
      </div>`;
    this.root.appendChild(ov);
    return new Promise((res) => {
      ov.querySelector('.pv-btn').onclick = () => {
        audio.play('tap');
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 230);
        res();
      };
    });
  }

  // ---------- overlays ----------
  roleCard(role, { title = 'You are the', button = null, auto = 2800 } = {}) {
    const R = ROLES[role];
    const ov = document.createElement('div');
    ov.className = 'g-overlay role-ov';
    ov.innerHTML = `<div class="role-card" style="--rc:${R.color};--rd:${R.dark}">
        <div class="rc-top"><div class="rc-rays"></div><div class="rc-art">${roleArt(role)}</div></div>
        <div class="rc-you">${title}</div>
        <div class="rc-name">${R.name}</div>
        <div class="rc-en">${R.en}</div>
        <div class="rc-pts"><span class="coin"></span>${role === 'chor' ? 'Steal 800!' : `${fmt(R.pts)} points`}</div>
        <div class="rc-tip">${R.tip}</div>
        ${button ? `<button class="btn green rc-btn">${button}</button>` : '<div class="rc-tap">Tap to continue</div>'}
      </div>`;
    this.root.appendChild(ov);
    audio.play(role === 'badshah' ? 'fanfare' : role === 'chor' ? 'whistle' : 'chime');
    this.later(200, () => sparkle(ov.querySelector('.rc-art'), 14, R.color));
    return new Promise((res) => {
      const close = () => {
        if (ov._closed) return;
        ov._closed = true;
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 230);
        res();
      };
      if (button) ov.querySelector('.rc-btn').onclick = () => { audio.play('tap'); close(); };
      else { ov.onclick = close; this.later(auto, close); }
    });
  }

  scoreboard(d = {}) {
    this.closeScoreboard();
    const rows = (d.rows || []).filter((r) => this.players[r.seat] && ROLES[r.role]);
    const last = d.round === d.total;
    const ov = document.createElement('div');
    ov.className = 'g-overlay sb-ov';
    ov.innerHTML = `<div class="panel sb-panel">
        <div class="panel-head">${last ? 'Final Round' : `Round ${num(d.round, 99)} of ${num(d.total, 99)}`}</div>
        <div class="sb-result ${d.correct ? 'good' : 'bad'}">${d.correct ? 'The Chor was caught! 🚔' : 'The Chor escaped! 💨'}</div>
        <div class="sb-rows">${rows.map((r, i) => `
          <div class="sb-row${r.seat === this.viewer ? ' me' : ''}">
            <span class="sb-rank">${i + 1}</span>
            <span class="sb-av">${avatarSvg(this.players[r.seat].avatar)}</span>
            <span class="sb-name">${this.label(r.seat)}</span>
            <span class="sb-role">${roleIcon(r.role)}<b>+${fmt(num(r.gain, 99999))}</b></span>
            <span class="sb-total">${fmt(num(r.total, 999999))}</span>
          </div>`).join('')}</div>
        <button class="btn green sb-next">${last ? 'See Results' : 'Next Round'}</button>
        <div class="sb-bar"><i style="animation-duration:${T(5000)}ms"></i></div>
      </div>`;
    this.root.appendChild(ov);
    this.sbEl = ov;
    ov.querySelector('.sb-next').onclick = () => {
      audio.play('tap');
      this.closeScoreboard();
      this.onAction('next');
    };
  }

  closeScoreboard() {
    const ov = this.sbEl;
    if (!ov || ov._closed) return;
    ov._closed = true;
    ov.classList.add('out');
    setTimeout(() => ov.remove(), 230);
    this.sbEl = null;
  }

  // d: { ranked: [{seat, score, place}], tie }, rewards: { prize, xpGain, level, ups } (vs computer only)
  results(d = {}, rewards = null) {
    const ranked = (d.ranked || []).filter((r) => this.players[r.seat]);
    if (ranked.length < 4) return;
    const placeOf = (seat) => ranked.find((r) => r.seat === seat)?.place;
    const myPlace = this.viewer != null ? placeOf(this.viewer) : 0;
    let title;
    if (this.viewer != null) title = myPlace === 1 ? (d.tie ? "IT'S A TIE!" : 'YOU WIN!') : ['', '', '2nd Place', '3rd Place', '4th Place'][myPlace];
    else title = d.tie ? "It's a Tie!" : `${this.players[ranked[0].seat].name} Wins!`;
    const happy = this.viewer == null || myPlace === 1;
    if (happy) {
      audio.play('win');
      confetti({ count: 160 });
      this.later(500, () => confetti({ count: 90, x: 0.2, y: 0.5 }));
      this.later(800, () => confetti({ count: 90, x: 0.8, y: 0.5 }));
    } else audio.play(myPlace === 2 ? 'chime' : 'lose');
    const pod = (i) => {
      const r = ranked[i];
      return `<div class="pod pod-${i + 1} pl-${r.place}${r.seat === this.viewer ? ' me' : ''}">
          <div class="pod-av">${avatarSvg(this.players[r.seat].avatar)}${r.place === 1 ? `<div class="pod-crown">${logoCrown()}</div>` : ''}</div>
          <div class="pod-name">${this.label(r.seat)}</div>
          <div class="pod-score">${fmt(num(r.score, 999999))}</div>
          <div class="pod-block"><span>${r.place}</span></div>
        </div>`;
    };
    const guest = this.mode === 'online' && !this.host;
    const ov = document.createElement('div');
    ov.className = 'g-overlay res-ov';
    ov.innerHTML = `<div class="results">
        <div class="res-rays"></div>
        <div class="res-title${happy ? ' gold' : ''}">${esc(title)}</div>
        <div class="podium">${pod(1)}${pod(0)}${pod(2)}</div>
        <div class="res-4th">${ranked[3].place}. ${this.label(ranked[3].seat)} · ${fmt(num(ranked[3].score, 999999))}</div>
        ${rewards ? `<div class="res-rewards">
            ${rewards.prize != null ? `<div class="rw"><span class="coin"></span><b>+${fmt(num(rewards.prize, 1e7))}</b><small>coins</small></div>` : ''}
            <div class="rw"><span class="xp">XP</span><b>+${num(rewards.xpGain, 1e5)}</b><small>Level ${num(rewards.level, 999)}</small></div>
          </div>` : '<div class="res-gap"></div>'}
        ${guest
          ? '<div class="res-wait">Waiting for the host to play again...</div><div class="res-btns"><button class="btn blue" data-r="home">Leave Room</button></div>'
          : '<div class="res-btns"><button class="btn blue" data-r="home">Home</button><button class="btn green" data-r="again">Play Again</button></div>'}
      </div>`;
    this.root.appendChild(ov);
    if (rewards?.prize) this.later(600, () => { audio.play('coins', 8); sparkle(ov.querySelector('.rw .coin'), 12); });
    if (rewards?.ups?.length) this.later(1500, () => this.levelUp(ov, rewards.ups[rewards.ups.length - 1]));
    ov.querySelectorAll('[data-r]').forEach((b) => {
      b.onclick = () => { audio.play('tap'); this.onAction('result', b.dataset.r); };
    });
  }

  levelUp(ov, up) {
    audio.play('levelup');
    const d = document.createElement('div');
    d.className = 'levelup';
    d.innerHTML = `<div class="lu-star">★</div><div class="lu-t">LEVEL UP!</div><div class="lu-l">Level ${num(up.level, 999)}</div>
      <div class="lu-r"><span class="coin"></span>+${fmt(num(up.reward, 1e7))} coins</div>`;
    ov.appendChild(d);
    confetti({ count: 80, y: 0.3 });
    d.onclick = () => d.remove();
    this.later(2800, () => d.remove());
  }
}
