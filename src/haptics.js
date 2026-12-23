// Haptic taps. In a future App Store build (Capacitor) the native Haptics plugin is used.
// Android browsers have navigator.vibrate. iPhone Safari has no vibration API, and since
// iOS 26.5 the old trick (a script toggling a hidden switch control) does nothing either, so
// on an iPhone web app there are no haptics and Settings does not offer them.

const Haptics = (() => {
  let enabled = true;
  const native = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;

  function fire(strength) {
    if (!enabled) return;
    try {
      const cap = native();
      if (cap) cap.impact({ style: strength === 2 ? 'HEAVY' : strength === 1 ? 'MEDIUM' : 'LIGHT' });
      else if (navigator.vibrate) navigator.vibrate(strength === 2 ? 28 : strength === 1 ? 16 : 8);
    } catch (e) {
      // Haptics are a bonus; never let them break the game.
    }
  }

  return {
    get supported() { return !!(native() || navigator.vibrate); },
    setEnabled(v) { enabled = !!v; },
    light() { fire(0); },
    medium() { fire(1); },
    heavy() { fire(2); },
  };
})();
