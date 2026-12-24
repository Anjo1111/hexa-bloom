// Start-up: load the save, wire buttons and touch, register the offline service worker.

function bindUi() {
  const tap = (sel, fn) => $(sel).addEventListener('click', (e) => {
    Sound.unlock();
    Sound.tap();
    fn(e);
  });
  tap('#btn-play', continueGame);
  tap('#btn-home', showHome);
  tap('#btn-undo', doUndo);
  tap('#btn-hint', doHint);
  tap('#btn-settings', openSettings);
  tap('#btn-gifts', openAlbum);
  tap('#btn-levels', openLevels);
  tap('#btn-stats', openStats);
  document.addEventListener('pointerdown', noteInput, true);
  document.addEventListener('pointerup', onFingerUp, true);
  document.addEventListener('pointercancel', forgetFinger, true);
  $('#photo-input').addEventListener('change', (e) => handlePhotos(e.target.files));

  const c = View.canvas;
  c.addEventListener('pointerdown', onPointerDown);
  c.addEventListener('pointermove', onPointerMove);
  c.addEventListener('pointerup', onPointerUp);
  c.addEventListener('pointercancel', onPointerCancel);
  // No pinch zoom or double-tap zoom inside the app.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => {
    if (!e.target.closest || !e.target.closest('.sheet')) e.preventDefault();
  }, { passive: false });
}

function onResize() {
  readSafeArea();
  resizeCanvas();
  setAmbient(Ambient.kind);
  if (App.screen === 'game' && Play.g) layoutGame();
}

function registerServiceWorker() {
  const build = window.HB_BUILD || {};
  if (build.artifact || !('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  let framed = false;
  try { framed = window.self !== window.top; } catch (e) { framed = true; }
  if (framed) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (Modal.kind === 'settings') openSettings(); // now it says "ready offline"
    // A new version took over. Reload on the home screen; mid-level, wait until she goes home.
    if (!hadController) return;
    if (App.screen === 'home' && (!Modal.isOpen() || Modal.kind === 'greeting')) reloadPage();
    else App.reloadPending = true;
  });
}

function boot() {
  App.save = loadSave();
  const s = App.save.settings;
  setLanguage(s.lang);
  Sound.setEnabled(s.sound);
  Haptics.setEnabled(s.haptics);
  initView($('#board'));
  initAmbient($('#ambient'));
  initModal();
  setIcons();
  bindUi();
  readSafeArea();
  resizeCanvas();
  applyTheme();
  refreshTexts();
  showHome();
  refreshPhotoCount().then(() => renderHome());
  requestAnimationFrame(frame);
  setInterval(tickPlayClock, 1000);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveNow();
    else greetIfNew();
  });
  askPersistentStorage();
  registerServiceWorker();
  App.greetingRead = readBeforeReload();
  if (!App.greetingRead) greetIfNew();

  // Hooks for the automated tests (tests/*.py) and for the balance report.
  window.HB = {
    App, Play, View, FX,
    newGame, applyMove, resolveBoard, bestMove, simulateLevel, balanceReport, levelParams,
    place: (slot, cell) => place(slot, cell, 'tap'),
    idle: () => !Play.busy && !fxBusy() && !!Play.display && !Play.display.drops.some(Boolean) && !Play.display.deals.some(Boolean),
    giftForLevel,
    render: (now) => renderFrame(Play, now),
    setStyle: (style) => { View.styleOverride = style; View.sprites.clear(); View.dirty = true; },
    makeDisplay,
    startLevel,
    showHome,
    starTargets,
    snapTarget,
    dragAim,
    isFree,
    boardIsFull,
    levelDone,
    starsFor,
    updateHud,
    openLevels,
    openStats,
    playLevel,
    restartLevel,
    fastForward,
    showBanner,
    tickPlayClock,
    PlayClock,
    Modal,
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
