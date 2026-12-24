// Saves (localStorage) and photos (IndexedDB). Both stay on the phone.

const SAVE_KEY = 'hexa-bloom-save-v1';

function defaultSave() {
  return {
    v: 1,
    level: 1,
    attempts: {},
    settings: { sound: true, haptics: true, theme: null, lang: 'auto' },
    tutorialDone: false,
    greeted: false, // true from the first stack on: until then the greeting card comes at every start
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
  merged.level = Math.max(1, Math.floor(Number(data.level)) || 1);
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
  let worked = false; // the storage has answered since the app started
  let lost = false; // it worked before and does not come back

  function open() {
    if (dbPromise) return dbPromise;
    const mine = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB not available'));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      req.onsuccess = () => {
        req.result.onclose = () => forget(mine);
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
    dbPromise = mine;
    mine.catch(() => forget(mine));
    return mine;
  }

  function forget(connection) {
    if (dbPromise === connection) dbPromise = null;
  }

  // An iPhone can cut the storage connection of an app that was in the background for hours
  // (https://bugs.webkit.org/show_bug.cgi?id=277615): connect again and repeat the step once.
  function run(mode, work, ms) {
    return within(ms, attempt(mode, work).catch(() => {
      dbPromise = null;
      return attempt(mode, work);
    }));
  }

  // No answer within `ms` counts as an error, so a present never waits for its photo for ever.
  function within(ms, promise) {
    return Promise.race([promise, new Promise((ok, no) => { setTimeout(() => no(new Error('no answer')), ms); })]);
  }

  function attempt(mode, work) {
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
    }, 3000).then((photos) => {
      worked = true;
      lost = false;
      return photos;
    }).catch(() => {
      dbPromise = null;
      lost = worked;
      return [];
    });
  }

  function add(blob) {
    return run('readwrite', (store) => { store.add({ blob, added: Date.now() }); }, 10000);
  }

  function clear() {
    return run('readwrite', (store) => { store.clear(); }, 10000);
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

  return { list, add, clear, shrink, get lost() { return lost; } };
})();
