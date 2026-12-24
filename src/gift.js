// ===== Personal content for the gift: Anjo edits this file, then runs build.py =====
//
// greeting*   shown at every start until she places her first stack (and later in the gift album)
// messages    one per gift; gift 1 opens after level `everyLevels`, gift 2 after twice that, ...
//             {level} is replaced by the level she just finished.
// Photos are NOT stored here (the website is public). Add them on her iPhone under
// Settings -> Add photos; they stay on that phone and are shown in the gifts in order.
//
// The texts are Anjo's own (2026-12-24).

const GIFT = {
  enabled: true,
  greetingTitle: 'Frohe Weihnachten, Mama!',
  greetingText: 'Dieses Spiel ist eine Eigenkreation nur für dich! Im Gegensatz zu deinen anderen Spielen ohne Internet, Werbung oder Zeitdruck. Alle paar Level gibt es ein „Geschenk“ für dich.',
  signature: 'Dein Anjo :)',
  everyLevels: 3,
  messages: [
    'Frohe Weihnachten und ein paar entspannte Tage dir!',
    'Es geht voran, 6 Level geschafft, jetzt wird es zunehmend schwieriger',
    'Ich wünsche euch eine wunderschöne Reise über Silvester!',
    'Ich bin echt froh, ein paar Wochen über Weihnachten bei euch zuhause zu sein, ich hab euch sehr vermisst und drück euch echt gerne',
    'Du bist echt ein Profi in dem Spiel, viel Spaß noch!',
    'Hab dich lieb, Mama, vielen Dank für alles, was du für mich tust, und deine immer verfügbare Unterstützung!',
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
