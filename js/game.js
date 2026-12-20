// One match of Chor Sipahi: the table, the chits, the rounds and the results.

import { ROLES, ROLE_ORDER, roleArt, roleIcon, avatarSvg, carpet, handcuffs, logoCrown } from './art.js';
import { audio, vibrate } from './audio.js';
import { T, wait, rand, pick, shuffle, fmt, esc, confetti, coinFly, floatText, sparkle, shake, countUp } from './fx.js';
import { save, persist, addXP } from './store.js';
import { EMOTES, SUSPECT_SET, BADSHAH_SET, WAZIR_SET, planEmotes, HumanModel, wazirGuess } from './bots.js';

const ABORT = Symbol('abort');
const PRIZE_SPLIT = [0.6, 0.3, 0.1, 0];
const EMOTE_LABEL = {
  notme: 'Not me!', innocent: 'Innocent', trust: 'Trust me', nervous: 'Uh oh...', laugh: 'Haha',
  think: 'Hmm...', hurry: 'Hurry!', crown: 'Bow!', eyes: 'Watching',
};

export class Match {
  constructor({ mode, table, rounds, players, debugRoles }) {
    this.mode = mode; // 'cpu' (you vs 3 bots) or 'pass' (4 people on one phone)
    this.table = table;
    this.roundsTotal = rounds;
    this.players = players.map((p, i) => ({ ...p, seat: i, score: 0, role: null, chit: null, last: null }));
    this.human = mode === 'cpu' ? this.players.find((p) => p.human) : null;
    this.debugRoles = debugRoles;
    this.model = new HumanModel();
    this.chits = [];
    this.timers = new Set();
    this.aborted = false;
    this.phaseOpen = false;
    this.abortP = new Promise((_, rej) => { this.rejectAbort = rej; });
    this.abortP.catch(() => {});
    this.mine = { caught: 0, missed: 0, escaped: 0, jailed: 0, roles: { badshah: 0, wazir: 0, sipahi: 0, chor: 0 } };
    this.root = document.getElementById('screen-game');
    this.onResize = () => this.layout();
  }

  // ---------- timing that stops cleanly when the player leaves ----------
  guard(p) { return Promise.race([p, this.abortP]); }
  sleep(ms) { return this.guard(wait(ms)); }
  later(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); if (!this.aborted) fn(); }, T(ms));
    this.timers.add(id);
    return id;
  }
  abort() {
    if (this.aborted) return;
    this.aborted = true;
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.rejectAbort(ABORT);
  }

  async run() {
    this.render();
    addEventListener('resize', this.onResize);
    try {
      await this.sleep(350);
      this.layout();
      for (this.round = 1; this.round <= this.roundsTotal; this.round++) await this.playRound();
      return await this.finish();
    } catch (e) {
      if (e !== ABORT) console.error(e);
      return 'home';
    } finally {
      removeEventListener('resize', this.onResize);
      audio.duck(1);
      this.root.querySelectorAll('.g-overlay').forEach((o) => o.remove());
      this.root.classList.remove('spot');
      document.querySelectorAll('.float-text, .fly-coin, .spark').forEach((e) => e.remove());
    }
  }

  // ---------- building the table ----------
  render() {
    const cpu = this.mode === 'cpu';
    const soundOn = audio.sfxOn || audio.musicOn;
    this.root.innerHTML = `
      <div class="g-top">
        <button class="icon-btn" data-g="leave" aria-label="Leave game"><svg><use href="#i-back"/></svg></button>
        <div class="g-round">Round <b class="rn">1</b> / ${this.roundsTotal}</div>
        ${cpu ? `<div class="coin-pill small pot" title="Prize pot"><span class="coin"></span><b>${fmt(this.table.entry * 4)}</b></div>` : '<div class="mode-chip">Pass &amp; Play</div>'}
        <button class="icon-btn" data-g="mute" aria-label="Sound"><svg><use href="#${soundOn ? 'i-sound-on' : 'i-sound-off'}"/></svg></button>
      </div>
      <div class="board">
        <div class="table">${carpet()}</div>
        ${this.players.map((p) => this.seatHTML(p)).join('')}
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
    this.seatEls = this.players.map((p) => $(`.seat-${p.seat}`));
    $('[data-g="leave"]').onclick = () => { audio.play('back'); this.onLeave?.(); };
    $('[data-g="mute"]').onclick = (e) => this.onMute?.(e.currentTarget);
    this.layout();
  }

  seatHTML(p) {
    const me = this.mode === 'cpu' && p.human;
    return `<div class="seat seat-${p.seat}${me ? ' me' : ''}" data-seat="${p.seat}">
      <div class="av-wrap">
        <svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/></svg>
        <div class="av">${avatarSvg(p.avatar)}</div>
        <div class="role-tag"></div>
        <div class="cuffs"></div>
      </div>
      <div class="nameplate"><span class="nm">${esc(me ? 'You' : p.name)}</span><span class="sc">0</span></div>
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
    this.slots = this.players.map((p) => {
      const c = this.seatCenter(p.seat);
      const t = [0.47, 0.47, 0.54, 0.47][p.seat];
      return { x: c.x + (this.center.x - c.x) * t, y: c.y + (this.center.y - c.y) * t };
    });
    for (const ch of this.chits) this.place(ch);
  }

  seatCenter(i) {
    const b = this.board.getBoundingClientRect();
    const r = this.seatEls[i].querySelector('.av-wrap').getBoundingClientRect();
    return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
  }

  // ---------- chits ----------
  makeChit(role) {
    const el = document.createElement('div');
    el.className = 'chit';
    el.innerHTML = '<div class="ci"><div class="face front"></div><div class="face back"></div></div>';
    this.chitLayer.appendChild(el);
    const ch = { el, role, owner: null, loc: { type: 'center' }, rot: rand(-12, 12) };
    this.place(ch);
    return ch;
  }

  posOf(loc) {
    if (loc.type === 'table') return { x: this.center.x + loc.fx * this.tsize / 2, y: this.center.y + loc.fy * this.tsize / 2 };
    if (loc.type === 'slot') return this.slots[loc.seat];
    return this.center;
  }

  tf(p, rot = 0, s = 1) {
    return `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${s})`;
  }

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
    return a.finished.catch(() => {});
  }

  openChit(ch) {
    if (ch.el.classList.contains('open')) return;
    const R = ROLES[ch.role];
    ch.el.style.setProperty('--rc', R.color);
    ch.el.querySelector('.back').innerHTML = `<div class="art">${roleArt(ch.role, 'head')}</div><div class="rn">${R.name}</div>`;
    ch.el.classList.add('open');
  }

  scatter(n) {
    const pts = [];
    for (let tries = 0; pts.length < n && tries < 800; tries++) {
      const a = rand(0, Math.PI * 2), r = rand(0.12, 0.58);
      const p = { fx: Math.cos(a) * r, fy: Math.sin(a) * r };
      if (pts.every((q) => Math.hypot(q.fx - p.fx, q.fy - p.fy) > 0.5)) pts.push(p);
    }
    while (pts.length < n) pts.push({ fx: rand(-0.4, 0.4), fy: rand(-0.4, 0.4) });
    return pts;
  }

  // ---------- seats, bubbles, hints ----------
  av(i) { return this.seatEls[i].querySelector('.av'); }

  setTag(i, role) {
    const t = this.seatEls[i].querySelector('.role-tag');
    if (!role) { t.classList.remove('show'); return; }
    t.innerHTML = roleIcon(role);
    t.style.setProperty('--rc', role === 'suspect' ? '#ff3b55' : ROLES[role].color);
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
  }

  bubble(i, html, ms = 1800) {
    const b = this.seatEls[i].querySelector('.bubble');
    b.innerHTML = html;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
    clearTimeout(b._t);
    b._t = setTimeout(() => b.classList.remove('show'), T(ms));
    audio.play('bubble');
  }

  hint(html) {
    const inner = html ? `<span>${html}</span>` : '';
    if (this.hintEl.innerHTML === inner) return;
    this.hintEl.innerHTML = inner;
    if (html) this.hintEl.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 250 });
  }

  clearActions() { this.actionsEl.innerHTML = ''; }

  startTimer(i, ms, tick = false) {
    const ring = this.seatEls[i].querySelector('.ring');
    this.stopTimer(i);
    void ring.getBoundingClientRect();
    ring.style.setProperty('--dur', `${T(ms)}ms`);
    ring.classList.add('run');
    if (tick) ring._ticks = [3000, 2000, 1000].map((left) => this.later(ms - left, () => audio.play('tick')));
  }

  stopTimer(i) {
    const ring = this.seatEls[i].querySelector('.ring');
    ring.classList.remove('run');
    (ring._ticks || []).forEach((id) => { clearTimeout(id); this.timers.delete(id); });
    ring._ticks = [];
  }

  splash(text, cls = '', hold = 900) {
    const s = this.splashEl;
    s.className = `splash ${cls}`;
    s.textContent = text;
    audio.play('splash');
    const a = s.animate([
      { transform: 'translateY(-50%) scale(0.2)', opacity: 0 },
      { transform: 'translateY(-50%) scale(1.15)', opacity: 1, offset: 0.22 },
      { transform: 'translateY(-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translateY(-50%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translateY(-50%) scale(1.3)', opacity: 0 },
    ], { duration: T(hold + 700), easing: 'ease-out' });
    return this.guard(a.finished.catch(() => {}));
  }

  spotlight(seat) {
    if (seat == null) { this.spot.classList.remove('on'); this.root.classList.remove('spot'); return; }
    const c = this.seatCenter(seat), s = this.slots[seat];
    const x = (c.x + s.x) / 2, y = (c.y + s.y) / 2;
    const r = Math.hypot(c.x - s.x, c.y - s.y) / 2 + 54;
    this.spot.style.background = `radial-gradient(circle at ${x}px ${y}px, transparent ${r}px, rgba(8,0,20,.74) ${r + 34}px)`;
    this.spot.classList.add('on');
    this.root.classList.add('spot');
  }

  cuff(i) {
    const c = this.seatEls[i].querySelector('.cuffs');
    c.innerHTML = handcuffs();
    c.classList.remove('show');
    void c.offsetWidth;
    c.classList.add('show');
  }

  nameOf(p, cap = true) {
    if (p === this.human) return cap ? 'You' : 'you';
    return esc(p.name);
  }

  // ---------- one round ----------
  async playRound() {
    this.layout();
    this.root.querySelector('.rn').textContent = this.round;
    this.clearActions();
    this.hint('');
    audio.duck(0.6);
    await this.splash(`Round ${this.round}`, 'round', 650);
    this.chits = shuffle(ROLE_ORDER).map((r) => this.makeChit(r));
    this.hint('Shuffling the chits...');
    await this.shuffleChits();
    if (this.mode === 'cpu') await this.pickCPU();
    else await this.pickPass();
    for (const p of this.players) p.role = p.chit.role;
    if (this.mode === 'cpu') await this.openMine();
    await this.reveal('badshah');
    const bad = this.byRole('badshah');
    this.bubble(bad.seat, 'Wazir, catch the Chor! 🔎', 1800);
    await this.sleep(1100);
    await this.reveal('wazir');
    const accused = await this.guessPhase();
    const correct = await this.resolve(accused);
    await this.scoreboard(correct);
    await this.clearRound();
  }

  byRole(r) { return this.players.find((p) => p.role === r); }

  async shuffleChits() {
    audio.play('rustle', 1.3);
    const R = this.tsize * 0.17;
    const steps = 12;
    const anims = this.chits.map((ch, i) => {
      const frames = [];
      for (let k = 0; k <= steps; k++) {
        const a = ((i * 90 + k * 60) * Math.PI) / 180;
        const r = R * Math.sin((Math.PI * k) / steps);
        frames.push({ transform: this.tf({ x: this.center.x + Math.cos(a) * r, y: this.center.y + Math.sin(a) * r }, ch.rot + k * 60) });
      }
      return ch.el.animate(frames, { duration: T(1300), easing: 'ease-in-out' }).finished.catch(() => {});
    });
    await this.guard(Promise.all(anims));
    audio.play('whoosh');
    const spots = this.scatter(4);
    await this.guard(Promise.all(this.chits.map((ch, i) =>
      this.moveChit(ch, { type: 'table', ...spots[i] }, { rot: rand(-35, 35), dur: 480, lift: 1.1 }))));
  }

  // Debug helper (?roles=wazir,chor) so every role can be tested quickly.
  forceRole(ch) {
    const want = this.debugRoles?.[(this.round - 1) % this.debugRoles.length];
    if (!want || ch.role === want) return;
    const other = this.chits.find((c) => c.role === want);
    [other.role, ch.role] = [ch.role, other.role];
  }

  pickCPU() {
    const me = this.human;
    const bots = this.players.filter((p) => !p.human);
    this.hint('Grab a chit, quick!');
    return this.guard(new Promise((resolve) => {
      let taken = 0;
      const free = () => this.chits.filter((c) => c.owner == null);
      const take = (ch, p) => {
        if (ch.owner != null || p.chit) return;
        if (p === me) { this.forceRole(ch); this.stopTimer(me.seat); }
        ch.owner = p.seat;
        p.chit = ch;
        ch.el.classList.remove('clickable');
        ch.el.onclick = null;
        audio.play('grab');
        this.moveChit(ch, { type: 'slot', seat: p.seat });
        if (++taken === 4) this.later(550, resolve);
      };
      const botGrab = (p) => { const f = free(); if (f.length && !p.chit) take(pick(f), p); };
      const rushBots = () => bots.forEach((b, k) => this.later(rand(150, 450) + k * 170, () => botGrab(b)));
      for (const ch of this.chits) {
        ch.el.classList.add('clickable');
        ch.el.onclick = () => {
          if (me.chit || ch.owner != null) return;
          take(ch, me);
          this.hint('Nice grab!');
          rushBots();
        };
      }
      bots.forEach((b) => this.later(rand(2600, 5600) * (b.bot?.speed || 1), () => {
        botGrab(b);
        if (!me.chit && free().length === 1) {
          this.later(700, () => {
            if (me.chit) return;
            this.hint('Too slow! The last one is yours.');
            take(free()[0], me);
          });
        }
      }));
      this.startTimer(me.seat, 7000, true);
      this.later(7000, () => {
        if (me.chit) return;
        const f = free();
        if (f.length) { this.hint('Too slow! Here is yours.'); take(pick(f), me); }
        rushBots();
      });
    }));
  }

  async pickPass() {
    const start = (this.round - 1) % 4;
    for (let k = 0; k < 4; k++) {
      const p = this.players[(start + k) % 4];
      await this.privacy(p.avatar, 'Pass the phone to', esc(p.name), 'Everyone else, look away!', `I'm ${esc(p.name)}`);
      this.hint(`<span class="em">${esc(p.name)}</span>, pick a chit!`);
      const ch = await this.guard(new Promise((res) => {
        for (const c of this.chits) {
          if (c.owner != null) continue;
          c.el.classList.add('clickable');
          c.el.onclick = () => res(c);
        }
      }));
      for (const c of this.chits) { c.el.classList.remove('clickable'); c.el.onclick = null; }
      if (k === 0) this.forceRole(ch);
      ch.owner = p.seat;
      p.chit = ch;
      audio.play('grab');
      await this.guard(this.moveChit(ch, { type: 'slot', seat: p.seat }));
      audio.play('unfold');
      await this.roleCard(ch.role, { title: `${esc(p.name)}, you are the`, button: 'Got it! Hide it' });
    }
    await this.privacy(null, 'Everyone has a chit!', 'Ready?', 'Put the phone where everyone can see it.', 'Reveal the Badshah');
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
    return this.guard(new Promise((res) => {
      ov.querySelector('.pv-btn').onclick = () => {
        audio.play('tap');
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 230);
        res();
      };
    }));
  }

  async openMine() {
    const me = this.human, ch = me.chit;
    for (const p of this.players) {
      if (p === me) continue;
      this.later(rand(100, 1200), () => {
        const t = p.chit.el.style.transform;
        p.chit.el.animate([{ transform: t }, { transform: `${t} scale(1.18) rotate(10deg)` }, { transform: t }], { duration: T(450) });
      });
    }
    this.hint('Tap your chit to open it!');
    ch.el.classList.add('clickable', 'glow');
    await this.guard(new Promise((res) => { ch.el.onclick = res; this.later(3500, res); }));
    ch.el.onclick = null;
    ch.el.classList.remove('clickable', 'glow');
    this.openChit(ch);
    audio.play('unfold');
    this.mine.roles[ch.role]++;
    await this.sleep(250);
    await this.roleCard(ch.role);
  }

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
    return this.guard(new Promise((res) => {
      const close = () => {
        if (ov._closed) return;
        ov._closed = true;
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 230);
        res();
      };
      if (button) ov.querySelector('.rc-btn').onclick = () => { audio.play('tap'); close(); };
      else { ov.onclick = close; this.later(auto, close); }
    }));
  }

  actionButton(label, color, timeout) {
    this.actionsEl.innerHTML = `<button class="btn ${color} act-btn">${label}</button>`;
    const btn = this.actionsEl.querySelector('button');
    return this.guard(new Promise((res) => {
      const done = () => {
        if (btn._done) return;
        btn._done = true;
        this.clearActions();
        res();
      };
      btn.onclick = () => { audio.play('tap'); done(); };
      this.later(timeout, done);
    }));
  }

  async reveal(role) {
    const p = this.byRole(role);
    const R = ROLES[role];
    if (p === this.human) {
      this.hint(role === 'badshah' ? 'You are the Badshah! Show everyone.' : 'You are the Wazir! Step forward.');
      await this.actionButton(role === 'badshah' ? '👑 I am the Badshah!' : '📜 I am the Wazir!', role === 'badshah' ? 'gold' : 'blue', 5000);
    } else {
      this.hint(role === 'badshah' ? 'Who is the Badshah? 👑' : 'Who is the Wazir? 📜');
      await this.sleep(this.mode === 'pass' ? 1000 : rand(800, 1400));
    }
    this.openChit(p.chit);
    audio.play(role === 'badshah' ? 'fanfare' : 'chime');
    this.setTag(p.seat, role);
    this.seatEls[p.seat].classList.add(`is-${role}`);
    sparkle(this.av(p.seat), role === 'badshah' ? 16 : 10, R.color);
    this.bubble(p.seat, role === 'badshah' ? "I'm the Badshah! 👑" : "I'm the Wazir! 📜", 1700);
    const verb = p === this.human ? 'are' : 'is';
    this.hint(`<span class="em" style="color:${R.color}">${this.nameOf(p)}</span> ${verb} the ${R.name}!`);
    await this.sleep(1350);
  }

  sendEmote(p, id, target, log) {
    const E = EMOTES[id];
    const who = target ? (target === this.human ? 'you' : esc(target.name)) : 'them';
    const text = E.t.replace('{x}', who);
    this.bubble(p.seat, `<span class="be">${E.e}</span>${text ? ` ${text}` : ''}`, 1700);
    log?.push({ seat: p.seat, emote: id });
  }

  emoteBar(set, me, target, log) {
    if (!set.length) return;
    const label = (id) => (id === 'accuse' ? `It's ${esc(target.name)}` : EMOTE_LABEL[id]);
    this.actionsEl.innerHTML = `<div class="emote-bar">${set.map((id) =>
      `<button class="emote" data-e="${id}"><span class="e">${EMOTES[id].e}</span><span class="t">${label(id)}</span></button>`).join('')}</div>`;
    const buttons = [...this.actionsEl.querySelectorAll('.emote')];
    let sent = 0, cooling = false;
    buttons.forEach((b) => {
      b.onclick = () => {
        if (cooling || sent >= 4 || !this.phaseOpen) return;
        sent++;
        cooling = true;
        this.sendEmote(me, b.dataset.e, target, log);
        buttons.forEach((x) => { x.disabled = true; });
        setTimeout(() => {
          cooling = false;
          if (sent < 4) buttons.forEach((x) => { x.disabled = false; });
        }, 900);
      };
    });
  }

  botPlead(s, suspects, log, windowMs) {
    const other = suspects.find((x) => x !== s);
    for (const m of planEmotes(s.bot, s.role, windowMs)) {
      this.later(m.t, () => { if (this.phaseOpen) this.sendEmote(s, m.emote, other, log); });
    }
  }

  tapSuspect(suspects, wazir, timeout) {
    return this.guard(new Promise((res) => {
      let done = false;
      const finish = (p) => {
        if (done) return;
        done = true;
        for (const s of suspects) {
          const el = this.seatEls[s.seat];
          el.classList.remove('pickable');
          el.onclick = null;
        }
        this.stopTimer(wazir.seat);
        res(p);
      };
      for (const s of suspects) {
        const el = this.seatEls[s.seat];
        el.classList.add('pickable');
        el.onclick = () => { audio.play('tap'); finish(s); };
      }
      if (timeout) {
        this.startTimer(wazir.seat, timeout, true);
        this.later(timeout, () => {
          if (done) return;
          this.hint("Time's up! A random pick...");
          finish(pick(suspects));
        });
      }
    }));
  }

  async guessPhase() {
    const wazir = this.byRole('wazir');
    const suspects = this.players.filter((p) => p.role === 'chor' || p.role === 'sipahi');
    for (const s of suspects) {
      this.setTag(s.seat, 'suspect');
      this.seatEls[s.seat].classList.add('suspect');
    }
    const log = [];
    const me = this.human;
    this.phaseOpen = true;
    let accused;
    if (this.mode === 'pass') {
      this.hint(`<span class="em">${esc(wazir.name)}</span>, find the Chor! Talk it out, then tap a suspect.`);
      accused = await this.tapSuspect(suspects, wazir, 0);
    } else if (wazir === me) {
      for (const s of suspects) this.botPlead(s, suspects, log, 9000);
      this.hint('Find the <span class="em">Chor</span>! Watch them, then tap a suspect.');
      this.emoteBar(WAZIR_SET, me, null, log);
      accused = await this.tapSuspect(suspects, wazir, 15000);
    } else {
      for (const s of suspects) if (s !== me) this.botPlead(s, suspects, log, 7000);
      const bad = this.byRole('badshah');
      if (bad !== me && Math.random() < 0.45) this.later(rand(2500, 5000), () => this.sendEmote(bad, pick(BADSHAH_SET), null, log));
      if (Math.random() < 0.5) this.later(rand(900, 2500), () => this.sendEmote(wazir, 'think', null, log));
      if (suspects.includes(me)) {
        this.hint(`Bluff time! Convince <span class="em">${esc(wazir.name)}</span> you are not the Chor.`);
        this.emoteBar(SUSPECT_SET, me, suspects.find((s) => s !== me), log);
      } else {
        this.hint(`<span class="em">${esc(wazir.name)}</span> is hunting the Chor...`);
        this.emoteBar(BADSHAH_SET, me, null, log);
      }
      const think = rand(5800, 7800);
      this.startTimer(wazir.seat, think + 400);
      await this.sleep(think);
      this.stopTimer(wazir.seat);
      accused = wazirGuess(wazir.bot, suspects, log, this.model);
    }
    this.phaseOpen = false;
    this.clearActions();
    for (const s of suspects) this.seatEls[s.seat].classList.remove('suspect', 'pickable');
    if (me && (me.role === 'chor' || me.role === 'sipahi')) {
      this.model.record(me.role, log.filter((m) => m.seat === me.seat).map((m) => m.emote));
    }
    return accused;
  }

  async resolve(accused) {
    const wazir = this.byRole('wazir'), chor = this.byRole('chor'), sipahi = this.byRole('sipahi');
    const me = this.human;
    const correct = accused === chor;
    this.hint(`${this.nameOf(wazir)} picked <span class="em">${this.nameOf(accused, false)}</span>!`);
    this.bubble(wazir.seat, `👉 It's ${accused === me ? 'you' : esc(accused.name)}!`, 1500);
    this.setTag(accused.seat, 'suspect');
    this.spotlight(accused.seat);
    audio.duck(0.2);
    audio.play('drumroll', 1.5);
    const ce = accused.chit.el, t0 = ce.style.transform;
    const wob = [];
    for (let i = 0; i <= 10; i++) wob.push({ transform: `${t0} scale(${1 + i * 0.025}) rotate(${i % 2 ? 7 : -7}deg)` });
    wob.push({ transform: t0 });
    ce.animate(wob, { duration: T(1500), easing: 'ease-in' });
    await this.sleep(1600);
    this.openChit(accused.chit);
    audio.play('unfold');
    await this.sleep(450);
    if (correct) {
      audio.play('caught');
      vibrate(220);
      this.splash('CHOR CAUGHT!', 'good', 1100);
      this.cuff(chor.seat);
      this.setTag(chor.seat, 'chor');
      shake(this.board, 7, 380);
      if (this.mode === 'pass' || wazir === me) confetti({ count: 90, y: 0.45 });
      this.later(300, () => this.bubble(chor.seat, pick(['Nooo! 😭', 'Not fair! 😤', 'Oops! 😵']), 1800));
      this.later(1100, () => this.bubble(wazir.seat, pick(['Gotcha! 😎', 'Too easy! 😏', 'Caught you! 🕵️']), 1600));
      this.hint(`${this.nameOf(wazir)} caught the Chor!`);
      await this.sleep(1900);
    } else {
      audio.play('wrong');
      vibrate([80, 60, 80]);
      this.setTag(accused.seat, 'sipahi');
      this.splash('WRONG GUESS!', 'bad', 850);
      this.bubble(accused.seat, pick(['I told you! 😤', 'Not me! 🙄', 'Wrong! 😑']), 1500);
      await this.sleep(1500);
      this.spotlight(chor.seat);
      this.openChit(chor.chit);
      audio.play('unfold');
      this.setTag(chor.seat, 'chor');
      await this.sleep(400);
      this.bubble(chor.seat, pick(['Hehe! 😜', 'Too smart! 😎', 'Thank you! 🤑']), 1800);
      this.hint(`${chor === me ? 'You' : 'The Chor'} escaped with the Wazir's 800!`);
      this.splash('CHOR ESCAPED!', 'bad', 850);
      if (chor === me) confetti({ count: 70, y: 0.5 });
      await this.guard(coinFly(this.av(wazir.seat), this.av(chor.seat), { count: 8, onEach: () => audio.play('coin') }));
      await this.sleep(500);
    }
    for (const p of this.players) this.openChit(p.chit);
    this.setTag(sipahi.seat, 'sipahi');
    this.spotlight(null);
    audio.duck(0.6);
    const gain = { badshah: 1000, sipahi: 500, wazir: correct ? 800 : 0, chor: correct ? 0 : 800 };
    for (const p of this.players) {
      const g = gain[p.role], from = p.score;
      p.score += g;
      p.last = { role: p.role, gain: g };
      floatText(this.av(p.seat), `+${fmt(g)}`, { color: g ? '#ffd23f' : '#ff9aa5', size: g >= 800 ? 30 : 24 });
      countUp(this.seatEls[p.seat].querySelector('.sc'), from, p.score);
    }
    audio.play('coins', 5);
    if (me) {
      if (me.role === 'wazir') { if (correct) this.mine.caught++; else this.mine.missed++; }
      if (me.role === 'chor') { if (correct) this.mine.jailed++; else this.mine.escaped++; }
    }
    await this.sleep(1500);
    return correct;
  }

  scoreboard(correct) {
    const last = this.round === this.roundsTotal;
    const rows = [...this.players].sort((a, b) => b.score - a.score);
    const ov = document.createElement('div');
    ov.className = 'g-overlay sb-ov';
    ov.innerHTML = `<div class="panel sb-panel">
        <div class="panel-head">${last ? 'Final Round' : `Round ${this.round} of ${this.roundsTotal}`}</div>
        <div class="sb-result ${correct ? 'good' : 'bad'}">${correct ? 'The Chor was caught! 🚔' : 'The Chor escaped! 💨'}</div>
        <div class="sb-rows">${rows.map((p, i) => `
          <div class="sb-row${p === this.human ? ' me' : ''}">
            <span class="sb-rank">${i + 1}</span>
            <span class="sb-av">${avatarSvg(p.avatar)}</span>
            <span class="sb-name">${this.nameOf(p)}</span>
            <span class="sb-role">${roleIcon(p.last.role)}<b>+${fmt(p.last.gain)}</b></span>
            <span class="sb-total">${fmt(p.score)}</span>
          </div>`).join('')}</div>
        <button class="btn green sb-next">${last ? 'See Results' : 'Next Round'}</button>
        <div class="sb-bar"><i style="animation-duration:${T(5000)}ms"></i></div>
      </div>`;
    this.root.appendChild(ov);
    return this.guard(new Promise((res) => {
      const close = () => {
        if (ov._closed) return;
        ov._closed = true;
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 230);
        res();
      };
      ov.querySelector('.sb-next').onclick = () => { audio.play('tap'); close(); };
      this.later(5000, close);
    }));
  }

  async clearRound() {
    audio.play('whoosh');
    await this.guard(Promise.all(this.chits.map((ch) => ch.el.animate([
      { transform: ch.el.style.transform, opacity: 1 },
      { transform: this.tf(this.center, ch.rot + 180, 0.3), opacity: 0 },
    ], { duration: T(380), easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}))));
    this.chitLayer.innerHTML = '';
    this.chits = [];
    for (const p of this.players) {
      p.role = null;
      p.chit = null;
      this.setTag(p.seat, null);
      this.seatEls[p.seat].querySelector('.cuffs').classList.remove('show');
      this.seatEls[p.seat].classList.remove('is-badshah', 'is-wazir', 'suspect', 'pickable');
    }
    await this.sleep(250);
  }

  // ---------- end of the match ----------
  async finish() {
    this.hint('');
    const ranked = [...this.players].sort((a, b) => b.score - a.score);
    const places = new Map();
    for (let i = 0; i < ranked.length;) {
      let j = i;
      while (j + 1 < ranked.length && ranked[j + 1].score === ranked[i].score) j++;
      const share = PRIZE_SPLIT.slice(i, j + 1).reduce((a, b) => a + b, 0) / (j - i + 1);
      for (let k = i; k <= j; k++) places.set(ranked[k], { place: i + 1, share });
      i = j + 1;
    }
    const me = this.human;
    let prize = 0, xpGain = 0, ups = [];
    if (me) {
      const pl = places.get(me);
      prize = Math.round(this.table.entry * 4 * pl.share);
      xpGain = [100, 60, 40, 25][pl.place - 1];
      save.coins += prize;
      const st = save.stats;
      st.games++;
      if (pl.place === 1) st.wins++;
      st.rounds += this.roundsTotal;
      st.best = Math.max(st.best, me.score);
      st.caught += this.mine.caught;
      st.missed += this.mine.missed;
      st.escaped += this.mine.escaped;
      st.jailed += this.mine.jailed;
      for (const r in this.mine.roles) st.roles[r] += this.mine.roles[r];
      ups = addXP(xpGain);
      persist();
    }
    return this.results(ranked, places, { prize, xpGain, ups });
  }

  results(ranked, places, { prize, xpGain, ups }) {
    const me = this.human;
    const myPlace = me ? places.get(me).place : 0;
    const tie = places.get(ranked[1]).place === 1;
    let title;
    if (me) title = myPlace === 1 ? (tie ? "IT'S A TIE!" : 'YOU WIN!') : ['', '', '2nd Place', '3rd Place', '4th Place'][myPlace];
    else title = tie ? "It's a Tie!" : `${ranked[0].name} Wins!`;
    const happy = !me || myPlace === 1;
    if (happy) {
      audio.play('win');
      confetti({ count: 160 });
      this.later(500, () => confetti({ count: 90, x: 0.2, y: 0.5 }));
      this.later(800, () => confetti({ count: 90, x: 0.8, y: 0.5 }));
    } else audio.play(myPlace === 2 ? 'chime' : 'lose');
    const pod = (idx) => {
      const p = ranked[idx];
      const pl = places.get(p).place;
      return `<div class="pod pod-${idx + 1} pl-${pl}${p === me ? ' me' : ''}">
          <div class="pod-av">${avatarSvg(p.avatar)}${pl === 1 ? `<div class="pod-crown">${logoCrown()}</div>` : ''}</div>
          <div class="pod-name">${this.nameOf(p)}</div>
          <div class="pod-score">${fmt(p.score)}</div>
          <div class="pod-block"><span>${pl}</span></div>
        </div>`;
    };
    const ov = document.createElement('div');
    ov.className = 'g-overlay res-ov';
    ov.innerHTML = `<div class="results">
        <div class="res-rays"></div>
        <div class="res-title${happy ? ' gold' : ''}">${esc(title)}</div>
        <div class="podium">${pod(1)}${pod(0)}${pod(2)}</div>
        <div class="res-4th">${places.get(ranked[3]).place}. ${this.nameOf(ranked[3])} · ${fmt(ranked[3].score)}</div>
        ${me ? `<div class="res-rewards">
            <div class="rw"><span class="coin"></span><b>+${fmt(prize)}</b><small>coins</small></div>
            <div class="rw"><span class="xp">XP</span><b>+${xpGain}</b><small>Level ${save.level}</small></div>
          </div>` : '<div class="res-gap"></div>'}
        <div class="res-btns">
          <button class="btn blue" data-r="home">Home</button>
          <button class="btn green" data-r="again">Play Again</button>
        </div>
      </div>`;
    this.root.appendChild(ov);
    if (me && prize) this.later(600, () => { audio.play('coins', 8); sparkle(ov.querySelector('.rw .coin'), 12); });
    if (ups.length) this.later(1500, () => this.levelUp(ov, ups[ups.length - 1]));
    return this.guard(new Promise((res) => {
      ov.querySelectorAll('[data-r]').forEach((b) => {
        b.onclick = () => { audio.play('tap'); ov.remove(); res(b.dataset.r); };
      });
    }));
  }

  levelUp(ov, up) {
    audio.play('levelup');
    const d = document.createElement('div');
    d.className = 'levelup';
    d.innerHTML = `<div class="lu-star">★</div><div class="lu-t">LEVEL UP!</div><div class="lu-l">Level ${up.level}</div>
      <div class="lu-r"><span class="coin"></span>+${fmt(up.reward)} coins</div>`;
    ov.appendChild(d);
    confetti({ count: 80, y: 0.3 });
    d.onclick = () => d.remove();
    this.later(2800, () => d.remove());
  }
}
