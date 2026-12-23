// Soft synthesized sounds (no sound files needed). On iPhone, web sounds follow the
// ring/silent switch, and they can only start after the first touch.

const Sound = (() => {
  let ctx = null;
  let master = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
      master = ctx.createGain();
      // v2.0 peaked at -20 to -30 dBFS, quiet for a phone speaker; with the limiter about 9 dB more
      master.gain.value = 0.95;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      master.connect(limiter);
      limiter.connect(ctx.destination);
    }
    // iPhones also use the state 'interrupted' (a call, the app switcher)
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }

  function bell(freq, dur, vol, when, type) {
    if (!enabled) return;
    const c = ensure();
    if (!c || c.state !== 'running') return;
    const t0 = c.currentTime + (when || 0);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(master);
    const o1 = c.createOscillator();
    o1.type = type || 'sine';
    o1.frequency.setValueAtTime(freq, t0);
    o1.connect(g);
    const g2 = c.createGain();
    g2.gain.value = 0.18;
    g2.connect(g);
    const o2 = c.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.01, t0);
    o2.connect(g2);
    o1.start(t0);
    o2.start(t0);
    o1.stop(t0 + dur + 0.05);
    o2.stop(t0 + dur + 0.05);
  }

  function thud(freq, dur, vol) {
    if (!enabled) return;
    const c = ensure();
    if (!c || c.state !== 'running') return;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t0);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // Major pentatonic steps, so rising ticks always sound pleasant.
  const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
  const C5 = 523.25;
  const note = (semi) => C5 * Math.pow(2, semi / 12);

  return {
    unlock() { ensure(); },
    setEnabled(v) { enabled = !!v; },
    get enabled() { return enabled; },
    pick() { bell(note(7), 0.12, 0.12); },
    drop() { thud(190, 0.18, 0.4); },
    tick(i) { bell(note(STEPS[Math.min(i, STEPS.length - 1)]), 0.16, 0.13); },
    clear() { [0, 4, 7, 12].forEach((s, i) => bell(note(s + 12), 0.5, 0.11, i * 0.05)); },
    deal() { [0, 7].forEach((s, i) => bell(note(s - 5), 0.14, 0.07, i * 0.07)); },
    win() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => bell(note(s), 0.7, 0.12, i * 0.09, 'triangle')); },
    full() { bell(note(-5), 0.4, 0.12); bell(note(-8), 0.6, 0.12, 0.2); },
    tap() { bell(note(12), 0.07, 0.07); },
    undo() { [7, 0].forEach((s, i) => bell(note(s), 0.12, 0.08, i * 0.06)); },
    gift() { [12, 16, 19, 24, 28].forEach((s, i) => bell(note(s), 0.8, 0.1, i * 0.12)); },
    ice() { [24, 31, 28].forEach((s, i) => bell(note(s), 0.35, 0.07, i * 0.05)); },
    snap() { bell(note(19), 0.05, 0.05); },
    star(i) { bell(note([12, 16, 19][Math.min(i, 2)] + 12), 0.5, 0.11); },
  };
})();
