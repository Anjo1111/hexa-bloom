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
  sprites: new Map(),
  styleOverride: null,
};

function initView(canvas) {
  View.canvas = canvas;
  View.ctx = canvas.getContext('2d');
}

function setViewTheme(theme) {
  View.theme = theme;
  View.shades = tileShades(theme);
  View.shadowSprite = null;
  View.sprites.clear();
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
  View.sprites.clear();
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
  ctx.font = `900 ${Math.round(r * 0.74)}px ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // white with a dark outline reads on every tile colour, yellow included
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, r * 0.17);
  ctx.strokeStyle = shade.label;
  ctx.strokeText(text, 0, r * 0.05);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, 0, r * 0.05);
  ctx.restore();
}

// ---- tile styles, pre-rendered as sprites (one per colour and size) ----
//   soft    matte tiles with a soft light gradient and a rim light (A)
//   candy   saturated, glossy highlight like Candy Crush (B)
//   crystal frosted glass with facets and a white rim (C)
//   flat    paper look, no gradients

const WHITE = [255, 255, 255];
const INK = [20, 16, 40];

function tileStyle() {
  return View.styleOverride || View.theme.tileStyle || 'soft';
}

function getTileSprites(ci, r, th) {
  const style = tileStyle();
  const key = ci + '|' + r.toFixed(2) + '|' + th.toFixed(2) + '|' + style + '|' + View.dpr;
  let sp = View.sprites.get(key);
  if (!sp) {
    sp = buildTileSprites(ci, r, th, style);
    View.sprites.set(key, sp);
  }
  return sp;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * View.dpr));
  c.height = Math.max(1, Math.ceil(h * View.dpr));
  const g = c.getContext('2d');
  g.scale(View.dpr, View.dpr);
  return { c, g };
}

function buildTileSprites(ci, r, th, style) {
  const pad = 3;
  const hy = r * HEXK[1].y;
  const w = 2 * r + 2 * pad;
  const fh = 2 * hy + 2 * pad;
  const bh = hy + th + 2 * pad;
  const face = makeCanvas(w, fh);
  paintFace(face.g, w / 2, fh / 2, r, ci, style);
  const band = makeCanvas(w, bh);
  paintBand(band.g, w / 2, pad, r, th, ci, style);
  return { face: face.c, band: band.c, w, fh, bh, pad };
}

function backEdges(g, cx, cy, r) {
  g.beginPath();
  g.moveTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y);
  g.lineTo(cx + r * HEXK[4].x, cy + r * HEXK[4].y);
  g.lineTo(cx + r * HEXK[5].x, cy + r * HEXK[5].y);
  g.lineTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y);
}

function paintFace(g, cx, cy, r, ci, style) {
  const base = hexToRgb(View.theme.palette[ci]);
  const hy = r * HEXK[1].y;
  g.lineJoin = 'round';
  g.beginPath();
  pathHex(g, cx, cy, r);
  if (style === 'flat') {
    g.fillStyle = rgbStr(base);
    g.fill();
    return;
  }
  if (style === 'candy') {
    const grad = g.createLinearGradient(cx, cy - hy, cx, cy + hy);
    grad.addColorStop(0, rgbStr(mixRgb(base, WHITE, 0.3)));
    grad.addColorStop(0.55, rgbStr(base));
    grad.addColorStop(1, rgbStr(mixRgb(base, INK, 0.14)));
    g.fillStyle = grad;
    g.fill();
    g.save();
    g.beginPath();
    pathHex(g, cx, cy, r * 0.95);
    g.clip();
    const gl = g.createLinearGradient(cx, cy - hy, cx, cy + hy * 0.1);
    gl.addColorStop(0, 'rgba(255,255,255,0.62)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.ellipse(cx - r * 0.1, cy - hy * 0.42, r * 0.66, hy * 0.46, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    backEdges(g, cx, cy, r * 0.94);
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = Math.max(1, r * 0.06);
    g.stroke();
    return;
  }
  if (style === 'crystal') {
    const grad = g.createRadialGradient(cx - r * 0.28, cy - hy * 0.4, r * 0.05, cx, cy, r * 1.05);
    grad.addColorStop(0, rgbStr(mixRgb(base, WHITE, 0.7)));
    grad.addColorStop(0.45, rgbStr(mixRgb(base, WHITE, 0.25)));
    grad.addColorStop(1, rgbStr(mixRgb(base, INK, 0.1)));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.26)';
    g.lineWidth = Math.max(0.6, r * 0.025);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      g.moveTo(cx + r * 0.7 * HEXK[i].x, cy + r * 0.7 * HEXK[i].y);
      g.lineTo(cx + r * 0.94 * HEXK[i].x, cy + r * 0.94 * HEXK[i].y);
    }
    g.stroke();
    g.beginPath();
    pathHex(g, cx, cy, r * 0.7);
    g.strokeStyle = 'rgba(255,255,255,0.38)';
    g.lineWidth = Math.max(0.8, r * 0.03);
    g.stroke();
    g.beginPath();
    pathHex(g, cx, cy, r * 0.95);
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = Math.max(1, r * 0.05);
    g.stroke();
    // sparkle
    const sx = cx + r * 0.32;
    const sy = cy - hy * 0.3;
    const sr = r * 0.13;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.moveTo(sx, sy - sr);
    g.quadraticCurveTo(sx, sy, sx + sr, sy);
    g.quadraticCurveTo(sx, sy, sx, sy + sr);
    g.quadraticCurveTo(sx, sy, sx - sr, sy);
    g.quadraticCurveTo(sx, sy, sx, sy - sr);
    g.fill();
    return;
  }
  // soft
  const grad = g.createLinearGradient(cx - r * 0.6, cy - hy, cx + r * 0.6, cy + hy);
  grad.addColorStop(0, rgbStr(mixRgb(base, WHITE, 0.22)));
  grad.addColorStop(0.6, rgbStr(base));
  grad.addColorStop(1, rgbStr(mixRgb(base, INK, 0.08)));
  g.fillStyle = grad;
  g.fill();
  backEdges(g, cx, cy, r * 0.93);
  g.strokeStyle = 'rgba(255,255,255,0.42)';
  g.lineWidth = Math.max(1, r * 0.055);
  g.stroke();
}

function paintBand(g, cx, cy, r, th, ci, style) {
  const base = hexToRgb(View.theme.palette[ci]);
  const hy = r * HEXK[1].y;
  g.beginPath();
  g.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y);
  g.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y);
  g.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y);
  g.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y);
  g.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y + th);
  g.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y + th);
  g.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y + th);
  g.lineTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y + th);
  g.closePath();
  const side = View.theme.tile.side;
  let top;
  let bottom;
  if (style === 'flat') {
    top = bottom = mixRgb(base, INK, side);
  } else if (style === 'candy') {
    top = mixRgb(base, INK, 0.12);
    bottom = mixRgb(base, INK, 0.36);
  } else if (style === 'crystal') {
    top = mixRgb(base, WHITE, 0.12);
    bottom = mixRgb(base, INK, 0.28);
  } else {
    top = mixRgb(base, INK, side * 0.9);
    bottom = mixRgb(base, INK, side * 1.35);
  }
  const grad = g.createLinearGradient(0, cy, 0, cy + hy + th);
  grad.addColorStop(0, rgbStr(top));
  grad.addColorStop(1, rgbStr(bottom));
  g.fillStyle = grad;
  g.fill();
  if (style === 'candy' || style === 'crystal') {
    g.beginPath();
    g.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y + 0.8);
    g.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y + 0.8);
    g.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y + 0.8);
    g.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y + 0.8);
    g.strokeStyle = style === 'candy' ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.5)';
    g.lineWidth = Math.max(0.8, r * 0.03);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx + r * HEXK[0].x, cy + r * HEXK[0].y + th);
  g.lineTo(cx + r * HEXK[1].x, cy + r * HEXK[1].y + th);
  g.lineTo(cx + r * HEXK[2].x, cy + r * HEXK[2].y + th);
  g.lineTo(cx + r * HEXK[3].x, cy + r * HEXK[3].y + th);
  g.strokeStyle = rgbStr(mixRgb(base, INK, 0.55), 0.5);
  g.lineWidth = Math.max(0.8, r * 0.025);
  g.stroke();
}

// A whole stack with its base at (cx, cy), drawn from the sprites.
function drawStack(ctx, cx, cy, r, th, stack, opts) {
  const n = stack.length;
  if (!n) return;
  if (opts && opts.shadow) drawShadow(ctx, cx, cy, r, opts.shadow);
  for (let i = 0; i < n; i++) {
    const sp = getTileSprites(stack[i], r, th);
    ctx.drawImage(sp.band, cx - sp.w / 2, cy - (i + 1) * th - sp.pad, sp.w, sp.bh);
  }
  const topY = cy - n * th;
  const top = getTileSprites(stack[n - 1], r, th);
  ctx.drawImage(top.face, cx - top.w / 2, topY - top.fh / 2, top.w, top.fh);
  if (opts && opts.label) {
    const run = topRun(stack);
    if (run > 1) drawLabel(ctx, cx, topY, r, String(run), View.shades[stack[n - 1]]);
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

  // Raised honeycomb platform under the board
  if (T.plate !== 'rgba(0,0,0,0)') {
    const slab = L.s * 0.2;
    ctx.beginPath();
    for (const c of L.cells) pathHex(ctx, c.x, c.y + slab, L.s * 1.08);
    ctx.fillStyle = T.plateSide || 'rgba(0,0,0,0.12)';
    ctx.fill();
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
    // inset look: shade along the back edges
    backEdges(ctx, c.x, c.y + 1.2, L.s * 0.88);
    ctx.strokeStyle = T.dark ? 'rgba(0,0,0,0.22)' : 'rgba(60,40,100,0.08)';
    ctx.lineWidth = Math.max(1.5, L.s * 0.05);
    ctx.stroke();
    if (choosing && isFree(disp.stacks, disp.blocks, i) && !disp.incoming[i]) {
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
  const hintCell = game.hint ? game.hint.cell : -1;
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

  // Stacks and blocked fields, back to front
  for (const i of L.order) {
    const c = L.cells[i];
    // a finished drop is cleared even when its stack is gone, so the board can go quiet
    if (disp.drops[i] && now - disp.drops[i].t0 >= disp.drops[i].dur) disp.drops[i] = null;
    const block = disp.blocks && disp.blocks[i];
    if (block) {
      drawBlock(ctx, c.x + blockShake(i, now), c.y, L.s, block);
      continue;
    }
    const st = disp.stacks[i];
    if (!st.length) continue;
    let x = c.x;
    let y = c.y;
    const drop = disp.drops[i];
    if (drop) {
      const t = Math.min(1, (now - drop.t0) / drop.dur);
      const e = drop.bounce ? easeOutBack(t) : easeOutCubic(t);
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
      drawStack(ctx, d.vx, d.vy, L.r, L.th, st, { label: true, shadow: 0.9 });
    }
  }

  drawConfetti(ctx, now);
}

// ---- dragging ----
// Under a finger the stack floats above the finger so it stays visible, and you aim
// with the stack you see. With a mouse you aim with the pointer itself.
const LIFT_TOUCH = 0.9; // in cell sizes
const SNAP_REACH = 1.45; // a free cell this close catches the stack
const SNAP_KEEP = 0.3; // the current cell is kept until another is this much closer

function dragAim(d) {
  return { x: d.x, y: d.y - (d.touch ? View.L.s * LIFT_TOUCH : 0) };
}

// Where the dragged stack is drawn: on its target cell (slightly lifted) once it has
// one, otherwise where you aim (a mouse holds the stack a little below its base).
function dragBase(d) {
  const L = View.L;
  if (d.target >= 0) {
    const c = L.cells[d.target];
    return { x: c.x, y: c.y - L.s * 0.1 };
  }
  const a = dragAim(d);
  return { x: a.x, y: a.y + (d.touch ? 0 : L.s * 0.3) };
}

function cellDistance(i, x, y) {
  const c = View.L.cells[i];
  const dx = c.x - x;
  const dy = (c.y - y) / TILT;
  return Math.sqrt(dx * dx + dy * dy);
}

// The free cell nearest to where the player aims, or -1 when none is within reach.
function snapTarget(g, d) {
  const L = View.L;
  const a = dragAim(d);
  let best = -1;
  let bestD = Infinity;
  let curD = Infinity;
  for (let i = 0; i < L.cells.length; i++) {
    if (!isFree(g.stacks, g.blocks, i)) continue;
    const dist = cellDistance(i, a.x, a.y);
    if (i === d.target) curD = dist;
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  }
  const reach = L.s * SNAP_REACH;
  const keep = L.s * SNAP_KEEP;
  if (d.target >= 0 && curD < reach + keep && curD <= bestD + keep) return d.target;
  return bestD < reach ? best : -1;
}

function nearestFreeCell(g, x, y, maxDist) {
  let best = -1;
  let bestD = maxDist;
  for (let i = 0; i < View.L.cells.length; i++) {
    if (!isFree(g.stacks, g.blocks, i)) continue;
    const dist = cellDistance(i, x, y);
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  }
  return best;
}

// ---- blocked fields ----

function blockShake(i, now) {
  const c = View.L.cells[i];
  for (const b of FX.bursts) {
    if (b.kind !== 'shake' || b.x !== c.x || b.y !== c.y) continue;
    const t = (now - b.t0) / b.dur;
    if (t >= 0 && t < 1) return Math.sin(t * 34) * 3 * (1 - t);
  }
  return 0;
}

function drawBlock(ctx, x, y, s, block) {
  if (block.kind === 'ice') drawIce(ctx, x, y, s);
  else drawPresent(ctx, x, y, s, block.hp);
}

// A frosted slab with a snowflake: one clear next to it melts it.
function drawIce(ctx, x, y, s) {
  const r = s * 0.9;
  const th = s * 0.26;
  ctx.save();
  ctx.beginPath();
  pathHex(ctx, x, y, r);
  ctx.fillStyle = 'rgba(70,120,170,0.28)';
  ctx.fill();
  drawBand(ctx, x, y - th, r, th, { side: '#8FC3E6', edge: 'rgba(255,255,255,0.7)' });
  const top = y - th;
  ctx.beginPath();
  pathHex(ctx, x, top, r);
  const g = ctx.createLinearGradient(x - r, top - r * TILT, x + r, top + r * TILT);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.55, '#DDF1FF');
  g.addColorStop(1, '#B4DDF7');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.035);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();
  // frost streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, top - r * 0.12);
  ctx.lineTo(x - r * 0.38, top - r * 0.42);
  ctx.moveTo(x + r * 0.42, top + r * 0.38);
  ctx.lineTo(x + r * 0.58, top + r * 0.18);
  ctx.stroke();
  // snowflake
  const arm = s * 0.36;
  ctx.strokeStyle = '#5FA8D8';
  ctx.lineWidth = Math.max(1.4, s * 0.06);
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    const ex = x + Math.cos(a) * arm;
    const ey = top + Math.sin(a) * arm * TILT;
    ctx.moveTo(x, top);
    ctx.lineTo(ex, ey);
    const bx = x + Math.cos(a) * arm * 0.58;
    const by = top + Math.sin(a) * arm * 0.58 * TILT;
    for (const side of [-1, 1]) {
      const b = a + side * 0.75;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(b) * arm * 0.32, by + Math.sin(b) * arm * 0.32 * TILT);
    }
  }
  ctx.stroke();
  ctx.restore();
}

// A wrapped box: the first clear next to it loosens the bow, the second opens it.
function drawPresent(ctx, x, y, s, hp) {
  const a = s * 1.04; // box side
  const w = a;
  const depth = a * TILT * 0.8;
  const hgt = a * 0.5;
  const lift = hp >= 2 ? 0 : s * 0.12;
  const front = y + depth / 2;
  const topFront = front - hgt;
  const left = x - w / 2;
  ctx.save();
  // shadow
  ctx.beginPath();
  ctx.ellipse(x, y + depth * 0.15, w * 0.62, depth * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  // front face
  const fg = ctx.createLinearGradient(0, topFront, 0, front);
  fg.addColorStop(0, '#C0283C');
  fg.addColorStop(1, '#8E1626');
  ctx.fillStyle = fg;
  roundRect(ctx, left, topFront, w, hgt, s * 0.06);
  ctx.fill();
  // ribbon down the front
  const rib = w * 0.16;
  ctx.fillStyle = '#E0AE2A';
  ctx.fillRect(x - rib / 2, topFront, rib, hgt);
  // lid (top face), raised a little once it has been hit
  const lidTop = topFront - depth - lift;
  const lidBottom = topFront - lift;
  if (lift) {
    ctx.fillStyle = '#7A1020';
    ctx.fillRect(left, lidBottom, w, lift + 1);
  }
  const lg = ctx.createLinearGradient(left, lidTop, left + w, lidBottom);
  lg.addColorStop(0, '#F0566A');
  lg.addColorStop(1, '#D02E44');
  ctx.fillStyle = lg;
  roundRect(ctx, left - s * 0.03, lidTop, w + s * 0.06, depth, s * 0.08);
  ctx.fill();
  ctx.fillStyle = '#F4C430';
  ctx.fillRect(x - rib / 2, lidTop, rib, depth);
  ctx.fillRect(left - s * 0.03, lidTop + depth / 2 - rib * 0.4, w + s * 0.06, rib * 0.8);
  // bow
  if (hp >= 2) {
    const bx = x;
    const by = lidTop + depth / 2;
    ctx.fillStyle = '#FFD45C';
    ctx.strokeStyle = '#C8921A';
    ctx.lineWidth = Math.max(1, s * 0.035);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(bx + side * s * 0.2, by - s * 0.1, s * 0.2, s * 0.12, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(bx, by - s * 0.06, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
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
  const hintSlot = game.hint ? game.hint.slot : -1;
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
    const dealt = disp.deals[i];
    if (dealt && (!st || now - dealt.t0 >= dealt.dur)) disp.deals[i] = null;
    if (!st || (game.drag && game.drag.moved && game.drag.slot === i)) continue;
    let x = p.x;
    let y = p.y;
    let r = L.tr;
    let th = L.tth;
    const deal = disp.deals[i];
    if (deal) {
      const t = Math.max(0, Math.min(1, (now - deal.t0) / deal.dur));
      if (deal.back) {
        const e = easeOutCubic(t);
        x += deal.dx * (1 - e);
        y += deal.dy * (1 - e);
        r = L.tr + (L.r - L.tr) * (1 - e);
        th = L.tth + (L.th - L.tth) * (1 - e);
      } else {
        y += (1 - easeOutBack(t)) * (L.trayH + View.safe.bottom);
      }
      if (t >= 1) disp.deals[i] = null;
    }
    if (i === game.selected) y -= 12 + 3 * pulse;
    drawStack(ctx, x, y, r, th, st, { label: true, shadow: 0.7 });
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
