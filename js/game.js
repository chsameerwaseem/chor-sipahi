// The game engine: rules, rounds, bots and timing.
// It runs on one phone (yours, or the host's in an online room) and tells every table what to show.

import { ROLE_ORDER } from './art.js';
import { T, wait, rand, pick, shuffle, esc } from './fx.js';
import { save, persist, addXP } from './store.js';
import { EMOTES, SUSPECT_SET, BADSHAH_SET, WAZIR_SET, planEmotes, HumanModel, wazirGuess, botTraits } from './bots.js';

const ABORT = Symbol('abort');
const PRIZE_SPLIT = [0.6, 0.3, 0.1, 0];
const GAIN = { badshah: 1000, sipahi: 500 };

export class Match {
  // mode: 'cpu' (you vs bots), 'pass' (4 people, one phone) or 'online' (this phone hosts a room)
  // players: [{ name, avatar, kind: 'local' | 'bot' | 'remote', bot?, id? }] by seat
  constructor({ mode, table, rounds, players, debugRoles = null, room = null, entry = 0 }) {
    this.mode = mode;
    this.table = table;
    this.room = room;
    this.entry = entry;
    this.roundsTotal = rounds;
    this.players = players.map((p, seat) => ({ ...p, seat, score: 0, role: null, chit: null, last: null }));
    this.local = mode === 'pass' ? null : (this.players.find((p) => p.kind === 'local')?.seat ?? null);
    this.debugRoles = mode === 'cpu' ? debugRoles : null;
    this.models = {};
    for (const p of this.players) if (p.kind !== 'bot') this.models[p.seat] = new HumanModel();
    this.timers = new Set();
    this.waiters = new Set();
    this.asks = new Map();
    this.askSeq = 0;
    this.aborted = false;
    this.abortP = new Promise((_, rej) => { this.rejectAbort = rej; });
    this.abortP.catch(() => {});
    this.mine = { caught: 0, missed: 0, escaped: 0, jailed: 0, roles: { badshah: 0, wazir: 0, sipahi: 0, chor: 0 } };
    table.onAction = (type, data) => this.action(this.local, type, data);
  }

  // ---------- timing that stops cleanly when the game is left ----------
  guard(p) { return Promise.race([p, this.abortP]); }
  sleep(ms) { return this.guard(wait(ms)); }
  later(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); if (!this.aborted) fn(); }, T(ms));
    this.timers.add(id);
    return id;
  }
  waitFor(check, ms) {
    return this.guard(new Promise((res) => {
      if (check()) { res(); return; }
      const w = { check, res };
      this.waiters.add(w);
      this.later(ms, () => { this.waiters.delete(w); res(); });
    }));
  }
  poke() {
    for (const w of [...this.waiters]) if (w.check()) { this.waiters.delete(w); w.res(); }
  }
  abort() {
    if (this.aborted) return;
    this.aborted = true;
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.rejectAbort(ABORT);
  }

  // ---------- talking to the tables ----------
  ui(m, ...a) {
    let r;
    try { r = this.table[m](...a); } catch (e) { console.error(e); }
    this.room?.broadcast({ t: 'ui', m, a });
    return r;
  }
  uiTo(seat, m, ...a) {
    const p = this.players[seat];
    if (!p || p.gone) return undefined;
    if (p.kind === 'local' && this.mode !== 'pass') return this.table[m](...a);
    if (p.kind === 'remote') this.room?.sendTo(p.id, { t: 'ui', m, a });
    return undefined;
  }
  uiWait(m, ...a) { return this.guard(Promise.resolve(this.ui(m, ...a))); }

  // Ask one human for a decision; resolves null on timeout.
  ask(seat, kind, args, ms) {
    const p = this.players[seat];
    if (!p || p.kind === 'bot' || p.gone) return Promise.resolve(null);
    return this.guard(new Promise((res) => {
      const id = ++this.askSeq;
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        this.asks.delete(id);
        res(v);
      };
      this.asks.set(id, { seat, finish });
      if (p.kind === 'local') this.table.ask(kind, args).then(finish);
      else this.room.sendTo(p.id, { t: 'ask', aid: id, kind, args });
      if (ms) {
        this.later(ms, () => {
          if (done) return;
          if (p.kind === 'local') this.table.cancelAsk();
          else this.room?.sendTo(p.id, { t: 'cancel', aid: id });
          finish(null);
        });
      }
    }));
  }
  answer(seat, aid, value) {
    const a = this.asks.get(aid);
    if (a && a.seat === seat) a.finish(value);
  }

  // A tap or message from a player.
  action(seat, type, data) {
    if (this.aborted) return;
    if (type === 'result') { if (seat === this.local) this.resultChoice?.(data === 'again' ? 'again' : 'home'); return; }
    if (seat == null) {
      if (this.mode === 'pass' && type === 'next') { this.nextAll = true; this.poke(); }
      return;
    }
    const p = this.players[seat];
    if (!p || p.kind === 'bot') return;
    if (type === 'grab') this.take(Number(data), seat);
    else if (type === 'opened') { this.opened?.add(seat); this.poke(); }
    else if (type === 'next') { this.nexts?.add(seat); this.poke(); }
    else if (type === 'emote') this.emote(seat, data?.id);
  }

  // A friend left an online game: a bot takes the seat.
  playerGone(seat) {
    const p = this.players[seat];
    if (!p || p.kind !== 'remote' || p.gone) return;
    p.gone = true;
    p.kind = 'bot';
    p.bot = botTraits();
    delete this.models[seat];
    this.ui('playerLeft', seat);
    for (const a of [...this.asks.values()]) if (a.seat === seat) a.finish(null);
    if (this.grabbing && p.chit == null) this.later(rand(400, 1200), () => this.botGrab(p));
    this.poke();
  }

  humans() { return this.players.filter((p) => p.kind !== 'bot'); }
  byRole(r) { return this.players.find((p) => p.role === r); }

  // ---------- the match ----------
  async run() {
    try {
      await this.sleep(350);
      this.table.layout();
      for (this.round = 1; this.round <= this.roundsTotal; this.round++) await this.playRound();
      return await this.finish();
    } catch (e) {
      if (e !== ABORT) console.error(e);
      return 'home';
    } finally {
      for (const id of this.timers) clearTimeout(id);
      this.timers.clear();
      this.table.duck(1);
    }
  }

  async playRound() {
    this.ui('round', this.round);
    this.ui('clearActions');
    this.ui('hint', '');
    this.ui('duck', 0.6);
    await this.uiWait('splash', `Round ${this.round}`, 'round', 650);
    this.roles = shuffle(ROLE_ORDER);
    this.owner = [null, null, null, null];
    for (const p of this.players) { p.role = null; p.chit = null; }
    this.ui('makeChits', 4);
    this.ui('hint', 'shuffle');
    await this.uiWait('shuffle', this.scatter(4));
    if (this.mode === 'pass') await this.pickPass();
    else await this.grabPhase();
    for (const p of this.players) p.role = this.roles[p.chit];
    await this.openPhase();
    await this.reveal('badshah');
    this.ui('bubble', this.byRole('badshah').seat, 'Wazir, catch the Chor! 🔎');
    await this.sleep(1100);
    await this.reveal('wazir');
    const accused = await this.guessPhase();
    const correct = await this.resolve(accused);
    await this.scoreboardPhase(correct);
    await this.uiWait('clearRound');
    await this.sleep(250);
  }

  scatter(n) {
    const pts = [];
    for (let tries = 0; pts.length < n && tries < 800; tries++) {
      const a = rand(0, Math.PI * 2), r = rand(0.12, 0.58);
      const p = { fx: +(Math.cos(a) * r).toFixed(3), fy: +(Math.sin(a) * r).toFixed(3) };
      if (pts.every((q) => Math.hypot(q.fx - p.fx, q.fy - p.fy) > 0.5)) pts.push(p);
    }
    while (pts.length < n) pts.push({ fx: +rand(-0.4, 0.4).toFixed(3), fy: +rand(-0.4, 0.4).toFixed(3) });
    return pts;
  }

  // Debug helper (?roles=wazir,chor) so every role can be tested quickly.
  forceRole(idx) {
    const want = this.debugRoles?.[(this.round - 1) % this.debugRoles.length];
    if (!want || this.roles[idx] === want) return;
    const j = this.roles.indexOf(want);
    [this.roles[idx], this.roles[j]] = [this.roles[j], this.roles[idx]];
  }

  freeChit() {
    const f = [0, 1, 2, 3].filter((i) => this.owner[i] == null);
    return f.length ? pick(f) : null;
  }
  botGrab(p) { if (this.grabbing && p.chit == null) this.take(this.freeChit(), p.seat); }
  rushBots() {
    this.players.filter((p) => p.kind === 'bot' && p.chit == null)
      .forEach((b, k) => this.later(rand(150, 450) + k * 170, () => this.botGrab(b)));
  }

  // Everyone grabs at once; bots wait a little so people get a fair chance.
  grabPhase() {
    this.ui('hint', 'grab');
    return this.guard(new Promise((resolve) => {
      this.grabbing = true;
      this.grabDone = resolve;
      this.ui('grabStart');
      for (const p of this.players) {
        if (p.kind === 'bot') this.later(rand(2600, 5600) * (p.bot?.speed || 1), () => this.botGrab(p));
        else this.ui('timer', p.seat, 7000, true);
      }
      this.later(7000, () => {
        for (const p of this.players) if (p.chit == null && p.kind !== 'bot') this.take(this.freeChit(), p.seat, 'tooSlow');
        this.rushBots();
      });
    }));
  }

  take(idx, seat, why = null) {
    const p = this.players[seat];
    if (!this.grabbing || !(idx >= 0 && idx < 4) || this.owner[idx] != null || !p || p.chit != null) return;
    if (p.kind === 'local') this.forceRole(idx);
    this.owner[idx] = seat;
    p.chit = idx;
    if (p.kind !== 'bot') {
      this.ui('stopTimer', seat);
      this.uiTo(seat, 'setMine', idx, this.roles[idx]);
      this.uiTo(seat, 'hint', why || 'grabbed');
    }
    this.ui('taken', idx, seat);
    const left = this.players.filter((q) => q.chit == null);
    if (!left.length) {
      this.grabbing = false;
      this.ui('grabEnd');
      this.later(550, this.grabDone);
      return;
    }
    if (left.every((q) => q.kind === 'bot')) this.rushBots();
    else if (left.length === 1) {
      this.later(700, () => { if (left[0].chit == null) this.take(this.freeChit(), left[0].seat, 'tooSlow'); });
    }
  }

  async pickPass() {
    const start = (this.round - 1) % 4;
    for (let k = 0; k < 4; k++) {
      const p = this.players[(start + k) % 4];
      await this.guard(this.table.privacy(p.avatar, 'Pass the phone to', esc(p.name), 'Everyone else, look away!', `I'm ${esc(p.name)}`));
      this.table.hint('passPick', { seat: p.seat });
      const free = [0, 1, 2, 3].filter((i) => this.owner[i] == null);
      const idx = await this.guard(this.table.passPick(free));
      this.owner[idx] = p.seat;
      p.chit = idx;
      await this.guard(this.table.taken(idx, p.seat));
      this.table.sfx('unfold');
      await this.guard(this.table.roleCard(this.roles[idx], { title: `${esc(p.name)}, you are the`, button: 'Got it! Hide it' }));
    }
    await this.guard(this.table.privacy(null, 'Everyone has a chit!', 'Ready?', 'Put the phone where everyone can see it.', 'Reveal the Badshah'));
  }

  // Every player opens their own chit on their own phone; bots just peek.
  async openPhase() {
    this.ui('peek', this.players.filter((p) => p.kind === 'bot').map((p) => p.seat));
    if (this.mode === 'pass') return;
    if (this.mode === 'cpu') this.mine.roles[this.players[this.local].role]++;
    this.opened = new Set();
    this.ui('openPrompt');
    await this.waitFor(() => this.humans().every((p) => this.opened.has(p.seat)), 9000);
    this.opened = null;
  }

  async reveal(role) {
    const p = this.byRole(role);
    const human = p.kind !== 'bot' && this.mode !== 'pass';
    this.ui('hint', 'whoRole', { role, seat: human ? p.seat : null });
    if (human) await this.ask(p.seat, 'reveal', { role }, 5000);
    else await this.sleep(this.mode === 'pass' ? 1000 : rand(800, 1400));
    this.ui('openChit', p.chit, role);
    this.ui('sfx', role === 'badshah' ? 'fanfare' : 'chime');
    this.ui('tag', p.seat, role);
    this.ui('seatClass', p.seat, `is-${role}`, true);
    this.ui('sparkleSeat', p.seat, role);
    this.ui('bubble', p.seat, role === 'badshah' ? "I'm the Badshah! 👑" : "I'm the Wazir! 📜", null, 1700);
    this.ui('hint', 'revealed', { seat: p.seat, role });
    await this.sleep(1350);
  }

  botEmote(p, id, target = null) {
    if (!this.phaseOpen) return;
    this.ui('emoteBubble', p.seat, id, target);
    this.log.push({ seat: p.seat, emote: id });
  }

  botPlead(s, suspects, windowMs) {
    const other = suspects.find((x) => x !== s);
    for (const m of planEmotes(s.bot, s.role, windowMs)) this.later(m.t, () => this.botEmote(s, m.emote, other.seat));
  }

  // A human sent an emote (checked here, so nobody can cheat by sending odd messages).
  emote(seat, id) {
    if (!this.phaseOpen || !EMOTES[id]) return;
    const p = this.players[seat];
    const suspect = p.role === 'chor' || p.role === 'sipahi';
    const allowed = p.role === 'wazir' ? WAZIR_SET : suspect ? SUSPECT_SET : BADSHAH_SET;
    if (!allowed.includes(id)) return;
    const now = Date.now(), st = this.sent[seat] || (this.sent[seat] = { n: 0, at: 0 });
    if (st.n >= 4 || now - st.at < 700) return;
    st.n++;
    st.at = now;
    const other = id === 'accuse' ? this.players.find((q) => q !== p && (q.role === 'chor' || q.role === 'sipahi')) : null;
    this.ui('emoteBubble', seat, id, other ? other.seat : null);
    this.log.push({ seat, emote: id });
  }

  async guessPhase() {
    const wazir = this.byRole('wazir');
    const suspects = this.players.filter((p) => p.role === 'chor' || p.role === 'sipahi');
    for (const s of suspects) {
      this.ui('tag', s.seat, 'suspect');
      this.ui('seatClass', s.seat, 'suspect', true);
    }
    const d = { wazir: wazir.seat, suspects: suspects.map((s) => s.seat) };
    this.log = [];
    this.sent = {};
    this.phaseOpen = true;
    this.ui('hint', 'hunt', d);
    if (this.mode !== 'pass') this.ui('emotes', d);
    const humanWazir = wazir.kind !== 'bot';
    for (const s of suspects) if (s.kind === 'bot') this.botPlead(s, suspects, humanWazir ? 9000 : 7000);
    const bad = this.byRole('badshah');
    if (bad.kind === 'bot' && this.mode !== 'pass' && Math.random() < 0.45) this.later(rand(2500, 5000), () => this.botEmote(bad, pick(BADSHAH_SET)));
    let accused = null;
    if (humanWazir) {
      const ms = this.mode === 'pass' ? 0 : 15000;
      if (ms) this.ui('timer', wazir.seat, ms, true);
      const v = await this.ask(wazir.seat, 'accuse', { suspects: d.suspects }, ms);
      this.ui('stopTimer', wazir.seat);
      accused = suspects.find((s) => s.seat === v) || null;
      if (!accused) {
        this.ui('hint', 'timeUp');
        accused = pick(suspects);
        await this.sleep(700);
      }
    } else {
      if (Math.random() < 0.5) this.later(rand(900, 2500), () => this.botEmote(wazir, 'think'));
      const think = rand(5800, 7800);
      this.ui('timer', wazir.seat, think + 400);
      await this.sleep(think);
      this.ui('stopTimer', wazir.seat);
      accused = wazirGuess(wazir.bot, suspects, this.log, this.models);
    }
    this.phaseOpen = false;
    this.ui('clearActions');
    for (const s of suspects) this.ui('seatClass', s.seat, 'suspect', false);
    for (const s of suspects) this.models[s.seat]?.record(s.role, this.log.filter((m) => m.seat === s.seat).map((m) => m.emote));
    return accused;
  }

  cheer(seat, opts) {
    if (this.mode === 'pass') this.ui('confetti', opts);
    else this.uiTo(seat, 'confetti', opts);
  }

  async resolve(accused) {
    const wazir = this.byRole('wazir'), chor = this.byRole('chor'), sipahi = this.byRole('sipahi');
    const correct = accused === chor;
    this.ui('hint', 'picked', { wazir: wazir.seat, accused: accused.seat });
    this.ui('bubble', wazir.seat, "👉 It's {x}!", accused.seat, 1500);
    this.ui('tag', accused.seat, 'suspect');
    this.ui('spotlight', accused.seat);
    this.ui('duck', 0.2);
    this.ui('sfx', 'drumroll', 1.5);
    this.ui('wobble', accused.chit, 1500);
    await this.sleep(1600);
    this.ui('openChit', accused.chit, accused.role);
    this.ui('sfx', 'unfold');
    await this.sleep(450);
    if (correct) {
      this.ui('sfx', 'caught');
      this.ui('vibrate', 220);
      this.ui('splash', 'CHOR CAUGHT!', 'good', 1100);
      this.ui('cuff', chor.seat);
      this.ui('tag', chor.seat, 'chor');
      this.ui('shake');
      this.cheer(wazir.seat, { count: 90, y: 0.45 });
      this.later(300, () => this.ui('bubble', chor.seat, pick(['Nooo! 😭', 'Not fair! 😤', 'Oops! 😵'])));
      this.later(1100, () => this.ui('bubble', wazir.seat, pick(['Gotcha! 😎', 'Too easy! 😏', 'Caught you! 🕵️']), null, 1600));
      this.ui('hint', 'caught', { wazir: wazir.seat });
      await this.sleep(1900);
    } else {
      this.ui('sfx', 'wrong');
      this.ui('vibrate', [80, 60, 80]);
      this.ui('tag', accused.seat, 'sipahi');
      this.ui('splash', 'WRONG GUESS!', 'bad', 850);
      this.ui('bubble', accused.seat, pick(['I told you! 😤', 'Not me! 🙄', 'Wrong! 😑']), null, 1500);
      await this.sleep(1500);
      this.ui('spotlight', chor.seat);
      this.ui('openChit', chor.chit, 'chor');
      this.ui('sfx', 'unfold');
      this.ui('tag', chor.seat, 'chor');
      await this.sleep(400);
      this.ui('bubble', chor.seat, pick(['Hehe! 😜', 'Too smart! 😎', 'Thank you! 🤑']));
      this.ui('hint', 'escaped', { chor: chor.seat });
      this.ui('splash', 'CHOR ESCAPED!', 'bad', 850);
      this.cheer(chor.seat, { count: 70, y: 0.5 });
      this.ui('coinFly', wazir.seat, chor.seat);
      await this.sleep(1800);
    }
    for (const p of this.players) this.ui('openChit', p.chit, p.role);
    this.ui('tag', sipahi.seat, 'sipahi');
    this.ui('spotlight', null);
    this.ui('duck', 0.6);
    const list = [];
    for (const p of this.players) {
      const g = GAIN[p.role] ?? (p.role === 'wazir' ? (correct ? 800 : 0) : (correct ? 0 : 800));
      p.score += g;
      p.last = { role: p.role, gain: g };
      list.push({ seat: p.seat, gain: g, total: p.score });
    }
    this.ui('scores', list);
    this.ui('sfx', 'coins', 5);
    if (this.mode === 'cpu') {
      const me = this.players[this.local];
      if (me.role === 'wazir') { if (correct) this.mine.caught++; else this.mine.missed++; }
      if (me.role === 'chor') { if (correct) this.mine.jailed++; else this.mine.escaped++; }
    }
    await this.sleep(1500);
    return correct;
  }

  async scoreboardPhase(correct) {
    const rows = [...this.players].sort((a, b) => b.score - a.score)
      .map((p) => ({ seat: p.seat, role: p.last.role, gain: p.last.gain, total: p.score }));
    this.nexts = new Set();
    this.nextAll = false;
    this.ui('scoreboard', { round: this.round, total: this.roundsTotal, correct, rows });
    await this.waitFor(() => this.nextAll || this.humans().every((p) => this.nexts.has(p.seat)), 5000);
    this.nexts = null;
    this.ui('closeScoreboard');
  }

  async finish() {
    this.ui('hint', '');
    const ranked = [...this.players].sort((a, b) => b.score - a.score);
    const places = new Map();
    for (let i = 0; i < ranked.length;) {
      let j = i;
      while (j + 1 < ranked.length && ranked[j + 1].score === ranked[i].score) j++;
      const share = PRIZE_SPLIT.slice(i, j + 1).reduce((a, b) => a + b, 0) / (j - i + 1);
      for (let k = i; k <= j; k++) places.set(ranked[k], { place: i + 1, share });
      i = j + 1;
    }
    const data = {
      ranked: ranked.map((p) => ({ seat: p.seat, score: p.score, place: places.get(p).place })),
      tie: places.get(ranked[1]).place === 1,
    };
    let rewards = null;
    if (this.local != null) {
      const me = this.players[this.local], pl = places.get(me);
      const xpGain = [100, 60, 40, 25][pl.place - 1];
      let prize = null;
      if (this.mode === 'cpu') {
        prize = Math.round(this.entry * 4 * pl.share);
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
      }
      const ups = addXP(xpGain);
      persist();
      rewards = { prize, xpGain, level: save.level, ups };
    }
    this.table.results(data, rewards);
    this.room?.broadcast({ t: 'ui', m: 'results', a: [data, null] });
    return this.guard(new Promise((res) => { this.resultChoice = res; }));
  }
}
