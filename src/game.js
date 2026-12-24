// Game flow: screens, placing stacks, undo, hint, win and full board, tutorial,
// settings, gifts. Touch input for the board lives here too.

const App = {
  save: null,
  screen: 'home',
  theme: null,
  photoCount: 0,
  reloadPending: false,
  greetingRead: false, // the greeting card was closed since the page was loaded
};

const Play = {
  g: null,
  display: null,
  selected: -1,
  drag: null,
  hint: null,
  hintPosition: '',
  history: [],
  busy: false,
  state: 'idle',
  tut: null,
};

// ---------- state helpers ----------

function makeDisplay(g) {
  return {
    stacks: cloneStacks(g.stacks),
    blocks: cloneBlocks(g.blocks),
    tray: g.tray.map((s) => (s ? s.slice() : null)),
    drops: g.stacks.map(() => null),
    deals: [null, null, null],
    incoming: g.stacks.map(() => 0),
    cleared: g.cleared,
    clearedBy: g.clearedBy.slice(),
  };
}

// Everything an undo puts back (the undo and hint counters are not part of it).
function snapshot() {
  const g = Play.g;
  return {
    stacks: cloneStacks(g.stacks),
    blocks: cloneBlocks(g.blocks),
    tray: g.tray.map((s) => (s ? s.slice() : null)),
    cleared: g.cleared,
    clearedBy: g.clearedBy.slice(),
    moves: g.moves,
    rng: g.rng.state,
  };
}

function serializeGame() {
  const g = Play.g;
  return {
    v: 2,
    level: g.level,
    attempt: g.attempt,
    stacks: g.stacks,
    blocks: g.blocks,
    tray: g.tray,
    cleared: g.cleared,
    clearedBy: g.clearedBy,
    goals: g.goals,
    moves: g.moves,
    undos: g.undos,
    hints: g.hints,
    targets: g.targets || null,
    rng: g.rng.state,
    history: Play.history.slice(-20),
  };
}

function restoreGame(data) {
  try {
    const p = levelParams(data.level);
    const board = buildBoard(p.shape);
    if (!Array.isArray(data.stacks) || data.stacks.length !== board.cells.length) return null;
    if (!Array.isArray(data.tray) || data.tray.length !== 3 || !data.tray.some(Boolean)) return null;
    if (p.goals && !Array.isArray(data.goals)) return null;
    if (data.v !== 2) return null; // a v1 game in progress starts its level fresh
    const rng = makeRng(0);
    rng.state = data.rng;
    return {
      level: data.level,
      attempt: data.attempt || 0,
      params: p,
      board,
      stacks: data.stacks.map((s) => s.slice()),
      blocks: Array.isArray(data.blocks) ? cloneBlocks(data.blocks) : board.cells.map(() => null),
      tray: data.tray.map((s) => (s ? s.slice() : null)),
      cleared: data.cleared || 0,
      clearedBy: Array.isArray(data.clearedBy) ? data.clearedBy.slice() : [0, 0, 0, 0, 0, 0, 0],
      goals: data.goals || null,
      moves: data.moves || 0,
      undos: data.undos === undefined ? UNDOS_PER_LEVEL : data.undos,
      hints: data.hints === undefined ? HINTS_PER_LEVEL : data.hints,
      targets: data.targets || null,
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
  return loadPhotos().then((list) => {
    App.photoCount = list.length;
    return list.length;
  });
}

// The photos for the presents. When the storage was cut and does not come back, only loading the
// page again helps: that happens the next time she is on the home screen. No present gets lost.
function loadPhotos() {
  return Photos.list().then((list) => {
    if (Photos.lost) App.reloadPending = true;
    return list;
  });
}

function closeSheet() {
  Modal.close();
  if (App.reloadPending && App.screen === 'home') showHome();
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
  $('#btn-home').setAttribute('aria-label', t('menu'));
  $('#btn-undo').setAttribute('aria-label', t('undo'));
  $('#btn-hint').setAttribute('aria-label', t('hint'));
  $('#rotate-text').textContent = t('rotate');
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
  const stars = totalStars(s);
  const dock = (id, icon, label, badge) => {
    const b = $(id);
    b.innerHTML = `<span class="dock-ico glass">${icon}${badge ? `<b class="dock-badge">${badge}</b>` : ''}</span><small>${esc(label)}</small>`;
    b.setAttribute('aria-label', label);
  };
  dock('#btn-gifts', ICONS.gift, t('gifts'), giftsWaiting(s, App.photoCount) || '');
  dock('#btn-levels', ICONS.levels, t('levels'), stars ? '★ ' + stars : '');
  dock('#btn-stats', ICONS.stats, t('stats'), '');
  dock('#btn-settings', ICONS.settings, t('settings'), '');
  $('#btn-gifts').hidden = !GIFT.enabled;
}

function showHome() {
  if (App.reloadPending) {
    saveNow();
    reloadPage();
    return;
  }
  App.screen = 'home';
  letScreenSleep();
  fxClear();
  FX.confetti.length = 0;
  Play.busy = false;
  Play.drag = null;
  Play.selected = -1;
  hideTouchDot();
  coach('');
  showBanner('');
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
  FX.confetti.length = 0; // the last level's confetti does not fall onto the new board
  showBanner(''); // nor does the last level's start card stay up
  coach('');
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
  const attempt = s.attempts[level] || 0;
  Play.g = newGame(level, attempt);
  Play.g.targets = starTargets(level, attempt);
  Play.history = [];
  Play.state = 'play';
  Play.tut = level === 1 && !s.tutorialDone ? { merged: false, cleared: false } : null;
  s.game = serializeGame();
  writeSave(s);
  enterGame();
  noteInput();
  if (Play.tut) setTimeout(startTutorial, 700);
  else introduceLevel(Play.g);
}

// The first level with a new rule explains it once; every level shows its goal.
function introduceLevel(g) {
  if (App.screen !== 'game' || Play.g !== g) return;
  const s = App.save;
  s.seen = s.seen || {};
  const fresh = ['ice', 'goals', 'gifts'].find((k) => g.level >= TWIST_LEVEL[k] && !s.seen[k] &&
    (k === 'goals' ? !!g.goals : g.blocks.some((b) => b && b.kind === (k === 'ice' ? 'ice' : 'gift'))));
  if (fresh) {
    s.seen[fresh] = true;
    writeSave(s);
    Modal.open(twistSheet(fresh, g, App.theme), { ok: () => { Modal.close(); showGoalBanner(g); } }, { kind: 'twist' });
    return;
  }
  setTimeout(() => showGoalBanner(g), 450);
}

function showGoalBanner(g) {
  if (App.screen !== 'game' || Play.g !== g) return;
  showBanner(goalBannerHtml(g, App.theme), 2800);
}

// Goes on with the saved game, whatever level it is. False when there is none to restore.
function resumeSaved() {
  const s = App.save;
  if (!s.game) return false;
  const g = restoreGame(s.game);
  if (!g) return false;
  if (!g.targets) g.targets = starTargets(g.level, g.attempt);
  Play.g = g;
  Play.history = Array.isArray(s.game.history) ? s.game.history : [];
  Play.state = 'play';
  Play.tut = g.level === 1 && !s.tutorialDone ? { merged: false, cleared: false } : null;
  enterGame();
  noteInput();
  if (Play.tut && !Play.history.length) setTimeout(startTutorial, 700);
  return true;
}

function continueGame() {
  playLevel(App.save.level, () => Modal.close());
}

// The level that "restart" means: the one on the board or, from home, the one she has started.
function levelInPlay() {
  const s = App.save;
  if (App.screen === 'game' && Play.g) return Play.g.level;
  return s.game ? s.game.level : s.level;
}

// Starts the level again with a new deal.
function restartLevel() {
  const s = App.save;
  const level = levelInPlay();
  s.attempts[level] = (s.attempts[level] || 0) + 1;
  s.game = null;
  startLevel(level);
}

// ---------- stats ----------

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function countMove(res) {
  const st = App.save.stats;
  st.moves++;
  st.tiles += res.cleared;
  const clears = res.events.filter((e) => e.type === 'clear').length;
  st.bestCombo = Math.max(st.bestCombo, clears);
  for (const e of res.events) {
    if (e.type !== 'open') continue;
    if (e.kind === 'gift') st.presents++;
    else st.ice++;
  }
  const day = today();
  if (st.lastDay !== day) {
    st.lastDay = day;
    st.days++;
  }
}

// Play time: counted each second while a level is on screen, the app is visible and
// there was a touch in the last 2 minutes (a phone put down with the game open does not count).
const PlayClock = { last: 0, lastInput: 0, unsaved: 0 };

function noteInput() {
  PlayClock.lastInput = Date.now();
  keepScreenOn();
}

// Keeps the screen on while she thinks about a move: from a touch in a level until two minutes
// after the last one. iPhones allow this in home-screen apps since iOS 18.4, and only in answer to
// a touch (https://bugs.webkit.org/show_bug.cgi?id=255363). Where it is not allowed, nothing happens.
const Awake = { lock: null, asking: false };

function keepScreenOn() {
  if (!navigator.wakeLock || Awake.lock || Awake.asking || App.screen !== 'game') return;
  Awake.asking = true;
  Promise.resolve().then(() => navigator.wakeLock.request('screen')).then((lock) => {
    Awake.lock = lock;
    lock.addEventListener('release', () => { if (Awake.lock === lock) Awake.lock = null; });
    if (App.screen !== 'game') letScreenSleep();
  }).catch(() => {}).then(() => { Awake.asking = false; });
}

function letScreenSleep() {
  const lock = Awake.lock;
  Awake.lock = null;
  if (lock) lock.release().catch(() => {});
}

function tickPlayClock() {
  const now = Date.now();
  const dt = PlayClock.last ? now - PlayClock.last : 0;
  PlayClock.last = now;
  if (!App.save || App.screen !== 'game' || document.hidden) return;
  if (now - PlayClock.lastInput > 120000) {
    letScreenSleep();
    return;
  }
  const add = Math.max(0, Math.min(dt, 2000));
  App.save.stats.playMs += add;
  PlayClock.unsaved += add;
  if (PlayClock.unsaved >= 15000) {
    PlayClock.unsaved = 0;
    writeSave(App.save);
  }
}

function openStats() {
  Modal.open(statsSheet(App.save), { close: () => Modal.close() }, { dismissable: true, kind: 'stats', cls: 'foot-sheet' });
}

// ---------- level overview ----------

function openLevels() {
  const s = App.save;
  Modal.open(levelsSheet(s, App.theme, App.photoCount), {
    close: () => Modal.close(),
    level: (b) => {
      const n = Number(b.dataset.level);
      if (n > s.level) {
        toast(t('lockedLevel', { n: s.level }));
        return;
      }
      playLevel(n);
    },
  }, { dismissable: true, kind: 'levels', cls: 'foot-sheet' });
  // Centre the level to play next. Only the sheet scrolls (scrollIntoView would also move the page).
  requestAnimationFrame(() => {
    const sheet = $('#sheet');
    const cur = sheet.querySelector('.lvl.current');
    if (!cur) return;
    const sr = sheet.getBoundingClientRect();
    const cr = cur.getBoundingClientRect();
    sheet.scrollTop += cr.top + cr.height / 2 - (sr.top + sr.height / 2);
  });
}

// Plays level n: a started game of that level goes on; a started game of another level is
// only given up after asking, when it already has a few moves. `back` follows a "no".
function playLevel(n, back) {
  const s = App.save;
  if (s.game && s.game.level === n && resumeSaved()) {
    Modal.close();
    return;
  }
  const go = () => {
    Modal.close();
    s.game = null;
    startLevel(n);
  };
  if (s.game && s.game.level !== n && (s.game.moves || 0) >= 3) {
    confirmThen(t('discardQ', { n: s.game.level, m: n }), go, back || openLevels);
    return;
  }
  go();
}

function updateHud() {
  const g = Play.g;
  if (!g) return;
  const disp = Play.display;
  const cleared = disp ? disp.cleared : g.cleared;
  const clearedBy = disp ? disp.clearedBy : g.clearedBy;
  $('#hud-level').textContent = t('level') + ' ' + g.level;
  $('#progress-fill').style.width = (100 * levelProgress(g, clearedBy, cleared)) + '%';
  $('#progress-text').innerHTML = goalChipsHtml(g, clearedBy, cleared, App.theme);
  $('#undo-count').textContent = g.undos;
  $('#hint-count').textContent = g.hints;
  // dimmed, not disabled: a tap on an empty button says why nothing happens
  $('#btn-undo').classList.toggle('empty', !Play.history.length || g.undos <= 0);
  $('#btn-hint').classList.toggle('empty', g.hints <= 0);
  const stars = starsFor(g.moves, g.targets);
  $('#hud-stars').innerHTML = [1, 2, 3].map((i) => `<i class="${i <= stars ? 'on' : ''}">${ICONS.star}</i>`).join('');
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
  if (Play.busy) fastForward();
  if (Play.busy || Play.state !== 'play' || !g.tray[slot] || !g.stacks[cell] || !isFree(g.stacks, g.blocks, cell)) return false;
  Play.history.push(snapshot());
  if (Play.history.length > 50) Play.history.shift();
  Play.selected = -1;
  Play.hint = null;
  hideTouchDot();

  const L = View.L;
  const c = L.cells[cell];
  const start = from === 'tap' ? { x: L.slots[slot].x, y: L.slots[slot].y } : from;
  const res = applyMove(g, slot, cell);
  Play.lastCell = cell; // read by the tests
  const disp = Play.display;
  disp.tray[slot] = null;
  disp.deals[slot] = null;
  disp.stacks[cell] = res.stack.slice();
  const dur = from === 'tap' ? 300 : 130;
  disp.drops[cell] = { t0: performance.now(), dur, dx: start.x - c.x, dy: start.y - c.y, arc: from === 'tap' ? 46 : 0, bounce: true };
  Sound.drop();
  Haptics.light();
  Play.busy = true;
  App.save.greeted = true;
  countMove(res);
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
    playEvents(Play, res.events, { onClear: onClearShown, onOpen: onOpenShown }, () => finishMove(res));
  });
  View.dirty = true;
  return true;
}

function onClearShown(e) {
  Play.display.cleared += e.count;
  Play.display.clearedBy[e.color] += e.count;
  updateHud();
  if (Play.tut && !Play.tut.cleared) {
    Play.tut.cleared = true;
    coach(t('tut3'), 2600);
    setTimeout(() => { if (Play.tut && App.screen === 'game') coach(t('tut4', { n: Play.g.params.goal }), 3800); }, 2800);
  }
}

function onOpenShown(e) {
  if (e.kind === 'gift') updateHud();
}

function finishMove(res) {
  const g = Play.g;
  const disp = Play.display;
  disp.stacks = cloneStacks(g.stacks);
  disp.blocks = cloneBlocks(g.blocks);
  disp.incoming = g.stacks.map(() => 0);
  disp.cleared = g.cleared;
  disp.clearedBy = g.clearedBy.slice();
  if (res.dealt) dealIn(false);
  Play.busy = false;
  updateHud();
  View.dirty = true;
  checkEnd();
}

function checkEnd() {
  if (Play.state !== 'play' || Play.busy || App.screen !== 'game') return;
  if (levelDone(Play.g)) onWin();
  else if (boardIsFull(Play.g.stacks, Play.g.blocks)) onFull();
}

function onWin() {
  const s = App.save;
  const level = Play.g.level;
  const stars = starsFor(Play.g.moves, Play.g.targets);
  Play.state = 'won';
  dropDrag();
  s.stars = s.stars || {};
  s.stars[level] = Math.max(s.stars[level] || 0, stars);
  s.stats.wins++;
  const progressed = level + 1 > s.level;
  s.level = Math.max(s.level, level + 1);
  s.game = null;
  if (progressed) s.newFlower = true;
  delete s.attempts[level];
  if (level === 1) s.tutorialDone = true;
  Play.tut = null;
  const giftDue = giftsWaiting(s, App.photoCount) ? s.giftsOpened + 1 : 0;
  writeSave(s);
  Sound.win();
  Haptics.heavy();
  launchConfetti(performance.now());
  coach('');
  setTimeout(() => {
    if (App.screen !== 'game') return;
    Modal.open(winSheet(level, giftDue, App.theme, stars, Play.g.moves, progressed), {
      next: () => { Modal.close(); startLevel(level + 1); },
      home: () => { Modal.close(); showHome(); },
      gift: () => openGift(giftDue, level, true),
    }, { kind: 'win' });
    for (let i = 0; i < stars; i++) setTimeout(() => Sound.star(i), 350 + i * 260);
  }, 900);
}

function onFull() {
  Play.state = 'full';
  dropDrag();
  saveNow();
  Sound.full();
  Haptics.medium();
  setTimeout(() => {
    if (App.screen !== 'game' || Play.state !== 'full') return;
    Modal.open(fullSheet(Play.history.length > 0 && Play.g.undos > 0, Play.g.undos), {
      undo: () => { Modal.close(); doUndo(); },
      retry: () => { Modal.close(); restartLevel(); },
    }, { kind: 'full' });
  }, 600);
}

function doUndo() {
  if (Play.busy) fastForward();
  if (Play.busy || !Play.g || (Play.state !== 'play' && Play.state !== 'full')) return;
  const g = Play.g;
  if (g.undos <= 0) {
    toast(t('noUndosLeft'));
    return;
  }
  const snap = Play.history.pop();
  if (!snap) {
    toast(t('noUndo'));
    return;
  }
  g.undos--;
  g.stacks = snap.stacks.map((s) => s.slice());
  g.blocks = cloneBlocks(snap.blocks);
  g.tray = snap.tray.map((s) => (s ? s.slice() : null));
  g.cleared = snap.cleared;
  g.clearedBy = snap.clearedBy.slice();
  g.moves = snap.moves;
  g.rng.state = snap.rng;
  Play.state = 'play';
  Play.selected = -1;
  Play.hint = null;
  hideTouchDot(); // it would go on pointing at the move from before
  Play.display = makeDisplay(g);
  Sound.undo();
  Haptics.light();
  saveNow();
  updateHud();
  View.dirty = true;
}

function doHint() {
  if (Play.busy) fastForward();
  if (Play.busy || Play.state !== 'play') return;
  const m = bestMove(Play.g);
  if (!m) return;
  // the same position shows the same hint again for free
  const position = [Play.g.level, Play.g.attempt, Play.g.moves, Play.g.undos, Play.g.rng.state].join('|');
  if (Play.hintPosition !== position) {
    if (Play.g.hints <= 0) {
      toast(t('noHintsLeft'));
      return;
    }
    Play.hintPosition = position;
    Play.g.hints--;
    updateHud();
    saveNow();
  }
  Play.selected = -1;
  Play.hint = { slot: m.slot, cell: m.cell, t0: performance.now() };
  showTouchDot(m.slot, m.cell, 5700);
  View.dirty = true;
}

function startTutorial() {
  if (!Play.tut || App.screen !== 'game' || Play.history.length) return;
  coach(t('tut1'));
  const m = bestMove(Play.g);
  if (m) showTouchDot(m.slot, m.cell);
}

// ---------- touch input ----------

const HINT_MS = 30000; // a hint stays lit until a stack is placed, at most this long

// Fingers on the screen. A second finger (a resting thumb or palm) never takes over a drag.
const Fingers = new Set();

function forgetFinger(e) {
  Fingers.delete(e.pointerId);
}

// For a finger, browsers count lifting it as the user's action, not touching the glass: what needs
// one (sound after an interruption, keeping the screen on) is asked for here once more.
function onFingerUp(e) {
  forgetFinger(e);
  Sound.unlock();
  keepScreenOn();
}

// Finishes running animations at once: when a stack is placed, or for undo and hint.
function fastForward() {
  if (!Play.busy) return;
  fxFlush();
  const disp = Play.display;
  disp.drops = disp.drops.map(() => null);
  View.dirty = true;
}

function onPointerDown(e) {
  Sound.unlock();
  if (e.isPrimary) Fingers.clear(); // a new touch: earlier fingers are gone, even if their end got lost
  Fingers.add(e.pointerId);
  if (App.screen !== 'game' || Play.state !== 'play' || Modal.isOpen()) return;
  if (Play.drag && Fingers.has(Play.drag.id)) return;
  const x = e.clientX;
  const y = e.clientY;
  if (Play.hint) hideTouchDot(); // the marked field stays lit until the stack is placed
  showBanner('');
  const slot = hitSlot(x, y);
  // new stacks that are not on screen yet: finish the last move first
  if (Play.busy && slot >= 0 && Play.g.tray[slot] && !Play.display.tray[slot]) fastForward();
  if (Play.state !== 'play') return;
  if (slot >= 0 && Play.display.tray[slot]) {
    Play.display.deals[slot] = null; // grabbing a stack that is still sliding in is fine
    Play.drag = { slot, x, y, x0: x, y0: y, moved: false, target: -1, id: e.pointerId, touch: e.pointerType === 'touch' };
    try { View.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    View.dirty = true;
    return;
  }
  if (Play.selected >= 0) {
    const cell = nearestFreeCell(Play.g, x, y, View.L.s * 1.2);
    if (cell >= 0) {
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
    // lift off from the tray: the stack glides from its slot to the finger
    const p = View.L.slots[d.slot];
    d.vx = p.x;
    d.vy = p.y;
    Play.selected = -1;
    if (Play.tut) hideTouchDot();
    Sound.pick();
  }
  if (d.moved) {
    const target = snapTarget(Play.g, d);
    if (target !== d.target && target >= 0) {
      Sound.snap();
      Haptics.light();
    }
    d.target = target;
  }
  View.dirty = true;
}

function onPointerUp(e) {
  const d = Play.drag;
  if (!d || e.pointerId !== d.id) return;
  Play.drag = null;
  if (d.moved) {
    const from = d.vx === undefined ? dragBase(d) : { x: d.vx, y: d.vy };
    if (d.target < 0 || !place(d.slot, d.target, from)) {
      glideBack(d, from);
      Sound.tap();
    }
  } else {
    Play.selected = Play.selected === d.slot ? -1 : d.slot;
    Sound.pick();
    Haptics.light();
  }
  View.dirty = true;
}

function glideBack(d, from) {
  const p = View.L.slots[d.slot];
  Play.display.deals[d.slot] = { t0: performance.now(), dur: 260, dx: from.x - p.x, dy: from.y - p.y, back: true };
  View.dirty = true;
}

// The stack in hand goes back to the tray (interrupted touch, or the level just ended).
function dropDrag() {
  const d = Play.drag;
  if (!d) return;
  Play.drag = null;
  if (d.moved) glideBack(d, d.vx === undefined ? dragBase(d) : { x: d.vx, y: d.vy });
  View.dirty = true;
}

function onPointerCancel(e) {
  if (Play.drag && e.pointerId === Play.drag.id) dropDrag();
}

// ---------- sheets ----------

// The greeting card comes at every start, and whenever the app comes back to the front, until she
// has placed her first stack (see place). So it is not used up while someone else sets up the
// phone and adds the photos. `after` is given when the card is opened from the album.
function showGreeting(after) {
  const ok = after || (() => {
    App.greetingRead = true;
    Modal.close();
  });
  Modal.open(greetingSheet(), { ok }, { cls: 'greeting-card foot-sheet', kind: after ? 'card' : 'greeting' });
}

function greetIfNew() {
  if (GIFT.enabled && !App.save.greeted && App.screen === 'home' && !Modal.isOpen()) showGreeting();
}

// Loads the page again (new version, or lost photo storage). A greeting she has just read does not
// come a second time after it.
function reloadPage() {
  try {
    if (App.greetingRead) sessionStorage.setItem('hb-greeting-read', '1');
  } catch (e) {
    // then she sees it twice
  }
  location.reload();
}

function readBeforeReload() {
  try {
    const read = !!sessionStorage.getItem('hb-greeting-read');
    sessionStorage.removeItem('hb-greeting-read');
    return read;
  } catch (e) {
    return false;
  }
}

function openGift(k, level, fromWin) {
  loadPhotos().then((photos) => {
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
            ? `<button class="btn primary" data-action="next">${esc(t('next'))}</button><button class="btn secondary" data-action="home">${esc(t('menu'))}</button>`
            : `<button class="btn primary" data-action="close">${esc(t('close'))}</button>`;
          $('#sheet').classList.add('foot-sheet');
          $('#sheet').innerHTML = giftOpenHtml(msg, url, buttons);
          fitGiftPhoto();
          renderHome();
        }, 750);
      },
      next: () => { Modal.close(); startLevel(level + 1); },
      home: () => { Modal.close(); showHome(); },
      close: closeSheet,
    }, { kind: 'gift' });
  });
}

function openAlbum() {
  loadPhotos().then((photos) => {
    const opened = App.save.giftsOpened;
    const waiting = giftsWaiting(App.save, photos.length);
    const urls = photos.map((p, i) => (i < opened ? Modal.url(p.blob) : ''));
    const show = () => Modal.open(albumSheet(opened, waiting, urls), {
      close: closeSheet,
      unwrap: () => openGift(opened + 1, App.save.level - 1, false),
      greeting: () => showGreeting(show),
      show: (b) => {
        const k = Number(b.dataset.k);
        Modal.open(giftOpenHtml(giftMessage(k, k * GIFT.everyLevels), urls[k - 1],
          `<button class="btn primary" data-action="back">${esc(t('continue'))}</button>`), { back: show }, { kind: 'gift', cls: 'foot-sheet' });
        fitGiftPhoto();
      },
    }, { dismissable: true, kind: 'album', cls: 'foot-sheet' });
    show();
  });
}

function confirmThen(question, yes, no) {
  Modal.open(confirmSheet(question), { yes, no: no || (() => Modal.close()) }, { kind: 'confirm' });
}

function openSettings() {
  const s = App.save.settings;
  const rerender = () => Modal.open(settingsSheet(App.save, App.photoCount), handlers, { dismissable: true, keepScroll: true, kind: 'settings', cls: 'foot-sheet' });
  let taps = 0;
  const handlers = {
    close: closeSheet,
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
    restart: () => confirmThen(t('restartQ', { n: levelInPlay() }), () => {
      Modal.close();
      restartLevel();
    }, openSettings),
    // five taps on the version line: start all over (for whoever sets up or tests a phone)
    version: () => {
      if (++taps < 5) return;
      confirmThen(t('resetQ'), startAllOver, openSettings);
    },
  };
  rerender();
}

// Level 1, the greeting card and the first present again. Settings and photos stay.
function startAllOver() {
  const settings = App.save.settings;
  App.save = defaultSave();
  App.save.settings = settings;
  Play.g = null;
  Play.history = [];
  Play.state = 'idle';
  writeSave(App.save);
  location.reload();
}

async function handlePhotos(files) {
  const all = Array.from(files || []);
  if (!all.length) return;
  let added = 0;
  for (const [i, f] of all.entries()) {
    toast(t('photosSaving', { n: i + 1, m: all.length }), 60000); // so nobody closes the app too early
    try {
      const blob = await Photos.shrink(f);
      await Photos.add(blob);
      added++;
    } catch (e) {
      // counted below
    }
  }
  await refreshPhotoCount();
  toast(!added ? t('photoError')
    : added < all.length ? t('photosAddedSome', { n: added, m: all.length })
    : added === 1 ? t('photosAddedOne') : t('photosAdded', { n: added }));
  $('#photo-input').value = '';
  if (Modal.kind === 'settings') openSettings();
}

// ---------- main loop ----------

function frame(now) {
  requestAnimationFrame(frame);
  if (App.screen !== 'game' || !Play.g || !View.L) return;
  fxUpdate(now);
  if (Play.hint && !Play.drag && now - Play.hint.t0 >= HINT_MS) {
    Play.hint = null;
    View.dirty = true;
  }
  const d = Play.display;
  const moving = fxActive() || Play.drag || Play.selected >= 0 || Play.hint ||
    d.drops.some(Boolean) || d.deals.some(Boolean);
  if (moving || View.dirty) {
    renderFrame(Play, now);
    // one more frame after the last effect ends, or its last trace ("+10") stays on the board
    View.dirty = !!moving;
  }
}
