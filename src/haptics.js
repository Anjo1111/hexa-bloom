// Haptic taps. In a future App Store build (Capacitor) the native Haptics plugin is used.
// Android browsers have navigator.vibrate. iPhone Safari has no vibration API; since
// iOS 18 toggling a hidden switch control gives a light tap, which is used here.

const Haptics = (() => {
  let enabled = true;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function iosTap() {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    document.head.removeChild(label);
  }

  function fire(strength) {
    if (!enabled) return;
    try {
      const cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Haptics;
      if (cap) {
        cap.impact({ style: strength === 2 ? 'HEAVY' : strength === 1 ? 'MEDIUM' : 'LIGHT' });
      } else if (navigator.vibrate) {
        navigator.vibrate(strength === 2 ? 28 : strength === 1 ? 16 : 8);
      } else if (isIOS) {
        iosTap();
      }
    } catch (e) {
      // Haptics are a bonus; never let them break the game.
    }
  }

  return {
    setEnabled(v) { enabled = !!v; },
    light() { fire(0); },
    medium() { fire(1); },
    heavy() { fire(2); },
  };
})();
