// Saves (localStorage) and photos (IndexedDB). Both stay on the phone.

const SAVE_KEY = 'hexa-bloom-save-v1';

function defaultSave() {
  return {
    v: 1,
    level: 1,
    attempts: {},
    settings: { sound: true, haptics: true, theme: null, lang: 'auto' },
    tutorialDone: false,
    greeted: false,
    giftsOpened: 0,
    newFlower: false,
    // playMs counts only time on the board with the screen on and a touch in the last 2 minutes
    stats: { wins: 0, tiles: 0, playMs: 0, moves: 0, presents: 0, ice: 0, bestCombo: 0, days: 0, lastDay: '' },
    game: null,
  };
}

function loadSave() {
  const base = defaultSave();
  let data = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) data = JSON.parse(raw);
  } catch (e) {
    data = null;
  }
  if (!data || typeof data !== 'object') return base;
  const merged = Object.assign(base, data);
  merged.settings = Object.assign(defaultSave().settings, data.settings || {});
  merged.stats = Object.assign(defaultSave().stats, data.stats || {});
  merged.attempts = data.attempts || {};
  return merged;
}

function writeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch (e) {
    return false;
  }
}

function askPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    // not supported
  }
}

const Photos = (() => {
  const DB_NAME = 'hexa-bloom';
  const STORE = 'photos';
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB not available'));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  function run(mode, work) {
    return open().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      work(store, (r) => { result = r; });
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  }

  function list() {
    return run('readonly', (store, set) => {
      const req = store.getAll();
      req.onsuccess = () => set((req.result || []).sort((a, b) => a.id - b.id));
    }).catch(() => []);
  }

  function add(blob) {
    return run('readwrite', (store) => { store.add({ blob, added: Date.now() }); });
  }

  function clear() {
    return run('readwrite', (store) => { store.clear(); });
  }

  // Shrinks a picked photo to at most 1400 px on its long side (about 200-400 KB).
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', 0.85);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read this photo'));
      };
      img.src = url;
    });
  }

  return { list, add, clear, shrink };
})();
