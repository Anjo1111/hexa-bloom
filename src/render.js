// Board drawing on a canvas. Hex tiles are drawn as short prisms seen from a tilted
// camera, so a stack looks like a little tower. Only the top tile's face is drawn;
// the tiles below show their side band.

const TILT = 0.78;
const HEXK = Array.from({ length: 6 }, (_, i) => ({
  x: Math.cos((Math.PI / 3) * i),
  y: Math.sin((Math.PI / 3) * i) * TILT,
}));

const View = {
  canvas: null,
  ctx: null,
  dpr: 1,
  w: 0,
  h: 0,
  theme: null,
  shades: null,
  L: null, // layout
  dirty: true,
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
  shadowSprite: null,
};

function initView(canvas) {
  View.canvas = canvas;
  View.ctx = canvas.getContext('2d');
}

function setViewTheme(theme) {
  View.theme = theme;
  View.shades = tileShades(theme);
  View.shadowSprite = null;
  View.dirty = true;
}

function readSafeArea() {
  const probe = document.getElementById('safe-probe');
  if (!probe) return;
  const cs = getComputedStyle(probe);
  View.safe = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

function resizeCanvas() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  // Keep the backing store under 4096 px a side so phone GPUs accelerate it.
  const scale = Math.min(dpr, 4096 / Math.max(w, h));
  View.w = w;
  View.h = h;
  View.dpr = scale;
  View.canvas.width = Math.round(w * scale);
  View.canvas.height = Math.round(h * scale);
  View.canvas.style.width = w + 'px';
  View.canvas.style.height = h + 'px';
  View.dirty = true;
}

// Places the board between the HUD and the tray, as big as fits (capped for tablets).
function computeLayout(board, hudBottom) {
  const { w, h, safe } = View;
  const thick = View.theme.tile.thick;
  const trayH = Math.max(132, Math.min(170, h * 0.2));
  const trayTop = h - safe.bottom - trayH;
  const top = hudBottom + 6;
  const bottom = trayTop - 6;

  const units = board.cells.map((c) => hexUnitPos(c, TILT));
  const minX = Math.min(...units.map((u) => u.x)) - 1;
  const maxX = Math.max(...units.map((u) => u.x)) + 1;
  const hy = (SQRT3 / 2) * TILT;
  const headroom = thick * 5; // room for stacks in the back row
  const coreTop = Math.min(...units.map((u) => u.y)) - hy;
  const coreBottom = Math.max(...units.map((u) => u.y)) + hy + thick * 1.5;
  const unitW = maxX - minX;
  const unitH = coreBottom - coreTop + headroom;
  const s = Math.max(14, Math.min((w - safe.left - safe.right - 24) / unitW, (bottom - top) / unitH, 60));
  const ox = (w - unitW * s) / 2 - minX * s;
  // Centre the board itself, but never let the back row's stacks reach the HUD.
  const centred = top + ((bottom - top) - (coreBottom - coreTop) * s) / 2 - coreTop * s;
  const oy = Math.max(centred, top + headroom * s - coreTop * s);
  const cells = units.map((u) => ({ x: ox + u.x * s, y: oy + u.y * s }));

  const spacing = Math.min(w * 0.3, 136);
  const slotY = trayTop + trayH * 0.6;
  const slots = [0, 1, 2].map((i) => ({ x: w / 2 + (i - 1) * spacing, y: slotY }));
  const ts = Math.max(26, Math.min(s * 0.92, 44));

  View.L = {
    s,
    r: s * 0.91,
    th: s * thick,
    cells,
    order: cells.map((c, i) => i).sort((a, b) => cells[a].y - cells[b].y || cells[a].x - cells[b].x),
    trayTop,
    trayH,
    slots,
    spacing,
    ts,
    tr: ts * 0.91,
    tth: ts * thick,
    boardTop: top,
  };
  View.shadowSprite = null;
  View.dirty = true;
  return View.L;
}

function makeShadowSprite(r) {
  const size = Math.ceil(r * 2.6);
  const c = document.createElement('canvas');
  const dpr = View.dpr;
  c.width = Math.ceil(size * dpr);
  c.height = Math.ceil(size * TILT * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr * TILT);
  const grad = g.createRadialGradient(size / 2, size / 2, r * 0.4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, View.theme.shadow);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return { canvas: c, w: size, h: size * TILT, r };
}

// ---- primitive shapes ----

function pathHex(ctx, cx, cy, r) {
  ctx.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y);
  for (let i = 1; i < 6; i++) ctx.lineTo(cx + r * HEXK[i].x, cy + r * HEXK[i].y);
  ctx.closePath();
}

function drawBand(ctx, cx, cy, r, th, shade) {
  // cy is this tile's top-face level; the band hangs below the front edges.
  ctx.beginPath();
  ctx.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y);
  ctx.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y);
  ctx.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y);
  ctx.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y);
  ctx.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y + th);
  ctx.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y + th);
  ctx.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y + th);
  ctx.lineTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y + th);
  ctx.closePath();
  ctx.fillStyle = shade.side;
  ctx.fill();
  // seam to the tile below
  ctx.beginPath();
  ctx.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y + th);
  ctx.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y + th);
  ctx.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y + th);
  ctx.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y + th);
  ctx.strokeStyle = shade.edge;
  ctx.lineWidth = Math.max(0.8, r * 0.025);
  ctx.stroke();
}

function drawFace(ctx, cx, cy, r, shade, squash, noGloss) {
  const k = squash === undefined ? 1 : squash;
  ctx.beginPath();
  ctx.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y * k);
  for (let i = 1; i < 6; i++) ctx.lineTo(cx + r * HEXK[i].x, cy + r * HEXK[i].y * k);
  ctx.closePath();
  ctx.fillStyle = k < 0 ? shade.under : shade.top;
  ctx.fill();
  if (!noGloss && View.theme.tile.gloss > 0 && k > 0.3) {
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.92 * HEXK[3].x, cy + r * 0.92 * HEXK[3].y * k);
    ctx.lineTo(cx + r * 0.92 * HEXK[4].x, cy + r * 0.92 * HEXK[4].y * k);
    ctx.lineTo(cx + r * 0.92 * HEXK[5].x, cy + r * 0.92 * HEXK[5].y * k);
    ctx.lineTo(cx + r * 0.92 * HEXK[0].x, cy + r * 0.92 * HEXK[0].y * k);
    ctx.strokeStyle = shade.gloss;
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawLabel(ctx, cx, cy, r, text, shade) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, TILT);
  ctx.fillStyle = shade.label;
  ctx.font = `800 ${Math.round(r * 0.62)}px ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, r * 0.04);
  ctx.restore();
}

// A whole stack with its base at (cx, cy).
function drawStack(ctx, cx, cy, r, th, stack, opts) {
  const n = stack.length;
  if (!n) return;
  const shades = View.shades;
  if (opts && opts.shadow) drawShadow(ctx, cx, cy, r, opts.shadow);
  for (let i = 0; i < n; i++) drawBand(ctx, cx, cy - (i + 1) * th, r, th, shades[stack[i]]);
  const topY = cy - n * th;
  const shade = shades[stack[n - 1]];
  drawFace(ctx, cx, topY, r, shade);
  if (opts && opts.label) {
    const run = topRun(stack);
    if (run > 1) drawLabel(ctx, cx, topY, r, String(run), shade);
  }
}

function drawShadow(ctx, cx, cy, r, alpha) {
  if (!View.shadowSprite || Math.abs(View.shadowSprite.r - r) > 0.5) View.shadowSprite = makeShadowSprite(r);
  const sp = View.shadowSprite;
  const k = r / sp.r;
  ctx.globalAlpha = alpha;
  ctx.drawImage(sp.canvas, cx - (sp.w * k) / 2, cy - (sp.h * k) / 2 + r * 0.1, sp.w * k, sp.h * k);
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, rad) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// ---- full frame ----

function renderFrame(game, now) {
  const ctx = View.ctx;
  const L = View.L;
  const T = View.theme;
  ctx.setTransform(View.dpr, 0, 0, View.dpr, 0, 0);
  ctx.clearRect(0, 0, View.w, View.h);
  if (!game || !L) return;
  const disp = game.display;
  const pulse = 0.5 + 0.5 * Math.sin(now / 260);

  // Honeycomb plate under the board
  if (T.plate !== 'rgba(0,0,0,0)') {
    ctx.beginPath();
    for (const c of L.cells) pathHex(ctx, c.x, c.y, L.s * 1.08);
    ctx.fillStyle = T.plate;
    ctx.fill();
  }

  // Sockets
  const choosing = game.selected >= 0 || !!game.drag;
  for (let i = 0; i < L.cells.length; i++) {
    const c = L.cells[i];
    ctx.beginPath();
    pathHex(ctx, c.x, c.y, L.s * 0.93);
    ctx.fillStyle = T.socket;
    ctx.fill();
    ctx.strokeStyle = T.socketEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (choosing && !disp.stacks[i].length && !disp.incoming[i]) {
      ctx.beginPath();
      pathHex(ctx, c.x, c.y, L.s * 0.93);
      ctx.globalAlpha = 0.25 + 0.3 * pulse;
      ctx.lineWidth = 2;
      ctx.strokeStyle = T.targetEdge;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Drop target and hint target
  const target = game.drag ? game.drag.target : -1;
  const hintCell = game.hint && now - game.hint.t0 < 4000 ? game.hint.cell : -1;
  for (const [cell, strong] of [[target, 1], [hintCell, pulse]]) {
    if (cell < 0) continue;
    const c = L.cells[cell];
    ctx.beginPath();
    pathHex(ctx, c.x, c.y, L.s * 0.93);
    ctx.fillStyle = T.target;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = T.targetEdge;
    ctx.globalAlpha = 0.5 + 0.5 * strong;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Stacks, back to front
  for (const i of L.order) {
    const st = disp.stacks[i];
    if (!st.length) continue;
    const c = L.cells[i];
    let x = c.x;
    let y = c.y;
    const drop = disp.drops[i];
    if (drop) {
      const t = Math.min(1, (now - drop.t0) / drop.dur);
      const e = easeOutCubic(t);
      x += drop.dx * (1 - e);
      y += drop.dy * (1 - e) - Math.sin(Math.PI * t) * drop.arc;
      if (t >= 1) disp.drops[i] = null;
    }
    drawStack(ctx, x, y, L.r, L.th, st, { label: true, shadow: 1 });
  }

  // Animated pieces on top: flying tiles, pops, particles, numbers
  drawEffects(ctx, now);

  // Tray
  drawTray(ctx, game, now, pulse);

  // Stack being dragged: it glides to where it is drawn (see dragBase)
  if (game.drag && game.drag.moved) {
    const d = game.drag;
    const st = disp.tray[d.slot];
    if (st) {
      const want = dragBase(d);
      if (d.vx === undefined) {
        d.vx = want.x;
        d.vy = want.y;
      }
      d.vx += (want.x - d.vx) * 0.45;
      d.vy += (want.y - d.vy) * 0.45;
      drawStack(ctx, d.vx, d.vy, L.r, L.th, st, { shadow: 0.9 });
    }
  }

  drawConfetti(ctx, now);
}

// The cell under the pointer is the target. A finger gets a small upward nudge,
// because a touch registers a little below the point people aim at.
function dragAim(d) {
  return { x: d.x, y: d.y - (d.touch ? View.L.s * 0.2 : 0) };
}

// Where the dragged stack is drawn: over a free cell it sits right on that cell, so
// what you see is where it lands. Elsewhere it follows the pointer; under a finger it
// floats a little higher so the finger does not hide it.
function dragBase(d) {
  const L = View.L;
  if (d.target >= 0) {
    const c = L.cells[d.target];
    return { x: c.x, y: c.y - L.s * 0.1 };
  }
  return { x: d.x, y: d.y + (d.touch ? -L.s * 0.9 : L.s * 0.3) };
}

function drawTray(ctx, game, now, pulse) {
  const L = View.L;
  const T = View.theme;
  const disp = game.display;
  const panelX = 14;
  const panelW = View.w - 28;
  roundRect(ctx, panelX, L.trayTop + 8, panelW, L.trayH - 16, 30);
  ctx.fillStyle = T.trayPanel;
  ctx.fill();
  if (T.ambient === 'snow') drawSnowCap(ctx, panelX, L.trayTop + 8, panelW);
  const hintSlot = game.hint && now - game.hint.t0 < 4000 ? game.hint.slot : -1;
  for (let i = 0; i < 3; i++) {
    const p = L.slots[i];
    ctx.beginPath();
    pathHex(ctx, p.x, p.y, L.ts * 1.22);
    ctx.fillStyle = T.slotPlate;
    ctx.fill();
    if (i === game.selected || i === hintSlot) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = T.targetEdge;
      ctx.globalAlpha = i === game.selected ? 1 : 0.4 + 0.6 * pulse;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const st = disp.tray[i];
    if (!st || (game.drag && game.drag.moved && game.drag.slot === i)) continue;
    let y = p.y;
    const deal = disp.deals[i];
    if (deal) {
      const t = Math.max(0, Math.min(1, (now - deal.t0) / deal.dur));
      y += (1 - easeOutBack(t)) * (L.trayH + View.safe.bottom);
      if (t >= 1) disp.deals[i] = null;
    }
    if (i === game.selected) y -= 12 + 3 * pulse;
    drawStack(ctx, p.x, y, L.tr, L.tth, st, { shadow: 0.7 });
  }
}

// Soft snow lying on the top edge of the tray panel (Christmas look).
function drawSnowCap(ctx, x, y, w) {
  const left = x + 26;
  const right = x + w - 26;
  const bumps = Math.max(6, Math.round((right - left) / 46));
  const step = (right - left) / bumps;
  ctx.beginPath();
  ctx.moveTo(left, y + 4);
  ctx.lineTo(right, y + 4);
  for (let i = bumps; i > 0; i--) {
    const x1 = left + (i - 1) * step;
    const h = 6 + ((i * 5) % 4);
    ctx.quadraticCurveTo(x1 + step / 2, y - h, x1, y + 1);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(244,249,255,0.9)';
  ctx.fill();
}

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeOutBack(t) { const c1 = 1.4; const c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

// ---- hit testing ----

function hitSlot(x, y) {
  const L = View.L;
  if (!L || y < L.trayTop - 10) return -1;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = Math.abs(x - L.slots[i].x);
    if (d < L.spacing / 2 && d < bestD) { best = i; bestD = d; }
  }
  return best;
}

function nearestCell(x, y, maxDist) {
  const L = View.L;
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let i = 0; i < L.cells.length; i++) {
    const dx = L.cells[i].x - x;
    const dy = (L.cells[i].y - y) / TILT;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}
