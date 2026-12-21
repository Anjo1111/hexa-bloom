#!/usr/bin/env python3
"""Plays the whole game from a fresh install, the way a careful player would.

A bot takes the hint move every time and goes through every screen the player sees:
the greeting card, the tutorial, the cards for new rules, win sheets with stars,
Anjo's presents, the full-board sheet (then Try again). Levels 1-3 and 41 run in real
time with all animations; the rest finish each move's animation at once (the same
fast-forward the game uses when she grabs the next stack), so the run takes minutes.

Per level it records attempts, moves, stars, play time and the drawing time of one frame,
and saves a thumbnail of every board. At the end it checks the stats screen, the level
overview, a replay of an old level and Try again during a replay.

Run after `python build.py`:  python tests/playthrough.py [last_level]
Writes tests/out/playthrough.json and tests/out/playthrough-boards.jpg.
"""
import functools
import http.server
import json
import statistics
import sys
import threading
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / 'docs'
OUT = Path(__file__).resolve().parent / 'out'
REALTIME = {1, 2, 3, 41}

STEP = """(realtime) => {
  const P = HB.Play, M = HB.Modal;
  if (M.isOpen()) return { modal: M.kind || 'unknown', actions: [...document.querySelectorAll('#sheet [data-action]')].map(b => b.dataset.action) };
  if (HB.App.screen !== 'game' || !P.g) return { screen: HB.App.screen };
  if (P.state !== 'play') return { state: P.state };
  if (P.busy) return { busy: true };
  const m = HB.bestMove(P.g);
  if (!m) return { nomove: true };
  const ok = HB.place(m.slot, m.cell);
  if (ok && !realtime) HB.fastForward();
  return { moved: ok, level: P.g.level, moves: P.g.moves };
}"""

RENDER_COST = """() => {
  const times = [];
  for (let i = 0; i < 15; i++) {
    HB.View.dirty = true;
    const t0 = performance.now();
    HB.render(performance.now());
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return times[7];
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def click(page, action):
    page.click(f'#sheet [data-action="{action}"]')


def main():
    last = int(sys.argv[1]) if len(sys.argv) > 1 else 60
    if not (DOCS / 'index.html').exists():
        sys.exit('Run python build.py first.')
    OUT.mkdir(exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(DOCS)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://localhost:{srv.server_address[1]}/'
    errors, rows, problems, thumbs = [], [], [], []
    checks = []

    def check(name, ok, detail=''):
        checks.append({'check': name, 'ok': bool(ok), 'detail': detail})
        print(('PASS ' if ok else 'FAIL ') + name + (f'  ({detail})' if detail else ''), flush=True)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, is_mobile=True,
                                  has_touch=True, locale='de-DE')
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(url)
        page.wait_for_selector('#modal.open')
        click(page, 'ok')  # greeting card
        page.wait_for_timeout(500)
        page.click('#btn-play')
        page.wait_for_timeout(900)

        level = 1
        t_level = time.time()
        attempts = 1
        thumb_taken = False
        render_ms = None
        last_progress = time.time()
        gifts_seen = []
        twist_cards = []
        while level <= last:
            st = page.evaluate(STEP, level in REALTIME)
            if 'moved' in st:
                if st['moved']:
                    last_progress = time.time()
                    if not thumb_taken and st['moves'] >= 1:
                        page.evaluate("HB.showBanner('')")
                        page.wait_for_timeout(350)
                        if level in REALTIME:
                            page.wait_for_function('HB.idle()', timeout=8000)
                        png = OUT / f'_board_{level:03d}.png'
                        page.screenshot(path=str(png))
                        thumbs.append((level, png))
                        thumb_taken = True
                    if render_ms is None and st['moves'] >= 6:
                        render_ms = page.evaluate(RENDER_COST)
                if level in REALTIME:
                    page.wait_for_function('HB.idle()', timeout=10000)
            elif 'modal' in st:
                kind, actions = st['modal'], st['actions']
                if kind == 'twist':
                    twist_cards.append((level, page.inner_text('#sheet h2')))
                    click(page, 'ok')
                elif kind == 'win':
                    g = page.evaluate('({ moves: HB.Play.g.moves, targets: HB.Play.g.targets, p: HB.Play.g.params, stars: HB.App.save.stars[HB.Play.g.level], blocks: HB.Play.g.blocks.filter(Boolean).length })')
                    stars_shown = page.evaluate("document.querySelectorAll('#sheet .win-stars i.on').length")
                    rows.append({'level': level, 'shape': g['p']['shape'], 'colors': g['p']['colors'],
                                 'goal': '+'.join(str(x['n']) for x in (page.evaluate('HB.Play.g.goals') or [])) or g['p']['goal'],
                                 'ice': g['p'].get('ice', 0), 'gifts': g['p'].get('gifts', 0), 'attempts': attempts,
                                 'moves': g['moves'], 'stars': g['stars'], 'stars_shown': stars_shown,
                                 'three_at': g['targets']['three'], 'seconds': round(time.time() - t_level, 1),
                                 'render_ms': round(render_ms, 2) if render_ms is not None else None})
                    if stars_shown != g['stars']:
                        problems.append(f'level {level}: win sheet shows {stars_shown} stars, save has {g["stars"]}')
                    print(f"level {level:>2} {g['p']['shape']:<12} attempts {attempts} moves {g['moves']:>2} stars {g['stars']} "
                          f"{time.time() - t_level:5.1f}s render {render_ms if render_ms is None else round(render_ms, 2)} ms", flush=True)
                    if 'gift' in actions:
                        click(page, 'gift')
                        page.wait_for_selector('#sheet [data-action="open"]', timeout=4000)
                        click(page, 'open')
                        page.wait_for_selector('#sheet [data-action="next"]', timeout=4000)
                        gifts_seen.append(level)
                    click(page, 'next')
                    level += 1
                    attempts = 1
                    t_level = time.time()
                    thumb_taken = False
                    render_ms = None
                    page.wait_for_timeout(250)
                elif kind == 'full':
                    attempts += 1
                    if attempts > 8:
                        problems.append(f'level {level}: not won in 8 attempts')
                        break
                    click(page, 'retry')
                    page.wait_for_timeout(250)
                else:
                    if 'ok' in actions:
                        click(page, 'ok')
                    elif 'close' in actions:
                        click(page, 'close')
                    else:
                        problems.append(f'level {level}: unexpected sheet {kind} {actions}')
                        break
                last_progress = time.time()
            else:
                page.wait_for_timeout(40)
            if time.time() - last_progress > 12:
                problems.append(f'level {level}: no progress for 12 s, state {st}')
                page.screenshot(path=str(OUT / f'stuck-{level}.png'))
                break

        # ---- after the run: stats, overview, replay ----
        page.wait_for_timeout(600)
        if page.evaluate('HB.Modal.isOpen()'):
            page.evaluate('HB.Modal.close()')
        page.evaluate('HB.showHome()')
        page.wait_for_timeout(500)
        save = page.evaluate('HB.App.save')
        st = save['stats']
        won = len(rows)
        total_moves = None
        check('every level was won', won == last and not problems, f'{won}/{last} levels')
        check('progress: the next level is unlocked', save['level'] == last + 1, f"level {save['level']}")
        check('stats: levels, moves, tiles, presents, frozen fields counted',
              st['wins'] == won and st['moves'] > 0 and st['tiles'] > 0 and st['presents'] > 0 and st['ice'] > 0 and st['days'] == 1,
              f"wins {st['wins']}, moves {st['moves']}, tiles {st['tiles']}, presents {st['presents']}, ice {st['ice']}, best combo {st['bestCombo']}, days {st['days']}")
        check('stats: play time is counted', st['playMs'] > 0, f"{st['playMs'] / 1000:.0f} s")
        page.click('#btn-stats')
        page.wait_for_timeout(500)
        text = page.inner_text('#sheet')
        check('stats screen shows the numbers', 'Deine Statistik' in text and f"{last}" in text and 'Plättchen' in text, text.replace('\n', ' | ')[:120])
        page.screenshot(path=str(OUT / 'playthrough-stats.png'))
        click(page, 'close')
        page.wait_for_timeout(400)
        page.click('#btn-levels')
        page.wait_for_timeout(600)
        info = page.evaluate("""() => ({ done: document.querySelectorAll('#sheet .lvl.done').length,
            current: [...document.querySelectorAll('#sheet .lvl.current')].map(b => +b.dataset.level),
            stars: document.querySelectorAll('#sheet .lvl.done .lvl-stars i.on').length,
            locked: document.querySelectorAll('#sheet .lvl.locked').length })""")
        star_sum = sum(save['stars'].values())
        check('level overview: done levels, stars and the next level', info['done'] == last and info['current'] == [last + 1] and info['stars'] == star_sum,
              f"{info['done']} done, {info['stars']} stars (save {star_sum}), next {info['current']}, {info['locked']} locked")
        page.screenshot(path=str(OUT / 'playthrough-levels.png'))
        # a locked level says why
        page.evaluate("document.querySelector('#sheet .lvl.locked').click()")
        page.wait_for_timeout(250)
        check('a locked level explains itself', 'Schaffe zuerst' in page.inner_text('#toast'), page.inner_text('#toast'))
        # replay level 2 from the overview, fail once (Try again stays on level 2), then win it
        page.evaluate("document.querySelector('#sheet .lvl[data-level=\"2\"]').click()")
        page.wait_for_timeout(900)
        check('replay: the overview starts level 2', page.evaluate('HB.Play.g.level') == 2)
        # a full board that cannot merge: neighbours never share a colour ((q - r) mod 3), the tray brings a 4th colour
        page.evaluate("""() => { const g = HB.Play.g; const n = g.stacks.length;
            g.board.cells.forEach((c, i) => { g.stacks[i] = [(((c.q - c.r) % 3) + 3) % 3]; });
            g.blocks = g.blocks.map(() => null); g.stacks[n - 1] = []; g.tray = [[3, 3], [3], [3, 3]];
            HB.Play.display = HB.makeDisplay(g); }""")
        page.evaluate('HB.place(0, HB.Play.g.stacks.length - 1); HB.fastForward()')
        page.wait_for_selector('#modal.open', timeout=4000)
        click(page, 'retry')
        page.wait_for_timeout(700)
        check('replay: Try again restarts the replayed level', page.evaluate('HB.Play.g.level') == 2 and page.evaluate('HB.App.save.level') == last + 1)
        flowers_before = page.evaluate('HB.App.save.level')
        for _ in range(200):
            st2 = page.evaluate(STEP, False)
            if 'modal' in st2:
                break
            page.wait_for_timeout(20)
        page.wait_for_selector('#modal.open', timeout=4000)
        check('replay: winning an old level keeps progress', page.evaluate('HB.App.save.level') == flowers_before and not page.evaluate('HB.App.save.newFlower'))
        click(page, 'next')
        page.wait_for_timeout(700)
        check('replay: Next goes to the following level', page.evaluate('HB.Play.g.level') == 3)
        browser.close()
    srv.shutdown()

    # contact sheet of all boards
    if thumbs:
        tw, th = 130, 281
        cols = 10
        rows_n = (len(thumbs) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * tw, rows_n * th), (255, 255, 255))
        for i, (lv, png) in enumerate(thumbs):
            im = Image.open(png).convert('RGB').resize((tw, th))
            sheet.paste(im, ((i % cols) * tw, (i // cols) * th))
            png.unlink()
        sheet.save(OUT / 'playthrough-boards.jpg', quality=82)

    render = [r['render_ms'] for r in rows if r['render_ms'] is not None]
    summary = {
        'levels_won': len(rows), 'last_level': last,
        'attempts_total': sum(r['attempts'] for r in rows),
        'levels_needing_retries': [(r['level'], r['attempts']) for r in rows if r['attempts'] > 1],
        'moves_total': sum(r['moves'] for r in rows),
        'stars': {k: sum(1 for r in rows if r['stars'] == k) for k in (1, 2, 3)},
        'render_ms_median': round(statistics.median(render), 2) if render else None,
        'render_ms_max': round(max(render), 2) if render else None,
        'gifts_opened_at': gifts_seen, 'rule_cards': twist_cards,
        'problems': problems, 'errors': errors[:10], 'checks': checks,
    }
    (OUT / 'playthrough.json').write_text(json.dumps({'summary': summary, 'levels': rows}, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({k: v for k, v in summary.items() if k != 'checks'}, ensure_ascii=False))
    ok = not problems and not errors and all(c['ok'] for c in checks)
    print('PASS' if ok else 'FAIL')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
