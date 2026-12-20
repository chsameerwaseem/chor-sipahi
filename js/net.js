// Online rooms: a tiny MQTT 3.1.1 client over WebSocket plus host/guest room helpers.
// The host's phone runs the game; guests send their moves to the host and draw what the host sends back.

const enc = new TextEncoder();
const dec = new TextDecoder();

// Free public servers (no account needed). A room code always maps to one server, so everyone meets there.
export const BROKERS = [
  { url: 'wss://broker.emqx.io:8084/mqtt' },
  { url: 'wss://broker.hivemq.com:8884/mqtt' },
  { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
];
const PREFIX = 'chorsipahi-k7q2/v1/';

const u16 = (n) => [(n >> 8) & 255, n & 255];
const strBytes = (s) => { const b = enc.encode(s); return [...u16(b.length), ...b]; };
function remLen(n) {
  const out = [];
  do {
    let d = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) d |= 128;
    out.push(d);
  } while (n > 0);
  return out;
}
const packet = (head, body) => new Uint8Array([head, ...remLen(body.length), ...body]);

export class Mqtt {
  constructor(url, { clientId, keepAlive = 20, will = null, username = null, password = null } = {}) {
    Object.assign(this, { url, clientId, keepAlive, will, username, password });
    this.buf = new Uint8Array(0);
    this.subId = 1;
    this.pendingSubs = new Map();
    this.onMessage = null;
    this.onClose = null;
    this.closed = false;
  }

  connect(timeout = 12000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) { this.close(); reject(err); } else resolve(this);
      };
      const timer = setTimeout(() => done(new Error('timeout')), timeout);
      let ws;
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { done(e); return; }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => ws.send(this.connectPacket());
      ws.onmessage = (e) => this.onData(new Uint8Array(e.data));
      ws.onerror = () => done(new Error('socket error'));
      ws.onclose = () => {
        clearInterval(this.pinger);
        done(new Error('closed'));
        if (!this.closed) { this.closed = true; this.onClose?.(); }
      };
      this.onConnack = (rc) => {
        if (rc !== 0) { done(new Error(`refused ${rc}`)); return; }
        this.pinger = setInterval(() => this.raw(new Uint8Array([0xc0, 0])), (this.keepAlive * 1000) / 2);
        done();
      };
    });
  }

  connectPacket() {
    let flags = 0x02; // clean session
    const payload = [...strBytes(this.clientId)];
    if (this.will) {
      flags |= 0x04;
      payload.push(...strBytes(this.will.topic), ...strBytes(this.will.payload));
    }
    if (this.username != null) { flags |= 0x80; payload.push(...strBytes(this.username)); }
    if (this.password != null) { flags |= 0x40; payload.push(...strBytes(this.password)); }
    return packet(0x10, [...strBytes('MQTT'), 4, flags, ...u16(this.keepAlive), ...payload]);
  }

  raw(bytes) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(bytes);
  }

  subscribe(topics) {
    const id = this.subId++ & 0xffff || 1;
    const body = [...u16(id)];
    for (const t of topics) body.push(...strBytes(t), 0);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pendingSubs.delete(id); reject(new Error('subscribe timeout')); }, 8000);
      this.pendingSubs.set(id, () => { clearTimeout(timer); resolve(); });
      this.raw(packet(0x82, body));
    });
  }

  publish(topic, text) {
    this.raw(packet(0x30, [...strBytes(topic), ...enc.encode(text)]));
  }

  onData(chunk) {
    const merged = new Uint8Array(this.buf.length + chunk.length);
    merged.set(this.buf);
    merged.set(chunk, this.buf.length);
    this.buf = merged;
    for (;;) {
      if (this.buf.length < 2) return;
      let len = 0, mult = 1, i = 1, byte;
      do {
        if (i >= this.buf.length) return;
        byte = this.buf[i++];
        len += (byte & 127) * mult;
        mult *= 128;
      } while (byte & 128);
      if (this.buf.length < i + len) return;
      const head = this.buf[0];
      const body = this.buf.slice(i, i + len);
      this.buf = this.buf.slice(i + len);
      this.handle(head >> 4, head & 15, body);
    }
  }

  handle(type, flags, body) {
    if (type === 2) this.onConnack?.(body[1]);
    else if (type === 9) {
      const id = (body[0] << 8) | body[1];
      this.pendingSubs.get(id)?.();
      this.pendingSubs.delete(id);
    } else if (type === 3) {
      const tl = (body[0] << 8) | body[1];
      const topic = dec.decode(body.subarray(2, 2 + tl));
      let off = 2 + tl;
      if ((flags >> 1) & 3) off += 2;
      let text = '';
      try { text = dec.decode(body.subarray(off)); } catch (e) { return; }
      this.onMessage?.(topic, text);
    }
  }

  close() {
    this.closed = true;
    clearInterval(this.pinger);
    try { this.raw(new Uint8Array([0xe0, 0])); } catch (e) {}
    try { this.ws?.close(); } catch (e) {}
  }
}

// ---------- rooms ----------
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const brokerIndex = (code) => Math.max(0, CODE_CHARS.indexOf(code[0])) % BROKERS.length;
export function makeCode(broker = 0) {
  let s = '';
  do {
    s = '';
    for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  } while (brokerIndex(s) !== broker);
  return s;
}
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const myId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// Public servers are sometimes slow to answer, so a join gets a second try.
async function connectTo(i, opts, attempts = 1) {
  const b = BROKERS[i];
  let lastErr;
  for (let k = 0; k < attempts; k++) {
    try {
      return await new Mqtt(b.url, { ...opts, username: b.username ?? null, password: b.password ?? null }).connect();
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

const topics = (code) => ({
  all: `${PREFIX}${code}/a`,
  host: `${PREFIX}${code}/h`,
  priv: (id) => `${PREFIX}${code}/p/${id}`,
});

class Room {
  constructor(code) {
    this.code = code;
    this.t = topics(code);
    this.handlers = new Set();
    this.lost = null;
  }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  emit(m) { for (const fn of [...this.handlers]) { try { fn(m); } catch (e) { console.error(e); } } }
  wire() {
    this.mq.onMessage = (_topic, text) => {
      let m;
      try { m = JSON.parse(text); } catch (e) { return; }
      if (m && typeof m === 'object') this.emit(m);
    };
    this.mq.onClose = () => { if (!this.leaving) this.lost?.('connection'); };
  }
  close() {
    this.leaving = true;
    clearInterval(this.beat);
    clearInterval(this.watch);
    this.mq?.close();
  }
}

// The host keeps the room alive, accepts players and runs the game.
export class RoomHost extends Room {
  // Creates a new room on the first server that answers.
  static async create() {
    let lastErr;
    for (let i = 0; i < BROKERS.length; i++) {
      const room = new RoomHost(makeCode(i));
      try { return await room.open(i); } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('no server');
  }
  async open(i) {
    this.mq = await connectTo(i, { clientId: `cs_${myId}`, will: { topic: this.t.all, payload: JSON.stringify({ t: 'hostgone' }) } });
    this.wire();
    await this.mq.subscribe([this.t.host]);
    this.beat = setInterval(() => this.broadcast({ t: 'hb' }), 4000);
    return this;
  }
  broadcast(m) { this.mq?.publish(this.t.all, JSON.stringify(m)); }
  sendTo(id, m) { this.mq?.publish(this.t.priv(id), JSON.stringify(m)); }
  close() {
    if (!this.leaving) this.broadcast({ t: 'closed' });
    super.close();
  }
}

// A guest joins a room by code and talks only to the host.
export class RoomGuest extends Room {
  async open() {
    this.mq = await connectTo(brokerIndex(this.code), { clientId: `cs_${myId}`, will: { topic: this.t.host, payload: JSON.stringify({ t: 'bye', id: myId }) } }, 2);
    this.wire();
    await this.mq.subscribe([this.t.all, this.t.priv(myId)]);
    this.lastHost = Date.now();
    this.on((m) => { if (m.t === 'hb' || m.t === 'lobby' || m.t === 'ui') this.lastHost = Date.now(); });
    this.beat = setInterval(() => this.send({ t: 'hb' }), 4000);
    this.watch = setInterval(() => { if (Date.now() - this.lastHost > 15000) this.lost?.('host'); }, 2000);
    return this;
  }
  send(m) { this.mq?.publish(this.t.host, JSON.stringify({ ...m, id: myId })); }
  close() {
    if (!this.leaving) this.send({ t: 'bye' });
    super.close();
  }
}
