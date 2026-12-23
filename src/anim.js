// Animation timeline and effects. The game logic finishes a move instantly; the
// timeline then replays its events on the `display` copy of the board, tile by tile.

// v2: about 30% faster than v1, and a move may start while the previous one's last
// tiles are still in the air, unless it takes tiles from a stack that is still filling.
const FLY_DUR = 230;
const FLY_STAGGER = 48;
const CLEAR_STAGGER = 32;
const POP_DUR = 260;
const EVENT_GAP = 60;
const OVERLAP = 0.45;

const FX = {
  timers: [],
  flying: [],
  pops: [],
  particles: [],
  floaters: [],
  confetti: [],
  bursts: [],
  muted: false,
};

function fxClear() {
  FX.timers.length = 0;
  FX.flying.length = 0;
  FX.pops.length = 0;
  FX.particles.length = 0;
  FX.floaters.length = 0;
  FX.bursts.length = 0;
}

function fxBusy() {
  return FX.timers.length > 0 || FX.flying.length > 0;
}

function fxActive() {
  return fxBusy() || FX.pops.length || FX.particles.length || FX.floaters.length || FX.confetti.length || FX.bursts.length;
}

function fxSchedule(at, fn) {
  // Keep the list in time order; equal times run in the order they were added.
  let i = FX.timers.length;
  while (i > 0 && FX.timers[i - 1].at > at) i--;
  FX.timers.splice(i, 0, { at, fn });
}

function fxUpdate(now) {
  // Everything (flight starts, landings, pops) runs from one time-ordered list, so a
  // late frame never runs a later step before an earlier one.
  while (FX.timers.length && FX.timers[0].at <= now) {
    const timer = FX.timers.shift();
    timer.fn(timer.at);
  }
  if (FX.pops.length) FX.pops = FX.pops.filter((p) => now - p.t0 < p.dur);
  if (FX.particles.length) FX.particles = FX.particles.filter((p) => now - p.t0 < p.life);
  if (FX.floaters.length) FX.floaters = FX.floaters.filter((f) => now - f.t0 < f.dur);
  if (FX.confetti.length) FX.confetti = FX.confetti.filter((c) => now - c.t0 < c.life);
  if (FX.bursts.length) FX.bursts = FX.bursts.filter((b) => now - b.t0 < b.dur);
}

// Fast-forward: runs every pending step now, silently, so the player never waits.
function fxFlush() {
  FX.muted = true;
  let guard = 0;
  while (FX.timers.length && guard++ < 20000) {
    const timer = FX.timers.shift();
    timer.fn(timer.at);
  }
  FX.flying.length = 0;
  FX.pops.length = 0;
  // effects that were due later start now
  const now = performance.now();
  for (const list of [FX.particles, FX.floaters, FX.bursts]) {
    for (const x of list) if (x.t0 > now) x.t0 = now;
  }
  FX.muted = false;
}

function fxSound(name, arg) {
  if (!FX.muted) Sound[name](arg);
}

function fxHaptic(name) {
  if (!FX.muted) Haptics[name]();
}

// Replays resolve events. hooks.onClear(event) runs when a clear finishes,
// hooks.onOpen(event) when a frozen field or present opens.
function playEvents(game, events, hooks, done) {
  const disp = game.display;
  let t = performance.now() + 30;
  let lastEnd = t;
  let prevTo = -1;
  let chain = 0;
  events.forEach((e, idx) => {
    if (e.type === 'move') {
      // Start early unless this move takes tiles from the stack that is still filling.
      if (e.from !== prevTo && idx > 0) t = Math.max(t - FLY_DUR * OVERLAP, lastEnd - FLY_DUR);
      for (let k = 0; k < e.count; k++) {
        fxSchedule(t + k * FLY_STAGGER, (at) => startFlight(disp, e, k, at, idx));
      }
      lastEnd = t + (e.count - 1) * FLY_STAGGER + FLY_DUR;
      t = lastEnd + EVENT_GAP;
      prevTo = e.to;
    } else if (e.type === 'clear') {
      t = Math.max(t, lastEnd + 20);
      chain++;
      const n = chain;
      for (let k = 0; k < e.count; k++) {
        fxSchedule(t + k * CLEAR_STAGGER, (at) => popTile(disp, e, k, at));
      }
      const last = t + (e.count - 1) * CLEAR_STAGGER;
      fxSchedule(last + 40, (at) => {
        const c = View.L.cells[e.cell];
        // above what is left of the stack, so it does not cover its number
        const rest = disp.stacks[e.cell].length * View.L.th;
        FX.floaters.push({ text: '+' + e.count, x: c.x, y: c.y - rest - View.L.s * 0.65, t0: at, dur: 1000 });
        if (n >= 2) FX.floaters.push({ text: t2('combo', n), x: c.x, y: c.y - View.L.s * 1.5, t0: at + 80, dur: 1200, big: true });
        if (hooks && hooks.onClear) hooks.onClear(e);
      });
      lastEnd = last + POP_DUR;
      t = lastEnd + EVENT_GAP;
      prevTo = -1;
    } else if (e.type === 'hit' || e.type === 'open') {
      fxSchedule(Math.max(t - EVENT_GAP, lastEnd - 60), (at) => {
        blockEffect(disp, e, at);
        if (e.type === 'open' && hooks && hooks.onOpen) hooks.onOpen(e);
      });
    }
  });
  fxSchedule(Math.max(t, lastEnd + 30), () => done && done());
}

// Text helper that works before i18n is loaded in tests.
function t2(key, n) {
  return typeof t === 'function' ? t(key, { n }) : key;
}

// A frozen field cracks open, a present loses its ribbon or opens.
function blockEffect(disp, e, at) {
  const L = View.L;
  const c = L.cells[e.cell];
  if (e.type === 'hit') {
    if (disp.blocks[e.cell]) disp.blocks[e.cell].hp = e.hp;
    FX.bursts.push({ x: c.x, y: c.y, t0: at, dur: 420, kind: 'shake' });
    fxSound('pick');
    return;
  }
  disp.blocks[e.cell] = null;
  FX.bursts.push({ x: c.x, y: c.y, t0: at, dur: 650, kind: e.kind });
  const colors = e.kind === 'ice' ? ['#E8F6FF', '#BFE3FF', '#FFFFFF'] : ['#F4C430', '#E63946', '#FFFFFF'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const v = 70 + Math.random() * 110;
    FX.particles.push({
      x: c.x,
      y: c.y - L.s * 0.2,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.7 - 90,
      t0: at,
      life: 600 + Math.random() * 300,
      rgb: colors[i % colors.length],
      size: e.kind === 'ice' ? 2 + Math.random() * 3 : 2.5 + Math.random() * 3,
      shard: e.kind === 'ice',
    });
  }
  if (e.kind === 'gift') {
    FX.floaters.push({ text: t2('plusUndo', 1), x: c.x, y: c.y - L.s * 0.9, t0: at + 120, dur: 1400, big: true });
    fxSound('gift');
  } else {
    fxSound('ice');
  }
  fxHaptic('medium');
}

function startFlight(disp, e, k, at, idx) {
  const L = View.L;
  const src = disp.stacks[e.from];
  const h0 = src.length;
  if (h0) src.pop();
  const h1 = disp.stacks[e.to].length + (disp.incoming[e.to] || 0);
  disp.incoming[e.to] = (disp.incoming[e.to] || 0) + 1;
  const p0 = L.cells[e.from];
  const p1 = L.cells[e.to];
  const f = {
    color: e.color,
    x0: p0.x,
    y0: p0.y - h0 * L.th,
    x1: p1.x,
    y1: p1.y - (h1 + 1) * L.th,
    t0: at,
    dur: FLY_DUR,
  };
  f.arc = 22 + Math.hypot(f.x1 - f.x0, f.y1 - f.y0) * 0.3;
  FX.flying.push(f);
  fxSchedule(at + FLY_DUR, () => {
    const i = FX.flying.indexOf(f);
    if (i >= 0) FX.flying.splice(i, 1);
    disp.stacks[e.to].push(e.color);
    disp.incoming[e.to] = Math.max(0, (disp.incoming[e.to] || 0) - 1);
    fxSound('tick', k + idx);
    if (k === 0) fxHaptic('light');
  });
}

function popTile(disp, e, k, at) {
  const L = View.L;
  const st = disp.stacks[e.cell];
  const n = st.length;
  if (n) st.pop();
  const c = L.cells[e.cell];
  const y = c.y - n * L.th;
  FX.pops.push({ color: e.color, x: c.x, y, t0: at, dur: POP_DUR });
  const sparkle = View.theme.id === 'christmas' ? 2 : -1;
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * 120;
    FX.particles.push({
      x: c.x + Math.cos(a) * L.r * 0.4,
      y: y + Math.sin(a) * L.r * 0.3 * TILT,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.6 - 120,
      t0: at,
      life: 650 + Math.random() * 300,
      color: i === 0 && sparkle >= 0 ? sparkle : e.color,
      size: 2.5 + Math.random() * 3,
    });
  }
  if (k === 0) {
    const rgb = hexToRgb(View.theme.palette[e.color]);
    FX.bursts.push({ x: c.x, y: c.y - n * L.th * 0.5, t0: at, dur: 520, kind: 'glow', rgb: rgb.join(',') });
    fxSound('clear');
    fxHaptic('medium');
  }
}

function drawEffects(ctx, now) {
  const L = View.L;
  const shades = View.shades;
  for (const f of FX.flying) {
    const t = Math.max(0, Math.min(1, (now - f.t0) / f.dur));
    const e = easeInOutCubic(t);
    const x = f.x0 + (f.x1 - f.x0) * e;
    const y = f.y0 + (f.y1 - f.y0) * e - Math.sin(Math.PI * t) * f.arc;
    const k = Math.cos(Math.PI * t);
    const shade = shades[f.color];
    const thick = L.th * Math.max(0.25, Math.abs(k));
    // edge first, then the face, so it reads as a flipping coin
    drawFace(ctx, x, y + thick, L.r, { top: shade.side, under: shade.side }, Math.max(0.12, Math.abs(k)), true);
    drawFace(ctx, x, y, L.r, shade, Math.abs(k) < 0.12 ? (k < 0 ? -0.12 : 0.12) : k);
  }
  for (const p of FX.pops) {
    const t = (now - p.t0) / p.dur;
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawFace(ctx, p.x, p.y - t * 18, L.r * (1 + t * 0.35), shades[p.color]);
    ctx.globalAlpha = 1;
  }
  // light bursts where tiles disappear or a field opens
  for (const b of FX.bursts) {
    if (b.kind === 'shake') continue;
    const t = (now - b.t0) / b.dur;
    if (t < 0) continue;
    const rad = L.s * (0.6 + t * 1.4);
    const g = ctx.createRadialGradient(b.x, b.y - L.s * 0.3, 0, b.x, b.y - L.s * 0.3, rad);
    const col = b.kind === 'glow' ? b.rgb : b.kind === 'ice' ? '200,235,255' : '255,214,90';
    g.addColorStop(0, `rgba(${col},${0.55 * (1 - t)})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y - L.s * 0.3, rad, rad * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of FX.particles) {
    const t = (now - p.t0) / 1000;
    if (t < 0) continue;
    const life = (now - p.t0) / p.life;
    const x = p.x + p.vx * t;
    const y = p.y + p.vy * t + 260 * t * t;
    ctx.globalAlpha = Math.max(0, 1 - life);
    ctx.fillStyle = p.rgb || (shades[p.color] ? shades[p.color].light : '#FFF6C9');
    ctx.beginPath();
    if (p.shard) {
      const r = p.size * 1.4;
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.6, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r * 0.6, y);
      ctx.closePath();
    } else {
      ctx.arc(x, y, p.size * (1 - life * 0.5), 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of FX.floaters) {
    const t = (now - f.t0) / f.dur;
    if (t < 0) continue;
    ctx.globalAlpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
    const size = f.big ? L.s * 0.7 : L.s * 0.6;
    const pop = f.big ? 1 + 0.25 * Math.max(0, 1 - t * 4) : 1;
    ctx.font = `900 ${Math.round(size * pop)}px ui-rounded, "SF Pro Rounded", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y = f.y - easeOutCubic(Math.min(1, t)) * (f.big ? 40 : 60);
    ctx.lineWidth = f.big ? 7 : 5;
    ctx.strokeStyle = View.theme.dark ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.95)';
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.big ? View.theme.comboText || '#F4C430' : View.theme.floatText;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

function launchConfetti(now) {
  const n = 110;
  const pal = View.theme.palette;
  for (let i = 0; i < n; i++) {
    FX.confetti.push({
      x: Math.random() * View.w,
      y: -20 - Math.random() * View.h * 0.4,
      vx: (Math.random() - 0.5) * 80,
      vy: 120 + Math.random() * 160,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 8,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 4,
      color: pal[i % pal.length],
      t0: now + Math.random() * 400,
      life: 2800 + Math.random() * 900,
    });
  }
}

function drawConfetti(ctx, now) {
  for (const c of FX.confetti) {
    const t = (now - c.t0) / 1000;
    if (t < 0) continue;
    const x = c.x + c.vx * t + Math.sin(t * 3 + c.rot) * 18;
    const y = c.y + c.vy * t + 40 * t * t;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(c.rot + c.vr * t);
    ctx.scale(1, Math.cos(t * 6 + c.rot));
    ctx.globalAlpha = Math.max(0, Math.min(1, (c.life / 1000 - t) / 0.6));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- Ambient layer (snow, fireflies) on its own canvas behind the board ----

const Ambient = {
  canvas: null,
  ctx: null,
  kind: 'none',
  items: [],
  last: 0,
  running: false,
  glow: null,
};

function initAmbient(canvas) {
  Ambient.canvas = canvas;
  Ambient.ctx = canvas.getContext('2d');
}

function setAmbient(kind) {
  Ambient.kind = kind;
  Ambient.items = [];
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (kind === 'snow') {
    const n = Math.round(Math.min(90, (w * h) / 6000));
    for (let i = 0; i < n; i++) {
      const depth = Math.random();
      Ambient.items.push({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + depth * 2.4, vy: 14 + depth * 34, ph: Math.random() * 6.28, a: 0.35 + depth * 0.55 });
    }
  } else if (kind === 'fireflies') {
    for (let i = 0; i < 16; i++) {
      Ambient.items.push({ x: Math.random() * w, y: Math.random() * h, ph: Math.random() * 6.28, sp: 0.2 + Math.random() * 0.5, r: 1.5 + Math.random() * 2 });
    }
  }
  resizeAmbient();
  if (kind !== 'none' && !Ambient.running) {
    Ambient.running = true;
    requestAnimationFrame(ambientLoop);
  }
}

function resizeAmbient() {
  if (!Ambient.canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  Ambient.canvas.width = Math.round(window.innerWidth * dpr);
  Ambient.canvas.height = Math.round(window.innerHeight * dpr);
  Ambient.canvas.style.width = window.innerWidth + 'px';
  Ambient.canvas.style.height = window.innerHeight + 'px';
  Ambient.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (Ambient.kind === 'none') Ambient.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

function ambientLoop(now) {
  if (Ambient.kind === 'none') {
    Ambient.running = false;
    Ambient.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    return;
  }
  requestAnimationFrame(ambientLoop);
  if (now - Ambient.last < 33 || document.hidden) return; // ~30 fps is plenty
  const dt = Math.min(0.1, (now - (Ambient.last || now)) / 1000);
  Ambient.last = now;
  const ctx = Ambient.ctx;
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);
  if (Ambient.kind === 'snow') {
    ctx.fillStyle = '#FFFFFF';
    for (const f of Ambient.items) {
      f.y += f.vy * dt;
      f.ph += dt * 0.8;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(f.ph) * 12, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (Ambient.kind === 'fireflies') {
    for (const f of Ambient.items) {
      f.ph += dt * f.sp;
      f.x += Math.cos(f.ph * 1.3) * 8 * dt;
      f.y += Math.sin(f.ph) * 8 * dt - 3 * dt;
      if (f.y < -10) f.y = h + 10;
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(f.ph * 3));
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
