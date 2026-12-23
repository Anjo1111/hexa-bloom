// ===== Personal content for the gift: Anjo edits this file, then runs build.py =====
//
// greeting*   shown once, the first time she opens the app (and later in the gift album)
// messages    one per gift; gift 1 opens after level `everyLevels`, gift 2 after twice that, ...
//             {level} is replaced by the level she just finished.
// Photos are NOT stored here (the website is public). Add them on her iPhone under
// Settings -> Add photos; they stay on that phone and are shown in the gifts in order.
//
// DRAFT TEXTS: replace them with your own words before you give the app away.

const GIFT = {
  enabled: true,
  greetingTitle: 'Frohe Weihnachten, Mama!',
  greetingText: 'Dieses kleine Spiel habe ich nur für dich gebaut. Es läuft ohne Internet, ohne Werbung und ohne Zeitdruck. Alle paar Level wartet ein kleines Geschenk auf dich.',
  signature: 'Dein Anjo',
  everyLevels: 3,
  messages: [
    'Danke für alles, was du für mich tust. Ich hab dich lieb!',
    'Schon {level} Level geschafft. Du bist richtig gut darin!',
    'Kleiner Tipp von mir: erst schauen, dann stapeln. 😉',
    'Egal wo ich gerade bin, ich denke an dich.',
    'Zeit für eine Pause? Ein Tee und noch ein Level. ☕',
    'Frohe Weihnachten und ein wunderbares neues Jahr!',
  ],
};

// Gift number k (1, 2, ...) unlocks after level k * everyLevels.
function giftForLevel(level, photoCount) {
  if (!GIFT.enabled || level % GIFT.everyLevels !== 0) return 0;
  const k = level / GIFT.everyLevels;
  return k <= Math.max(GIFT.messages.length, photoCount) ? k : 0;
}

// How many presents exist, how many are earned by the finished levels, and which one waits
// to be unwrapped. Presents open in order, so one skipped on the win sheet stays waiting
// (win sheet, gift album, badge on the home screen) and later messages or photos count too.
function giftTotal(photoCount) {
  return GIFT.enabled ? Math.max(GIFT.messages.length, photoCount) : 0;
}

function giftsEarned(save, photoCount) {
  return Math.min(giftTotal(photoCount), Math.floor((save.level - 1) / GIFT.everyLevels));
}

function giftsWaiting(save, photoCount) {
  return Math.max(0, giftsEarned(save, photoCount) - save.giftsOpened);
}

function giftMessage(k, level) {
  const msg = GIFT.messages[k - 1];
  return msg ? msg.replace('{level}', String(level)) : '';
}
