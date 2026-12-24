#!/usr/bin/env python3
"""End-to-end test of the built app (docs/) on an iPhone-sized touch screen.

Plays levels with real touch drags, checks win and stars, gifts, photos, undo and hint
limits, the full board, the new-rule cards (frozen fields, colour goals, presents), the
heart board, resume after reload, settings, all four looks, both languages and offline
start.
Screenshots go to tests/out/. Run after `python build.py`:  python tests/test_app.py
"""
import functools
import http.server
import json
import re
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
FIRST_MESSAGE = re.search(r"messages: \[\s*(['\"])(.*?)\1,", (ROOT / 'src' / 'gift.js').read_text(encoding='utf-8'), re.S).group(2)
OUT = Path(__file__).resolve().parent / 'out'
IPHONE_UA = ('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 '
             '(KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')

results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({detail})' if detail else ''))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(DOCS)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://localhost:{srv.server_address[1]}/'


def touch_drag(cdp, x0, y0, x1, y1, steps=12):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, steps + 1):
        x = x0 + (x1 - x0) * i / steps
        y = y0 + (y1 - y0) * i / steps
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})
        time.sleep(0.012)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


def touch_tap(cdp, x, y):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


def wait_idle(page, timeout=15):
    page.wait_for_function('window.HB && HB.idle()', timeout=timeout * 1000)


def best_move_coords(page):
    """The hint move: where to grab it, the cell, and where the finger goes so that the
    visible stack (0.9 cells above the finger) is over the cell."""
    return page.evaluate("""() => {
        const g = HB.Play.g, L = HB.View.L;
        const m = HB.bestMove(g);
        if (!m) return null;
        const s = L.slots[m.slot], c = L.cells[m.cell];
        return { slot: m.slot, cell: m.cell, sx: s.x, sy: s.y - L.tth * 2, cx: c.x, cy: c.y, fy: c.y + 0.9 * L.s };
    }""")


def play_by_touch(page, cdp, max_moves=120):
    """Plays the current level with hint moves dragged by touch until a sheet opens."""
    for _ in range(max_moves):
        wait_idle(page)
        if page.evaluate("!document.getElementById('modal').hidden"):
            return
        m = best_move_coords(page)
        if not m:
            return
        before = page.evaluate('HB.Play.g.moves')
        touch_drag(cdp, m['sx'], m['sy'], m['cx'], m['fy'])
        page.wait_for_function(f'HB.Play.g.moves > {before} || !document.getElementById("modal").hidden', timeout=4000)
    raise AssertionError('level did not end')


def main():
    if not (DOCS / 'index.html').exists():
        sys.exit('Run python build.py first.')
    OUT.mkdir(exist_ok=True)
    srv, url = serve()
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True,
                                  has_touch=True, locale='de-DE', user_agent=IPHONE_UA)
        page = ctx.new_page()
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        cdp = ctx.new_cdp_session(page)

        # --- first start: greeting card, home ---
        page.goto(url)
        page.wait_for_selector('#modal.open')
        check('greeting card shows on first start', 'Frohe Weihnachten' in page.inner_text('#sheet'))
        page.screenshot(path=str(OUT / '01-greeting.png'))
        page.click('[data-action=ok]')
        page.wait_for_timeout(500)
        check('German interface on a German phone', page.inner_text('#play-label') == 'Spielen')
        check('Christmas look is the December default', page.evaluate('HB.App.theme.id') == 'christmas')
        page.screenshot(path=str(OUT / '02-home.png'))

        # --- level 1 with real touch drags ---
        page.click('#btn-play')
        page.wait_for_timeout(900)
        check('tutorial coach shows', 'Ziehe' in page.inner_text('#coach'))
        page.screenshot(path=str(OUT / '03-level1-start.png'))
        m = best_move_coords(page)
        touch_drag(cdp, m['sx'], m['sy'], m['cx'], m['fy'])
        page.wait_for_timeout(250)
        moved = page.evaluate('HB.Play.history.length') == 1 and page.evaluate('HB.Play.lastCell') == m['cell']
        check('touch drag lands where the visible stack is aimed', moved)
        wait_idle(page)
        page.screenshot(path=str(OUT / '04-after-first-merge.png'))
        check('first move merges red into one stack of 7', page.evaluate('Math.max(...HB.Play.g.stacks.map(s => s.length))') == 7)

        # tap to select, tap to place
        before = page.evaluate('HB.Play.history.length')
        m = best_move_coords(page)
        touch_tap(cdp, m['sx'], m['sy'])
        page.wait_for_timeout(150)
        check('tapping a tray stack selects it', page.evaluate('HB.Play.selected') == m['slot'])
        page.screenshot(path=str(OUT / '05-selected.png'))
        cell = page.evaluate(f'HB.View.L.cells[{m["cell"]}]')
        touch_tap(cdp, cell['x'], cell['y'])
        page.wait_for_timeout(200)
        check('tapping a free cell places the selected stack', page.evaluate('HB.Play.history.length') == before + 1)

        # undo
        wait_idle(page)
        snap = page.evaluate('JSON.stringify(HB.Play.history[HB.Play.history.length - 1].stacks)')
        page.click('#btn-undo')
        page.wait_for_timeout(200)
        check('undo restores the board', page.evaluate('JSON.stringify(HB.Play.g.stacks)') == snap)
        check('the undo badge counts down', page.inner_text('#undo-count') == '2', page.inner_text('#undo-count'))

        # mouse drag: the stack must land in the cell under the pointer
        wait_idle(page)
        m = best_move_coords(page)
        page.mouse.move(m['sx'], m['sy'])
        page.mouse.down()
        page.mouse.move((m['sx'] + m['cx']) / 2, (m['sy'] + m['cy']) / 2, steps=6)
        page.mouse.move(m['cx'], m['cy'], steps=6)
        page.wait_for_timeout(120)
        page.screenshot(path=str(OUT / '05b-mouse-drag-over-cell.png'))
        page.mouse.up()
        page.wait_for_timeout(200)
        check('mouse drag lands in the cell under the pointer', page.evaluate('HB.Play.lastCell') == m['cell'])
        wait_idle(page)
        page.click('#btn-undo')
        page.wait_for_timeout(200)

        # hint
        page.click('#btn-hint')
        page.wait_for_timeout(300)
        check('hint marks a move', page.evaluate('!!HB.Play.hint'))
        check('the hint badge counts down', page.inner_text('#hint-count') == '2', page.inner_text('#hint-count'))
        page.screenshot(path=str(OUT / '06-hint.png'))

        # resume after reload
        state_js = 'JSON.stringify([HB.Play.g.stacks, HB.Play.g.tray, HB.Play.g.cleared, HB.Play.g.undos, HB.Play.g.hints, HB.Play.g.moves, HB.Play.g.targets])'
        state = page.evaluate(state_js)
        page.reload()
        page.wait_for_timeout(700)
        page.click('#btn-play')
        page.wait_for_timeout(700)
        check('game resumes after closing the app (board, counters, moves)', page.evaluate(state_js) == state)

        # finish level 1
        play_by_touch(page, cdp)
        page.wait_for_selector('#modal.open')
        text = page.inner_text('#sheet')
        check('level 1 win sheet', 'Level 1 geschafft' in text, text.replace('\n', ' | ')[:80])
        stars = page.evaluate("document.querySelectorAll('.win-stars i.on').length")
        check('the win sheet shows 1-3 stars', 1 <= stars <= 3, f'{stars} stars')
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / '07-win.png'))
        page.click('[data-action=next]')
        page.wait_for_timeout(800)
        check('level 2 starts', page.evaluate('HB.Play.g.level') == 2)

        # --- photos: add one, then reach level 3 for the first gift ---
        page.click('#btn-home')
        page.wait_for_timeout(400)
        page.click('#btn-settings')
        page.wait_for_selector('#modal.open')
        page.screenshot(path=str(OUT / '08-settings.png'))
        jpeg = OUT / 'test-photo.jpg'
        page.evaluate("""() => new Promise(r => { const c = document.createElement('canvas'); c.width = 800; c.height = 600;
            const g = c.getContext('2d'); const gr = g.createLinearGradient(0,0,800,600); gr.addColorStop(0,'#ffb347'); gr.addColorStop(1,'#ff5e62');
            g.fillStyle = gr; g.fillRect(0,0,800,600); g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.fillText('Test photo', 150, 330);
            c.toBlob(b => { const fr = new FileReader(); fr.onload = () => { window.__jpeg = fr.result; r(); }; fr.readAsDataURL(b); }, 'image/jpeg', .9); })""")
        import base64
        data = page.evaluate('window.__jpeg').split(',', 1)[1]
        jpeg.write_bytes(base64.b64decode(data))
        page.set_input_files('#photo-input', str(jpeg))
        page.wait_for_function('HB.App.photoCount === 1', timeout=5000)
        check('a photo is stored on the phone', page.evaluate('HB.App.photoCount') == 1)
        page.click('[data-action=close]')
        page.wait_for_timeout(400)
        page.click('#btn-play')
        page.wait_for_timeout(700)
        for level in (2, 3):
            play_by_touch(page, cdp)
            page.wait_for_selector('#modal.open')
            if level == 2:
                page.click('[data-action=next]')
                page.wait_for_timeout(800)
        text = page.inner_text('#sheet')
        check('level 3 win offers a present', 'Geschenk öffnen' in text, text.replace('\n', ' | ')[:80])
        page.click('[data-action=gift]')
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / '09-gift-closed.png'))
        page.click('[data-action=open]')
        page.wait_for_timeout(1300)
        check('the present shows the photo and the first message', page.evaluate("!!document.querySelector('.gift-photo')") and page.inner_text('.gift-msg') == FIRST_MESSAGE)
        page.screenshot(path=str(OUT / '10-gift-open.png'))
        page.click('[data-action=home]')
        page.wait_for_timeout(1800)
        page.screenshot(path=str(OUT / '11-home-3-ornaments.png'))
        check('tree has 3 ornaments', '3 Kugeln' in page.inner_text('#art-caption'))
        page.click('#btn-gifts')
        page.wait_for_selector('#modal.open')
        check('gift album lists the opened gift', 'Geschenk 1' in page.inner_text('#sheet'))
        page.screenshot(path=str(OUT / '12-album.png'))
        page.click('[data-action=close]')
        page.wait_for_timeout(400)

        # --- full board and undo from the sheet ---
        page.click('#btn-play')
        page.wait_for_timeout(800)
        if page.evaluate("!document.getElementById('modal').hidden"):
            page.click('[data-action=ok]')
            page.wait_for_timeout(400)
        page.evaluate("""() => { const g = HB.Play.g; const n = g.stacks.length;
            for (let i = 0; i < n; i++) g.stacks[i] = [i % 2 ? 0 : 1, i % 3 ? 2 : 3];
            g.blocks = g.blocks.map(() => null);
            g.stacks[n - 1] = []; g.tray = [[4, 4], [5], [6, 6]]; HB.Play.display = HB.makeDisplay(g); }""")
        page.evaluate('HB.place(0, HB.Play.g.stacks.length - 1)')
        page.wait_for_selector('#modal.open', timeout=6000)
        text = page.inner_text('#sheet')
        check('full board shows the sheet with the undos left', 'Das Feld ist voll' in text and 'noch 3' in text, text.replace('\n', ' | ')[:90])
        page.screenshot(path=str(OUT / '13-full.png'))
        page.click('[data-action=undo]')
        page.wait_for_timeout(500)
        check('undo from the full sheet frees the cell', page.evaluate('HB.Play.g.stacks.some(s => !s.length) && HB.Play.state === "play"'))

        # --- undo and hint limits ---
        page.evaluate("""() => { const g = HB.Play.g; g.undos = 0; g.hints = 0; HB.Play.history.push(HB.Play.history[0] || null); }""")
        page.evaluate('HB.Play.history = HB.Play.history.filter(Boolean); HB.updateHud()')
        page.evaluate('HB.Play.display && (HB.App.save.settings.sound = false)')
        page.click('#btn-undo')
        page.wait_for_timeout(250)
        undo_toast = page.inner_text('#toast')
        page.click('#btn-hint')
        page.wait_for_timeout(250)
        hint_toast = page.inner_text('#toast')
        check('no undos left: the button is dimmed and a tap says why', page.evaluate("document.getElementById('btn-undo').classList.contains('empty')") and 'nichts mehr zurücknehmen' in undo_toast, undo_toast)
        check('no hints left: the button is dimmed and a tap says why', page.evaluate("document.getElementById('btn-hint').classList.contains('empty')") and 'Keine Tipps' in hint_toast, hint_toast)

        # --- new rules: each is introduced once with a card ---
        for level, title, shot in ((6, 'Gefrorene Felder', '16-ice'), (9, 'Farbziele', '17-goals'), (15, 'Päckchen', '18-presents')):
            page.evaluate(f'HB.App.save.level = {level}; HB.App.save.game = null; HB.startLevel({level})')
            page.wait_for_selector('#modal.open', timeout=4000)
            text = page.inner_text('#sheet')
            check(f'level {level} introduces "{title}"', title in text, text.replace('\n', ' | ')[:60])
            page.screenshot(path=str(OUT / f'{shot}-card.png'))
            page.click('[data-action=ok]')
            page.wait_for_timeout(700)
            page.screenshot(path=str(OUT / f'{shot}-board.png'))
            if level == 6:
                check('frozen fields are on the board', page.evaluate("HB.Play.g.blocks.filter(b => b && b.kind === 'ice').length") >= 1)
            if level == 9:
                chips = page.evaluate("document.querySelectorAll('#progress-text .goal-chip').length")
                check('colour goals show as chips at the top', chips == 2, f'{chips} chips')
            if level == 15:
                check('presents are on the board', page.evaluate("HB.Play.g.blocks.filter(b => b && b.kind === 'gift').length") >= 1)
        page.evaluate('HB.App.save.level = 6; HB.App.save.game = null; HB.startLevel(6)')
        page.wait_for_timeout(900)
        check('a rule card shows only once', page.evaluate("document.getElementById('modal').hidden"))
        page.evaluate('HB.App.save.level = 10; HB.App.save.game = null; HB.startLevel(10)')
        page.wait_for_timeout(900)
        check('level 10 is the heart board, with a note', page.evaluate("HB.Play.g.params.shape") == 'heart20' and 'Herz' in page.inner_text('#banner'))
        page.screenshot(path=str(OUT / '19-heart.png'))
        page.evaluate('HB.App.save.level = 4; HB.App.save.game = null')

        # --- looks and language ---
        page.click('#btn-home')
        page.wait_for_timeout(500)
        badge = page.evaluate("(document.querySelector('#btn-levels .dock-badge') || {}).textContent || ''")
        check('home shows the stars won on the Levels button', badge.startswith('★') and int(badge.split()[-1]) >= 3, badge)
        for look in ('meadow', 'dusk', 'paper', 'christmas'):
            page.click('#btn-settings')
            page.wait_for_selector('#modal.open')
            page.click(f'[data-action=look][data-id={look}]')
            page.wait_for_timeout(300)
            page.click('[data-action=close]')
            page.wait_for_timeout(450)
            page.screenshot(path=str(OUT / f'14-home-{look}.png'))
            page.click('#btn-play')
            page.wait_for_timeout(1300)
            page.screenshot(path=str(OUT / f'15-game-{look}.png'))
            check(f'look "{look}" applies', page.evaluate('HB.App.theme.id') == look)
            page.click('#btn-home')
            page.wait_for_timeout(500)
        page.click('#btn-settings')
        page.wait_for_selector('#modal.open')
        page.click('[data-action=lang][data-id=en]')
        page.wait_for_timeout(200)
        check('English can be chosen', 'Settings' in page.inner_text('#sheet'))
        page.click('[data-action=lang][data-id=auto]')
        page.click('[data-action=close]')
        page.wait_for_timeout(400)

        # --- offline start (service worker) ---
        page.reload()
        page.wait_for_timeout(1500)
        controlled = page.evaluate('!!navigator.serviceWorker.controller')
        check('service worker controls the page', controlled)
        ctx.set_offline(True)
        page.reload()
        page.wait_for_timeout(1200)
        check('app starts offline', page.inner_text('#play-label') == 'Spielen')
        ctx.set_offline(False)

        # --- drawing speed ---
        page.click('#btn-play')
        page.wait_for_timeout(1200)
        ms = page.evaluate("""() => { const t0 = performance.now(); for (let i = 0; i < 60; i++) { HB.View.dirty = true; renderFrame && 0; }
            const P = HB.Play; const n = 60; const a = performance.now(); for (let i = 0; i < n; i++) window.__rf(P, a + i * 16); return (performance.now() - a) / n; }""") if page.evaluate('!!window.__rf') else None
        browser.close()
    srv.shutdown()
    check('no script errors in the console', not errors, '; '.join(errors[:3]))
    failed = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
    (OUT / 'results.json').write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding='utf-8')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
