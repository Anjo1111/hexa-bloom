// Game flow: screens, placing stacks, undo, hint, win and full board, tutorial,
// settings, gifts. Touch input for the board lives here too.

const App = {
  save: null,
  screen: 'home',
  theme: null,
  photoCount: 0,
  reloadPending: false,
};

const Play = {
  g: null,
  display: null,
  selected: -1,
  drag: null,
  hint: null,
  history: [],
  busy: false,
  state: 'idle',
  tut: null,
};

// ---------- state helpers ----------

function makeDisplay(g) {
  return {
    stacks: cloneStacks(g.stacks),
    tray: g.tray.map((s) => (s ? s.slice() : null)),
    drops: g.stacks.map(() => null),
    deals: [null, null, null],
    incoming: g.stacks.map(() => 0),
    cleared: g.cleared,
  };
}

function snapshot() {
  const g = Play.g;
  return { stacks: cloneStacks(g.stacks), tray: g.tray.map((s) => (s ? s.slice() : null)), cleared: g.cleared, rng: g.rng.state };
}

function serializeGame() {
  const g = Play.g;
  return {
    level: g.level,
    attempt: g.attempt,
    stacks: g.stacks,
    tray: g.tray,
    cleared: g.cleared,
    rng: g.rng.state,
    history: Play.history.slice(-30),
  };
}

function restoreGame(data) {
  try {
    const p = levelParams(data.level);
    const board = buildBoard(p.shape);
    if (!Array.isArray(data.stacks) || data.stacks.length !== board.cells.length) return null;
    if (!Array.isArray(data.tray) || data.tray.length !== 3) return null;
    const rng = makeRng(0);
    rng.state = data.rng;
    return {
      level: data.level,
      attempt: data.attempt || 0,
      params: p,
      board,
      stacks: data.stacks.map((s) => s.slice()),
      tray: data.tray.map((s) => (s ? s.slice() : null)),
      cleared: data.cleared || 0,
      rng,
    };
  } catch (e) {
    return null;
  }
}

function saveNow() {
  const s = App.save;
  if (Play.g && (Play.state === 'play' || Play.state === 'full')) s.game = serializeGame();
  writeSave(s);
}

function refreshPhotoCount() {
  return Photos.list().then((list) => {
    App.photoCount = list.length;
    return list.length;
  });
}

// ---------- theme and language ----------

function applyTheme() {
  const id = App.save.settings.theme || defaultThemeId();
  const th = THEMES[id] || THEMES.meadow;
  App.theme = th;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(th.css)) root.setProperty(k, v);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', th.css['--theme-color']);
  setViewTheme(th);
  setAmbient(th.ambient);
  if (App.screen === 'game' && Play.g) layoutGame();
  renderHome();
  View.dirty = true;
}

function refreshTexts() {
  $('#btn-home').setAttribute('aria-label', t('home'));
  $('#btn-undo').setAttribute('aria-label', t('undo'));
  $('#btn-hint').setAttribute('aria-label', t('hint'));
  $('#btn-settings').setAttribute('aria-label', t('settings'));
  $('#btn-gifts').setAttribute('aria-label', t('gifts'));
  renderHome();
  updateHud();
}

// ---------- screens ----------

function renderHome() {
  const s = App.save;
  const th = App.theme;
  if (!th) return;
  const done = Math.max(0, s.level - 1);
  $('#logo').innerHTML = logoSVG(th);
  $('#art').innerHTML = progressArt(done, th, s.newFlower && App.screen === 'home');
  $('#art-caption').textContent = progressCaption(done, th);
  $('#play-label').textContent = t('play');
  $('#play-level').textContent = t('level') + ' ' + s.level;
  const gifts = $('#btn-gifts');
  gifts.hidden = !GIFT.enabled;
  gifts.innerHTML = ICONS.gift + (s.giftsOpened ? `<span>${s.giftsOpened}</span>` : '');
}

function showHome() {
  if (App.reloadPending) {
    saveNow();
    location.reload();
    return;
  }
  App.screen = 'home';
  fxClear();
  FX.confetti.length = 0;
  Play.busy = false;
  Play.drag = null;
  Play.selected = -1;
  hideTouchDot();
  coach('');
  $('#hud').hidden = true;
  const home = $('#home');
  home.hidden = false;
  home.classList.add('leaving');
  requestAnimationFrame(() => requestAnimationFrame(() => home.classList.remove('leaving')));
  renderHome();
  if (App.save.newFlower) {
    App.save.newFlower = false;
    writeSave(App.save);
  }
  View.ctx.setTransform(1, 0, 0, 1, 0, 0);
  View.ctx.clearRect(0, 0, View.canvas.width, View.canvas.height);
}

function layoutGame() {
  readSafeArea();
  resizeCanvas();
  computeLayout(Play.g.board, $('#hud').getBoundingClientRect().bottom);
  View.dirty = true;
}

function enterGame() {
  App.screen = 'game';
  const home = $('#home');
  home.classList.add('leaving');
  setTimeout(() => { if (App.screen === 'game') home.hidden = true; }, 350);
  $('#hud').hidden = false;
  fxClear();
  Play.display = makeDisplay(Play.g);
  Play.selected = -1;
  Play.drag = null;
  Play.hint = null;
  Play.busy = false;
  layoutGame();
  updateHud();
  dealIn(true);
  if (Play.state === 'play') setTimeout(checkEnd, 500);
}

function startLevel(level) {
  const s = App.save;
  Play.g = newGame(level, s.attempts[level] || 0);
  Play.history = [];
  Play.state = 'play';
  Play.tut = level === 1 && !s.tutorialDone ? { merged: false, cleared: false } : null;
  s.game = serializeGame();
  writeSave(s);
  enterGame();
  if (Play.tut) setTimeout(startTutorial, 700);
}

function continueGame() {
  const s = App.save;
  if (s.game && s.game.level === s.level) {
    const g = restoreGame(s.game);
    if (g) {
      Play.g = g;
      Play.history = Array.isArray(s.game.history) ? s.game.history : [];
      Play.state = 'play';
      Play.tut = s.level === 1 && !s.tutorialDone ? { merged: false, cleared: false } : null;
      enterGame();
      if (Play.tut && !Play.history.length) setTimeout(startTutorial, 700);
      return;
    }
  }
  startLevel(s.level);
}

function restartLevel() {
  const s = App.save;
  s.attempts[s.level] = (s.attempts[s.level] || 0) + 1;
  s.game = null;
  startLevel(s.level);
}

function updateHud() {
  if (!Play.g) return;
  const goal = Play.g.params.goal;
  const shown = Play.display ? Play.display.cleared : Play.g.cleared;
  $('#hud-level').textContent = t('level') + ' ' + Play.g.level;
  $('#progress-fill').style.width = Math.min(100, (100 * shown) / goal) + '%';
  $('#progress-text').textContent = Math.min(shown, goal) + ' / ' + goal;
  $('#btn-undo').disabled = !Play.history.length;
}

function dealIn(initial) {
  const now = performance.now();
  const disp = Play.display;
  disp.tray = Play.g.tray.map((s) => (s ? s.slice() : null));
  for (let i = 0; i < 3; i++) {
    disp.deals[i] = disp.tray[i] ? { t0: now + (initial ? 200 : 0) + i * 90, dur: 480 } : null;
  }
  Sound.deal();
  View.dirty = true;
}

// ---------- playing ----------

function place(slot, cell, from) {
  const g = Play.g;
  if (Play.busy || Play.state !== 'play' || !g.tray[slot] || !g.stacks[cell] || g.stacks[cell].length) return false;
  Play.history.push(snapshot());
  if (Play.history.length > 50) Play.history.shift();
  Play.selected = -1;
  Play.hint = null;
  hideTouchDot();

  const L = View.L;
  const c = L.cells[cell];
  const start = from === 'tap' ? { x: L.slots[slot].x, y: L.slots[slot].y } : from;
  const res = applyMove(g, slot, cell);
  Play.lastCell = cell;
  const disp = Play.display;
  disp.tray[slot] = null;
  disp.stacks[cell] = res.stack.slice();
  const dur = from === 'tap' ? 320 : 150;
  disp.drops[cell] = { t0: performance.now(), dur, dx: start.x - c.x, dy: start.y - c.y, arc: from === 'tap' ? 46 : 0 };
  Sound.drop();
  Haptics.light();
  Play.busy = true;
  App.save.stats.tiles += res.cleared;
  saveNow();
  updateHud();

  if (Play.tut) {
    coach('');
    if (!Play.tut.merged && res.events.some((e) => e.type === 'move')) {
      Play.tut.merged = true;
      setTimeout(() => coach(t('tut2'), 2800), dur);
    }
  }
  fxSchedule(performance.now() + dur, () => {
    playEvents(Play, res.events, { onClear: onClearShown }, () => finishMove(res));
  });
  View.dirty = true;
  return true;
}

function onClearShown(n) {
  Play.display.cleared += n;
  updateHud();
  if (Play.tut && !Play.tut.cleared) {
    Play.tut.cleared = true;
    coach(t('tut3'), 2600);
    setTimeout(() => { if (Play.tut && App.screen === 'game') coach(t('tut4', { n: Play.g.params.goal }), 3800); }, 2800);
  }
}

function finishMove(res) {
  const g = Play.g;
  const disp = Play.display;
  disp.stacks = cloneStacks(g.stacks);
  disp.incoming = g.stacks.map(() => 0);
  disp.cleared = g.cleared;
  if (res.dealt) dealIn(false);
  Play.busy = false;
  updateHud();
  View.dirty = true;
  checkEnd();
}

function checkEnd() {
  if (Play.state !== 'play' || Play.busy || App.screen !== 'game') return;
  if (Play.g.cleared >= Play.g.params.goal) onWin();
  else if (boardIsFull(Play.g.stacks)) onFull();
}

function onWin() {
  const s = App.save;
  const level = Play.g.level;
  Play.state = 'won';
  s.stats.wins++;
  s.level = level + 1;
  s.game = null;
  s.newFlower = true;
  delete s.attempts[level];
  if (level === 1) s.tutorialDone = true;
  Play.tut = null;
  const k = giftForLevel(level, App.photoCount);
  const giftDue = k > s.giftsOpened ? k : 0;
  writeSave(s);
  Sound.win();
  Haptics.heavy();
  launchConfetti(performance.now());
  coach('');
  setTimeout(() => {
    if (App.screen !== 'game') return;
    Modal.open(winSheet(level, giftDue, App.theme), {
      next: () => { Modal.close(); startLevel(App.save.level); },
      home: () => { Modal.close(); showHome(); },
      gift: () => openGift(giftDue, level, true),
    }, { kind: 'win' });
  }, 1000);
}

function onFull() {
  Play.state = 'full';
  saveNow();
  Sound.full();
  Haptics.medium();
  setTimeout(() => {
    if (App.screen !== 'game' || Play.state !== 'full') return;
    Modal.open(fullSheet(Play.history.length > 0), {
      undo: () => { Modal.close(); doUndo(); },
      retry: () => { Modal.close(); restartLevel(); },
    }, { kind: 'full' });
  }, 600);
}

function doUndo() {
  if (Play.busy || !Play.g) return;
  const snap = Play.history.pop();
  if (!snap) {
    toast(t('noUndo'));
    return;
  }
  const g = Play.g;
  g.stacks = snap.stacks.map((s) => s.slice());
  g.tray = snap.tray.map((s) => (s ? s.slice() : null));
  g.cleared = snap.cleared;
  g.rng.state = snap.rng;
  Play.state = 'play';
  Play.selected = -1;
  Play.hint = null;
  Play.display = makeDisplay(g);
  Sound.undo();
  Haptics.light();
  saveNow();
  updateHud();
  View.dirty = true;
}

function doHint() {
  if (Play.busy || Play.state !== 'play') return;
  const m = bestMove(Play.g.stacks, Play.g.board.neighbors, Play.g.tray);
  if (!m) return;
  Play.selected = -1;
  Play.hint = { slot: m.slot, cell: m.cell, t0: performance.now() };
  showTouchDot(m.slot, m.cell, 3900);
  View.dirty = true;
}

function startTutorial() {
  if (!Play.tut || App.screen !== 'game' || Play.history.length) return;
  coach(t('tut1'));
  const m = bestMove(Play.g.stacks, Play.g.board.neighbors, Play.g.tray);
  if (m) showTouchDot(m.slot, m.cell);
}

// ---------- touch input ----------

function onPointerDown(e) {
  Sound.unlock();
  if (App.screen !== 'game' || Play.state !== 'play' || Modal.isOpen()) return;
  const x = e.clientX;
  const y = e.clientY;
  if (Play.hint) {
    Play.hint = null;
    hideTouchDot();
  }
  if (Play.busy) return;
  const slot = hitSlot(x, y);
  if (slot >= 0 && Play.display.tray[slot]) {
    Play.display.deals[slot] = null; // grabbing a stack that is still sliding in is fine
    Play.drag = { slot, x, y, x0: x, y0: y, moved: false, target: -1, id: e.pointerId, touch: e.pointerType === 'touch' };
    try { View.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    View.dirty = true;
    return;
  }
  if (Play.selected >= 0) {
    const cell = nearestCell(x, y, View.L.s * 1.0);
    if (cell >= 0 && !Play.g.stacks[cell].length) {
      place(Play.selected, cell, 'tap');
      return;
    }
    Play.selected = -1;
    View.dirty = true;
  }
}

function onPointerMove(e) {
  const d = Play.drag;
  if (!d || e.pointerId !== d.id) return;
  d.x = e.clientX;
  d.y = e.clientY;
  if (!d.moved && Math.hypot(d.x - d.x0, d.y - d.y0) > 9) {
    d.moved = true;
    Play.selected = -1;
    if (Play.tut) hideTouchDot();
    Sound.pick();
  }
  if (d.moved) {
    const aim = dragAim(d);
    const cell = nearestCell(aim.x, aim.y, View.L.s * 1.0);
    const target = cell >= 0 && !Play.g.stacks[cell].length ? cell : -1;
    if (target !== d.target && target >= 0) Haptics.light();
    d.target = target;
  }
  View.dirty = true;
}

function onPointerUp(e) {
  const d = Play.drag;
  if (!d || e.pointerId !== d.id) return;
  Play.drag = null;
  if (d.moved) {
    if (d.target >= 0) place(d.slot, d.target, d.vx === undefined ? dragBase(d) : { x: d.vx, y: d.vy });
    else Sound.tap();
  } else {
    Play.selected = Play.selected === d.slot ? -1 : d.slot;
    Sound.pick();
    Haptics.light();
  }
  View.dirty = true;
}

function onPointerCancel(e) {
  if (Play.drag && e.pointerId === Play.drag.id) {
    Play.drag = null;
    View.dirty = true;
  }
}

// ---------- sheets ----------

function showGreeting(after) {
  Modal.open(greetingSheet(), {
    ok: () => {
      App.save.greeted = true;
      writeSave(App.save);
      if (after) after();
      else Modal.close();
    },
  }, { cls: 'greeting-card', kind: 'greeting' });
}

function openGift(k, level, fromWin) {
  Photos.list().then((photos) => {
    const photo = photos[k - 1];
    const url = photo ? Modal.url(photo.blob) : '';
    const msg = giftMessage(k, level);
    Modal.open(giftClosedSheet(), {
      open: () => {
        const box = $('#giftbox');
        if (!box || box.classList.contains('open')) return;
        box.classList.remove('wiggle');
        box.classList.add('open');
        Sound.gift();
        Haptics.medium();
        if (App.screen === 'game') launchConfetti(performance.now());
        App.save.giftsOpened = Math.max(App.save.giftsOpened, k);
        writeSave(App.save);
        setTimeout(() => {
          const buttons = fromWin
            ? `<button class="btn primary" data-action="next">${esc(t('next'))}</button><button class="btn secondary" data-action="home">${esc(t('home'))}</button>`
            : `<button class="btn primary" data-action="close">${esc(t('close'))}</button>`;
          $('#sheet').innerHTML = giftOpenHtml(msg, url) + buttons;
          renderHome();
        }, 750);
      },
      next: () => { Modal.close(); startLevel(App.save.level); },
      home: () => { Modal.close(); showHome(); },
      close: () => Modal.close(),
    }, { kind: 'gift' });
  });
}

function openAlbum() {
  Photos.list().then((photos) => {
    const opened = App.save.giftsOpened;
    const urls = photos.map((p, i) => (i < opened ? Modal.url(p.blob) : ''));
    const show = () => Modal.open(albumSheet(opened, urls), {
      close: () => Modal.close(),
      greeting: () => showGreeting(show),
      show: (b) => {
        const k = Number(b.dataset.k);
        Modal.open(giftOpenHtml(giftMessage(k, k * GIFT.everyLevels), urls[k - 1]) +
          `<button class="btn primary" data-action="back">${esc(t('continue'))}</button>`, { back: show }, { kind: 'gift' });
      },
    }, { dismissable: true, kind: 'album' });
    show();
  });
}

function confirmThen(question, yes, no) {
  Modal.open(confirmSheet(question), { yes, no: no || (() => Modal.close()) }, { kind: 'confirm' });
}

function openSettings() {
  const s = App.save.settings;
  const rerender = () => Modal.open(settingsSheet(App.save, App.photoCount), handlers, { dismissable: true, keepScroll: true, kind: 'settings' });
  const handlers = {
    close: () => Modal.close(),
    sound: (b) => {
      s.sound = !s.sound;
      Sound.setEnabled(s.sound);
      b.setAttribute('aria-checked', String(s.sound));
      writeSave(App.save);
    },
    haptics: (b) => {
      s.haptics = !s.haptics;
      Haptics.setEnabled(s.haptics);
      b.setAttribute('aria-checked', String(s.haptics));
      if (s.haptics) Haptics.medium();
      writeSave(App.save);
    },
    look: (b) => {
      s.theme = b.dataset.id;
      writeSave(App.save);
      applyTheme();
      rerender();
    },
    lang: (b) => {
      s.lang = b.dataset.id;
      setLanguage(s.lang);
      writeSave(App.save);
      refreshTexts();
      rerender();
    },
    addPhotos: () => $('#photo-input').click(),
    removePhotos: () => confirmThen(t('removePhotosQ'), () => {
      Photos.clear().then(refreshPhotoCount).then(openSettings);
    }, openSettings),
    restart: () => confirmThen(t('restartQ'), () => {
      Modal.close();
      restartLevel();
    }, openSettings),
  };
  rerender();
}

async function handlePhotos(files) {
  let added = 0;
  let failed = 0;
  for (const f of Array.from(files || [])) {
    try {
      const blob = await Photos.shrink(f);
      await Photos.add(blob);
      added++;
    } catch (e) {
      failed++;
    }
  }
  await refreshPhotoCount();
  toast(failed && !added ? t('photoError') : t('photosAdded', { n: added }));
  $('#photo-input').value = '';
  if (Modal.kind === 'settings') openSettings();
}

// ---------- main loop ----------

function frame(now) {
  requestAnimationFrame(frame);
  if (App.screen !== 'game' || !Play.g || !View.L) return;
  fxUpdate(now);
  if (Play.hint && now - Play.hint.t0 >= 4000) {
    Play.hint = null;
    View.dirty = true;
  }
  const d = Play.display;
  const moving = fxActive() || Play.drag || Play.selected >= 0 || Play.hint ||
    d.drops.some(Boolean) || d.deals.some(Boolean);
  if (moving || View.dirty) {
    renderFrame(Play, now);
    View.dirty = false;
  }
}
