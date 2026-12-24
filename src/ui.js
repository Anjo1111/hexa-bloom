// HTML interface: icons, home screen art, HUD, coach marks, sheets (win, board full,
// settings, greeting card, gifts).

const $ = (sel) => document.querySelector(sel);
const fmt = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  hint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2V16h5v-.2c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9"/><path d="M19 7h1"/><circle cx="16" cy="7" r="2.6"/><path d="M4 17h3"/><path d="M13 17h7"/><circle cx="10" cy="17" r="2.6"/></svg>',
  gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8" width="17" height="4.2" rx="1"/><path d="M5 12.2V20h14v-7.8"/><path d="M12 8v12"/><path d="M12 8S10.4 3.6 7.9 4.3 7.5 8 12 8z"/><path d="M12 8s1.6-4.4 4.1-3.7S16.5 8 12 8z"/></svg>',
  levels: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="3.5,8 5.75,4.1 10.25,4.1 12.5,8 10.25,11.9 5.75,11.9"/><polygon points="11.5,8 13.75,4.1 18.25,4.1 20.5,8 18.25,11.9 13.75,11.9"/><polygon points="7.5,15.9 9.75,12 14.25,12 16.5,15.9 14.25,19.8 9.75,19.8"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M5.5 19.5v-6"/><path d="M12 19.5v-14"/><path d="M18.5 19.5v-9"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 2.8l2.75 5.75 6.25.8-4.6 4.35 1.15 6.2L12 16.9l-5.55 3 1.15-6.2L3 9.35l6.25-.8z"/></svg>',
};

// ---------- art: logo, garden, tree ----------

function hexPoints(cx, cy, r, flat) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + (flat ? 0 : Math.PI / 6);
    pts.push(fmt(cx + r * Math.cos(a)) + ',' + fmt(cy + r * Math.sin(a)));
  }
  return pts.join(' ');
}

function logoSVG(theme) {
  const p = theme.palette;
  const order = [0, 1, 3, 4, 5, 6];
  let s = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">';
  const petals = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    petals.push({ x: 50 + Math.cos(a) * 27, y: 50 + Math.sin(a) * 27, c: p[order[i] % p.length] });
  }
  petals.sort((a, b) => a.y - b.y);
  for (const h of petals) {
    s += `<polygon points="${hexPoints(h.x, h.y + 3.5, 14.5, false)}" fill="${h.c}" opacity=".55"/>`;
    s += `<polygon points="${hexPoints(h.x, h.y, 14.5, false)}" fill="${h.c}"/>`;
  }
  s += `<polygon points="${hexPoints(50, 53.5, 15, false)}" fill="#C99A12" opacity=".5"/>`;
  s += `<polygon points="${hexPoints(50, 50, 15, false)}" fill="${p[2]}"/>`;
  s += `<circle cx="50" cy="50" r="5.5" fill="#FFFFFF" opacity=".85"/>`;
  s += '</svg>';
  return s;
}

function flowerSVG(f, color, grow) {
  const sc = 0.72 + ((f.y - 110) / 62) * 0.55;
  const hx = f.x + f.lean * sc;
  const hy = f.y - f.h * sc;
  const pr = 7.2 * sc;
  let g = `<g${grow ? ' class="grow"' : ''}>`;
  g += `<path d="M${fmt(f.x)} ${fmt(f.y)} Q ${fmt(f.x + f.lean * sc * 0.2)} ${fmt((f.y + hy) / 2)} ${fmt(hx)} ${fmt(hy)}" stroke="#3E9B5A" stroke-width="${fmt(2.3 * sc)}" fill="none" stroke-linecap="round"/>`;
  const lx = f.x + 4.5 * sc;
  const ly = f.y - f.h * sc * 0.38;
  g += `<ellipse cx="${fmt(lx)}" cy="${fmt(ly)}" rx="${fmt(5.2 * sc)}" ry="${fmt(2.3 * sc)}" fill="#52B46E" transform="rotate(-32 ${fmt(lx)} ${fmt(ly)})"/>`;
  for (let i = 0; i < f.petals; i++) {
    const a = f.rot + (i * 360) / f.petals;
    g += `<ellipse cx="${fmt(hx)}" cy="${fmt(hy - pr * 0.85)}" rx="${fmt(pr * 0.55)}" ry="${fmt(pr * 0.92)}" fill="${color}" transform="rotate(${fmt(a)} ${fmt(hx)} ${fmt(hy)})"/>`;
  }
  g += `<circle cx="${fmt(hx)}" cy="${fmt(hy)}" r="${fmt(pr * 0.5)}" fill="#FFE27A"/>`;
  g += '</g>';
  return g;
}

function gardenSVG(count, theme, growNewest) {
  const dark = theme.dark;
  const rng = makeRng(20261224);
  const slots = [];
  for (let i = 0; i < 64; i++) {
    slots.push({
      x: 16 + rng.next() * 308,
      y: 112 + rng.next() * 60,
      h: 22 + rng.next() * 20,
      lean: (rng.next() - 0.5) * 8,
      petals: 5 + rng.int(0, 2),
      c: i % theme.palette.length,
      rot: rng.next() * 72,
    });
  }
  const shown = slots.slice(0, Math.min(count, slots.length));
  const newest = shown[shown.length - 1];
  const sky = dark ? ['#2B2558', '#3C3170'] : ['#E4F1FF', '#FFF3E6'];
  let s = '<svg viewBox="0 0 340 180" xmlns="http://www.w3.org/2000/svg">';
  s += `<defs><linearGradient id="gsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>`;
  s += '<rect width="340" height="180" fill="url(#gsky)"/>';
  s += dark ? '<circle cx="286" cy="38" r="15" fill="#FFF3C4" opacity=".9"/>' : '<circle cx="286" cy="40" r="19" fill="#FFD66B" opacity=".9"/>';
  s += `<path d="M0 112 Q 90 84 180 102 T 340 94 V180 H0Z" fill="${dark ? '#2C5847' : '#A5DCA6'}"/>`;
  s += `<path d="M0 140 Q 110 114 220 134 T 340 130 V180 H0Z" fill="${dark ? '#1E4234' : '#83C98F'}"/>`;
  shown.slice().sort((a, b) => a.y - b.y).forEach((f) => {
    s += flowerSVG(f, theme.palette[f.c], growNewest && f === newest);
  });
  if (!count) {
    for (let i = 0; i < 9; i++) {
      const x = 30 + i * 35;
      s += `<path d="M${x} 158 q 3 -10 6 0 q 3 -12 6 0" stroke="${dark ? '#3E7A5F' : '#5DB874'}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    }
  }
  s += '</svg>';
  return s;
}

function treeSlots() {
  // Points inside the three tiers of the tree, in a fixed shuffled order.
  const tiers = [
    { top: 30, base: 82, half: 38 },
    { top: 60, base: 128, half: 58 },
    { top: 94, base: 174, half: 80 },
  ];
  const pts = [];
  for (const tier of tiers) {
    for (let y = tier.top + 20; y <= tier.base - 7; y += 13) {
      const halfAt = ((y - tier.top) / (tier.base - tier.top)) * tier.half - 9;
      const n = Math.max(1, Math.floor((halfAt * 2) / 18) + 1);
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? 170 : 170 - halfAt + (i * (halfAt * 2)) / (n - 1);
        pts.push({ x, y: y + ((i % 2) ? 3 : -2) });
      }
    }
  }
  const rng = makeRng(1224);
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  return pts;
}

function treeSVG(count, theme, growNewest) {
  const slots = treeSlots();
  const shown = Math.min(count, slots.length);
  let s = '<svg viewBox="0 0 340 200" xmlns="http://www.w3.org/2000/svg">';
  s += '<defs><linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E2443"/><stop offset="1" stop-color="#1D4669"/></linearGradient>';
  s += '<radialGradient id="tglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFE9A0" stop-opacity=".9"/><stop offset="1" stop-color="#FFE9A0" stop-opacity="0"/></radialGradient></defs>';
  s += '<rect width="340" height="200" fill="url(#tsky)"/>';
  const rng = makeRng(77);
  for (let i = 0; i < 26; i++) {
    s += `<circle cx="${fmt(rng.next() * 340)}" cy="${fmt(rng.next() * 120)}" r="${fmt(0.6 + rng.next() * 1.2)}" fill="#FFFFFF" opacity="${fmt(0.4 + rng.next() * 0.5)}"/>`;
  }
  s += '<ellipse cx="170" cy="196" rx="200" ry="26" fill="#EAF2FB"/>';
  s += '<rect x="160" y="168" width="20" height="20" rx="3" fill="#7A4B2A"/>';
  const tiers = [[30, 82, 38], [60, 128, 58], [94, 174, 80]];
  for (const [top, base, half] of tiers) {
    s += `<path d="M170 ${top} L ${170 + half} ${base} Q 170 ${base + 8} ${170 - half} ${base} Z" fill="#1E7A4C"/>`;
    s += `<path d="M170 ${top} L ${170 - half} ${base} Q ${170 - half / 2} ${base + 6} 170 ${base + 5} Z" fill="#2A9259"/>`;
    s += `<path d="M${170 - half} ${base} Q 170 ${base + 8} ${170 + half} ${base} Q 170 ${base + 2} ${170 - half} ${base}Z" fill="#F4FAFF" opacity=".9"/>`;
  }
  // After every ornament spot is taken, further levels add little lights between them.
  const lights = Math.min(Math.max(0, count - slots.length), slots.length);
  for (let i = 0; i < lights; i++) {
    const o = slots[i];
    s += `<circle cx="${fmt(o.x + 9)}" cy="${fmt(o.y + 5)}" r="4.5" fill="#FFE9A0" opacity=".35"/><circle cx="${fmt(o.x + 9)}" cy="${fmt(o.y + 5)}" r="2" fill="#FFF6D0"/>`;
  }
  for (let i = 0; i < shown; i++) {
    const o = slots[i];
    const c = theme.palette[i % 6];
    const cls = growNewest && i === shown - 1 ? ' class="pop-in"' : '';
    s += `<g${cls}><rect x="${fmt(o.x - 1.8)}" y="${fmt(o.y - 8.7)}" width="3.6" height="2.8" rx=".7" fill="#D9C27A"/>`;
    s += `<circle cx="${fmt(o.x)}" cy="${fmt(o.y)}" r="6.4" fill="${c}"/>`;
    s += `<circle cx="${fmt(o.x - 2.3)}" cy="${fmt(o.y - 2.4)}" r="2" fill="#FFFFFF" opacity=".75"/></g>`;
  }
  const lit = count > 0;
  if (lit) s += '<circle cx="170" cy="26" r="22" fill="url(#tglow)"/>';
  const star = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 5.2 : 12;
    star.push(fmt(170 + Math.cos(a) * r) + ',' + fmt(27 + Math.sin(a) * r));
  }
  s += `<polygon points="${star.join(' ')}" fill="${lit ? '#FFD24D' : 'none'}" stroke="${lit ? '#F4B400' : '#9FB3CC'}" stroke-width="1.6" stroke-linejoin="round"/>`;
  s += '</svg>';
  return s;
}

function progressArt(count, theme, growNewest) {
  return theme.progress === 'tree' ? treeSVG(count, theme, growNewest) : gardenSVG(count, theme, growNewest);
}

function progressCaption(count, theme) {
  if (theme.progress === 'tree') {
    return count === 0 ? t('treeEmpty') : count === 1 ? t('treeOne') : t('treeMany', { n: count });
  }
  return count === 0 ? t('gardenEmpty') : count === 1 ? t('gardenOne') : t('gardenMany', { n: count });
}

function miniProgressIcon(theme) {
  if (theme.progress === 'tree') {
    return `<svg viewBox="0 0 34 34"><circle cx="17" cy="19" r="11" fill="${theme.palette[0]}"/><rect x="14.5" y="5" width="5" height="4" rx="1" fill="#D9C27A"/><circle cx="13" cy="15" r="3.2" fill="#fff" opacity=".7"/></svg>`;
  }
  const c = theme.palette[5];
  let s = '<svg viewBox="0 0 34 34">';
  for (let i = 0; i < 5; i++) s += `<ellipse cx="17" cy="9" rx="5" ry="8" fill="${c}" transform="rotate(${i * 72} 17 17)"/>`;
  return s + '<circle cx="17" cy="17" r="5" fill="#FFE27A"/></svg>';
}

function giftBoxSVG() {
  return `<svg class="giftbox wiggle" id="giftbox" viewBox="0 0 200 200" role="img" aria-label="${esc(t('giftTitle'))}">
    <ellipse cx="100" cy="186" rx="70" ry="9" fill="rgba(0,0,0,.12)"/>
    <g class="body">
      <rect x="38" y="92" width="124" height="92" rx="12" fill="var(--accent)"/>
      <rect x="38" y="92" width="124" height="14" fill="rgba(0,0,0,.14)"/>
      <rect x="91" y="92" width="18" height="92" fill="var(--accent-2)"/>
    </g>
    <g class="lid">
      <path d="M100 72 C 80 34, 46 50, 70 72 Z" fill="var(--accent-2)"/>
      <path d="M100 72 C 120 34, 154 50, 130 72 Z" fill="var(--accent-2)"/>
      <rect x="30" y="70" width="140" height="28" rx="9" fill="var(--accent)"/>
      <rect x="30" y="70" width="140" height="28" rx="9" fill="rgba(255,255,255,.14)"/>
      <rect x="91" y="70" width="18" height="28" fill="var(--accent-2)"/>
      <circle cx="100" cy="71" r="9" fill="var(--accent-2)"/>
    </g>
  </svg>`;
}

// ---------- small helpers ----------

function setIcons() {
  $('#btn-home').innerHTML = ICONS.home;
  $('#btn-undo .ico').innerHTML = ICONS.undo;
  $('#btn-hint .ico').innerHTML = ICONS.hint;
}

// ---------- goals ----------

function hexSwatch(color, size) {
  return `<svg class="swatch" viewBox="0 0 24 24" width="${size}" height="${size}"><polygon points="${hexPoints(12, 12, 10.5, true)}" fill="${color}" stroke="rgba(0,0,0,.18)" stroke-width="1.2"/></svg>`;
}

// The goal next to the progress bar: "12 / 30", or one chip per colour still to clear.
function goalChipsHtml(g, clearedBy, cleared, theme) {
  if (!g.goals) return `${Math.min(cleared, g.params.goal)} / ${g.params.goal}`;
  return `<span class="goal-chips">${g.goals.map((x) => {
    const left = Math.max(0, x.n - clearedBy[x.c]);
    return `<span class="goal-chip${left ? '' : ' done'}">${hexSwatch(theme.palette[x.c], 20)}<b>${left || '✓'}</b></span>`;
  }).join('')}</span>`;
}

function goalText(g) {
  const lines = [];
  if (g.params.shape === 'heart20') lines.push(t('heartLevel'));
  lines.push(g.goals ? t('goalColors') : t('goalTotal', { n: g.params.goal }));
  return lines.join(' · ');
}

function goalBannerHtml(g, theme) {
  const head = g.params.shape === 'heart20' ? `<div class="banner-sub">${esc(t('heartLevel'))}</div>` : '';
  const goal = g.goals
    ? `<div class="banner-goal">${esc(t('goalColors'))}</div><div class="banner-chips">${g.goals.map((x) => `<span class="goal-chip">${hexSwatch(theme.palette[x.c], 24)}<b>${x.n}</b></span>`).join('')}</div>`
    : `<div class="banner-goal">${esc(t('goalTotal', { n: g.params.goal }))}</div>`;
  return `<div class="banner-title">${esc(t('level'))} ${g.level}</div>${head}${goal}`;
}

let bannerTimer = 0;
function showBanner(html, ms) {
  const el = $('#banner');
  clearTimeout(bannerTimer);
  if (!html) {
    el.classList.remove('show');
    return;
  }
  el.innerHTML = html;
  const L = View.L;
  el.style.top = (L ? L.boardTop + 8 : 120) + 'px';
  el.classList.add('show');
  if (ms) bannerTimer = setTimeout(() => el.classList.remove('show'), ms);
}

let toastTimer = 0;
function toast(text, ms) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2200);
}

let coachTimer = 0;
function coach(text, ms) {
  const el = $('#coach');
  clearTimeout(coachTimer);
  if (!text) {
    el.classList.remove('show');
    return;
  }
  el.textContent = text;
  const L = View.L;
  el.style.top = (L ? L.boardTop + 4 : 120) + 'px';
  el.classList.add('show');
  if (ms) coachTimer = setTimeout(() => el.classList.remove('show'), ms);
}

let dotTimer = 0;
function showTouchDot(slot, cell, ms) {
  const L = View.L;
  const dot = $('#touch-dot');
  if (!L || slot < 0 || cell < 0) return;
  const a = L.slots[slot];
  const b = L.cells[cell];
  dot.style.setProperty('--x0', a.x + 'px');
  dot.style.setProperty('--y0', (a.y - L.tth * 2) + 'px');
  dot.style.setProperty('--x1', b.x + 'px');
  dot.style.setProperty('--y1', b.y + 'px');
  dot.hidden = false;
  dot.classList.remove('run');
  void dot.offsetWidth;
  dot.classList.add('run');
  clearTimeout(dotTimer);
  if (ms) dotTimer = setTimeout(hideTouchDot, ms);
}

function hideTouchDot() {
  clearTimeout(dotTimer);
  const dot = $('#touch-dot');
  dot.classList.remove('run');
  dot.hidden = true;
}

// ---------- sheets ----------

const Modal = {
  shown: false, // what the last open() or close() asked for; the classes follow a few frames later
  kind: '',
  handlers: {},
  dismissable: false,
  urls: [],
  open(html, handlers, opts) {
    const modal = $('#modal');
    const sheet = $('#sheet');
    const keep = opts && opts.keepScroll && Modal.isOpen() ? sheet.scrollTop : 0;
    sheet.innerHTML = html;
    sheet.className = 'sheet' + (opts && opts.cls ? ' ' + opts.cls : '');
    Modal.kind = (opts && opts.kind) || '';
    Modal.handlers = handlers || {};
    Modal.dismissable = !!(opts && opts.dismissable);
    modal.hidden = false;
    Modal.shown = true;
    // set the scroll position once the sheet is visible: a hidden sheet keeps the old one
    sheet.scrollTop = keep;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (Modal.shown) modal.classList.add('open'); }));
  },
  close() {
    const modal = $('#modal');
    Modal.shown = false;
    modal.classList.remove('open');
    Modal.handlers = {};
    Modal.kind = '';
    setTimeout(() => {
      if (!Modal.shown) {
        modal.hidden = true;
        $('#sheet').innerHTML = '';
        Modal.revoke();
      }
    }, 280);
  },
  isOpen() {
    return Modal.shown;
  },
  url(blob) {
    const u = URL.createObjectURL(blob);
    Modal.urls.push(u);
    return u;
  },
  revoke() {
    for (const u of Modal.urls) URL.revokeObjectURL(u);
    Modal.urls = [];
  },
};

function initModal() {
  $('#sheet').addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const fn = Modal.handlers[b.dataset.action];
    if (fn) {
      Sound.tap();
      fn(b, e);
    }
  });
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal' && Modal.dismissable) Modal.close();
  });
}

function starsRowHtml(stars, animate) {
  return `<div class="win-stars${animate ? ' animate' : ''}">${[1, 2, 3].map((i) =>
    `<i class="${i <= stars ? 'on' : ''}" style="--d:${0.35 + (i - 1) * 0.26}s">${ICONS.star}</i>`).join('')}</div>`;
}

// `isNew`: the level was won for the first time. Only then the tree or garden grows.
function winSheet(level, gift, theme, stars, moves, isNew) {
  const praise = t('praise');
  const title = praise[(level - 1) % praise.length];
  const reward = theme.progress === 'tree' ? t('ornamentAdded') : t('flowerPlanted');
  return `
    ${starsRowHtml(stars || 1, true)}
    <h2>${esc(title)}</h2>
    <p>${esc(t('levelDone', { n: level }))}${moves ? ' · ' + esc(t('movesDone', { n: moves })) : ''}</p>
    ${stars < 3 ? `<p class="small-note">${esc(t('starsHow'))}</p>` : ''}
    ${isNew ? `<div class="flower-line">${miniProgressIcon(theme)}<span>${esc(reward)}</span></div>` : ''}
    ${gift ? `<button class="btn primary" data-action="gift">🎁 ${esc(t('openGift'))}</button>` : `<button class="btn primary" data-action="next">${esc(t('next'))}</button>`}
    <button class="btn secondary" data-action="home">${esc(t('menu'))}</button>`;
}

function fullSheet(canUndo, undosLeft) {
  return `
    <div class="big-emoji">🧩</div>
    <h2>${esc(t('full'))}</h2>
    <p>${esc(canUndo ? t('fullSub') : t('fullSubNoUndo'))}</p>
    ${canUndo ? `<button class="btn primary" data-action="undo">${esc(t('undoLeft', { n: undosLeft }))}</button>` : ''}
    <button class="btn ${canUndo ? 'secondary' : 'primary'}" data-action="retry">${esc(t('retry'))}</button>`;
}

// Small pictures for the cards that introduce a new rule.
function twistArt(kind, g, theme) {
  if (kind === 'goals') {
    const goals = g.goals || [{ c: 0, n: 25 }, { c: 1, n: 25 }];
    return `<div class="twist-art goals">${goals.map((x) => `<span class="goal-chip big">${hexSwatch(theme.palette[x.c], 34)}<b>${x.n}</b></span>`).join('')}</div>`;
  }
  if (kind === 'ice') {
    let flake = '';
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      const ex = fmt(50 + Math.cos(a) * 24);
      const ey = fmt(50 + Math.sin(a) * 24);
      flake += `<line x1="50" y1="50" x2="${ex}" y2="${ey}"/>`;
    }
    const squash = 'transform="translate(50 50) scale(1 .78) translate(-50 -50)"';
    return `<div class="twist-art"><svg viewBox="0 0 100 92" width="124" height="114">
      <g transform="translate(0 9)"><polygon points="${hexPoints(50, 50, 42, true)}" fill="#8FC3E6" ${squash}/></g>
      <polygon points="${hexPoints(50, 50, 42, true)}" fill="#DDF1FF" stroke="#fff" stroke-width="2.5" ${squash}/>
      <g stroke="#5FA8D8" stroke-width="4.5" stroke-linecap="round" ${squash}>${flake}</g></svg></div>`;
  }
  return `<div class="twist-art"><svg viewBox="0 0 100 92" width="124" height="114">
    <ellipse cx="50" cy="84" rx="40" ry="6" fill="rgba(0,0,0,.15)"/>
    <rect x="14" y="44" width="72" height="38" rx="5" fill="#A61B2E"/>
    <rect x="44" y="44" width="12" height="38" fill="#E0AE2A"/>
    <rect x="10" y="24" width="80" height="24" rx="6" fill="#E64458"/>
    <rect x="44" y="24" width="12" height="24" fill="#F4C430"/>
    <ellipse cx="38" cy="20" rx="13" ry="8" transform="rotate(-25 38 20)" fill="#FFD45C" stroke="#C8921A" stroke-width="2"/>
    <ellipse cx="62" cy="20" rx="13" ry="8" transform="rotate(25 62 20)" fill="#FFD45C" stroke="#C8921A" stroke-width="2"/>
    <circle cx="50" cy="23" r="6" fill="#FFD45C" stroke="#C8921A" stroke-width="2"/></svg></div>`;
}

function twistSheet(kind, g, theme) {
  const key = { ice: 'Ice', goals: 'Goals', gifts: 'Gifts' }[kind];
  return `
    ${twistArt(kind, g, theme)}
    <h2>${esc(t('twist' + key + 'Title'))}</h2>
    <p>${esc(t('twist' + key + 'Text'))}</p>
    <button class="btn primary" data-action="ok">${esc(t('gotIt'))}</button>`;
}

function greetingSheet() {
  return `
    <div class="big-emoji">🎄</div>
    <h2>${esc(GIFT.greetingTitle)}</h2>
    <p class="greeting-text">${esc(GIFT.greetingText)}</p>
    <p class="sign">${esc(GIFT.signature)}</p>
    ${inBrowser() ? installNote() : ''}
    <div class="sheet-foot"><button class="btn primary" data-action="ok">${esc(t('letsGo'))}</button></div>`;
}

// True in Safari and other iPhone browsers, false in the app on the home screen (only iPhones and
// iPads know navigator.standalone). Safari deletes the data of a page that was not used for 7 days
// (https://webkit.org/blog/10218/), and the installed app cannot see what was saved in the browser.
function inBrowser() {
  return navigator.standalone === false;
}

function installNote() {
  return `<div class="install-note"><b>${esc(t('installTitle'))}</b><br>${esc(t('installText'))}</div>`;
}

function giftClosedSheet() {
  return `
    <h2>${esc(t('giftTitle'))}</h2>
    <button class="gift-tap" data-action="open" style="border:0;background:none;padding:0;width:100%">${giftBoxSVG()}</button>
    <p>${esc(t('tapToOpen'))}</p>`;
}

function giftOpenHtml(message, photoUrl, buttons) {
  return `
    <div class="gift-content">
      ${photoUrl ? `<img class="gift-photo" src="${photoUrl}" alt="">` : '<div class="big-emoji">💝</div>'}
      ${message ? `<p class="gift-msg">${esc(message)}</p>` : ''}
      <p class="gift-sign">${esc(GIFT.signature)}</p>
    </div>
    <div class="sheet-foot">${buttons}</div>`;
}

// The photo gives way when the message and the buttons need the room: the message is what counts.
function fitGiftPhoto() {
  const sheet = $('#sheet');
  const photo = sheet.querySelector('.gift-photo');
  if (!photo) return;
  const fit = () => {
    const over = sheet.scrollHeight - sheet.clientHeight;
    if (over > 0) photo.style.maxHeight = `${Math.round(Math.max(window.innerHeight * 0.24, photo.clientHeight - over))}px`;
  };
  if (photo.complete) fit();
  else photo.addEventListener('load', fit, { once: true });
}

function totalStars(s) {
  return Object.values(s.stars || {}).reduce((a, b) => a + (b || 0), 0);
}

// ---------- level overview ----------

function miniStars(n) {
  return `<span class="lvl-stars">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${ICONS.star}</i>`).join('')}</span>`;
}

// Every level up to the next ten after the current one: stars won, the level to play next,
// locked levels, heart boards and presents from Anjo that are still waiting.
function levelsSheet(s, theme, photoCount) {
  const frontier = s.level;
  const last = Math.max(30, Math.ceil((frontier + 9) / 10) * 10);
  const stars = s.stars || {};
  let groups = '';
  for (let first = 1; first <= last; first += 10) {
    let cells = '';
    for (let n = first; n < first + 10; n++) {
      const state = n < frontier ? 'done' : n === frontier ? 'current' : 'locked';
      const gift = giftForLevel(n, photoCount);
      let badge = '';
      if (n % 10 === 0) badge = '<i class="lvl-badge heart">♥</i>';
      else if (gift && gift > s.giftsOpened && state !== 'done') badge = '<i class="lvl-badge">🎁</i>';
      const under = state === 'done' ? miniStars(stars[n] || 0)
        : state === 'current' ? `<span class="lvl-now">${esc(t('play'))}</span>`
        : `<span class="lvl-lock">${ICONS.lock}</span>`;
      cells += `<button class="lvl ${state}" data-action="level" data-level="${n}" aria-label="${esc(t('level'))} ${n}">` +
        `<span class="lvl-wrap"><span class="lvl-hex">${n}</span>${badge}</span>${under}</button>`;
    }
    groups += `<h3>${esc(t('level'))} ${first}–${first + 9}</h3><div class="lvl-grid">${cells}</div>`;
  }
  return `
    <h2>${esc(t('levelsTitle'))}</h2>
    <p class="lvl-summary">${ICONS.star}<span>${esc(t('starsOf', { n: totalStars(s), m: (frontier - 1) * 3 }))}</span></p>
    ${groups}
    <div class="sheet-foot"><button class="btn primary" data-action="close">${esc(t('close'))}</button></div>`;
}

// ---------- stats ----------

function num(n) {
  return Number(n || 0).toLocaleString(LANG === 'de' ? 'de-DE' : 'en-US');
}

function playTimeText(ms) {
  const min = Math.floor((ms || 0) / 60000);
  if (min < 60) return t('minutes', { n: min });
  return t('hoursMinutes', { h: Math.floor(min / 60), m: min % 60 });
}

function statsSheet(s) {
  const st = s.stats;
  const done = s.level - 1;
  const cards = [
    ['⏱️', esc(playTimeText(st.playMs)), t('statTime'), 'wide'],
    ['🏆', num(done), t('statLevels')],
    ['⭐', `${num(totalStars(s))}<small> / ${num(done * 3)}</small>`, t('statStars')],
    ['🧩', num(st.tiles), t('statTiles')],
    ['👆', num(st.moves), t('statMoves')],
    ['🔥', st.bestCombo ? '×' + st.bestCombo : '–', t('statCombo')],
    ['📅', num(st.days), t('statDays')],
    ['🎀', num(st.presents), t('statPresents')],
    ['❄️', num(st.ice), t('statIce')],
    ['🎁', num(s.giftsOpened), t('statGifts'), 'wide'],
  ];
  const html = cards.map(([e, v, label, wide]) =>
    `<div class="stat${wide ? ' wide' : ''}"><span class="e">${e}</span><b>${v}</b><span class="l">${esc(label)}</span></div>`).join('');
  return `
    <h2>${esc(t('statsTitle'))}</h2>
    <div class="stats-grid">${html}</div>
    <div class="sheet-foot"><button class="btn primary" data-action="close">${esc(t('close'))}</button></div>`;
}

function settingsSheet(save, photoCount) {
  const s = save.settings;
  const looks = THEME_ORDER.map((id) => {
    const th = THEMES[id];
    const dots = th.palette.slice(0, 3).map((c) => `<i style="background:${c}"></i>`).join('');
    const active = (s.theme || defaultThemeId()) === id;
    return `<button class="look" data-action="look" data-id="${id}" aria-pressed="${active}"><span class="sw" style="background:${th.css['--bg']}"><span>${dots}</span></span>${esc(t('looks.' + id))}</button>`;
  }).join('');
  const lang = s.lang || 'auto';
  const langBtn = (id, label) => `<button data-action="lang" data-id="${id}" aria-pressed="${lang === id}">${esc(label)}</button>`;
  return `
    <h2>${esc(t('settings'))}</h2>
    <div class="set-row"><span>${esc(t('sound'))}</span><button class="switch" role="switch" aria-label="${esc(t('sound'))}" data-action="sound" aria-checked="${s.sound}"></button></div>
    ${Haptics.supported ? `<div class="set-row"><span>${esc(t('haptics'))}</span><button class="switch" role="switch" aria-label="${esc(t('haptics'))}" data-action="haptics" aria-checked="${s.haptics}"></button></div>` : ''}
    <h3>${esc(t('look'))}</h3>
    <div class="looks">${looks}</div>
    <h3>${esc(t('language'))}</h3>
    <div class="seg">${langBtn('auto', t('auto'))}${langBtn('de', 'Deutsch')}${langBtn('en', 'English')}</div>
    <h3>${esc(t('photos'))}</h3>
    ${inBrowser() ? installNote() : ''}
    <p class="note" style="text-align:left">${esc(!photoCount ? t('photosNone') : photoCount === 1 ? t('photosOne') : t('photosCount', { n: photoCount }))}. ${esc(t('photosNote'))}</p>
    <div class="btn-row">
      <button class="btn small secondary" data-action="addPhotos">${esc(t('addPhotos'))}</button>
      ${photoCount ? `<button class="btn small secondary" data-action="removePhotos">${esc(t('removePhotos'))}</button>` : ''}
    </div>
    <h3></h3>
    <button class="btn small secondary" data-action="restart">${esc(t('restart'))}</button>
    <button class="version" data-action="version">${esc(versionText())}</button>
    <div class="sheet-foot"><button class="btn primary" data-action="close">${esc(t('close'))}</button></div>`;
}

// "Version 2.0.2 · offline bereit": a page with an active service worker starts without internet.
function versionText() {
  const build = window.HB_BUILD || {};
  const version = t('version', { v: build.version || '?' });
  if (build.artifact) return version;
  const ready = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  return version + ' · ' + t(ready ? 'offlineReady' : 'offlineNot');
}

function confirmSheet(question) {
  return `
    <h2 style="font-size:26px">${esc(question)}</h2>
    <div class="btn-row">
      <button class="btn secondary" data-action="no">${esc(t('no'))}</button>
      <button class="btn primary" data-action="yes">${esc(t('yes'))}</button>
    </div>`;
}

function albumSheet(opened, waiting, photoUrls) {
  let items = `<button class="album-item" data-action="greeting"><span class="thumb">🎄</span><span>${esc(t('greetingCard'))}</span></button>`;
  for (let k = 1; k <= opened; k++) {
    const level = k * GIFT.everyLevels;
    const msg = giftMessage(k, level);
    const thumb = photoUrls[k - 1] ? `<img src="${photoUrls[k - 1]}" alt="">` : '<span class="thumb">💝</span>';
    items += `<button class="album-item" data-action="show" data-k="${k}">${thumb}<span><b>${esc(t('giftN', { n: k }))}</b><br>${esc(msg)}</span></button>`;
  }
  if (waiting) {
    items += `<button class="album-item waiting" data-action="unwrap"><span class="thumb wiggle-thumb">🎁</span><span><b>${esc(t('giftN', { n: opened + 1 }))}</b><br>${esc(t('tapToOpen'))}</span></button>`;
  }
  const next = (opened + waiting + 1) * GIFT.everyLevels;
  const hasMore = opened + waiting < Math.max(GIFT.messages.length, photoUrls.length);
  return `
    <h2>${esc(t('gifts'))}</h2>
    <div class="album">${items}</div>
    ${hasMore ? `<p class="note">${esc(opened + waiting ? t('nextGift', { n: next }) : t('noGifts', { n: next }))}</p>` : ''}
    <div class="sheet-foot"><button class="btn primary" data-action="close">${esc(t('close'))}</button></div>`;
}
