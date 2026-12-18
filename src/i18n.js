// Text in English and German. The language follows the phone unless set in Settings.

const STRINGS = {
  en: {
    play: 'Play',
    level: 'Level',
    praise: ['Wonderful!', 'Brilliant!', 'Lovely!', 'Well done!', 'Splendid!'],
    levelDone: 'Level {n} complete',
    flowerPlanted: 'A new flower grows in your garden',
    next: 'Next level',
    home: 'Home',
    full: 'The board is full',
    fullSub: 'Undo a move, or start the level again.',
    undo: 'Undo',
    retry: 'Try again',
    hint: 'Hint',
    tut1: 'Drag a stack onto the board',
    tut2: 'Same colors slide together',
    tut3: 'Ten of one color disappear',
    tut4: 'Clear {n} tiles to finish the level',
    gardenEmpty: 'Finish a level to plant your first flower',
    gardenOne: '1 flower in your garden',
    gardenMany: '{n} flowers in your garden',
    settings: 'Settings',
    sound: 'Sound',
    haptics: 'Vibration',
    look: 'Look',
    language: 'Language',
    auto: 'Phone',
    close: 'Close',
    restart: 'Restart level',
    restartQ: 'Start this level again?',
    yes: 'Yes',
    no: 'No',
    looks: { christmas: 'Christmas', meadow: 'Meadow', dusk: 'Dusk', paper: 'Paper' },
    tilesLeft: '{n} to go',
    openGift: 'Open your present',
    giftTitle: 'A present for you!',
    tapToOpen: 'Tap the present to open it',
    gifts: 'Gifts',
    greetingCard: 'Greeting card',
    giftN: 'Gift {n}',
    noGifts: 'Your first gift opens after level {n}.',
    nextGift: 'Next gift after level {n}',
    letsGo: "Let's play",
    photos: 'Photos for the gifts',
    photosCount: '{n} photos on this phone',
    photosNone: 'No photos yet',
    addPhotos: 'Add photos',
    removePhotos: 'Remove photos',
    removePhotosQ: 'Remove all photos from this phone?',
    photosAdded: '{n} photos added',
    photosNote: 'Photos stay on this phone. Each gift shows the next photo.',
    photoError: 'A photo could not be added',
    treeEmpty: 'Finish a level to hang your first ornament',
    treeOne: '1 ornament on your tree',
    treeMany: '{n} ornaments on your tree',
    ornamentAdded: 'A new ornament for your tree',
    noUndo: 'Nothing to undo',
    continue: 'Continue',
  },
  de: {
    play: 'Spielen',
    level: 'Level',
    praise: ['Wunderbar!', 'Großartig!', 'Herrlich!', 'Gut gemacht!', 'Prima!'],
    levelDone: 'Level {n} geschafft',
    flowerPlanted: 'Eine neue Blume wächst in deinem Garten',
    next: 'Nächstes Level',
    home: 'Start',
    full: 'Das Feld ist voll',
    fullSub: 'Nimm einen Zug zurück oder starte das Level neu.',
    undo: 'Zurück',
    retry: 'Nochmal',
    hint: 'Tipp',
    tut1: 'Ziehe einen Stapel auf das Feld',
    tut2: 'Gleiche Farben wandern zusammen',
    tut3: 'Zehn gleiche Farben verschwinden',
    tut4: 'Räume {n} Plättchen ab, dann ist das Level geschafft',
    gardenEmpty: 'Schaffe ein Level, dann wächst deine erste Blume',
    gardenOne: '1 Blume in deinem Garten',
    gardenMany: '{n} Blumen in deinem Garten',
    settings: 'Einstellungen',
    sound: 'Ton',
    haptics: 'Vibration',
    look: 'Aussehen',
    language: 'Sprache',
    auto: 'Wie Handy',
    close: 'Schließen',
    restart: 'Level neu starten',
    restartQ: 'Dieses Level neu starten?',
    yes: 'Ja',
    no: 'Nein',
    looks: { christmas: 'Weihnachten', meadow: 'Wiese', dusk: 'Abend', paper: 'Papier' },
    tilesLeft: 'noch {n}',
    openGift: 'Geschenk öffnen',
    giftTitle: 'Ein Geschenk für dich!',
    tapToOpen: 'Tippe auf das Geschenk',
    gifts: 'Geschenke',
    greetingCard: 'Grußkarte',
    giftN: 'Geschenk {n}',
    noGifts: 'Dein erstes Geschenk gibt es nach Level {n}.',
    nextGift: 'Nächstes Geschenk nach Level {n}',
    letsGo: 'Los geht\'s',
    photos: 'Fotos für die Geschenke',
    photosCount: '{n} Fotos auf diesem Handy',
    photosNone: 'Noch keine Fotos',
    addPhotos: 'Fotos hinzufügen',
    removePhotos: 'Fotos entfernen',
    removePhotosQ: 'Alle Fotos von diesem Handy entfernen?',
    photosAdded: '{n} Fotos hinzugefügt',
    photosNote: 'Die Fotos bleiben auf diesem Handy. Jedes Geschenk zeigt das nächste Foto.',
    photoError: 'Ein Foto konnte nicht hinzugefügt werden',
    treeEmpty: 'Schaffe ein Level, dann hängt die erste Kugel am Baum',
    treeOne: '1 Kugel am Baum',
    treeMany: '{n} Kugeln am Baum',
    ornamentAdded: 'Eine neue Kugel für deinen Baum',
    noUndo: 'Nichts zum Zurücknehmen',
    continue: 'Weiter',
  },
};

let LANG = 'en';

function setLanguage(pref) {
  let lang = pref;
  if (!lang || lang === 'auto') {
    const list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
    lang = String(list[0] || 'en').toLowerCase().startsWith('de') ? 'de' : 'en';
  }
  LANG = STRINGS[lang] ? lang : 'en';
  document.documentElement.lang = LANG;
}

function t(key, vars) {
  const table = STRINGS[LANG] || STRINGS.en;
  let value = key.split('.').reduce((obj, k) => (obj ? obj[k] : undefined), table);
  if (value === undefined) value = key.split('.').reduce((obj, k) => (obj ? obj[k] : undefined), STRINGS.en);
  if (typeof value === 'string' && vars) {
    value = value.replace(/\{(\w+)\}/g, (m, name) => (vars[name] !== undefined ? vars[name] : m));
  }
  return value;
}
