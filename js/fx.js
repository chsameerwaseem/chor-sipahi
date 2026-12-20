// Visual effects and small helpers: timing, confetti, flying coins, floating text, shakes.

export let timeScale = 1;
export function setTimeScale(s) { timeScale = s; }
export const T = (ms) => ms * timeScale;
export const wait = (ms) => new Promise((r) => setTimeout(r, T(ms)));
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function center(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// ---------- confetti ----------
const canvas = document.getElementById('fx-canvas');
const ctx = canvas.getContext('2d');
let parts = [];
let running = false;
let dpr = 1;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
}
resize();
addEventListener('resize', resize);

const COLORS = ['#ffd23f', '#ff4d6d', '#3a86ff', '#06d6a0', '#b26bff', '#ff8c1a', '#ffffff'];

export function confetti({ count = 120, x = 0.5, y = 0.35, spread = 1, power = 1 } = {}) {
  for (let i = 0; i < count; i++) {
    const a = rand(-Math.PI, 0) * spread + (spread < 1 ? -Math.PI / 2 * (1 - spread) : 0);
    const v = rand(6, 15) * power;
    parts.push({
      x: x * innerWidth, y: y * innerHeight,
      vx: Math.cos(a) * v * rand(0.4, 1), vy: Math.sin(a) * v - rand(2, 6),
      w: rand(6, 11), h: rand(8, 15), rot: rand(0, 6.28), vr: rand(-0.3, 0.3),
      color: pick(COLORS), life: rand(110, 190), age: 0, wob: rand(0, 6.28),
      shape: Math.random() < 0.25 ? 'circle' : 'rect',
    });
  }
  if (!running) { running = true; requestAnimationFrame(loop); }
}

function loop() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.age < p.life && p.y < innerHeight + 40);
  for (const p of parts) {
    p.age++;
    p.vy += 0.28;
    p.vx *= 0.985;
    p.vy *= 0.985;
    p.wob += 0.15;
    p.x += p.vx + Math.sin(p.wob) * 0.8;
    p.y += p.vy;
    p.rot += p.vr;
    const fade = Math.min(1, (p.life - p.age) / 30);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.28); ctx.fill();
    } else {
      ctx.scale(1, Math.abs(Math.cos(p.wob)) * 0.8 + 0.2);
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
  if (parts.length) requestAnimationFrame(loop);
  else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}

// ---------- coins flying from one element to another ----------
export function coinFly(fromEl, toEl, { count = 8, size = 26, onEach } = {}) {
  if (!fromEl || !toEl) return Promise.resolve();
  const a = center(fromEl), b = center(toEl);
  const jobs = [];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('div');
    c.className = 'coin fly-coin';
    c.style.fontSize = size + 'px';
    document.body.appendChild(c);
    const sx = a.x + rand(-20, 20), sy = a.y + rand(-14, 14);
    const mx = (sx + b.x) / 2 + rand(-60, 60), my = Math.min(sy, b.y) - rand(40, 110);
    const anim = c.animate([
      { transform: `translate(${sx}px, ${sy}px) translate(-50%,-50%) scale(.3)`, opacity: 0 },
      { transform: `translate(${sx}px, ${sy}px) translate(-50%,-50%) scale(1.1)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${mx}px, ${my}px) translate(-50%,-50%) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${b.x}px, ${b.y}px) translate(-50%,-50%) scale(.6)`, opacity: 0.9 },
    ], { duration: T(rand(700, 900)), delay: T(i * 70), easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' });
    jobs.push(anim.finished.then(() => { c.remove(); onEach?.(i); }).catch(() => c.remove()));
  }
  return Promise.all(jobs);
}

// ---------- floating "+800" text ----------
export function floatText(el, text, { color = '#ffd23f', size = 26, dy = -60 } = {}) {
  if (!el) return;
  const p = center(el);
  const d = document.createElement('div');
  d.className = 'float-text';
  d.textContent = text;
  d.style.color = color;
  d.style.fontSize = size + 'px';
  document.body.appendChild(d);
  d.animate([
    { transform: `translate(${p.x}px, ${p.y}px) translate(-50%,-50%) scale(.4)`, opacity: 0 },
    { transform: `translate(${p.x}px, ${p.y - 18}px) translate(-50%,-50%) scale(1.25)`, opacity: 1, offset: 0.2 },
    { transform: `translate(${p.x}px, ${p.y + dy}px) translate(-50%,-50%) scale(1)`, opacity: 0 },
  ], { duration: T(1500), easing: 'ease-out' }).finished.then(() => d.remove()).catch(() => d.remove());
}

// ---------- star sparkles bursting from an element ----------
export function sparkle(el, count = 12, color = '#ffe066') {
  if (!el) return;
  const p = center(el);
  for (let i = 0; i < count; i++) {
    const s = document.createElement('div');
    s.className = 'spark';
    s.style.background = color;
    document.body.appendChild(s);
    const a = (i / count) * Math.PI * 2 + rand(-0.2, 0.2), r = rand(40, 80);
    s.animate([
      { transform: `translate(${p.x}px, ${p.y}px) translate(-50%,-50%) scale(0) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${p.x + Math.cos(a) * r}px, ${p.y + Math.sin(a) * r}px) translate(-50%,-50%) scale(1) rotate(180deg)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${p.x + Math.cos(a) * r * 1.25}px, ${p.y + Math.sin(a) * r * 1.25}px) translate(-50%,-50%) scale(0) rotate(270deg)`, opacity: 0 },
    ], { duration: T(rand(600, 900)), easing: 'ease-out' }).finished.then(() => s.remove()).catch(() => s.remove());
  }
}

export function shake(el, mag = 8, dur = 400) {
  if (!el) return;
  const k = [];
  for (let i = 0; i <= 8; i++) {
    const m = mag * (1 - i / 8);
    k.push({ transform: `translate(${rand(-m, m)}px, ${rand(-m, m)}px)` });
  }
  k.push({ transform: 'none' });
  el.animate(k, { duration: T(dur) });
}

export function countUp(el, from, to, dur = 700) {
  if (!el) return;
  const t0 = performance.now(), D = T(dur);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / D);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function pulse(el) {
  if (!el) return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
}
