#!/usr/bin/env python3
"""Checks for the problems found in the reviews of 2026-12-23 (v2.0.1) and 2026-12-24 (v2.0.2), in
Chrome and, when it is installed, in WebKit, the engine of the iPhone (`playwright install webkit`).

Presents are never lost, a second finger does not take over a drag, a hint stays until the
stack is placed and is not charged twice, tapping the board does not skip an animation, the
next stack can be dragged while the last move still plays, no undo after a win, a sheet closed
at once stays closed, landscape shows a note, numbers on the tray stacks, no vibration switch
on an iPhone, German wording. v2.0.2: setting up the phone does not use up the greeting, photos
survive a cut storage and are shown whole, readable cards on the board, "Spielen" asks before it
drops a replay, small screens, version line. Run after `python build.py`:  python tests/test_fixes.py
"""
import functools
import http.server
import re
import sys
import tempfile
import threading
from pathlib import Path

from PIL import Image

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
FIRST_MESSAGE = re.search(r"messages: \[\s*(['\"])(.*?)\1,", (ROOT / 'src' / 'gift.js').read_text(encoding='utf-8'), re.S).group(2)
MESSAGES = re.findall(r"^    '(.*)',$", (ROOT / 'src' / 'gift.js').read_text(encoding='utf-8'), re.M)
results = []

FINISH = """async () => {
  const P = HB.Play;
  for (let i = 0; i < 300; i++) {
    if (P.busy) HB.fastForward();
    if (P.state !== 'play') return P.state;
    const m = HB.bestMove(P.g);
    HB.place(m.slot, m.cell);
    await new Promise((r) => setTimeout(r, 0));
  }
  return 'limit';
}"""

TOOLS = """() => {
  const c = document.getElementById('board');
  window.T = {
    ev(type, x, y, id = 1, primary = true) {
      c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: primary, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    },
    raf: () => new Promise((r) => requestAnimationFrame(r)),
    async moveTo(x0, y0, x1, y1, id = 1, primary = true, n = 8) {
      for (let i = 1; i <= n; i++) { T.ev('pointermove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, id, primary); await T.raf(); }
    },
    grab(slot) { const s = HB.View.L.slots[slot]; return { x: s.x, y: s.y - 10 }; },
    aim(cell) { const p = HB.View.L.cells[cell]; return { x: p.x, y: p.y + 0.9 * HB.View.L.s }; },
  };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(engine, browser, url):
    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('PASS ' if ok else 'FAIL ') + f'[{engine}] {name}' + (f'  ({detail})' if detail != '' else ''), flush=True)

    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True, locale='de-DE')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def start(level, **save):
        page.goto(url)
        page.wait_for_function('window.HB && HB.App.save')
        page.evaluate("""([level, save]) => {
            HB.Play.g = null; HB.Play.state = 'idle';
            const s = HB.App.save;
            Object.assign(s, { level, greeted: true, tutorialDone: true, giftsOpened: 0, game: null, newFlower: false, seen: { ice: true, goals: true, gifts: true }, stars: {} }, save);
            for (let n = 1; n < level; n++) s.stars[n] = 3;
            localStorage.setItem('hexa-bloom-save-v1', JSON.stringify(s)); }""", [level, save])
        page.reload()
        page.wait_for_function('window.HB && HB.App.save')
        page.evaluate(TOOLS)
        page.wait_for_timeout(400)

    def play():
        page.click('#btn-play')
        page.wait_for_function('HB.Play.g && HB.idle()', timeout=15000)
        page.evaluate("HB.showBanner('')")

    def sheet():
        return page.inner_text('#sheet')

    def badge(btn):
        return page.evaluate(f"(document.querySelector('{btn} .dock-badge') || {{}}).textContent || ''")

    # --- presents ---
    start(3)
    play()
    page.evaluate(FINISH)
    page.wait_for_selector('#modal.open')
    page.wait_for_timeout(400)
    check('the second button of the win sheet says where it goes', 'Menü' in sheet() and '\nStart' not in sheet())
    page.click('[data-action=home]')
    page.wait_for_timeout(500)
    check('a skipped present waits: badge on Gifts', badge('#btn-gifts') == '1', badge('#btn-gifts'))
    page.click('#btn-gifts')
    page.wait_for_selector('#modal.open')
    check('the album offers it', page.evaluate("!!document.querySelector('[data-action=unwrap]')") and 'nach Level 6' in sheet())
    page.click('[data-action=unwrap]')
    page.wait_for_selector('[data-action=open]')
    page.wait_for_timeout(300)
    page.evaluate("document.querySelector('[data-action=open]').click()")
    page.wait_for_selector('.gift-msg')
    check('unwrapped from the album', FIRST_MESSAGE in sheet() and page.evaluate('HB.App.save.giftsOpened') == 1)
    page.evaluate("document.querySelector('[data-action=close]').click()")
    page.wait_for_timeout(500)
    check('no badge once it is unwrapped', badge('#btn-gifts') == '')

    start(3)
    play()
    page.evaluate(FINISH)
    page.wait_for_selector('#modal.open')
    page.reload()  # the app is closed on the win sheet
    page.wait_for_function('window.HB && HB.App.save')
    page.wait_for_timeout(400)
    check('app closed on the win sheet: the present still waits', badge('#btn-gifts') == '1')
    play()
    page.evaluate(FINISH)
    page.wait_for_selector('#modal.open')
    check('and the next win offers it', 'Geschenk öffnen' in sheet())

    start(30, giftsOpened=6)
    check('all presents opened: nothing waits at level 30', badge('#btn-gifts') == '')

    # --- a second finger ---
    start(5)
    play()
    r = page.evaluate("""async () => {
        const P = HB.Play, free = P.g.stacks.findIndex((s, i) => HB.isFree(P.g.stacks, P.g.blocks, i));
        const a = T.grab(0), b = T.aim(free), c = T.grab(2);
        T.ev('pointerdown', a.x, a.y, 1, true); await T.moveTo(a.x, a.y, b.x, b.y);
        T.ev('pointerdown', c.x, c.y, 2, false); await T.raf();
        const slot = P.drag && P.drag.slot;
        T.ev('pointerup', c.x, c.y, 2, false); T.ev('pointerup', b.x, b.y, 1, true); await T.raf();
        return { slot, moves: P.g.moves, cell: P.lastCell === free }; }""")
    check('a second finger on the tray does not take over the drag', r == {'slot': 0, 'moves': 1, 'cell': True}, r)
    r = page.evaluate("""async () => {
        HB.fastForward(); const P = HB.Play, slot = P.g.tray.findIndex(Boolean), a = T.grab(slot);
        T.ev('pointerdown', a.x, a.y, 7, true); await T.moveTo(a.x, a.y, a.x, a.y - 120, 7);  // its end gets lost
        T.ev('pointerdown', a.x, a.y, 8, true); await T.raf();
        const id = P.drag && P.drag.id; T.ev('pointerup', a.x, a.y, 8, true); return id; }""")
    check('a new touch works even if the end of the last one got lost', r == 8, r)

    # --- hint ---
    start(5)
    play()
    page.click('#btn-hint')
    page.wait_for_timeout(200)
    r = page.evaluate("""async () => {
        const P = HB.Play, h = P.hint, a = T.grab(h.slot);
        T.ev('pointerdown', a.x, a.y); await T.moveTo(a.x, a.y, a.x + 40, a.y - 160);
        const kept = !!P.hint && P.hint.cell === h.cell;
        T.ev('pointermove', a.x, a.y); T.ev('pointerup', a.x, a.y + 30); await T.raf();
        return { kept, still: !!P.hint }; }""")
    check('the marked field stays lit while she drags', r == {'kept': True, 'still': True}, r)
    page.wait_for_timeout(400)
    page.click('#btn-hint')
    check('asking again for the same position is free', page.evaluate('HB.Play.g.hints') == 2, page.evaluate('HB.Play.g.hints'))
    page.evaluate('HB.place(HB.Play.hint.slot, HB.Play.hint.cell)')
    check('placing a stack ends the hint', page.evaluate('HB.Play.hint') is None)
    page.wait_for_function('HB.idle()', timeout=15000)
    page.click('#btn-hint')
    check('a new position costs a hint', page.evaluate('HB.Play.g.hints') == 1)
    page.wait_for_timeout(300)
    dot = "(() => { const d = document.getElementById('touch-dot'); return !!d && !d.hidden && getComputedStyle(d).display !== 'none'; })()"
    shown = page.evaluate(dot)
    page.click('#btn-undo')
    check('undo takes the hint and its moving dot away', shown and not page.evaluate(dot) and page.evaluate('HB.Play.hint') is None, f'dot shown before: {shown}')

    # --- animations go on ---
    start(1)
    play()
    r = page.evaluate("""async () => {
        const P = HB.Play, m = HB.bestMove(P.g); HB.place(m.slot, m.cell);
        T.ev('pointerdown', 195, 640); T.ev('pointerup', 195, 640);
        const afterTap = P.busy;
        const slot = P.display.tray.findIndex(Boolean), a = T.grab(slot);
        T.ev('pointerdown', a.x, a.y); await T.moveTo(a.x, a.y, a.x, a.y - 60, 1, true, 2);
        const whileDragging = { busy: P.busy, drag: !!P.drag };
        const free = P.g.stacks.findIndex((s, i) => HB.isFree(P.g.stacks, P.g.blocks, i)), b = T.aim(free);
        await T.moveTo(a.x, a.y - 60, b.x, b.y, 1, true, 3); T.ev('pointerup', b.x, b.y);
        return { afterTap, whileDragging, moves: P.g.moves, cell: P.lastCell === free }; }""")
    check('a tap on the board does not skip the animation', r['afterTap'])
    check('the next stack can be dragged while the last move plays', r['whileDragging'] == {'busy': True, 'drag': True} and r['moves'] == 2 and r['cell'], r)
    page.wait_for_function('HB.idle()', timeout=15000)
    same = page.evaluate('JSON.stringify(HB.Play.display.stacks) === JSON.stringify(HB.Play.g.stacks)')
    check('afterwards the board on screen matches the game', same)

    # --- nothing of an effect stays on the board once it is quiet, and the board stops drawing ---
    r = page.evaluate("""async () => {
        const P = HB.Play, cv = HB.View.canvas, ctx = HB.View.ctx;
        for (let i = 0; i < 12 && P.g.cleared === 0; i++) {
            const m = HB.bestMove(P.g); HB.place(m.slot, m.cell);
            for (let k = 0; k < 900 && (P.busy || !HB.idle()); k++) await T.raf();
        }
        await new Promise((ok) => setTimeout(ok, 2500));
        const grab = () => ctx.getImageData(0, 0, cv.width, cv.height).data;
        const a = grab(); HB.View.dirty = true; await T.raf(); await T.raf(); await T.raf(); const b = grab();
        let n = 0; for (let q = 3; q < a.length; q += 4) if (Math.abs(a[q] - b[q]) > 1) n++;
        await new Promise((ok) => setTimeout(ok, 300));
        return { cleared: P.g.cleared > 0, pixels: n, quiet: !HB.View.dirty }; }""")
    check('an effect leaves nothing on the board, and the drawing stops', r == {'cleared': True, 'pixels': 0, 'quiet': True}, r)

    # --- winning with a stack in the hand, undo after the win ---
    start(2)
    play()
    r = page.evaluate("""async () => {
        const P = HB.Play, g = P.g; g.cleared = g.params.goal - 1; g.stacks = g.stacks.map(() => []); g.stacks[0] = [0,0,0,0,0,0,0,0]; g.tray = [[0,0],[1,1],[2,2]];
        P.display = HB.makeDisplay(g); const n = g.board.neighbors[0][0];
        HB.place(0, n); const a = T.grab(1); T.ev('pointerdown', a.x, a.y); await T.moveTo(a.x, a.y, a.x, a.y - 100, 1, true, 3);
        const held = !!P.drag; for (let i = 0; i < 400 && P.state === 'play'; i++) await T.raf();
        return { held, state: P.state, drag: P.drag, stack: P.display.tray[1] }; }""")
    check('the level ends while she holds a stack: it glides back', r == {'held': True, 'state': 'won', 'drag': None, 'stack': [1, 1]}, r)
    page.click('#btn-undo')
    check('no undo after the winning move', page.evaluate('HB.Play.state') == 'won' and page.evaluate('HB.App.save.game') is None)
    page.wait_for_selector('#modal.open', timeout=5000)

    # --- sheets ---
    start(5)
    page.evaluate("document.querySelector('#btn-stats').click(); HB.Modal.close()")
    page.wait_for_timeout(700)
    check('a sheet closed at once stays closed', page.evaluate("document.getElementById('modal').hidden"))
    page.click('#btn-settings')
    page.wait_for_selector('#modal.open')
    has_row = page.evaluate("!!document.querySelector('[data-action=haptics]')")
    can = page.evaluate('!!navigator.vibrate')
    check('the vibration switch shows only where the device can vibrate', has_row == can, f'switch {has_row}, device {can}')
    fits = page.evaluate("[...document.querySelectorAll('.look')].every(e => e.scrollWidth <= e.clientWidth + 1)")
    check('the names of the looks fit their tiles', fits)
    page.click('[data-action=close]')
    page.wait_for_timeout(400)

    # --- landscape ---
    page.set_viewport_size({'width': 844, 'height': 390})
    page.wait_for_timeout(400)
    note = page.evaluate("getComputedStyle(document.getElementById('rotate')).display !== 'none' && document.getElementById('rotate-text').textContent")
    check('landscape shows a note', note == 'Bitte halte dein Handy hochkant', note)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(500)
    play()
    check('portrait again: the board has its size back', page.evaluate('HB.View.L.s') > 40 and page.evaluate("getComputedStyle(document.getElementById('rotate')).display") == 'none')
    check('no script errors', not errors, '; '.join(errors[:3]))
    ctx.close()


# Every storage connection the app opens is remembered, so a test can cut it like iOS does.
CUT_STORAGE = """(() => {
  window.__dbs = []; window.__mode = 'ok';
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...a) {
    if (window.__mode === 'silent') return {};                      // never answers
    if (window.__mode === 'dead') throw new Error('Connection to Indexed Database server lost');
    const r = open.apply(this, a); r.addEventListener('success', () => window.__dbs.push(r.result)); return r;
  };
  window.cut = (mode) => { window.__mode = mode; window.__dbs.forEach((d) => d.close()); };
})()"""


def run202(engine, launcher, url):
    """v2.0.2. A phone with its own storage on disk: photos need it in WebKit."""
    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('PASS ' if ok else 'FAIL ') + f'[{engine}] {name}' + (f'  ({detail})' if detail != '' else ''), flush=True)

    folder = Path(tempfile.mkdtemp())
    photos = []
    for name, size in (('portrait', (900, 1200)), ('landscape', (1200, 900)), ('tall', (700, 1520))):
        Image.new('RGB', size, (90, 140, 190)).save(folder / f'{name}.jpg')
        photos.append(str(folder / f'{name}.jpg'))
    (folder / 'broken.jpg').write_text('not a photo')

    ctx = launcher.launch_persistent_context(str(folder / 'profile'), viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True, has_touch=True, locale='de-DE')
    page = ctx.new_page()
    page.add_init_script(CUT_STORAGE)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    ready = 'window.HB && HB.App.save'
    sheet = lambda: page.inner_text('#sheet')
    act = lambda name: page.evaluate(f"document.querySelector('#sheet [data-action={name}]').click()")
    kind = lambda: page.evaluate("HB.Modal.isOpen() ? HB.Modal.kind : ''")

    def restart(level=None, **save):
        if level is not None:
            page.evaluate("""([level, save]) => {
                HB.Play.g = null; HB.Play.state = 'idle';
                Object.assign(HB.App.save, { level, greeted: true, tutorialDone: true, giftsOpened: 0, game: null, newFlower: false, attempts: {}, seen: { ice: true, goals: true, gifts: true }, stars: {} }, save); }""", [level, save])
        page.reload()
        page.wait_for_function(ready)
        page.wait_for_timeout(350)

    def moves(n):
        page.evaluate("""async (n) => { for (let i = 0; i < n; i++) { HB.fastForward(); const m = HB.bestMove(HB.Play.g); HB.place(m.slot, m.cell); await new Promise((r) => setTimeout(r, 0)); } HB.fastForward(); }""", n)

    # --- setting up her phone: greeting, photos, close; then she opens it ---
    page.goto(url)
    page.wait_for_function(ready)
    check('first start: the greeting is there at once', kind() == 'greeting', kind())
    check('no note about installing outside of iPhone browsers', 'Home-Bildschirm' not in sheet())
    act('ok')
    page.wait_for_timeout(400)
    page.click('#btn-settings')
    page.wait_for_selector('#modal.open')
    page.set_input_files('#photo-input', photos[:1])
    page.wait_for_function('HB.App.photoCount === 1')
    page.wait_for_timeout(200)
    one = page.inner_text('#toast')
    check('one photo: German singular', one == 'Foto hinzugefügt' and '1 Foto auf' in sheet(), one)
    page.set_input_files('#photo-input', photos[1:] + [str(folder / 'broken.jpg')])
    page.wait_for_function('HB.App.photoCount === 3')
    page.wait_for_timeout(200)
    check('a photo that fails is not kept quiet', page.inner_text('#toast') == '2 von 3 Fotos hinzugefügt', page.inner_text('#toast'))
    page.wait_for_function("document.querySelector('.version').textContent.includes('offline bereit') && !document.querySelector('.version').textContent.includes('nicht')", timeout=8000)
    version = page.evaluate("document.querySelector('.version').textContent")
    check('Settings shows version and "offline bereit"', version == 'Version ' + page.evaluate('HB_BUILD.version') + ' · offline bereit', version)
    act('close')
    page.wait_for_timeout(400)
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    check('the app comes back to the front before she has played: greeting again', kind() == 'greeting', kind())
    act('ok')
    restart()
    check('she opens it for the first time: the greeting is still there', kind() == 'greeting', kind())
    act('ok')
    page.wait_for_timeout(400)
    page.click('#btn-play')
    page.wait_for_function('HB.Play.g && HB.idle()', timeout=15000)
    moves(1)
    restart()
    check('after her first stack it does not come back', kind() == '' and page.evaluate('HB.App.save.greeted'))
    page.click('#btn-gifts')
    page.wait_for_selector('#modal.open')
    act('greeting')
    check('the album still has the card', kind() == 'card')
    act('ok')
    page.wait_for_timeout(100)
    check('and goes back to the album', kind() == 'album')

    # --- photos ---
    def unwrap():
        page.click('#btn-gifts')
        page.wait_for_selector('[data-action=unwrap]')
        page.wait_for_timeout(300)
        act('unwrap')
        page.wait_for_selector('[data-action=open]', timeout=9000)
        page.wait_for_timeout(150)
        act('open')
        page.wait_for_selector('.gift-sign')
        page.wait_for_timeout(300)

    shown = "(() => { const i = document.querySelector('.gift-photo'); return !!i && i.complete && i.naturalWidth > 0; })()"
    page.set_viewport_size({'width': 375, 'height': 667})
    ratios = []
    restart(10)
    for k in range(3):
        unwrap()
        ratios.append(page.evaluate("""() => { const i = document.querySelector('.gift-photo'), r = i.getBoundingClientRect(), b = document.querySelector('.sheet-foot .btn').getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect();
            return { cut: Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) > 0.02, button: b.bottom <= s.bottom && b.bottom <= innerHeight, wide: r.width <= s.width }; }"""))
        act('close')
        page.wait_for_timeout(400)
    check('photos are shown whole, and the button stays in view (iPhone SE)', all(r == {'cut': False, 'button': True, 'wide': True} for r in ratios), ratios)
    page.set_viewport_size({'width': 390, 'height': 844})

    # right after a level there are two buttons: the longest message is still readable without scrolling
    longest = max(range(len(MESSAGES)), key=lambda i: len(MESSAGES[i]))
    fits = {}
    for w, h in ((390, 844), (375, 667)):
        page.set_viewport_size({'width': w, 'height': h})
        restart((longest + 1) * 3, giftsOpened=longest)
        page.click('#btn-play')
        page.wait_for_function('HB.Play.g && HB.idle()', timeout=15000)
        page.evaluate(FINISH)
        page.wait_for_selector('[data-action=gift]', timeout=6000)
        page.wait_for_timeout(300)
        act('gift')
        page.wait_for_selector('[data-action=open]')
        page.wait_for_timeout(150)
        act('open')
        page.wait_for_selector('.gift-sign')
        page.wait_for_timeout(500)
        fits[f'{w}x{h}'] = page.evaluate("""() => { const sheet = document.querySelector('#sheet'), i = document.querySelector('.gift-photo'), r = i && i.getBoundingClientRect(), sign = document.querySelector('.gift-sign').getBoundingClientRect(), foot = document.querySelector('.sheet-foot .btn').getBoundingClientRect();
            return [sheet.scrollHeight <= sheet.clientHeight + 1, sign.bottom <= foot.top, document.querySelectorAll('.sheet-foot .btn').length === 2, !i || Math.abs(r.width / r.height - i.naturalWidth / i.naturalHeight) < 0.02]; }""")
        act('home')
        page.wait_for_timeout(500)
    check('the longest message after a level: all of it above the two buttons, photo whole', all(all(v) for v in fits.values()), fits)
    page.set_viewport_size({'width': 390, 'height': 844})

    restart(10)
    page.evaluate("cut('ok')")
    unwrap()
    check('storage cut while the app was away: the present still shows its photo', page.evaluate(shown))
    restart(10)
    page.evaluate("cut('dead')")
    page.click('#btn-gifts')
    page.wait_for_selector('#modal.open')
    page.evaluate("window.__same = true")
    act('close')
    page.wait_for_function('!window.__same && window.HB && HB.App.save', timeout=8000)
    page.wait_for_function('HB.App.photoCount === 3', timeout=8000)
    check('storage gone for good: the page loads again on the home screen and finds the photos', True)
    restart(10)
    page.evaluate("cut('silent')")
    page.wait_for_timeout(50)
    before = page.evaluate('performance.now()')
    page.evaluate("document.querySelector('#btn-gifts').click()")
    page.wait_for_selector('#modal.open', timeout=9000)
    waited = page.evaluate('performance.now()') - before
    check('storage that never answers does not block the album', waited < 4500, f'{waited:.0f} ms')

    # --- a started replay ---
    restart(8, giftsOpened=2)
    page.evaluate('HB.playLevel(3)')
    page.wait_for_function('HB.Play.g && HB.Play.g.level === 3 && HB.idle()', timeout=15000)
    moves(5)
    page.click('#btn-home')
    page.wait_for_timeout(500)
    page.click('#btn-play')
    page.wait_for_timeout(400)
    check('"Spielen" asks before it drops a started replay', kind() == 'confirm' and 'Level 3' in sheet() and 'Level 8' in sheet(), sheet().replace('\n', ' '))
    act('no')
    page.wait_for_timeout(400)
    check('"Nein" keeps the replay and stays in the menu', page.evaluate("[HB.App.save.game.level, HB.App.save.game.moves, HB.App.screen].join()") == '3,5,home' and kind() == '')
    page.click('#btn-settings')
    page.wait_for_selector('#modal.open')
    act('restart')
    page.wait_for_timeout(200)
    asked = sheet().split('\n')[0]
    act('yes')
    page.wait_for_timeout(600)
    check('"Level neu starten" means the level she is in', asked == 'Level 3 neu starten?' and page.evaluate('HB.Play.g.level') == 3, asked)
    page.evaluate(FINISH)
    page.wait_for_selector('#modal.open', timeout=6000)
    page.wait_for_timeout(300)
    check('winning a replay does not promise a new ornament', 'Kugel' not in sheet() and 'Level 3 geschafft' in sheet(), sheet().replace('\n', ' '))
    act('home')
    page.wait_for_timeout(500)

    # --- cards on the board: solid ground in every look; clock readable in the light looks ---
    alphas = {}
    for look in ('christmas', 'meadow', 'dusk', 'paper'):
        restart(16, settings={'sound': True, 'haptics': True, 'theme': look, 'lang': 'auto'})
        page.click('#btn-play')
        page.wait_for_selector('#banner.show')
        alphas[look] = page.evaluate("""() => ['#banner', '#coach'].map((q) => { const m = getComputedStyle(document.querySelector(q)).backgroundColor.match(/[\\d.]+/g).map(Number); return m.length > 3 ? m[3] : 1; }).concat(getComputedStyle(document.querySelector('.status-shade')).backgroundImage !== 'none')""")
    check('goal card and tutorial text have a solid ground', all(min(a[:2]) >= 0.95 for a in alphas.values()), alphas)
    check('a shade behind the white clock in the light looks only', [a[2] for a in alphas.values()] == [False, True, False, True])

    # --- small screens ---
    for w, h in ((320, 568), (320, 693), (375, 667)):
        page.set_viewport_size({'width': w, 'height': h})
        restart(142, giftsOpened=6)
        home = page.evaluate("[...document.querySelectorAll('.dock-btn, .play-btn, .brand h1')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })")
        page.click('#btn-play')
        page.wait_for_function('HB.Play.g && HB.idle()', timeout=15000)
        hud = page.evaluate("[...document.querySelectorAll('.round-btn')].every((e) => { const r = e.getBoundingClientRect(); return Math.abs(r.width - r.height) < 1 && r.left >= 0 && r.right <= innerWidth; })")
        check(f'{w}x{h}: everything of the menu on the screen, round buttons in the level', home and hud, f'menu {home}, level {hud}')
    page.set_viewport_size({'width': 390, 'height': 844})

    # --- start all over: five taps on the version line ---
    restart(12, giftsOpened=3)
    page.click('#btn-settings')
    page.wait_for_selector('#modal.open')
    for _ in range(4):
        act('version')
    quiet = kind()
    act('version')
    page.wait_for_timeout(200)
    check('four taps on the version line do nothing, the fifth asks', quiet == 'settings' and kind() == 'confirm' and 'von vorn' in sheet())
    page.evaluate('window.__same = true')
    act('yes')
    page.wait_for_function('!window.__same && window.HB && HB.App.save', timeout=8000)
    page.wait_for_function('HB.App.photoCount === 3', timeout=8000)
    page.wait_for_timeout(200)
    check('then level 1 and the greeting are back, the photos stay', page.evaluate('[HB.App.save.level, HB.App.save.giftsOpened, HB.App.save.greeted].join()') == '1,0,false' and kind() == 'greeting')

    # --- in Safari instead of the installed app ---
    tab = ctx.new_page()
    tab.add_init_script("Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false, configurable: true })")
    tab.goto(url)
    tab.wait_for_function(ready)
    tab.wait_for_timeout(300)
    check('in an iPhone browser the greeting explains how to install', 'Zum Home-Bildschirm' in tab.inner_text('#sheet'))
    tab.evaluate("document.querySelector('[data-action=ok]').click()")
    tab.wait_for_timeout(400)
    tab.click('#btn-settings')
    tab.wait_for_selector('#modal.open')
    check('and so do the Settings above the photos', 'Zum Home-Bildschirm' in tab.inner_text('#sheet'))
    tab.close()
    # --- the screen stays on while she thinks ---
    awake = ctx.new_page()
    awake.add_init_script("""(() => {
      window.__on = 0; window.__asked = 0;
      Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get: () => ({ request: () => { window.__asked++; const l = new EventTarget(); window.__on++; l.release = () => { window.__on--; l.dispatchEvent(new Event('release')); return Promise.resolve(); }; return Promise.resolve(l); } }) });
    })()""")
    awake.goto(url)
    awake.wait_for_function(ready)
    awake.evaluate("HB.App.save.greeted = true; HB.Modal.close()")
    awake.wait_for_timeout(400)
    states = [awake.evaluate('__on')]
    awake.click('#btn-play')
    awake.wait_for_timeout(300)
    states.append(awake.evaluate('__on'))
    awake.evaluate("HB.PlayClock.lastInput = Date.now() - 121000; HB.tickPlayClock()")
    awake.wait_for_timeout(50)
    states.append(awake.evaluate('__on'))
    awake.mouse.click(195, 90)
    awake.wait_for_timeout(100)
    states.append(awake.evaluate('__on'))
    awake.click('#btn-home')
    awake.wait_for_timeout(100)
    states.append(awake.evaluate('__on'))
    check('the screen stays on in a level, until 2 minutes after the last touch', states == [0, 1, 0, 1, 0], states)
    awake.close()

    check('no script errors (2.0.2)', not errors, '; '.join(errors[:3]))
    ctx.close()


def main():
    if not (DOCS / 'index.html').exists():
        sys.exit('Run python build.py first.')
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(DOCS)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://localhost:{srv.server_address[1]}/'
    with sync_playwright() as p:
        for engine in ('chromium', 'webkit'):
            try:
                browser = getattr(p, engine).launch()
            except Exception:
                print(f'SKIP [{engine}] not installed')
                continue
            run(engine, browser, url)
            browser.close()
            run202(engine, getattr(p, engine), url)
    srv.shutdown()
    print(f'\n{sum(results)}/{len(results)} checks passed')
    sys.exit(0 if results and all(results) else 1)


if __name__ == '__main__':
    main()
